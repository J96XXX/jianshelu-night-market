// Stage 8 review. Exercise the original motion solvers and scheduling order.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {streetLife} from './dailyLife.js'
import {recoveryPlanner,circuits,beginRoutine,sampleLane,followRoutine} from './islandRoutine.js'
import {createDialogue} from './dialogue.js'
import {addPierFolk} from './pierFolk.js'
import {threaten,startle} from './reactions.js'
import {castFor,bindCast} from './voiceCast.js'
import {speechMotion} from './speechMotion.js'
const {terrain,boxes,cylinders}=JSON.parse(readFileSync('../resources/port/collision.json'))
const samples=[]
for(let i=0;i<terrain.length;i+=3){
 const x=Math.round((terrain[i]+70)/2.5),z=Math.round((terrain[i+2]+70)/2.5)
 samples[x+57*z]=Math.round(terrain[i+1]*1000)
}
const noop=()=>{},free=()=>false,clear=()=>true
const ctx=new Proxy({createRadialGradient:()=>({addColorStop:noop})},{get:(o,k)=>o[k]||noop})
globalThis.document={getElementById:()=>({textContent:JSON.stringify({boxes,cylinders,samples}),remove:noop}),createElement:()=>({getContext:()=>ctx})}
globalThis.self=globalThis
T.TextureLoader.prototype.load=()=>new T.Texture()
const {advanceCrowd}=await import('./crowd.js')
const {createEcology}=await import('./ecology.js')
const {portWall,portHeight,offsetX,offsetZ}=await import('./portGround.js')
const gap=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z)
const citizen=(i,x,z)=>({i,x,z,home:{x,z,angle:0},angle:0,phase:0,dir:1,speed:1.18,shadow:new T.Group(),
  actor:{root:new T.Group(),grip:new T.Group(),carry:new T.Group(),pose:noop,posture:noop,perform:noop,carryPose:noop}})
const worldFor=people=>({people,clear,blocked:free,stalls:[],tables:[],extras:[]})
const base=()=>({time:0,player:{x:0,z:0},climate:{sky:{rain:0,hour:14}}})

test('跳舞时远处路人不会反复开聊，真正的观众不被抢名额',()=>{
 const people=[citizen(0,0,8),citizen(1,1,8),citizen(2,0,3)]
 const world=worldFor(people),state={...base(),dancing:true}
 const life=streetLife(world,state,people.map(p=>({p,stateName:'stroll'})),true)
 life.tick(0,false)
 assert.equal(people[0].outing?.kind,undefined)
 assert.equal(people[2].outing?.kind,'watch')
 life.tick(.3,false)
 assert.equal(life.count,1)
})
test('跳舞时隔墙行人不围观，不会在失去视线后一直对墙拍照',()=>{
 const people=[citizen(2,0,3)],world=worldFor(people),state={...base(),dancing:true}
 const life=streetLife(world,state,[{p:people[0],stateName:'stroll'}],true)
 life.tick(0,false)
 world.clear=free
 for(let i=1;i<60;i++)life.tick(i/60,false)
 assert.equal(life.count,0)
})
test('闲逛者和声源相遇中断后，恢复转向与步速，离岛时夜市决策降频',()=>{
 const p=citizen(2,1,0),world=worldFor([p]),state=base()
 state.player.z=980
 const eco=createEcology({},world,state,null,true)
 let updates=0
 const update=eco.em.update.bind(eco.em)
 eco.em.update=dt=>{updates++;update(dt)}
 for(let j=0;j<180;j++)eco.update(1/90,state.time+=1/90)
 assert.ok(updates<=48&&updates>=24,'离岛两秒的夜市更新次数 '+updates)
 assert.ok(gap(p,p.home)>.5)
 state.player.z=p.z-3
 state.dialogue={waitingFor:p}
 const x=p.x,z=p.z
 for(let j=0;j<20;j++)eco.update(1/90,state.time+=1/90)
 assert.equal(gap(p,{x,z}),0)
 state.dialogue=null
 for(let j=0;j<150;j++)eco.update(1/90,state.time+=1/90)
 assert.ok(gap(p,{x,z})>.25)
})
test('游客离开观景点后绕开新停的车，回到自己的原位，全程不瞬移',()=>{
 const p=citizen(2,0,1000),world=worldFor([p]),state=base()
 state.player={x:6,z:1000}
 let car
 const blocked=(x,z,r)=>!!car&&Math.hypot(x-car.x,z-car.z)<.44+r
 world.blocked=blocked
 Object.assign(p,{point:{role:'visitor'},fixed:true,job:'local',islander:true,departAt:0,walkBack:recoveryPlanner(blocked)})
 const life=streetLife(world,state,[],true)
 const origin={...p.home}
 for(let i=1;i<1200;i++){
  const t=state.time=i/60
  if(i===335){
   assert.ok(gap(p,origin)>2)
   car={x:p.x/2,z:(1000+p.z)/2}
  }
  const prev={x:p.x,z:p.z}
  life.tick(t,i>340)
  advanceCrowd([p],[],1/60,t,state,blocked,clear)
  assert.ok(!blocked(p.x,p.z,.1799)&&gap(p,prev)<.03)
 }
 assert.ok(!p.resume&&gap(p,origin)<.1,'未能回岗 '+gap(p,origin))
})
test('回岗遇到站在路中央的玩家会绕行，暂时占住原点时不反复做整图搜索',()=>{
 const player={x:0,z:0},p={x:-2,z:0,resume:{x:2,z:0}}
 let tests=0
 const resume=recoveryPlanner((x,z)=>{tests++;return false})
 function advance(n){
  resume(p,n/60,player,(dx,dz,s)=>{
   const k=Math.min(1,s/60/Math.hypot(dx,dz));p.x+=dx*k;p.z+=dz*k
  })
  assert.ok(gap(player,p)>.59)
 }
 for(let i=0;i<620;i++)advance(i)
 assert.ok(!p.resume&&p.x>1.9)
 p.resume={x:0,z:0}
 tests=0
 for(let i=620;i<980;i++)advance(i)
 assert.ok(p.resume&&tests<85,'被占目标探测次数 '+tests)
 player.z=4
 for(let i=980;i<1290;i++)advance(i)
 assert.ok(!p.resume)
})
test('中断的骑手发现原点被车占住，实际步行至邻近空段再上车',()=>{
 const lane=circuits[0],r=beginRoutine(lane),target={x:lane.x,z:lane.z}
 const blocked=(x,z,rad)=>Math.hypot(x-target.x,z-target.z)<.86+rad
 const p={point:lane,routine:r,resume:{...target},x:target.x+2,z:target.z-3}
 const walk=recoveryPlanner(blocked),player={x:10,z:1000}
 for(let i=0;i<600&&p.resume;i++){
   walk(p,i/60,player,(dx,dz,s)=>{
     const k=Math.min(1,s/60/Math.hypot(dx,dz)),x=p.x+dx*k,z=p.z+dz*k
     if(!blocked(x,z,.18)){p.x=x;p.z=z}
   })
 }
 assert.ok(!p.resume&&gap(sampleLane(lane,r.arc),p)<.1&&gap(p,target)>1.4)
})
test('夜间环线与雨天环线都有减速，遛狗和骑行仍然前进',()=>{
 for(const lane of circuits){
   const pace=(hour,rain)=>{
     const p={x:lane.x,z:lane.z,point:lane,routine:beginRoutine(lane)},state={player:{x:100,z:992},climate:{sky:{hour,rain}}}
     for(let i=0;i<120;i++)followRoutine(p,[p],state,free,1/60,i/60,(dx,dz)=>{p.x+=dx;p.z+=dz})
     return p.routine.pace
   }
   assert.ok(pace(12,0)>pace(2,0)&&pace(2,0)>pace(2,.6)&&pace(2,.6)>0)
 }
})
function dock(){
 const world=worldFor([]),group=new T.Group(),state=base()
 world.blocked=(x,z,r)=>x>=offsetX-70&&portWall(x,z,r)
 const draw=addPierFolk(group,{trackPier:noop},world,offsetZ,offsetX,portHeight)
 const p=world.extras.find(q=>q.i===6)
 state.player={x:p.x-1.5,z:p.z}
 const tick=()=>draw(state.time+=1/60,state.player.x-offsetX,state.player.z-offsetZ,state)
 return {p,group,state,world,tick}
}
test('栈桥游客在惊吓或求饶后先躲再沿岸撤离，实测通行面与人物同位',()=>{
 for(const aim of [false,true]){
  const {p,world,tick,state}=dock(),start=p.x
  if(aim)threaten(p)
  else startle({people:[],extras:[p],clear},state,state.player)
  let peak=0
  for(let i=0;i<340;i++){
   const x=p.x
   tick()
   peak=Math.max(peak,Math.abs(p.x-x)*60)
   assert.ok(!world.blocked(p.x,p.z,.18)&&Math.abs(p.actor.root.position.x+offsetX-p.x)<.001)
   assert.ok(Math.abs(p.x-x)<.07)
  }
  assert.ok(peak>1.7&&p.x>start+1.2&&!p.reaction,'撤离峰值 '+peak)
 }
})
test('港口游客不会隔墙拍摄或无限举机，强威胁立即收手',()=>{
 const {p,world,state,tick}=dock()
 state.dancing=true;state.player.z-=2
 world.clear=free
 for(let i=0;i<75;i++)tick()
 assert.notEqual(p.activity,'photo')
 world.clear=clear
 for(let i=0;i<90;i++)tick()
 assert.equal(p.activity,'photo')
 state.aim=true;tick()
 assert.ok(!p.actor.activityProp.visible)
 state.aim=false
 const x=p.x
 for(let i=0;i<525;i++)tick()
 assert.ok(Math.abs(p.x-x)>.2)
})
function speakingAngler(){
 const p=citizen(1,2,0),state=base()
 Object.assign(p,{islandRole:'angler',point:{role:'angler'},activity:'fish',fixed:true,islander:true,job:'local'})
 p.actor.cast=castFor(1)
 bindCast(p,1)
 const world=worldFor([p])
 let request
 const sound={line(id,q,start,end,valid){request={id,q,start,end,valid};return ()=>{request.stopped=true}}}
 const d=state.dialogue=createDialogue(state,world,sound,{x:100,z:0},()=>0)
 return {state,p,d,world,event:()=>request}
}
test('钓友上鱼回应保留鱼竿及原声部，口型跟随同一时钟，受惊同帧切断',()=>{
 const {p,state,d,event}=speakingAngler()
 const clock={elapsed:.35,duration:1.7,level:()=>.63}
 state.fishing={phase:'caught'}
 d.caught({kg:2})
 const s=event()
 assert.ok(s.id.startsWith('M/')&&s.q===p)
 s.start(clock.duration,clock)
 const speak=speechMotion()
 let level
 p.actor.speechRig={speak:(kind,t,v)=>{level=v},clear:()=>{level=0}}
 advanceCrowd([p],[],1/60,.4,state,free,clear)
 assert.equal(p.activity,'fish')
 assert.ok(p.actor.activityProp.visible)
 speak(d.bubble,.4);assert.equal(level,.63)
 threaten(p);state.time=.45;d.update()
 speak(d.bubble,.45)
 assert.equal(level,0)
 assert.ok(s.stopped&&!d.bubble)
})
test('上鱼音频尚未解码时，遮挡阻止迟到的声音及气泡',()=>{
 const {state,d,event,world}=speakingAngler()
 state.fishing={phase:'caught'}
 d.caught({kg:.8})
 const s=event()
 world.clear=free
 assert.equal(!!s.valid(),false)
 s.start(1.3)
 assert.ok(!d.bubble)
})
