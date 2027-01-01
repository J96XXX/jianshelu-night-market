// The collision owner stays at the accepted mount or safe exit. The rig
// travels in local space via the nearest clear side, outside the bumpers.
import {MathUtils} from 'three'
import {bikeRoute,straddle} from './assets/vehicles-weapons/ride.js'
const {smoothstep,lerp,clamp}=MathUtils
export const doorGap=1.24,standZ=.49
export function accessRoute(v,outside,blocked){
 const dx=outside.x-v.x,dz=outside.z-v.z,c=Math.cos(v.a),s=Math.sin(v.a)
 const x=c*dx+s*dz,z=c*dz-s*dx,p=v.model.profile
 // The commuter's original driver remains seated on the right. The
 // player must reach the left door on foot, never cross an occupied seat.
 const side=x>0&&!v.commuter?1:-1
 const clear=(u,w,r)=>!blocked||!blocked(v.x+c*u-s*w,v.z+s*u+c*w,r,v)
 const gate=side*doorGap
 const cross=v.commuter&&x>0
 const around=Math.abs(x)<p.W+.22&&Math.abs(z)>p.bumper
 function plan(end){
   const wrap=cross&&!around
   const bend=wrap||around?end*(p.L+.42):z
   const via=wrap?Math.max(doorGap,Math.min(x,doorGap+.4)):gate
   const approachLength=wrap||around?Math.hypot(via-x,bend-z):0
   const length=approachLength+Math.abs(via-gate)
   const run=length+Math.hypot(wrap||around?0:gate-x,standZ-bend)
   const route={x,z,px:x,pz:z,side,gate,bend,length,run,via,approachLength}
   if(blocked)for(let d=.09;d<run+.09;d+=.12){
     approach(route,Math.min(d,run))
     if(!clear(route.px,route.pz,.22))return null
   }
   return route
 }
 const end=z<0?-1:1
 const route=plan(end)||(cross&&!around?plan(-end):null)
 if(!route)return null
 if(blocked){
  // Also sample the panel as it swings through the adjacent space.
  if(!p.cart)for(let i=0;i<=5;i++){
   const a=.94*i/5
   for(const d of [.47,.91])if(!clear(side*(p.W+d*Math.sin(a)),p.hinge+d*Math.cos(a),.135))return null
  }
 }
 return route
}
function approach(q,d){
 if(d<q.approachLength){
  q.px=lerp(q.x,q.via,d/q.approachLength)
  q.pz=lerp(q.z,q.bend,d/q.approachLength)
 }else if(d<q.length){
  q.px=lerp(q.via,q.gate,(d-q.approachLength)/(q.length-q.approachLength))
  q.pz=q.bend
 }else{
  const t=(d-q.length)/Math.max(.001,q.run-q.length)
  q.px=lerp(q.length?q.gate:q.x,q.gate,t)
  q.pz=lerp(q.bend,standZ,t)
 }
}
export function finishBoarding(state){
 if(state.boarding?.door)state.boarding.door.rotation.y=0
 state.boarding=null
}
export function startBoarding(state,v,outside,enter,route,blocked){
 finishBoarding(state)
 if(!v.car){
  if(v.skate)return
  const path=bikeRoute(v,outside,blocked)
  if(path){state.boarding={...path,enter};advanceBoarding(state,0)}
  return
 }
 const q=route||accessRoute(v,outside)
 const door=q.side<0?v.model.door:v.model.passenger
 const walk=Math.max(0,(q.run-.55)/4.4)
 state.boarding={...q,v,enter,door,walk,duration:walk+.56+(q.side>0?.22:0),t:0}
 advanceBoarding(state,0)
}
export function advanceBoarding(state,dt){
 const step=state.boarding
 if(!step)return
 if((step.enter?state.ride!==step.v:state.ride)||state.down||state.seat||state.fishing){
  finishBoarding(state)
  return
 }
 step.t+=dt
 const elapsed=step.enter?step.t:step.duration-step.t
 if(step.bike){
  straddle(step,Math.max(0,elapsed))
  if(step.t>=step.duration)finishBoarding(state)
  return
 }
 const u=step.u=clamp((elapsed-step.walk)/.56,0,1)
 step.seated=smoothstep(u,.19,.82)
 // Fold the legs before lowering the pelvis. Reverse this on the way out.
 step.fold=smoothstep(u,.115,.58)
 if(!step.v.model.profile.cart)
  step.door.rotation.y=step.side*.94*smoothstep(u,.07,.36)*(1-smoothstep(u,.79,1))
 const progress=smoothstep(elapsed,0,step.walk+.11)
 const d=step.run*progress
 approach(step,d)
 if(step.walk){
  const sway=Math.sin(d*5.8)*Math.sin(Math.PI*progress)
  step.stride=sway*Math.sign(step.bend-standZ)
  step.cross=sway*step.side*(d<step.length?1:0)
 }
 const slide=smoothstep(u,.435,.845)
 step.px=lerp(step.px,step.side*.33,slide)
 step.pz=lerp(step.pz,.11,smoothstep(u,.38,.71))
 if(step.side>0)step.px-=.66*smoothstep(elapsed,step.walk+.47,step.duration)
 if(step.t>=step.duration)finishBoarding(state)
}
