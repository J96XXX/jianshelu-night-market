import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import * as T from 'three'
import {bridgeX,island,npcs,stores} from './island.js'
import {coastalRoutes} from './coastalLife.js'
import {activityPoints} from './islandLife.js'
import {circuits} from './islandRoutine.js'

import {trafficFlow} from './bridgeTraffic.js'
import {residents,elapse,streets,walkIsland,remember,walkPose} from './islandSchedule.js'
import {driver,promenade} from './coastalFigures.js'
import {accessRoute} from './boarding.js'
import {makeFleetCar} from './fleet.js'
import {promptText} from './hints.js'
import {nearestStall} from './wish.js'
import {firstSteps,refresh} from './guidance.js'
import {menuFor} from './goods.js'
import {purchase} from './checkout.js'
import {DEFAULT_RELAY} from './match.js'
const {terrain,boxes,cylinders}=JSON.parse(readFileSync('../resources/port/collision.json'))
const samples=[]
for(let i=0;i<terrain.length;i+=3)
 samples[Math.round((terrain[i]+70)/2.5)+57*Math.round((terrain[i+2]+70)/2.5)]=Math.round(terrain[i+1]*1000)
globalThis.self=globalThis
T.TextureLoader.prototype.load=()=>new T.Texture()
const noop=()=>{}
const ctx=new Proxy({createRadialGradient:()=>({addColorStop:noop}),createLinearGradient:()=>({addColorStop:noop})},{get:(o,k)=>o[k]||noop})
globalThis.document={createElement:()=>({getContext:()=>ctx}),getElementById:id=>({textContent:id==='portTerrain'?JSON.stringify({boxes,cylinders,samples}):'',remove(){}})}
const {islandPopulation}=await import('./crowd.js')
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const sky={hour:14,rain:0},away={x:0,z:0},wall=(x,z,r)=>island.wall(x,z,r)
const seed=n=>()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)
test('10.1 all 76 circuits, closing edges, shop aprons and pier lips clear the runtime map',()=>{
 const stops=new Set()
 let samples=0
 for(const route of streets)for(const [i,a] of route.entries()){
   const b=route[(i+1)%route.length],n=Math.ceil(gap(a,b)*8)
   assert.ok(n>0)
   if(a.stop)stops.add(a.stop)
   if(a.stop==='shop')assert.ok(stores.some(s=>gap(a,s)<3.1))
   if(a.stop==='fish')assert.equal(island.zone(a.x,a.z),'pier')
   let prev=island.height(a.x,a.z)
   for(let j=0;j<=n;j++){
     const x=a.x+(b.x-a.x)*j/n,z=a.z+(b.z-a.z)*j/n,y=island.height(x,z)
     assert.equal(wall(x,z,.24),false)
     assert.ok(Math.abs(y-prev)<.13)
     prev=y;samples++
   }
 }
 assert.equal(streets.length,76)
 assert.ok(samples>100000)
 assert.deepEqual(stops,new Set(['shop','home','beach','rest','fish']))
 console.log('route samples',samples)
})
test('10.1 no resident or shopkeeper stays parked, time away includes breaks, shopping, beach, fishing and return home',()=>{
 const list=residents()
 let longest=0,home=0
 const acts=new Set()
 for(const q of list){
   let distance=0,still=0,departed=false
   for(let t=0;t<1200;t++){
     const x=q.x,z=q.z
     elapse(q,1,sky)
     const d=Math.hypot(q.x-x,q.z-z)
     assert.ok(d<1.53)
     distance+=d
     if(q.pause&&q.action)acts.add(q.action)
     still=d<.01?still+1:0
     longest=Math.max(longest,still)
     if(gap(q,q.route[0])>8)departed=true
     if(departed&&q.stop==='home'){home++;departed=false}
   }
   assert.ok(distance>680,'walker '+q.id+' '+distance)
 }
 assert.ok(longest<16&&home>list.length)
 assert.deepEqual(acts,new Set(['drink','queue','photo','fish']))
 console.log('longest stationary seconds',longest,'homecomings',home)
})
test('10.1 a remote clock catches up on approach, one rig leases one identity, no jump on return',()=>{
 const slots=Array.from({length:6},(_,i)=>({actor:{root:{}},shadow:{},islander:true,i,offDuty:true}))
 const pop=islandPopulation(slots,wall),q=pop.locals[12],ref={...q}
 for(let t=0;t<=30;t+=.125)pop(away,t,sky)
 assert.ok(gap(ref,q)>5)
 elapse(ref,30.25,sky)
 pop({x:ref.x+1.5,z:ref.z},30.25,sky)
 assert.ok(q.actor&&gap(q.actor,ref)<1e-6&&gap(q,ref)<1e-6)
 pop(away,31,sky)
 assert.ok(!q.actor&&slots.every(s=>s.offDuty))
 const after={...q}
 for(let t=32;t<73;t+=.25)pop(away,t,sky)
 elapse(after,42,sky)
 pop({x:after.x,z:after.z+1.7},73,sky)
 assert.ok(gap(after,q)<1e-5)
 assert.ok(new Set(slots.map(s=>s.point)).size===6)
})
test('10.1 live walkers bypass a parked obstacle, resume and never enter it',()=>{
 const route=[{x:0,z:0,stop:'home',angle:0},{x:0,z:14,stop:'rest',angle:0}]
 const q={index:1,route,dir:1,id:1,pace:1.12,pause:0,wait:0,walking:true}
 const p={x:0,z:0,point:q},state={player:{x:12,z:9},climate:{sky}}
 const block=(x,z,r)=>Math.hypot(x,z-6)<.7+r
 let maxZ=0,lateral=0
 for(let i=0;i<820;i++){
   walkIsland(p,[p],state,block,i/30,1/30,(x,z,v)=>{
     const k=Math.min(1,v/30/Math.hypot(x,z))
     p.x+=k*x;p.z+=k*z
   })
   remember(p,i/30)
   assert.ok(!block(p.x,p.z,.18))
   maxZ=Math.max(maxZ,p.z);lateral=Math.max(lateral,Math.abs(p.x))
 }
 assert.ok(lateral>1&&maxZ>13.8)
})
test('10.1 rain cuts beach rest, evening reverses departure, fishing tackle waits for alignment',()=>{
 const q=residents()[0],k=q.route.findIndex(a=>a.stop==='shop')
 const stop=(index,hour,rain=0)=>{
   const pt=q.route[index],s={...q,x:pt.x,z:pt.z,index,pause:0}
   elapse(s,.02,{hour,rain})
   return s
 }
 assert.equal(stop(0,19).dir,-1)
 assert.equal(stop(0,8).dir,1)
 assert.equal(stop(k,10).action,'queue')
 const s=q.route.findIndex(a=>a.stop==='fish'),f=stop(s,10)
 assert.equal(walkPose({point:f,angle:f.facing},0),'fish')
 assert.equal(walkPose({point:f,angle:f.facing+1},0),null)
 assert.ok(f.pause>stop(s,10,.9).pause)
 const beach=residents().find(r=>r.route.some(a=>a.stop==='beach'))
 const index=beach.route.findIndex(a=>a.stop==='beach'),pt=beach.route[index]
 Object.assign(beach,{x:pt.x,z:pt.z,index,pause:0})
 const wet={...beach}
 elapse(beach,.1,sky);elapse(wet,.1,{hour:12,rain:1})
 assert.ok(beach.pause>wet.pause&&beach.action==='photo'&&!wet.action)
})
test('10.2 head count, roles, real-area density, three bounded instanced draws with independent mobile budget',()=>{
 const extra=coastalRoutes(()=>.5).filter(q=>q.zone==='island').length+circuits.length
 const before=activityPoints.length+extra,list=residents(),after=list.length+extra+activityPoints.length-npcs.length
 assert.equal(before,62);assert.equal(after,330)
 assert.equal(list.filter(q=>q.source).length,npcs.length)
 for(const role of ['local','angler','visitor'])assert.ok(list.filter(q=>q.role===role).length>30)
 const spots=[[1,1051],[119,1090],[2,1090],[-42,1102],[176,826],[248,1311],[361,1199],[300,860]]
 let total=0
 for(let j=0;j<16;j++){
   for(const [x,z] of spots)total+=list.filter(q=>gap(q,{x,z})<27).length
   for(const q of list)elapse(q,15,sky)
 }
 assert.ok(total/(spots.length*16)>5)
 console.log('headcount',before,after,'average within 27m',total/(spots.length*16))
 for(const compact of [true,false]){
   const scene=new T.Scene(),group=promenade(scene,list,compact,island.height,wall)
   group.display({x:1,z:1051},101)
   assert.equal(group.meshes.length,3)
   assert.equal(group.cap,compact?22:36)
   assert.ok(group.meshes[0].count>0)
   for(const b of group.meshes)assert.ok(b.isInstancedMesh&&b.count<=b.instanceMatrix.count&&b.instanceMatrix.array.every(Number.isFinite))
   group.display(away,102)
   assert.ok(group.meshes.every(b=>b.count===0&&!b.visible))
 }
})
test('10.3 driver fits each cabin, follows wheel plane on both headings and remains behind transparent LOD glass',()=>{
 for(const kind of ['city','taxi','delivery','sports']){
   const car=makeFleetCar(kind),d=driver(car,2),b=d.body,g=b.geometry
   g.computeBoundingBox()
   assert.ok(g.boundingBox.max.y+b.position.y<car.profile.H)
   assert.ok(g.boundingBox.min.z<-.36&&b.position.x===-.33)
   assert.ok(car.far.children.some(o=>o.material.transparent&&o.geometry.index.count))
   for(const a of [0,Math.PI,1.2]){
     car.place({x:176,z:395,a,shadow:new T.Object3D(),steer:0},(x,z)=>.05*z,false)
     car.root.updateMatrixWorld(true)
     const h=b.localToWorld(new T.Vector3(0,1,0))
     const local=car.root.worldToLocal(h)
     assert.ok(Math.abs(local.x+.33)<1e-5&&Math.abs(local.y-1-car.profile.lift)<1e-5)
   }
   d.yieldSeat(.11);assert.ok(b.position.x>-.33&&b.position.x<.33)
   d.yieldSeat(.4);assert.equal(b.position.x,.33)
   d.reset();assert.equal(b.position.x,-.33)
 }
})
test('10.4 both lanes, slow only, no duplicate colliders, no dead stop behind a loan, safe return',()=>{
 for(const compact of [false,true])for(const sign of [-1,1]){
   const flow=trafficFlow(compact,seed(7)),all=flow.cars.length,vehicles=[]
   const c=flow.cars.find(q=>q.z>230&&q.z<560&&q.sign===sign)
   const player={x:bridgeX-sign*4.6,z:c.z+sign*25},state={player}
   flow.update(.033,state,vehicles,[])
   assert.ok(!flow.take(c,player,vehicles))
   for(let i=0;i<230&&!flow.closest(player);i++)flow.update(.033,state,vehicles,[])
   assert.ok(flow.closest(player)===c&&c.speed<=3.6)
   c.model=makeFleetCar(c.kind);c.shadow=new T.Object3D()
   assert.ok(accessRoute(c,player,flow.blocked))
   assert.equal(accessRoute(c,player,()=>true),null)
   assert.ok(flow.blocked(c.x,c.z,.2)&&!flow.blocked(c.x,c.z,.2,c))
   assert.ok(flow.take(c,player,vehicles)&&!flow.take(c,player,vehicles))
   assert.ok(vehicles.length===1&&!flow.blocked(c.x,c.z,.2))
   state.ride=c;player.x=c.x;player.z=c.z
   const start=c.z
   for(let j=0;j<50;j++)flow.update(.033,state,vehicles,[])
   assert.equal(c.z,start)
   player.x=bridgeX+11;state.ride=null
   let passes=0
   for(let j=0;j<1040;j++){
     flow.update(.033,state,vehicles,[])
     for(const other of flow.cars)if(other.sign===sign&&Math.abs(other.z-c.z)<.3&&gap(other,c)>1.8)passes++
   }
   assert.ok(passes>0&&flow.cars.length===all-1)
   player.z+=160
   flow.update(.033,state,vehicles,[])
   assert.equal(flow.cars.length,all);assert.equal(vehicles.length,0)
   assert.ok(gap(player,c)>=139)
 }
 assert.match(promptText('F接手驾驶 · 夜市出租车',true),/上车.*接手驾驶/)
})
test('10.4 an ignored offer clears itself and a driving player never flags another commuter',()=>{
 const flow=trafficFlow(false,seed(2)),c=flow.cars[3],player={x:bridgeX-4.55,z:c.z+25}
 let stop=false
 for(let i=0;i<360;i++){
   flow.update(1/30,{player},[],[])
   if(c.speed<.1)stop=true
 }
 assert.ok(stop&&c.z>player.z+5)
})
test('10.5 follow prioritises open, affordable, packable stalls and preserves a manual waypoint',()=>{
 const markers={stalls:[{id:0,x:1,z:0,closed:true},{id:1,x:2,z:0}]}
 assert.equal(nearestStall(markers,{tasted:new Set(),player:away}).id,1)
 const stalls=['果汁','烤串','糖水铺'].map((name,id)=>({name,id,x:id+1,z:0}))
 const world={stalls},state={tasted:new Set(),player:away,money:8,climate:{sky}}
 let d=refresh({follow:'food'},world,state)
 assert.equal(d.x,1)
 state.money=1
 const cheaper=refresh(d,world,state)
 assert.equal(cheaper.x,2);assert.equal(nearestStall(world,state),stalls[1])
 assert.match(firstSteps(world,state,false).stop[0],/¥1/)
 state.pack={bag:[],canTakeFood:g=>g.cost===8}
 state.money=10
 assert.equal(nearestStall(world,state),stalls[2])
 state.pack.canTakeFood=()=>false
 assert.equal(firstSteps(world,state,true).title,'背包已满')
 const pin={x:1,z:0}
 assert.equal(refresh(pin,world,state),pin)
})
test('10.5 first purchases rebate once, duplicates, island shops and failed purchases never advance it',()=>{
 const stalls=Array.from({length:5},(_,id)=>({name:'烤串',id}))
 const state={money:10,tasted:new Set(),pack:{bag:[],add:()=>true,save(){}}}
 const buy=s=>purchase(state,s,menuFor(s)[0])
 for(const s of stalls)buy(s)
 assert.equal(state.money,35)
 buy(stalls[4]);buy({name:'烤串',building:2})
 assert.equal(state.tasted.size,5);assert.equal(state.money,33)
 state.pack.add=()=>false
 assert.equal(buy({name:'烤串',id:7}).error,'full')
 assert.equal(state.tasted.size,5)
})
test('10.6 no legacy filler in runtime or shipped HTML, relay exact',()=>{
 const forbidden=['寻'+'味','到不同摊位尝尝'+'小吃','自由'+'探索','集齐'+'五味','第一站'+' · ','再逛'+' ']
 const files=['index.html',...readdirSync('.').filter(f=>f.endsWith('.js'))]
 if(process.env.ULTIMATE12_FILE)files.push(process.env.ULTIMATE12_FILE)
 for(const file of files){
   const body=readFileSync(file,'utf8')
   for(const key of forbidden)assert.ok(!body.includes(key),file+' '+key)
 }
 assert.equal(DEFAULT_RELAY,'wss://minigames-relay.prong-jackrabbit.workers.dev')
})

test('复审 ① 钓友身份与真实钓点一致，走到水边才举竿',()=>{
 const anglers=residents().filter(q=>q.role==='angler')
 assert.ok(anglers.length>=30)
 for(const q of anglers){
   assert.ok(q.route.some(p=>p.stop==='fish'&&island.zone(p.x,p.z)==='pier'))
   let observed=false
   for(let t=0;t<2050&&!observed;t++){
     elapse(q,1,sky)
     if(q.action==='fish'){
       observed=true
       assert.equal(island.zone(q.x,q.z),'pier')
     }
   }
   assert.ok(observed,'missed the pier '+q.id)
 }
})
test('复审 ① 宽车挡路时完整绕行，离开高精度区后仍沿原绕行线走',()=>{
 for(const width of [1.25,2,2.65,3])for(const remote of [false,true]){
   const q={index:1,route:[{x:0,z:0},{x:0,z:16}],dir:1,id:1,pace:1.2,pause:0,wait:0,walking:true}
   const p={x:0,z:0,point:q},player={x:18,z:16}
   const blocked=(x,z,r)=>Math.abs(x)<width+r&&Math.abs(z-6)<1.65+r
   let peak=0,detour=false
   for(let i=0;i<850;i++){
     if(remote&&detour){
       elapse(q,1/30,sky)
       p.x=q.x;p.z=q.z
     }else{
       walkIsland(p,[p],{player},blocked,i/30,1/30,(x,z,v)=>{
         const k=Math.min(1,v/30/Math.hypot(x,z))
         p.x+=k*x;p.z+=k*z
       })
       remember(p,i/30)
       if(q.detour&&Math.abs(p.x)>.45)detour=true
     }
     peak=Math.max(peak,p.z)
     assert.ok(!blocked(p.x,p.z,.18),'clipped at '+[width,remote,p.x,p.z])
     if(peak>15.9)break
   }
   assert.ok(detour&&peak>15.9)
 }
})
test('复审 ② 服装染色不污染脸和手，同帧接管骨骼后不能保留远景分身',()=>{
 const q={x:2,z:1051,id:2,angle:0,pace:1}
 const {meshes,display}=promenade(new T.Scene(),[q],true,island.height,()=>false)
 display({x:1,z:1047},1)
 for(const m of meshes.slice(0,2)){
   const mask=m.geometry.getAttribute('garment').array
   assert.ok(mask.includes(1)&&mask.includes(0))
   const shader={vertexShader:'#include <color_vertex>'}
   m.material.onBeforeCompile(shader)
   assert.match(shader.vertexShader,/mix\(color.rgb, vColor.rgb, garment\)/)
 }
 assert.equal(meshes[0].count,1)
 q.actor={actor:{root:{visible:true}}}
 display({x:1,z:1047},1.001)
 assert.ok(meshes.every(m=>!m.visible&&!m.count))
})
test('复审 ③④ 四类车从两侧上下车都绕开已占用的副驾，后方被堵可绕前方',async()=>{
 const {startBoarding,advanceBoarding}=await import('./boarding.js')
 for(const kind of ['city','taxi','delivery','sports']){
   const model=makeFleetCar(kind),v={x:0,z:0,a:0,car:true,model,commuter:true}
   for(const x of [-2.1,2.1])for(const enter of [true,false]){
     const outside={x,z:.25}
     const route=accessRoute(v,outside,()=>false)
     assert.equal(route.side,-1)
     const state={ride:enter?v:null}
     startBoarding(state,v,outside,enter,route)
     let leftOpen=false
     for(let j=0;j<480&&state.boarding;j++){
       const b=state.boarding
       if(b.px>0)assert.ok(b.px>model.profile.W+.19||Math.abs(b.pz)>model.profile.L+.2,kind)
       assert.equal(model.passenger.rotation.y,0)
       if(Math.abs(model.door.rotation.y)>.25)leftOpen=true
       advanceBoarding(state,1/120)
     }
     assert.ok(leftOpen&&!state.boarding)
     assert.equal(model.door.rotation.y,0)
   }
   const front=accessRoute(v,{x:2,z:.1},(x,z)=>z>1.9)
   assert.ok(front&&front.bend<0)
   assert.equal(accessRoute(v,{x:2,z:.1},(x,z)=>Math.abs(z)>1.9),null)
 }
})
test('复审 ④ 交接期间后车让行，海钓互动不被上车键覆盖',()=>{
 const flow=trafficFlow(false,seed(33)),c=flow.cars[3]
 const p={x:c.x,z:c.z+22},v={...p,commuter:true,car:true}
 const state={player:p,ride:v,boarding:{v}}
 for(let i=0;i<140;i++)flow.update(.033,state,[v],[])
 assert.ok(gap(c,p)>4&&c.shift===0&&c.speed<1)
 state.boarding=null
 for(let i=0;i<210;i++)flow.update(.033,state,[v],[])
 assert.ok(c.z>p.z+3)
 const prompt='F接手驾驶 · 配送厢车　E 海钓'
 assert.match(promptText(prompt,false),/<kbd>F.*<kbd>E/)
 assert.match(promptText(prompt,true),/上车.*点互动 海钓/)
})
test('复审 ⑤ 金币和背包变动不能挪走还能购买的目的地，无法装入才取消',()=>{
 const stalls=['果汁','烤串'].map((name,id)=>({id,name,x:0,z:id*12}))
 const state={money:7,player:{x:0,z:0},pack:{bag:[],canTakeFood:()=>true},tasted:new Set(),climate:{sky}}
 const pin=refresh({follow:'food'},{stalls},state)
 state.player.z=12;state.money++
 assert.equal(refresh(pin,{stalls},state),pin)
 state.pack.bag.push({})
 assert.equal(refresh(pin,{stalls},state),pin)
 state.pack.bag.push({});state.pack.canTakeFood=()=>false
 assert.equal(refresh(pin,{stalls},state),null)
})
