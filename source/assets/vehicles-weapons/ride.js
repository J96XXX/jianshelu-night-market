import {MathUtils} from 'three'
const {lerp,smoothstep}=MathUtils
const {sin,cos,hypot,PI}=Math

// Parked bikes can move to a free bay on mount. Plan in the accepted bay's
// frame, never move the collider or sweep a rider through a blocked aisle.
export function bikeRoute(v,outside,blocked){
 const dx=outside.x-v.x,dz=outside.z-v.z,c=cos(v.a),s=sin(v.a)
 const x=c*dx+s*dz,z=c*dz-s*dx
 for(const side of [x>0?1:-1,x>0?-1:1]){
  const gate=side*.54
  const bend=Math.abs(z)>.84&&Math.abs(x)<.5?z:.09
  const length=hypot(gate-x,bend-z),run=length+Math.abs(.09-bend)
  const walk=Math.max(.1,run/3.5)
  const step={v,bike:true,x,z,side,gate,bend,length,run,walk,duration:walk+.48,t:0}
  if(!blocked)return step
  let clear=true
  for(let d=0;d<=run+.65;d+=.09){
   approach(step,Math.min(run,d))
   const u=d<run?step.px:side*Math.max(0,.54+run-d)
   if(blocked(v.x+c*u-s*step.pz,v.z+s*u+c*step.pz,.19,v)){clear=false;break}
  }
  if(clear)return step
 }
}
function approach(q,d){
 const k=q.length?Math.min(1,d/q.length):1
 q.px=lerp(q.x,q.gate,k)
 q.pz=lerp(q.z,q.bend,k)+Math.sign(.09-q.bend)*Math.max(0,d-q.length)
}
export function straddle(q,elapsed){
 const d=q.run*smoothstep(elapsed,0,q.walk)
 approach(q,d)
 const u=(elapsed-q.walk)/.48
 q.stride=sin(d*5.8)*sin(PI*Math.min(1,elapsed/q.walk))*Math.sign(q.z-.09)
 q.fold=0
 q.seated=smoothstep(u,.22,.92)
 q.swing=sin(PI*smoothstep(u,.015,.92))**2
 q.px*=1-smoothstep(u,.24,.86)
 q.grab=smoothstep(u,-.1,.53)
}

// Handle centres after turning around the fork, or around the inclined
// steering column. The wrist sits just behind the rim, towards the driver.
export function rideHands(reach,l,ride,step,weight){
 const s=l.s,turn=ride.steer||0
 if(!ride.car){
  const a=ride.model.steering?.rotation.y||0,c=cos(a),t=sin(a)
  const x=.32*s*c+.175*t,z=-.595+.175*c-.32*s*t
  const dx=step&&!step.enter?-step.x:0,dz=step&&!step.enter?-step.z:0
  reach(l,x-.015*s+dx,1.056,z+.057+dz,weight*(step?step.grab:1))
 }else{
  const p=ride.model.profile,a=-.68*turn
  if(!p)return
  const x=s*.141*cos(a)-.046*sin(a),y=s*.141*sin(a)+.046*cos(a)
  const dx=step&&!step.enter?-step.x:0,dz=step&&!step.enter?-step.z:0
  const ready=step?smoothstep(step.seated,.55,1)*smoothstep(-step.px,-.07,.33):1
  reach(l,dx-.33+x,.79+(p.lift||0)+y*cos(.37),dz-.352-y*sin(.37),weight*ready)
  if(step&&!p.cart&&step.side===-s){
   const a=step.door.rotation.y
   const latch=smoothstep(step.u,0,.094)*(1-smoothstep(step.u,.19,.35))
   reach(l,dx+step.side*(p.W+.07)+.746*sin(a),(p.B??(.82+(p.lift||0)))-.065,dz+p.hinge+.746*cos(a),weight*latch)
  }
 }
}
