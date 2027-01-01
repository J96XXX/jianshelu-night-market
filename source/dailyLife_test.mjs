import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {streetLife,attention,chatBeat} from './dailyLife.js'
import {advanceReaction,threaten} from './reactions.js'
import {recoveryPlanner} from './islandRoutine.js'
import {createDialogue} from './dialogue.js'
import {addPierFolk} from './pierFolk.js'
import {island} from './island.js'

const free=()=>false
const gap=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z)
const person=(i,x,z)=>({i,x,z,angle:0})
function market(compact=false){
 const player={x:0,z:0}
 const state={player,climate:{sky:{hour:20}}}
 const people=Array.from({length:8},(_,i)=>person(i,(i%2?1:-1)*.73,2+Math.floor(i/2)*1.19))
 const world={people,clear:()=>true,blocked:free}
 const agents=people.map(p=>({p,stateName:'stroll'}))
 return {player,state,people,world,agents,life:streetLife(world,state,agents,compact)}
}

test('两个档位均限制并发，每轮最多一次视线检查，靠近或下雨收手机',()=>{
 for(const compact of [true,false]){
  const {player,state,people,world,life}=market(compact)
  state.dancing=true
  let checks=0
  world.clear=()=>++checks
  for(let i=0;i<=12;i++){
   const old=checks
   life.tick(i*.35,false)
   assert.ok(checks-old<=1&&life.count<=life.limit)
  }
  assert.equal(life.count,compact?3:5)
  const p=people[0]
  assert.equal(attention(p,.12,0),'look')
  p.angle=Math.atan2(p.x-player.x,p.z-player.z)
  assert.equal(attention(p,1,0),'photo')
  attention(p,1.5,0)
  assert.equal(p.gesture,1)
  player.x=p.x;player.z=p.z
  life.tick(4.21,false)
  assert.ok(!p.outing)
  life.tick(4.22,true)
  assert.ok(!life.count&&people.every(q=>!q.outing))
 }
})
test('街头两个熟人轮流说话，受惊、订单、遮挡、前景对白、深夜均优先',()=>{
 const {people,life,state,world,agents}=market()
 for(const a of agents.slice(2))a.stateName='browse'
 world.clear=()=>false
 life.tick(0,false)
 assert.equal(life.count,0)
 world.clear=()=>true
 life.tick(.5,false)
 const [a,b]=people
 assert.equal(a.outing.target,b)
 assert.equal(b.outing.target,a)
 for(const t of [.7,2.9]){
  assert.deepEqual([attention(a,t,0),attention(b,t,0)].sort(),['chat','listen'])
 }
 for(let t=0;t<60;t+=.04)assert.ok(!(chatBeat(t,3,0)&&chatBeat(t,3,1)))
 threaten(a)
 life.tick(.51,false)
 assert.equal(life.count,0)
 a.reaction=null
 state.dialogue={waitingFor:b}
 life.tick(16,false)
 assert.ok(!life.count)
 state.dialogue=null;state.climate.sky.hour=3
 life.tick(17,false)
 assert.ok(!life.count)
 state.climate.sky.hour=12
 life.tick(18,false)
 assert.equal(life.count,2)
 life.reset()
 assert.ok(people.every(p=>!p.outing))
})
test('海岛游客沿完整无障碍短线散步，卡住、换岗、天气变化均释放名额',()=>{
 const p={...person(2,0,1000),point:{role:'visitor'},home:{x:0,z:1000,angle:0},islander:true,departAt:2}
 const state={player:{x:5,z:1000},climate:{sky:{hour:10}}}
 let samples=0
 const world={people:[p],clear:()=>true,blocked:()=>++samples===6}
 const life=streetLife(world,state,[],true)
 life.tick(1,false)
 assert.equal(samples,0)
 life.tick(3,false)
 assert.ok(!p.outing&&samples===6)
 life.tick(7,false)
 assert.ok(samples===17&&p.outing.kind==='view')
 life.tick(12,false)
 assert.ok(!life.count)
 life.tick(21,false)
 p.point={role:'vendor'}
 life.tick(21.05,false)
 assert.ok(!p.outing)
 p.point={role:'visitor'}
 life.tick(32,false)
 assert.ok(p.outing)
 life.tick(32.1,true)
 assert.ok(!p.outing)
})
test('真实海岛路面可完成短途拍照，过路玩家阻挡时不出发',()=>{
 const points=island.points.npcs.filter(q=>q.role==='visitor')
 let trips=0
 for(const [i,q] of points.entries()){
   const p={...person(i,q.x,q.z),home:{...q,angle:-q.a},point:q,islander:true,departAt:0}
   const state={player:{x:p.x+8,z:p.z},climate:{sky:{hour:15}}}
   const life=streetLife({people:[p],blocked:island.wall},state,[],false)
   life.tick(2,false)
   if(!p.outing)continue
   trips++
   const dest=p.outing.target
   for(let n=0;n<=50;n++){
     const f=n/50
     assert.ok(!island.wall(q.x+f*(dest.x-q.x),q.z+f*(dest.z-q.z),.19))
   }
   Object.assign(p,dest)
   assert.equal(attention(p,5,0),'photo')
   life.reset()
   p.x=q.x;p.z=q.z;p.departAt=0
   state.player=dest
   streetLife({people:[p],blocked:island.wall},state,[],false).tick(2,false)
   assert.ok(!p.outing)
 }
 assert.ok(trips>=3,'valid island walks '+trips)
})
test('求饶后遇墙转向并稳定绕开，低帧率位移检测不中断',()=>{
 const p=person(3,0,0),state={player:{x:-2,z:0}}
 const blocked=(x,z)=>x>=.45&&x<=.62&&Math.abs(z)<1.5
 threaten(p)
 let moved=0
 for(let i=0;i<50;i++){
  const old={...p}
  advanceReaction(p,state,.09,blocked)
  if(p.reaction?.kind==='flee')moved+=gap(old,p)
  assert.ok(!blocked(p.x,p.z)&&gap(old,p)<=.352)
 }
 assert.ok(!p.reaction&&p.x>1&&moved>5)
})
test('同池两人绕开实体障碍返回原点，每个时刻只推进一份搜索',()=>{
 let checks=0
 const blocked=(x,z)=>{checks++;return Math.abs(x)<.46&&Math.abs(z)<1.5}
 const walk=recoveryPlanner(blocked)
 const people=[-.21,.21].map(z=>({...person(0,-2,z),resume:{x:2,z}}))
 for(let i=0;i<360;i++){
  checks=0
  for(const p of people)walk(p,i/30,{x:30,z:30},(x,z,s)=>{
   const k=Math.min(1,s/30/Math.hypot(x,z))
   if(!blocked(p.x+x*k,p.z+z*k)){p.x+=x*k;p.z+=z*k}
  })
  assert.ok(checks<110)
 }
 assert.ok(people.every(p=>!p.resume&&p.x>1.9))
})
test('忙碌不抢话，放下手机再触发，被打断后旧解码不接管字幕',()=>{
 const p={...person(2,0,2),job:'local',activity:'photo'}
 const state={player:{x:0,z:0},time:0}
 let start
 const sound={line(id,p,cb){start=cb;return ()=>{}}}
 const d=createDialogue(state,{people:[p],extras:[],clear:()=>true},sound,{x:80,z:0},()=>0)
 d.update();assert.ok(!start)
 p.activity=null;state.time=.25;d.update()
 assert.equal(d.waitingFor,p)
 threaten(p)
 state.time=.51;d.update();start(2)
 assert.equal(d.bubble,null)
})
test('上鱼由可见且最近的钓友说话，避免隔墙抢台词',()=>{
 const state={time:3,player:{x:0,z:0},fishing:{phase:'caught'}}
 const extras=[7,1,2].map(x=>({x,z:0,job:'pier',name:'钓友'}))
 const world={people:[],extras,clear:(a,b)=>b.x!==1}
 const d=createDialogue(state,world,{line(id,p,start){start(1.9)}},{x:80,z:0},()=>0)
 d.caught({kg:2})
 assert.equal(d.bubble.p,extras[2])
})

T.TextureLoader.prototype.load=()=>new T.Texture()
function pier(){
 const group=new T.Group(),world={extras:[],blocked:free}
 const update=addPierFolk(group,{trackPier(){}},world,83,166,()=>1.81)
 const p=world.extras.find(v=>v.i===6)
 const game={player:{x:p.x,z:p.z-3},climate:{sky:{hour:12,rain:0}}}
 let t=0
 const tick=(dt=1/30)=>update(t+=dt,game.player.x-166,game.player.z-83,game)
 return {world,group,p,game,tick}
}
test('港口游客停下看演出，日间转身拍照，下雨及求饶立即放下手机',()=>{
 const {p,tick,game}=pier()
 const start=p.x
 game.dancing=true
 for(let i=0;i<45;i++)tick()
 assert.ok(p.activity==='photo'&&p.actor.activityProp.visible&&p.x===start)
 game.raining=true;tick()
 assert.ok(!p.activity&&!p.actor.activityProp.visible)
 game.raining=false
 for(let i=0;i<45;i++)tick()
 threaten(p);tick()
 assert.ok(!p.actor.activityProp.visible&&p.mode==='cower')
})
test('港口路径被占后等待、折返，停留后恢复步幅，暂停不传送',()=>{
 const {p,tick,game}=pier()
 const start=p.x
 game.player.x=start+.66;game.player.z=p.z
 for(let i=0;i<23;i++)tick()
 assert.equal(start,p.x)
 for(let i=0;i<40;i++)tick()
 assert.ok(p.x<start-.11)
 const x=p.x
 tick(30)
 assert.ok(Math.abs(x-p.x)<.04)
 assert.ok(Math.abs(p.actor.root.position.x+166-p.x)<1e-6)
})
test('港口鱼线末端贴合浮漂，骨骼与钓线同步降频，惊吓立刻收线',()=>{
 const {game,world,group,tick}=pier()
 const p=world.extras[0],folk=group.getObjectByName('pierFolk')
 const line=folk.children.find(o=>o.isLine)
 const float=folk.children[folk.children.indexOf(line)+1]
 game.player={x:p.x+28,z:p.z}
 game.climate.sky.hour=7
 let poses=0,low=1,high=-1
 const pose=p.actor.pose
 p.actor.pose=(...args)=>{poses++;pose(...args)}
 for(let i=0;i<640;i++){
   tick(1/60)
   const v=new T.Vector3().fromBufferAttribute(line.geometry.attributes.position,4)
   assert.ok(v.distanceTo(float.position)<.00001)
   low=Math.min(low,v.y);high=Math.max(high,v.y)
 }
 assert.ok(poses<170&&low<-.01&&high>.055,JSON.stringify({poses,low,high}))
 threaten(p);tick(1/60)
 assert.ok(!line.visible&&!float.visible&&p.mode==='cower')
})
