import {atWindow} from './seaWindow.js'
import {loop} from './harborRoad.js'
import {armorySite,onFlight,stairPose,stair,stairHeadroom} from './armory.js'
import {available} from './streetGames.js'
import {walkGuide} from './guidance.js'
import {bridgeX} from './island.js'
import {onCoast} from './crossing.js'
import {footpath} from './footpath.js'
import {SPEED} from './climate.js'
import {bed,wake,entry,siteAt,pendants} from './homeLayout.js'
import {homeBay as bay,offsetX,offsetZ,roadZ,sheds,seam,approachX,lintel} from './portGround.js'

const key='jl.harbor.home.v1'
export const dawn=6
export function untilMorning(seconds){return (86400+3600*dawn-seconds)/SPEED}
export function homeSaved(){
 try{return localStorage.getItem(key)==='05'}catch{return false}
}
function save(){
 try{localStorage.setItem(key,'05');return true}catch{return false}
}
export const homeX=offsetX+bay.x,homeZ=offsetZ+bay.z
export const front=offsetZ+bay.front,back=offsetZ+bay.back
// Leave headroom under the freight headers. Approach the cap gradually so
// a running jump from outside the building cannot pop through a door sign.
export function jumpLimit(p){
 const x=p.x-homeX,z=p.z-homeZ
 if(Math.abs(x)>7||Math.abs(z)>7)return Infinity
 if(stairPose(x,z,p.deck)!==undefined)return 0
 if(p.deck)return .51
 const stairLimit=stairHeadroom(x,z)
 if(stairLimit<1.2)return stairLimit
 const edge=Math.abs(Math.abs(z)-bay.d/2)
 if(Math.abs(x)<2.35&&edge<1.75)
   return lintel-bay.y-1.96+Math.max(0,edge-.59)*.67
 for(const [u,v] of pendants)
   if((x-u)**2+(z-v)**2<.86)return .84
 return Infinity
}
// Reach the house via either quay road. When starting inside another shed,
// lead out through its open aisle first.
export function homeTurn(p){
 const {x,z}=p
 if(x<9)return z<64?{x:0,z:66}:{x:10,z:roadZ}
 if(x<approachX-.2)return {x:approachX,z:roadZ}
 if(Math.abs(x-homeX)<6.93&&z>=back&&z<=front)return {x:homeX,z:homeZ}
 const north=z<homeZ
 const lane=north?offsetZ+(Math.abs(z-offsetZ+24)<1.5?-24:loop.north):roadZ
 const b=sheds.find(b=>Math.abs(x-offsetX-b.x)<b.w/2&&z<front&&z>offsetZ+b.back)
 if(b)return {x:offsetX+b.x,z:Math.abs(x-offsetX-b.x)>1.4?offsetZ+b.z:lane}
 if(Math.abs(x-homeX)>1.35){
   if(Math.abs(lane-z)>1.5)return {x,z:lane}
   return {x:homeX,z:lane}
 }
 return {x:homeX,z:north?back:front}
}
// Search only for the short walk to a clear road. A route is owned by the
// active M waypoint. Reuse its straight sections until the player deviates.
export function homeGuide(world){
 const {access,clear,begin}=footpath(world)
 let path=[],last,origin,search,street,quay,blockedUntil=0
 return (p,ride,time=0)=>{
   // Exit by the actual shop door and use the market aisle before the bend.
   if(!ride&&!onCoast(p.x,p.z)){
     if(!street){
       path=[];last=origin=search=null
       quay=null
       street=walkGuide(world,{x:10,z:roadZ})
     }
     return street(p,time)
   }
   street=null
   const lane=p.x>=seam&&p.z<homeZ?offsetZ+loop.north:roadZ
   const road=Math.abs(p.z-lane)<.75
   const entry=Math.abs(p.x-homeX)<1.35&&p.z>offsetZ+loop.north-1&&p.z<roadZ+1
   // At the bridge mouth a van can stop across the quay. Merely
   // reaching roadZ is not sufficient. Route past the crossing before
   // handing back to the straight lane, even while walking on the lane.
   const junction=!ride&&Math.abs(p.x-bridgeX)<7&&p.z>=roadZ-4&&p.z<roadZ+8
   // A vehicle can park on the chosen rejoin point after planning.
   // Invalidate the old leg before it sends the player back into the queue.
   if(junction!==!!quay||quay&&world.blocked(quay.x,quay.z,.28)){
     path=[];last=origin=search=null;blockedUntil=0
     quay=null
     if(junction){
       for(const dz of [0,-1,1,-2,2]){
         const x=bridgeX+9,z=roadZ+dz
         if(!world.blocked(x,z,.32)){quay={x,z};break}
       }
     }
   }
   if(!quay&&(ride||p.x<9||entry||road)){
     path.length=0;last=origin=search=null
     if(entry)return {x:homeX,z:homeZ}
     if(road&&lane<roadZ)return {x:homeX,z:lane}
     return homeTurn(p)
   }
   if(search&&Math.hypot(p.x-origin.x,p.z-origin.z)>2){
     origin=search=null
   }
   if(last&&time-last.time<.6&&Math.hypot(p.x-last.x,p.z-last.z)<.26&&Math.hypot(p.x-last.turn.x,p.z-last.turn.z)>.13)return last.turn
   begin()
   while(path.length&&Math.hypot(path.at(-1).x-p.x,path.at(-1).z-p.z)<.13)path.pop()
   if(path.length&&!clear(p,path.at(-1)))path=[]
   const resumed=!!search
   if(!search&&!path.length){
     if(time<blockedUntil&&origin&&Math.hypot(p.x-origin.x,p.z-origin.z)<.6)return false
     blockedUntil=0
     origin={x:p.x,z:p.z}
     search=access(origin,lane,quay)
   }
   if(search){
     const result=search.next()
     if(!result.done)return null
     search=null
     path=result.value
     if(!path.length){blockedUntil=time+1;last=null;return false}
     // A path found in one update already checked the segment. A resumed
     // search may have an outdated start point or a vehicle in its way.
     if(resumed&&!clear(p,path.at(-1))){path=[];origin=null;last=null;return null}
   }
   const turn=path.at(-1)
   last={x:p.x,z:p.z,turn,time}
   return turn
 }
}
const mix=(a,b,k)=>a+(b-a)*k
const ease=(t,a,b)=>{
 const f=Math.max(0,Math.min(1,(t-a)/(b-a)))
 return f*f*(3-2*f)
}
export function nightFrame(age){
 return {sit:ease(age,.18,.92),lift:ease(age,.81,1.53),lie:ease(age,.91,2.12),
   fade:ease(age,2.33,2.96)-ease(age,3.36,4.1),morning:age>=3.14,done:age>=4.1}
}
const labels={bed:'睡到次日 06:00 · 存档',desk:'坐下翻阅航海手记',shower:'花洒 · 洗头擦身',wc:'坐上马桶 · 冲水',
 catch:'鱼获墙 · 打开钓鱼图鉴',stove:'煮海鲜面 · 生命 +25',fridge:'喝冰水',trophy:'查看奖杯架',
 robe:'衣柜 · 换装 / 存取衣物',table:'餐桌 · 坐下喝茶 / 吃鲜橘',tea:'坐下泡茶 · 茶几',book:'书架取书 · 坐下看书'}
export function residence({state,world,move,hud,resetInput,advanceSky,shade,watch=text=>hud.toast(text),sound}){
 const p=state.player
 function arrive(){
   move(homeX+entry.x,homeZ+entry.z,entry.yaw)
   state.pitch=entry.pitch
   state.checkpoint='home'
 }
 function bedside(){
   // Vehicles parked beside the bed and other people still occupy their spots.
   const candidates=[wake,{x:bed.x,z:-1.62},{x:2.65,z:-1.53},{x:5.68,z:-3.06}]
   const q=candidates.find(({x,z})=>!world?.blocked(homeX+x,homeZ+z)&&
     (!state.contacts||state.contacts.free(homeX+x,homeZ+z)))??state.sleep??wake
   move(homeX+q.x,homeZ+q.z,wake.yaw)
   state.hp=state.stamina=100
   state.sprinting=state.exhausted=false
   state.shock=state.footSpeed=0
   state.checkpoint='home'
   state.pitch=.14
 }
 function site(){
   if(state.watching||state.ride||state.down||state.seat||state.boarding||state.sleep||state.fishing)return
   const x=p.x-homeX,z=p.z-homeZ
   if(p.deck)return onFlight(x,z)?'steps':atWindow(x,z)?'window':armorySite(x,z)?'vault':'loft'
   if(Math.abs(x-stair.x)<.78&&z>=stair.start&&z<2.07)return 'up'
   return siteAt(x,z)
 }
 function prompt(){
   if(state.ride||state.boarding||state.sleep)return
   const id=site()
   const rear=p.z<homeZ
   if(id==='window')return bay.window===1?'E 升窗 · 面海前跳出窗 · 0 超长海钓竿，按住开火抛竿':
     bay.lower?'海景窗降下中 · E 反向升窗':'E 降下整面海景窗 · 跳窗 / 二楼海钓'
   if(id==='vault')return 'E武器库 · 存取物品 / 更换武器'
   if(id==='loft')return '二楼武器库　·　枪墙存取　海景窗边 E 升降'
   if(id==='steps')return '楼梯　·　向上到武器库　向下回客厅'
   if(id==='up')return '↑ 二楼武器库　·　沿木梯上楼'
   if(id==='switch')return 'E'+(bay.lit?'关闭':'打开')+'室内灯　·　卧室在'+(rear?'北门进门左侧':'正门进门右后方')
   if(id==='tv'||id==='sofa')return 'E坐到沙发看电视'+(id==='tv'?' · 自动绕过茶几':'')
   if(id)return 'E'+labels[id]
   if(Math.abs(p.x-homeX)<6.72&&Math.abs(p.z-homeZ)<4.8)return '⌂ 恶搞之家　·　茶几泡茶　电视左侧取书　卧室可存档'
 }
 function use(instant=false){
   const id=site()
   if(!id)return false
   switch(id){
     case 'window':
       bay.lower=!bay.lower
       sound?.note?.(bay.lower?410:290,bay.lower?290:410,.18,.065,'triangle')
       break
     case 'vault':state.social.openVault();break
     case 'steps':case 'loft':case 'up':hud.toast(prompt());break
     case 'bed':{
       resetInput()
       state.social?.putAway()
       state.portrait=state.dancing=false
       state.footSpeed=0
       const x=p.x-homeX,z=p.z-homeZ
       const side=z<bed.z+bed.d/2+.24&&Math.abs(x-bed.x)>bed.w/2?Math.sign(x-bed.x):0
       state.sleep={age:0,sit:0,lie:0,lift:0,x,z,side,gun:state.gun,yaw:p.a}
       state.gun=state.kick=state.reload=0
       sound?.note(350,130,.36,.09,'noise')
       shade.hidden=false
       shade.style.opacity=0
       document.body.classList.add('sleeping')
       break
     }
     case 'switch':bay.lit=!bay.lit
       state.toggleUntil=state.time+.51
       sound?.note(1650,390,.066,.093,'noise')
       hud.toast(bay.lit?'室内灯已开':'室内灯已关');break
     case 'tea':case 'book':watch('',instant,id);break
     case 'sofa':case 'tv':{
       const open=world.stalls.filter(s=>!s.closed).length
       const games=state.hosts.filter(p=>available(p.game,state.climate.sky.hour)).length
       watch('营业 '+open+' 摊　·　小游戏 '+games+' 项',instant)
       break
     }
     case 'desk':watch('',instant,'book',id);break
     case 'table':watch('',instant,'tea',id);break
     case 'robe':case 'catch':case 'trophy':case 'stove':case 'fridge':case 'shower':case 'wc':
       watch('',instant,id,id);break
   }
   return true
 }
 function tick(dt){
   const s=state.sleep
   if(!s)return
   s.age+=dt
   const f=nightFrame(s.age)
   shade.style.opacity=f.fade
   if(!f.morning){
     const a=ease(s.age,.26,.87),k=ease(s.age,1.26,2.12)
     // Ease the pelvis onto the closest free edge before lifting both feet.
     // Keep shoes on the free side of the corner during the initial turn.
     const clear=ease(s.age,0,.14),align=ease(s.age,.04,.63)
     const x=s.side?mix(s.x+s.side*clear*.063,bed.x+s.side*.845,a):mix(s.x,bed.x,align)
     const z=s.side?mix(s.z,bed.z+.06,align):mix(s.z+clear*.064,bed.z+1.01,a)
     p.set(homeX+mix(x,bed.x,k),bay.y+.012,homeZ+mix(z,bed.z,k))
     const turn=Math.PI-s.side*Math.PI/2*(1-ease(s.age,1.24,1.97))
     p.a=turn+Math.atan2(Math.sin(s.yaw-turn),Math.cos(s.yaw-turn))*(1-ease(s.age,0,.45))
     s.sit=f.sit;s.lift=f.lift;s.lie=f.lie
   }else if(!s.woke){
     s.woke=true
     advanceSky(untilMorning(state.climate.seconds))
     state.ecology?.morning()
     bedside()
     s.saved=save()
     state.pack?.save()
     state.gun=s.gun
     resetInput()
   }
   if(f.done){
     state.sleep=null
     shade.hidden=true
     document.body.classList.remove('sleeping')
     resetInput()
     hud.toast('清晨 06:00　·　生命和体力已满　·　'+(s.saved?'已在住宅存档':'本机存储不可用，仅本次有效'))
   }
 }
 return {use,prompt,tick,bedside,arrive}
}
