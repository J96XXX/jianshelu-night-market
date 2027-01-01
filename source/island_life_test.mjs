import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {island,data,bridgeX,islandZ,npcs} from './island.js'
import {extras,pastime,lifeProps} from './islandLife.js'
import {vacationWear,cycleGeometry} from './islandGear.js'
import {sampleLane,circuits,beginRoutine,routeActivity,followRoutine} from './islandRoutine.js'
import {reptiles,skitter,lead,islandFauna} from './islandFauna.js'
import {islandCamera} from './islandCameras.js'
import {K} from './islandArchitecture.js'
import {buildTile} from './islandTiles.js'
import {van} from './islandBeach.js'

const {hypot,sin,cos}=Math
const blocked=(x,z,r)=>island.wall(x,z,r)
const near=(a,b)=>hypot(a.x-b.x,a.z-b.z)
const actor=point=>({point,islander:true,x:point.x,z:point.z,angle:-point.a,routine:beginRoutine(point),home:point,i:0})
function advance(p,people,state,dt,time){
 const angle=followRoutine(p,people,state,blocked,dt,time,(x,z,n)=>{
   const step=Math.min(1,n*dt/hypot(x,z))
   if(!step)return
   p.angle=Math.atan2(-x,-z)
   p.x+=x*step;p.z+=z*step
 })
 if(angle!=null)p.angle=angle
}
for(const lane of circuits){
 test(lane.activity+' completes a closed lap, faces the travelled tangent and clears all original posts',()=>{
   let length=0
   for(let s=-.05;s<lane.length;s+=.05){
     const p=sampleLane(lane,s),q=sampleLane(lane,s+.05)
     const dist=near(p,q)
     length+=dist
     assert.ok(dist>.0499&&dist<.05001)
     assert.ok((-(q.x-p.x)*sin(p.angle)-(q.z-p.z)*cos(p.angle))/dist>.999)
     assert.ok(!blocked(p.x,p.z,lane.activity==='cycle'?.44:.3))
     assert.ok([...npcs,...extras].every(a=>near(a,p)>1.25))
   }
   assert.ok(Math.abs(length-lane.length)<.11)
   assert.ok(near(sampleLane(lane,0),sampleLane(lane,-lane.length))<1e-6)
 })
 test(lane.activity+' yields to cars, resumes after a stop, slows in rain and recovers on foot',()=>{
   const p=actor(lane),state={player:{x:10,z:900},climate:{sky:{rain:0}}}
   let t=0
   const tick=()=>advance(p,[p],state,1/60,t+=1/60)
   for(let j=0;j<120;j++)tick()
   const pace=p.routine.pace
   assert.equal(pace,lane.pace)
   state.climate.sky.rain=.5
   for(let j=0;j<30;j++)tick()
   assert.ok(p.routine.pace>0&&p.routine.pace<pace)
   state.ride={car:true}
   Object.assign(state.player,sampleLane(lane,p.routine.arc+2.3))
   const start={...p}
   for(let j=0;j<42;j++)tick()
   assert.ok(near(start,p)<.01&&p.routine.holding&&p.routine.rest>.98)
   state.ride=null;state.player.x=999
   p.x+=.81;tick()
   assert.ok(near(start,p)>.75)
   if(lane.activity==='cycle')assert.equal(routeActivity(p),null)
   const before=p.routine.arc
   let moved=0
   for(let j=0;j<60*60;j++){
     const prev={x:p.x,z:p.z}
     tick()
     moved+=near(p,prev)
     assert.ok(!blocked(p.x,p.z,.22))
   }
   assert.ok(moved>lane.length&&before!==p.routine.arc)
   assert.equal(routeActivity(p),lane.activity)
   for(const key of ['social','talking','bump','down','fear','stun','reaction','anger']){
     assert.equal(pastime({...p,[key]:true},state,t,5,1),null)
   }
 })
}
test('both juice customers advance, get served in order and leave space for a player',()=>{
 const people=extras.filter(q=>q.activity==='queue').map(actor)
 const state={player:{x:46,z:1081}}
 const order=[]
 for(let j=0;j<60*38;j++){
   for(const [i,p] of people.entries()){
     const before=routeActivity(p)
     advance(p,people,state,1/60,j/60)
     if(before==='queue'&&routeActivity(p)==='drink')order.push(i)
     assert.ok(!blocked(p.x,p.z,.24))
   }
   assert.ok(near(...people)>.66)
 }
 assert.deepEqual(order.slice(0,4),[0,1,0,1])
 const [first,second]=extras.filter(q=>q.activity==='queue').map(actor)
 const line=[first,second]
 first.routine.wait=5.12
 state.player={x:first.x,z:first.z-.82}
 for(let j=0;j<120;j++)for(const p of line)advance(p,line,state,1/60,j/60)
 assert.ok(near(first,first.point)<.02&&near(second,second.point)<.02)
})
test('the dog follows along a clear lead, heels near vehicles and avoids obstacles between endpoints',()=>{
 const p=actor(circuits[1]),player={x:100,z:940},dog={x:p.x,z:p.z,phase:0,angle:p.angle}
 const state={player}
 let sniffed=false
 for(let j=0;j<35*30;j++){
   advance(p,[p],state,1/30,j/30)
   assert.ok(lead(p,player,j/30,blocked,null,dog,1/30))
   assert.ok(near(p,dog)<1.65&&!blocked(dog.x,dog.z,.2))
   if(p.routine.sniff&&p.routine.pace===0)sniffed=true
 }
 assert.ok(sniffed&&dog.phase>30)
 player.x=p.x+3;player.z=p.z
 for(let j=0;j<30;j++)lead(p,player,2,blocked,true,dog,1/30)
 assert.ok(near(p,dog)<.58)
 p.angle=0
 assert.ok(lead(p,player,1,(x,z,r)=>r<.1&&x>p.x+.05,null,dog,1))
 assert.ok(dog.x<p.x)
 assert.equal(lead(p,player,1,()=>true,null,dog,1),false)
})
test('all ten lizards scatter away, remain in cover range, and reject blocked steps',()=>{
 const lizards=reptiles()
 assert.equal(lizards.length,10)
 for(const l of lizards){
   assert.ok(!blocked(l.x,l.z,.24))
   const player={x:l.x+.75,z:l.z}
   skitter(l,player,.03,1,blocked)
   assert.ok(near(player,l)>.75)
   const spot={...l}
   skitter(l,player,.03,1.03,()=>true)
   assert.ok(near(spot,l)===0)
   for(let j=0;j<1500;j++){
     skitter(l,player,1/30,1.1+j/30,blocked)
     assert.ok(!blocked(l.x,l.z,.14)&&hypot(l.cx-l.x,l.cz-l.z)<2.501)
   }
 }
})
test('bounded shared buffers, daylight and range culling, hand props and mainland cleanup',()=>{
 for(const compact of [false,true]){
   const scene=new T.Scene(),p=actor(circuits[0]),root=new T.Group(),grip=new T.Group()
   root.add(grip);root.position.set(p.x,1.87,p.z)
   p.actor={root,grip};p.activity='cycle'
   const state={time:2,player:{x:3.6,z:1085},climate:{sky:{hour:12}}}
   const draw=islandFauna(scene,[p],blocked,compact,()=>new T.Group())
   const [parts,bike,wheels]=draw.batches
   assert.equal(parts.instanceMatrix.count,128)
   const refs=draw.batches.map(b=>b.geometry)
   draw(state)
   assert.ok(parts.visible&&bike.visible&&wheels.visible&&wheels.count===2)
   const update=parts.instanceMatrix.version
   state.time+=.005;draw(state)
   assert.equal(parts.instanceMatrix.version,update)
   state.climate.sky.hour=22
   state.time+=.1;draw(state)
   assert.equal(parts.count,4)
   for(const key of ['dog','fish',null]){
     p.activity=key;lifeProps(p.actor,key)
     state.time+=.1;draw(state)
     assert.equal(bike.visible,false)
     assert.equal(wheels.visible,false)
     if(key==='dog')assert.equal(parts.count,33)
     else assert.equal(parts.count,key?6:0)
     assert.ok(parts.instanceMatrix.array.every(Number.isFinite)&&parts.count<=128)
   }
   state.time+=.09;state.player.z=79;draw(state)
   assert.ok(draw.batches.every((b,j)=>!b.visible&&b.geometry===refs[j]))
 }
})
test('six fabric shades share a program and never recolour the face or change source maps',()=>{
 const colors=new Set(),prints=new Set()
 for(let i=0;i<6;i++){
   const model=new T.Group(),body=new T.MeshStandardMaterial(),face=body.clone()
   body.name='casual_body';face.name='head'
   const original=face.onBeforeCompile
   model.add(new T.SkinnedMesh(new T.BufferGeometry(),[body,face]))
   vacationWear({model},i)
   const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>'}
   body.onBeforeCompile(shader)
   colors.add(shader.uniforms.fabric.value.getHex());prints.add(shader.uniforms.printId.value)
   assert.ok(shader.vertexShader.includes('clothPoint')&&shader.fragmentShader.includes('printMix'))
   assert.equal(body.customProgramCacheKey(),'island-prints')
   assert.equal(face.onBeforeCompile,original)
 }
 assert.equal(colors.size,6);assert.equal(prints.size,3)
})
test('waterfront hooks, ice cream van footprint, gull and pelican centres, indexed wheel budget',()=>{
 for(const k of ['cycle','show','van','walk','queue','fishing','birds','iguana']){
   const p=islandCamera(k)
   assert.ok(!blocked(p.x,p.z,.3),k)
   assert.ok(island.height(p.x,p.z)>1.8,k)
 }
 assert.ok(blocked(bridgeX+van.x,islandZ+van.z,.2))
 assert.ok(!blocked(bridgeX+van.x-1.65,islandZ+van.z,.22))
 for(let i=0;i<4;i++){
   const t=buildTile(data,{name:'marina-'+i,ids:[]})
   const s=t.surface.finish,centres=k=>new Set(Array.from({length:s.length/3},(_,j)=>j*3)
    .filter(j=>s[j]===k).map(j=>s[j+1]+','+s[j+2])).size
   assert.equal(centres(K.bird),5);assert.equal(centres(K.perch),1)
 }
 const [bike,wheel]=cycleGeometry()
 const triangles=(bike.index.count+2*wheel.index.count)/3
 console.log('bicycle triangles',triangles)
 assert.ok(triangles<5700)
 for(const g of [bike,wheel]){
   assert.ok(g.attributes.normal.array.every(Number.isFinite))
   assert.ok(g.attributes.position.array.every(Number.isFinite))
 }
})

test('towel and body envelopes are clear of posts, chairs and the neighbouring surfboards',()=>{
 const guests=extras.filter(q=>q.activity==='sun')
 for(const p of guests)for(let j=-12;j<=12;j++)for(let k=-5;k<=5;k++){
   const x=p.x+j*.1,z=p.z+k*.1
   assert.ok(!island.wall(x,z,.061),'blocked towel '+[x,z])
   for(const [i,[a,b]] of data.umbrellas.entries()){
     const u=x-a-bridgeX,v=z-b-islandZ
     assert.ok(Math.abs(Math.abs(u)-.853)>.36||v<-.31||v>1.74,'chair '+[i,u,v])
     assert.ok(i%2||Math.abs(u-.54)>.3||v< -1.18||v>-.55,'board '+[i,u,v])
   }
 }
})
test('all lounger beds, board rails and serving ledges have matching ground and eye clearance',()=>{
 for(const [i,[a,b]] of data.umbrellas.entries()){
   const x=bridgeX+a,z=islandZ+b
   for(const side of [-1,1]){
     const u=x+.853*side
     assert.ok(island.wall(u,z+.73,.12),'walk through lounger '+i)
     assert.ok(island.wall(u,z-.1,.05,data.level+.36))
     assert.ok(!island.wall(u,z+.73,.05,data.level+1.43))
   }
   if(i%2===0){
     assert.ok(island.wall(x+.54,z-.9,.1),'board '+i)
     assert.ok(island.wall(x+.54,z-.79,.08,data.level+1.51))
   }
 }
 assert.ok(island.wall(bridgeX+van.x+1.2,islandZ+van.z,.08))
 assert.ok(island.wall(bridgeX+van.x,islandZ+van.z,.08,data.level+3))
})
test('when someone parks in the lane walkers and bikes take the clear return lane, without teleporting',()=>{
 for(const q of circuits){
   const p=actor(q),player=sampleLane(q,q.start+4),state={player}
   let elapsed=0,stopped=0,turned=false,progress=0
   for(let i=0;i<60*17;i++){
     const prev={...p}
     advance(p,[p],state,1/60,elapsed+=1/60)
     assert.ok(near(p,prev)<.054,'jump on '+q.activity)
     assert.ok(near(p,player)>(q.activity==='cycle'?1.15:.65),'contact '+q.activity+' '+near(p,player))
     if(near(p,player)<3.1&&p.routine.holding&&p.routine.pace<.01)stopped++
     if(p.x<q.cx-.85*q.r)turned=true
     if(turned)progress+=near(p,prev)
   }
   assert.ok(stopped>=15&&turned&&progress>3,q.activity+' stuck '+[stopped,turned,progress])
 }
})
test('a low-rate detail tick never leaves a ghost bike after an interruption or a nearby teleport',()=>{
 const p=actor(circuits[0]),root=new T.Group(),grip=new T.Group()
 root.add(grip);p.actor={root,grip};p.activity='cycle'
 const state={time:1,player:{x:4,z:1085},climate:{sky:{hour:12}}}
 const draw=islandFauna(new T.Scene(),[p],blocked,true,()=>new T.Group())
 draw(state)
 assert.ok(draw.batches[1].visible)
 p.activity=null;state.time+=.009;draw(state)
 assert.ok(!draw.batches[1].visible&&!draw.batches[2].visible)
 p.activity='cycle';state.time+=.009;draw(state)
 assert.ok(draw.batches[1].visible)
 p.offDuty=true;state.player.z=1160;state.time+=.009;draw(state)
 assert.ok(draw.batches.every(o=>!o.visible))
})

test('all shore props stand on land, and day visitors can reach dry shelter without clipping the chair backs',()=>{
 for(const [a,b] of data.umbrellas){
   for(let i=-6;i<=6;i++)for(let j=-6;j<=9;j++)assert.equal(island.zone(a+bridgeX+i*.2,b+islandZ+j*.2),'land')
 }
 for(const p of extras.filter(a=>a.activity==='sun')){
   const s=p.shelter
   for(let i=0;i<=50;i++)assert.equal(blocked(p.x+(s.x-p.x)*i/50,p.z+(s.z-p.z)*i/50,.29),false)
   assert.ok(data.umbrellas.some(([a,b])=>hypot(a+bridgeX-s.x,b+islandZ-s.z)<1.3))
 }
 for(const key of ['towel','shade']){
   const q=islandCamera(key)
   assert.ok(!blocked(q.x,q.z,.32))
 }
})
test('compact mode picks the closest reptile, even if another earlier spot is within the same LOD range',()=>{
 const scene=new T.Scene()
 const draw=islandFauna(scene,[],blocked,true,()=>new T.Group())
 const [first,second]=draw.lizards
 const player={x:first.x,z:first.z+1}
 second.x=second.cx=player.x+.47;second.z=second.cz=player.z
 draw({time:1,player})
 assert.ok(second.pace>0)
 assert.equal(first.pace,0)
 assert.equal(draw.batches[0].count,25)
})
test('instance bounds contain the dog, bike and reptile vertices in camera and shadow passes',()=>{
 const list=circuits.map(actor)
 for(const p of list){
   const root=new T.Group(),grip=new T.Group()
   root.add(grip);grip.position.set(.21,.93,-.18)
   root.position.set(p.x,1.86,p.z)
   p.actor={root,grip};p.activity=p.point.activity
 }
 const scene=new T.Scene(),draw=islandFauna(scene,list,blocked,false,()=>new T.Group())
 const m=new T.Matrix4(),v=new T.Vector3()
 for(const player of [{x:-45,z:1095},{x:3,z:1084}]){
   for(const p of list)p.actor.root.visible=near(p,player)<24
   draw({time:player.z,player})
   for(const o of draw.batches){
     if(!o.visible||!o.isInstancedMesh)continue
     assert.ok(o.frustumCulled)
     for(let j=0;j<o.count;j++){
       o.getMatrixAt(j,m)
       const pos=o.geometry.attributes.position
       for(let i=0;i<pos.count;i++){
         v.fromBufferAttribute(pos,i).applyMatrix4(m)
         assert.ok(o.boundingSphere.containsPoint(v),o.name+' '+[j,i])
       }
     }
   }
 }
})
