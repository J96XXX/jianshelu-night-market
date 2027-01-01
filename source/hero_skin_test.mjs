// Character integration tests for the Rocketbox sample. The image stubs keep
// the GLTFLoader path real while allowing the tests to run without a browser.
import nodeTest from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync,gzipSync} from 'node:zlib'
import * as T from 'three'
import {makeActor} from './actors.js'
import {loadHeroSkin,firstPersonArm} from './heroSkin.js'
import {WebGLProgram} from 'three/src/renderers/webgl/WebGLProgram.js'
import {faceTravel} from './gait.js'

let testTail=Promise.resolve()
const test=(name,fn)=>nodeTest(name,async t=>{
 const wait=testTail
 let release
 testTail=new Promise(resolve=>{release=resolve})
 await wait
 try{return await fn(t)}finally{release()}
})

globalThis.self=globalThis
globalThis.Image=class{set src(v){this.height=1;queueMicrotask(()=>this.onload?.())}}
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
T.TextureLoader.prototype.load=()=>new T.Texture()

const modelSource=readFileSync('../resources/rocketbox/Male_Adult_10.low.glb')
const animationSource=readFileSync('rocketbox-anims.json.gz')
const modelData=gzipSync(modelSource,{level:9}).toString('base64')
const animationData=animationSource.toString('base64')
const near=(a,b,e)=>assert.ok(Math.abs(a-b)<e,`${a} vs ${b} ±${e}`)
const boxOf=object=>new T.Box3().setFromObject(object)

let fixturePromise
async function setup(){
 if(!fixturePromise)fixturePromise=(async()=>{
  const hero=makeActor()
  const skin=hero.skin=await loadHeroSkin(hero,{textContent:modelData,remove(){}},{textContent:animationData,remove(){}})
  const fixture={hero,root:hero.root,skin,model:skin.model,meshes:skin.meshes,actions:skin.actions,time:0,phase:0}
  fixture.tick=(speed=0,dt=1/60,extra={},height=0,vy=0)=>{
   fixture.time+=dt
   fixture.phase+=skin.stride(dt,speed*dt)
   fixture.root.position.z-=speed*dt
   fixture.root.position.y=height
   skin.update(dt,fixture.phase,speed,height,vy,{time:fixture.time,kick:0,...extra})
   fixture.root.updateMatrixWorld(true)
   return fixture.phase
  }
  fixture.settle=(speed=0,extra={})=>{for(let i=0;i<40;i++)fixture.tick(speed,1/40,extra)}
  return fixture
 })()
 const fixture=await fixturePromise
 fixture.time=fixture.phase=0
 fixture.root.position.set(0,0,0)
 fixture.root.rotation.set(0,0,0)
 fixture.model.visible=true
 fixture.actions.Idle.reset().play().paused=true
 fixture.actions.Walk.reset().play().paused=true
 fixture.actions.Run.reset().play().paused=true
 fixture.actions.Idle.setEffectiveWeight(1)
 fixture.actions.Walk.setEffectiveWeight(0)
 fixture.actions.Run.setEffectiveWeight(0)
 fixture.tick()
 return fixture
}

test('both self-contained bundles embed the Rocketbox model and cropped clips',()=>{
 for(const path of ['../hero-v2-check.html','../outputs/丰城建设路夜市-写实主角样板.html']){
  const html=readFileSync(path,'utf8')
  const model=[...html.matchAll(/<script type="application\/octet-stream" id="heroModel">([^<]+)<\/script>/g)]
  const anim=[...html.matchAll(/<script type="application\/octet-stream" id="heroAnimations">([^<]+)<\/script>/g)]
  assert.equal(model.length,1)
  assert.equal(anim.length,1)
  assert.ok(gunzipSync(Buffer.from(model[0][1],'base64')).equals(modelSource))
  assert.ok(Buffer.from(anim[0][1],'base64').equals(animationSource))
  assert.ok(html.includes('setMeshoptDecoder'))
  assert.ok(!html.includes('HERO_MODEL')&&!html.includes('HERO_ANIMATIONS')&&!/<script[^>]+src=/.test(html))
 }
})

test('Rocketbox binds the 80-joint skin, facial targets and WebP materials',async()=>{
 const {skin,model,meshes,root}=await setup()
 const skinned=[]
 model.traverse(o=>{if(o.isSkinnedMesh)skinned.push(o)})
 assert.equal(skinned.length,3)
 for(const mesh of skinned){
  assert.equal(mesh.skeleton.bones.length,80)
  assert.ok(mesh.receiveShadow&&mesh.castShadow)
  assert.ok(mesh.geometry.attributes.skinWeight.array.every(Number.isFinite))
 }
 assert.equal(skinned[0].morphTargetInfluences.length,67)
 assert.deepEqual(Object.keys(meshes).sort(),['m024_body','m024_head','m024_opacity'])
 assert.equal(skin.activeRoot,model)
 const box=boxOf(model)
 near(box.min.y,.0024,.004)
 near(box.max.y,1.828,.01)
 assert.ok(!skin.legacy&&root.visible)
})

test('idle and shared walk tracks bind by Bip01 names, with accelerated walk for run',async()=>{
 const {skin,model,actions,tick}=await setup()
 assert.equal(actions.Idle.getClip().name,'idle_breathe')
 assert.equal(actions.Walk.getClip().name,'walk')
 assert.equal(actions.Run.getClip().name,'walk_accelerated')
 for(const action of [actions.Idle,actions.Walk,actions.Run])
  assert.ok(action.getClip().tracks.every(t=>model.getObjectByName(t.name.split('.')[0])))
 const thigh=model.getObjectByName('Bip01_L_Thigh')
 const before=thigh.quaternion.clone()
 tick(2.57,1/30)
 assert.ok(thigh.quaternion.angleTo(before)>.0001)
 assert.equal(actions.Walk.getClip().tracks.filter(t=>t.name.endsWith('.position')).length,1)
})

test('locomotion weights crossfade and distance controls cycle phase',async()=>{
 const {actions,tick,settle}=await setup()
 tick(2.57)
 assert.ok(actions.Idle.getEffectiveWeight()>.05&&actions.Walk.getEffectiveWeight()>.05)
 settle(5.6);tick(5.6)
 assert.ok(actions.Run.getEffectiveWeight()>.5&&actions.Walk.getEffectiveWeight()<.2)
 for(const [speed,name] of [[2.57,'Walk'],[5.6,'Run']]){
  settle(speed)
  const start=actions[name].time
  let phase=tick(speed),end=phase
  for(let i=0;i<30;i++)end=tick(speed,1/30)
  assert.ok(Number.isFinite(end-phase)&&actions[name].time!==start)
 }
})

test('two steps per cycle match resolved distance and keep accelerated walk in range',async()=>{
 const f=await setup()
 const clip=JSON.parse(gunzipSync(animationSource)).clips.find(c=>c.name==='walk')
 const z=clip.tracks.find(t=>t.name==='Bip01_Pelvis.position').values
 const recordedSpeed=(z.at(-1)-z[2])/clip.duration
 for(const hz of [30,120]){
  const rates=[]
  for(const [speed,action] of [[recordedSpeed,'Walk'],[2.57,'Walk'],[5.6,'Run'],[5.6*1.22*1.12,'Run']]){
   f.settle(speed)
   const start=f.phase,origin=f.root.position.z
   const active=f.actions[action]
   let elapsed=0
   for(let i=0;i<hz;i++){
    const before=active.time
    f.tick(speed,1/hz)
    elapsed+=(active.time-before+clip.duration)%clip.duration
   }
   const cycles=(f.phase-start)/(2*Math.PI)
   near(elapsed,cycles*clip.duration,1e-5)
   near(f.root.position.z+speed,origin,1e-6)
   rates.push(elapsed)
   assert.equal(f.skin.stride(1/hz,0),0)
  }
  const [native,walk,run,boost]=rates
  near(native,1,.001)
  assert.ok(walk>1.65&&walk<1.8&&run>1.9&&run<2.1&&boost>run&&boost<2.25,rates.join(','))
  assert.ok(run/walk>1.1&&run/walk<1.22)
 }
})

// Track actual skinned shoe vertices. A rotating ankle travels even when its
// heel stays put. Compare the same point in consecutive frames during roll.
function shoe(mesh,side){
 const {skinIndex}=mesh.geometry.attributes
 const ids=[]
 for(let i=0;i<skinIndex.count;i++){
  const name=mesh.skeleton.bones[skinIndex.getX(i)].name
  if(name==='Bip01_'+side+'_Foot'||name==='Bip01_'+side+'_Toe0')ids.push(i)
 }
 assert.ok(ids.length>20)
 const points=ids.map(()=>new T.Vector3())
 return ()=>{
  let low=0,front=null,back=null
  for(let i=0;i<points.length;i++){
   const p=mesh.getVertexPosition(ids[i],points[i]).applyMatrix4(mesh.matrixWorld)
   if(p.y<points[low].y)low=i
   if(p.y>.006)continue
   if(front===null||p.z<points[front].z)front=i
   if(back===null||p.z>points[back].z)back=i
  }
  const flat=front!==null&&points[back].z-points[front].z>.16
  return {points,low,y:points[low].y,flat,front,back}
 }
}

test('alternating shoe contacts match step length and stay planted through walk and run',async t=>{
 const f=await setup()
 const soles=['L','R'].map(side=>shoe(f.meshes.m024_body,side))
 const horizontal=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
 for(const speed of [2.57,5.6]){
  f.settle(speed)
  const stats=soles.map(()=>({strikes:0,frames:0,contact:0,drift:0,slip:0,peak:0}))
  const start=f.phase,origin=f.root.position.z,dt=1/120,steps=[]
  let frames=0
  while(f.phase-start<4*Math.PI){
   f.tick(speed,dt)
   frames++
   for(const [i,sample] of soles.entries()){
    const s=stats[i],{points,low,y,flat,front,back}=sample()
    assert.ok(y>=-.001&&Number.isFinite(y))
    s.peak=Math.max(s.peak,y)
    if(y<=.006){
     if(s.prev){
      s.slip=Math.max(s.slip,horizontal(points[s.index],s.prev))
      s.contact++
     }
     s.prev=points[low].clone()
     s.index=low
    }else s.prev=null
    if(flat){
     if(!s.plant){
      s.strikes++
      steps.push({side:i,z:f.root.position.z})
      s.plant=[front,back].map(id=>[id,points[id].clone()])
     }
     for(const [id,p] of s.plant)s.drift=Math.max(s.drift,horizontal(points[id],p))
     s.frames++
    }else s.plant=null
   }
  }
  // The first sample can start partway through a contact. Use subsequent
  // landings to measure actual step length to within one simulation tick.
  const stepLength=Math.PI*(origin-f.root.position.z)/(f.phase-start)
  assert.ok(steps.length>=4)
  for(let i=2;i<steps.length;i++){
   assert.notEqual(steps[i].side,steps[i-1].side)
   near(steps[i-1].z-steps[i].z,stepLength,speed*dt+.001)
  }
  for(const s of stats){
   assert.ok(s.strikes>=2&&s.strikes<=3&&s.frames>frames*(speed<3?.19:.10),JSON.stringify(s))
   assert.ok(s.contact>frames*(speed<3?.45:.22)&&s.peak>.05,JSON.stringify(s))
   assert.ok(s.drift<.001&&s.slip<.003,JSON.stringify(s))
  }
  t.diagnostic(speed+' m/s, max flat drift / rolling slip per frame (mm) '+
   ['drift','slip'].map(k=>(1000*Math.max(...stats.map(s=>s[k]))).toFixed(3)).join(' / '))
 }
})

test('walk, sprint and braking preserve ground contact at different render rates',async t=>{
 const f=await setup()
 const soles=['L','R'].map(side=>shoe(f.meshes.m024_body,side))
 for(const hz of [30,60,120]){
  // main.js resolves movement in substeps and poses the mesh once per frame.
  const steps=Math.ceil(90/hz),dt=1/hz/steps
  f.settle()
  const prev=[null,null]
  let speed=0,maxSlip=0,contacts=0
  for(const target of [2.57,5.6,2.57,0,5.6,0]){
   for(let frame=0;frame<hz;frame++){
    for(let step=0;step<steps;step++){
     speed=T.MathUtils.damp(speed,target,14,dt)
     f.root.position.z-=speed*dt
     f.phase+=f.skin.stride(dt,speed*dt)
    }
    f.time+=1/hz
    f.skin.update(1/hz,f.phase,speed,0,0,{time:f.time})
    f.root.updateMatrixWorld(true)
    for(const [i,sample] of soles.entries()){
     const {points,low,y}=sample()
     assert.ok(y>=-.002&&y<.5)
     if(y<=.006&&prev[i]){
      const {id,p}=prev[i]
      maxSlip=Math.max(maxSlip,Math.hypot(points[id].x-p.x,points[id].z-p.z))
      contacts++
     }
     prev[i]=y<=.006?{id:low,p:points[low].clone()}:null
    }
   }
  }
  assert.ok(contacts>3*hz&&maxSlip<.010,JSON.stringify({hz,contacts,maxSlip}))
  t.diagnostic(hz+' Hz transitions, max contact slip (mm) '+(maxSlip*1000).toFixed(3))
 }
})

test('turning keeps the existing root heading logic without inventing idle steps',async()=>{
 const {hero,root,model,skin}=await setup()
 let yaw=0
 for(let i=0;i<90;i++){
  yaw=faceTravel(hero,yaw,Math.PI/2,1/90)
  root.rotation.y=-yaw
  assert.equal(skin.stride(1/90,0),0)
 }
 near(yaw,Math.PI/2,.002)
 assert.equal(model.rotation.y,Math.PI)
})

test('every action keeps a single Rocketbox rig, wrist sockets and finite bone transforms',async()=>{
 const {hero,skin,model,tick}=await setup()
 const wrist=model.getObjectByName('Bip01_R_Hand')
 const idle=wrist.getWorldPosition(new T.Vector3())
 for(const extra of [{jump:.7},{gun:1,aim:true,kick:.8},{gun:6,reload:.6},{seat:{}},{inHand:{}},
  {ride:{}},{ride:{car:true}},{ride:{skate:true}},{dancing:true},{down:2.1},{shock:.37},
  {fishing:{phase:'cast',elapsed:.25}},{fishing:{phase:'reel',tension:.52,holding:true}},{kick:.8}]){
  for(let i=0;i<18;i++){
   tick(0,1/60,extra,extra.jump||0,1)
   if(extra.inHand)hero.carryPose('tea',.65)
   assert.equal(skin.activeRoot,model)
   assert.ok(model.visible&&hero.root.children.length===1&&hero.root.children[0]===model)
   assert.equal(hero.grip.parent,wrist)
   assert.equal(hero.carry.parent.name,'Bip01_L_Hand')
   assert.ok(model.getObjectByName('Bip01_Head').matrixWorld.elements.every(Number.isFinite))
   assert.ok(skin.actions.Idle.getEffectiveWeight()>.9)
  }
  if(extra.aim||extra.fishing||extra.down)assert.ok(wrist.getWorldPosition(new T.Vector3()).distanceTo(idle)>.19)
  for(let i=0;i<45;i++)tick()
 }
})

test('Rocketbox body dye leaves the first-person sleeve and sockets intact',async()=>{
 const {hero,skin,meshes,tick}=await setup()
 const body=skin.materials.find(m=>m.name==='m024_body')
 const before=body.color.getHex()
 tick()
 hero.dye(0x523544)
 assert.equal(body.color.getHex(),0x523544)
 const guard=firstPersonArm(hero)
 assert.ok(guard.geometry.index.count>90)
 assert.equal(guard.material,body)
 assert.equal(guard.material.color.getHex(),0x523544)
 hero.dye(null)
 assert.equal(body.color.getHex(),before)
 assert.equal(meshes.m024_body.isSkinnedMesh,true)
})

test('seated Rocketbox driver clears each roof and ground and reaches the actual steering rim',async()=>{
 const {makeFleetCar}=await import('./fleet.js')
 const f=await setup()
 for(const kind of ['city','taxi','sports','delivery','pickup','harborVan','police','ambulance','roadster','trail','tour']){
  const model=makeFleetCar(kind),p=model.profile
  f.settle(0,{ride:{car:true,model}})
  const bounds=new T.Box3()
  for(const mesh of Object.values(f.meshes)){
   mesh.computeBoundingBox()
   bounds.union(mesh.boundingBox.clone().applyMatrix4(mesh.matrixWorld))
  }
  assert.ok(bounds.min.y>.1,kind+' feet')
  assert.ok(p.open||bounds.max.y<p.H-.048,kind+' roof')
  const wheel=model.root.getObjectByName('方向盘')
  for(const side of ['L','R']){
   const hand=f.model.getObjectByName('Bip01_'+side+'_Hand').getWorldPosition(new T.Vector3())
   wheel.worldToLocal(hand)
   assert.ok(Math.abs(hand.z)<.047&&Math.abs(Math.hypot(hand.x,hand.y)-.153)<.05,kind+' '+side+' grip')
  }
 }
 f.settle()
})

test('boarding and alighting clear the pavement and door header throughout the blend on either side',async()=>{
 const {makeFleetCar}=await import('./fleet.js')
 const {advanceBoarding,startBoarding}=await import('./boarding.js')
 const f=await setup(),head=f.model.getObjectByName('Bip01_Head')
 const bounds=new T.Box3(),h=new T.Vector3()
 for(const kind of ['sports','trail','tour','ambulance']){
  const v={car:true,x:0,z:0,a:0,model:makeFleetCar(kind)},p=v.model.profile
  for(const x of [-1.22,1.22]){
   f.settle()
   const spot={x,z:0}
   for(const enter of [true,false]){
    const state={ride:enter?v:null}
    startBoarding(state,v,spot,enter)
    f.root.position.x=enter?0:x
    for(let i=0;i<52&&state.boarding;i++){
     advanceBoarding(state,1/60)
     f.tick(0,1/60,state)
     bounds.makeEmpty()
     for(const mesh of Object.values(f.meshes)){
      mesh.computeBoundingBox()
      bounds.union(mesh.boundingBox.clone().applyMatrix4(mesh.matrixWorld))
     }
     head.getWorldPosition(h)
     assert.ok(bounds.min.y>-.012,kind+' shoe below ground '+bounds.min.y)
     if(Math.abs(h.x)<p.U+.13&&h.z>p.front&&h.z<p.back)
      assert.ok(bounds.max.y<p.H-.048,kind+' roof '+bounds.max.y)
    }
    assert.ok(!state.boarding)
   }
   f.root.position.x=0
  }
 }
 f.settle()
})

test('both skinned shoes clear every nosing when climbing, descending, turning and stopping on the actual 20 steps',async()=>{
 const {stair,tread,treadHeight,stairPose}=await import('./armory.js')
 const f=await setup(),soles=['L','R'].map(s=>shoe(f.meshes.m024_body,s))
 let clipped=0,peak=0,frames=0
 for(let i=0;i<12;i++){
   const angle=i*Math.PI/6,dir=i%2===0?1:-1
   f.root.rotation.y=-angle
   for(let j=0;j<=200;j++){
     const step=dir===1?j/10:20-j/10
     const z=stair.start-step*tread
     f.root.position.set(stair.x,treadHeight(z)+.012,z)
     const dt=1/60,travel=tread/10
     f.phase+=f.skin.stride(dt,travel)
     const pose=stairPose(stair.x,z,z<stair.start)
     assert.ok(pose!==undefined)
     for(let tick=0;tick<(j%50===0?18:1);tick++){
       const state={time:f.time+=dt,kick:0,gun:i%3,aim:i%2===0,stepForward:dir*Math.cos(angle),stepSide:dir*Math.sin(angle),stairZ:pose}
       f.skin.update(dt,f.phase,tick?0:travel/dt,0,0,state)
       f.root.updateMatrixWorld(true)
       let gap=Infinity
       for(const sole of soles)for(const point of sole().points){
         // The top board overhangs the solid riser by 13.5 mm.
         gap=Math.min(gap,point.y-treadHeight(point.z-.014))
       }
       if(gap<-.002)clipped++
       peak=Math.max(peak,gap);frames++
     }
   }
 }
 f.root.position.setScalar(0);f.root.rotation.set(0,0,0)
 console.log('Skinned stair frames, clipped frames, peak contact gap',frames,clipped,peak)
 assert.equal(clipped,0)
 assert.ok(peak<.045)
})

test('wardrobe tint follows skinned clothing and first-person cuff, with separate footwear',async()=>{
 const {hero,meshes}=await setup()
 const mesh=meshes.m024_body,g=mesh.geometry,arm=firstPersonArm(hero)
 const {garment,skinIndex}=g.attributes
 assert.equal(garment.count,g.attributes.position.count)
 assert.equal(arm.geometry.attributes.garment.count,arm.geometry.attributes.position.count)
 const counts=[0,0,0]
 for(let i=0;i<garment.count;i++){
   const name=mesh.skeleton.bones[skinIndex.getX(i)].name
   if(/Finger/.test(name)){counts[0]++;assert.ok(garment.getX(i)<.2)}
   if(/Spine/.test(name)&&garment.getX(i)>.9)counts[1]++
   if(/Foot/.test(name)&&garment.getY(i)>.8)counts[2]++
 }
 assert.ok(counts.every(c=>c>10),counts.join('/'))
 const noop=()=>{},src=[]
 const gl={createProgram:noop,createShader:noop,attachShader:noop,compileShader:noop,linkProgram:noop,
   shaderSource:(_,s)=>src.push(s)}
 const params={...T.ShaderLib.standard,uniforms:{},defines:mesh.material.defines,shaderType:mesh.material.type,
   shaderName:'Wardrobe',skinning:true,map:true,mapUv:'uv',opaque:true,precision:'highp',envMapCubeUVHeight:null,
   toneMapping:T.NoToneMapping,outputColorSpace:T.LinearSRGBColorSpace,numDirLights:1,numPointLights:2,
   numSpotLights:0,numSpotLightShadows:0,numDirLightShadows:1,numPointLightShadows:0,
   numSpotLightMaps:0,numSpotLightShadowsWithMaps:0,numRectAreaLights:0,numHemiLights:0,
   numLightProbes:0,numClippingPlanes:0,numClipIntersection:0}
 mesh.material.onBeforeCompile(params)
 new WebGLProgram({getContext:()=>gl},'',params,{})
 assert.match(src[0],/attribute vec2 garment/)
 assert.match(src[1],/vCloth.y\*shoeOn/)
 assert.doesNotMatch(src[1],/#include/)
 hero.dye(0x92291c,0xe9c477,3)
 assert.equal(params.uniforms.style.value,3)
 assert.equal(params.uniforms.shoeTint.value.getHex(),0xe9c477)
 hero.dye(null)
 assert.equal(params.uniforms.style.value,0)
 assert.equal(params.uniforms.shoeOn.value,0)
})
