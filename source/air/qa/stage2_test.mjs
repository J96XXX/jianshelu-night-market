import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {height} from './map.mjs'
import {spawn,data,bridgeX,islandZ} from '../../island.js'
import {airRoute} from '../index.js'
import {airspace} from '../terrain/clearance.js'
import {createTerrain} from '../terrain/index.js'
import {createFlight,retarget,stepFlight,follow} from '../flight/index.js'
import {createOcean,seaHeight} from '../ocean/index.js'
import {createPipeline} from '../pipeline/index.js'
import {createExteriors} from '../props/index.js'

const dock={x:144,z:102,y:height(144,102)},arrival=spawn('arrival')
const root=new T.Scene(),terrain=createTerrain(root,{},height,true)
const make=(start=dock,goal=arrival)=>createFlight({start,goal,floor:terrain.floor})
function drive(f,time,input={},ready=true){
 const command={throttle:0,lift:0,turn:0,guide:false,boost:false,...input}
 for(let i=0;i<Math.round(time*100);i++)stepFlight(f,command,.01,ready)
}
const sky={night:.2,rain:0,hour:10}
function city(){
 return {scene:new T.Scene(),camera:new T.PerspectiveCamera(52,1.66,.05,650),compact:true,
  uniforms:{time:{value:0},night:{value:sky.night},rain:{value:0},surfaceDetail:{value:1},mist:{value:new T.Color()}},
  harborCover:{group:new T.Group(),meshes:[]},coastExterior:[],chunks:[],
  performanceStats:{budget:{streamMs:1}},renderFlight(){}}
}
test('both grids meet port and coastal survey heights, with snow, woodland and clearance',()=>{
 for(const low of [true,false]){
   const r=new T.Scene(),t=createTerrain(r,{},height,low)
   const [ridge,trees]=r.children,p=ridge.geometry.attributes.position
   assert.ok(trees.count>300)
   let peaks=0,checks=0,max=0,margin=Infinity
   for(let i=0;i<p.count;i++){
     const y=p.getY(i),x=p.getX(i),z=p.getZ(i)
     assert.ok(Number.isFinite(y))
     max=Math.max(max,y)
     if(x>18&&x<96&&z<34&&y>50)peaks++
     if(x>=airspace.west&&z>=airspace.north&&y>0)margin=Math.min(margin,t.floor(x,z)-y)
     if(z===13&&x>=96&&x<=236||z===34&&x>=18&&x<=96||x===96&&z>=13&&z<34||
       x===18&&z>=34&&z<64||x===-24&&z>=64&&z<=102||x===236&&z>=13&&z<=83){
       const diff=Math.abs(y-height(x,z)+.012)
       assert.ok(diff<.0025,'edge '+JSON.stringify({x,z,y,diff}))
       checks++
     }
     if(x> -16&&x<16&&z>=-204&&z<60)assert.ok(y<.01)
   }
   assert.ok(checks>200&&peaks>500&&margin>16&&max<155)
   console.log(JSON.stringify({low,vertices:p.count,trees:trees.count,max,peaks,margin,checks}))
   t.dispose()
   assert.equal(r.children.length,0)
 }
})
test('flight envelope encloses market, full island, bridge and all fishing piers',()=>{
 const inside=(x,z)=>assert.ok(x>airspace.west&&x<airspace.east&&z>airspace.north&&z<airspace.south)
 inside(-18,-205);inside(236,13);inside(dock.x,dock.z)
 for(const [x,z] of data.shore)inside(bridgeX+x,islandZ+z)
 for(const p of data.piers)inside(bridgeX+p.p[0]+p.dir[0]*p.length,islandZ+p.p[1]+p.dir[1]*p.length)
 assert.ok(terrain.floor(bridgeX,443)>45)
 assert.ok(terrain.floor(75.5,822)>40)
 assert.equal(terrain.floor(0,465),4.5)
})
test('manual fly-through of both pads continues over island and mainland',()=>{
 for(const [start,target] of [[dock,arrival],[arrival,dock]]){
   const f=make(start,target)
   drive(f,22,{throttle:1,boost:true})
   assert.equal(f.phase,'cruise')
   assert.ok(start===dock?f.z>1300:f.z< -205)
   assert.ok(f.z>=airspace.north&&f.z<=airspace.south)
 }
})
test('boost crosses the pass and the bridge in both directions, even with descent held',()=>{
 const camera=new T.PerspectiveCamera()
 for(const [x,z,yaw] of [[54,448,Math.PI],[54,-318,0],[176,70,0],[176,800,Math.PI],[0,275,Math.PI]]){
   const f=make()
   drive(f,4)
   Object.assign(f,{x,z,yaw,y:terrain.floor(x,z),trim:4.5})
   for(let i=0;i<1000;i++){
     const prev=f.y
     drive(f,.01,{boost:true,throttle:1,lift:-1})
     assert.ok(f.y>=terrain.floor(f.x,f.z)-1e-6)
     assert.ok(Math.abs(f.y-prev)<.38)
     if(i%20===0)for(const aspect of [.5,1.78]){
       follow(camera,f,aspect)
       assert.ok(camera.position.y>0&&camera.projectionMatrix.elements.every(Number.isFinite))
     }
   }
 }
})
test('guidance from every map corner reaches the selected pad, no endless turn at speed',()=>{
 for(const goal of [dock,arrival])for(const x of [-220,580])for(const z of [-320,1440]){
   const f=make(goal===dock?arrival:dock,goal)
   drive(f,4)
   Object.assign(f,{x,z,yaw:Math.atan2(x-goal.x,z-goal.z),speed:78,y:174})
   drive(f,65,{guide:true,boost:true})
   assert.equal(f.phase,'landed')
   assert.equal(f.x,goal.x);assert.equal(f.z,goal.z)
   assert.ok(Math.abs(f.y-goal.y-1.84)<1e-5)
 }
})
test('blocked pad waits, retarget and manual go-around are safe, spawn object is immutable',()=>{
 const f=make(),snapshot={...arrival}
 drive(f,40,{guide:true},false)
 assert.equal(f.phase,'approach');assert.ok(f.y>=25)
 drive(f,.05,{turn:1})
 assert.equal(f.phase,'lift')
 retarget(f,dock)
 drive(f,38,{guide:true},false)
 assert.equal(f.phase,'approach')
 f.goal.z-=3
 drive(f,.01,{guide:true})
 assert.equal(f.phase,'lift')
 drive(f,9,{guide:true})
 assert.equal(f.phase,'landed');assert.equal(f.z,99)
 assert.deepEqual(arrival,snapshot)
})
test('near water preserves deep-blue shading, moving crests and separate quality variants',()=>{
 const r=new T.Scene(),c=city(),pipe=createPipeline({city:c,root:r}),f=make()
 pipe.update(f,sky)
 assert.equal(r.fog,null);assert.equal(pipe.env.detail.value,0)
 const sea=createOcean(r,pipe.env),water=r.getObjectByName('丰城外海')
 for(const [q,n] of [[0,96],[1,208],[2,96]]){
   c.quality=q;pipe.update(f,sky);sea.update(f)
   assert.equal(water.geometry.index.count,6*n*n)
   assert.equal(!!water.material.defines.FINE_SEA,q===1)
   assert.doesNotMatch(water.material.fragmentShader,/haze|fog/i)
 }
 let range=0,coast=0
 for(let i=0;i<500;i++){
   range=Math.max(range,Math.abs(seaHeight(0,405,i*.1)))
   coast=Math.max(coast,Math.abs(seaHeight(144,102,i*.1)))
 }
 assert.ok(range>1&&coast<.11)
 sea.dispose();pipe.dispose();assert.equal(r.children.length,0)
})
test('near cells replace the matching distant bridge, roofs and shore without duplication',()=>{
 const r=new T.Scene(),isle=new T.Group(),e=createExteriors(r,city(),{detail:{value:0}})
 const far=r.children.at(-1)
 assert.equal(far.children.filter(m=>m.name.startsWith('bridge-')).length,9)
 for(const name of ['bridge-320','ground',far.children.find(m=>m.name.startsWith('block-')).name]){
   const cell=new T.Group()
   cell.name=name;isle.add(cell)
   e.update(dock,isle);assert.equal(far.getObjectByName(name).visible,false)
   cell.visible=false;e.update(dock,isle);assert.equal(far.getObjectByName(name).visible,true)
 }
 e.dispose();assert.equal(r.children.length,0)
})
test('integration with stub input, HUD and streaming restores the island and camera after both landings and abort',()=>{
 globalThis.CHECK_GAME=true
 const elements=new Map(),down=new Set(),joy={x:0,y:0}
 document.body={classList:{add(){},remove(){}}}
 document.getElementById=id=>{
   if(!elements.has(id))elements.set(id,{style:{},dataset:{}})
   return elements.get(id)
 }
 const c=city(),isle=new T.Group()
 c.scene.add(isle)
 const player={x:0,y:0,z:-98},state={time:2,player,yaw:0,climate:{sky},dialogue:{stop(){}},clearUse(){}}
 const air=airRoute({city:c,world:{blocked:()=>false},contacts:{free:()=>true},height,
   offshore:{root:isle,update:()=>true,prepare(){},show(){}},state,down,joy,
   sound:{thrust(){},mute(){},reset(){}},hud:{toast(){}},muted:()=>false,
   move(x,z){Object.assign(player,{x,z})},holdGround(){},resetInput(){down.clear()}})
 const run=n=>{for(let i=0;i<n&&air.current;i++)air.frame(.08,.08)}
 air.choose();air.press('Enter')
 for(let i=0;i<90;i++)air.onFoot(.05)
 air.press('KeyF');run(52)
 air.press('KeyR');assert.ok(air.current.inbound)
 air.press('KeyM');const time=air.current.time;run(3);assert.equal(air.current.time,time)
 air.press('KeyM')
 joy.x=.7;joy.y=1;run(8);joy.x=joy.y=0
 assert.ok(air.current.speed>0&&air.current.bank>0)
 air.press('KeyX')
 assert.equal(player.z,-98)
 for(const goal of [arrival,dock]){
   air.press('KeyF');air.press('KeyQ');run(550)
   assert.ok(!air.current);assert.equal(player.x,goal.x);assert.equal(player.z,goal.z)
   assert.equal(isle.parent,c.scene)
   assert.equal(c.camera.far,650)
 }
})
test('climb responds immediately above a ridge and loss of a pad during descent triggers go-around',()=>{
 const f=make()
 drive(f,4)
 Object.assign(f,{x:54,z:-98,trim:4.5,y:terrain.floor(54,-98)+1.6,vy:0})
 const before=f.y
 drive(f,.5,{lift:1})
 assert.ok(f.y>before+5)
 let steps=0
 while((f.phase!=='approach'||f.progress<.8)&&++steps<5000)drive(f,.01,{guide:true})
 assert.ok(steps<5000)
 drive(f,.01,{guide:true},false)
 assert.equal(f.phase,'lift')
 drive(f,8,{guide:true})
 assert.equal(f.phase,'landed')
})
