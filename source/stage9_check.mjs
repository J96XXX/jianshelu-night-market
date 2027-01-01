import {BOW} from './equipment.js'
import assert from 'node:assert/strict'

// Exercise the bundled event handlers, including old DOM references held by a queued tap.
export function checkRound2({sim,frame,tap,get,events}){
 const {world,state,social,sound,move,press,release}=sim
 const {pack}=state
 const errors=[]
 function verify(label,fn){
  try{fn();console.log('OK',label)}
  catch(e){errors.push(e);console.log('FAIL',label,e.message.slice(0,110))}
 }
 const point=(pointerId,clientX,clientY)=>({pointerType:'touch',pointerId,clientX,clientY})
 const stage=get('stage'),pad=get('pad'),slider=get('lookSpeed')
 const slide=n=>{slider.value=String(n);slider.oninput()}
 move(0,51,0)
 verify('touch sensitivity in free look and aim',()=>{
   for(const aimed of [false,true]){
     slide(.5)
     if(aimed)press('Aim')
     const {yaw,pitch}=state
     stage.pointerdown(point(1,240,100));events.pointermove(point(1,280,130))
     stage.lostpointercapture(point(1,280,130))
     if(aimed)release('Aim')
     const k=(aimed?.0025:.006)*.5
     assert.ok(Math.abs(state.yaw-yaw-40*k)<1e-6&&Math.abs(state.pitch-pitch-30*k)<1e-6)
   }
 })
 slide(1)
 verify('touch takes over from a mouse parked on the screen edge',()=>{
   events.pointermove({pointerType:'mouse',clientX:1,clientY:80})
   stage.pointerdown(point(3,240,100))
   const y=state.yaw
   events.pointermove({pointerType:'mouse',clientX:2,clientY:100})
   events.pointermove({pointerType:'mouse',clientX:8,clientY:100})
   frame(70)
   stage.lostpointercapture(point(3,240,100))
   assert.equal(state.yaw,y)
 })
 verify('rotation releases drag, pad and held attack',()=>{
   stage.pointerdown(point(4,215,140));pad.onpointerdown(point(5,135,40))
   sim.action.equip(BOW,true)
   press('Fire')
   assert.equal(state.drawAt,state.time)
   const {yaw,arrows}=state
   events.orientationchange()
   events.pointermove(point(4,315,140));release('Fire');frame(30)
   assert.equal(get('stick').style.transform,'')
   assert.equal(state.yaw,yaw)
   assert.equal(state.arrows,arrows)
   assert.ok(!state.aim)
 })
 events.blur();events.focus();sim.action.equip(0,true)
 verify('screen orientation event cancels a pending wheel without committing',()=>{
   state.equipLockUntil=0
   press('Tab');tap('Digit2')
   assert.ok(!get('wheel').hidden)
   events['screen-change']?.()
   release('Tab')
   assert.ok(get('wheel').hidden&&state.gun===0)
 })
 events.blur();events.focus();sim.action.equip(0,true)
 verify('no sprint expenditure when hard blocked',()=>{
   const walk=state.contacts.walk
   state.contacts.walk=()=>0
   try{
     state.stamina=100
     press('KeyW');press('ShiftLeft')
     for(let i=0;i<8;i++)frame(80)
     assert.equal(state.stamina,100)
     assert.ok(!state.sprinting)
   }finally{
     state.contacts.walk=walk
     release('ShiftLeft');release('KeyW')
   }
 })
 verify('recover melee reserve without breaking a held sprint',()=>{
   move(176.5,362,0)
   state.stamina=1.08
   press('KeyW');press('ShiftLeft')
   frame(50)
   for(let j=0;j<7;j++){frame(70);assert.ok(state.sprinting&&state.footSpeed>(j===0?4.5:5))}
   assert.ok(state.stamina>9&&state.stamina<18)
   for(let j=0;j<6;j++){frame(70);assert.ok(state.sprinting)}
   assert.equal(state.stamina,20)
 })
 release('ShiftLeft');release('KeyW')
 move(0,51,0)
 state.sprinting=true;state.stamina=30
 const table=world.tables[0]
 social.sitDown(table)
 verify('sprint ends on seating and stamina recovers',()=>{
   assert.ok(state.seat)
   frame(80)
   assert.ok(!state.sprinting&&state.stamina>30)
 })
 verify('blocked stand-up limits probes and rechecks a clear exit',()=>{
   let probes=0
   const blocked=world.blocked
   world.blocked=()=>{probes++;return true}
   try{
     for(let j=0;j<90;j++){state.time+=1/90;social.standUp(true)}
     assert.ok(state.seat)
     console.log('Player blocked exit probes',probes)
     assert.ok(probes<=56,'probes '+probes)
   }finally{world.blocked=blocked}
   social.standUp()
   assert.ok(!state.seat)
 })
 if(state.seat)social.standUp()
 tap('KeyM');get('reset').click();frame()
 const button=(id,name)=>get(id).children.find(b=>b.textContent===name)
 const row=name=>get('options').children.find(b=>b.children[1]?.textContent.includes(name))
 const meat={kind:'skewer',name:'林野烤肉',hp:22,cost:9,qty:4}
 pack.add(meat)
 const goods=pack.bag.find(g=>g.name===meat.name)
 state.hp=63;state.stamina=29.1
 tap('KeyB')
 verify('HP and stamina are distinct in the backpack',()=>{
   assert.match(get('lead').textContent,/生命 63.*体力 29/)
 })
 verify('a detached sale button cannot sell a second serving',()=>{
   button('packActions','出售').click()
   const sell=row(meat.name),balance=state.money
   sell.click();sell.click()
   assert.equal(state.money,balance+9)
   assert.equal(goods.qty,3)
 })
 verify('an old discard confirmation cannot discard the next item',()=>{
   button('packActions','丢弃').click()
   row(meat.name).click()
   const previous=button('packActions','确认丢弃')
   button('packActions','取消').click()
   const gun=pack.bag.find(g=>g.gun)
   row(gun.name).click();previous.click()
   assert.ok(pack.bag.includes(gun))
   button('packActions','取消').click()
 })
 if(state.modal)social.hotkey('KeyB')
 verify('a closed vault ignores queued resupply',()=>{
   pack.consumeArrow(1)
   social.openVault()
   const add=get('packActions').children.find(b=>b.textContent.startsWith('补充箭矢'))
   const n=state.arrows
   social.hotkey('KeyB');add.click()
   assert.equal(state.arrows,n)
 })
 const line=sound.line
 let pending
 sound.line=(key,p,begin,end,valid)=>{pending={key,p,begin,end,valid};return ()=>{}}
 verify('a counter without a visible clerk still has a spatial speech limit',()=>{
   const stall=world.stalls.find(q=>!q.closed&&!world.vendors.get(q))
   move(0,stall.z,0)
   social.store(stall)
   assert.ok(!pending.p&&pending.valid())
   social.hotkey('KeyE')
   assert.ok(pending.valid())
   move(0,stall.z+21,0)
   assert.ok(!pending.valid())
   pending.begin(2);assert.ok(!social.speaking&&!social.bubble)
 })
 verify('taunts only reach the original active speaker',()=>{
   for(const change of ['stun','offDuty','point','cast','briefStun','normal']){
     const person=world.people.find(q=>!q.fixed&&!q.courier&&!q.sit&&!q.reaction&&!q.down)
     person.x=0;person.z=49
     move(0,50,0)
     const p=social.target(3.4)
     assert.ok(p)
     p.brave=true;p.anger=0
     social.key('KeyT')
     const reply=pending
     assert.ok(p.insults>0)
     if(change==='briefStun'){
       p.stun=.2
       state.time+=.1;social.advance(.01)
       p.stun=0
     }
     const prev=p[change]
     if(change!=='normal')p[change]=['point','cast'].includes(change)?{}:1
     state.time+=1.1;social.advance(.01)
     p[change]=prev
     assert.equal(pending!==reply,change==='normal',change)
     assert.equal(!!p.anger,change==='normal',change)
   }
 })
 sound.line=line
 if(errors.length)throw new AggregateError(errors,'stage 9 scene failures')
}
