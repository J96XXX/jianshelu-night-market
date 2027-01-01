import assert from 'node:assert/strict'
import test from 'node:test'
import {createContacts,clearance,vehicleGap,contactRadius,vehicleRadius} from './contacts.js'
import {makeWalker} from './groundMotion.js'
import {impactPerson,threaten,advanceReaction,checkVehicle} from './reactions.js'

function person(x=0,z=0,options={}){
 return {x,z,angle:0,i:1,home:{x,z,angle:0},...options}
}
const dt=1/100
const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z)
function fixture(p=person(),others=[],blocked=()=>false){
 const player={x:0,z:1.5,a:0},state={time:0,player,hp:100}
 const world={people:[p,...others],extras:[],blocked,clear:()=>true,...makeWalker(blocked,blocked)}
 const c=state.contacts=createContacts(world,state)
 function run(n,speed=0){
   for(let i=0;i<n;i++){
     state.time+=dt
     c.advance(dt)
     c.walk(0,-speed*dt,dt)
     c.solve(0,0,dt,true)
     if(!p.offDuty)assert.ok(distance(player,p)>=clearance(p)-.0001,'body clearance '+distance(player,p))
     assert.ok(!blocked(player.x,player.z,.24))
   }
 }
 return {c,run,state,p,player,world}
}
test('light contact yields on both sides, pressure belongs to the initiator and decays',()=>{
 const {run,p,player,state,c}=fixture()
 run(44,2.5)
 assert.ok(player.z>.4&&p.z<0&&p.x!==0&&p.bump&&state.bump)
 assert.ok(!state.dispute)
 run(95)
 for(let i=0;i<120;i++){
   p.z+=.01
   c.solve(0,0,dt,true)
 }
 assert.ok(!state.dispute&&!p.favor)
 run(10,1.6)
 assert.ok(!state.dispute)
})
test('substeps prevent tunnelling through a stationary pier angler or a pinned cook',()=>{
 for(const job of ['pier','cook']){
   const p=person(0,0,{job,fixed:true})
   const {c,player,state}=fixture(p,[],(x,z)=>z<0)
   c.walk(0,-5,.42)
   assert.ok(player.z>=0&&distance(p,player)>=clearance(p)-.0001)
   assert.ok(player.z>.56||Math.abs(player.x-p.x)>.55)
   assert.equal(state.dispute.p,p)
   assert.ok(!p.down&&!p.reaction)
 }
})
test('sprint, recoil, witnesses, apology, favour and per-person cooldown',()=>{
 const onlooker=person(2,2),away=person(3,0,{offDuty:true}),fearful=person(-2,3,{fear:1})
 const {run,p,state,player,c}=fixture(person(),[onlooker,away,fearful])
 run(18,5.5)
 const z=player.z
 assert.equal(p.favor,-8)
 assert.deepEqual(state.dispute.watch,[onlooker])
 assert.equal(onlooker.focus,p)
 assert.equal(state.speech.p,p)
 run(25)
 assert.ok(player.z>z+.27)
 assert.ok(!c.answer('KeyE')&&c.answer('KeyQ'))
 assert.equal(p.favor,-5)
 assert.match(state.reply.text,/对不起/)
 assert.ok(!state.dispute&&!onlooker.focus&&!p.focus)
 assert.ok(p.grace>state.time)
 run(50,4.6)
 assert.ok(!state.dispute)
 c.reset()
 assert.ok(!state.speech&&!p.grace&&!p.bump&&!p.favor)
})
test('sustained shove of fixed vendors and story hosts triggers a nonlethal response with bounded displacement',()=>{
 for(const job of ['cook','story','local','patrol']){
   const p=person(0,0,{job,fixed:true,gameOnly:job==='story'})
   const {run,c,state}=fixture(p)
   run(82,2.5)
   assert.equal(state.dispute.stage,'warn',job)
   assert.equal(p.favor,-5)
   assert.ok(c.answer('KeyT'))
   assert.equal(state.dispute.stage,'shove')
   assert.equal(p.favor,-15)
   assert.ok(p.bump.push&&state.bump.push)
   run(32)
   assert.ok(distance(p,p.home)<=.32)
   assert.ok(!p.down&&!p.anger&&!p.reaction)
   assert.equal(state.hp,100)
   c.mediate(null)
   assert.ok(!state.dispute&&!p.focus)
   assert.match(state.speech.text,/巡逻/)
 }
})
test('off-duty people are absent and resting against an active body is peaceful',()=>{
 const {run,p,player,state}=fixture(person(0,0,{offDuty:true}))
 run(40,5)
 assert.ok(player.z<0&&!state.dispute)
 p.offDuty=false
 player.z=.49
 run(300)
 assert.ok(!state.dispute)
})
test('an established reaction, surrender or flight overrides a dispute and keeps its own timer',()=>{
 for(const mode of ['stagger','fall','cower','flee']){
   const {run,p,player,state}=fixture()
   run(18,5.5)
   if(mode==='cower')threaten(p)
   else if(mode==='flee')p.reaction={kind:mode,duration:3,age:0}
   else impactPerson(p,player,mode==='fall',mode==='fall'?9:0)
   const r=p.reaction
   run(5)
   assert.ok(!state.dispute&&!p.focus)
   assert.equal(p.reaction,r)
   assert.equal(p.reaction.kind,mode)
   advanceReaction(p,state,dt,()=>false)
   assert.equal(r.age,dt)
 }
})
test('holding forward after a warning escalates once, walking away releases the crowd',()=>{
 const {run,state,p,player}=fixture(person(0,0,{job:'pier'}),[person(2,2)])
 run(210,2.5)
 assert.equal(state.dispute.stage,'shove')
 assert.equal(p.favor,-15)
 player.z=7
 run(1)
 assert.ok(!state.dispute&&!state.speech&&!p.focus)
})
test('board collision, slow bumper and high-speed vehicle impact use distinct responses',()=>{
 for(const kind of ['board','slow','fast']){
   const {c,player,state,p}=fixture()
   const skate=kind==='board'
   const v=state.ride={x:0,z:skate?.54:1.93,skate,car:!skate,a:0,speed:kind==='slow'?.8:9}
   state.social={hit:(q,ko,speed)=>impactPerson(q,player,ko,speed)}
   player.z=v.z
   c.drive(v,0,v.z+dt*v.speed,dt)
   if(skate){
     assert.equal(v.speed,0)
     assert.ok(player.z>.54)
     assert.equal(state.dispute.p,p)
   }else{
     assert.equal(v.z,1.93)
     assert.equal(player.z,v.z)
     if(kind==='slow')assert.ok(!p.reaction&&p.x!==0&&v.speed>.76&&v.speed<.8)
     else assert.ok(p.reaction.kind==='fall'&&v.speed>8.5&&v.speed<9)
   }
 }
})
test('driver exits, waits for recovery and can apologise without overriding aid or charging twice',()=>{
 const {c,state,p,player,run}=fixture(person(0,0,{fixed:true,job:'cook'}))
 state.ride={car:true}
 impactPerson(p,player,true,9)
 c.traffic(p,9)
 c.traffic(p,9)
 assert.equal(p.favor,-12)
 assert.match(state.speech.text,/停车/)
 state.ride=null
 run(2)
 assert.ok(!state.dispute&&p.reaction.kind==='fall')
 for(let i=0;i<620&&p.reaction;i++){
   advanceReaction(p,state,dt,()=>true)
   run(1)
 }
 assert.ok(!p.reaction&&state.dispute?.p===p)
 assert.equal(p.favor,-12)
 c.answer('KeyQ')
 assert.ok(!state.dispute&&p.favor===-9)
})
test('repeated bumper contact is reported, departing clears the pending incident',()=>{
 const {state,c,p,player}=fixture(person(0,0,{post:true,job:'pier',name:'钓友'}))
 const v=state.ride={car:true,a:0,x:0}
 for(let i=0;i<50;i++){
   state.time+=dt
   v.speed=.4
   v.z=player.z=1.969
   c.drive(v,0,1.973,dt)
   c.advance(dt)
 }
 assert.equal(p.favor,-5)
 player.z=20
 c.advance(dt)
 state.ride=null
 player.z=1.5
 c.advance(dt)
 assert.ok(!state.dispute)
})

test('an NPC lying on the ground occupies the full body in all three landing directions',()=>{
 for(const [pose,a,side] of [['back',0,1],['front',.63,-1],['side',.2,1]]){
   const p=person(0,0,{angle:a,down:2,reaction:{kind:'ground',age:.45,duration:1,impact:{pose,side}}})
   const {c,player,state}=fixture(p)
   const dir=a+(pose==='side'?Math.PI/2:0)
   const nx=Math.sin(dir),nz=Math.cos(dir)
   player.x=nx*1.6;player.z=nz*1.6
   for(let i=0;i<90;i++)c.walk(-nx*.02,-nz*.02,dt)
   assert.ok(distance(player,p)>1.02,'walked across '+pose+' body at '+distance(player,p))
   assert.ok(!state.dispute&&p.down===2)
 }
})
test('hands-off collision recovery cannot be mistaken for a sprint',()=>{
 const {p,c,state,world,player}=fixture(person(0,0,{job:'pier'}))
 player.z=1.1
 world.walk=(me,x,z)=>{me.z=.56;return .001}
 c.walk(0,-.001,dt)
 assert.ok(!state.dispute&&!p.favor,'recovery triggered a complaint')
})
test('traffic complaints have finite motion and only sustained new contact escalates them',()=>{
 const {c,state,run,p,player}=fixture(person(0,0,{post:true,job:'pier'}))
 c.traffic(p,4)
 run(20)
 assert.ok(Number.isFinite(state.dispute.vx)&&Number.isFinite(state.dispute.vz))
 run(60)
 for(let k=0;k<4;k++){
   player.z=.565
   run(11,.5)
   player.z=1.3
   run(85)
 }
 assert.equal(state.dispute.stage,'warn')
})
test('a motionless player is not dragged by body correction on a trapped skateboard',()=>{
 const {c,state,player}=fixture(person(0,0,{job:'pier'}),[],(x,z)=>z>.562||z<0)
 const v=state.ride={skate:true,x:0,z:.53,speed:3}
 player.z=v.z
 c.drive(v,0,.562,dt)
 assert.ok(player.z>=.562&&v.z===player.z)
})

test('a turning bumper gently deflects a person without resetting steering, reversing clear is safe',()=>{
 const p=person(1.065,-.86,{fixed:true})
 const {c,state,player}=fixture(p)
 const v=state.ride={a:.022,x:.0006,z:-.03,car:true,speed:.8}
 Object.assign(player,{x:v.x,z:v.z})
 c.drive(v,0,0,dt,0)
 assert.equal(v.a,.022)
 assert.ok(v.speed>.76&&v.speed<.8&&p.x>1.065)
 assert.equal(player.z,-.03)
 p.x=0;p.z=-1.8
 player.z=v.z=.04
 v.speed=-3.5
 c.drive(v,0,0,dt,0)
 assert.equal(v.speed,-3.5)
 assert.equal(v.z,.04)
})
test('the legacy rectangular check cannot hit someone outside the rounded bumper or while reversing away',()=>{
 const p=person(.98,-1.91)
 const {state,player}=fixture(p)
 let hits=0
 state.social={hit(){hits++}}
 player.z=0
 const v=state.ride={car:true,x:0,z:0,a:0,speed:4}
 checkVehicle(p,state)
 p.x=0
 v.speed=-3
 checkVehicle(p,state)
 assert.equal(hits,0)
})
test('turning away from a dispute cannot stack a stale apology over another person',()=>{
 const {c,state,player,p,run}=fixture(person(0,0,{job:'pier'}),[person(4,0,{job:'pier'})])
 run(18,5.6);c.answer('KeyQ')
 assert.ok(state.reply)
 player.x=4;player.z=1.5
 run(32,5.6)
 assert.ok(state.dispute&&state.dispute.p!==p&&!state.reply)
})

test('two stationary bodies cannot squeeze the hero through a narrow gap',()=>{
 const a=person(-.42,0,{job:'pier'}),b=person(.42,0,{job:'pier'})
 const {player,c,state}=fixture(a,[b],x=>Math.abs(x)>.55)
 for(let i=0;i<230;i++){
   state.time+=dt
   c.advance(dt)
   c.walk(0,-.043,dt)
   c.solve(0,0,dt,true)
   for(const p of [a,b])assert.ok(distance(player,p)>=clearance(p)-.00015,'squeeze '+distance(player,p))
 }
 assert.ok(player.z>0)
 for(let i=0;i<70;i++)c.walk(0,.02,dt)
 assert.ok(player.z>1.1)
})

test('an open flank permits sliding around two bodies but never between them',()=>{
 const a=person(-.42,0,{job:'pier'}),b=person(.42,0,{job:'pier'})
 const {player,c,state}=fixture(a,[b])
 let around=false
 for(let i=0;i<300;i++){
   state.time+=dt
   c.advance(dt)
   c.walk(0,-.043,dt)
   c.solve(0,0,dt,true)
   for(const p of [a,b])assert.ok(distance(player,p)>=clearance(p)-.00015)
   if(player.z<0){assert.ok(Math.abs(player.x)>.98);around=true;break}
 }
 assert.ok(around)
})
test('dispute actions recheck visibility even during the cached interval',()=>{
 const {p,state,c,run,world}=fixture(person(0,0,{job:'pier'}))
 let sight=0
 world.clear=()=>{sight++;return true}
 run(20,5.6)
 run(100)
 assert.ok(state.dispute&&sight<15)
 world.clear=()=>false
 c.answer('KeyT')
 assert.ok(!state.dispute&&!state.speech&&p.favor===-8)
})

test('the shared reaction detects the approach of either rounded end without hitting on departure',()=>{
 for(const car of [true,false])for(const sign of [-1,1]){
  const p=person((car?1.9:1.04)*sign,0)
  const {state,player}=fixture(p)
  Object.assign(player,{x:0,z:0})
  let hits=0
  state.social={hit(){hits++}}
  const v=state.ride={car,x:0,z:0,a:Math.PI/2,speed:-sign*4}
  checkVehicle(p,state)
  assert.equal(hits,0)
  v.speed=sign*4
  checkVehicle(p,state)
  assert.equal(hits,1)
 }
})

test('actual contact events deliver one warning, shove, and on-site mediation in order',()=>{
 const {p,c,run,state}=fixture(person(0,0,{job:'local',fixed:true}))
 const events=[]
 state.dialogue={
   dispute(who,push){assert.equal(who,p);events.push(push?'push':'warn')},
   stop(){events.push('stop')},
   mediate(officer){events.push(officer.job)}
 }
 run(82,2.5)
 assert.ok(c.answer('KeyT'))
 c.mediate(person(1,1,{job:'patrol'}))
 assert.deepEqual(events,['warn','push','stop','patrol'])
 assert.equal(state.dispute,null)
})

test('one impulse per person even across both contact passes, a crowd cannot stall either vehicle',()=>{
 for(const car of [true,false])for(const sign of [-1,1]){
   const people=Array.from({length:6},(_,i)=>person((i%2-.5)*.4,-sign*i*.82,{i}))
   const {c,state,player}=fixture(people[0],people.slice(1))
   const v=state.ride={car,x:0,z:sign*2.35,a:0,speed:sign*10}
   const hits=new Set()
   state.social={hit(p,ko,speed){
     assert.ok(!hits.has(p)&&ko)
     hits.add(p)
     assert.ok(impactPerson(p,player,ko,speed))
   }}
   let minSpeed=10
   for(let i=0;i<200;i++){
     const z=v.z
     state.time+=dt
     player.z=v.z-=v.speed*dt
     c.drive(v,0,z,dt)
     for(const p of people){
       checkVehicle(p,state)
       advanceReaction(p,state,dt,()=>false)
     }
     assert.ok((z-v.z)*sign>0&&v.z===player.z)
     minSpeed=Math.min(minSpeed,v.speed*sign)
   }
   assert.equal(hits.size,people.length)
   assert.ok(minSpeed>(car?8.5:4.8)&&minSpeed<10)
   assert.ok(v.z*sign< -7)
   assert.ok(people.every(p=>p.down>0&&p.reaction.kind==='ground'))
 }
})
test('slow approach from either end yields into the open flank with a single small impulse',()=>{
 for(const car of [true,false])for(const sign of [1,-1]){
   const p=person(0,0,{fixed:true})
   const {c,player,state}=fixture(p,[],x=>x>0)
   const v=state.ride={car,x:0,z:2.4*sign,a:0,speed:1.2*sign}
   let losses=0
   for(let i=0;i<540;i++){
     const z=v.z,speed=v.speed
     state.time+=dt
     player.z=v.z-=v.speed*dt
     c.drive(v,0,z,dt)
     checkVehicle(p,state)
     if(speed!==v.speed)losses++
     assert.ok(!p.down&&!p.reaction&&p.x<=0&&sign*v.speed>1.15)
   }
   assert.equal(losses,1)
   assert.ok(v.z*sign< -3&&p.x<=-(car?1.06:.55))
 }
})
test('recoil ignores the striking vehicle only, stops at a wall and never re-hits a prone NPC',()=>{
 const p=person()
 const {c,state,player}=fixture(p)
 const v=state.ride={car:true,x:0,z:1.94,a:0,speed:10}
 let hits=0
 state.social={hit(q,ko,speed){hits++;impactPerson(q,player,ko,speed)}}
 const phases=new Set()
 let peak=0
 for(let i=0;i<435;i++){
   const z=v.z
   player.z=v.z-=v.speed*dt
   c.drive(v,0,z,dt)
   checkVehicle(p,state)
   advanceReaction(p,state,dt,(x,z,r,ignore)=>z<-.7||ignore!==v)
   phases.add(p.mode)
   peak=Math.max(peak,Math.abs(p.reaction?.impact?.roll||0))
   assert.ok(p.z>=-.7)
 }
 assert.equal(hits,1)
 assert.ok(v.z< -30&&p.z<-.65&&peak>6.27&&!p.down)
 assert.deepEqual([...phases],['fall','ground','rise','flee'])
})
test('two pedestrians pinned between fixtures keep the car moving and each complain only once',()=>{
 const a=person(.15,0),b=person(-.15,0)
 const {c,state,player}=fixture(a,[b],()=>true)
 const v=state.ride={car:true,x:0,z:1.98,a:0,speed:.68}
 for(let i=0;i<750;i++){
  state.time+=dt
  const z=v.z
  player.z=v.z-=v.speed*dt
  c.drive(v,0,z,dt)
  c.advance(dt)
 }
 assert.ok(v.z< -2&&v.speed>.65)
 assert.deepEqual([a.favor,b.favor],[-5,-5])
 assert.deepEqual([a.x,b.x],[.15,-.15])
})

test('slow bumper guides an off-centre pedestrian around a blocked flank without passing through them',()=>{
 for(const side of [-1,1])for(const dir of [-1,1])for(const a of [0,.71]){
   const s=Math.sin(a),c=Math.cos(a)
   const p=person(c*.42*side,s*.42*side)
   const {c:contacts,player,state}=fixture(p,[],(x,z)=>(x*c+z*s)*side>.46)
   const v=state.ride={car:true,a,x:-s*dir*2.2,z:c*dir*2.2,speed:dir*1.5,model:{profile:{side:.5,bumper:1.45,corner:.27}}}
   let clearance=Infinity
   for(let i=0;i<540;i++){
     const {x,z}=v
     state.time+=dt
     player.x=v.x+=s*v.speed*dt
     player.z=v.z-=c*v.speed*dt
     contacts.drive(v,x,z,dt)
     clearance=Math.min(clearance,Math.sqrt(vehicleGap(v,p.x,p.z))-contactRadius(v))
     assert.ok((p.x*c+p.z*s)*side<=.46&&!p.down)
   }
   assert.ok(clearance>-.01,'penetration '+(-clearance))
   assert.ok((p.x*c+p.z*s)*side<=-1.04&&v.speed*dir>1.48)
 }
})
test('a vehicle braking over a casualty allows a smooth recovery on the free side even after dismount',()=>{
 for(const speed of [3.6,7])for(const dir of [1,-1])for(const wall of [1,-1]){
   const v={car:true,x:0,z:dir*2.05,a:0,speed:dir*speed,model:{profile:{side:.5,bumper:1.45,corner:.27}}}
   const blocked=(x,z,r,ignore)=>x*wall>.74||ignore!==v&&vehicleGap(v,x,z)<(vehicleRadius(v)+r)**2
   const p=person(0,0,{angle:.8})
   const {c,state,player}=fixture(p,[],blocked)
   state.ride=v
   let hits=0
   state.social={hit(q,ko,s){hits++;impactPerson(q,player,ko,s)}}
   const phases=new Set()
   for(let i=0;i<620;i++){
     const {x,z}=p,prev=v.z
     state.time+=dt
     if(i<52){
       player.z=v.z-=v.speed*dt
       c.drive(v,0,prev,dt)
     }else{v.speed=0;state.ride=null;player.x=4}
     checkVehicle(p,state)
     advanceReaction(p,state,dt,blocked)
     phases.add(p.mode)
     assert.ok(p.x*wall<=.74&&Math.hypot(p.x-x,p.z-z)<.08)
     if(p.mode==='rise'||!p.down&&!p.stun&&i>200)
       assert.ok(!blocked(p.x,p.z,p.mode==='rise'?.24:.18),'standing in a parked car at '+[i,speed,dir,wall,p.x,p.z])
   }
   assert.equal(hits,1)
   assert.ok(phases.has('ground')&&phases.has('rise')&&phases.has('flee')&&!p.down)
 }
})
test('simultaneous bumper contacts use the same impact speed on either side of the injury thresholds',()=>{
 for(const speed of [2.5,5]){
   const a=person(-.35,0),b=person(.35,0)
   const {c,state,player}=fixture(a,[b])
   const v=state.ride={car:true,a:0,x:0,z:1.99,speed,model:{profile:{side:.5,bumper:1.45,corner:.27}}}
   player.z=v.z
   state.social={hit(q,ko,s){impactPerson(q,player,ko,s)}}
   c.drive(v,0,2.01,dt)
   checkVehicle(a,state);checkVehicle(b,state)
   assert.equal(a.mode,speed===5?'fall':'stagger')
   assert.equal(b.mode,a.mode)
   assert.ok(Math.abs(v.speed-speed*(1-.35*70/1450)**2)<1e-8)
 }
})
test('a fast knockback cannot tunnel through a thin barrier on a long rendered frame',()=>{
 const p=person()
 const state={player:{x:0,z:1}}
 impactPerson(p,state.player,true,23)
 for(let i=0;i<12;i++)advanceReaction(p,state,.09,(x,z,r)=>Math.abs(z+.41)<r+.02)
 assert.ok(p.z<=-.1&&p.z>=-.21,'crossed fence at '+p.z)
})

test('review | old interactive voice releases before the warning, shove and apology take the foreground',()=>{
 for(const response of ['KeyT','KeyQ']){
  const p=person(0,0,{job:'cook',fixed:true})
  const {c,state}=fixture(p,[],(x,z)=>z<0)
  const events=[]
  state.social={interruptConversation(){events.push('cancel')}}
  state.dialogue={dispute(q,hard){events.push(hard?'shove':'warn')},stop(){},reconcile(){events.push('sorry')}}
  c.walk(0,-5,.42)
  assert.deepEqual(events,['cancel','warn'])
  assert.equal(state.dispute.p,p)
  assert.ok(c.answer(response))
  assert.deepEqual(events,['cancel','warn','cancel',response==='KeyT'?'shove':'sorry'])
  assert.equal(state.speech.p,p)
 }
})

test('audit9 review | blocked casualty stays grounded and retries with a bounded probe budget',()=>{
 for(const reopen of ['passage','move car']){
  const p=person(),v={x:0,z:0,a:0,car:true,speed:0}
  const {state}=fixture(p)
  impactPerson(p,state.player,true,6)
  const h=p.reaction.impact
  h.vehicle=v
  let sealed=true,queries=0
  const blocked=(x,z,r,ignore)=>{
   queries++
   return sealed||ignore!==v&&vehicleGap(v,x,z)<(vehicleRadius(v)+r)**2
  }
  const step=()=>advanceReaction(p,state,dt,blocked)
  for(let i=0;i<215;i++)step()
  assert.equal(p.mode,'ground')
  queries=0
  for(let i=0;i<130;i++)step()
  assert.ok(p.down>0&&p.mode==='ground')
  assert.ok(queries<=72,'probes '+queries)
  if(reopen==='move car')v.z=6
  sealed=false
  for(let i=0;i<130&&p.mode==='ground';i++){
   const {x,z}=p
   step()
   assert.ok(Math.hypot(x-p.x,z-p.z)<=.019)
  }
  assert.equal(p.mode,'rise')
  assert.ok(!blocked(p.x,p.z,.24))
  for(let i=0;i<210;i++)step()
  assert.ok(!p.down)
 }
})

test('audit9 review | a pedestrian crawling clear changes sides when a new obstacle cuts off the exit',()=>{
 const p=person(),v={x:0,z:0,a:0,car:true,speed:0}
 const {state}=fixture(p)
 impactPerson(p,state.player,true,6)
 p.reaction.impact.vehicle=v
 // The impact on a confined patch completes its roll under the centre.
 for(let i=0;i<215;i++)advanceReaction(p,state,dt,()=>true)
 assert.equal(p.mode,'ground')
 let stop=Infinity
 const blocked=(x,z,r,ignore)=>x>stop||ignore!==v&&vehicleGap(v,x,z)<(vehicleRadius(v)+r)**2
 for(let i=0;i<450&&p.down;i++){
  const {x,z}=p
  advanceReaction(p,state,dt,blocked)
  if(p.mode==='ground'&&p.reaction.impact.exit&&stop===Infinity)stop=p.x+.04
  if(Number.isFinite(stop)){
   assert.ok(p.x<=stop&&Math.hypot(p.x-x,p.z-z)<.02)
   if(p.mode==='rise')assert.ok(!blocked(p.x,p.z,.24))
  }
 }
 assert.ok(Number.isFinite(stop)&&!p.down)
})
