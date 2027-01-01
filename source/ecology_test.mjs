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
const rel='./'
const {createEcology}=await import('./ecology.js')
const {createContacts}=await import('./contacts.js')
const {advanceCrowd}=await import('./crowd.js')
const {setupTrading}=await import('./trading.js')
const {createPatrol}=await import('./patrol.js')
const {games}=await import('./streetGames.js')
const {homeBay}=await import('./portGround.js')
const {residence,homeX,homeZ}=await import('./residence.js')
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const faces=(a,b,angle=a.angle)=>-Math.sin(angle)*(b.x-a.x)-Math.cos(angle)*(b.z-a.z)>.96*gap(a,b)
const noop=()=>{}
function citizen(i,x=0,z=0,job=''){
 const actor={root:new T.Group(),carry:new T.Group(),pose:noop,perform:noop,posture:noop,carryPose:noop}
 return {i,x,z,home:{x,z,angle:0},angle:0,job,actor,phase:0,dir:1,fixed:!!job,speed:1.2,talking:0,shadow:new T.Group()}
}
function market(...people){
 const player=new T.Vector3(0,0,44),scene=new T.Scene()
 const state={player,time:2,night:true,climate:{sky:{hour:20}}}
 const world={people,doors:[],stalls:[],tables:[],extras:[],walk:(p,x,z)=>{p.x+=x;p.z+=z},blocked:()=>false,clear:()=>true}
 const contacts=state.contacts=createContacts(world,state)
 const crowd=()=>advanceCrowd(people,[],.01,state.time,state,world.blocked,world.clear)
 return {world,scene,state,player,contacts,crowd}
}
function counter(sound){
 const p=citizen(6,1.82,0),cook=citizen(7,4,0,'cook')
 const {world,scene,state,crowd}=market(p,cook)
 const stall={x:3.2,z:0,name:'烧烤',id:1}
 world.stalls.push(stall)
 const trade=setupTrading(world)
 trade(20)
 const eco=createEcology(scene,world,state,sound),a=eco.agents[0]
 a.sm.changeTo('browse')
 return {world,scene,state,crowd,trade,p,cook,stall,eco,a}
}
test('58 individual cooks match their own counters even when bumped, 17 self-service stalls stay accessible',()=>{
 const meta=cityMeta()
 const w={doors:[],people:meta.staff.filter(s=>s[3]==='cook').map(([x,z,,job])=>({x,z,job})),
   stalls:meta.stalls.map(([x,z,name],id)=>({x,z,name,id}))}
 const trade=setupTrading(w)
 assert.equal(w.vendors.size,58)
 assert.equal(w.stalls.filter(s=>!w.vendors.has(s)).length,17)
 for(const p of w.people){p.x+=.17;assert.equal(w.vendors.get(p.stall),p)}
 trade(3);assert.ok(w.people.every(p=>p.stall.closed))
 trade(6);assert.ok(w.people.some(p=>!p.stall.closed))
})
test('browsers face their cook, hand over once and leave the player economy untouched',()=>{
 const {state,eco,p,cook,crowd}=counter()
 state.player.set(3.96,0,2)
 state.money=37
 for(let i=0;i<80;i++){state.time+=.01;eco.update(.01);crowd()}
 assert.ok(p.snackKind&&p.served>0)
 assert.equal(cook.served,p.served)
 assert.ok(faces(p,cook)&&faces(cook,p))
 assert.equal(state.money,37)
})
test('no handover or stale queue when a vendor closes, is hurt, is speaking to the player or is in a dispute',()=>{
 for(const prop of ['closed','down','reaction','social','focus']){
  const {trade,cook,eco,p,a}=counter()
  const snack=p.snackMesh
  if(prop==='closed')trade(3)
  else cook[prop]=1
  eco.update(.02)
  assert.ok(!a.stallRef&&p.snackMesh===snack&&!p.served&&!cook.served,prop)
 }
})
test('night audience faces Zhou and leaves at dawn, even while en route or when the performer is interrupted',()=>{
 for(const stop of ['day','reaction','walking']){
  const p=citizen(9,1,-170),zhou=citizen(10,2.15,-173.5,'story')
  const {world,scene,state}=market(p,zhou)
  zhou.storyId='zhou';state.hosts=[zhou]
  const eco=createEcology(scene,world,state),a=eco.agents[0]
  a.sm.changeTo('music')
  if(stop!=='walking'){
   p.x=a.target.x;p.z=a.target.z
   eco.update(.01);eco.update(.01)
   assert.ok(p.watchingMusic&&faces(p,zhou,p.ecoHeading))
  }
  if(stop==='reaction')zhou.reaction={}
  else state.night=false
  eco.update(.01)
  assert.ok(!p.watchingMusic&&a.stateName==='stroll')
 }
})
test('an empty reserved seat is silent, actual tablemates chat, sleep releases seats and puts snacks away',()=>{
 const p=citizen(3),q=citizen(4,0,4)
 const {world,scene,state}=market(p,q)
 world.tables=[{id:1,x:2,z:0,stools:[{x:2,z:0,yaw:0},{x:2,z:-1.5,yaw:Math.PI}]}]
 const eco=createEcology(scene,world,state)
 for(const a of eco.agents)a.sm.changeTo('dine')
 p.x=2
 eco.update(.01);eco.update(.01)
 assert.ok(p.sit&&!q.sit&&!p.talking)
 q.x=2;q.z=-1.5
 eco.update(.01);eco.update(.01)
 assert.ok(p.talking&&q.talking)
 eco.morning()
 assert.ok(eco.agents.every(a=>!a.stoolRef&&!a.p.sit&&!a.p.snackKind&&!a.p.talking))
})
test('a closing host keeps the incident visible but closes the game, then leaves after the apology',()=>{
 const p=citizen(10,0,0,'story')
 Object.assign(p,{game:games.dou,gameOnly:true,storyRing:new T.Group()})
 const {state,crowd,player,contacts}=market(p)
 player.set(0,0,.49);contacts.solve(0,-.08,.01)
 assert.equal(state.dispute.p,p)
 state.climate.sky.hour=22
 crowd()
 assert.ok(!p.offDuty&&p.actor.root.visible&&!p.storyRing.visible)
 assert.ok(contacts.answer('KeyQ'))
 crowd()
 assert.ok(p.actor.root.visible&&p.talking>0)
 for(let i=0;i<270;i++)crowd()
 assert.ok(p.offDuty&&!p.actor.root.visible&&!p.storyRing.visible&&!p.focus)
 state.climate.sky.hour=16;crowd()
 assert.ok(!p.offDuty&&p.storyRing.visible)
})
test('a shove from coincident positions repels without damage, even against a pinned body',()=>{
 const p=citizen(4,0,0,'pier')
 const {player,contacts,state,world}=market(p)
 player.set(0,0,0);player.a=0
 world.blocked=()=>true
 contacts.solve(0,-.07,.01)
 assert.ok(state.dispute&&contacts.answer('KeyT'))
 let retreat=0
 world.walk=(me,x,z)=>{retreat+=z}
 contacts.advance(.01)
 assert.ok(retreat>0&&!p.down)
})
test('working vendors and hosts stay on duty, out-of-range spectators lose focus and the others disperse',()=>{
 const [p,q,r,c,h]=[citizen(1),citizen(2,0,3),citizen(3,2,1),citizen(4,3,0,'cook'),citizen(5,-2,0,'story')]
 const {state,player,world,contacts,scene}=market(p,q,r,c,h)
 const eco=createEcology(scene,world,state)
 player.set(0,0,.49)
 contacts.solve(0,-.08,.01);eco.update(.01)
 assert.ok(q.focus&&r.focus&&!c.focus&&!h.focus)
 r.x=10;contacts.advance(.01)
 assert.ok(!r.focus&&q.focus)
 contacts.mediate(null);eco.update(.01)
 assert.ok(!q.focus&&!state.dispute&&eco.agents[1].target.z>q.z)
})
function beat(){
 const m=market()
 const patrol=createPatrol(m.scene,m.world,m.state,{toast:noop},{note:noop},{equip:noop})
 const tick=(n=1)=>{for(let i=0;i<n;i++){m.state.time+=.02;patrol.update(.02,m.state.time)}}
 return {...m,patrol,o:patrol.officers[0],tick}
}
test('both officers walk a bounded beat, yield to pedestrians, reverse at obstructions and reset',()=>{
 const {patrol,o,tick,player,world}=beat()
 tick(250)
 for(const q of patrol.officers)assert.ok(gap(q,q.home)>3)
 const z=o.z,sign=Math.sign(z-o.home.z)
 player.set(o.x,0,z+sign*.93)
 for(let i=0;i<110;i++){tick();assert.ok(gap(o,player)>.7)}
 player.z=100
 const start=o.z
 world.blocked=()=>true
 tick(80);assert.equal(o.z,start)
 world.blocked=()=>false
 tick(160);assert.ok(Math.abs(o.z-start)>1)
 for(let i=0;i<3000;i++){tick();assert.ok(gap(o,o.home)<16)}
 patrol.reset();assert.equal(gap(o,o.home),0)
})
test('patrol never judges its own dispute or collects money through a wall',()=>{
 const {patrol,o,state,tick,world,player}=beat()
 player.set(o.x,0,o.z+.9)
 state.money=70
 let mediator
 state.dispute={p:o,stage:'shove',age:2}
 state.contacts={mediate(p){mediator=p;state.dispute=null}}
 tick();assert.ok(state.dispute)
 state.dispute.age=6;tick()
 assert.equal(mediator,null)
 world.clear=()=>false
 patrol.setHeat(2);tick()
 assert.ok(!patrol.nearOfficer()&&!patrol.tryPayFine())
 assert.equal(state.money,70)
 assert.equal(state.heat,2)
 world.clear=()=>true
 assert.ok(patrol.tryPayFine());assert.equal(state.money,40)
})
test('a clear nearby officer takes the incident, a blocked party requires the broadcast fallback',()=>{
 for(const visible of [true,false]){
  const {o,tick,state,player,world}=beat(),p={x:o.x+2,z:o.z}
  player.set(o.x+1,0,o.z)
  world.clear=(a,b)=>visible||a!==p&&b!==p
  state.dispute={p,stage:'shove',age:2}
  let mediator
  state.contacts={mediate(p){mediator=p;state.dispute=null}}
  tick()
  if(!visible){assert.ok(state.dispute);state.dispute.age=6;tick()}
  assert.equal(mediator,visible?o:null)
 }
})
test('home TV reports live stalls and open games, morning updates the neighbourhood only once',()=>{
 const {state,world,player}=market()
 world.stalls=[{closed:false},{closed:true}]
 state.hosts=[{game:games.dou},{game:games.hai}]
 state.climate.seconds=72000
 state.hp=80
 let text='',wakes=0
 state.ecology={morning(){wakes++}}
 document.body={classList:{add:noop,remove:noop}}
 const h=residence({world,state,move:noop,hud:{toast(s){text=s}},resetInput:noop,shade:{style:{}},advanceSky:noop})
 player.set(homeX-4.45,0,homeZ+2.6)
 homeBay.tv=false;h.use()
 assert.match(text,/营业 1 摊.*小游戏 2 项/)
 assert.doesNotMatch(text,/归帆/)
 h.use();state.climate.sky.hour=22;world.stalls[1].closed=false;h.use()
 assert.match(text,/2 摊.*1 项/)
 player.set(homeX+4.36,0,homeZ-1.69)
 assert.ok(h.use())
 for(let i=0;i<55;i++)h.tick(.1)
 assert.equal(wakes,1)
})

test('all 101 market posts follow their own opening hours, without assigning an extra seller',()=>{
 const meta=cityMeta()
 const people=meta.staff.map(([x,z,,job],i)=>citizen(i,x,z,job))
 const {world,crowd}=market(...people)
 world.stalls=meta.stalls.map(([x,z,name],id)=>({x,z,name,id}))
 world.doors=meta.doors.map(([side,z,depth,name,centre])=>({side,z,depth,name,centre}))
 const trade=setupTrading(world)
 assert.equal(world.vendors.size,58)
 assert.deepEqual(['shop','buy','cook'].map(job=>people.filter(p=>p.job===job).length),[25,18,58])
 for(const p of people){
  const shop=p.job==='shop'
  const eligible=shop?world.doors.filter(d=>p.x*d.side>0):world.stalls
  const delta=d=>shop?Math.abs(d.centre-p.z):gap(d,p)
  assert.equal(p.site,eligible.slice().sort((a,b)=>delta(a)-delta(b))[0])
  assert.equal(!!p.stall,p.job==='cook')
 }
 for(const h of [20,22,23,1,2,3,6,8,9,10,16]){
  trade(h);crowd()
  for(const p of people)assert.equal(!!p.offDuty,p.site.closed,p.job+' '+h)
 }
})
test('a shift waits for conversation, dispute, fear and injury to end, then clears the old collider',()=>{
 const p=citizen(4,0,0,'buy')
 const {world,crowd,player,contacts}=market(p)
 world.stalls=[{id:1,x:1,z:0,name:'煎饼'}]
 const trade=setupTrading(world)
 trade(23)
 for(const flag of ['talking','social','focus','fear','down','stun']){
  p[flag]=flag==='focus'?player:2
  crowd()
  assert.ok(!p.offDuty&&!contacts.free(0,0),flag)
  p[flag]=0
 }
 crowd()
 assert.ok(p.offDuty&&contacts.free(0,0)&&!p.actor.root.visible&&!p.shadow.visible)
 trade(6);crowd()
 assert.ok(!p.offDuty&&!contacts.free(0,0))
})
test('crowd spacing resolves exact overlaps and updates the rendered body and shadow without causing a dispute',()=>{
 const a=citizen(3),b=citizen(4)
 const {contacts,state,world}=market(a,b)
 for(let i=0;i<30;i++)contacts.space(.01)
 assert.ok(gap(a,b)>=.53&&!state.dispute&&!a.bump&&!b.bump)
 for(const p of [a,b]){
  assert.equal(gap(p,p.actor.root.position),0)
  assert.equal(gap(p,p.shadow.position),0)
 }
 assert.deepEqual(world.people,[a,b])
})
test('an oncoming patrol and a pedestrian pass each other without pinning the player or moving the post',()=>{
 const p=citizen(3,0,-.6),o=citizen(5,0,.6)
 o.job='patrol';o.post=true;o.badge=new T.Group()
 const {contacts}=market(p,o)
 let minGap=Infinity
 for(let i=0;i<130;i++){
  p.z+=.012;o.z-=.013
  contacts.space(.01)
  minGap=Math.min(minGap,gap(p,o))
 }
 assert.ok(minGap>.52&&p.z>o.z)
 assert.equal(o.x,o.badge.position.x)
 assert.deepEqual(o.home,{x:0,z:.6,angle:0})
})
test('a guest pinned between a counter and its customer slides along the clear axis',()=>{
 const q=citizen(9,-2.165,0,'buy'),p=citizen(18,-2.506,.23)
 const {world,contacts}=market(q,p)
 world.blocked=(x,z)=>x< -2.51
 for(let i=0;i<35;i++){
  p.z-=.01
  contacts.space(.01)
  assert.ok(!world.blocked(p.x,p.z))
 }
 assert.ok(gap(p,q)>.51)
 assert.equal(gap(q,q.home),0)
})
test('separation keeps seats, injured people and fixed posts still and respects player clearance and walls',()=>{
 for(const lock of ['sit','down','reaction','fixed']){
  const a=citizen(1),b=citizen(2,.5,0)
  const {contacts,player,world}=market(a,b)
  a[lock]=true
  player.set(1.07,0,0)
  contacts.space(.01);assert.equal(b.x,.5)
  player.z=5;world.blocked=()=>true
  contacts.space(.01);assert.equal(b.x,.5)
  world.blocked=()=>false;contacts.space(.01)
  assert.ok(gap(a,b)>.5&&gap(a,a.home)===0,lock)
 }
})
test('persistent requests for forward motion cannot lock up a reservation without actual progress',()=>{
 const {eco,a,p,state}=counter()
 p.x=.1;p.z=3
 for(let i=0;i<210&&a.stallRef;i++){
  state.time+=.01;eco.update(.01)
  // Occupied path. Physics pushes back the whole attempted step.
  p.x=.1;p.z=3
 }
 assert.ok(!a.stallRef&&a.stateName==='stroll')
})
test('patrol ground markers continue following the officer between distant skeletal frames',()=>{
 const {o,player,tick}=beat()
 player.set(o.x,0,o.z+21)
 tick()
 const deadline=o.nextPose,z=o.z
 tick()
 assert.equal(o.nextPose,deadline)
 assert.notEqual(o.z,z)
 for(const node of [o.actor.root,o.shadow,o.badge])assert.equal(gap(node.position,o),0)
})
test('no new meal after the last stall closes, but guests with food may finish it',()=>{
 for(const carrying of [false,true]){
  const p=citizen(5,0,0)
  const {world,scene,state}=market(p)
  world.stalls=[{x:2,z:0,id:2,closed:true}]
  world.tables=[{id:1,x:2,z:0,stools:[{x:2,z:0,yaw:0},{x:2,z:-1.5,yaw:Math.PI}]}]
  const eco=createEcology(scene,world,state),a=eco.agents[0]
  eco.reset()
  if(carrying)p.snackKind='tea'
  a.timer=0
  eco.update(.01)
  assert.equal(!!a.stoolRef,carrying)
  assert.equal(!!p.snackKind,carrying)
 }
})
test('a failed detour rechecks the first centimetres before committing to another path',()=>{
 const p=citizen(3,-1.8,0),{scene,state,world}=market(p)
 const eco=createEcology(scene,world,state),a=eco.agents[0]
 world.blocked=x=>x> -1.8&&x< -1.74
 a.target.set(.2,0,0)
 Object.assign(a,{detour:true,blockedTime:1.51,lastX:p.x,lastZ:p.z})
 const dt=1/90
 eco.update(dt,state.time+=dt)
 assert.ok(a.detour&&a.target.x<=-1.8)
 for(let i=0;i<270;i++){
  eco.update(dt,state.time+=dt)
  assert.ok(!world.blocked(p.x))
 }
 assert.ok(gap(p,p.home)>.45)
})

test('one real counter handover produces one vendor audio opportunity, closed and busy counters produce none',()=>{
 for(const status of ['open','closed','busy']){
   const events=[]
   const {state,eco,stall,cook,trade,crowd}=counter({serve:(...args)=>events.push(args)})
   if(status==='closed')trade(3)
   if(status==='busy')cook.talking=3
   for(let i=0;i<80;i++){state.time+=.01;eco.update(.01);crowd()}
   assert.equal(events.length,status==='open'?1:0,status)
   if(events.length){
     assert.equal(events[0][0],stall)
     assert.equal(events[0][1],cook)
     assert.equal(events[0][2],true)
   }
 }
})

test('detail | real stall orders give the customer the advertised prop, hidden through stun and swing',async()=>{
 const {stalls}=await import('./catalogReport.mjs'),{menuFor}=await import('./goods.js')
 const {stall,a,eco,p,cook}=counter()
 for(const site of stalls){
  a.sm.changeTo('stroll')
  stall.id=site.id;stall.name=site.name
  a.sm.changeTo('browse')
  p.x=a.target.x;p.z=a.target.z
  cook.talking=0
  eco.update(.01)
  const item=menuFor(stall)[0]
  assert.equal(p.snackKind,item.kind,stall.name)
  assert.equal(p.snackMesh.name,'food_'+item.kind)
  assert.equal(p.actor.carry.children.length,1)
  // Clear service lock between two simulated orders.
  a.wait=0
  eco.update(.01)
 }
 p.stun=.2;eco.update(.01);assert.equal(p.snackMesh.visible,false)
 p.stun=0;p.swing=.2;eco.update(.01);assert.equal(p.snackMesh.visible,false)
 p.swing=0;eco.update(.01);assert.equal(p.snackMesh.visible,true)
})
test('detail | rain interrupts an exposed diner only when a safe exit exists, preserving the meal',()=>{
 const p=citizen(3),{world,scene,state}=market(p)
 world.tables=[{id:1,x:2,z:0,stools:[{x:2,z:0,yaw:0},{x:2,z:-1.5,yaw:Math.PI}]}]
 const eco=createEcology(scene,world,state),a=eco.agents[0]
 a.sm.changeTo('dine');p.x=2
 eco.update(.01)
 const meal=p.snackMesh
 assert.ok(p.sit&&meal)
 state.raining=true;world.blocked=()=>true;eco.update(.01)
 assert.ok(p.sit&&a.stoolRef)
 world.blocked=()=>false;eco.update(.01)
 assert.ok(!p.sit&&!a.stoolRef&&p.snackMesh===meal)
 assert.equal(a.stateName,'shelter')
 state.raining=false;eco.update(.01)
 assert.equal(a.stateName,'stroll')
})

test('review | a paused path search cannot hold the rain queue and displaced NPCs leave the exposed spot',()=>{
 const p=citizen(2,0,1),q=citizen(3,0,8)
 const {world,scene,state}=market(p,q)
 const eco=createEcology(scene,world,state),[a,b]=eco.agents
 state.raining=true
 // Force a yield in the first search using a long wall, then interrupt it.
 world.blocked=(x,z)=>x>2&&x<3&&z<6
 eco.update(.01);eco.update(.01)
 assert.equal(a.stateName,'shelter')
 assert.ok(!a.arrived&&!b.arrived)
 p.focus=state.player
 for(let i=0;i<900;i++)eco.update(.01)
 assert.ok(b.arrived&&q.x>6.15)
 q.x=5.3;eco.update(.01)
 assert.ok(!b.arrived)
 state.raining=false;p.focus=null;eco.update(.01)
 assert.ok(!a.route&&!b.route&&a.stateName==='stroll'&&b.stateName==='stroll')
})

function dinnerFixture(){
 const p=citizen(3,1.55,0),{world,scene,state}=market(p)
 const table={id:1,x:2,z:-.75,stools:[{x:2,z:0,yaw:0},{x:2,z:-1.5,yaw:Math.PI}]}
 world.tables=[table]
 const eco=createEcology(scene,world,state),a=eco.agents[0]
 a.sm.changeTo('dine')
 function tick(n=1){
  for(let i=0;i<n;i++){state.time+=1/90;eco.update(1/90)}
 }
 return {p,world,state,table,eco,a,tick}
}
test('audit9 | recheck the landing when a diner approaches a reserved stool',()=>{
 for(const obstacle of ['player','body']){
  const {p,state,a,tick}=dinnerFixture()
  if(obstacle==='player')state.player.set(2.4,0,0)
  else state.contacts.free=(x,z,ignore)=>ignore!==p
  tick()
  assert.ok(!p.sit&&!a.stoolRef&&p.x<2,obstacle)
  state.player.set(0,0,44);state.contacts.free=()=>true
  a.sm.changeTo('dine');tick()
  assert.ok(p.sit&&a.stoolRef.sIdx===0)
 }
})
test('audit9 | a blocked exit retains the reservation and bounds collision probes until the aisle opens',()=>{
 for(const mode of ['rain','dispute']){
  const {p,world,state,a,tick}=dinnerFixture()
  tick();assert.ok(p.sit)
  let queries=0
  world.blocked=()=>{queries++;return true}
  if(mode==='rain')state.raining=true
  else {p.focus={x:1,z:-2};p.anger=1}
  tick(90)
  if(mode==='dispute'){p.focus=null;p.anger=0;tick(2)}
  assert.ok(p.sit&&a.stoolRef&&a.stateName==='dine','do not walk off a blocked stool')
  console.log('Single blocked seat',mode,'probes',queries)
  assert.ok(queries<=72,'blocked seat probes / second = '+queries)
  world.blocked=()=>false;tick(20)
  assert.ok(!p.sit&&!a.stoolRef&&p.x<1.5)
 }
})
test('audit9 | under cover and at the concert, carried food still expires without cutting a meal short',()=>{
 for(const stop of ['shelter','music','dine']){
  const {state,a,p,tick}=dinnerFixture()
  if(stop==='shelter')state.raining=true
  if(stop!=='dine')a.sm.changeTo(stop)
  a.snackLife=.02
  const prop=p.snackMesh
  tick(4)
  if(stop==='dine')assert.ok(p.sit&&prop.parent)
  else assert.ok(!p.snackMesh&&!p.snackKind&&!prop.parent,stop)
 }
})
test('audit9 | reset clears both sides of a handover and the active rain gear immediately',()=>{
 const {state,p,cook,eco}=counter()
 eco.update(.01)
 assert.ok(p.talking&&cook.talking&&cook.serviceYaw!=null)
 state.raining=true;eco.update(.01)
 assert.ok(p.umbrella.visible)
 eco.reset()
 for(const q of [p,cook])assert.ok(!q.talking&&q.served<0&&q.serviceYaw==null)
 assert.ok(!p.umbrella.visible&&!p.snackMesh)
})
test('audit9 | umbrellas stay folded through a panic and reopen after recovery',()=>{
 const {state,p,eco}=counter()
 state.raining=true;eco.update(.01)
 assert.ok(p.umbrella.visible)
 p.fear=2;eco.update(.01);assert.equal(p.umbrella.visible,false)
 p.fear=0;eco.update(.01);assert.equal(p.umbrella.visible,true)
})

test('audit9 | four diners leave two tables in the rain without sharing an exit or losing a blocked seat',()=>{
 const diners=[3,4,5,6].map((i,j)=>citizen(i,j<2?2:-2,j%2?-1.5:0))
 const {world,state,scene}=market(...diners)
 const table=(id,x)=>({id,x,z:-.75,stools:[{x,z:0,yaw:0},{x,z:-1.5,yaw:Math.PI}]})
 world.tables=[table(0,8),table(1,2),table(2,7),table(3,-2)]
 const eco=createEcology(scene,world,state)
 assert.ok(diners.every(p=>p.sit))
 state.raining=true
 let probes=0
 world.blocked=()=>{probes++;return true}
 function tick(){state.time+=1/90;eco.update(1/90)}
 for(let j=0;j<90;j++)tick()
 assert.ok(eco.agents.every(a=>a.p.sit&&a.stoolRef))
 assert.ok(probes<=4*72)
 console.log('Four blocked exits, probes in 90 steps',probes)
 world.blocked=()=>false
 for(let j=0;j<20;j++){
  tick()
  for(const a of eco.agents){
   if(a.p.sit)assert.ok(a.stoolRef)
   else assert.ok(!a.stoolRef&&a.stateName==='shelter')
  }
  for(const p of diners)for(const q of diners)if(p!==q)assert.ok(gap(p,q)>.59)
 }
 assert.ok(diners.every(p=>!p.sit))
})

test('audit9 review | a seated witness stays planted when a distant dispute attracts attention',()=>{
 const p=citizen(3,2,0),{world,scene,state,crowd}=market(p)
 world.tables=[{id:1,x:2,z:0,stools:[{x:2,z:0,yaw:0},{x:2,z:-1.5,yaw:Math.PI}]}]
 const eco=createEcology(scene,world,state)
 state.player.set(0,0,5)
 const a=eco.agents[0]
 a.sm.changeTo('dine');eco.update(.01)
 assert.ok(p.sit)
 p.focus={x:-2,z:0}
 for(let j=0;j<60;j++){
   state.time+=.01;eco.update(.01);crowd()
   assert.ok(p.sit&&a.stoolRef&&gap(p,a.stoolRef)<1e-6,'drift '+gap(p,a.stoolRef))
 }
 p.focus=null;state.raining=true;eco.update(.01)
 assert.ok(!p.sit&&p.x<1.5)
})

test('night market | same-direction arrivals reserve separate positions and release both on shutdown',()=>{
 const people=[citizen(9,1.6,-3),citizen(11,1.61,-4),citizen(13,1.59,-6)]
 const cook=citizen(15,4,0,'cook')
 const {scene,state,world,crowd}=market(...people,cook)
 const s={x:3.2,z:0,id:0,name:'铁板鱿鱼'}
 world.stalls=[s]
 const trade=setupTrading(world)
 trade(20)
 const events=[]
 const eco=createEcology(scene,world,state,{serve:(...args)=>events.push(args)})
 const [a,b,c]=eco.agents
 for(const v of eco.agents)v.sm.changeTo('browse')
 assert.ok(a.stallRef===s&&b.stallRef===s&&!c.stallRef)
 assert.ok(gap(a.target,b.target)>1)
 for(const v of [a,b]){v.p.x=v.target.x;v.p.z=v.target.z}
 for(let i=0;i<185;i++){state.time+=.01;eco.update(.01);crowd()}
 assert.equal(events.length,2)
 assert.ok(a.p.snackKind&&b.p.snackKind)
 assert.ok(b.p.served-a.p.served>=1.59)
 trade(3);eco.update(.01)
 assert.ok(eco.agents.every(v=>!v.stallRef))
 trade(20)
 c.sm.changeTo('browse')
 assert.equal(c.stallRef,s)
 eco.reset()
 for(const v of [b,c])v.sm.changeTo('browse')
 assert.ok(b.stallRef&&c.stallRef&&b.slot!==c.slot)
})
test('night market | the same walkers browse longer at supper, keep distance from the player, and wait less in rain',()=>{
 const measure=(hour,rain)=>{
   const p=citizen(4,1.85,-2)
   const {scene,world,state}=market(p)
   state.climate.sky={hour,rain}
   state.player.set(1.82,0,-.51)
   world.stalls=[{x:3.2,z:0,id:0,name:'牛杂粉'}]
   const {agents:[v]}=createEcology(scene,world,state)
   const stroll=v.timer
   v.sm.changeTo('browse')
   assert.ok(gap(v.target,state.player)>1)
   return [stroll,v.wait]
 }
 const day=measure(16,0),peak=measure(20,0),rain=measure(20,1)
 assert.ok(peak[0]<day[0]&&peak[0]<rain[0])
 assert.ok(peak[1]>day[1]&&peak[1]>rain[1])
})

test('review | existing customers at the 18 occupied carts keep their space on both approaches',()=>{
 const meta=cityMeta()
 const customers=meta.staff.filter(s=>s[3]==='buy')
 assert.equal(customers.length,18)
 let blocked=0,allocated=0
 for(const [x,z] of customers){
   const visitor=citizen(2,Math.sign(x)*1.6,z-2)
   const other=citizen(3,Math.sign(x)*1.6,z+2)
   const buyer=citizen(12,x,z,'buy')
   const {scene,world,state}=market(visitor,other,buyer)
   const closest=meta.stalls.map(([sx,sz,name],id)=>({x:sx,z:sz,name,id})).sort((a,b)=>gap(a,buyer)-gap(b,buyer))[0]
   world.stalls=[closest]
   const tx=Math.sign(x)*Math.min(2.18,Math.abs(closest.x)-1.38)
   for(const dir of [-1,1])if(gap({x:tx,z:closest.z+dir*.51},buyer)<.54)blocked++
   const {agents}=createEcology(scene,world,state)
   for(const a of agents){
     a.sm.changeTo('browse')
     if(!a.stallRef)continue
     allocated++
     assert.ok(gap(a.target,buyer)>=.61,closest.name)
     assert.ok(Math.abs(a.target.z-closest.z)<.92)
   }
   assert.ok(agents.some(a=>a.stallRef))
   if(agents.every(a=>a.stallRef))assert.ok(gap(agents[0].target,agents[1].target)>1)
 }
 assert.equal(blocked,15)
 console.log('reserved without overlap',allocated,'out of 36 approaches')
})
test('review | if the player steps into the queue the customer gives way before and after the sale',()=>{
 const orders=[]
 const {a,state,eco,p,cook,crowd}=counter({serve:(...args)=>orders.push(args)})
 p.z=-2
 const slot=a.slot
 state.player.set(a.target.x,0,a.target.z)
 eco.update(.02)
 assert.ok(a.stallRef&&a.slot!==slot&&gap(state.player,a.target)>.68)
 p.x=a.target.x;p.z=a.target.z
 for(let j=0;j<4;j++){state.time+=.02;eco.update(.02);crowd()}
 assert.equal(orders.length,1)
 const served=cook.served
 const snack=p.snackMesh
 state.player.set(a.target.x,0,a.target.z)
 eco.update(.02)
 assert.equal(a.stateName,'stroll')
 assert.equal(a.stallRef,null)
 assert.equal(p.snackMesh,snack)
 assert.equal(cook.served,served)
 assert.equal(orders.length,1)
})
test('review | a blocked approach retries the opposite side, releases two blocked sides, and can return',()=>{
 const {a,world,eco}=counter()
 a.sm.changeTo('stroll')
 world.blocked=(x,z)=>z<0
 a.p.z=-2
 a.sm.changeTo('browse')
 assert.ok(a.target.z>0&&a.stallRef)
 world.blocked=()=>true
 a.sm.changeTo('stroll');a.sm.changeTo('browse')
 assert.ok(!a.stallRef&&a.stateName==='stroll')
 world.blocked=()=>false
 eco.reset()
 a.sm.changeTo('browse')
 assert.ok(a.stallRef)
})
