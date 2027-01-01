import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {cityMeta} from './cityMeta.mjs'
import * as T from 'three'

const {terrain,boxes,cylinders}=JSON.parse(readFileSync('../resources/port/collision.json','utf8'))
const samples=[]
for(let i=0;i<terrain.length;i+=3){
 const x=Math.round((terrain[i]+70)/2.5),z=Math.round((terrain[i+2]+70)/2.5)
 samples[x+57*z]=Math.round(terrain[i+1]*1000)
}
globalThis.self=globalThis
globalThis.document={
 getElementById:id=>({textContent:JSON.stringify({boxes,cylinders,samples}),remove(){}}),
 createElement:()=>({getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})})
}
T.TextureLoader.prototype.load=function(url,ready){
 assert.ok(url.startsWith('data:image/'))
 const tex=new T.Texture()
 if(ready)queueMicrotask(()=>ready(tex))
 return tex
}
const {initWorld,height}=await import('./world.js')
const meta=cityMeta()
const world=initWorld({...meta,removed:new Set(),scene:new T.Scene()})

const {walkGuide,point}=await import('./guidance.js')
const distance=(p,d)=>Math.hypot(p.x-d.x,p.z-d.z)
import {nightTrip,bridgeDistance,travelPrompt,tripHint} from './nightTrip.js'
import {portals,spawn,games,island,bridgeX} from './island.js'
import {islandPath,pathSteps,islandTurn} from './islandRoute.js'
import {advancePlan,crossingTurn,drawBridge} from './islandRadar.js'
import {coastalWalk,startWalk} from './coastalLife.js'
import {walkIsland} from './islandSchedule.js'
import {steerDrive} from './streetDrive.js'
import {allowed,MACHETE,CLUB,BOW} from './equipment.js'
import {bufferTap} from './fireControl.js'
import {promptText} from './hints.js'
const {homeX,homeZ,homeGuide,front}=await import('./residence.js')
const {entry}=await import('./homeLayout.js')
const {advanceCrowd,islandPopulation}=await import('./crowd.js')
const home=['回家 · 恶搞之家',front,homeX,true]
const inHome=p=>Math.abs(p.x-homeX)<6.72&&Math.abs(p.z-homeZ)<4.8

test('12.1 actual spawn through all five stops and back indoors using only collision-tested steps',()=>{
 const trip=nightTrip(home),p={x:homeX+entry.x,z:homeZ+entry.z}
 let walked=0,calls=0,pending=0
 for(let i=1;i<=5;i++){
   const d={...point(trip.next),tour:trip.number}
   assert.equal(i,d.tour)
   const guide=d.home?homeGuide(world):walkGuide(world,d)
   let waits=0
   for(let j=0;j<12000;j++){
     const note=trip.step(d,p,null,'20:0'+i,inHome(p))
     if(note)break
     const t=calls++/30
     let q=crossingTurn(p,d,null)
     if(q===undefined)q=d.home?guide(p,null,t):guide(p,t)
     if(q===null){assert.ok(++waits<45);pending++;continue}
     assert.ok(q,'no turn at '+JSON.stringify(p))
     waits=0
     const k=Math.min(1,.155/distance(p,q))
     const y=height(p.x,p.z)
     const step=world.walk(p,(q.x-p.x)*k,(q.z-p.z)*k)
     assert.ok(step>.00001&&!world.blocked(p.x,p.z),'stuck at '+JSON.stringify(p))
     assert.ok(Math.abs(height(p.x,p.z)-y)<.23)
     walked+=step
   }
   assert.equal(trip.number,i+1,JSON.stringify(p))
 }
 assert.ok(inHome(p)&&walked>2500&&!trip.next)
 assert.match(trip.ticket,/花拱门.*丰城港.*群岛大桥.*西礁岛.*回家/)
 console.log('Continuous walk metres',walked.toFixed(1),'frames',calls,'search frames',pending)
})
test('12.1 cancel does not spend a stamp, dual gate entry and a parked vehicle cannot finish the home stop',()=>{
 for(const gate of [portals[0],spawn('arrival'),{x:bridgeX+4,z:97}]){
   const trip=nightTrip(home)
   for(const p of [{x:0,z:42},{x:125,z:78},gate,spawn('town')]){
     const d={...point(trip.next),tour:trip.number}
     assert.equal(trip.step({...p},p,null,'',false),undefined)
     if(trip.number===3)assert.equal(trip.step(d,{x:144,z:107},null,'',false),undefined)
     assert.ok(trip.step(d,p,{car:true},'15:00',false))
     assert.equal(trip.step(d,p,null,'',false),undefined)
   }
   const d={...point(home),tour:5}
   assert.ok(!trip.step(d,d,{},'',true))
   assert.ok(!trip.step(d,d,null,'',false))
   assert.ok(trip.step(d,d,null,'16:00',true))
   assert.equal(trip.number,6)
 }
})
test('12.1 same bridge, opposite destination, camera and northbound fallback',()=>{
 const p={x:bridgeX,z:700,a:Math.PI}
 assert.match(bridgeDistance(p),/103 m 到岛/)
 assert.match(bridgeDistance(p,spawn('approach')),/617 m 到港/)
 p.a=0
 assert.match(bridgeDistance(p),/617 m 到港/)
 assert.match(bridgeDistance(p,spawn('town')),/103 m 到岛/)
 assert.match(tripHint(4,p,null,false),/过桥/)
 assert.match(tripHint(1,{deck:true},null,true),/下楼/)
})

test('12.2 far coast pedestrian holds position through the whole slow probe, no gap after 210ms',()=>{
 const q={zone:'port',job:'水手',path:{x:0,z:0,dx:1,dz:0,length:14,pace:1,dir:1}}
 const p={i:1,x:6,z:0,point:q,trip:startWalk(q),home:{angle:0}}
 const state={player:{x:60,z:60}}
 const thin=(x,z,r)=>Math.abs(x-6.2)<r
 const move=(x,z,s)=>p.x+=Math.sign(x)*s/60
 for(let i=0;i<36;i++)coastalWalk(p,[],state,thin,i/60,25,move)
 assert.equal(p.x,6)
 for(let i=36;i<124;i++)coastalWalk(p,[],state,thin,i/60,25,move)
 assert.ok(p.x<5.5)
})
test('12.2 island pedestrians leave a narrow obstruction outside their body disc without walking in place',()=>{
 const q={route:[{x:0,z:0},{x:0,z:14}],index:1,dir:1,id:0,pace:1,pause:0,wait:0}
 const p={point:q,x:0,z:3,angle:Math.PI}
 const block=(x,z,r)=>Math.abs(z-3.205)<r
 for(let i=0;i<120;i++){
   walkIsland(p,[p],{player:{x:40,z:40}},block,i/30,1/30,(x,z,v)=>{
     const nz=p.z+Math.sign(z)*v/30
     if(!block(0,nz,.18))p.z=nz
   })
   assert.ok(!block(0,p.z,.18))
 }
 assert.ok(p.z<2)
})
test('12.2 new leased faces drop listening and dance pose, current voice stays facing the player during recovery',()=>{
 const noop=()=>{},root=new T.Group(),p={offDuty:true,islander:true,listening:true,watchingMusic:true,i:1,actor:{root,pose:noop,posture:noop,perform:noop},shadow:new T.Group(),phase:0,speed:1,fixed:true}
 const slots=[p],populate=islandPopulation(slots,(x,z,r)=>island.wall(x,z,r))
 const sky={hour:17,rain:0}
 populate(spawn('town'),1,sky)
 assert.ok(!p.offDuty&&!p.listening&&!p.watchingMusic)
 let walks=0
 p.point.role='local';p.routine=null;p.resume={};p.walkBack=()=>{walks++;return true}
 const state={time:1,player:{x:p.x+2,z:p.z},climate:{sky},dialogue:{bubble:{p}}}
 for(let i=0;i<30;i++)advanceCrowd(slots,[],1/30,1+i/30,state,()=>false,()=>true)
 assert.equal(walks,0)
 assert.ok(Math.sin(p.angle)<-.9)
 state.dialogue=null
 advanceCrowd(slots,[],1/30,2,state,()=>false,()=>true)
 assert.equal(walks,1)
})

test('12.3 handbrake and reverse interlock survives one neutral sample, forward can drive away immediately',()=>{
 for(const hz of [30,60,90,120])for(const car of [true,false]){
   const v={car,speed:1,steer:0,a:0,model:{profile:{A:1.1}}}
   const pedal=(f,hand=false)=>steerDrive(v,f,0,hand,1/hz)
   for(let i=0;i<hz;i++)pedal(-1,true)
   assert.equal(v.speed,0)
   pedal(0)
   for(let i=0;i<Math.floor(hz*.08);i++)pedal(-1)
   assert.equal(v.speed,0)
   for(let i=0;i<hz;i++)pedal(-1)
   assert.ok(v.speed<0)
   for(let i=0;i<hz;i++)pedal(-1,true)
   pedal(1)
   assert.ok(v.speed>0)
 }
})
test('12.3 equipment wheel never offers an attack the seat would swallow',()=>{
 for(const ride of [{car:true},{}]){
   for(const k of [CLUB,BOW,MACHETE])assert.equal(allowed(k,ride),false)
   for(let k=0;k<7;k++)assert.equal(allowed(k,ride),true)
 }
 assert.ok(allowed(MACHETE,null)&&allowed(MACHETE,{skate:true}))
})
test('12.3 single tap queue covers 75ms, excludes tools, bow, empty magazine and locked actions',()=>{
 for(let gun=0;gun<12;gun++){
   const s={gun,ammo:Array(12).fill(2)}
   assert.equal(bufferTap(s,true,.075),gun>=1&&gun<=6)
   for(const t of [-1,0,.076,1])assert.ok(!bufferTap(s,true,t))
   assert.ok(!bufferTap(s,false,.01))
   for(const k of ['seat','boarding','down','reload','fishing'])assert.ok(!bufferTap({...s,[k]:true},true,.05))
   s.ammo[gun]=0
   assert.ok(!bufferTap(s,true,.05))
 }
})

test('12.4 hide competing directions, preserve fishing, vendors, driver and transfer cancellation',()=>{
 const d=spawn('town'),p={x:120,z:76}
 for(const s of ['P返街导航　·　0 装备钓竿','出街口左转','左转前往丰城港','西礁岛 · 靠近店门选购，海边可钓鱼']){
   assert.equal(travelPrompt(s,p,d,null,true),'')
   assert.equal(travelPrompt(s,p,null,null,true),s)
 }
 for(const s of ['E取消快速通行','F接手驾驶','E装备钓竿','E煎饼摊 · 选购'])assert.equal(travelPrompt(s,portals[1],d,null,false),s)
 assert.match(travelPrompt('E快速通行',portals[1],d,null,false),/反向/)
 assert.match(travelPrompt('',portals[0],d,{skate:true},true),/收板/)
})
test('12.4 window and loft instructions use the actual touch action labels',()=>{
 for(const line of ['海景窗降下中 · E 反向升窗','二楼武器库　·　枪墙存取　海景窗边 E 升降','E 升窗 · 面海前跳出窗 · 0 超长海钓竿，按住开火抛竿']){
   assert.doesNotMatch(promptText(line,true),/\bE\b|0 超长/)
   assert.match(promptText(line,true),/互动/)
   assert.match(promptText(line,false),/E/)
 }
})
test('12.5 sliced route matches completed route, bounds visibility checks, cancels in-flight target and caches failures',()=>{
 const old=island.wall
 let n=0,peak=0,frames=0
 island.wall=(...args)=>{n++;return old(...args)}
 try{
   for(const [p,d] of [[spawn('arrival'),spawn('town')],[games[0],games[2]],[games[1],games[3]]]){
     const search=pathSteps(p,d)
     for(;;){
       n=0
       const r=search.next()
       peak=Math.max(peak,n)
       assert.ok(n<=192)
       frames++
       if(!r.done)continue
       assert.deepEqual(r.value,islandPath(p,d))
       assert.ok(r.value.length)
       break
     }
   }
   assert.ok(frames>3)
   assert.equal(islandTurn(games[0],games[2],false),null)
   const p=spawn('town'),d={x:p.x,z:p.z+1}
   assert.equal(islandTurn(p,d,false),d)
   const bad={x:900,z:1100}
   assert.equal(islandTurn(bad,d,false),false)
   n=0
   for(let i=0;i<60;i++)assert.equal(islandTurn(bad,d,false),false)
   assert.equal(n,0)
   console.log('Island routing slices',frames,'peak wall probes',peak)
 }finally{island.wall=old}
})
test('12.5 radar preparation is bounded, one static atlas, no frame repeats the building pass',()=>{
 const create=document.createElement,noop=()=>{}
 let count=0,draws=0,peak=0,frames=0
 const ctx=new Proxy({fill(){draws++}},{get:(o,k)=>o[k]||noop})
 document.createElement=()=>{count++;return {getContext:()=>ctx}}
 try{
   do{
     draws=0;frames++
     if(advancePlan())break
     peak=Math.max(peak,draws)
   }while(frames<50)
   assert.ok(peak<=34&&frames>10&&frames<30)
   assert.equal(count,1)
   draws=0
   for(let i=0;i<80;i++)assert.ok(advancePlan())
   assert.equal(draws,0)
   drawBridge(ctx)
   assert.equal(draws,3)
 }finally{document.createElement=create}
})

test('12.1 quay lane is not a shortcut through a stopped van after the return portal',()=>{
 const blocked=(x,z,r)=>Math.abs(x-177)<1.09+r&&Math.abs(z-75.1)<2.1+r
 for(const x of [175.65,176.5,178.5]){
   const p={x,z:82}
   const nav=homeGuide({blocked})
   let steps=0,queries=0
   for(;steps<420&&p.x<185;steps++){
     const q=nav(p,null,steps/30)
     assert.notEqual(q,false)
     if(!q){queries++;continue}
     const k=Math.min(1,.083/distance(p,q))
     p.x+=(q.x-p.x)*k;p.z+=(q.z-p.z)*k
     assert.ok(!blocked(p.x,p.z,.24),'routed into van '+JSON.stringify(p))
   }
   assert.ok(p.x>=185&&queries<40,JSON.stringify(p))
 }
})

test('12.1 rejoin shifts to the next clear lane when a van parks during the search',()=>{
 let parked=false
 const guide=homeGuide({blocked(x,z,r){return parked&&Math.hypot(x-bridgeX-9,z-76)<.25+r}})
 const p={x:bridgeX,z:76}
 const a=guide(p,null,10)
 assert.deepEqual(a,{x:bridgeX+9,z:76})
 parked=true
 const b=guide(p,null,10.01)
 assert.ok(b&&b.x===a.x&&Math.abs(b.z-a.z)>=1)
})
test('12.1 resumed tour distinguishes outlying piers, the wrong shore and the far side of the gate',()=>{
 for(const i of [1,2,3]){
   assert.match(tripHint(i,spawn('town')),/返港/)
   assert.match(tripHint(i,{x:144,z:107}),/栈桥/)
 }
 assert.match(tripHint(3,{x:197,z:76}),/向西/)
 assert.match(tripHint(4,{x:100,z:76}),/回港/)
 assert.match(tripHint(5,{x:0,z:20}),/海滨路/)
 const pickup='F接手驾驶 · 观光车　E 快速通行'
 const other=travelPrompt(pickup,portals[1],spawn('town'),null,true)
 assert.match(promptText(other,true),/上车.*互动.*反向快返去丰城港/)
 assert.equal(travelPrompt(pickup,portals[1],spawn('approach'),null,false),pickup)
})
test('12.2 no creeping during an unexpired obstacle wait at portrait, medium or far cadence',()=>{
 for(const d of [4,13,26])for(const hz of [30,60,120]){
   const q={zone:'port',job:'水手',path:{x:0,z:0,dx:1,dz:0,length:10,pace:1,dir:1}}
   const p={i:1,x:3,z:0,point:q,trip:startWalk(q),home:{angle:0}}
   const state={player:{x:4.1,z:0}}
   let steps=0
   for(let i=0;i<hz*.5;i++)coastalWalk(p,[],state,()=>false,i/hz,d,()=>steps++)
   assert.equal(steps,0)
   state.player.z=9
   for(let i=hz;i<hz*2;i++)coastalWalk(p,[],state,()=>false,i/hz,d,()=>steps++)
   assert.ok(steps>0)
 }
})
test('12.2 a pending voice and its visible line keep the same nearby actor until release',()=>{
 const p={i:0,islander:true,offDuty:true,actor:{root:{}},shadow:{}}
 const update=islandPopulation([p],()=>false)
 const sky={hour:18,rain:0}
 update(spawn('town'),1,sky)
 const first=p.point
 assert.ok(first&&!p.offDuty)
 assert.doesNotMatch(p.name,/ · \d+$/)
 const player={x:p.x+18,z:p.z}
 p.routine=null
 update(player,2,sky,{dialogue:{waitingFor:p}})
 assert.equal(p.point,first)
 update(player,3,sky,{dialogue:{bubble:{p}}})
 assert.equal(p.point,first)
 update(player,4,sky,{dialogue:{}})
 assert.notEqual(p.point,first)
 update({x:0,z:0},5,sky,{dialogue:{waitingFor:p}})
 assert.ok(p.offDuty)
})
test('12.3 neutral handbrake release holds reverse without claiming to shift, W takes priority',()=>{
 for(const car of [false,true]){
   const v={car,speed:1,steer:0,a:0,model:{profile:{A:1.1}}}
   for(let i=0;i<30;i++)steerDrive(v,0,0,true,1/60)
   assert.equal(v.speed,0)
   assert.ok(v.shiftTime>0&&!v.shifting)
   steerDrive(v,-1,0,false,1/60)
   assert.ok(v.shifting&&v.speed===0)
   steerDrive(v,1,0,false,1/60)
   assert.ok(!v.shifting&&v.speed>0)
 }
})
import {createIslandView} from './islandView.js'
for(const compact of [true,false])test('12.5 covered joints skip the full district scan with identical visibility, compact='+compact,()=>{
 const create=document.createElement
 const ctx=new Proxy({measureText:()=>({width:10})},{get:(target,k)=>target[k]??(()=>{})})
 document.createElement=()=>({getContext:()=>ctx})
 const view=createIslandView({scene:new T.Scene(),uniforms:{},compact},()=>1)
 const visible=()=>view.root.children.filter(n=>n.visible).map(n=>n.name).sort()
 let hits=0
 try{
   for(const [lo,hi] of [[83,101],[790,816]]){
     const p={x:bridgeX,z:(lo+hi)/2}
     view.update(p)
     assert.ok(!view.stats.jointFast)
     for(let i=0;i<170;i++)view.update(p)
     const full=view.stats.candidates
     for(const sign of [1,-1])for(let i=0;i<=hi-lo;i++){
       p.z=sign>0?lo+i:hi-i
       p.x=bridgeX+5.5*Math.sin(i)
       view.update(p)
       const s=view.stats
       if(!s.jointFast)continue
       assert.ok(s.held&&s.candidates<full)
       assert.equal(s.built+s.work+s.retired+s.swaps+s.warmed,0)
       assert.equal(s.resident,view.root.children.length)
       const set=visible()
       assert.equal(s.visible,set.length)
       view.update(p,p)
       assert.ok(!view.stats.jointFast)
       assert.deepEqual(visible(),set)
       hits++
     }
   }
   assert.ok(hits>=80,'covered '+hits)
 }finally{view.dispose();document.createElement=create}
})
