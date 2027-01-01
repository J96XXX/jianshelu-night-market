// -Z faces forward. One cycle is two steps, with phase zero at right heel strike.
import {Quaternion,Euler} from 'three'
const {sin,cos,exp,PI,min,max,hypot,atan2,acos,sqrt}=Math, tau=2*PI
const limit=(x,l,h)=>min(h,max(l,x))
const smooth=x=>{x=limit(x,0,1);return x*x*(3-2*x)}
const angle=x=>atan2(sin(x),cos(x))
const jog=v=>smooth((v-1.85)/1.42)
export const stride=v=>.82+.36*min(v,2.1)+.25*max(0,min(v,6.25)-2.1)+.35*jog(v)
export const phaseDelta=(dt,speed,scale=1)=>tau*dt*speed/(scale*stride(speed))

// Smooth the angular velocity at reversals, including turns across +/- pi.
export function faceTravel(actor,yaw,goal,dt){
 const diff=angle(goal-yaw)
 const desired=limit(13*diff,-8.8,8.8)
 const velocity=actor.turnRate||0
 actor.turnRate=velocity+(desired-velocity)*(1-exp(-dt*24))
 return yaw+actor.turnRate*dt
}

const euler=new Euler(),q=new Quaternion()
export function gait(actor,hips,spine,parts,baseY){
 const {root,head}=actor
 const [chest,lArm,lElbow,rArm,rElbow]=parts
 const feet=[5,8].map((i,n)=>{
   const thigh=parts[i],shin=parts[i+1],boot=parts[i+2]
   return {s:n*2-1,thigh,shin,boot,a:-shin.position.y,b:-boot.position.y,
    sole:baseY+thigh.position.y+shin.position.y+boot.position.y,
    planted:false,recover:0,x:0,z:0,twist:0}
 })
 const hero=!!spine
 const wrists=[lElbow,rElbow].map(e=>e.children.find(o=>!o.isMesh))
 let yaw=0,x=0,z=0,filtered=0,move=0,turn=0,dx=0,dz=-1,settle=null,elapsed=-1
 return (t,dt,phase,speed,seed,armed)=>{
   const rot=root.rotation.y,c=cos(rot),s=sin(rot),scale=root.scale.x
   const mx=(root.position.x-x)/scale,mz=(root.position.z-z)/scale
   const dist=hypot(mx,mz)
   const reset=elapsed<0||t-elapsed>.2||dist>1.15
   const rate=reset?0:limit(angle(rot-yaw)/max(.001,dt),-9,9)
   const forward=dist>.00001&&!reset
   x=root.position.x;z=root.position.z;yaw=rot;elapsed=t
   const ease=(from,to,k)=>reset?to:from+(to-from)*(1-exp(-dt*k))
   const nx=forward?(mx*c-mz*s)/dist:0,nz=forward?(mx*s+mz*c)/dist:-1
   dx=ease(dx,nx,24);dz=ease(dz,nz,24)
   turn=ease(turn,rate,12)
   const oldMove=move
   filtered=ease(filtered,speed,15)
   // A short compression on push-off and braking, with a slower arm follow-through.
   const launch=limit((speed-filtered)/2,-1,1)
   move=ease(move,smooth(speed/.68),speed>.4?15:9)
   const run=jog(filtered),sprint=smooth((filtered-3.35)/2.4)
   const travel=smooth(filtered/.56)
   const moving=speed>.1&&travel>.08
   const length=moving?stride(filtered)*travel:0
   const contact=.552-.205*run-.107*sprint
   const cycle=phase/tau
   const sway=sin(phase+.12)
   const swing=cos(phase-.12)
   const breath=sin(t*2.18+seed)
   const bank=limit(turn*.015,-.09,.09)
   const twist=.105*swing*move*(-dz)-bank*.64
   const lean=.035*move+.118*run+.045*sprint+.042*launch
   const hx=(.026-.015*run)*sway*move+.008*sin(t*1.32+seed)*(1-move)
   const hz=-.018*move
   hips.position.x=hx;hips.position.z=hz
   hips.rotation.set(0,twist,0)
   if(reset)settle=null
   // Keep a support foot in world space. During an idle pivot only one boot
   // at a time is free to lift, realign with the pelvis and take weight.
   let reach=baseY-.007+.002*breath-(.026+.025*run)*move
     -(.017+.016*run)*move*cos(2*phase-.62)-.014*Math.abs(launch)
   const ct=cos(twist),st=sin(twist)
   for(const foot of feet){
     const {thigh,sole,a,b}=foot
     const offset=thigh.position.x
     const u=(cycle+(foot.s<0?.5:0))%1
     const w=max(0,(u-contact)/(1-contact))
     const arc=sin(PI*w)
     // Hermite swing matches the ground velocity at toe-off and heel strike.
     const swingEase=smooth(min(w,1-w)/.115)
     const along=length*(contact*.5-u+smooth(w))+
       (.026+.067*run+.054*sprint)*sin(tau*w)*swingEase*travel
     let lx=offset*(1.12-.29*move)+dx*along
     if(foot.s*lx<.061)lx=foot.s*.061
     let lz=dz*along
     const planted=u<contact
     if(reset){foot.planted=false;foot.recover=0}
     let ax=((foot.wx-x)*c-(foot.wz-z)*s)/scale
     let az=((foot.wx-x)*s+(foot.wz-z)*c)/scale
     let drift=hypot(ax-lx,az-lz)
     let lift=(.068+.148*run+.045*sprint)*travel*arc*arc*(1+.38*sin(tau*w))
     const heel=.155-.095*run
     const roll=smooth((u-contact*.65)/(.35*contact+.084-.055*run))
     let pitch=travel*(heel*(1-smooth(u/(contact*.31)))-
       (.32+.54*run)*roll*(1-smooth((w-.18)/.64))+heel*smooth((w-.65)/.35))
     let heading=0
     if(moving){
       settle=null
       if(oldMove<.06&&!reset)foot.planted=false
       if(planted&&!foot.planted){
         foot.wx=x+scale*(c*lx+s*lz);foot.wz=z+scale*(c*lz-s*lx);foot.yaw=rot
       }else if(foot.planted||foot.recover){
         // Release over the early swing. Bound the correction on sharp reversals.
         const k=min(1,(.056+.054*(1-move))/max(.0001,drift))*(1-smooth(w*3))
         lx+=(ax-lx)*k;lz+=(az-lz)*k
         heading=limit(angle(foot.yaw-rot),-.62,.62)*k
       }
       // A newly visible walker can start halfway through a swing,
       // before this foot has ever acquired a world-space contact.
       foot.recover=planted||(foot.recover&&w<1/3)
       foot.planted=planted
     }else{
       if(!foot.planted){
         foot.wx=x+scale*(c*foot.x+s*foot.z);foot.wz=z+scale*(c*foot.z-s*foot.x)
         foot.yaw=rot+foot.twist;foot.planted=true;foot.recover=0
         if(reset){foot.wx=x+scale*c*lx;foot.wz=z-scale*s*lx}
         else{
           ax=foot.x;az=foot.z;drift=hypot(ax-lx,az-lz)
           if(!settle||foot.lift>settle.lift){settle=foot;foot.progress=0}
         }
       }
       pitch=0;lift=0
       if(!reset&&Number.isFinite(ax)){
         const da=angle(foot.yaw-rot)
         if(!settle&&(drift>.047||Math.abs(da)>.29)){
           settle=foot;foot.progress=0
         }
         if(settle===foot){
           foot.progress=min(1,foot.progress+dt*(6.5+Math.abs(turn)*.7))
           const k=smooth(foot.progress)
           lx=ax+(lx-ax)*k;lz=az+(lz-az)*k
           heading=da*(1-k)
           lift=.048*sin(PI*foot.progress)**2
           if(k>=1){
             settle=null;foot.yaw=rot
             foot.wx=x+scale*(c*lx+s*lz);foot.wz=z+scale*(c*lz-s*lx)
           }
         }else{lx=ax;lz=az;heading=da}
       }
     }
     if(!reset){
       // Preserve the last swing momentum when the controller brakes against
       // a wall, or a moving foot becomes the first support foot in a turn.
       const step=hypot(lx-foot.x,lz-foot.z)
       const cap=dt*(1.35+2.55*filtered)
       if(step>cap){
         lx=foot.x+(lx-foot.x)*cap/step;lz=foot.z+(lz-foot.z)*cap/step
       }
       pitch=foot.pitch+limit(pitch-foot.pitch,-dt*8,dt*8)
       lift=foot.lift+limit(lift-foot.lift,-dt*(.95+.55*filtered),dt*(.95+.55*filtered))
       heading=foot.twist+limit(heading-foot.twist,-dt*8,dt*8)
     }
     foot.lift=lift
     foot.x=lx;foot.z=lz;foot.twist=heading
     // Offset the ankle about the current point of support, so rolling
     // over the ball does not drag it backward along the pavement.
     const pivot=pitch>0?.062:-.17
     lz+=sole*sin(pitch)+pivot*(1-cos(pitch))
     const localX=(lx-hx)*ct-(lz-hz)*st-offset
     const localZ=(lx-hx)*st+(lz-hz)*ct
     // Rock over heel/toe without letting the outsole intersect flat ground.
     const height=sole*cos(pitch)+pivot*sin(pitch)+lift
     const r2=localX**2+localZ**2
     const available=sqrt(max(.30,(a+b-.006-.012*run)**2-r2))+height-thigh.position.y
     // Smooth minimum makes support changes differentiable.
     reach=min(reach,available)-max(0,.036-Math.abs(reach-available))**2/.144
     foot.dx=localX;foot.dz=localZ;foot.height=height;foot.pitch=pitch
   }
   hips.position.y=reach
   for(const f of feet){
     const {a,b,thigh,shin,boot}=f
     const down=reach+thigh.position.y-f.height
     const vertical=hypot(down,f.dx)
     const radius=limit(hypot(vertical,f.dz),Math.abs(a-b)+.001,a+b-.001)
     const bend=-acos(limit((radius*radius-a*a-b*b)/(2*a*b),-1,1))
     const up=atan2(-f.dz,vertical)+atan2(-b*sin(bend),a+b*cos(bend))
     thigh.quaternion.setFromEuler(euler.set(up,0,atan2(f.dx,down),'ZXY'))
     shin.rotation.set(bend,0,0)
     boot.quaternion.copy(thigh.quaternion).multiply(shin.quaternion).invert()
     boot.quaternion.multiply(q.setFromEuler(euler.set(f.pitch,f.twist-twist-.064*f.s,0,'YXZ')))
   }
   if(armed)return
   const torso=-.102*move*swing*(-dz)+bank*1.34
   if(spine){
     spine.rotation.set(-.42*lean+.006*breath,(torso-twist)*.4,.36*bank)
     head.parent.rotation.set(.34*lean,.46*bank,0)
   }
   chest.rotation.set(-(hero?.58:1)*lean+.007*breath,(torso-twist)*(hero?.6:1),
     .027*move*sway+(hero?.64:1)*bank+.006*sin(t*1.6+seed)*(1-move))
   head.rotation.set(.57*lean-.032+.008*breath,-torso+bank*1.85+.058*sin(t*1.5+seed)*(1-move),-.58*bank-.017*sway*move)
   for(const f of feet){
     const side=f.s,arm=side<0?lArm:rArm,elbow=side<0?lElbow:rElbow
     const follow=-side*cos(phase-.28)*move
     const pendulum=follow*(.335+.29*run+.12*sprint)
     const flex=.215+.86*run+.16*sprint+.12*move+.145*follow
     arm.rotation.set(-.116-.29*run+pendulum+lean+.017*sin(t*1.73+seed+side),
       side*(.032+.094*run),side*(.119+.025*move+.03*follow)-.44*bank)
     elbow.rotation.set(flex,side*.05,-side*(.064+.036*run))
     const wrist=wrists[side<0?0:1]
     if(wrist)wrist.rotation.set(.038+.063*follow,-side*.09,-side*.042)
   }
 }
}
