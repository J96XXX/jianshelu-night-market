// Arcade single-track model. Heading increases clockwise, slip is body
// heading minus velocity heading. Angles are radians, distances are metres.
const {abs,atan,exp,max,min,sign,tan}=Math
const clamp=(n,lo,hi)=>max(lo,min(n,hi))
const mix=(x,y,rate,dt)=>x+(y-x)*(1-exp(-rate*dt))
export const driveTune={
 reverse:4.5,shift:.14,fade:.32,highSpeed:7,lock:.69,
 peak:.14,slide:.43,rearLock:.115,driftEntry:6,slipLimit:.87,
 qualify:.19,bank:.075,minDistance:2.4,cooldown:3
}
const tune=driveTune

export function resetDrive(v,repair=false){
 v.bikeLean=v.slip=v.rack=v.yawRate=v.bodyPitch=v.bodyRoll=v.bump=v.sway=0
 v.skidAt=v.shiftTime=v.impactDelay=v.driftDistance=v.driftPoints=v.driftLock=0
 v.breakaway=v.counter=v.shifting=false
 if(repair)v.damage=0
}
// Normalized lateral capacity. Peak grip on the linear part, progressive
// breakaway above the peak, finite friction even with the back stepped out.
export function grip(angle){
 const x=max(0,abs(angle)-tune.peak)/.24
 return tune.slide+(1-tune.slide)/(1+x*x)
}
export function wheelAngle(rack,axle,halfTrack,side){
 const t=tan(rack)
 return atan(axle*t/(axle-side*halfTrack*t))
}
export function rackAngle(v,speed){
 const axle=2*v.model.profile.A
 // Calibrate at town speeds with each car's existing yaw gain.
 const curvature=(v.turnRate||.38)*min(1,3/max(.01,speed))/
    (1+.048*max(0,speed-tune.highSpeed))
 return atan(v.steer*min(tan(tune.lock),axle*curvature))
}
function longitudinal(v,throttle,hand,dt){
 const speed=abs(v.speed),direction=sign(v.speed)
 const top=v.maxSpeed||(v.car?15:10.8),braking=v.speed*throttle<0
 v.shiftTime=max(0,(v.shiftTime||0)-dt)
 // Only forward drive abandons a pending reverse shift. A partial
 // analog pedal fluctuation while holding the brake cannot skip the latch.
 if(throttle>0&&!hand)v.shiftTime=0
 if(braking||hand||!throttle||v.shiftTime){
   const stop=v.brake||(hand?16:13)
   const force=hand?(v.breakaway?stop*(throttle>0?.19:.39):stop):braking?stop*abs(throttle):2.1
   v.speed=direction*max(0,speed-dt*force)||0
   if(!v.speed&&(hand||direction>0&&throttle<0))v.shiftTime=tune.shift
 }else{
   const rpm=clamp((speed/top-.56)/.44,0,1)
   const torque=throttle<0?.84:1-tune.fade*rpm*rpm
   const health=1-(v.damage||0)*.16
   v.speed=clamp(v.speed+throttle*(v.accel||(v.car?6.1:4.8))*health*torque*dt,-tune.reverse,top)
 }
}
export function steerDrive(v,throttle,steer,hand,dt){
 if(v.slip==null)resetDrive(v)
 // Keep full-lock parking authority. Give small analog corrections more
 // travel at speed and recover promptly on release or countersteer.
 const fast=clamp((abs(v.speed)-3)/10,0,1)
 const raw=clamp(Number.isFinite(steer)?steer:0,-1,1)
 const input=raw*(1-fast*.34*(1-abs(raw)))
 throttle=Number.isFinite(throttle)?clamp(throttle,-1,1):0
 const returning=input*v.steer<=0||abs(input)<abs(v.steer)
 const drifting=v.car&&(hand||v.breakaway||abs(v.slip)>.07)
 v.steer=mix(v.steer||0,input,drifting?9:returning?12:10-fast*2,dt)
 if(!input&&abs(v.steer)<.0002)v.steer=0
 v.breakaway=!!(v.car&&hand&&throttle>=0&&v.speed>(v.breakaway?3.8:tune.driftEntry)&&
                  (abs(v.steer)>.15||abs(v.slip)>.16))
 longitudinal(v,throttle,hand,dt)
 v.shifting=!!(v.shiftTime&&!hand&&throttle<0)
 const speed=abs(v.speed)
 if(!v.car){
   v.yawRate=v.steer*clamp(v.speed,-3,3)*.62/(1+.055*max(0,speed-5))
   v.rack=.43*v.steer/(1+.13*max(0,speed-3))
   const lean=clamp(-v.speed*v.yawRate*.014,-.19,.19)
   v.bikeLean=mix(v.bikeLean,lean,hand?13:9,dt)
   return v.a+v.yawRate*dt
 }
 const axle=2*v.model.profile.A
 v.rack=rackAngle(v,speed)
 const desired=v.speed*tan(v.rack)/axle
 // Lateral acceleration demand maps to effective front tyre slip.
 // The rubber saturates in a fast bend before yaw becomes unstable.
 const front=grip(desired*speed*.014)
 v.counter=v.slip*input<0&&abs(v.slip)>.08
 const yaw=desired*front*(v.breakaway?1.46:1)
 const rear=grip(v.slip)*(v.breakaway?tune.rearLock:1)
 const recovery=v.counter?12:0
 // Low-speed parking uses the kinematic solution. Blend velocity lag in
 // above walking speed, preserving momentum while the rear axle slides.
 const lag=clamp((v.speed-3)/4,0,1)
 const loss=rear*16+recovery+(1-lag)*18
 const decay=exp(-loss*dt)
 v.slip=clamp(v.slip*decay+yaw*lag*(1-decay)/loss,-tune.slipLimit,tune.slipLimit)
 if(speed<.3||abs(v.slip)<.00001)v.slip=0
 v.yawRate=yaw
 return v.a+yaw*dt
}
// A glancing blow loses only the normal component. On a hard stop
// the solver has rejected the pose. Rebound is checked NEXT step.
export function collisionResponse(v,incoming,normalSpeed,side,hard){
 v.slip*=hard?0:.46
 v.breakaway=false
 v.driftDistance=0
 if(normalSpeed<2.3||v.impactDelay>0)return
 v.impactDelay=.32
 v.damage=min(1,(v.damage||0)+max(0,normalSpeed-3)*.024)
 v.bump=-sign(incoming)*min(.038,normalSpeed*.0034)
 v.sway=clamp(side,-1,1)*min(.034,normalSpeed*.004)
 if(hard&&normalSpeed>5.5)v.speed=-sign(incoming)*min(1.65,normalSpeed*.115)
}
export function settleDrive(v,previous,travel,hand,dt){
 v.impactDelay=max(0,v.impactDelay-dt)
 v.driftLock=max(0,v.driftLock-dt)
 v.damage=max(0,(v.damage||0)-(v.impactDelay?0:dt*.009))
 const accel=clamp((v.speed-previous)/max(dt,.0001),-16,12)
 v.bodyPitch=mix(v.bodyPitch,.00135*accel+v.bump,17,dt)
 v.bodyRoll=mix(v.bodyRoll,clamp(v.speed*v.yawRate*.0022,-.032,.032)+v.sway,10,dt)
 v.bump*=exp(-9*dt)
 v.sway*=exp(-10*dt)
 const angle=abs(v.slip)
 if(v.impactDelay||v.speed<3||v.driftLock)v.driftDistance=0
 else if(angle>=tune.qualify&&(v.breakaway||v.driftDistance>0))
   v.driftDistance+=travel*(1+angle)
 else if(!hand&&angle<tune.bank&&v.driftDistance){
   if(v.driftDistance>=tune.minDistance){
     v.driftPoints=min(12,2+Math.floor(v.driftDistance*.65))
     v.driftLock=tune.cooldown
   }
   v.driftDistance=0
 }
}
