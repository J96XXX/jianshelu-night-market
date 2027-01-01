import {MathUtils as M} from 'three'
import {seaHeight} from '../ocean/index.js'

export const waterline=f=>seaHeight(f.x,f.z,f.time)+1.18
export function floatRig(f){
 f.local=null
 f.phase='water'
 f.float=1
 f.fold=f.pitch=f.bank=f.vy=f.boost=f.rush=0
 f.y=waterline(f)
}

// Powered twin hulls. Differential thrust keeps the craft steerable even
// against a quay. Resolve the tangent independently along each shore axis.
export function sail(f,dt,throttle,turn,boost){
 f.turn=M.damp(f.turn,-turn*(1.43-.026*f.speed),4.5,dt)
 f.yaw+=f.turn*dt
 const s=Math.sin(f.yaw),c=Math.cos(f.yaw)
 f.boost=M.damp(f.boost,+!!boost,3.4,dt)
 f.speed=M.damp(f.speed,throttle<0?0:(15+9*f.boost)*Math.max(throttle,f.boost),
   throttle<0?4:throttle||boost?1.2:.74,dt)
 const dx=s*f.speed*dt,dz=c*f.speed*dt
 f.ashore=false
 if(f.speed>.01){
   const x=f.x+dx,z=f.z+dz
   if(f.afloat(x,z)){f.x=x;f.z=z}
   else{
     let normal=1
     if(f.afloat(x,f.z)){f.x=x;normal=c*c}
     else if(f.afloat(f.x,z)){f.z=z;normal=s*s}
     f.ashore=true
     f.speed*=Math.exp(-10*normal*dt)
   }
 }
 const wave=(a,b)=>seaHeight(f.x+a,f.z+b,f.time)
 f.y=waterline(f)+.065*f.speed/24
 f.pitch=M.damp(f.pitch,(wave(-s,-c)-wave(s,c))*.36-.003*f.speed,6,dt)
 f.bank=M.damp(f.bank,(wave(c,-s)-wave(-c,s))*.31-.008*f.turn*f.speed,6,dt)
}
