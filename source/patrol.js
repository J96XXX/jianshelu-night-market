import {bindCast} from './voiceCast.js'
import {advanceReaction,checkVehicle,clearReaction,recover,bystanders} from './reactions.js'
import {phaseDelta,faceTravel} from './gait.js'
// Foot patrol and first aid on the pedestrian street. Vehicles wait in the harbor.
import * as T from 'three'
import {ringShape,ringMaterial} from './feedback.js'
import {makeActor} from './actors.js'
import {makeShadow} from './atmosphere.js'
import {abs,PI,clamp,height,distance} from './world.js'

const starsOf=score=>score>=76?3:score>=48?2:score>=20?1:0

export function createPatrol(scene,world,state,hud,sound,action){
 state.heat=0
 state.heatScore=0

 // Dedicated officers retain their own pursuit and fine handling.
 const officers=[]
 for(const [i,x,z,a] of [[0,-2.4,-22,1.2],[1,2.4,-112,-1.2]]){
  const actor=makeActor(11,'patrol')
  actor.root.scale.setScalar(1.03)
  scene.add(actor.root)
  const o={
   i,actor,x,z,angle:a,home:{x,z,angle:a},phase:0,speed:0,dir:i?1:-1,wait:0,stuck:0,
   shadow:makeShadow(scene,1.16,1.2),
   badge:new T.Mesh(ringShape(.42,.52,24),ringMaterial(0x4da6ff,.55))
  }
  o.badge.rotation.x=-PI/2
  o.badge.position.set(x,height(x,z)+.026,z)
  scene.add(o.badge)
  Object.assign(o,{post:true,job:'patrol',name:'巡逻员'})
  bindCast(o,11,'patrol')
  officers.push(o)
  world.extras?.push(o)
 }

 const healRingMat=ringMaterial(0x66ffc2,0)
 const healRing=new T.Mesh(ringShape(.6,1.15,32,true),healRingMat)
 healRing.rotation.x=-PI/2
 healRing.visible=false
 scene.add(healRing)
 const rescue={active:false,x:0,z:0,wait:0,ringLife:0}
 const rescueQueue=[]
 let interceptCool=0,warnCool=0,insideToast=false

 function addHeat(amount,reason=''){
  if(amount<=0)return
  const prev=state.heat
  state.heatScore=clamp((state.heatScore||0)+amount,0,100)
  state.heat=starsOf(state.heatScore)
  if(state.heat>prev){
   sound.alert?.(state.player)
   insideToast=false
   if(state.heat===1)hud.toast('★ 治安提醒：'+((reason||'请保持秩序')+'（可按 E 缴罚单或进店避风头）'))
   else if(state.heat===2)hud.toast('★★ 巡逻员已出动！可进店避开视线')
   else hud.toast('★★★ 全面巡逻拦截中！进店或远离巡逻员即可消星')
  }
 }

 function setHeat(stars){
  const s=clamp(Math.round(stars),0,3)
  const prev=state.heat
  state.heat=s
  state.heatScore=[0,26,56,84][s]
  if(s>prev)sound.note(1950,2450,.18,.18,'sine')
 }

 function clearHeat(msg){
  state.heat=0;state.heatScore=0
  if(msg)hud.toast(msg)
 }

 function notifyDown(p){
  if(!p||rescueQueue.some(q=>q.p===p))return
  rescueQueue.push({p,delay:1.4})
 }

 function nearOfficer(maxD=2.85){
  if(state.heat<=0||state.inside||state.ride)return null
  let best=null,bd=maxD
  for(const o of officers){
   const d=distance(state.player,o)
   if(!o.reaction&&d<bd&&world.clear(o,state.player)){bd=d;best=o}
  }
  return best
 }

 function tryPayFine(){
  const o=nearOfficer(2.9)
  if(!o)return false
  const fine=Math.min(state.money,15*state.heat)
  state.money-=fine
  if(state.journal)state.journal.cash.fines+=fine
  action.equip(0)
  clearHeat(fine>0?`已缴纳治安罚单 ¥${fine}，巡逻员放行`:'巡逻员口头劝阻后放行，热度清零')
  sound.note(720,1080,.2,.16,'sine')
  return true
 }

 function prompt(){
  const o=nearOfficer(2.9)
  if(!o)return ''
  const fine=Math.min(state.money,15*state.heat)
  return `E缴纳治安罚单 ¥${fine} · 平息热度`
 }

 function canMediate(o,d){
  return o!==d.p&&!o.reaction&&world.clear(o,state.player)&&(!d.p||world.clear(o,d.p))
 }
 function reverse(o,wait){
  o.dir=-o.dir
  o.wait=wait
  o.stuck=0
 }
 function update(dt,t){
  const player=state.player
  if(interceptCool>0)interceptCool=Math.max(0,interceptCool-dt)
  if(warnCool>0)warnCool=Math.max(0,warnCool-dt)

  // Heat decay: fast indoors inside any of the 61 shops, moderate outdoors when far
  if(state.heatScore>0){
   if(state.inside){
    state.heatScore=Math.max(0,state.heatScore-24*dt)
    if(!insideToast){insideToast=true;hud.toast('正在店内避开巡逻视线，治安热度快速消退…')}
    const ns=starsOf(state.heatScore)
    if(ns===0){clearHeat('躲进店铺避开巡逻视线，治安热度已消退');insideToast=false}
    else{state.heat=ns}
   }else{
    const nearAny=officers.some(o=>distance(player,o)<35)
    if(!nearAny){
     state.heatScore=Math.max(0,state.heatScore-5.5*dt)
     state.heat=starsOf(state.heatScore)
    }
   }
  }

  // Leave pursuit and fine handling in charge whenever there is heat.
  const dispute=state.dispute
  const urgent=dispute?.stage==='shove'
  let mediator
  if(dispute&&dispute.age>(urgent?.55:2.6)){
   // Cache the dispatch decision, never the final line of sight.
   if(dispute.age>=(dispute.nextDispatch||0)){
     dispute.nextDispatch=dispute.age+.22
     let range=18
     dispute.officer=null
     for(const o of officers){
       const d=distance(player,o)
       if(d>range||!canMediate(o,dispute))continue
       dispute.officer=o;range=d
     }
   }
   mediator=dispute.officer
   // A clear sightline can still contain a parked vehicle. Give every
   // case a deadline, including the last few centimetres of approach.
   if(dispute.age>(urgent?5.3:8.2)){
     const local=mediator&&!state.heat&&distance(mediator,player)<=3.1&&canMediate(mediator,dispute)
     state.contacts.mediate(local?mediator:null)
     mediator=null
   }
  }
  // Update patrol officers
  for(const o of officers){
   checkVehicle(o,state)
   if(o.talking)o.talking=Math.max(0,o.talking-dt)
   const reaction=advanceReaction(o,state,dt,world.blocked)
   const dx=player.x-o.x,dz=player.z-o.z,d=Math.hypot(dx,dz)
   o.actor.root.visible=o.shadow.visible=abs(dz)<46
   o.badge.visible=o.actor.root.visible&&(state.heat>0||o===mediator)
   let mx=0,mz=0,spd=0,heading=o.angle,walking=false
   if(reaction)heading=reaction.heading
   else if(state.heat>0&&!state.inside&&!state.down&&d<42){
    const targetDist=state.heat>=2?1.2:2.3
    if(d>targetDist){
     spd=state.heat>=2?3.4:2.55
     mx=(dx/d)*spd;mz=(dz/d)*spd
     heading=Math.atan2(-dx,-dz)
    }else heading=Math.atan2(-dx,-dz)
    if(state.heat>=2&&!state.ride&&d<1.35&&interceptCool<=0&&world.clear(o,player)){
     interceptCool=3.0
     const fine=Math.min(state.money,20)
     state.money-=fine
     if(state.journal)state.journal.cash.fines+=fine
     action.equip(0)
     clearHeat(fine>0?`已被治安巡逻员劝阻调解（−¥${fine}），热度清零`:'已被治安巡逻员劝阻，热度清零')
    }else if(state.heat===1&&d<2.6&&warnCool<=0&&world.clear(o,player)){
     warnCool=6
     hud.toast('巡逻员提醒：请收起装备，按 E 可缴罚单平息热度')
    }
   }else if(o===mediator||o.focus||o.talking>0){
    heading=Math.atan2(-dx,-dz)
    if(o===mediator){
     if(d>2.5){
       spd=urgent?3.6:2.65
       mx=dx/d*spd;mz=dz/d*spd
     }else if(dispute.age>(urgent?1.35:3.8)&&!state.heat&&canMediate(o,dispute))state.contacts.mediate(o)
    }
   }else{
    // Walk the open aisle between the counters. Pause to look across
    // the street at each end and give way before touching the player.
    const hx=Math.sign(o.home.x)*.72-o.x,hz=o.home.z+o.dir*13-o.z,hd=Math.hypot(hx,hz)
    if(o.wait>0){o.wait-=dt;heading=o.home.angle}
    else if(hd<.12)reverse(o,1.7)
    else if(d<.96&&dx*hx+dz*hz>0)reverse(o,.65)
    else{
     walking=true
     spd=1.32;mx=hx/hd*spd;mz=hz/hd*spd
     heading=Math.atan2(-hx,-hz)
    }
   }
   const startX=o.x,startZ=o.z
   if(spd){
    const nx=o.x+mx*dt,nz=o.z+mz*dt
    if(!world.blocked(nx,o.z,.2))o.x=nx
    if(!world.blocked(o.x,nz,.2))o.z=nz
   }
   spd=dt?Math.hypot(o.x-startX,o.z-startZ)/dt:0
   o.stuck=walking&&spd<.25?o.stuck+dt:0
   if(o.stuck>.65)reverse(o,.4)
   if(reaction)spd=reaction.speed
   else if(o.nudge)spd=Math.max(spd,Math.min(2.75,o.nudge/dt))
   o.nudge=0
   o.phase+=phaseDelta(dt,spd,o.actor.root.scale.x)
   o.angle=faceTravel(o.actor,o.angle,heading,dt)
   const ground=height(o.x,o.z)
   o.actor.root.position.set(o.x,ground,o.z)
   o.actor.root.rotation.y=o.angle
   if(!o.actor.root.visible)continue
   o.shadow.position.set(o.x,ground+.01,o.z)
   o.badge.position.set(o.x,ground+.026,o.z)
   if(!reaction&&d>15&&t<(o.nextPose||0))continue
   o.nextPose=t+1/15
   o.actor.pose(t,o.phase,spd,false,0,false,0,0,0,{reaction,bump:o.bump})
   if(!reaction)o.actor.perform(t,o.phase,spd,{i:o.i+90,talk:o.talking>0||state.heat===1&&d<3.2,alert:state.heat>=2})
   o.actor.setHeadLod?.(abs(dz)<20)
   if(o.badge.visible){
    o.badge.material.color.setHex(Math.sin(t*10)>0?0xff4d4d:0x4da6ff)
   }
  }

  // Queue the next call even while first aid is in progress. The effect and
  // recovery radius follow the fallen person, independent of the parked vans.
  for(let i=rescueQueue.length-1;i>=0;i--){
   const call=rescueQueue[i]
   call.delay-=dt
   if(call.p.down<=0&&!call.p.reaction?.impact?.knock){rescueQueue.splice(i,1);continue}
   if(call.delay>0||rescue.active)continue
   rescueQueue.splice(i,1)
   Object.assign(rescue,{active:true,x:call.p.x,z:call.p.z,wait:1.15,ringLife:1.15})
   healRing.position.set(rescue.x,height(rescue.x,rescue.z)+.04,rescue.z)
   healRing.visible=true
   sound.noteAt?.(rescue.x,1.2,rescue.z,660,1040,.35,.22,'sine')
   hud.toast('夜市急救员正在现场救助…')
  }
  if(rescue.active){
   rescue.wait-=dt
   const k=1-Math.max(0,rescue.wait)/rescue.ringLife
   healRing.scale.setScalar(.6+k*5.2)
   healRingMat.opacity=(1-k)*.66
   if(rescue.wait<=0){
    let revived=0
    for(const q of bystanders(world)){
     if(q.down>0&&distance(q,rescue)<9.5){
      if(q.reaction)recover(q)
      else{q.down=0;q.stun=0;q.fear=1.1}
      q.hurt=0;revived++
     }
    }
    if(revived)hud.toast('急救员唤醒了 '+revived+' 位倒地街坊')
    rescue.active=healRing.visible=false
   }
  }
 }

 function reset(){
  rescueQueue.length=0
  rescue.active=healRing.visible=false
  clearHeat()
  interceptCool=warnCool=0
  insideToast=false
  for(const o of officers){
   clearReaction(o)
   Object.assign(o,o.home,{dir:o.i?1:-1,wait:0,stuck:0,talking:0})
  }
 }

 return {
  officers,rescue,
  addHeat,setHeat,clearHeat,notifyDown,nearOfficer,tryPayFine,prompt,update,reset
 }
}
