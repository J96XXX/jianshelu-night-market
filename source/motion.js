import {decodeBytes} from './bytes.js'
// Quaternius Universal Animation Library Standard (CC0). Offline poses are
// in this game's bone space. Game physics, not the clip, owns world motion.
import * as T from 'three'
import source from './cycles.js'
import {gait} from './gait.js'
// Only procedural actors use these clips. Keep their data and scratch
// rotations out of the Rocketbox build, and share them across sample actors.
let cache
function animationLibrary(){
 const clips={}
 for(const [name,[duration,b64]] of Object.entries(source)){
  const src=new Int16Array(decodeBytes(b64).buffer)
  const values=Float32Array.from(src,x=>x/32766)
  clips[name]={duration,values,count:values.length/46}
 }
 return {clips,rot:new T.Quaternion(),a:new T.Quaternion(),b:new T.Quaternion()}
}
const unit=x=>Math.min(1,Math.max(0,x))

export function motionRig(actor,hips,spine,parts){
 const {clips,rot,a,b}=cache??=animationLibrary()
 const {pose,head}=actor
 const baseY=hips.position.y
 const locomote=gait(actor,hips,spine,parts,baseY)
 let last=0,talk=0,dance=0,prevDance=0,punch=-5,side=0,lastKick=0
 actor.pose=(...args)=>{
   // Clear the twist components on switching back to a vehicle, prop or fall pose.
   for(const part of parts)part.quaternion.identity()
   head.quaternion.identity()
   hips.quaternion.identity()
   hips.position.x=0
   if(spine)spine.quaternion.identity()
   pose(...args)
 }
 function apply(clip,t,weight,upperOnly=false,legsOnly=false){
   if(weight<=.0001)return
   const {values:v,count}=clip
   const f=unit(t)*(count-1),j=Math.floor(f),k=Math.min(count-1,j+1),u=f-j
   const x=j*46,y=k*46
   if(!upperOnly){
     const sway=v[x]+u*(v[y]-v[x])
     const lift=v[x+1]+u*(v[y+1]-v[x+1])
     hips.position.x+=(sway-hips.position.x)*weight
     hips.position.y+=(baseY+lift-hips.position.y)*weight
   }
   for(let i=legsOnly?5:0;i<(upperOnly?5:11);i++){
     const offset=2+i*4
     a.fromArray(v,x+offset);b.fromArray(v,y+offset)
     a.slerp(b,u).normalize()
     parts[i].quaternion.slerp(a,weight)
   }
 }
 actor.perform=(t,phase,speed,p)=>{
   const dt=last?Math.min(.09,Math.max(0,t-last)):.016
   last=t
   if(p.ride||p.fall>0||p.jump>.01){punch=-5;talk=dance=0;return}
   const npc=p.i!==undefined
   const seed=npc?p.i*.379:0
   const fade=(x,y,rate)=>x+(y-x)*(1-Math.exp(-dt*rate))
   if(p.sit){
     punch=-5;dance=0
     talk=fade(talk,p.talk&&!p.alert?1:0,8)
     const sit=clips.Sitting_Idle_Loop
     if(sit)apply(sit,((t+seed)/sit.duration)%1,1,!!p.carrying,false)
     if(talk>.02&&clips.Sitting_Talking_Loop&&!p.carrying){
       apply(clips.Sitting_Talking_Loop,((t+seed)/clips.Sitting_Talking_Loop.duration)%1,talk*.85,true,false)
     }
     if(!p.carrying){
       rot.copy(parts[0].quaternion).invert()
       head.quaternion.identity().slerp(rot,.7)
       head.rotation.y+=.045*Math.sin(t*1.4+seed)
     }
     return
   }
   if(!p.gun&&p.kick>.025&&p.kick>lastKick+.015&&(t-punch)>.32){punch=t;side=1-side}
   lastKick=p.kick||0
   talk=fade(talk,p.talk&&speed<.15&&!p.alert?1:0,9)
   dance=fade(dance,p.dance>=0?1:0,10)
   if(p.dance>=0)prevDance=p.dance
   else prevDance+=dt
   const armed=!!p.gun||p.alert
   locomote(t,dt,phase,speed,seed,armed)
   if(talk>.001)apply(clips.Idle_Talking_Loop,((t+seed)/clips.Idle_Talking_Loop.duration)%1,talk,true)
   if(p.serve>=0&&p.serve<1.6&&!p.alert)apply(clips.Interact,p.serve/1.6,Math.min(1,p.serve*7,(1.6-p.serve)*3),true)
   if(dance>.001)apply(clips.Dance_Loop,(prevDance/clips.Dance_Loop.duration)%1,dance)
   if(!p.gun){
     const f=(t-punch)/.39
     if(f>=0&&f<=1)apply(side?clips.Punch_Cross:clips.Punch_Jab,f,unit(f*6)*unit((1-f)*3.2),true)
     if(p.shock>0||p.stun>0){
       const hit=1-unit(npc?p.stun/.46:p.shock/.4)
       apply(npc&&p.i%2?clips.Hit_Head:clips.Hit_Chest,hit,Math.sin(Math.PI*hit)*.86,true)
     }
   }
   if(!armed&&(dance>.001||talk>.001)){
     // Keep the gaze oriented along travel while the thorax turns.
     rot.copy(parts[0].quaternion).invert()
     head.quaternion.slerp(rot,.75*Math.max(talk,dance))
     head.rotation.y+=.044*Math.sin(t*1.92+seed)*Math.max(talk,dance)
   }
 }
 return actor
}
