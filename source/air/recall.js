import {MathUtils as M,Ray} from 'three'
import {elevated} from './landing.js'

const {sin,cos,abs,PI,hypot}=Math
// Probe in view order, then widen the ring. Never send a pedestrian to
// another storey, or put the only available craft out of reach offshore.
export function findPad(player,yaw,layer,probe,sites,world){
 const ray=new Ray()
 ray.origin.set(player.x,player.y+1.4,player.z)
 for(const radius of [3.45,2.85,4,5.6,8,11]){
   for(let i=0;i<16;i++){
     const a=yaw+(i%2?-1:1)*Math.ceil(i/2)*PI/8
     const u=sin(a),v=-cos(a),x=player.x+u*radius,z=player.z+v*radius
     const q=probe.surface(x,z)
     if(!q||(layer?q.kind!==layer:elevated(q.kind)))continue
     const wet=q.kind==='water'
     if(wet?(radius>3.9||player.y>3.1):abs(q.y-player.y)>.66*radius)continue
     ray.direction.set(x-player.x,q.y-player.y,z-player.z)
     const length=ray.direction.length()
     ray.direction.normalize()
     if(probe.trace(ray,length)<length-.1)continue
     let clear=true,last=player.y
     for(let d=.42;!wet&&d<radius-1;d+=.42){
       const b=player.x+d*u,c=player.z+d*v,r=probe.surface(b,c)
       if(!r||abs(r.y-last)>.32||(layer?r.kind!==layer||layer==='ridge'&&probe.wooded(b,c,.28):
         elevated(r.kind)||r.kind==='water'||world.blocked(b,c,.27))){clear=false;break}
       last=r.y
     }
     if(!clear)continue
     const site=sites.inspect(x,z,wet?Math.atan2(u,v):Math.atan2(-u,-v))
     if(!site.reason)return site
   }
 }
}

// Approach along a high horizontal leg, brake above the checked column,
// then extend the outriggers or settle onto the landing gear.
export function incoming(site,floor){
 const dx=sin(site.yaw)*22,dz=cos(site.yaw)*22
 const high=Math.max(site.y+17,floor(site.x,site.z)+9,floor(site.x-dx,site.z-dz)+9)
 const wet=site.kind==='water',duration=1.8+high/55
 return {site,time:0,duration,pose(){
   const t=Math.min(1,this.time/duration)
   const leg=1-M.smootherstep(t,0,.34),drop=M.smootherstep(t,.34,1)
   return {...site,x:site.x-leg*dx,z:site.z-leg*dz,y:M.lerp(high,site.y+(wet?1.18:1.9),drop),
     pitch:-.16*leg,bank:0,boost:leg,fold:.96*leg,float:wet?M.smootherstep(t,.53,.96):0,time:this.time}
 }}
}
export function canReach(p,pad,trace){
 if(!pad||hypot(p.x-pad.x,p.z-pad.z)>4.001)return false
 const dy=pad.y-(p.y??pad.y)
 if(abs(dy)>(pad.kind==='water'?3.1:2))return false
 const ray=new Ray()
 ray.origin.set(p.x,(p.y??pad.y)+1.45,p.z)
 ray.direction.set(pad.x-p.x,dy,pad.z-p.z)
 const length=ray.direction.length()
 ray.direction.normalize()
 return trace(ray,length)>=length-.12
}
