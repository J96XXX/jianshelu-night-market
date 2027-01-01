import test from 'node:test'
import assert from 'node:assert/strict'
import {lines,createDialogue} from './dialogue.js'
import {startle} from './reactions.js'

const visitor=i=>({x:2,z:0,job:'pier',name:'游客',post:true,i})
function setup(draw=0){
 const player={x:0,y:1,z:0}
 const state={player,time:0,climate:{sky:{hour:9}}}
 const world={people:[],extras:[],clear:()=>true}
 let roll=draw,draws=0
 const events=[]
 const sound={line(id,p,start,end){
   const clip={id,p,start,end}
   events.push(clip)
   return ()=>{clip.cancelled=true;end('cancel')}
 }}
 const d=state.dialogue=createDialogue(state,world,sound,{x:80,z:70},()=>{draws++;return roll})
 function tick(t,x=player.x,z=player.z){state.time=t;Object.assign(player,{x,z});d.update()}
 return {state,world,sound,d,events,tick,random(n){roll=n},get draws(){return draws}}
}

test('recordings have complete, nonempty scripts and only two English slots',()=>{
 const expected={hawking:4,dispute:3,greeting:3,fishing:2,patrol:1,home:1,weather:1}
 const keys=Object.entries(expected).flatMap(([key,n])=>Array.from({length:n},(_,k)=>key+'-0'+(k+1)))
 keys.push('english-01','english-03')
 assert.deepEqual(Object.keys(lines).sort(),keys.sort())
 for(const [id,text] of Object.entries(lines)){
   assert.ok(text.trim().length>5)
   assert.equal(/\p{Script=Han}/u.test(text),!id.startsWith('english'))
 }
})

test('open matching counter only, 20% once on entry, per-person and street cooldowns, repeat customers',()=>{
 const a=setup(.2),{world,d,events,tick}=a
 const s={x:2,z:0,name:'丰城烧烤',closed:true}
 const cook={job:'cook',x:2,z:0,stall:s,site:s}
 world.people.push(cook)
 tick(0);assert.equal(a.draws,0)
 s.closed=false
 tick(1,12);tick(2,0);a.random(0)
 for(let i=3;i<20;i++)tick(i)
 assert.equal(a.draws,1);assert.equal(events.length,0)
 tick(20,12);tick(21,0)
 assert.equal(events[0].id,'hawking-01')
 events[0].start(6)
 assert.equal(d.bubble.text,lines['hawking-01'])
 const buyer={job:'buy',x:12,z:0}
 world.people.push(buyer)
 tick(28,12);tick(35,0)
 assert.equal(events.length,1)
 tick(38,12)
 assert.equal(events.at(-1).id,'greeting-02')
 d.meet(cook)
 tick(55,0)
 assert.equal(events.at(-1).id,'greeting-01')
 world.clear=()=>false
 tick(93,12);tick(94,0)
 assert.equal(events.length,3)
})

test('visitor 6 only, 3% once per approach, daylight, visibility and 300s shared cooldown after actual playback',()=>{
 const a=setup(.03),{d,state,world,tick,events}=a
 world.extras.push(visitor(8),{...visitor(6),name:'钓友'},{...visitor(6),post:false},visitor(6))
 state.climate.sky.hour=19
 tick(0);assert.equal(a.draws,0)
 state.climate.sky.hour=6
 world.clear=()=>false
 tick(1,10);tick(2,0);assert.equal(a.draws,0)
 world.clear=()=>true
 tick(3,10);tick(4,0)
 a.random(.0299)
 for(let i=5;i<40;i++)tick(i)
 assert.equal(a.draws,1);assert.equal(events.length,0)
 tick(40,10);tick(41,0)
 assert.equal(events[0].id,'english-01')
 assert.ok(!d.bubble)
 events[0].start(3)
 assert.match(d.bubble.text,/夜市在哪/)
 assert.ok(d.bubble.text.includes(lines['english-01']))
 const other={...visitor(4),reaction:{kind:'duck'}}
 a.random(.01)
 tick(340,0);d.startled(other)
 assert.equal(events.length,1)
 tick(342,10);tick(343,0)
 assert.equal(events.length,1,'once per visitor even after 300s')
 d.startled(other)
 assert.equal(events[1].id,'english-03')
 events[1].start(1)
 assert.match(d.bubble.text,/没看路/)
 d.reset();tick(700,0);d.startled(other)
 assert.equal(events.length,2)
})

test('visitor 4 only on a new non-reporting reaction, 2% draw, no retry on a burst',()=>{
 const a=setup(.02),{state,world,events}=a
 const p=visitor(4)
 world.extras.push(p)
 const fright=()=>startle(world,state,state.player)
 fright();fright()
 assert.equal(a.draws,1);assert.equal(events.length,0)
 p.reaction=null;p.x=4
 fright()
 assert.equal(p.reaction.kind,'call_police');assert.equal(a.draws,1)
 assert.deepEqual(events.map(e=>e.id),['report-01'])
 assert.equal(events[0].p,p)
 p.reaction=null;p.x=1;a.tick(6)
 a.random(.019)
 fright();fright()
 assert.ok(events[0].cancelled)
 assert.deepEqual(events.map(e=>e.id),['report-01','english-03'])
})

test('one foreground slot, interrupted line and late callbacks cannot displace mediation or an active conversation',()=>{
 const {state,d,world,events,tick,sound}=setup()
 const p={job:'local',x:1,z:0}
 world.people.push(p)
 tick(0)
 const angry={x:2,z:0}
 d.dispute(angry,false,true);events[1].start(5)
 assert.equal(events.length,2);assert.ok(events[0].cancelled)
 const officer={job:'patrol',x:3,z:0}
 d.mediate(officer)
 assert.ok(events[1].cancelled)
 events[1].start(20);events[1].end('cancel')
 assert.ok(!d.bubble)
 state.time=.1;events[2].start(4)
 assert.equal(d.bubble.text,lines['patrol-01'])
 assert.equal(d.bubble.start,.1)
 assert.equal(d.bubble.end,4.25)
 tick(4.3)
 assert.equal(d.bubble,null)
 sound.conversing=true
 d.dispute(angry,true)
 assert.equal(events.length,3)
 sound.conversing=false
 tick(10);d.dispute(angry,true)
 assert.equal(events.at(-1).id,'dispute-03')
 d.mediate(null);assert.equal(d.bubble,null)
})

test('fishing even away from anglers, recast, home threshold and missing-file text lifetime',()=>{
 const {state,d,events,tick}=setup()
 tick(0)
 state.fishing={phase:'caught'}
 d.caught({kg:2});events[0].start(3)
 assert.equal(d.bubble.name,'钓友')
 assert.equal(d.bubble.text,lines['fishing-01'])
 state.fishing.phase='ready';tick(1)
 assert.equal(d.bubble,null);assert.ok(events[0].cancelled)
 state.fishing=null
 tick(3,80,70);events[1].end('missing')
 assert.equal(d.bubble.text,lines['home-01'])
 tick(12);tick(13,50);tick(14,80)
 assert.equal(d.bubble,null);assert.equal(events.length,2)
 tick(65,50);tick(66,80)
 assert.equal(events.length,3)
})

test('a greeting cannot suppress a later hard collision or mask the shove response',()=>{
 const {world,tick,d,events}=setup()
 const p={job:'local',x:1,z:0}
 world.people.push(p)
 tick(0)
 events[0].start(4)
 tick(1)
 d.dispute(p,false,true)
 assert.deepEqual(events.map(e=>e.id),['greeting-02','dispute-01'])
 assert.equal(events[0].cancelled,true)
 events[1].start(5)
 d.dispute(p,true)
 assert.equal(events[1].cancelled,true)
 assert.equal(d.bubble,null,'use the new shove text, not a stale warning')
 assert.equal(events.length,2,'no second line from the same NPC within eight seconds')
})

test('queued subtitles start with playback or text fallback, late responses lose their slot',()=>{
 const {world,tick,d,events}=setup()
 const p={job:'local',x:1,z:0}
 world.people.push(p)
 tick(0)
 assert.ok(!d.bubble)
 tick(.7)
 events[0].start(3.7)
 assert.equal(d.bubble.start,.7)
 assert.equal(d.bubble.text,lines['greeting-02'])
 p.down=1
 tick(1)
 assert.ok(!d.bubble&&events[0].cancelled)
 tick(2,80,70)
 assert.ok(!d.bubble)
 tick(2.65)
 events[1].end('missing')
 assert.equal(d.bubble.start,2.65)
 assert.equal(d.bubble.text,lines['home-01'])
})

test('visitor must approach from outside and an alarm during loading cancels pending English',()=>{
 const {world,state,tick,d,events}=setup()
 world.extras.push(visitor(6))
 tick(0)
 assert.equal(events.length,0)
 tick(1,9);tick(2,0)
 assert.equal(events.length,1)
 state.nextReport=7
 tick(2.1)
 assert.equal(events[0].cancelled,true)
 events[0].start(2)
 assert.ok(!d.bubble)
 tick(40,9);tick(41,0)
 assert.equal(events.length,2,'aborted line cannot consume the once per game allowance')
})

test('busy cooks, closed counters and conflicting contact lines do not leave stray bubbles',()=>{
 const {world,state,tick,d,events}=setup()
 const stall={name:'丰城烧烤',x:1,z:0}
 const p={job:'cook',x:1,z:0,stall,site:stall}
 world.people.push(p)
 tick(0)
 events[0].start(6)
 p.reaction={kind:'flee'}
 tick(.15)
 assert.ok(!d.bubble)
 p.reaction=null
 tick(33,9);tick(34,0)
 stall.closed=true
 tick(34.1)
 assert.equal(events[1].cancelled,true)
 assert.ok(!d.bubble)
 state.speech={p,text:'请停车'}
 tick(68,9);stall.closed=false;tick(70,0)
 assert.equal(events.length,2)
})

test('a passing customer and an open grill share the foreground when both random draws would pass',()=>{
 for(const customerFirst of [true,false]){
   const {world,events,tick}=setup(0)
   const stall={x:2,z:0,name:'香辣烧烤',closed:false}
   const grill={job:'cook',stall,site:stall,x:2,z:0}
   const customer={job:'buy',x:1,z:0}
   world.people.push(...(customerFirst?[customer,grill]:[grill,customer]))
   tick(0)
   assert.deepEqual(events.map(c=>c.id),[customerFirst?'greeting-02':'hawking-01'])
   events[0].start(1)
   tick(.4);tick(1.8);tick(6,12);tick(7,0)
   assert.equal(events.length,1)
   tick(12,12);tick(13,0)
   assert.deepEqual(events.map(c=>c.id),customerFirst?
     ['greeting-02','hawking-01']:['hawking-01','greeting-02'])
 }
})

test('detail | a late decode or fallback cannot revive a closed or injured seller or a past location',()=>{
 for(const event of ['closed','down','left','modal']){
  const {world,d,state,tick,events}=setup()
  const site={x:2,z:0,name:'丰城烧烤'}
  const p={job:'cook',x:2,z:0,stall:site,site}
  world.people.push(p)
  tick(0)
  assert.equal(events.length,1)
  if(event==='closed')site.closed=true
  if(event==='down')p.down=1
  if(event==='left')state.player.x=30
  if(event==='modal')state.modal=true
  if(event==='down')events[0].start(1)
  else events[0].end('missing')
  assert.ok(!d.bubble&&!d.waitingFor,event)
 }
})
test('detail | a rain warning cannot continue after clearing',()=>{
 const {world,state,tick,d,events}=setup(.9)
 const site={x:2,z:0,name:'丰城烧烤'}
 world.people.push({job:'cook',x:2,z:0,stall:site,site})
 state.raining=false;tick(0)
 state.raining=true;tick(.3)
 assert.equal(events[0].id,'weather-01')
 events[0].start(4)
 assert.ok(d.bubble)
 state.raining=false;tick(.4)
 assert.ok(!d.bubble&&events[0].cancelled)
})

test('review | a delayed street line cannot follow a recycled actor into a new assignment',()=>{
 const {world,events,d,tick}=setup()
 const p={job:'local',x:1,z:0}
 world.people.push(p)
 tick(0)
 assert.equal(events.length,1)
 p.point={x:1,z:0}
 events[0].end('missing')
 assert.ok(!d.bubble&&!d.waitingFor)
})
