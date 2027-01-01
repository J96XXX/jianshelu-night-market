import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {sprintIntent} from './handFeel.js'
import {coastalRoutes,coastalWalk,shiftPlan,startWalk} from './coastalLife.js'
import {trafficFlow} from './bridgeTraffic.js'
import {bridgeX,bridgeStart,bridgeEnd,island,section} from './island.js'
import {stair,homeWalk,rise} from './armory.js'
import {advanceGlass,jumpOut,fallStep} from './seaWindow.js'
import {loop} from './harborRoad.js'
import {makeWalker} from './groundMotion.js'
import {castStats} from './anglingRules.js'

const {terrain,boxes,cylinders}=JSON.parse(readFileSync('../resources/port/collision.json'))
const samples=[]
for(let i=0;i<terrain.length;i+=3)
 samples[Math.round((terrain[i]+70)/2.5)+57*Math.round((terrain[i+2]+70)/2.5)]=Math.round(terrain[i+1]*1000)
globalThis.self=globalThis
globalThis.document={getElementById:()=>({textContent:JSON.stringify({boxes,cylinders,samples}),remove(){}})}
const {homeBay:b,offsetX:X,offsetZ:Z,portWall,portHeight,castSite,openWater}=await import('./portGround.js')
const x0=X+b.x,z0=Z+b.z
const blocked=(x,z,r)=>island.wall(x,z,r)??portWall(x,z,r)
function seed(n){return ()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)}
test('01 按住 Shift，摇杆外圈回差，松手和倒退',()=>{
 let held=false
 for(let i=0;i<2400;i++){
   assert.ok(sprintIntent(1,true,{x:0,y:0},i>0))
   held=sprintIntent(.88,false,{x:0,y:i?.89:.99},held)
   assert.ok(held)
 }
 assert.ok(!sprintIntent(-1,true,{x:0,y:0},held))
 assert.ok(!sprintIntent(1,false,{x:0,y:.65},held))
})
test('02 double-width ring, both driving lines including the two connectors',()=>{
 assert.deepEqual([loop.width,loop.quay],[14,7.2])
 const check=(x,z)=>assert.ok(!portWall(X+x,Z+z,.86),[x,z])
 for(const sign of [-1,1]){
   for(let x=-38;x<63;x+=.13){
     check(x,loop.south+sign*1.55)
     check(x,loop.north+sign*2.25)
   }
   for(let z=-27;z<=-5;z+=.1)for(const x of [loop.west,loop.east])check(x+sign*2.35,z)
 }
})
test('03 crane legs, beam, cargo and bollards gone from the packed render and collision meshes',async()=>{
 const {clearApproach,openDoors}=await import('./warehouses.js')
 const {mergeHarbor}=await import('./harbor.js')
 const {packPort,removeOldHouses}=await import('./hillHouses.js')
 const {scene}=await new GLTFLoader().parseAsync(readFileSync('../resources/port/harbor.glb').buffer,'')
 clearApproach(scene)
 const mesh=new T.Mesh(openDoors(packPort(removeOldHouses(mergeHarbor(scene)))),new T.MeshBasicMaterial({side:T.DoubleSide}))
 const probe=new T.Raycaster(new T.Vector3(),new T.Vector3(0,1,0),0,12)
 for(let x=6;x<16.6;x+=.25)for(let z=-8;z<0;z+=.25){
   assert.ok(!portWall(X+x,Z+z,.24),[x,z])
   probe.ray.origin.set(x,2.12,z)
   assert.ok(!probe.intersectObject(mesh).length,[x,z])
 }
 for(let z=76;z<bridgeEnd;z+=.2)for(const dx of [-1.5,0,1.5])assert.ok(!blocked(bridgeX+dx,z,.89))
})
test('04 双向车流在桥面循环，车距、让行及恢复',()=>{
 for(const compact of [true,false]){
   const traffic=trafficFlow(compact,seed(17))
   const p={x:bridgeX+13,z:300},state={player:p}
   assert.equal(traffic.cars.length,compact?12:18)
   const target=traffic.cars.find(c=>c.sign===1&&c.z>160&&c.z<610)
   const car={car:true,x:target.x,z:target.z+27}
   const directions=new Set()
   let closest=Infinity,passed=false,bypass=false
   for(let j=0;j<3000;j++){
     traffic.update(.033,state,[car],[])
     for(const c of traffic.cars){
       if(c.z>bridgeStart+1&&c.z<bridgeEnd-1){
         assert.ok(Math.abs(c.x-bridgeX)+.89<section(c.z).half-.32)
         directions.add(c.sign)
       }
       closest=Math.min(closest,Math.hypot(c.x-car.x,c.z-car.z))
       if(c===target&&c.shift>1.95)bypass=true
       if(c===target&&c.z>car.z+6)passed=true
     }
     if(!(j%10))for(let i=1;i<traffic.cars.length;i++)for(let k=0;k<i;k++){
       const a=traffic.cars[i],b=traffic.cars[k]
       assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>1.85,[j,i,k])
     }
   }
   assert.ok(passed&&bypass&&closest>1.9,[passed,bypass,closest])
   assert.equal(directions.size,2)
   const first=traffic.cars[0]
   assert.ok(traffic.blocked(first.x,first.z,.26))
   p.x=0;traffic.update(.01,state,[],[])
   assert.ok(!traffic.active&&!traffic.blocked(first.x,first.z,.26))
 }
})
test('05 wider stairs, turn on both sides of the top landing, smooth round trips',()=>{
 assert.ok(stair.w>=1.95&&stair.end+4.62>1.7)
 const walk=homeWalk(makeWalker(portWall,portWall).walk,x0,z0)
 for(const side of [-1,1]){
   const p={deck:false,x:x0+stair.x+.36*side,z:z0+1.58}
   for(let j=0;j<125;j++)walk(p,0,-.04)
   assert.ok(p.deck&&p.z<z0+stair.end-.38)
   for(let j=0;j<26;j++)walk(p,.04*side,0)
   assert.ok(Math.abs(p.x-x0-stair.x)>1.32)
   for(let j=0;j<26;j++)walk(p,-.04*side,0)
   for(let j=0;j<125;j++)walk(p,0,.04)
   assert.ok(!p.deck&&p.z>z0+1.4)
 }
})
test('06 升降可反向，满开净空，预检落点，重力落地',()=>{
 b.lower=true
 advanceGlass(b,.44)
 assert.ok(b.window>0&&b.window<.5)
 b.lower=false;advanceGlass(b,.6);assert.equal(b.window,0)
 b.lower=true;advanceGlass(b,1.5)
 for(const x of [-5.76,-2,0,3,5.76]){
   const p={x:x0+x,y:b.y+rise+.012,z:z0+4.2,deck:true}
   assert.ok(!portWall(p.x,z0+4.78,.08,p.y+1.55))
   assert.ok(!jumpOut(p,x0,z0,{blocked:()=>true},portHeight))
   const path=jumpOut(p,x0,z0,{blocked},portHeight)
   assert.ok(path)
   for(let j=0;j<110&&p.deck;j++)fallStep(p,path,.01)
   assert.ok(!p.deck&&!blocked(p.x,p.z,.3)&&p.y===portHeight(p.x,p.z))
 }
 b.lower=false;advanceGlass(b,2)
})
test('07 loft requires an open pane, every power and entire retrieve hit water',()=>{
 for(const x of [-5.84,0,5.84])for(const z of [3.18,4.35]){
   const p={x:x0+x,z:z0+z,y:b.y+rise+.012,deck:true}
   b.window=.8;assert.equal(castSite(p),null)
   b.window=1
   const a=castSite(p,0,true)
   assert.ok(a.loft&&a.stop>a.edge+4)
   for(const power of [0,.65,.9,1]){
     const stats=castStats(power,a.min)
     for(let t=a.stop;t<=stats.distance;t+=.05)assert.ok(openWater(p.x,p.z+t))
   }
 }
 b.window=0
})
test('08 随机分区、作息、雨天、动线、转向解堵和分级探路',()=>{
 const routes=coastalRoutes(seed(7))
 assert.notDeepEqual(routes,coastalRoutes(seed(81)))
 assert.deepEqual(new Set(routes.map(q=>q.zone)),new Set(['port','bridge','island']))
 const plan=(hour,rain=0)=>shiftPlan('看海游客',{hour,rain})
 assert.ok(plan(18).rest>plan(11).rest)
 assert.equal(plan(23).action,null)
 assert.equal(plan(17,.8).duty,'避雨')
 assert.equal(shiftPlan('水手',{hour:6}).duty,'交班')
 assert.equal(shiftPlan('巡桥员',{hour:2}).duty,'巡检')
 let near=0,far=0
 for(const q of routes){
   const p={x:q.x,z:q.z,point:q,i:0,trip:startWalk(q),home:{angle:0}}
   const state={climate:{sky:{hour:18}},player:{x:0,z:0}}
   let distance=0
   for(let j=0;j<900;j++){
     const probe=(x,z,r)=>{if(j<450)near++;else far++;return (j>30&&j<100)||blocked(x,z,r)}
     coastalWalk(p,[],state,probe,j/30,j<450?3:24,(dx,dz,s)=>{
       const k=Math.min(s/30/Math.hypot(dx,dz),1)
       if(blocked(p.x+dx*k,p.z+dz*k,.2))return
       p.x+=dx*k;p.z+=dz*k;distance+=Math.hypot(dx*k,dz*k)
     })
   }
   assert.ok(distance>3,[q.zone,q.x,q.z,distance])
 }
 assert.ok(near>far*1.6)
})
test('04 桥头首帧不能把随机车刷进已停车辆，复测后续绕行',()=>{
 const flow=trafficFlow(false,seed(1))
 const first=flow.cars[0]
 const parked={x:first.x,z:first.z,car:true}
 const state={player:{x:bridgeX+12,z:110}}
 for(let i=0;i<1100;i++){
   flow.update(.033,state,[parked],[])
   for(const c of flow.cars)assert.ok(Math.hypot(c.x-parked.x,c.z-parked.z)>1.78)
 }
})
