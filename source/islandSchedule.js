import {unpackJSON} from './bytes.js'
import atlas from './walkAtlas.js'
import {bridgeX,islandZ,npcs} from './island.js'
import {islandCounters} from './islandLife.js'

const {abs,atan2,hypot,min,cos}=Math
const gap=(a,b)=>hypot(a.x-b.x,a.z-b.z)
export const streets=unpackJSON(atlas)
 .map(nodes=>nodes.map(([x,z,stop,a])=>({x:x+bridgeX,z:z+islandZ,stop,angle:(a||0)/100})))
const names=['街坊','背包客','渔民','夜班店员','海岛摄影师','赶海客','散步街坊']
const speed=(q,sky)=>q.pace*(sky?.rain>.22?1.19:sky?.hour>=22?.92:1)
function arrive(q,sky){
 const at=q.route[q.index],h=sky?.hour??17
 const inside=h>=22||h<6||sky?.rain>.22
 q.stop=at.stop
 // Geometry-only bends have no look target. Retain the tangent when
 // crossing a waypoint instead of flashing a north-facing pose.
 if(at.stop)q.angle=q.facing=at.angle
 q.wait=q.probe=0
 if(at.stop){
   q.pause=(at.stop==='fish'?(inside?3:12):at.stop==='home'?(inside?9:2):
     at.stop==='beach'?(inside?.7:h>=16?6:3):at.stop==='shop'?4:2.4)*(.87+q.id%5*.063)
   q.action=at.stop==='fish'?'fish':at.stop==='beach'&&!inside?'photo':at.stop==='shop'?'queue':at.stop==='rest'?'drink':null
   if(inside&&q.action==='fish')q.action=null
 }
 // At the door choose the next outing. Early tide and evening walks follow
 // opposite directions. Keep the current segment intact across a clock change.
 if(!q.index)q.dir=h>=16&&h<22?-1:1
 q.index=(q.index+q.dir+q.route.length)%q.route.length
 q.detour=null
}
function tickPause(q,dt){
 if(q.pause<=0)return dt
 const used=min(q.pause,dt)
 q.pause-=used
 if(!q.pause){q.stop=q.action=null}
 else if(q.stop==='shop'&&q.pause<1.65)q.action='drink'
 return dt-used
}
// Logical residents always own the route cursor. Rigs just lease one resident
// while in range. Background time is consumed as arc length, including stops.
export function elapse(q,dt,sky){
 while(dt>0){
   dt=tickPause(q,dt)
   if(dt<=0)break
   const target=q.detour||q.route[q.index],d=gap(q,target),v=speed(q,sky)
   if(d>.001)q.angle=atan2(q.x-target.x,q.z-target.z)
   if(d>=v*dt&&d>0){
     const k=v*dt/d
     q.x+=(target.x-q.x)*k;q.z+=(target.z-q.z)*k
     break
   }
   dt-=d/v
   q.x=target.x;q.z=target.z
   if(q.detour)nextLeg(q)
   else arrive(q,sky)
 }
}
export function residents(){
 const list=[]
 for(const [i,route] of streets.entries()){
   const source=npcs[i]
   const length=route.reduce((s,p,k)=>s+gap(p,route[(k+1)%route.length]),0)
   const hasPier=route.some(p=>p.stop==='fish')
   const count=source?2:7
   for(let j=0;j<count;j++){
     const id=list.length,base=!j&&source,k=(id+i)%names.length
     // Match the job, dialogue and props to a real destination. Leave
     // one place on each pier circuit for a visiting amateur.
     const angler=hasPier&&(source||j!==4)
     const role=base?base.role:angler?'angler':k%3?'visitor':'local'
     const job=base?null:angler?'渔民':k===2?'海岛游客':names[k]
     const q={id,route,source:base||null,role,job,walking:true,
       index:0,dir:1,pace:.99+(id*37%53)/100,pause:0,wait:0,last:0,
       x:route[0].x,z:route[0].z,angle:route[0].angle}
     arrive(q)
     if(!base)elapse(q,length*((j+.23+(id*19%11)/26)/count)/q.pace)
     else if(role!=='angler')q.pause*=.14+.13*(i%6)
     q.a=-q.angle
     list.push(q)
   }
 }
 return list
}
export function islandClock(list){
 let group=0,last=-1
 return function update(player,t,sky){
   // Eight cohorts at 8 Hz. A fast approach or portal commit catches up
   // only the witnesses within sight. No global reroute at a boundary.
   if(t<last){for(const q of list)q.last=t;last=-1}
   if(last<0||t-last>=.125){
     last=t
     for(let i=group;i<list.length;i+=8)advance(list[i],t,sky)
     group=(group+1)%8
   }
   if(player.z>730)for(const q of list)
     if(abs(q.z-player.z)<80&&abs(q.x-player.x)<80)advance(q,t,sky)
 }
}
function advance(q,t,sky){
 if(q.actor||q.last>=t)return
 elapse(q,t-q.last,sky)
 q.last=t;q.a=-q.angle
}
export function remember(p,t){
 const q=p.point
 if(!q?.walking)return
 q.last=t
 // If a reaction pushed the rig off the pavement, retain the point where
 // it left its itinerary until the existing recovery planner gets it back.
 if(!p.resume&&!p.reaction&&!p.fear){
   q.x=p.x;q.z=p.z;q.angle=p.angle;q.a=-p.angle
 }
}
export function shopPost(q){
 return q.source&&q.stop==='shop'&&gap(q,q.route[0])<.45?islandCounters.get(q.source):null
}
function obstruction(p,x,z,player,ride,peers,blocked){
 if(blocked(x,z,.25))return true
 const ahead=(b,r)=>(b.x-x)**2+(b.z-z)**2<r*r&&(b.x-p.x)*(x-p.x)+(b.z-p.z)*(z-p.z)>0
 if(ahead(player,ride?1.48:.64))return true
 for(const b of peers)if(p!==b&&!b.offDuty&&ahead(b,.59))return true
 return false
}
// A short sidestep alone can bounce between the corners of a parked van.
// Certify a way out, a parallel stretch and a rejoin before leaving the
// street. The same linked legs are consumed by visible and remote walkers.
function nextLeg(q){
 const leg=q.detour
 if(!q.retreating)q.back={x:leg.x,z:leg.z,next:q.back}
 q.detour=leg.next
 if(!q.detour){q.back=null;q.retreating=false}
 q.wait=q.probe=0
}
function clearLeg(a,b,blocked){
 const n=Math.ceil(gap(a,b)/.18)
 for(let i=1;i<=n;i++)if(blocked(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n,.28))return false
 return true
}
function pass(p,u,v,d,blocked,player,ride,peers){
 const q=p.point
 const reach=min(5.6,d),end={x:p.x+u*reach,z:p.z+v*reach,next:null}
 if(blocked(end.x,end.z,.28))return false
 for(const offset of [1.12,2.32,3.35]){
   for(const sign of [1,-1]){
     const lateral=sign*offset
     const a={x:p.x-v*lateral,z:p.z+u*lateral}
     const b={x:a.x+u*reach,z:a.z+v*reach,next:end}
     if(obstruction(p,a.x,a.z,player,ride,peers,blocked))continue
     if(!clearLeg(p,a,blocked)||!clearLeg(a,b,blocked)||!clearLeg(b,end,blocked))continue
     a.next=b
     q.detour=a;q.back={x:p.x,z:p.z,next:null}
     q.wait=q.probe=0
     return true
   }
 }
 return false
}
export function walkIsland(p,peers,state,blocked,t,dt,toward){
 const q=p.point,sky=state.climate?.sky
 if(q.pause>0){
   tickPause(q,dt)
   return q.facing
 }
 const target=q.detour||q.route[q.index],dx=target.x-p.x,dz=target.z-p.z,d=hypot(dx,dz)
 if(d<.045){
   if(q.detour)nextLeg(q)
   else arrive(q,sky)
   return q.stop?q.angle:p.angle
 }
 // Overlap the .18 m body and .25 m clearance discs. At .58 m a
 // slender bollard could block both actual axes but escape every probe.
 const u=dx/d,v=dz/d,look=min(.42,d)
 if(obstruction(p,p.x+u*look,p.z+v*look,state.player,state.ride,peers,blocked)){
   q.wait+=dt
   if(!q.detour&&q.wait>.36+(q.id%5)*.06&&t>=(q.probe||0)){
     q.probe=t+.35
     if(pass(p,u,v,d,blocked,state.player,state.ride,peers))return p.angle
   }
   if(q.wait>1.25){
     if(q.detour&&q.back){
       // Somebody entered the checked corridor. Retrace it, rather than
       // cutting diagonally through the car on the way back.
       q.detour=q.back;q.back=null;q.retreating=true
     }else if(q.detour){
       // Both exits changed while retreating. Look for a clear new leg.
       if(clearLeg(p,q.route[q.index],blocked))q.detour=null
     }else{
       q.dir*=-1
       q.index=(q.index+q.dir+q.route.length)%q.route.length
     }
     q.wait=q.probe=0
   }
   return p.angle
 }
 q.wait=q.probe=0
 toward(dx,dz,speed(q,sky))
}
export function walkPose(p,speed){
 const q=p.point
 if(speed>.06||!q.pause)return null
 if(q.action==='fish'&&cos(p.angle-q.facing)<.997)return null
 return q.action
}
