import {footpath} from './footpath.js'

// Metres of arc length, including both semicircles. Facing follows the
// tangent, so the end of a block never requires an instant about-face.
const {cos,sin,PI,hypot,min,max,abs}=Math
const lane=(activity,cx,z0,z1,r,start,pace)=>({
 activity,cx,z0,z1,r,start,pace,role:'visitor',x:cx+r,z:z0+start,a:PI,
 length:2*(z1-z0+PI*r)
})
export const circuits=[
 lane('cycle',1.52,1070,1102,1.73,16,3.08),
 lane('dog',-42.82,1092,1103,1.17,3.5,1.15)
]
export function sampleLane(q,s,out={}){
 const {cx,z0,z1,r,length}=q,h=z1-z0
 s=(s%length+length)%length
 let a=0,x=cx+r,z=z0
 if(s<h)z+=s
 else if((s-=h)<PI*r){a=s/r;z=z1+r*sin(a);x=cx+r*cos(a)}
 else if((s-=PI*r)<h){a=PI;x=cx-r;z=z1-s}
 else {a=PI+(s-h)/r;z=z0+r*sin(a);x=cx+r*cos(a)}
 out.x=x;out.z=z;out.angle=PI-a
 return out
}
// Order at the side of the hatch. The departing guest walks around the
// outside of the line. The front point changes hands only when vacated.
export const line=[[42.55,1078.43],[42.55,1076.55],[44.98,1076.55],[44.98,1078.43],[43.76,1078.43]]
export function beginRoutine(q){
 if(q.activity==='queue')return {index:q.x<43?0:4,wait:0,drink:false}
 if(q.length)return {arc:q.start,dir:1,stall:0,pivot:0,pace:0,turn:0,crank:0,spin:0,rest:0,goal:{},ahead:{},holding:false}
 return null
}
function order(p,peers,state,dt,toward){
 const r=p.routine
 let [x,z]=line[r.index]
 if(hypot(p.x-x,p.z-z)<.065){
   // Never advance into a guest still ordering, including a conversation.
   if(r.index===0){
     r.wait+=dt
     r.drink=r.wait>3.35
     if(r.wait<5.1)return PI/2
   }
   const next=(r.index+1)%line.length
   ;[x,z]=line[next]
   for(const a of peers)if(a!==p&&!a.offDuty&&a.point?.activity==='queue'&&
    (a.routine?.index===next||hypot(a.x-x,a.z-z)<1.08))return PI/2
   r.index=next;r.wait=0
   if(next===4)r.drink=false
 }
 // The queue shares the shop apron with arriving players. Test the next
 // stride, not just the endpoint, and allow a displaced guest to move away.
 const dx=x-p.x,dz=z-p.z,d=hypot(dx,dz)
 const step=min(1,.67/max(d,.001)),u=p.x+dx*step,v=p.z+dz*step
 const a=state.player
 if((a.x-p.x)*dx+(a.z-p.z)*dz>0&&hypot(u-a.x,v-a.z)<(state.ride?1.7:.71))return
 for(const b of peers){
   if(b===p||b.offDuty||!b.islander)continue
   if((b.x-p.x)*dx+(b.z-p.z)*dz>0&&hypot(u-b.x,v-b.z)<.68)return
 }
 toward(dx,dz,min(1.03,.54+1.5*d))
}
// Shorten one straight to make a tangent half-circle back onto the free
// lane. Validate the complete sweep before committing to it.
function shortcut(q,r,state,blocked,bike){
 const g=r.goal,s=cos(g.angle)*r.dir<0?1:-1
 if(abs(sin(g.angle))>.001)return
 const z=g.z
 const turn=lane(q.activity,q.cx,s>0?q.z0:z,s>0?z:q.z1,q.r,0,q.pace)
 const start=s>0?z-q.z0:turn.length-PI*q.r
 const end=start+PI*q.r
 const at=r.dir===1?start:end
 for(let i=1;i<=14;i++){
   const p=sampleLane(turn,at+r.dir*PI*q.r*i/14,r.ahead)
   if(blocked(p.x,p.z,bike?.5:.32)||hypot(p.x-state.player.x,p.z-state.player.z)<(state.ride?2.3:bike?1.26:.78))return
 }
 r.bypass=turn
 r.arc=at
 r.merge=r.dir===1?end:start
 r.rejoin=s===r.dir?q.length-PI*q.r-(z-q.z0):z-q.z0
 return true
}
export function followRoutine(p,peers,state,blocked,dt,t,toward){
 const q=p.point,r=p.routine
 if(q.activity==='queue')return order(p,peers,state,dt,toward)
 const bike=q.activity==='cycle',player=state.player
 const track=r.bypass||q
 const goal=sampleLane(track,r.arc,r.goal)
 const gap=hypot(goal.x-p.x,goal.z-p.z)
 const angle=goal.angle+(r.dir<0?PI:0)
 if(r.pivot>0){
   r.pivot=max(0,r.pivot-dt)
   return angle-r.pivot*PI/.96
 }
 // Reserve braking distance in front of the tyre. Also probe the near
 // section so a side step cannot slip between the nose and the far test.
 const nose=bike?.91:.42
 const lead=(bike?1.99:1.06)+r.pace*r.pace/14.4
 const look=sampleLane(track,r.arc+r.dir*lead,r.ahead)
 const avoid=state.ride?2.35:bike?.86:.71
 const d=hypot(player.x-p.x,player.z-p.z)
 const nearX=goal.x-sin(angle)*nose,nearZ=goal.z-cos(angle)*nose
 const radius=bike?.43:.29
 const approaching=(player.x-p.x)*sin(angle)+(player.z-p.z)*cos(angle)<0
 const danger=(approaching&&(d<(state.ride?2.5:bike?1.46:.75)||
    hypot(player.x-nearX,player.z-nearZ)<avoid))||blocked(nearX,nearZ,radius)
 let yieldNow=danger||hypot(player.x-look.x,player.z-look.z)<avoid||blocked(look.x,look.z,radius)
 if(!yieldNow)for(const a of peers){
   if(a!==p&&!a.offDuty&&a.islander&&hypot(a.x-look.x,a.z-look.z)<(bike?.94:.66)){yieldNow=true;break}
 }
 const sky=state.climate?.sky,hour=sky?.hour??12
 const dark=hour<6||hour>=21,wet=state.raining||sky?.rain>.22
 const sniff=!bike&&((t+5)%11<(wet?.65:dark?1.05:1.6))
 const bend=2.5*(1-cos(look.angle-goal.angle))
 const pace=yieldNow||sniff?0:q.pace*(1-min(.39,bend))*(wet?.73:1)*(dark?.86:1)
 r.pace=danger?0:r.pace+max(-dt*7.2,min(dt*2.15,pace-r.pace))
 r.holding=yieldNow||sniff
 r.rest+=max(-dt*4,min(dt*3,Number(r.holding&&r.pace<.52)-r.rest))
 r.stall=yieldNow&&r.pace<.05?r.stall+dt:0
 if(r.stall>1.5&&gap<.09){
   // On a bend or in tight quarters, turn at walking speed with a foot
   // planted. Give both directions the same obstacle checks.
   if(r.bypass||!shortcut(q,r,state,blocked,bike)){
     r.dir=-r.dir
     if(r.bypass){
       r.merge+=r.dir*PI*q.r
       r.rejoin=q.length-PI*q.r-r.rejoin
     }
     r.pivot=.96
   }
   r.stall=0;r.pace=0
   return angle
 }
 const step=gap<.09?r.pace*dt:0
 const arc=r.arc+r.dir*step
 const target=sampleLane(track,arc,r.ahead)
 if((!yieldNow||step>0)&&!blocked(target.x,target.z,.27)){
   if(r.bypass){
     r.arc=arc
     if((arc-r.merge)*r.dir>=0){
       r.arc=r.rejoin+(arc-r.merge)
       r.bypass=null
     }
   }else r.arc=(arc+q.length)%q.length
   // Restore a displaced walker on foot. No catch-up teleport after impact.
   toward(target.x-p.x,target.z-p.z,gap>.09?1.46:max(r.pace,1))
 }
 r.sniff=sniff
 r.onPath=gap<.32
 if(r.onPath)return target.angle+(r.dir<0?PI:0)
}
export function routeActivity(p){
 if(p.point.activity==='queue')return p.routine.drink?'drink':'queue'
 if(p.point.activity==='dog')return 'dog'
 return p.routine.onPath?'cycle':null
}

// Recover the exact displaced route (including a half-finished order) before
// advancing it. Each pool shares a single incremental pathfinding slice.
export function recoveryPlanner(blocked){
 // The normal world atlas does not include the player. Include their
 // footprint while planning so retries don't pick the same occupied leg.
 let visitor,used=-1
 const paths=footpath({blocked:(x,z,r)=>
   (x-visitor.x)**2+(z-visitor.z)**2<.74**2||blocked(x,z,r)},48,.2)
 return function resume(p,t,player,toward){
   const r=p.resume
   if(!r)return false
   if(hypot(p.x-r.x,p.z-r.z)<.085){
     p.resume=null
     return false
   }
   const occupied=hypot(player.x-r.x,player.z-r.z)<.75
   if(occupied||t>=(r.nextCheck??0)){
     if(t>=(r.nextCheck??0)){
       r.nextCheck=t+.6
       r.parked=blocked(r.x,r.z,.18)
       if(p.routine?.goal&&(r.parked||occupied)){
         // Resume on foot at a clear part of the same circuit. No snap
         // onto a bicycle underneath the player or a parked car.
         const lap=p.routine,q=lap.bypass||p.point
         for(let j=1;j<=6;j++){
           const arc=lap.arc+lap.dir*(1.6+j*.72)
           const spot=sampleLane(q,arc,lap.ahead)
           if(lap.bypass&&(arc-lap.merge)*lap.dir>=0)break
           if(hypot(spot.x-player.x,spot.z-player.z)<1.85||blocked(spot.x,spot.z,.92))continue
           lap.arc=arc;lap.pace=lap.stall=0
           r.x=spot.x;r.z=spot.z;r.parked=false
           r.path=r.probe=r.goal=r.best=null
           return true
         }
       }
     }
     if(occupied||r.parked){r.path=r.probe=null;return true}
   }
   if(r.parked)return true
   if(r.probe){
     if(used===t)return true
     visitor=player
     paths.begin()
     used=t
     const result=r.probe.next()
     if(!result.done)return true
     r.probe=null
     r.path=result.value.filter(q=>q!==r)
     r.last=t
   }
   const path=r.path
   // A corner just clears the collision radius. Do not cut it early.
   if(path?.length&&hypot(p.x-path.at(-1).x,p.z-path.at(-1).z)<.019)path.pop()
   const goal=path?.at(-1)||r
   const dx=goal.x-p.x,dz=goal.z-p.z
   const dist=hypot(dx,dz)
   if(goal!==(r.goal||r)||r.best==null||dist<r.best-.12){
     r.goal=goal===r?null:goal;r.best=dist;r.last=t
   }
   if(t-r.last>.72){
     r.probe=paths.access({x:p.x,z:p.z},0,r)
     return true
   }
   if(gapAhead(p,player,dx,dz)){
     if(!r.path?.length&&t-r.last>.21)r.probe=paths.access({x:p.x,z:p.z},0,r)
     return true
   }
   // A sampled diagonal can graze a sharp corner in the first few cm.
   // Slide along the clear axis before retrying the diagonal.
   const speed=min(1.44,.55+dist*2)
   if(path?.length&&dx&&dz){
     const k=min(1,.09/dist)
     const stuck=p.x===r.prevX&&p.z===r.prevZ
     r.prevX=p.x;r.prevZ=p.z
     if(stuck){
       if(!blocked(p.x+dx*k,p.z,.18)){toward(dx,0,speed);return true}
       if(!blocked(p.x,p.z+dz*k,.18)){toward(0,dz,speed);return true}
     }
   }
   toward(dx,dz,speed)
   return true
 }
}
function gapAhead(p,player,dx,dz){
 const x=player.x-p.x,z=player.z-p.z
 return x*dx+z*dz>0&&x*x+z*z<.65*.65
}
