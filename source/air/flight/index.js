import {waterline,floatRig,sail} from './water.js'
import {skimmer,belowSpan,clearSpan} from '../terrain/skim.js'
import {MathUtils as M,Ray} from 'three'
import {airspace,clearance} from '../terrain/clearance.js'
export {createRig} from './rig.js'
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
const mix=M.lerp,clamp=M.clamp,approach=M.damp
const range=f=>Math.hypot(f.goal.x-f.x,f.goal.z-f.z)
export const bearing=f=>wrap(Math.atan2(f.goal.x-f.x,f.goal.z-f.z)-f.yaw)
let baseFloor
export function createFlight({start,goal,probe,afloat,floor=baseFloor??=clearance([])}){
 const yaw=Math.atan2(goal.x-start.x,goal.z-start.z)
 const f={...start,y:start.y+1.84,start,goal:{...goal},floor,phase:'lift',yaw,bank:0,pitch:0,speed:0,
   boost:0,fold:0,float:0,afloat,time:0,vy:0,turn:0,view:0,orbit:0,guide:false,trim:22,progress:0,
   aim:{x:0,y:-.27},dive:false}
 if(probe){
   f.skim=skimmer(probe)
   f.cameraTrace=probe.trace
   f.trim=3.7
 }
 if(start.kind==='water')floatRig(f)
 f.distance=f.length=range(f)
 return f
}
function climb(f){
 f.phase='lift'
 f.ashore=false
 f.rush=0
 // Recover to local clearance, even if the last manual trim was a summit.
 f.trim=f.skim?3.7:24
 f.progress=0
 f.vy=f.speed=f.turn=0
 f.local=null
}
export function landHere(f,site){
 if(f.phase!=='cruise'||!site||site.reason)return false
 f.local=site
 f.phase='approach'
 f.guide=false
 f.progress=0
 f.origin={y:f.y,fold:f.fold,pitch:f.pitch,bank:f.bank,duration:Math.max(1.8,(f.y-site.y)/9)}
 f.turn=f.speed=f.vy=0
 return true
}
export function goAround(f){
 f.guide=false
 climb(f)
}
function lower(f,input,dt,ready){
 if(!ready||input.throttle||input.turn||input.lift||input.boost){goAround(f);return}
 const a=f.origin
 f.progress=Math.min(1,f.progress+dt/a.duration)
 const t=M.smootherstep(f.progress,0,1)
 const wet=f.local.kind==='water'
 f.float=wet?M.smootherstep(f.progress,.22,.95):0
 f.y=mix(a.y,wet?waterline(f):f.local.y+1.84,t)
 f.fold=a.fold*(1-M.smoothstep(f.progress,0,.65))
 f.boost*=Math.exp(-5*dt)
 f.pitch=a.pitch*(1-t)
 f.bank=a.bank*(1-t)
 if(f.progress===1){
   if(wet)floatRig(f)
   else f.phase='landed'
 }
}
export function retarget(f,goal){
 if(f.phase==='approach')climb(f)
 f.goal={...goal}
 f.distance=range(f)
 f.length=Math.max(f.distance,1)
}
function descend(f,dt,ready){
 const a=f.origin
 // Approach horizontally above the clearance envelope, then lower vertically.
 // If the spot changes under us, climb clear before crossing to the new pad.
 if(!f.guide||a.padX!==f.goal.x||a.padZ!==f.goal.z){climb(f);return}
 if(!ready&&f.progress>=.48){
   if(f.progress>.49)climb(f)
   return
 }
 f.progress=Math.min(1,f.progress+dt/a.duration)
 const t=f.progress,b=M.smootherstep(t,0,.48)
 f.x=mix(a.x,f.goal.x,b)
 f.z=mix(a.z,f.goal.z,b)
 f.y=mix(a.y,f.goal.y+1.84,M.smootherstep(t,.48,1))
 f.fold=a.fold*(1.-M.smoothstep(t,.03,.73))
 f.speed=a.speed*(1-b)
 f.boost*=Math.exp(-4*dt)
 f.bank=a.bank*(1.-b)
 f.pitch=a.pitch*(1.-b)-.14*Math.sin(Math.PI*t)
 if(t===1&&ready)f.phase='landed'
}
export function stepFlight(f,input,dt,ready){
 if(f.phase==='landed')return
 f.time+=dt
 const throttle=clamp(input.throttle,-1,1),turn=clamp(input.turn,-1,1)
 const lift=clamp(input.lift,-1,1)
 f.guide=!!input.guide&&!lift&&Math.abs(turn)<.08&&!throttle
 if(f.phase==='water'){
   if(lift>0||f.guide)climb(f)
   else sail(f,dt,throttle,turn,input.boost)
 }else if(f.phase==='lift'){
   if(!f.progress){
     f.launchY=f.y
     f.launchFloat=f.float
     f.launchFold=f.fold
     f.limit=f.skim&&!f.guide?Math.min(175,Math.max(f.y+3.4,f.trim)):Math.max(f.trim,f.floor(f.x,f.z)+2,f.y)
   }
   f.progress=Math.min(1,f.progress+dt/Math.max(1.25,(f.limit-f.launchY)/18))
   const s=M.smootherstep(f.progress,0,1)
   f.float=f.launchFloat*(1-M.smootherstep(f.progress,.06,.89))
   f.y=mix(f.launchY,f.limit,s)
   f.bank*=Math.exp(-6*dt)
   f.fold=mix(f.launchFold,.45,M.smoothstep(s,.5,1))
   f.pitch=-.09*Math.sin(s*Math.PI)
   if(f.progress>=1)f.phase='cruise'
 }else if(f.phase==='cruise'){
   f.under=!!f.skim&&belowSpan(f)
   const tracking=f.guide&&!f.under
   if(f.skim&&tracking&&f.y<f.floor(f.x,f.z)){
     climb(f)
     return
   }
   const error=bearing(f)
   const steer=tracking?clamp(error*2.35,-1,1):-turn
   f.turn=approach(f.turn,steer*(1.65-.52*f.speed/78),tracking?7:4.9,dt)
   f.yaw=wrap(f.yaw+f.turn*dt)
   f.bank=approach(f.bank,-f.turn*(.17+.39*f.speed/78),4.4,dt)
   f.boost=approach(f.boost,Number(input.boost),4.1,dt)
   const demand=throttle<0?0:tracking?Math.max(0,Math.cos(error))*clamp(f.distance/95,.33,1):Math.max(throttle,f.boost)
   f.speed=approach(f.speed,(37+41*f.boost)*demand,throttle<0?4:1.59,dt)
   let x=f.x+Math.sin(f.yaw)*f.speed*dt,z=f.z+Math.cos(f.yaw)*f.speed*dt
   if(f.under){
     const move=clearSpan(f,x,z,dt,f.guide||lift>0)
     x=move.x;z=move.z
   }
   const u=clamp(x,airspace.west,airspace.east),v=clamp(z,airspace.north,airspace.south)
   const manual=f.skim&&!tracking
   if(lift>0&&!f.under)f.trim=Math.max(f.trim,f.y)
   f.trim=clamp(f.trim+(f.under?0:lift)*31*dt,f.skim?3.7:4.5,174)
   if(!manual||f.skim(f,u,v,dt)){f.x=u;f.z=v}
   f.bound=x!==u||z!==v
   if(f.bound)f.speed*=Math.exp(-4*dt)
   f.distance=range(f)
   if(!manual){
     f.avoiding=false;f.rush=0
     f.ground=f.floor(f.x,f.z)
     const altitude=Math.max(f.ground+1.6,tracking?24:f.trim)
     f.vy=approach(f.vy,clamp((altitude-f.y)*4,-32,36),7,dt)
     f.y=clamp(f.y+f.vy*dt,f.ground,175)
   }
   f.fold=approach(f.fold,clamp(.29+f.speed/42,.29,1),3.3,dt)
   f.pitch=approach(f.pitch,clamp(-f.vy*.017+.12*f.speed/78,-.46,.52),5,dt)
   if(tracking&&f.distance<28){
     f.phase='approach';f.progress=0
     f.origin={x:f.x,y:f.y,z:f.z,fold:f.fold,speed:f.speed,bank:f.bank,pitch:f.pitch,
       padX:f.goal.x,padZ:f.goal.z,duration:Math.max(3.5,f.y/15)}
   }
 }else if(f.local)lower(f,input,dt,ready)
 else descend(f,dt,ready)
 f.distance=range(f)
 const angle=f.view===1?-.89:f.view===2?2.56:0
 f.orbit=approach(f.orbit,angle,3.9,dt)
}
const armRay=new Ray()
export function follow(camera,f,aspect){
 const a=f.yaw+f.orbit+f.bank*.24
 const zoom=clamp(1.18/aspect,1,2.35)
 const arm=(8.05+f.fold*1.4+f.boost*1.08)*zoom
 const rush=f.rush||0
 const bob=.038*Math.sin(f.time*3.2)+rush*.043*Math.sin(f.time*31)
 const tilt=M.smoothstep(f.y,12,92)
 const height=(1.65+f.fold*1.44+f.pitch*2.4+tilt*3.8)*zoom
 camera.position.set(f.x-Math.sin(a)*arm,f.y+height+bob,f.z-Math.cos(a)*arm)
 camera.up.set(0,1,0)
 camera.lookAt(f.x,f.y+(.82+f.fold*.29)*zoom,f.z)
 if(f.dive||f.local){
   // A steep sight line shows the footprint beneath the craft. Keep the
   // centre of the reticle clear, including on a narrow portrait display.
   const s=Math.sin(f.yaw),c=Math.cos(f.yaw)
   camera.position.set(f.x-s*6*zoom,f.y+13*zoom,f.z-c*6*zoom)
   camera.lookAt(f.x-s*4*zoom,f.y,f.z-c*4*zoom)
 }else camera.rotateZ(-f.bank*.19)
 if(f.cameraTrace){
   armRay.origin.set(f.x,f.y+.65,f.z)
   armRay.direction.subVectors(camera.position,armRay.origin)
   const distance=armRay.direction.length()
   armRay.direction.normalize()
   const hit=f.cameraTrace(armRay,distance)
   if(hit<distance){
     armRay.at(Math.max(.15,hit-.32),camera.position)
     camera.lookAt(f.x,f.y,f.z)
   }
 }
 camera.fov=46+f.fold*6+f.boost*9+rush*8
 camera.near=.16;camera.far=1800
 camera.updateProjectionMatrix()
}
