import {bridgeX,bridgeStart} from '../../island.js'

// Main arch, stations 320..400. The deck is at 13.8 m. Leave eight
// metres at each end for footings and an escape lane on either side.
const mid=bridgeStart+360
export function belowSpan(f){
 return f.y<6.5&&Math.abs(f.x-bridgeX)<10&&Math.abs(f.z-mid)<=32
}
export function clearSpan(f,x,z,dt,rise){
 const side=f.x<bridgeX?-1:1
 if(rise||Math.abs(z-mid)>32)return {x:f.x+side*12*dt,z:f.z}
 return {x,z}
}

// Sample only the current corridor. The much wider, pre-swept field remains
// available to the autopilot. Share metre posts between overlapping steps.
export function skimmer(probe){
 const points=new Map(),pads=new Map()
 let version
 function height(x,z){
   const key=x+z*2048
   if(points.has(key))return points.get(key)
   const q=probe.surface(x,z)
   let y=q?.y??0
   if(q?.kind==='ridge'&&probe.wooded(x,z,.6))y+=5.6
   points.set(key,y)
   return y
 }
 function pad(x,z){
   x=Math.round(x);z=Math.round(z)
   const key=x+z*2048
   if(pads.has(key))return pads.get(key)
   let h=0
   for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)h=Math.max(h,height(x+i,z+j))
   pads.set(key,h)
   return h
 }
 return (f,x,z,dt)=>{
   if(version!==probe.version||points.size>4096){
     version=probe.version
     points.clear();pads.clear()
   }
   const s=Math.sin(f.yaw),c=Math.cos(f.yaw)
   const channel=f.y<6.5&&Math.abs(f.x-bridgeX)<43&&Math.abs(f.z-mid)<=32&&Math.abs(z-mid)<=32
   const ground=channel?((u,v)=>Math.abs(v-mid)<35?0:pad(u,v)):pad
   const here=ground(f.x,f.z),next=ground(x,z)
   // Clear the hull before translating. When the slope exceeds the climb
   // rate, bleed speed and climb in place; turning away releases the brake.
   const limit=Math.max(here,next)+3.15
   let target=Math.max(f.under?3.7:f.trim,limit+.55)
   if(f.speed>.1){
     for(let d=2;d<=Math.min(26,4+f.speed*.32);d+=4){
       const h=ground(x+s*d,z+c*d)
       target=Math.max(target,h+3.7-20*d/Math.max(f.speed,7))
     }
   }
   const dy=target-f.y
   const rate=Math.max(-27,Math.min(33,dy*4))
   f.vy+=(rate-f.vy)*(1-Math.exp(-8*dt))
   f.y=Math.min(175,Math.max(f.y+f.vy*dt,Math.min(limit,f.y+33*dt)))
   if(f.under){
     f.y=Math.min(f.y,6.45)
     f.vy=Math.min(f.vy,0)
   }
   f.ground=here
   f.avoiding=next+2.85>f.y&&next>=here-.03
   if(f.avoiding)f.speed*=Math.exp(-5*dt)
   f.rush=Math.min(1,Math.max(0,(f.speed-22)/50))*Math.max(0,1-(f.y-here)/19)
   return !f.avoiding
 }
}
