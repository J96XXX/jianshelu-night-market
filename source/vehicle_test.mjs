// CPU regression checks. Parse real kit models with an offline image stub.
// No GPU, browser input, or texture decoding is claimed by these tests.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {cityArchive} from './cityArchive.mjs'
import * as T from 'three'
import {WebGLProgram} from 'three/src/renderers/webgl/WebGLProgram.js'
import {PART,motorMap} from './vehicleSurface.js'
import {VEHICLE_GLBS,unpackKenneyGLB} from './kenney_assets.js'
import {makeKenneyCar} from './kenneyReference.mjs'
import {makeFleetCar,pulseBeacons} from './fleet.js'

const port='../resources/port/'
const {terrain,boxes,cylinders}=JSON.parse(fs.readFileSync(port+'collision.json','utf8'))
// SphereX terrain consists of 56x56 squares with the same diagonal.
const samples=Array(57*57)
for(let i=0;i<terrain.length;i+=3){
 const x=Math.round((terrain[i]+70)/2.5), z=Math.round((terrain[i+2]+70)/2.5)
 samples[x+57*z]=Math.round(terrain[i+1]*1000)
}
if(samples.includes(undefined))throw Error('Unexpected port terrain grid')
globalThis.self=globalThis
globalThis.document={
  getElementById:id=>id==='crossfade'?{animate(){}}:{textContent:JSON.stringify({boxes,cylinders,samples}),remove(){}},
  createElement:()=>({getContext:()=>({
    createRadialGradient:()=>({addColorStop(){}}),fillRect(){}
  })})
}
T.TextureLoader.prototype.load=function(url,ready){
  assert.match(url,/^data:image\//)
  const tex=new T.Texture()
  if(ready)queueMicrotask(()=>ready(tex))
  return tex
}
const {makeStreetChunks}=await import('./city.js')
const {offsetX:X,offsetZ:Z,roadZ,roadEnd,road,guide}=await import('./crossing.js')
const {initWorld}=await import('./world.js')

const {meta,read}=await cityArchive()
const bikePaints=[],scene=new T.Scene()
const records=meta.chunks.filter(c=>c.bike>=0&&c.kind==='solid')
const chunks=makeStreetChunks(scene,records,read,meta.textures,meta.bikes,bikePaints)
const city={...meta,scene,bikePaints,removed:new Set(),grid:read(Uint8Array,meta.grid)}
const world=initWorld(city)
const cars=world.vehicles.filter(v=>v.special||v.kind||v.portModel)
const materials=new Set()
function scan(model){
  model.root.traverse(o=>{if(o.isMesh&&o.material.isMeshStandardMaterial)materials.add(o.material)})
}
function roles(geo,parked=false){
  const a=parked?geo.attributes.bikeLocal:geo.attributes.motorPart
  const get=i=>parked?a.getW(i):a.getX(i)
  assert.equal(a.count,geo.attributes.position.count)
  const ix=geo.index.array,seen=new Set()
  for(let i=0;i<ix.length;i+=3){
    const role=get(ix[i])
    assert.equal(role,get(ix[i+1]))
    assert.equal(role,get(ix[i+2]))
    assert.ok(role>0)
    seen.add(role)
  }
  return seen
}

test('preserve all shop approaches, market stalls and original vendor homes',()=>{
  assert.equal(world.doors.length,61)
  assert.equal(world.stalls.length,75)
  assert.deepEqual(world.stalls.map(({x,z,name})=>[x,z,name]),meta.stalls)
  const staff=world.people.filter(p=>['cook','shop','buy'].includes(p.job))
  assert.equal(staff.filter(p=>p.job==='cook').length,58)
  assert.deepEqual(staff.map(({home,job})=>[home.x,home.z,home.angle,job]),meta.staff)
  for(const d of world.doors)for(let j=62;j<=d.depth*10;j++)
    assert.ok(!world.blocked(d.side*j/10,d.z),d.name)
})

test('all parked batches carry matching paint and continuous face labels',()=>{
  assert.equal(chunks.length,106)
  let bytes=0
  for(const c of chunks){
    const g=c.mesh.geometry, seen=roles(g,true)
    bytes+=g.attributes.bikeLocal.array.byteLength
    for(const part of ['paint','tire','seat','lens','glass','rim','chrome'])
      assert.ok(seen.has(PART[part]),c.bike+' '+part)
    assert.deepEqual(g.index.array,read(Uint16Array,c.attrs[4]))
    assert.ok(bikePaints[c.bike]?.isColor)
  }
  console.log('bike attributes',bytes,'B, shared texture',motorMap().image.data.byteLength,'B')
})

test('parking, fork and axle transforms, courier borrowing and reset',()=>{
  const vehicles=world.vehicles, count=vehicles.length
  let shared
  for(const v of vehicles.filter(v=>v.id>=0)){
    const at=[v.x,v.z,v.a]
    assert.ok(world.mount(v),'mount '+v.id)
    assert.ok(city.removed.has(v.id))
    assert.deepEqual(v.model.wheels.map(w=>w.name),['rolling0','rolling1'])
    const {root,wheels,steering}=v.model
    assert.equal(wheels[0].parent,steering)
    assert.equal(wheels[1].parent,root)
    let paint
    root.traverse(o=>{if(o.material?.color.equals(bikePaints[v.id]))paint=o})
    assert.ok(paint)
    shared??=paint.geometry
    assert.equal(paint.geometry,shared)
    scan(v.model)
    world.drive(v,1,.45,false,.05)
    assert.notEqual(steering.rotation.y,0)
    assert.equal(wheels[0].rotation.x,wheels[1].rotation.x)
    world.resetVehicles()
    assert.deepEqual([v.x,v.z,v.a],at)
    assert.equal(v.model,null)
    assert.equal(city.removed.size,0)
  }
  for(const c of world.couriers){
    const m=c.bike.model
    assert.ok(world.mount(c.bike))
    assert.ok(c.borrowed&&vehicles.includes(c.bike))
    world.resetVehicles()
    assert.ok(!c.borrowed&&!vehicles.includes(c.bike))
    assert.equal(c.bike.model,m)
    assert.equal(m.steering.rotation.y,0)
    assert.ok(m.wheels.every(w=>w.rotation.x===0))
    assert.equal(vehicles.length,count)
  }
  for(const v of vehicles)if(v.model)scan(v.model)
})

test('seven archived GLBs retain exact UVs and four rotating wheels, including service vehicles',async()=>{
  const originals=cars.map(v=>makeKenneyCar(v.kind||v.special||v.portModel))
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(new Set(cars.map(v=>v.kind||v.special||v.portModel)).size,7)
  assert.equal(cars.length,10)
  for(const v of cars){
    const k=v.kind||v.special||v.portModel
    const raw=Buffer.from(unpackKenneyGLB(VEHICLE_GLBS[k],'car'))
    const end=20+raw.readUInt32LE(12),doc=JSON.parse(raw.subarray(20,end))
    const {root,wheels}=originals[cars.indexOf(v)],seen=new Set()
    assert.equal(wheels.length,4,k)
    for(const node of doc.nodes.filter(n=>n.mesh!==undefined)){
      const o=root.getObjectByName(node.name),g=o.geometry
      const a=doc.accessors[doc.meshes[node.mesh].primitives[0].attributes.TEXCOORD_0]
      const start=end+8+(doc.bufferViews[a.bufferView].byteOffset||0)+(a.byteOffset||0)
      assert.deepEqual(Buffer.from(g.attributes.uv.array.buffer,g.attributes.uv.array.byteOffset,a.count*8),raw.subarray(start,start+a.count*8))
      assert.ok(o.material.map)
      const parts=roles(g)
      if(wheels.includes(o))assert.deepEqual(parts,new Set([PART.tire,PART.rim]))
      for(const id of parts)seen.add(id)
    }
    for(const role of ['glass','paint','lens','tire','rim'])assert.ok(seen.has(PART[role]),k+' '+role)
    scan(originals[cars.indexOf(v)])
  }
})

test('steer scooters and cars continuously around the bend, both ways, without parking or swapping models',()=>{
  const vehicles=[world.vehicles[0],world.vehicles.find(v=>v.kind==='sports'),...world.vehicles.filter(v=>v.series)]
  for(const v of vehicles){
    assert.ok(world.mount(v))
    const model=v.model,wheels=model.wheels.slice()
    Object.assign(v,{x:0,z:53,a:Math.PI,speed:0,steer:0})
    for(const dir of [1,-1]){
      if(dir<0){v.a=-Math.PI/2;v.speed=0}
      // Steer towards a look-ahead point. Never set the next world position.
      let s=dir>0?-13:roadEnd+118
      for(let frame=0;frame<5500;frame++){
        const q=road(s+dir*2.8)
        const angle=Math.atan2(q.x-v.x,v.z-q.z)-v.a
        const steer=Math.max(-1,Math.min(1,3*Math.atan2(Math.sin(angle),Math.cos(angle))))
        const {x,z}=v
        assert.equal(world.drive(v,v.speed<5?1:0,steer,false,1/120),0,'collision '+x+','+z)
        const step=Math.hypot(v.x-x,v.z-z)
        assert.ok(step<=.044)
        s+=dir*step
        assert.ok(Math.hypot(v.x-road(s).x,v.z-road(s).z)<1.45)
        if(dir>0?v.x>128:v.z<54)break
      }
      assert.ok(dir>0?v.x>128:v.z<54)
      assert.equal(model,v.model)
      wheels.forEach((w,i)=>assert.ok(w===v.model.wheels[i]&&w.rotation.x!==0))
    }
    world.resetVehicles()
  }
})

test('all fifteen cars start and reset in port, but can cross the boundary without losing state',()=>{
  const fleet=world.vehicles.filter(v=>v.car)
  assert.equal(fleet.filter(v=>!v.series).length,12)
  assert.equal(fleet.length,15)
  const homes=fleet.map(v=>[v.x,v.z,v.a])
  world.displayVehicles(50,null)
  assert.ok(fleet.every(v=>v.x>=X-70&&!v.model.root.visible&&!v.shadow.visible))
  for(const [i,v] of fleet.entries()){
    assert.ok(world.mount(v)&&world.exit(v))
    const model=v.model,wheels=model.wheels.slice()
    world.displayVehicles(v.z,v)
    assert.ok(model.root.visible&&v.shadow.visible)
    for(let j=0;j<192;j++)world.drive(v,1,0,false,1/120)
    assert.ok(v.speed>0&&model.wheels.every((w,k)=>w===wheels[k]&&w.rotation.x!==0))
    Object.assign(v,{x:X-66,z:Z-7,a:-Math.PI/2,speed:6})
    if(v.special)v.siren=true
    for(let j=0;j<160;j++)assert.equal(world.drive(v,1,0,false,1/120),0)
    assert.ok(v.x<X-70&&v.speed>6&&model===v.model&&(!v.special||v.siren))
    world.resetVehicles()
    assert.deepEqual([v.x,v.z,v.a],homes[i])
    assert.ok(!v.speed&&!v.siren)
  }
  for(const z of [-7,-24])for(let x=-37;x<=59;x+=.2)
    assert.ok(world.fits(fleet[0],X+x,Z+z,Math.PI/2),'through lane at '+x+','+z)
})

test('patrol heat and first aid leave the dispatch fleet parked',async()=>{
  const {createPatrol}=await import('./patrol.js')
  const state={player:{x:0,z:12},money:100}
  const patrol=createPatrol(scene,world,state,{toast(){}},{note(){}},{equip(){}})
  const fleet=world.vehicles.filter(v=>v.car)
  const homes=fleet.map(v=>[v.x,v.z])
  const p=world.people.find(q=>!q.fixed)
  p.down=6
  patrol.setHeat(3)
  patrol.notifyDown(p)
  let aid=false
  for(let i=0;i<210;i++){
    patrol.update(1/60,i/60)
    aid ||= patrol.rescue.active
    assert.deepEqual(fleet.map(v=>[v.x,v.z]),homes)
  }
  assert.ok(aid&&!p.down)
  patrol.reset()
})

test('AI and player beacons pulse independently and turn off',async()=>{
  for(const kind of ['police','ambulance']){
    const player=cars.find(v=>v.special===kind).model
    const ai=makeFleetCar(kind)
    await new Promise(resolve=>setImmediate(resolve))
    pulseBeacons(player,.11,true)
    pulseBeacons(ai,.31,true)
    const lamps=model=>model.root.userData.beacons
    assert.ok(lamps(player)[2].visible&&lamps(ai)[3].visible)
    pulseBeacons(player,.2,false)
    assert.ok(!lamps(player)[2].visible&&!lamps(player)[3].visible)
    assert.ok(lamps(ai)[3].visible)
    assert.ok(lamps(ai)[1].material.color.r>lamps(player)[1].material.color.r)
  }
})

test('r171 expands vehicle shaders and binds material inputs',async()=>{
  // This test can also run in isolation, without the earlier parking checks.
  for(const v of world.vehicles)if(v.model)scan(v.model)
  scan(world.couriers[0].bike.model)
  const originals=['sports','police','ambulance'].map(makeKenneyCar)
  await new Promise(resolve=>setImmediate(resolve))
  originals.forEach(scan)
  const variants=new Set()
  const noop=()=>{}
  for(const mat of [...materials,chunks[0].mesh.material]){
    const sources=[]
    const gl={createProgram:noop,createShader:noop,attachShader:noop,compileShader:noop,linkProgram:noop,
      shaderSource:(_,s)=>sources.push(s)}
    const shader=mat.isShaderMaterial?mat:{...T.ShaderLib[mat.isMeshPhysicalMaterial?'physical':'standard'],uniforms:{}}
    mat.onBeforeCompile(shader)
    if(!shader.uniforms.motorGrain)continue
    assert.equal(shader.uniforms.motorGrain.value,motorMap())
    if(shader.uniforms.motorRole)assert.ok(shader.uniforms.motorRole.value>0)
    variants.add(mat.customProgramCacheKey())
    new WebGLProgram({getContext:()=>gl},'',{
      ...shader,precision:'highp',shaderType:mat.type,shaderName:'Vehicles',
      envMapCubeUVHeight:null,toneMapping:T.NoToneMapping,outputColorSpace:T.LinearSRGBColorSpace,
      numHemiLights:1,numSpotLights:0,numSpotLightShadows:0,numSpotLightMaps:0,
      numSpotLightShadowsWithMaps:0,numPointLightShadows:0,numRectAreaLights:0,
      numDirLightShadows:1,numDirLights:2,numPointLights:2,numClippingPlanes:0,numClipIntersection:0
    },{})
    assert.match(sources[0],/motorID=/)
    assert.match(sources[1],/motorFinish\((diffuseColor|sampleColor)/)
    assert.deepEqual(sources.join('\n').split('\n').filter(line=>/#include|undefined|NaN/.test(line)),[])
  }
  assert.ok(variants.size>=5)
})

test('board uses a lighter mesh at distance, keeping pivots and restoring the original geometry',async()=>{
  const {makeBoard}=await import('./board.js')
  const old=document.createElement
  const gradient=()=>({addColorStop(){}})
  const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,
    createImageData:(w,h)=>({data:new Uint8ClampedArray(4*w*h)})},{get:(target,k)=>target[k]??(()=>{})})
  document.createElement=()=>({getContext:()=>ctx})
  let board
  try{board=makeBoard()}finally{document.createElement=old}
  const {root,wheels,setDistance}=board
  assert.equal(wheels.length,4)
  wheels.forEach((w,i)=>{w.rotation.x=i+.43})
  const pivots=wheels.map(w=>[...w.position.toArray(),...w.quaternion.toArray()])
  function visible(){
    const meshes=[]
    root.traverseVisible(o=>{if(o.isMesh)meshes.push(o.geometry)})
    return meshes
  }
  const full=visible()
  const tris=gs=>gs.reduce((sum,g)=>sum+(g.index?.count??g.attributes.position.count)/3,0)
  assert.equal(full.length,20)
  setDistance(5,false)
  const far=visible()
  assert.equal(far.length,8)
  assert.ok(tris(far)<tris(full)*.15)
  assert.equal(new Set(far.slice(-4)).size,1)
  for(const g of new Set(far)){
    for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite))
    assert.ok(g.index.array.every(i=>i<g.attributes.position.count))
  }
  for(const [d,low,expected] of [[4.2,false,far],[3.7,false,full],[4.2,false,full],
      [3,true,far],[2.5,true,far],[2,true,full],[3,true,far],[3,false,full]]){
    setDistance(d,low)
    const actual=visible()
    assert.ok(actual.length===expected.length&&actual.every((g,i)=>g===expected[i]))
    assert.deepEqual(wheels.map(w=>[...w.position.toArray(),...w.quaternion.toArray()]),pivots)
  }
  console.log('Board triangles and draws',tris(full),full.length,'to',tris(far),far.length)
})

test('parked vehicles have room to pull away under forward throttle',()=>{
  const stuck=[]
  for(const v of world.vehicles){
    try{
      assert.ok(world.mount(v))
      const {x,z}=v
      // Two physics steps per frame at 60 Hz, including the first second
      // after the old short acceleration checks finish.
      const steps=v.car?192:90
      for(let i=0;i<steps;i++)world.drive(v,1,0,false,1/120)
      if(!v.speed||Math.hypot(v.x-x,v.z-z)<(v.car?5:1.3))
        stuck.push(v.kind||v.special||v.portModel||v.id)
    }finally{
      world.resetVehicles()
    }
  }
  assert.deepEqual(stuck,[])
})

test('a courier can pass a pedestrian at the old taxi space with a parked obstacle',()=>{
  const taxi=world.vehicles.find(v=>v.kind==='taxi')
  const state={player:{x:0,y:.018,z:-34}}
  const c=world.couriers.find(c=>!c.intro&&c.dir===-1)
  try{
    // Exercise the old tight clearance in isolation. No car spawns here in play.
    Object.assign(taxi,{x:1.74,z:-34,a:-.035})
    c.bike.x=.63
    c.bike.z=taxi.z+5
    for(let i=0;i<540;i++){
      world.pedestrians(1/90,i/90,state)
      assert.ok(Math.hypot(c.bike.x,c.bike.z-taxi.z)>.8)
    }
    assert.ok(c.bike.z<taxi.z-2,'courier stalled at '+c.bike.z)
  }finally{
    world.resetVehicles()
  }
})

test('walkers leave stools and resume moving after reaching a destination',async()=>{
  const {createEcology}=await import('./ecology.js')
  const scene=new T.Scene()
  const world=initWorld({...city,scene,removed:new Set()})
  const state={player:{x:-.43,z:50},time:0,weather:'night'}
  const ecology=createEcology(scene,world,state)
  const seated=ecology.agents.filter(a=>a.p.sit)
  assert.equal(seated.length,4)
  // Use the real collision grid. The stool centres themselves are solid.
  for(const a of seated)a.wait=.1
  const step=()=>ecology.update(1/90,state.time+=1/90)
  for(let i=0;i<20;i++)step()
  const start=seated.map(({p})=>({x:p.x,z:p.z}))
  for(const a of seated){
    assert.equal(a.stateName,'stroll')
    assert.equal(a.arrived,false)
    assert.ok(!world.blocked(a.p.x,a.p.z,.18))
  }
  for(let i=0;i<180;i++)step()
  seated.forEach(({p},i)=>assert.ok(Math.hypot(p.x-start[i].x,p.z-start[i].z)>.4))
})

test('walkers recover from blocked destinations during a dry, rainy and dry cycle',async()=>{
  const {createEcology}=await import('./ecology.js')
  const scene=new T.Scene()
  const world=initWorld({...city,scene,removed:new Set()})
  const state={player:{x:-.43,y:.018,z:50},time:0,weather:'night'}
  const ecology=createEcology(scene,world,state)
  const checkpoints=new Map()
  assert.equal(ecology.agents.length,43)
  for(let frame=0;frame<90*100;frame++){
    state.weather=state.time>25&&state.time<65?'rain':'night'
    // Travel down the street and back across the head LOD and culling
    // distances, in the same update order as the game.
    state.time=(frame+1)/90
    state.player.z=49-219*(.5-.5*Math.cos(2*Math.PI*state.time/100))
    ecology.update(1/90,state.time)
    world.pedestrians(1/90,state.time,state)
    for(const {p,arrived,stateName} of ecology.agents){
      if(p.actor.root.visible)assert.equal(p.actor.root.position.z,p.z)
      const last=checkpoints.get(p)
      // Intentional waits at stalls, tables, music and shelter are allowed.
      if(arrived||!last||Math.hypot(p.x-last.x,p.z-last.z)>.2){
        checkpoints.set(p,{x:p.x,z:p.z,time:state.time})
      }else if(state.time-last.time>8){
        assert.fail('Walker '+p.i+' stuck in '+stateName+' at '+[p.x,p.z])
      }
    }
  }
})

test('delivery rider follows the physical curve and returns without crossing solids',()=>{
  world.resetVehicles()
  const c=world.couriers[0],v=c.bike
  const state={player:{x:1.9,y:0,z:10}}
  let reached=false
  try{
    for(let i=0;i<3400;i++){
      const {x,z}=v
      world.pedestrians(1/30,i/30,state)
      if(c.trip!=null){
        assert.ok(Math.hypot(v.x-x,v.z-z)<.22)
        assert.ok(!world.wall(v.x,v.z,.31))
      }
      if(v.x>X-41)reached=true
      if(reached&&v.z<55)break
    }
    assert.ok(reached&&v.z<55,JSON.stringify([v.x,v.z,c.trip]))
  }finally{world.resetVehicles()}
})

test('a displaced pedestrian can return through the street gate with and without Yuka steering',async()=>{
 const {createEcology}=await import('./ecology.js')
 const {advanceCrowd}=await import('./crowd.js')
 const scene=new T.Scene(),w=initWorld({...city,scene,removed:new Set()})
 const state={player:{x:0,z:56},time:0,weather:'night'}
 const ecology=createEcology(scene,w,state)
 const a=ecology.agents.find(q=>q.stateName==='stroll'&&!q.arrived)
 const p=a.p
 Object.assign(p,{x:0,z:65.9,dir:-1,ecoActive:false})
 for(let i=0;i<250;i++)advanceCrowd([p],[],.01,state.time+=.01,state,w.blocked,w.clear)
 assert.ok(p.z<65,'crowd still at '+p.z)
 p.z=65.9
 a.target.set(0,0,48)
 a.v.velocity.set(0,0,-1)
 a.timer=30
 for(let i=0;i<700;i++)ecology.update(.01,state.time+=.01)
 assert.ok(p.z<62,'Yuka still at '+p.z)
})
test('a seated witness or target is not teleported into the player when a dispute starts',async()=>{
 const {createEcology}=await import('./ecology.js')
 const scene=new T.Scene(),w=initWorld({...city,scene,removed:new Set()})
 const state={player:{x:0,z:50},time:0,weather:'night'}
 const ecology=createEcology(scene,w,state)
 const {p}=ecology.agents.find(a=>a.p.sit)
 const {x,z}=p
 state.player.x=x-Math.sign(x)*1.1;state.player.z=z
 p.focus=state.player
 ecology.update(.01,.01)
 assert.ok(Math.hypot(p.x-x,p.z-z)<.08&&p.sit,'jump from stool '+Math.hypot(p.x-x,p.z-z))
 p.focus=null
 ecology.vacateStool({x,z})
 assert.ok(!p.sit&&Math.hypot(p.x-state.player.x,p.z-z)>.56)
})
test('a nearby officer blocked just outside speaking range cannot stall mediation forever',async()=>{
 const {createPatrol}=await import('./patrol.js')
 const state={player:{x:0,z:0},money:100}
 const w={blocked:()=>true,clear:()=>true,extras:[]}
 const patrol=createPatrol(new T.Scene(),w,state,{toast(){}},{note(){}},{equip(){}})
 Object.assign(patrol.officers[0],{x:0,z:2.8})
 let scans=0
 w.clear=()=>{scans++;return true}
 for(const stage of ['warn','shove']){
   state.dispute={stage,age:0}
   state.contacts={mediate(){state.dispute=null}}
   for(let i=0;i<920&&state.dispute;i++){
     state.dispute.age+=.01
     patrol.update(.01,i*.01)
   }
   assert.ok(!state.dispute,'stalled at '+stage)
 }
 assert.ok(scans<100,'excessive sight checks '+scans)
})

test('a diner waits for a clear aisle and never loses their place inside a solid stool',async()=>{
 const {createEcology}=await import('./ecology.js')
 const scene=new T.Scene(),w=initWorld({...city,scene,removed:new Set()})
 const state={player:{x:0,z:50},time:0,weather:'night'}
 const ecology=createEcology(scene,w,state)
 const a=ecology.agents.find(q=>q.p.sit),seat=a.stoolRef
 state.contacts={free:()=>false}
 assert.equal(ecology.vacateStool(seat),false)
 assert.ok(a.p.sit&&a.stoolRef===seat)
 a.wait=.01
 ecology.update(.02,.02)
 assert.ok(a.p.sit&&a.stoolRef===seat)
 state.contacts.free=()=>true
 for(let i=0;i<50;i++)ecology.update(.01,state.time+=.01)
 assert.ok(!a.p.sit&&!a.stoolRef&&!w.blocked(a.p.x,a.p.z,.18))
})

test('all eleven body types have a glazed cockpit, merged paint, lit fascia and shared low LOD',()=>{
 const fleet=world.vehicles.filter(v=>v.car)
 const shared=new Map()
 for(const v of fleet){
  const {root,near,far,wheels,halo,profile:p,show,door}=v.model
  const body=root.getObjectByName('车身与内饰'),glass=root.getObjectByName('曲面玻璃')
  assert.ok(glass.material.transparent&&glass.material.opacity<.6&&!glass.material.depthWrite)
  assert.ok(halo.isPoints&&halo.material.blending===T.AdditiveBlending)
  assert.ok(root.getObjectByName('方向盘'))
  assert.ok(body.receiveShadow&&v.shadow.material.transparent&&v.shadow.material.map.image.data.length>100)
  if(!p.cart)assert.ok(door.getObjectByName('驾驶门'))
  const seen=roles(body.geometry)
  for(const part of ['paint','seat','lens','trim','chrome'])assert.ok(seen.has(PART[part]),p.kind+' '+part)
  const model=shared.get(p.kind)
  if(model){
   assert.ok(model.far.geometry===far.geometry)
   assert.ok(model.root.getObjectByName(body.name).geometry===body.geometry)
   assert.ok(model.brake!==v.model.brake)
  }
  shared.set(p.kind,v.model)
  for(const w of wheels){
   const tire=v.model.tyres.geometry,ids=roles(tire)
   assert.ok(ids.has(PART.tire)&&ids.has(PART.rim))
   tire.computeBoundingBox()
   assert.ok(Math.abs(tire.boundingBox.min.y+p.R)<1e-5)
  }
  show(2,false)
  let tris=0,draws=0
  near.traverseVisible(o=>{
   if(!o.isMesh)return
   const g=o.geometry
   assert.ok(g.attributes.normal.array.every(Number.isFinite))
   assert.ok(g.attributes.position.array.every(Number.isFinite))
   tris+=g.index.count/3*(o.isInstancedMesh?o.count:1)
   draws++
  })
  assert.ok(draws<=9&&tris<18000,p.kind+' '+draws+' draws '+tris+' tris')
  show(33,false)
  assert.ok(!near.visible&&far.visible&&!halo.visible&&far.geometry.index.count/3<2800)
  show(33,true)
  assert.ok(near.visible&&!far.visible)
 }
 assert.equal(shared.size,11)
})

test('new cars have independently measured acceleration, speed cap, steering and stopping',()=>{
 const arrivals=world.vehicles.filter(v=>v.series)
 assert.deepEqual(arrivals.map(v=>v.series),['roadster','trail','tour'])
 const values=[]
 for(const v of arrivals){
  const {knuckles,root,brake,wheels,profile}=v.model
  assert.ok(world.mount(v))
  Object.assign(v,{x:24,z:76,a:Math.PI/2,speed:0,steer:0})
  for(let i=0;i<60;i++)assert.equal(world.drive(v,1,0,false,1/120),0)
  const accel=v.speed*2
  assert.ok(Math.abs(accel-v.accel)<1e-6)
  assert.ok(Math.abs(v.x-24+wheels[0].rotation.x*profile.R)<1e-6)
  for(let i=0;i<270;i++)assert.equal(world.drive(v,1,0,false,1/120),0)
  assert.equal(v.speed,v.maxSpeed)
  const cap=v.speed
  v.speed=6
  const heading=v.a
  world.drive(v,1,.7,false,.05)
  const rate=(v.a-heading)/(.15*v.steer)
  assert.ok(Math.abs(rate-v.turnRate)<1e-6)
  assert.ok(knuckles.every(k=>k.rotation.y<0)&&root.getObjectByName('方向盘').rotation.z<0)
  v.speed=6
  world.drive(v,0,0,true,.1)
  const decel=(6-v.speed)*10
  assert.ok(Math.abs(decel-v.brake)<1e-6&&brake.value===1)
  world.drive(v,-1,0,false,.05)
  assert.ok(Math.abs(v.speed-(6-.15*v.brake))<1e-6)
  values.push([accel,cap,rate,decel])
  world.resetVehicles()
  assert.ok(!brake.value&&knuckles.every(k=>!k.rotation.y)&&wheels.every(w=>!w.rotation.x))
 }
 for(let i=0;i<4;i++)assert.equal(new Set(values.map(v=>v[i].toFixed(3))).size,3)
})

test('boarding reverses at the safe exit, closes on interruption and resets',async()=>{
 const {startBoarding,advanceBoarding,finishBoarding}=await import('./boarding.js')
 for(const v of world.vehicles.filter(v=>v.car)){
  const state={ride:v},spot=world.exit(v)
  assert.ok(spot)
  startBoarding(state,v,spot,true)
  const {x,z}=state.boarding
  assert.ok(Math.abs(x*Math.cos(v.a)-z*Math.sin(v.a)+v.x-spot.x)<1e-6)
  advanceBoarding(state,.28)
  assert.ok(Math.abs(state.boarding.seated-.5)<.03)
  if(v.model.profile.cart)assert.equal(v.model.door.rotation.y,0)
  else assert.ok(v.model.door.parent===v.model.near&&v.model.door.rotation.y<-.9)
  advanceBoarding(state,.29)
  assert.ok(!state.boarding&&!v.model.door.rotation.y)
  state.ride=null
  startBoarding(state,v,spot,false)
  advanceBoarding(state,.21)
  state.down=1
  advanceBoarding(state,.02)
  assert.ok(!state.boarding&&!v.model.door.rotation.y)
  finishBoarding(state)
 }
})

test('all bumper corners block pedestrians and vehicles without losing either through lane',async()=>{
 const {contactRadius,vehicleGap}=await import('./contacts.js')
 for(const v of world.vehicles.filter(v=>v.car)){
  const {W,L}=v.model.profile
  for(const sx of [-1,1])for(const sz of [-1,1]){
   const x=sx*(W-.19),z=sz*(L+.075)
   const u=v.x+Math.cos(v.a)*x-Math.sin(v.a)*z,w=v.z+Math.sin(v.a)*x+Math.cos(v.a)*z
   assert.ok(world.blocked(u,w,.24))
   assert.ok(!world.blocked(u,w,.24,v),v.label+' adjacent wall')
   assert.ok(vehicleGap(v,u,w)<contactRadius(v)**2)
   assert.ok(!world.fits({car:false},u,w,0))
  }
  // Sweep the front corners along the original 1.6 s pull-away test.
  assert.ok(world.mount(v))
  for(let i=0;i<192;i++){
   assert.equal(world.drive(v,1,0,false,1/120),0,v.label)
   for(const s of [-1,1]){
    const x=v.x+Math.sin(v.a)*(L-.13)+Math.cos(v.a)*s*(W-.16)
    const z=v.z-Math.cos(v.a)*(L-.13)+Math.sin(v.a)*s*(W-.16)
    assert.ok(!world.wall(x,z,.16),v.label+' bumper overlaps scenery')
   }
  }
  world.resetVehicles()
 }
})

test('the 60 rendered wheel centres follow parking surfaces and stay attached through banked turns',async()=>{
 const {tyreHeight}=await import('./world.js')
 const matrix=new T.Matrix4(),point=new T.Vector3(),centre=new T.Vector3()
 let maxGap=0
 function check(v,active){
  const {root,tyres,wheels,profile:p}=v.model
  world.displayVehicles(v.z,active?v:null,0,v.x)
  root.updateMatrixWorld(true)
  assert.ok(tyres.isInstancedMesh&&tyres.count===4)
  for(let i=0;i<4;i++){
   tyres.getMatrixAt(i,matrix)
   matrix.premultiply(tyres.matrixWorld)
   centre.setFromMatrixPosition(matrix)
   wheels[i].getWorldPosition(point)
   assert.ok(centre.distanceTo(point)<1e-6)
   const delta=Math.abs(centre.y-p.R-tyreHeight(centre.x,centre.z))
   maxGap=Math.max(delta,maxGap)
   assert.ok(delta<.001,v.label+' tyre gap '+delta)
  }
 }
 const cars=world.vehicles.filter(v=>v.car)
 for(const v of cars){
  check(v,false)
  const version=v.model.tyres.instanceMatrix.version
  check(v,false)
  assert.equal(v.model.tyres.instanceMatrix.version,version)
 }
 for(const v of cars.filter(v=>v.series)){
  for(const [x,z,a] of [[39,90,Math.PI/2],[9,74,1.1],[81,76,.81],[22,76,Math.PI/2]]){
   Object.assign(v,{x,z,a,steer:1,speed:v.maxSpeed})
   assert.equal(world.drive(v,0,1,false,1/120),0)
   check(v,true)
  }
  world.resetVehicles()
 }
 console.log('wheel centre maximum error (mm)',(1000*maxGap).toFixed(3))
})

test('coach buffers contain no zero-area triangles, shadow holes from bad normals or redundant per-wheel draws',()=>{
 const seen=new Set(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
 let bytes=0,draws=0
 world.displayVehicles(Z-32.5,null,0,X+13)
 for(const v of world.vehicles.filter(v=>v.car)){
  v.model.root.traverseVisible(o=>{if(o.isMesh||o.isSprite||o.isPoints)draws++})
  if(v.shadow.visible)draws++
  v.model.root.traverse(o=>{
   const g=o.geometry
   if(!g?.attributes.motorPart||seen.has(g))return
   seen.add(g)
   const {normal,position,color}=g.attributes
   assert.ok(normal.normalized&&color.normalized)
   bytes+=g.index.array.byteLength+Object.values(g.attributes).reduce((s,v)=>s+v.array.byteLength,0)
   for(let i=0;i<normal.count;i++)assert.ok(Math.abs(a.fromBufferAttribute(normal,i).length()-1)<.0001)
   const ix=g.index.array
   for(let i=0;i<ix.length;i+=3){
    a.fromBufferAttribute(position,ix[i])
    b.fromBufferAttribute(position,ix[i+1]).sub(a)
    c.fromBufferAttribute(position,ix[i+2]).sub(a)
    assert.ok(b.cross(c).lengthSq()>1e-18)
   }
  })
 }
 console.log('unique coach bytes',bytes,'north parking visible draws before culling',draws)
 assert.ok(bytes<4100000&&draws<=120)
})

test('approaches use the open side, avoid the bonnet, and reject trapped hinges',async()=>{
 const {accessRoute,startBoarding,advanceBoarding}=await import('./boarding.js')
 for(const v of world.vehicles.filter(v=>v.car)){
  const {profile:p,door,passenger}=v.model
  const c=Math.cos(v.a),s=Math.sin(v.a)
  for(const [u,w] of [[-1.25,0],[1.25,0],[0,-2.35],[0,2.35]]){
   const spot={x:v.x+c*u-s*w,z:v.z+s*u+c*w}
   const path=accessRoute(v,spot,world.blocked)
   assert.ok(path,v.label+' '+[u,w])
   const state={ride:v}
   startBoarding(state,v,spot,true,path)
   let open=false
   for(let i=0;i<130&&state.boarding;i++){
    advanceBoarding(state,1/60)
    const step=state.boarding
    if(!step)break
    if(step.seated<.38)assert.ok(Math.abs(step.px)>p.W||Math.abs(step.pz)>p.L)
    if(!p.cart){
     const active=u===0?path.side>0:u>0
     assert.equal((active?door:passenger).rotation.y,0)
     if(Math.abs((active?passenger:door).rotation.y)>.8)open=true
    }
   }
   assert.ok(!state.boarding&&(p.cart||open))
   assert.ok(!door.rotation.y&&!passenger.rotation.y)
  }
  if(!p.cart){
   const spot=world.exit(v)
   const obstruct=(x,z)=>c*(x-v.x)+s*(z-v.z)<-1.39
   assert.equal(accessRoute(v,spot,obstruct),null)
  }
 }
})

test('all 15 cars use the opposite door when a person occupies the driver landing',async()=>{
 const {createContacts}=await import('./contacts.js')
 for(const v of world.vehicles.filter(v=>v.car)){
  const left=world.exit(v)
  const p={...left,fixed:true}
  const contacts=createContacts({people:[p],extras:[]},{player:{...v}})
  const right=world.exit(v,contacts.free)
  assert.ok(right&&!world.blocked(right.x,right.z)&&contacts.free(right.x,right.z))
  const side=q=>(q.x-v.x)*Math.cos(v.a)+(q.z-v.z)*Math.sin(v.a)
  assert.ok(side(left)<-1&&side(right)>1,v.label)
  p.offDuty=true
  assert.deepEqual(world.exit(v,contacts.free),left)
 }
})

test('real street scooter and every fleet profile pass a pedestrian at walking and impact speeds',async()=>{
 const {createContacts,vehicleGap,contactRadius}=await import('./contacts.js')
 const {impactPerson,checkVehicle,advanceReaction}=await import('./reactions.js')
 const shapes=new Set()
 for(const v of world.vehicles.filter(v=>v.model)){
  const shape=v.model.profile?.kind||'scooter'
  if(shapes.has(shape))continue
  shapes.add(shape)
  for(const fast of [false,true]){
   const original={x:v.x,z:v.z,a:v.a,speed:v.speed,steer:v.steer}
   Object.assign(v,{x:50,z:roadZ,a:Math.PI/2,speed:fast?10:1.15,steer:0})
   const player={x:v.x,z:v.z,a:v.a},p={x:53,z:roadZ,angle:0,i:1}
   const state={time:0,player,ride:v}
   const c=createContacts({...world,people:[p],extras:[]},state)
   let hits=0,losses=0,side=0
   state.social={hit(who,ko,speed){hits++;impactPerson(who,player,ko,speed)}}
   const dt=1/100
   for(let i=0;i<650&&v.x<56;i++){
    state.time+=dt
    const {x,z,a}=v
    assert.equal(world.drive(v,fast?0:v.speed<1.16?1:0,0,false,dt),0,shape)
    player.x=v.x;player.z=v.z
    const speed=v.speed
    c.drive(v,x,z,dt,a)
    checkVehicle(p,state)
    if(speed!==v.speed)losses++
    assert.ok(v.speed>speed*(fast?.88:.97)&&player.x>x&&v.x===player.x,shape)
    advanceReaction(p,state,dt,world.blocked)
    if(!fast&&Math.abs(p.x-v.x)<.15){
      side=Math.abs(p.z-v.z)
      assert.ok(vehicleGap(v,p.x,p.z)>=(contactRadius(v)-.001)**2,shape)
    }
   }
   assert.equal(losses,1,shape)
   assert.equal(hits,Number(fast))
   assert.ok(v.x>=56,shape)
   if(fast)assert.ok(p.down&&p.mode==='ground'&&Math.abs(p.reaction.impact.roll)>.2,shape)
   else assert.ok(side>.5&&!p.down&&!p.reaction,shape)
   Object.assign(v,original)
  }
 }
 assert.equal(shapes.size,12)
 world.resetVehicles()
})

test('detail | forward, reverse and off-centre scooter contact roll the bike clear without trapping either vehicle',()=>{
 const v=world.vehicles.find(v=>v.car),b=world.vehicles.find(v=>!v.car&&v.model)
 const saved=[b.x,b.z]
 try{
  for(const [x,z,speed] of [[1.49,55,5],[.6,55,5],[1.49,44,-4]]){
   world.resetVehicles()
   Object.assign(v,{x,z,a:0,speed})
   let hits=0
   for(let i=0;i<240;i++){
    const px=b.x,pz=b.z,spin=b.model.wheels[0].rotation.x
    if(world.drive(v,Math.abs(v.speed)<5?Math.sign(speed):0,0,false,1/90))hits++
    assert.ok(world.fits(v,v.x,v.z,v.a)&&world.fits(b,b.x,b.z,b.a),'overlap at '+i)
    assert.ok(Math.hypot(px-b.x,pz-b.z)<.07)
    assert.ok(Math.abs(b.model.wheels[0].rotation.x-spin-(b.z-pz)/.265)<1e-9)
   }
   assert.equal(hits,1)
   assert.ok((z-v.z)*Math.sign(speed)>10&&Math.hypot(saved[0]-b.x,saved[1]-b.z)>.2)
   assert.ok(world.mount(b),'displaced bike is still usable')
  }
 }finally{world.resetVehicles()}
 assert.deepEqual([b.x,b.z],saved)
})
test('detail | skim both stall rows, stools and narrow corners at road speed, checking clearance every step',()=>{
 const v=world.vehicles.find(v=>v.car)
 try{
  for(const [x,a] of [[1.75,0],[-1.96,0],[0,.2],[0,-.22]]){
   Object.assign(v,{x,z:33,a,speed:5,steer:0})
   for(let i=0;i<300;i++){
    const px=v.x,pz=v.z,angle=v.a,spin=v.model.wheels[0].rotation.x
    assert.equal(world.drive(v,v.speed<5?1:0,0,false,1/90),0)
    const rolled=(v.x-px)*Math.sin(angle)-(v.z-pz)*Math.cos(angle)
    assert.ok(Math.abs(v.model.wheels[0].rotation.x-spin+rolled/v.model.profile.R)<1e-9)
    assert.ok(Math.hypot(px-v.x,pz-v.z)<.057)
    assert.ok(world.fits(v,v.x,v.z,v.a))
   }
   assert.ok(v.z<18&&Math.abs(v.a)<.12)
  }
 }finally{world.resetVehicles()}
})
test('detail | curb is traversable, solid stall stops a direct hit and releases in reverse',async()=>{
 const v=world.vehicles.find(v=>v.car),{street}=await import('./passages.js')
 try{
  Object.assign(v,{x:0,z:52,a:Math.PI/2,speed:5})
  for(let i=0;i<85;i++)assert.equal(world.drive(v,v.speed<5?1:0,0,false,1/90),0)
  assert.ok(v.x>4.5&&street.height(v.x,52)>.1)
  Object.assign(v,{x:0,z:26.1,a:-Math.PI/2,speed:5})
  for(let i=0;i<60;i++)world.drive(v,1,0,false,1/90)
  assert.ok(v.x> -1.2&&v.speed===0&&world.fits(v,v.x,v.z,v.a))
  for(let i=0;i<65;i++)world.drive(v,-1,0,false,1/90)
  assert.ok(v.x>.4)
 }finally{world.resetVehicles()}
})

test('review | two loose scooters, inline or staggered, clear in both directions without overlap or repeated impacts',()=>{
 const v=world.vehicles.find(q=>q.car)
 const [b,u]=world.vehicles.filter(q=>!q.car&&q.model)
 try{
   for(const dir of [1,-1])for(const gap of [1.74,1.9,2.2,2.9,3.4])for(const x of [0,.6]){
     world.resetVehicles()
     Object.assign(v,{x:0,z:43+dir*5,a:0,speed:dir>0?8:-4})
     Object.assign(b,{x:0,z:43,a:0})
     Object.assign(u,{x,z:43-dir*gap,a:0})
     let hits=0
     for(let i=0;i<300;i++){
       const oldBX=b.x,oldBZ=b.z,oldUX=u.x,oldUZ=u.z
       if(world.drive(v,Math.abs(v.speed)<7?dir:0,0,false,1/90))hits++
       for(const q of [b,u,v])assert.ok(world.fits(q,q.x,q.z,q.a),[gap,i])
       assert.ok(Math.hypot(b.x-oldBX,b.z-oldBZ)<.11&&Math.hypot(u.x-oldUX,u.z-oldUZ)<.11)
     }
     assert.ok(hits>=1&&hits<=2&&dir*(43-v.z)>8&&v.speed!==0,[dir,gap,x,hits])
   }
 }finally{world.resetVehicles()}
})
test('review | independent body samples stay outside street geometry and a stopped driver can back out',async()=>{
 const {street}=await import('./passages.js')
 let stops=0,paths=0
 try{
   for(const kind of ['city','delivery','tour']){
     const v=world.vehicles.find(q=>q.model?.profile?.kind===kind)
     const {L,W}=v.model.profile
     for(const z of [33,14,0,-24,-53,-76,-95,-140])for(const a of [-.45,-.31,-.2,-.12,.12,.2,.31,.45]){
       paths++
       world.resetVehicles()
       Object.assign(v,{x:0,z,a,speed:8})
       for(let i=0;i<180;i++){
         world.drive(v,v.speed<8?1:0,0,false,1/90)
         const s=Math.sin(v.a),c=Math.cos(v.a)
         // Sample inside the rendered belt and bumpers independently of fits().
         for(let side=-1;side<=1;side+=2)for(let j=-25;j<=25;j++){
           const u=side*(W-.05),w=j*(L-.17)/25,end=side*(L-.06),edge=j*(W-.17)/25
           if(street.blocked(v.x+u*c+w*s,v.z+u*s-w*c,.003)||
              street.blocked(v.x+edge*c+end*s,v.z+edge*s-end*c,.003))
             assert.fail('body intersects street '+[kind,z,a,i])
         }
         if(v.speed)continue
         stops++
         const ox=v.x,oz=v.z
         for(let j=0;j<85;j++)world.drive(v,-1,0,false,1/90)
         assert.ok(Math.hypot(v.x-ox,v.z-oz)>.25,[kind,z,a])
         break
       }
     }
   }
 }finally{world.resetVehicles()}
 assert.equal(paths,192);assert.ok(stops>0)
 console.log('Body sweeps',paths,'hard stops with reverse exit',stops)
})
test('review | side probes back off on a sustained hard stop and steering, reverse or an open lane cancel the delay',async()=>{
 const v=world.vehicles.find(q=>q.car)
 try{
   Object.assign(v,{x:0,z:26.1,a:-Math.PI/2,speed:5})
   for(let i=0;i<90&&!v.slideDelay;i++)world.drive(v,1,0,false,1/90)
   assert.ok(v.slideDelay>0)
   const delay=v.slideDelay
   world.drive(v,1,0,false,1/90)
   assert.ok(v.slideDelay<delay&&v.slideDelay>0)
   world.drive(v,1,1,false,1/90)
   assert.equal(v.slideDelay,0)
   v.slideDelay=.1
   world.drive(v,-1,0,false,1/90)
   assert.ok(!v.slideDelay&&v.speed<0)
   Object.assign(v,{x:0,z:52,a:0,speed:0,stopDir:1,slideDelay:.1})
   world.drive(v,1,0,false,1/90)
   assert.ok(v.z<52&&!v.slideDelay)
 }finally{world.resetVehicles()}
})
test('review | real street diners and walkers arrive under the rendered awnings with bounded path work',async()=>{
 const [{createEcology},{createWeather},{setupTrading}]=await Promise.all([import('./ecology.js'),import('./weather.js'),import('./trading.js')])
 const w=initWorld({...city,scene:new T.Scene(),removed:new Set()})
 const state={player:{x:1,z:55},time:12,night:true,raining:true}
 setupTrading(w)(20)
 const eco=createEcology(scene,w,state),weather=createWeather(scene,{})
 const wet=eco.agents.filter(a=>!a.p.hasUmbrella)
 let queries=0,peak=0
 const blocked=w.blocked
 w.blocked=(...args)=>{queries++;return blocked(...args)}
 for(let i=0;i<2700;i++){
   state.time+=1/90
   queries=0
   eco.update(1/90)
   peak=Math.max(peak,queries)
   for(const {stateName,arrived,p} of wet)if(stateName==='shelter'&&arrived){
     assert.ok(weather.sheltered({x:p.x,y:0,z:p.z})&&!blocked(p.x,p.z,.18))
   }
 }
 assert.equal(wet.length,18)
 assert.ok(wet.every(a=>a.arrived&&a.stateName==='shelter'))
 assert.ok(peak<350,peak)
 console.log('Sheltered at 30s',wet.length,'peak queries',peak)
 state.raining=false;eco.update(1/90)
 assert.ok(wet.every(a=>a.stateName==='stroll'&&!a.route))
})

test('audit9 review | every deployed profile frees a trapped pedestrian after the surrounding lane reopens',async()=>{
 const {vehicleGap,contactRadius,vehicleHit}=await import('./contacts.js')
 const {impactPerson,advanceReaction}=await import('./reactions.js')
 const profiles=new Set()
 let cases=0,peak=0
 for(const v of world.vehicles.filter(q=>q.model)){
  const shape=v.model.profile?.kind||'scooter'
  if(profiles.has(shape))continue
  profiles.add(shape)
  const original={x:v.x,z:v.z,a:v.a,speed:v.speed}
  try{
   for(const angle of [Math.PI/2,1.17,-1.07])for(const dt of [1/90,.075]){
    Object.assign(v,{x:50,z:roadZ,a:angle,speed:9})
    assert.ok(world.fits(v,v.x,v.z,v.a),shape)
    const player={x:v.x,z:v.z,a:v.a},p={x:v.x,z:v.z,i:3,angle:0}
    const state={player,ride:v,social:{hit(q,k,s){impactPerson(q,player,k,s)}}}
    vehicleHit(p,state,v)
    v.speed=0;state.ride=null;player.x=57
    // The vehicle passes over the fallen person and brakes. Block every
    // escape until the roll ends, then restore the actual road and fleet.
    let probes=0
    for(let t=0;t<3.2;t+=dt){
     const before=probes
     advanceReaction(p,state,dt,()=>{probes++;return true})
     peak=Math.max(peak,probes-before)
    }
    assert.ok(p.down>0&&p.mode==='ground',shape)
    for(let t=0;t<2&&p.mode==='ground';t+=dt){
     const {x,z}=p
     advanceReaction(p,state,dt,world.blocked)
     assert.ok(Math.hypot(x-p.x,z-p.z)<=1.85*dt+1e-6,shape)
    }
    assert.equal(p.mode,'rise',shape)
    assert.ok(!world.blocked(p.x,p.z,.24)&&vehicleGap(v,p.x,p.z)>=contactRadius(v)**2,shape)
    cases++
   }
  }finally{Object.assign(v,original)}
 }
 console.log('Trapped recovery profiles, cases, max sealed probes per step',profiles.size,cases,peak)
 assert.equal(profiles.size,12)
 assert.equal(cases,72)
 assert.ok(peak<=8)
})

test('final | a driver boxed in by two parked cars can leave as soon as either lane opens',()=>{
 const fleet=world.vehicles.filter(q=>q.car)
 const half=q=>q.model.profile.bumper+q.model.profile.corner
 let rounds=0
 try{
   for(const v of fleet)for(const sign of [1,-1])for(const dt of [1/90,1/30]){
     world.resetVehicles()
     const [front,back]=fleet.filter(q=>q!==v)
     const place=(q,z)=>Object.assign(q,{x:0,z,a:0,speed:0,steer:0})
     place(v,43)
     // Place both neighbours at the nearest standstill separation accepted
     // by all three profiles, with a little room for the driver to rock.
     const separation=q=>half(v)+half(q)+.06
     place(front,43-separation(front))
     place(back,43+separation(back))
     const clear=()=>[v,front,back].every(q=>world.fits(q,q.x,q.z,q.a))
     assert.ok(clear(),'initial placement '+v.label)
     const parked=[front.x,front.z,back.x,back.z]
     for(const throttle of [-sign,sign]){
       for(let i=0;i<Math.round(1/dt);i++){
         world.drive(v,throttle,0,false,dt)
         assert.ok(clear(),v.label+' overlap')
       }
       for(let i=0;i<30&&v.speed;i++){world.drive(v,0,0,true,dt);assert.ok(clear())}
       assert.equal(v.speed,0)
       assert.ok(Math.abs(v.z-43)<.4,[v.label,v.x,v.z])
       assert.deepEqual([front.x,front.z,back.x,back.z],parked)
     }
     const z=v.z,opened=sign>0?front:back
     opened.z-=sign*5
     world.drive(v,sign,0,false,dt)
     assert.ok((z-v.z)*sign>0&&clear(),v.label+' does not leave on first clear step')
     rounds++
   }
   assert.equal(rounds,4*fleet.length)
   console.log('two-sided vehicle blockage',fleet.length,rounds)
 }finally{world.resetVehicles()}
})

test('bend obstacle bounds agree with exhaustive collision checks for cameras, bodies and bumper corners',async()=>{
 const {bank,trees,parasols,coastHeight,coastWall,lampWall,streetLights}=await import('./portGround.js')
 function brute(x,z,r,eye){
   if(eye!==undefined&&eye<coastHeight(x,z)+.1)return true
   if(eye===undefined&&(bank(x,z)>-r||z>85&&coastHeight(x,z)<.12+r*.12))return true
   for(const [a,b,s] of trees)if(Math.abs(x-a)<r+.28&&(x-a)**2+(z-b)**2<(r+.19*s)**2)return true
   return parasols.some(([a,b])=>(x-a)**2+(z-b)**2<(r+.07)**2)
 }
 function compare(x,z,r,eye){
   assert.equal(coastWall(x,z,r,eye),brute(x,z,r,eye))
   const inside=Math.abs(z-(roadZ-4.55))<r+.15&&streetLights.some(a=>(x-a)**2+(z-roadZ+4.55)**2<(r+.15)**2)
   assert.equal(lampWall(x,z,r),inside)
 }
 for(const r of [.09,.115,.24,.31,.81,1.25]){
   for(const [x,z,s] of [...trees,...parasols,...streetLights.map(x=>[x,roadZ-4.55,0])]){
     const d=r+(s===undefined?.07:s===0?.15:.19*s)
     for(const delta of [-1e-6,0,1e-6])for(const sign of [-1,1]){
       compare(x+sign*(d+delta),z,r)
       compare(x,z+sign*(d+delta),r,22)
     }
   }
   for(let i=0;i<1200;i++){
     const {x,z}=road(i*.1-8,4.8*Math.sin(i*.33))
     compare(x,z,r,i%2?undefined:coastHeight(x,z)+(i%4?.0999:.1001))
   }
 }
})

test('coast blend retains the full terrain profile at the seam and both road edges',async()=>{
 const {coastHeight,seam,bank}=await import('./portGround.js')
 const {terrainSurface}=await import('./portSurface.js')
 const ground=terrainSurface(samples)
 const mix=(a,b,t)=>a+(b-a)*Math.min(1,Math.max(0,t))
 for(const z of [37,55,68,71.2,73.5,76,79.9,80.8,83,85,91,102,136]){
   for(const x of [-22,0,12,18,36,39.9,40,60,seam-6.01,seam-6,seam-5.999,seam-3,seam-1e-6,seam,seam+.01,120,125,130]){
     const h=ground(x-X,z-Z),edge=ground(-70,z-Z),rise=Math.min(1,Math.max(0,(x+z-66)/29))
     const beach=1.736-(z-83)*.12
     const y=z>=83?beach:mix(.024+1.712*rise*rise*(3-2*rise),1.736,(z-76)/7)
     let v=x>=seam?(Number.isFinite(h)?h:beach):mix(y,Number.isFinite(edge)?edge:beach,(x-seam+6)/6)
     if(x>=36&&x<=126&&Math.abs(z-roadZ)<4.8)v=mix(v,1.883,Math.min((x-36)/4,(126-x)/3,(4.8-Math.abs(z-roadZ))/.9))
     if(x<seam)v+=Math.max(0,-9-x)*.21*Math.min(1,Math.max(0,(96-z)/12))+Math.max(0,bank(x,z))*1.65*Math.min(1,(seam-x)/6)
     assert.equal(coastHeight(x,z),v+.012)
   }
 }
})
