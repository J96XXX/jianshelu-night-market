import {npcs,bridgeX,bridgeStart,bridgeEnd,island} from './island.js'
import {offsetX,offsetZ} from './crossing.js'
const {hypot,PI}=Math
// Stable route identities, randomized once per visit to the game. Positions
// are metres, not mesh offsets. Original shop staff never lose their posts.
export function coastalRoutes(random=Math.random){
 const routes=[]
 function route(zone,job,x,z,dx,dz,length){
   const f=.16+.68*random()
   routes.push({zone,job,role:job==='水手'?'sailor':job==='巡桥员'?'local':'visitor',
     x:x+dx*length*f,z:z+dz*length*f,a:Math.atan2(dx,-dz),
     path:{x,z,dx,dz,length,pace:.86+random()*.4,dir:random()<.5?-1:1}})
 }
 for(const [x,l] of [[-34,10],[-21,11],[-8,10],[16,11],[30,14],[46,12]]){
   route('port','看海游客',offsetX+x,offsetZ-1.13,1,0,l)
 }
 for(const x of [-16,3.7,21,39.4]){
   route('port','水手',offsetX+x,offsetZ-20.4,0,1,10.1)
 }
 for(let i=0;i<21;i++){
   const x=bridgeX+(i%2?4.72:-4.72),z=bridgeStart+62+i*30
   route('bridge',i%3===0?'巡桥员':'看海游客',x,z,0,1,32)
   // Shared sections give neighbours a chance to stop and talk.
   if(i%3===0)route('bridge','看海游客',x,z+16,0,1,25)
 }
 // Continuous checked segments along both pavements beyond the island end.
 for(const s of [-1,1])for(let i=0;i<3;i++){
   const x=bridgeX+s*4.92,z=bridgeEnd+1+i*13
   let length=0
   while(length<11&&!island.wall(x,z+length,.33))length+=.25
   if(length>4)route('island',i===0?'水手':'岛民',x,z,0,1,length-.5)
 }
 // Walk the clear side of a local's block. Take a single short, safe
 // segment per district and let nearby original posts win admission.
 for(const q of npcs){
   if(q.role!=='local'||routes.some(r=>r.zone==='island'&&hypot(r.x-q.x,r.z-q.z)<36))continue
   for(let i=0;i<4;i++){
     const dx=[1,0,-1,0][i],dz=[0,1,0,-1][i]
     let n=0
     while(n<13&&island.zone(q.x+n*dx,q.z+n*dz)==='land'&&!island.wall(q.x+n*dx,q.z+n*dz,.4))n+=.25
     if(n<8)continue
     route('island','岛民',q.x+2*dx,q.z+2*dz,dx,dz,n-2.5)
     break
   }
 }
 return routes
}
export function shiftPlan(job,sky){
 const hour=sky?.hour??18,rain=(sky?.rain||0)>.22
 const late=hour<6||hour>=22
 if(rain)return {pace:1.26,rest:.72,action:null,duty:'避雨'}
 if(job==='巡桥员')return {pace:late?.96:1.19,rest:late?1.7:.96,action:null,duty:'巡检'}
 if(job==='水手'&&hour>=5&&hour<16)return {pace:1.28,rest:1.3,action:null,duty:'交班'}
 if(late)return {pace:.94,rest:1.25,action:null,duty:'回程'}
 const dusk=hour>=16&&hour<20
 return {pace:dusk?.8:1,rest:dusk?4:2.45,action:job==='看海游客'?'photo':'drink',duty:dusk?'看晚霞':'休息'}
}
export function startWalk(q){
 return q.path?{dir:q.path.dir,next:0,rest:0,wait:0,action:null}:null
}
// Move continuously but stagger the look-ahead and peer probes. Obstructed
// routes reverse at the last free step, without teleporting or walking
// through a vehicle. The ordinary crowd solver checks every actual step.
export function coastalWalk(p,peers,state,blocked,t,d,toward){
 const a=p.trip,q=p.point,h=q.path
 if(t>=a.next){
   a.next=t+(d<9?.09:d<18?.19:.35)
   const plan=shiftPlan(q.job,state.climate?.sky)
   // Return to the inshore end when a shower starts.
   if(plan.duty!==a.duty&&plan.duty==='避雨'){a.dir=-1;a.rest=0}
   a.duty=plan.duty
   a.speed=h.pace*plan.pace
   if(!plan.action)a.action=null
   if(t>=a.rest){
     a.action=null
     const along=(p.x-h.x)*h.dx+(p.z-h.z)*h.dz
     if((a.dir>0?h.length-along:along)<.13){
       a.dir*=-1
       a.rest=t+plan.rest*(.9+.1*(p.i%3))
       a.action=plan.action
       a.wait=0
     }else{
       const reach=Math.min(.61,a.dir>0?h.length-along:along)
       const u=p.x+h.dx*a.dir*reach,v=p.z+h.dz*a.dir*reach
       const ahead=(b,r)=>hypot(b.x-u,b.z-v)<r&&((b.x-p.x)*h.dx+(b.z-p.z)*h.dz)*a.dir>0
       const stop=blocked(u,v,.28)||reach>.28&&blocked((u+p.x)/2,(v+p.z)/2,.25)||ahead(state.player,state.ride?1.65:.66)||
         peers.some(b=>p!==b&&!b.offDuty&&ahead(b,.65))
       if(stop){
         if(!a.wait)a.wait=t+.52
         if(t>=a.wait){a.dir*=-1;a.wait=0}
         a.rest=Math.max(t+.21,a.next)
       }else a.wait=0
     }
   }
 }
 // A shorter probe interval may have scheduled the next check just
 // after the rest expires. Don't resume until a probe actually succeeds.
 if(a.wait)return Math.atan2(-h.dx*a.dir,-h.dz*a.dir)
 if(t<a.rest)return q.zone==='bridge'?-Math.sign(p.x-bridgeX)*PI/2:q.zone==='port'?PI:p.home.angle
 const length=a.dir>0?h.length:0
 toward(h.x+length*h.dx-p.x,h.z+length*h.dz-p.z,a.speed)
}
