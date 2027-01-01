import {survivalMotion} from './assets/people/survivalMotion.js'
import {dressSurvival} from './assets/people/survivalSurface.js'
import {survivalModel,bundledHero,reserveHero,belongsTo} from './assets/people/survival.js'
import {unpackJSON} from './bytes.js'
import {loadPackedModel} from './packedModel.js'
import * as T from 'three'
import {stair,tread,step,treadHeight,rise} from './armory.js'
import {bodyMotion} from './bodyMotion.js'

const {damp,smoothstep,lerp}=T.MathUtils
const tau=2*Math.PI

// Bip01 uses +X down each leg, with the knee bending around -Z. Retarget the
// walk in player space so a longer stride never scales the mesh or leg bones.
export function rocketboxLegs(root,model,scaled=false){
 const frame=scaled?new T.Matrix4():null,scale=scaled?new T.Vector3():null
 const vec=()=>new T.Vector3(),quat=()=>new T.Quaternion()
 const x=new T.Vector3(1,0,0),z=new T.Vector3(0,0,1)
 // A flat shoe points local X down and local Y forward (-Z).
 const flat=new T.Quaternion(-.5,.5,-.5,.5)
 const up=new T.Vector3(0,1,0),inverseRoot=quat(),base=vec()
 const legs=[1,-1].map(side=>{
  const bones=['Thigh','Calf','Foot','Toe0'].map(name=>
   model.getObjectByName('Bip01_'+(side>0?'R':'L')+'_'+name))
  const [,calf,foot]=bones
  const rest=root.worldToLocal(foot.getWorldPosition(vec()))
  const restQ=root.getWorldQuaternion(quat()).invert().multiply(foot.getWorldQuaternion(quat()))
  return {side,bones,rest,restQ,raw:bones.map(quat),a:calf.position.length(),b:foot.position.length(),
   anchor:vec(),offset:vec(),twist:0,planted:false}
 })
 const spine=legs[0].bones[0].parent
 const parent=quat(),inv=quat(),turn=quat(),joint=quat()
 const origin=vec(),hip=vec(),ankle=vec(),axis=vec()
 let solved=false
 function restore(reset){
  if(reset)for(const leg of legs){
   leg.planted=false
   leg.offset.setScalar(0)
   leg.twist=0
  }
  // AnimationMixer skips unchanged values, including a repeated frame.
  if(solved)for(const {bones,raw} of legs)
   for(let i=0;i<bones.length;i++)bones[i].quaternion.copy(raw[i])
  solved=false
 }
 // Plant each shoe on alternating physical treads. Progress comes from
 // distance along the flight, so stopping or reversing cannot skip a riser.
 function stairFoot(side,localZ,travel){
  const c=Math.cos(root.rotation.y),s=Math.sin(root.rotation.y)
  const toe=.252*Math.max(c,0)+.129*Math.max(-c,0)+.106*Math.abs(s)
  const station=(stair.start-localZ+.154)/tread
  const parity=side>0?0:1
  const j=2*Math.floor((station+.5-parity)/2)+parity
  const phase=Math.max(0,station-j-.5)
  const t=lerp(Math.round(phase),phase,smoothstep(travel,0,.85))
  const along=j+2*smoothstep(t,.16,.94)
  const high=j+smoothstep(t,0,.235)+smoothstep(t,.32,.58)
  const lift=.038*Math.sin(Math.PI*t)
  const h=T.MathUtils.clamp(step*high,0,rise)
  const depth=stair.start-along*tread+toe-localZ+(.5-side*.5)*.039*Math.abs(s)
  // The foot's forward axis follows the body, even in reverse or strafe.
  ankle.set(side*.098*c,h+.108+lift-treadHeight(localZ),depth)
    .applyQuaternion(inverseRoot)
 }
 function apply(cycle,metres,travel,running,lateral,forward,stairZ){
  model.position.y=.002
  const climbing=stairZ!==undefined
  if(travel<.0001&&!climbing)return
  const blend=smoothstep(travel,0,1)
  // Limit contact distance to what the two 40 cm segments can reach. At
  // running speed this leaves an aerial interval instead of stretching legs.
  const support=Math.min(.55*metres,.92)
  const long=smoothstep(support,.65,.92)
  const bounce=Math.sin(2*tau*cycle)
  const walkDrop=.012+long*(.020+.011*Math.cos(2*tau*cycle))
  model.position.y-=travel*lerp(walkDrop,.065+.041*bounce,running)
  if(climbing){
   const slope=T.MathUtils.clamp((stair.start-stairZ)*step/tread,0,rise)
   model.position.y=.002+slope-treadHeight(stairZ)
  }
  root.getWorldQuaternion(inverseRoot).invert()
  if(scaled){
   // Crowd members can have a different width and height. Remove that scale
   // before solving the chain in the instance's local metre space.
   spine.updateWorldMatrix(true,false)
   frame.copy(root.matrixWorld).invert().multiply(spine.matrixWorld).decompose(origin,parent,scale)
  }else{
   spine.getWorldQuaternion(parent).premultiply(inverseRoot)
   spine.getWorldPosition(origin).sub(root.getWorldPosition(axis)).applyQuaternion(inverseRoot)
  }
  for(const leg of legs){
   const {side,bones,raw,a,b,offset,anchor}=leg
   const [thigh,calf,foot,toe]=bones
   for(let i=0;i<bones.length;i++)raw[i].copy(bones[i].quaternion)
   const d=(side>0?cycle:(cycle+.5)%1)*metres
   const stance=d/support,swing=Math.max(0,(d-support)/(metres-support))
   // Roll about the heel, then the ball. Between them the sole travels
   // backwards exactly one metre per metre of resolved player motion.
   const heel=.19*(1-smoothstep(stance,0,.18)+smoothstep(swing,.58,.85))
   const roll=.96*smoothstep(stance,.59,1)*(1-smoothstep(swing,.14,.71))
   const pitch=heel-roll,pivot=heel>0?-.046:.150
   const sin=Math.sin(pitch),cos=Math.cos(pitch)
   // Lift before bringing the toe through. Limit swing overshoot in flight
   // without changing the horizontal speed at touchdown and take-off.
   const arc=Math.sin(Math.PI*swing),free=(metres-support)*swing*(1-swing)
   const lift=arc*(.085+.165*running+arc*(.025+.17*running)*(1.7-1.95*swing))
   const glide=free*(1-2*swing)/(1+6*free)
   const along=Math.min(d,support)-support*smoothstep(swing,0,1)+glide
   // Shoulder aim fixes the torso to camera yaw. Project each planted
   // foot along the actual strafe/backpedal vector instead of walking ahead.
   const reach=along-support*.38
   base.set(side*lerp(.078,.052,running)-lateral*reach,0,forward*reach)
   // Hold the flat footprint across changes in stride and heading. Let it
   // go on the swing or at the joint limit during an abrupt reversal.
   // Pin the descending heel as well as the departing toe. A sudden stop
   // shortens the stride even if the next frame straddles the loop seam.
   const planted=(swing<.05||swing>.95)&&lift<.008&&travel>.90
   if(planted&&leg.planted){
    offset.copy(anchor).sub(root.position).applyQuaternion(inv.copy(root.quaternion).invert())
    if(scaled)offset.divide(root.scale)
    offset.sub(base)
    offset.y=0
    offset.clampLength(0,.36)
    leg.twist=T.MathUtils.clamp(leg.yaw-root.rotation.y,-.35,.35)
   }
   if(planted){
    anchor.copy(base).add(offset)
    if(scaled)anchor.multiply(root.scale)
    anchor.applyQuaternion(root.quaternion).add(root.position)
    leg.yaw=root.rotation.y+leg.twist
   }
   leg.planted=planted
   const hold=smoothstep(travel,0,.90)*(1-smoothstep(swing,.05,.42)+smoothstep(swing,.8,.95))
   if(!hold){offset.setScalar(0);leg.twist=0}
   turn.setFromAxisAngle(up,leg.twist*hold)
   ankle.set(0,.108*cos-pivot*sin+lift,.108*sin+pivot*(cos-1))
    .applyQuaternion(turn).add(base).addScaledVector(offset,hold)
   // Blend ankle positions before solving. Interpolating bent knees directly
   // can push the sole through the ground on the way back to idle.
   const stepHeight=T.MathUtils.clamp(ankle.distanceTo(leg.rest)*.75,.075,.12)
   ankle.lerp(leg.rest,1-blend)
   ankle.y+=stepHeight*travel*(1-travel)
   foot.quaternion.copy(turn).multiply(joint.setFromAxisAngle(x,pitch)).multiply(flat).slerp(leg.restQ,1-blend)
   if(climbing){
    leg.planted=false
    stairFoot(side,stairZ,travel)
    foot.quaternion.copy(flat)
   }
   hip.copy(thigh.position).applyQuaternion(parent).add(origin)
   ankle.sub(hip)
   // Keep the clip's thigh twist. Solve knee flexion by cosine law, aim the
   // resulting hip-to-ankle vector, then counter-rotate foot and toes.
   const bend=Math.acos(T.MathUtils.clamp((ankle.lengthSq()-a*a-b*b)/(2*a*b),-1,1))
   calf.quaternion.setFromAxisAngle(z,-bend)
   axis.set(a+b*Math.cos(bend),-b*Math.sin(bend),0).normalize()
   joint.multiplyQuaternions(parent,thigh.quaternion)
   ankle.applyQuaternion(inv.copy(joint).invert()).normalize()
   turn.setFromUnitVectors(axis,ankle)
   thigh.quaternion.multiply(turn)
   joint.multiply(turn).multiply(calf.quaternion).invert()
   foot.quaternion.premultiply(joint)
   toe.quaternion.setFromAxisAngle(z,Math.PI/2+(climbing?0:roll*(1-smoothstep(swing,.05,.29))*blend))
   if(!climbing&&travel<.04)for(let i=0;i<bones.length;i++)
    bones[i].quaternion.slerp(raw[i],1-smoothstep(travel,0,.04))
  }
  solved=true
 }
 return {restore,apply}
}

// Rocketbox is a separate 80-joint Bip01 rig. The animation archive is kept as
// a small gzip JSON sidecar so the model GLB can retain Meshopt and WebP data
// while only idle and walk tracks enter the single-file sample.
async function setupRocketboxSkin(hero,{scene:model,survival},animationTag){
 const meshes={},materials=[],bodyMaterials=[]
 model.traverse(o=>{
  if(!o.isSkinnedMesh)return
  o.frustumCulled=false
  o.castShadow=true
  o.receiveShadow=true
  const list=Array.isArray(o.material)?o.material:[o.material]
  for(const material of list){
   if(!material)continue
   materials.push(material)
   if(material.name)meshes[material.name]=o
   if(material.name==='m024_body')bodyMaterials.push(material)
  }
 })
 const animationData=unpackJSON(animationTag.textContent)
 if(animationData.format!=='rocketbox-animation-v1')throw Error('主角动画数据格式不受支持')
 const clips=Object.fromEntries(animationData.clips.map(data=>[data.name,T.AnimationClip.parse(data)]))
 const idleClip=clips.idle_breathe,walkClip=clips.walk
 if(!idleClip||!walkClip)throw Error('主角缺少 Rocketbox idle/walk 动画')
 // Measure one stride before removing root motion (1.214 m in 1.2 s).
 const pelvis=walkClip.tracks.find(t=>t.name==='Bip01_Pelvis.position').values
 const nativeStride=pelvis[pelvis.length-1]-pelvis[2]
 const nativeSpeed=nativeStride/walkClip.duration
 // Root motion is owned by the game physics. Keep the pelvis lift for the
 // gait, while removing the archive's forward translation to avoid doubling it.
 for(const clip of [idleClip,walkClip])for(const track of clip.tracks){
  if(track.name==='Bip01_Pelvis.position')for(let i=0;i<track.values.length;i+=3){
   track.values[i]=0
   track.values[i+2]=0
  }
 }
 const runClip=walkClip.clone()
 runClip.name='walk_accelerated'
 const mixer=new T.AnimationMixer(model)
 const actions={
  Idle:mixer.clipAction(idleClip),
  Walk:mixer.clipAction(walkClip),
  Run:mixer.clipAction(runClip),
 }
 for(const [name,action] of Object.entries(actions))if(action){
  action.play().paused=true
  action.setEffectiveWeight(name==='Idle'?1:0)
 }
 mixer.update(0)
 model.name='Rocketbox_Male_Adult_10'
 // Rocketbox's rest pose faces +Z. The game player faces -Z.
 model.rotation.y=Math.PI
 model.position.y=.002
 hero.root.add(model)
 const motion=bodyMotion(model,hero.grip,hero.carry)
 hero.carryPose=motion.carryPose
 const style={value:0},shoeTint={value:new T.Color(0)},shoeOn={value:0}
 if(survival)dressSurvival(survival,{style,shoeTint,shoeOn})
 else{
  // Use the rig's existing garment boundaries. One extra attribute, no
  // texture changes, extra draws or material swaps when changing outfits.
  const body=meshes.m024_body,geo=body.geometry
  const {skinIndex,skinWeight,position}=geo.attributes
  const mask=new T.BufferAttribute(new Uint8Array(position.count*2),2,true)
  const regions=body.skeleton.bones.map(b=>/Foot|Toe/.test(b.name)?2:
    /Spine|Clavicle|UpperArm|Forearm|Neck/.test(b.name)?1:0)
  for(let i=0;i<position.count;i++){
    let jacket=0,shoes=0
    for(let j=0;j<4;j++){
      const r=regions[skinIndex.getComponent(i,j)],w=skinWeight.getComponent(i,j)
      if(r===1)jacket+=w
      if(r===2)shoes+=w
    }
    mask.setXY(i,Math.min(1,jacket*1.4),Math.min(1,shoes*1.6))
  }
  geo.setAttribute('garment',mask)
  for(const mat of bodyMaterials)mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{style,shoeTint,shoeOn})
    shader.vertexShader='attribute vec2 garment; varying vec3 vCloth;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvCloth=vec3(garment,position.y);')
    shader.fragmentShader='varying vec3 vCloth; uniform float style,shoeOn; uniform vec3 shoeTint;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec3 coatTint=diffuseColor.rgb;
        diffuseColor.rgb=vec3(1.);
        #include <map_fragment>
        float lightness=dot(diffuseColor.rgb,vec3(.25,.6,.15));
        if(style>0.){
          float stripe=abs(vCloth.z-.29);
          if(style==2.)coatTint=mix(coatTint,vec3(.022,.055,.083),smoothstep(.32,.34,vCloth.z));
          if(style==3.&&stripe<.024||style==4.&&abs(stripe-.059)<.018)coatTint=vec3(.91,.73,.42);
          diffuseColor.rgb=mix(diffuseColor.rgb,coatTint*(.09+lightness*1.85),vCloth.x);
        }
        diffuseColor.rgb=mix(diffuseColor.rgb,shoeTint*(.085+lightness*1.7),vCloth.y*shoeOn);
      `)
  }
 }
 const originalBody=bodyMaterials.map(material=>material.color.getHex())
 hero.dye=(hex,shoe,pattern=1)=>{
  style.value=hex?pattern:0
  shoeOn.value=shoe?1:0
  shoeTint.value.setHex(shoe||0)
  const color=hex||originalBody[0]||0xffffff
  for(const material of bodyMaterials)material.color.setHex(color)
 }
 const legs=rocketboxLegs(hero.root,model)
 const pilot=survival&&survivalMotion(hero,model,meshes,motion)
 let running=0,moving=0,metres=nativeStride,lateral=0,forward=1
 function stride(dt,distance){
  const speed=dt>0?distance/dt:0
  // Two steps per cycle. Increase stride as well as cadence for Shift and
  // equipment boosts. Integrate only distance left after wall collisions.
  const target=nativeStride+.36*(Math.min(speed,2.57)-nativeSpeed)
   +.52*Math.max(0,Math.min(speed,5.6)-2.57)+.42*Math.max(0,speed-5.6)
  metres=damp(metres,target,18,dt)
  running=damp(running,smoothstep(speed,2.57,4.8),18,dt)
  return tau*distance/metres
 }
 function sample(action,time,weight){
  if(!action)return
  action.time=((time%action.getClip().duration)+action.getClip().duration)%action.getClip().duration
  action.setEffectiveWeight(weight<.0001?0:weight)
 }
 function update(dt,phase,speed,jump,vy,state){
  const w=state.watching
  const planted=!(w&&w.phase!=='approach'&&(!w.place||w.place.top||w.phase==='seated')||state.sleep||state.ride||state.seat||state.down||jump>0||pilot&&state.boarding)
  motion.restore()
  legs.restore(!planted)
  moving=damp(moving,planted?smoothstep(speed,.045,.55):0,17,dt)
  const travel=moving
  const cycle=((phase/tau)%1+1)%1
  sample(actions.Idle,state.time||0,1-travel)
  // Right heel strike is frame 8 of 36. Align both actions to footstep audio.
  const time=(cycle+8/36)*walkClip.duration
  sample(actions.Walk,time,travel*(1-running))
  sample(actions.Run,time,travel*running)
  mixer.update(0)
  lateral=damp(lateral,state.stepSide??0,21,dt)
  forward=damp(forward,state.stepForward??1,21,dt)
  if(planted)legs.apply(cycle,metres,travel,running,lateral,forward,state.stairZ)
  motion.apply(dt,state.time||0,phase,speed,state,jump,vy)
  pilot?.pose(dt,phase,running*travel,jump,vy,state)
  hero.guns.forEach((g,i)=>g.visible=!state.boarding&&!state.fishing&&i+1===state.gun&&(!state.ride||state.ride.skate||state.aim))
 }
 return {model,meshes,materials,actions,stride,update,pilot,
  animationClips:clips,
  activeRoot:model}
}

export async function loadHeroSkin(hero,tag,animationTag,survival=null,crowdTag=null){
 let parsed
 if(survival){
  try{parsed=await survivalModel(survival)}
  catch(err){console.warn('指定的 Survival 模型无效，继续加载内嵌主角',err)}
 }
 let selected=!!parsed,fallback=false
 if(!parsed&&tag.textContent.startsWith('.')){
  try{parsed=await bundledHero(tag.textContent);selected=true}
  catch(error){
   if(!crowdTag)throw error
   console.warn('Survival 加载失败，使用本地备用骨架',error)
   parsed=await reserveHero(crowdTag)
   fallback=true
  }
 }
 parsed??=await loadPackedModel(tag.textContent)
 tag.remove()
 const skin=await setupRocketboxSkin(hero,parsed,animationTag)
 if(selected)skin.model.name='Survival_Bip01'
 if(fallback)skin.model.name='Rocketbox_Male_Adult_07'
 animationTag.remove()
 return skin
}

// Bake the view arm once from the loaded player forearm and hand. Reuse
// the actual UVs and body material so clothing changes persist in first person.
export function firstPersonArm(hero){
 const mesh=hero.skin.meshes.m024_body,geo=mesh.geometry
 hero.root.updateMatrixWorld(true)
 const wrist=hero.grip.parent,fore=wrist.parent
 const inverse=fore.matrixWorld.clone().invert().multiply(mesh.matrixWorld)
 const origin=wrist.position
 const position=[],uv=[],garment=[],index=[],ids=new Map()
 const part=mesh.skeleton.bones.map(b=>belongsTo(b,fore))
 const v=new T.Vector3()
 function vertex(i){
  if(ids.has(i))return ids.get(i)
  const id=position.length/3
  ids.set(i,id)
  mesh.getVertexPosition(i,v).applyMatrix4(inverse).sub(origin)
  const curl=Math.max(0,v.x-.084)
  position.push(.022-v.z-.59*curl,-.067-v.y-.48*curl,.069-v.x+.77*curl)
  if(geo.attributes.garment)garment.push(geo.attributes.garment.getX(i),0)
  uv.push(geo.attributes.uv.getX(i),geo.attributes.uv.getY(i))
  return id
 }
 const use=i=>part[geo.attributes.skinIndex.getX(i)]
 const tri=geo.index.array
 for(let i=0;i<tri.length;i+=3){
  const a=tri[i],b=tri[i+1],c=tri[i+2]
  if(use(a)&&use(b)&&use(c))index.push(vertex(a),vertex(b),vertex(c))
 }
 const cut=new T.BufferGeometry()
 cut.setAttribute('position',new T.Float32BufferAttribute(position,3))
 cut.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 if(garment.length)cut.setAttribute('garment',new T.Float32BufferAttribute(garment,2))
 if(geo.attributes.region){
  for(const name of ['region','color','position']){
   const src=geo.attributes[name],n=src.itemSize
   const dst=new src.array.constructor(n*ids.size)
   for(const [i,j] of ids)dst.set(src.array.subarray(i*n,i*n+n),j*n)
   cut.setAttribute(name==='position'?'sleeveRest':name,new T.BufferAttribute(dst,n,src.normalized))
  }
 }
 cut.setIndex(index)
 cut.computeVertexNormals()
 return new T.Mesh(cut,mesh.material)
}
