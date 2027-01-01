import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createDialogue} from './dialogue.js'
import {surrenderDeck,surrenderLines} from './surrender.js'
import {advanceReaction,clearReaction,impactPerson,startle,threaten} from './reactions.js'
import {setupTrading} from './trading.js'

const npc=(options={})=>({x:0,z:-4,angle:0,i:6,job:'local',actor:{root:{visible:true}},...options})
const tourist=(i=6)=>npc({job:'pier',name:'游客',post:true,i})
const empty=()=>({people:[],extras:[],clear:()=>true})
const free=()=>false
function rig(roll=0){
 const state={time:0,gun:1,aim:true,player:{x:0,y:1,z:0},money:35,climate:{sky:{hour:6}}}
 const world=empty(),clips=[]
 const sound={line(id,p,start,end,valid){
   const clip={id,p,start,end,valid}
   clips.push(clip)
   return ()=>{clip.cancelled=true;end('cancel')}
 }}
 let draws=0
 const d=state.dialogue=createDialogue(state,world,sound,{x:90,z:0},()=>{draws++;return roll})
 function aim(p,t){
   state.time=t
   d.update()
   d.aimed(p&&threaten(p))
 }
 function raise(p,t=0){
   const before=clips.length
   clearReaction(p)
   aim(p,t)
   aim(p,t+.2)
   return clips[before]
 }
 return {state,d,sound,world,clips,aim,raise,get draws(){return draws}}
}

test('all 20 relative file stems and bubble texts match the design verbatim',()=>{
 const doc=readFileSync('SURRENDER-LINES.md','utf8')
 const rows=doc.split('\n').filter(s=>/^\| \d\d \|/.test(s))
 assert.equal(rows.length,20)
 assert.equal(surrenderLines.length,21)
 rows.forEach((row,i)=>{
   const [,n,,,,,file,text]=row.split('|').map(s=>s.trim())
   assert.equal(Number(n),i+1)
   assert.deepEqual(surrenderLines[i+1],{id:file.slice(1,-5),text})
 })
})

function cycle(p,world=empty()){
 const deck=surrenderDeck(world,()=>.56),seen=[]
 for(let i=0;i<60;i++){
   const n=deck.draw(p)
   if(n===undefined)continue
   assert.notEqual(n,seen.at(-1))
   seen.push(n)
   deck.commit(p,n,i*21)
 }
 const all=[...new Set(seen)]
 for(let i=0;i<seen.length;i+=all.length)assert.equal(new Set(seen.slice(i,i+all.length)).size,Math.min(all.length,seen.length-i))
 return [seen[0],all.sort((a,b)=>a-b)]
}

test('cook specials require the bound stall menu, no transactions or invented age from name, pitch or index',()=>{
 const world=empty()
 const cook=npc({job:'cook'});world.people.push(cook)
 assert.deepEqual(cycle(cook)[1],[1,2,3])
 world.doors=[]
 for(const [name,n] of [['双蛋煎饼',4],['加蛋手抓饼',4],['桂花冰粉',5],['糖水铺',5],['冰粉奶茶'],['烤串']]){
   world.stalls=[{name,x:0,z:-4,id:2}]
   setupTrading(world)(18)
   const [first,ids]=cycle(cook)
   assert.deepEqual(ids,n?[1,2,3,n]:[1,2,3],name)
   if(n)assert.equal(first,n)
 }
 const a=rig()
 a.raise(cook).start(1)
 assert.equal(a.state.money,35)
 assert.deepEqual(cycle(npc({name:'老陈',pitch:.86}))[1],[6,7,8,9,10])
})

test('story exclusives go first, explicit age, away from market and other visitors keep separate pools',()=>{
 for(const [storyId,first,ids] of [['chen',12,[11,12,13]],['ajie',14,[14,16,17]],['linwan',15,[15,16,17]]]){
   assert.deepEqual(cycle(npc({storyId})),[first,ids])
 }
 assert.deepEqual(cycle(npc({ageGroup:'elder'}))[1],[11,13])
 assert.deepEqual(cycle(npc({ageGroup:'young'}))[1],[16,17])
 assert.deepEqual(cycle(npc({x:150}))[1],[6,7,8,10])
 assert.deepEqual(cycle(npc({z:100,ageGroup:'young'}))[1],[16])
 assert.deepEqual(cycle(tourist())[1],[7,10])
 assert.deepEqual(cycle(tourist(4))[1],[6,7,8,10])
})

test('patrol uses 18 alone, 19 needs another visible neighbour within seven metres; no repeated solo line or fine',()=>{
 const {world,raise,state}=rig(.999)
 const officer=npc({job:'patrol',post:true}),other=npc({x:7})
 world.extras=[officer];world.people=[other]
 const ids=()=>cycle(officer,world)[1]
 assert.deepEqual(ids(),[18,19])
 other.x=7.001;assert.deepEqual(ids(),[18])
 other.x=1;other.actor.root.visible=false;assert.deepEqual(ids(),[18])
 other.actor.root.visible=true;world.clear=(a,b)=>a===state.player&&b===officer
 assert.deepEqual(ids(),[18])
 const a=raise(officer)
 assert.equal(a.id,'voice-surrender-18')
 a.end('missing')
 assert.equal(raise(officer,21),undefined)
 world.clear=()=>true
 assert.equal(raise(officer,42).id,'voice-surrender-19')
 assert.equal(state.money,35)
 assert.ok(!state.heat&&!state.dispute)
})

test('random choice, two street exclusions, personal last wins even in a two-line pool',()=>{
 const world=empty()
 const deck=surrenderDeck(world,()=>0)
 assert.equal(surrenderDeck(world,()=>.999).draw(npc()),10)
 for(const n of [6,7,8,6]){
   const p=npc()
   assert.equal(deck.draw(p),n)
   deck.commit(p,n,0)
 }
 const a=npc({ageGroup:'elder'}),b=npc({ageGroup:'elder'})
 deck.commit(a,11,1)
 deck.commit(b,13,2)
 assert.equal(deck.draw(a),13)
})

test('0.20 s continuous aim, cancelled sweep, one attempt per reaction, cooldown starts at caption, never queues',()=>{
 const a=rig(),p=npc(),q=npc()
 a.aim(p,0);a.aim(p,.199);a.aim(null,.2)
 a.aim(p,.25);a.aim(p,.44)
 assert.equal(a.draws,0)
 a.aim(p,.45)
 assert.equal(a.clips.length,1);assert.equal(a.d.bubble,null)
 a.state.time=1
 a.clips[0].end('missing')
 assert.equal(a.d.bubble.start,1)
 assert.equal(a.d.bubble.end,3.4)
 a.aim(p,3.4)
 assert.ok(!a.d.bubble)
 assert.equal(a.raise(q,3.29),undefined)
 a.aim(q,4)
 assert.equal(a.clips.length,1)
 const next=a.raise(q,4.1)
 assert.equal(next.id,'voice-surrender-07','same i, independent instances')
 next.start(2)
 assert.equal(a.raise(p,20.99),undefined)
 a.aim(p,50)
 assert.equal(a.clips.length,2)
 const last=a.raise(p,51)
 assert.equal(last.id,'voice-surrender-08')
 last.start(1.1)
 a.aim(p,100)
 assert.equal(a.clips.length,3);assert.equal(a.draws,3)
})

test('global 2.5 seconds and per-person 20 seconds permit exact boundaries on a new raise',()=>{
 const a=rig(),p=npc(),q=npc()
 a.raise(p).start(.5)
 assert.ok(a.raise(q,2.5))
 a.clips.at(-1).end('missing')
 assert.ok(a.raise(p,20.2))
})

test('lost ray cancels loading, no cooldown charged, short and long audio follow their actual starts and ends',()=>{
 const a=rig(),p=npc({storyId:'chen'})
 const first=a.raise(p)
 a.aim(null,.26)
 assert.ok(first.cancelled&&!first.valid())
 first.start(5);first.end('missing')
 assert.equal(a.d.bubble,null)
 const second=a.raise(p,2)
 assert.equal(second.id,'voice-surrender-12')
 a.state.time=2.5;second.start(.7)
 assert.equal(a.d.bubble.start,2.5)
 assert.equal(a.d.bubble.end,4.3)
 a.state.time=3.2;second.end('ended')
 assert.equal(a.d.bubble.end,4.3)
 const third=a.raise(p,23)
 third.start(4.5)
 assert.equal(a.d.bubble.end,23.2+4.7)
 a.state.time=27.7;third.end('ended')
 assert.equal(a.d.bubble.end,27.7+.2)
})

test('natural release lets the line finish during flight or cover, then restores normal behaviour',()=>{
 for(const props of [{},{courier:{}},{post:true},{job:'cook'},{job:'story'}]){
   const a=rig(),p=npc(props)
   a.raise(p).start(5)
   a.aim(null,.21)
   advanceReaction(p,a.state,.679,free)
   assert.equal(p.mode,'cower')
   advanceReaction(p,a.state,.002,free)
   a.state.time=.9;a.d.update()
   const fixed=Object.keys(props).length>0
   assert.equal(p.mode,fixed?'duck':'flee')
   assert.equal(p.reaction.duration,fixed?1.45:3.3)
   assert.equal(a.d.bubble.p,p)
   advanceReaction(p,a.state,p.reaction.duration,free)
   assert.equal(p.mode,'idle')
   assert.equal(p.reaction,null)
 }
})

test('no plea during stun, flight, duck, impact or reporting; aiming cannot reset the 1.18 s witness timer',()=>{
 const a=rig(),p=npc(),witness=npc({x:1,z:-3}),other=npc({x:5,z:-2})
 const heat=[]
 a.state.patrol={addHeat:n=>heat.push(n)}
 a.world.people.push(p,witness,other)
 a.raise(p).start(4)
 assert.deepEqual(heat,[])
 startle(a.world,a.state,a.state.player,null,true)
 assert.ok(a.clips[0].cancelled)
 assert.equal(a.d.bubble,null)
 assert.equal(witness.mode,'call_police')
 assert.equal(a.clips[1].id,'report-01')
 assert.equal(a.clips[1].p,witness)
 assert.equal(a.state.nextReport,5.2)
 a.clips[1].end('missing')
 assert.equal(a.d.bubble.text,'喂，出事了！')
 for(let i=0;i<11;i++){
   advanceReaction(witness,a.state,.1,free)
   a.aim(witness,.3+i*.1)
   assert.equal(witness.mode,'call_police')
 }
 assert.deepEqual(heat,[])
 advanceReaction(witness,a.state,.081,free)
 a.aim(witness,1.4)
 assert.deepEqual(heat,[9])
 assert.equal(a.d.bubble,null)
 assert.equal(a.clips.length,2)
 for(const condition of [{down:1},{stun:1},{mode:'flee'},...['duck','flee','call_police','stagger'].map(kind=>({reaction:{kind}}))]){
   assert.equal(threaten(npc(condition)),undefined)
 }
})

test('impact and fresh gunfire cancel the bubble even without a report, higher priority lines win',()=>{
 for(const hit of [true,false]){
   const a=rig(),p=npc()
   a.world.people.push(p)
   const clip=a.raise(p)
   clip.start(3)
   a.d.dispute(npc(),true)
   assert.ok(!clip.cancelled)
   if(hit)impactPerson(p,a.state.player,true,8)
   else{
     a.state.nextReport=5
     startle(a.world,a.state,a.state.player,null,true)
   }
   a.d.update()
   assert.ok(clip.cancelled&&!a.d.bubble)
 }
 const a=rig()
 a.d.dispute(npc(),false,true)
 const clip=a.raise(npc())
 assert.ok(a.clips[0].cancelled)
 clip.start(5)
 a.d.mediate(npc({job:'patrol'}))
 assert.ok(clip.cancelled)
 assert.equal(a.clips.at(-1).id,'patrol-01')
 assert.equal(a.raise(npc(),.4),undefined)
 for(const busy of ['speech','social','conversing']){
   const b=rig()
   if(busy==='conversing')b.sound.conversing=true
   else b.state[busy]={speaking:true}
   assert.equal(b.raise(npc()),undefined)
   assert.equal(b.draws,0)
 }
})

test('20 is a 3% daylight draw for promenade tourist 6 only, and displays just its Chinese translation',()=>{
 for(const [hour,roll,yes] of [[5.99,0,false],[6,.02999,true],[18.99,0,true],[19,0,false],[12,.03,false]]){
   const a=rig(roll)
   a.state.climate.sky.hour=hour
   const clip=a.raise(tourist())
   if(yes){
     assert.equal(clip.id,'voice-surrender-20')
     clip.start(3)
     assert.equal(a.d.bubble.text,'求你别开枪！我就是来吃小吃的！')
   }else assert.match(clip.id,/-(07|10)$/)
 }
 for(const different of [{job:'local'},{post:1},{post:false},{name:'钓友'},{i:4},{i:5}]){
   assert.notEqual(rig().raise(Object.assign(tourist(),different)).id,'voice-surrender-20')
 }
})

test('English miss switches to 07/10, no English quota or stale subtitle until playback; 049 shares 300 seconds',()=>{
 const a=rig(),p=tourist(),four=tourist(4)
 const clip=a.raise(p)
 clip.end('missing')
 assert.equal(a.d.bubble,null)
 assert.equal(a.clips[1].id,'voice-surrender-07')
 a.clips[1].end('missing')
 assert.equal(a.d.bubble.text,surrenderLines[7].text)
 const retry=a.raise(p,21)
 assert.equal(retry.id,'voice-surrender-20')
 a.state.time=22;retry.start(2)
 a.state.aim=false
 four.reaction={kind:'duck'};four.z=-2
 a.aim(null,321.99);a.d.startled(four)
 assert.equal(a.clips.length,3)
 a.aim(null,322);a.d.startled(four)
 assert.equal(a.clips.at(-1).id,'english-03')
 a.clips.at(-1).start(1)
 a.d.reset()
 a.state.aim=true
 assert.match(a.raise(p,700).id,/-(07|10)$/)
})

test('048 prevents a second English line by the same tourist even when the shared timer has expired',()=>{
 const a=rig(),p=tourist()
 a.world.extras.push(p)
 a.state.aim=false
 p.z=-8;a.d.update()
 p.z=-2;a.aim(null,.25)
 assert.equal(a.clips[0].id,'english-01')
 a.clips[0].start(1)
 a.state.aim=true
 assert.match(a.raise(p,301).id,/-(07|10)$/)
})

test('muted, busy audio or failed clips leave one 2.4s caption and never invoke system voices',()=>{
 const a=rig()
 a.sound.line=()=>undefined
 a.sound.voice=()=>assert.fail('no speech synthesis')
 const p=tourist()
 a.raise(p)
 assert.equal(a.d.bubble.text,surrenderLines[7].text)
 assert.equal(a.d.bubble.end,.2+2.4)
 a.aim(p,3)
 assert.equal(a.d.bubble,null)
 a.raise(p,21)
 assert.equal(a.d.bubble.text,surrenderLines[10].text)
})

test('sunset during decode switches to Chinese, stale English callbacks cannot spend quota or replace text',()=>{
 const a=rig(),p=tourist()
 const english=a.raise(p)
 a.state.climate.sky.hour=19
 assert.ok(!english.valid())
 english.end('cancel')
 assert.equal(a.clips[1].id,'voice-surrender-07')
 english.start(5);english.end('cancel')
 assert.equal(a.d.bubble,null)
 a.clips[1].start(2)
 assert.equal(a.d.bubble.text,surrenderLines[7].text)
 a.state.climate.sky.hour=9
 assert.equal(a.raise(p,21).id,'voice-surrender-20')
})

test('a slow English miss still delivers the Chinese caption without waiting on a second cold download',()=>{
 const a=rig(),clip=a.raise(tourist())
 a.state.time=1.4;clip.end('missing')
 assert.equal(a.clips.length,1)
 assert.equal(a.d.bubble.text,surrenderLines[7].text)
 assert.equal(a.d.bubble.end,1.4+2.4)
})

test('a second patrol officer alone is not a crowd to disperse',()=>{
 const a=rig(.99),officer=npc({job:'patrol',post:true})
 a.world.extras=[officer,npc({job:'patrol',post:true,x:2})]
 assert.equal(a.raise(officer).id,'voice-surrender-18')
})

test('patrol 19 needs a visible civilian at onset even after a slow load or a missing file',()=>{
 for(const change of [p=>p.x=7.1,p=>p.actor.root.visible=false,p=>p.down=1,p=>p.offDuty=true]){
   const a=rig(.99),officer=npc({job:'patrol',post:true}),other=npc({x:6.9})
   a.world.people.push(other)
   const clip=a.raise(officer)
   assert.equal(clip.id,'voice-surrender-19')
   change(other)
   assert.equal(!!clip.valid(),false)
   clip.end('missing')
   assert.equal(a.d.bubble,null)
   assert.equal(a.raise(officer,3).id,'voice-surrender-18')
 }
})

test('a pending clip may not start through new cover, at 12.01 m or on a culled target',()=>{
 for(const change of [(a,p)=>p.z=-12.01,(a,p)=>p.actor.root.visible=false,a=>a.world.clear=()=>false]){
   const a=rig(),p=npc()
   const clip=a.raise(p)
   change(a,p)
   assert.equal(!!clip.valid(),false)
   clip.end('missing')
   assert.equal(a.d.bubble,null)
 }
})

test('Chinese fallback cannot revive an English request that lost its ray or its pier identity',()=>{
 for(const change of [(a,p)=>p.name='钓友',(a,p)=>p.post=false,(a,p)=>p.i=4,(a,p)=>p.z=-13]){
   const a=rig(),p=tourist()
   const clip=a.raise(p)
   assert.equal(clip.id,'voice-surrender-20')
   change(a,p)
   assert.equal(!!clip.valid(),false)
   clip.end('missing')
   assert.equal(a.clips.length,1)
   assert.equal(a.d.bubble,null)
 }
})

test('049 blocks 20 for 300 active seconds and an interrupted attempt cannot spend the tourist allowance',()=>{
 const a=rig(),p=tourist(),four=tourist(4)
 a.state.aim=false
 four.reaction={kind:'duck'}
 a.d.startled(four)
 assert.equal(a.clips[0].id,'english-03')
 a.clips[0].start(1)
 a.state.aim=true
 const cn=a.raise(p,275)
 assert.equal(cn.id,'voice-surrender-07')
 cn.end('missing')
 const attempt=a.raise(p,299.8)
 assert.equal(attempt.id,'voice-surrender-20')
 a.aim(null,300.05)
 attempt.start(4)
 assert.equal(a.d.bubble,null)
 assert.equal(a.raise(p,303).id,'voice-surrender-20')
})

test('a frozen game clock never advances aim registration or cooldown, even across a long pause',()=>{
 const a=rig(),p=npc()
 for(let i=0;i<500;i++)a.aim(p,0)
 assert.equal(a.draws,0)
 a.aim(p,.2)
 a.clips[0].end('missing')
 for(let i=0;i<500;i++)a.aim(p,.2)
 assert.equal(a.clips.length,1)
 assert.equal(a.raise(p,19.99),undefined)
 assert.ok(a.raise(p,20.2))
})

test('a new episode while a previous long line plays is skipped, not queued when the voice ends',()=>{
 const a=rig(),p=npc(),q=npc()
 const first=a.raise(p)
 first.start(5)
 assert.equal(a.raise(q,3),undefined)
 assert.equal(a.d.bubble.p,p)
 a.aim(q,7)
 assert.equal(a.clips.length,1)
 assert.ok(a.raise(q,10))
})

test('separate vendors selling the same dish avoid repeating the same special back to back',()=>{
 for(const name of ['双蛋煎饼','冰粉']){
   const deck=surrenderDeck(empty(),()=>0)
   const a=npc({job:'cook',stall:{name}}),b=npc({job:'cook',stall:{name}})
   const first=deck.draw(a)
   assert.ok([4,5].includes(first))
   deck.commit(a,first,1)
   assert.ok([1,2,3].includes(deck.draw(b)))
 }
})
