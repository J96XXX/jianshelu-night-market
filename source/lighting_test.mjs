// CPU tests. Exercise r171's shadow traversal and shader source generation
// at the renderer boundary without claiming driver compilation or GPU time.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as T from 'three'
import {WebGLShadowMap} from 'three/src/renderers/webgl/WebGLShadowMap.js'
import {WebGLProgram} from 'three/src/renderers/webgl/WebGLProgram.js'
import evening from './evening.js'
import {unpackDeltas} from './bytes.js'
import {harborWater} from './sea.js'
import {surfaceUniforms} from './surfaceMaps.js'

globalThis.document={getElementById:()=>({
  textContent:fs.readFileSync('../resources/port/collision.json','utf8'),remove(){}
})}
const {offsetX,offsetZ}=await import('./portGround.js')
const {makeLighting,lightingUniforms,bindEnvironment}=await import('./lighting.js')
const {cityMaterial}=await import('./city.js')
const {portMaterial}=await import('./harbor.js')

test('local RGBE directional integral, PMREM dimensions and equirectangular fallback',()=>{
  const u=lightingUniforms(),raw=unpackDeltas(evening,4)
  const pmrem=new T.Texture({width:336,height:256})
  pmrem.mapping=T.CubeUVReflectionMapping
  bindEnvironment(u,raw,256,128,pmrem)
  assert.equal(u.skyMap.value,pmrem)
  assert.deepEqual(u.skyLayout.value.toArray(),[1/336,1/256,6])
  const [avg,,y]=u.skyLobes.value
  assert.ok(avg.distanceTo(new T.Vector3(.179607,.204043,.266343))<.00001)
  assert.ok(y.z>.2&&y.x>.1&&y.y>.13)
  const prior=u.skyLobes.value.map(v=>v.clone())
  const fallback=new T.Texture({width:256,height:128})
  fallback.mapping=T.EquirectangularReflectionMapping
  bindEnvironment(u,raw,256,128,fallback)
  assert.equal(u.skyMap.value,fallback)
  assert.equal(u.skyLayout.value.z,0)
  assert.deepEqual(u.skyLobes.value,prior)
})

const noop=()=>{}
function rig(compact=false){
  const calls=[]
  const renderer={
    state:{setBlending:noop,buffers:{color:{setClear:noop},depth:{setTest:noop}},setScissorTest:noop,viewport:noop},
    getRenderTarget:noop,getActiveCubeFace:noop,getActiveMipmapLevel:noop,setRenderTarget:noop,clear:noop,
    renderBufferDirect(cam,scene,g,depth,obj){
      assert.equal(depth.depthPacking,T.RGBADepthPacking)
      calls.push([obj,g.drawRange.count])
    }
  }
  const maps=renderer.shadowMap=new WebGLShadowMap(renderer,{update:o=>o.geometry},{maxTextureSize:4096})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const u={...lightingUniforms(),night:{value:1},rain:{value:0}}
  const box=()=>new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial())
  const mesh=box(),hero=new T.Group(),body=box(),lens=box(),car=box(),npc=box(),far=box(),local=box()
  lens.material.transparent=true
  hero.add(body,lens)
  const quay=new T.Group()
  quay.position.x=offsetX;quay.position.z=offsetZ
  quay.add(local)
  local.position.set(2,1.64,25)
  car.position.z=2
  npc.position.z=3
  far.position.z=80
  scene.add(mesh,hero,car,npc,far,quay)
  const chunk={kind:'solid',texture:-1,bike:-1,mesh,large:12,box:new T.Box3().setFromObject(mesh)}
  const city={stalls:[[3.2,0]],shops:[[-7.38,0]],chunks:[chunk]}
  const lights=makeLighting(scene,renderer,u,city,compact)
  lights.track(hero,{vehicles:[{model:{root:car}}],people:[npc,far].map(root=>({actor:{root}}))})
  lights.trackPier([local])
  const key=scene.children.find(o=>o.isDirectionalLight)
  function frame(dock=false,dt=.1){
    lights.update(camera,dock,dt)
    scene.updateMatrixWorld()
    calls.length=0
    maps.render(key.castShadow?[key]:[],scene,camera)
  }
  return {u,lights,hero,body,lens,car,npc,far,local,scene,key,maps,calls,mesh,frame}
}

test('PCF caster selection, map lifetime, LOD restoration and reflection reuse',()=>{
  const {lights,frame,u,maps,calls,key,body,lens,car,npc,far,mesh}=rig()
  lights.quality(1,3)
  frame()
  assert.equal(maps.type,T.PCFShadowMap)
  assert.equal(key.shadow.map.width,1024)
  assert.equal(u.sunDepth.value,key.shadow.map.depthTexture)
  assert.equal(u.sunDepth.value.compareFunction,T.LessEqualCompare)
  assert.equal(u.sunDepth.value.minFilter,T.LinearFilter)
  assert.equal(key.shadow.map.texture.minFilter,T.NearestFilter)
  assert.ok(u.sunFilter.value.x>0)
  assert.equal(u.sunMatrix.value,key.shadow.matrix)
  assert.equal(calls.find(([m])=>m===mesh)[1],12)
  assert.equal(mesh.geometry.drawRange.count,Infinity)
  for(const obj of [body,car,npc]){
    assert.ok(calls.some(([m])=>m===obj))
    assert.equal(obj.receiveShadow,true)
  }
  assert.ok(!lens.castShadow&&!far.castShadow)
  const map=key.shadow.map
  maps.autoUpdate=false
  frame()
  assert.equal(calls.length,0)
  assert.equal(map,key.shadow.map)
  maps.autoUpdate=true
  let disposed=false
  map.addEventListener('dispose',()=>{disposed=true})
  lights.quality(0,3)
  frame()
  assert.ok(!disposed)
  assert.equal(key.shadow.map.width,512)
  const automaticMap=key.shadow.map
  assert.equal(u.sunFilter.value.x,0)
  assert.ok(u.sunFilter.value.w>0)
  automaticMap.addEventListener('dispose',()=>{disposed=true})
  for(const [scale,enabled] of [[2,true],[1,false],[2,false],[3,true]]){
    lights.quality(0,scale)
    frame(false,1/120)
    assert.equal(maps.enabled,enabled)
    if(scale===3)assert.ok(calls.some(([o])=>o===mesh))
  }
  assert.equal(key.shadow.map,automaticMap)
  assert.equal(u.sunDepth.value,automaticMap.depthTexture)
  lights.quality(1,3)
  frame(false,1/120)
  assert.ok(calls.some(([o])=>o===mesh))
  assert.equal(key.shadow.map,map)
  assert.equal(u.sunDepth.value,map.depthTexture)
  assert.ok(!disposed)
  lights.quality(2,3)
  frame()
  assert.equal(key.shadow.map,null)
  assert.equal(u.sunDepth.value.image.width,1)
  assert.equal(u.sunDepth.value.compareFunction,T.LessEqualCompare)
  assert.equal(u.sunFilter.value.x,0)
  assert.equal(calls.length,0)
  assert.ok(!car.castShadow&&!mesh.castShadow)
  const mobile=rig(true)
  mobile.lights.quality(0,3)
  mobile.frame()
  assert.equal(mobile.maps.enabled,false)
  assert.ok(mobile.u.lampRGB.value[0].length()>0)
})

test('light-space texel alignment, player tracking and pier world offset',()=>{
  const {lights,frame,u,hero,key,local,npc}=rig()
  lights.quality(1,3)
  frame()
  const probe=()=>new T.Vector3(1,0,0).applyMatrix4(u.sunMatrix.value)
  const before=probe()
  hero.position.x+=.002
  frame()
  const after=probe()
  assert.ok(Math.hypot(after.x-before.x,after.y-before.y)<1e-9)
  hero.position.set(offsetX+2,1.64,offsetZ+25)
  frame(true)
  const q=hero.position.clone().applyMatrix4(u.sunMatrix.value)
  assert.ok(Math.abs(q.x-.5)<=.5/1024&&Math.abs(q.y-.5)<=.5/1024&&q.z>0&&q.z<1)
  assert.ok(local.castShadow&&!npc.castShadow)
  assert.ok(key.position.clone().sub(key.target.position).normalize().distanceTo(u.keyDirection.value)<1e-9)
  assert.ok(u.lampPos.value.every(v=>v.z===offsetZ+25.4))
  assert.equal(new Set(u.lampPos.value.map(v=>v.x)).size,2)
})

test('dusk, clear night and rain keep two bounded emitters and distinct colours',()=>{
  const {scene,lights,u,frame,hero}=rig()
  lights.quality(1,3)
  const temps=[]
  for(const [night,rain] of [[0,0],[1,0],[1,1]]){
    u.night.value=night
    u.rain.value=rain
    for(let i=0;i<24;i++)frame()
    const rgb=u.keyTint.value
    assert.equal(rgb.x>rgb.z,!night)
    temps.push(u.sunFilter.value.w)
    assert.ok(scene.environmentIntensity>.8&&scene.environmentIntensity<1.2)
    assert.equal(scene.children.filter(o=>o.isPointLight).length,2)
    assert.ok(u.lampRGB.value[0].x>u.lampRGB.value[0].z)
    for(const v of [rgb,u.skyTint.value,...u.lampRGB.value,...u.lampPos.value])
      assert.ok(v.toArray().every(Number.isFinite))
  }
  assert.ok(temps[0]>temps[1]&&temps[1]>temps[2])
  hero.position.x=-8
  frame()
  assert.ok(u.lampPos.value[0].x< -7&&u.lampRGB.value[1].length()===0)
  hero.position.set(offsetX+2,1.64,offsetZ+25)
  frame(true)
  assert.ok(u.lampRGB.value[0].z/u.lampRGB.value[0].x>.65)
})

// Intercept sources at gl.shaderSource after Three injects its prefixes,
// resolves includes and unrolls loops. No WebGL context is used here.
function shaderSources(material){
  const sources=[]
  const gl={createProgram:noop,createShader:noop,attachShader:noop,compileShader:noop,linkProgram:noop,
    shaderSource:(_,s)=>sources.push(s)}
  new WebGLProgram({getContext:()=>gl},'',{
    ...material,precision:'highp',shaderType:material.type,shaderName:'Surface',
    envMapCubeUVHeight:null,toneMapping:T.NoToneMapping,outputColorSpace:T.LinearSRGBColorSpace,
    numDirLightShadows:1,numDirLights:2,numPointLights:2,numClippingPlanes:0,numClipIntersection:0
  },{})
  return sources
}

test('opaque street walls use declared GLSL part constants and write depth',()=>{
  // Walls and market fixtures share the same untextured solid batches.
  const walls=cityMaterial(null,'solid',false,true)
  const facade=cityMaterial(new T.Texture(),'solid',false,true)
  for(const mat of [walls,facade]){
    assert.equal(mat.transparent,false)
    assert.equal(mat.depthWrite,true)
    assert.equal(mat.depthTest,true)
    assert.equal(mat.alphaTest,0)
    assert.doesNotMatch(mat.fragmentShader,/\bdiscard\b/)
  }
  const [,frag]=shaderSources(walls)
  const declared=new Set(Array.from(frag.matchAll(/const int (PART_\w+)\s*=/g),m=>m[1]))
  const uses=Array.from(frag.matchAll(/\bvPart\s*(?:==|>=)\s*([\w.]+)/g),m=>m[1])
  assert.ok(uses.length>0)
  assert.deepEqual([...new Set(uses.filter(id=>id!=='0'&&!declared.has(id)))],[])
})

test('r171 expands shader chunks and binds lighting on all street variants, harbor and sea',async()=>{
  const texture=new T.Texture()
  const maps=await surfaceUniforms(128)
  const street=[
    [texture,'solid',false],[texture,'solid',true],[null,'solid',true],
    [null,'glass',true],[null,'pane',true],[texture,'road',true],
    [null,'leaf',false],[texture,'shadow',false]
  ].map(([img,kind,detail])=>cityMaterial(img,kind,false,detail))
  const u={...street[0].uniforms,...maps}
  const port=portMaterial(u,texture),sea=harborWater(u).material
  assert.equal(port.uniforms.origin.value,offsetZ)
  for(const mat of [...street,port,sea]){
    const [vert,frag]=shaderSources(mat)
    assert.ok(vert.includes('gl_Position')&&frag.includes('gl_FragColor'))
    assert.deepEqual((vert+frag).split("\n").filter(s=>/#include|undefined|NaN/.test(s)),[])
    assert.match(frag,/uniform highp sampler2DShadow sunDepth;/)
    assert.equal((frag.match(/depthTap\(p,-?[ab]\)/g)??[]).length,4)
    assert.match(frag,/vec4 textureCubeUV\(/)
    const bound={...maps,...mat.uniforms}
    for(const [,fields] of (mat.vertexShader+mat.fragmentShader).matchAll(/^\s*uniform\s+(?:highp\s+)?\w+\s+([^;]+);/gm)){
      for(const name of fields.split(',')){
        const id=name.trim().split('[')[0]
        assert.ok(bound[id]&&'value' in bound[id],id)
      }
    }
    assert.equal(bound.sunMatrix,u.sunMatrix)
    assert.equal(bound.sunDepth,u.sunDepth)
    assert.equal(bound.skyMap,u.skyMap)
    assert.equal(bound.keyDirection,u.keyDirection)
    assert.ok((frag.match(/uniform\s+(?:highp\s+)?sampler/g)??[]).length<=6)
  }
})

test('warehouse and extended wire lights track the actual emitter rows with the existing two lights',async()=>{
  const {bays}=await import('./quayFronts.js')
  const {hero,frame,u,scene}=rig()
  for(const z of [-188,-174,50]){
    hero.position.set(3.55,0,z+.568)
    frame(false)
    assert.ok(u.lampPos.value.some(p=>Math.abs(p.z-z-.568)<.001&&p.y===4.32))
  }
  for(const {x,front,back} of bays)for(const z of [front+1.26,back-1.05]){
    hero.position.set(offsetX+x,1.82,offsetZ+z)
    frame(true)
    assert.ok(u.lampPos.value.some(p=>Math.abs(p.z-z-offsetZ)<.001&&p.x===offsetX+x))
  }
  assert.equal(scene.children.filter(o=>o.isPointLight).length,2)
})

test('merged and instanced street fixtures bind the shared scans and downgrade together',async()=>{
  const {scanFixture}=await import('./fixtureScans.js')
  const {SCAN}=await import('./surfaceMaps.js')
  const u={surfaceColor:{value:{}},surfaceData:{value:{}},surfaceDetail:{value:1}}
  for(const kind of ['metal','stucco','concrete']){
    const m=scanFixture(new T.MeshStandardMaterial(),u,kind)
    const shader={...T.ShaderLib.standard,uniforms:{}}
    m.onBeforeCompile(shader)
    assert.equal(shader.uniforms.fixtureColor,u.surfaceColor)
    assert.equal(shader.uniforms.fixtureData,u.surfaceData)
    assert.equal(shader.uniforms.fixtureDetail,u.surfaceDetail)
    assert.ok(shader.fragmentShader.includes('vec3(tile,'+SCAN[kind]+'.)'))
    assert.match(shader.vertexShader,/instanceMatrix\*fixturePoint/)
    assert.match(shader.fragmentShader,/if\(fixtureDetail>\.5\)/)
    assert.ok(!m.transparent&&m.depthWrite)
  }
})

test('shadow depth passes are throttled at rest and refreshed immediately on a large move',()=>{
 for(const [tier,limit] of [[0,15],[1,24]]){
   const {lights,frame,hero,key,maps,scene,calls,mesh}=rig()
   lights.quality(tier,3)
   frame()
   const camera=new T.PerspectiveCamera()
   function render(){
     lights.update(camera,false,1/120)
     scene.updateMatrixWorld()
     calls.length=0
     maps.render([key],scene,camera)
     return calls.some(([o])=>o===mesh)
   }
   let updates=0
   for(let f=0;f<120;f++)if(render())updates++
   assert.equal(updates,limit)
   assert.ok(!render())
   hero.position.x+=1
   assert.ok(render())
 }
})

test('home switch removes pendant sources and restores them using the two existing point lights',async()=>{
 const {homeBay:b}=await import('./portGround.js')
 const {pendants}=await import('./homeLayout.js')
 const {hero,frame,scene}=rig()
 const lights=scene.children.filter(o=>o.isPointLight)
 const was=b.lit
 try{
   for(const [x,z] of pendants){
     hero.position.set(offsetX+b.x+x,b.y,offsetZ+b.z+z)
     for(const on of [true,false,true]){
       b.lit=on
       frame(true)
       assert.equal(lights.some(l=>l.intensity>0&&l.position.x===hero.position.x&&l.position.z===hero.position.z),on)
     }
   }
   assert.equal(lights.length,2)
 }finally{b.lit=was}
})

test('review | the point light follows the real tube, releases the slot after closing, and reopens at night',()=>{
 const {lights,scene,hero}=rig()
 const camera=new T.PerspectiveCamera()
 const lamp=new T.Vector3(2.82,2.17,.08)
 lights.alignCounters([{index:0,lamp,strip:{}}])
 hero.position.set(2,1.62,0)
 const points=scene.children.filter(p=>p.isPointLight)
 assert.equal(points.length,2)
 const emit=hour=>{
   lights.update(camera,false,.1,{hour,lamps:1,night:1})
   return points.some(p=>p.intensity>0&&p.position.equals(lamp))
 }
 assert.ok(emit(20)&&emit(1.9))
 assert.ok(!emit(2)&&!emit(4))
 assert.ok(emit(19))
})
