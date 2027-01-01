import test from 'node:test'
import assert from 'node:assert/strict'
import {streetLife,makeRoom} from './dailyLife.js'
import {createDialogue} from './dialogue.js'
import {counterCues,streetCue} from './voiceCues.js'
import {sites} from './catalogReport.mjs'
import {catalogFor} from './goods.js'
import {beginHome,advanceHome,nextHome} from './homeActivities.js'

test('过路车辆截断已有闲聊，只查一条视线，双方都继续赶路',()=>{
 const people=[{i:1,x:0,z:4},{i:2,x:1.4,z:4}]
 const state={player:{x:0,z:0}},agents=people.map(p=>({p,stateName:'stroll'}))
 let rays=0,open=true
 const world={people,clear(a,b){rays++;assert.ok(people.includes(a)&&people.includes(b));return open}}
 const life=streetLife(world,state,agents,true)
 life.tick(0,false)
 assert.equal(life.count,2)
 open=false
 for(let j=1;j<=12;j++){
   rays=0; life.tick(j/10,false)
   assert.ok(rays<=1)
 }
 assert.equal(life.count,0)
 assert.ok(people.every(p=>!p.outing&&p.freeAt>6))
})
test('步行和驾驶时迎面让路不会因几厘米抖动反复换边',()=>{
 for(const car of [true,false]){
   const a={p:{x:.01,z:.82},v:{velocity:{x:0}}}
   const steer=()=>{a.v.velocity.x=0;makeRoom(a,{x:0,z:0},car,.03);return a.v.velocity.x}
   const first=steer()
   a.p.x=-.05
   assert.ok(first>0&&steer()>0)
   a.p.z=car?5.1:2.05
   assert.ok(steer()>0&&steer()<first*.1)
   a.p.z=6;assert.equal(steer(),0)
   a.p.z=1;assert.ok(steer()<0)
 }
})
test('194 个柜台的录音不虚报促销，耐用品与餐食分开，全天店不打烊',()=>{
 assert.equal(sites.length,194)
 for(const s of sites){
   const {form}=catalogFor(s)
   for(const id of counterCues(s,true)){
     if(id==='grocery-02')assert.ok(['material','shoe','coat'].includes(form))
     if(id==='greeting-02'||id==='greeting-05')assert.ok(['bowl','wrap','skewer'].includes(form))
   }
   assert.deepEqual(counterCues(s,true,true),['closing-01'])
 }
 const p={site:{...sites[0],hours:[0,24]},job:'shop',cast:{code:'F'}}
 assert.equal(streetCue(p,23.8,false,true,()=>0).id,'voice-grocery-01')
})
test('待解码与播放中的街边招呼均复查遮挡，字幕也不能复活',()=>{
 for(const pending of [true,false]){
   let visible=true,clip,stopped=false
   const p={x:1,z:0,job:'local'}
   const state={player:{x:0,y:0,z:0},time:0,climate:{sky:{hour:20}}}
   const d=createDialogue(state,{people:[p],extras:[],clear:()=>visible},
     {line(id,who,start,end,valid){clip={start,end,valid};return ()=>{stopped=true}}},{x:100,z:100},()=>0)
   d.update()
   assert.ok(clip.valid())
   if(!pending){clip.start(3);assert.ok(d.bubble)}
   visible=false;state.time=.3
   if(pending)assert.equal(clip.valid(),false)
   d.update();clip.end('missing')
   assert.ok(stopped&&!d.bubble)
 }
})
test('冰箱接水结束才移杯，饮用一次、放回空杯，重试重新接水',()=>{
 const s={hp:50},w={activity:'fridge'},a=beginHome(w)
 for(let j=0;j<340;j++){
   advanceHome(a,.01,s,()=>{})
   if(a.flow>0)assert.equal(a.draw+a.lift,0)
   if(a.lift>.02)assert.equal(a.draw,1)
   if(j<145)assert.equal(s.hp,50)
   if(j===38)assert.ok(a.water>0&&!nextHome(w))
 }
 assert.equal(s.hp,55)
 assert.equal(a.flow+a.water+a.draw+a.lift,0)
 assert.ok(nextHome(w))
 advanceHome(w.leisure,.24,s,()=>{})
 assert.ok(w.leisure.flow>0&&s.hp===55)
})
