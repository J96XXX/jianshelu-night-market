import {vehicleGap,contactRadius,injurySpeed,vehicleHit} from './contacts.js'
// Timers belong to the simulation, independently of the distance-based pose budget.
const {cos,sin,hypot,abs,min,max,atan2}=Math
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z)
export function *bystanders(world){
 for(const p of world.people)if(!p.offDuty&&!p.gameOnly)yield p
 if(world.extras)yield* world.extras
}
function enter(p,kind,duration,impact=null){
 p.social=p.swing=p.anger=p.fear=0
 p.ecoActive=false
 p.reaction={kind,age:0,duration,impact}
 p.mode=kind
 if(kind==='flee')p.fear=duration
 return p.reaction
}
export function clearReaction(p){
 p.reaction=null
 p.stun=p.down=p.fear=0
 p.mode='idle'
}
function fall(p,h){
 enter(p,'fall',h.drop,h)
 p.stun=0
 p.down=h.drop+h.hold+h.rise
}
export function impactPerson(p,source,knock,speed=0){
 if(p.down||p.reaction?.impact?.knock)return false
 const dx=p.x-source.x,dz=p.z-source.z
 const length=hypot(dx,dz)
 const x=length>.01?dx/length:sin(source.a||0),z=length>.01?dz/length:-cos(source.a||0)
 const back=x*sin(p.angle)+z*cos(p.angle),side=x*cos(p.angle)-z*sin(p.angle)
 const fast=speed>=5
 const h={x,z,knock,fast,side:side<0?-1:1,
  pose:abs(back)<.6?'side':back>0?'back':'front',
  drop:fast?.38:.58,hold:fast?1.88:speed?.63:1.22,rise:1.65,
  swing:0,bounce:0,omega:fast?min(13,speed):0,vertical:fast?1.7:0,
  roll:0,rollTime:fast?max(.66,min(1,8/speed)):0,
  force:fast?min(9,speed*.62):speed?2.2:1.45}
 if(fast)fall(p,h)
 else{
  p.stun=speed?.55:knock?.61:.93
  enter(p,'stagger',p.stun,h)
 }
 return true
}
export function threaten(p){
 const k=p.reaction?.kind
 if(p.down||p.stun||p.mode==='flee'||k&&k!=='cower')return
 if(k==='cower')p.reaction.age=0
 else enter(p,'cower',.68)
 return p
}

// One witness calls per incident. A second burst can't keep resetting the call.
export function startle(world,state,origin,victim=null,shot=false){
 let caller=null,nearest=Infinity,visitor
 for(const p of bystanders(world)){
  if(p===victim||p.down||p.stun||p.reaction&&p.mode!=='cower')continue
  const d=distance(p,origin)
  if(d>(shot?17:7))continue
  if(d>3&&d<nearest&&world.clear(origin,p)){
   caller=p
   nearest=d
  }
  if(p.reaction?.kind==='cower')state.dialogue?.stop?.('surrender',p)
  if(p.fixed||p.post||p.i%3===1)enter(p,'duck',.8+.16*(p.i%4))
  else enter(p,'flee',3.1+.3*(p.i%4))
  if(p.job==='pier'&&p.i===4)visitor=p
 }
 if(caller&&state.time>=(state.nextReport??0)){
  enter(caller,'call_police',1.18)
  state.nextReport=state.time+5
  state.dialogue?.report?.(caller)
 }else if(visitor&&visitor!==caller)state.dialogue?.startled(visitor)
}
export function checkVehicle(p,state){
 const v=state.ride
 // Pedestrians can also step into the side of a moving vehicle between
 // solver steps. Keep side contact, but ignore a departing rounded end.
 if(!v||v.skate||p.down||p.stun||abs(v.speed)<injurySpeed)return
 const dx=state.player.x-p.x,dz=state.player.z-p.z
 if(abs(dx)>2.4||abs(dz)>2.4)return
 const along=dx*sin(v.a)-dz*cos(v.a)
 if(along*Math.sign(v.speed)>(v.model?.profile?.bumper??(v.car?.91:.55)))return
 if(vehicleGap(v,p.x,p.z,state.player.x,state.player.z)<contactRadius(v)**2){
  vehicleHit(p,state,v)
 }
}
export function recover(p){
 const r=p.reaction
 if(r?.kind==='ground'){
  // A second rescue can arrive mid-roll. Finish the turn before bracing.
  if(r.impact?.vehicle&&r.age<r.impact.rollTime)r.duration=r.impact.rollTime+.01
  else r.age=r.duration
 }
}
function next(p,state,r){
 const h=r.impact
 switch(r.kind){
  case 'stagger':
   p.stun=0
   if(h.knock)return fall(p,h)
   if(p.brave){clearReaction(p);p.anger=8;return}
   break
  case 'fall':
   if(h.fast){h.vertical=1.21;h.omega*=-.36}
   enter(p,'ground',h.hold,h);return
  case 'ground':enter(p,'rise',h.rise,h);return
  case 'rise':p.down=0;p.cool=2;p.insults=0;break
  case 'call_police':state.patrol?.addHeat(9,'街坊目击报警');break
  case 'flee':clearReaction(p);return
 }
 if(p.courier||p.post||p.job==='cook'||p.job==='story'){
  if(r.kind==='duck')clearReaction(p)
  else enter(p,'duck',1.45)
 }else enter(p,'flee',3.3)
 // Only a natural release may carry the same line into flight or cover.
 if(r.kind==='cower')r.retreat=p.reaction
}
// The driver can brake and dismount over a fallen pedestrian. At the
// end of the hold, find a short clear way out and crawl along it.
// The original car is the only obstacle the grounded actor may cross.
function slideClear(p,h,dt,blocked){
 const v=h.vehicle,r=contactRadius(v)
 if(!(vehicleGap(v,p.x,p.z)<r*r))return false
 // Keep waiting under a parked vehicle if every route is obstructed.
 // Moving the vehicle away releases the casualty on the very next step.
 if(h.retryExit>0){h.retryExit-=dt;return true}
 if(!h.exit){
  let best=2.6
  for(let i=0;i<8;i++){
   const a=v.a+i*Math.PI/4,x=cos(a),z=sin(a)
   for(let d=.09;d<best;d+=.09){
    const u=p.x+x*d,w=p.z+z*d
    if(blocked(u,w,.18,v))break
    if(vehicleGap(v,u,w)>=(r+.02)**2){
     h.exit={x,z,left:d}
     best=d;break
    }
   }
  }
 }
 const q=h.exit
 if(!q){h.retryExit=.18;return true}
 const step=min(q.left,dt*1.85),x=p.x+step*q.x,z=p.z+step*q.z
 if(q.left<=0||blocked(x,z,.18,v)){
  h.exit=null
  h.retryExit=.12
  return true
 }
 p.x=x;p.z=z;q.left-=step
 return true
}
// Integrate recoil, short steps and escape against the same obstacle map as walking.
export function advanceReaction(p,state,dt,blocked){
 let r=p.reaction
 if(!r)return
 r.age+=dt
 while(r.age>=r.duration){
  if(r.kind==='ground'&&r.impact.vehicle&&slideClear(p,r.impact,dt,blocked)){
   r.age=r.duration
   return r
  }
  const extra=r.age-r.duration
  next(p,state,r)
  r=p.reaction
  if(!r)return
  r.age=extra
 }
 const h=r.impact,u=r.age/r.duration
 // A limited, damped joint with an impact impulse, then gravity and a
 // low-restitution pavement contact. Integrate in the physics step, never in LOD.
 if(h?.fast){
  let left=dt
  while(left>0){
   const step=min(left,1/100)
   h.omega-=(h.swing*69+h.omega*8)*step
   h.swing=max(-.65,min(.85,h.swing+h.omega*step))
   h.vertical-=9.81*step
   h.bounce=max(0,h.bounce+h.vertical*step)
   if(!h.bounce)h.vertical=h.vertical<-.52&&r.kind==='ground'?-h.vertical*.21:0
   left-=step
  }
 }
 const dx=p.x-state.player.x,dz=p.z-state.player.z,d=hypot(dx,dz)||1
 let vx=0,vz=0,heading=p.angle,steps=false
 if(r.kind==='stagger'||r.kind==='fall'){
  const stagger=r.kind==='stagger'
  const force=h.force*(stagger?(.24+.76*sin(u*Math.PI*2.4)**2)*(1-.55*u):h.fast?1-.8*u:.46*(1-u)**2)
  vx=h.x*force;vz=h.z*force;steps=stagger
  if(stagger)p.stun=r.duration-r.age
 }else if(r.kind==='ground'&&h.fast&&dt>0&&abs(h.roll)<2*Math.PI){
  // Roll about the fallen body's long axis. The centre travels one
  // circumference as angular velocity decays to zero on the pavement.
  const t=min(1,r.age/h.rollTime)
  const a=p.angle+(h.pose==='side'?h.side*Math.PI/2:h.pose==='front'?Math.PI:0)
  const roll=h.side*2*Math.PI*t*(2-t)
  const speed=(roll-h.roll)*.16/dt
  vx=-cos(a)*speed;vz=sin(a)*speed
  h.roll=roll
 }else if(r.kind==='flee'){
  const speed=3.9*min(1,r.age*5,(r.duration-r.age)*3)
  // Hold a clear tangent through a corner. The lookahead is independent
  // of acceleration, so the first slow step cannot select a dead end.
  const x=dx/d||(!dz?(p.i%2?1:-1):0),z=dz/d
  let u=x,w=z
  if(r.until>r.age){u=r.u;w=r.w}
  if(blocked(p.x+u*.53,p.z+w*.53,.19)){
   const side=p.i%2?1:-1
   for(const turn of [side,-side,2]){
    u=turn===2?-x:-z*turn
    w=turn===2?-z:x*turn
    if(!blocked(p.x+u*.53,p.z+w*.53,.19)){
     r.u=u;r.w=w;r.until=r.age+.32
     break
    }
    u=w=0
   }
  }
  vx=u*speed;vz=w*speed
  if(vx||vz)heading=atan2(-vx,-vz)
  steps=true
 }else if(!h)heading=atan2(dx,dz)
 if(h&&r.kind!=='stagger')p.down=r.duration-r.age+(r.kind==='rise'?0:h.rise)+(r.kind==='fall'?h.hold:0)
 // The striking vehicle can pass over the falling body. All walls,
 // scene props and other vehicles still stop its displacement.
 const x=p.x,z=p.z,ignore=h?.vehicle
 // Quay animations can advance a full rendered frame in one update.
 const stepsNeeded=h||steps?max(1,Math.ceil(max(abs(vx),abs(vz))*dt/.12)):1
 const sx=vx*dt/stepsNeeded,sz=vz*dt/stepsNeeded
 for(let i=0;i<stepsNeeded;i++){
  if(sx&&!blocked(p.x+sx,p.z,.18,ignore))p.x+=sx
  if(sz&&!blocked(p.x,p.z+sz,.18,ignore))p.z+=sz
 }
 r.speed=steps&&dt?hypot(p.x-x,p.z-z)/dt:0
 r.heading=heading
 return r
}
