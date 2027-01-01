// Travel is normalized, 0 closed, 1 fully retracted into the sill.
// Only a deliberate jump passes the sill. Keep the large drop out of
// the ground walker and check the landing before leaving the edge.
export const glass={half:6.43,z:4.81,h:2.62}
export function advanceGlass(bay,dt){
 const step=dt/1.32
 bay.window=bay.lower?Math.min(1,bay.window+step):Math.max(0,bay.window-step)
}
export function atWindow(x,z){
 return Math.abs(x)<glass.half-.25&&z>=3.14&&z<4.65
}
export function jumpOut(p,X,Z,world,height){
 if(!p.deck||!atWindow(p.x-X,p.z-Z))return
 const z=Z+9.15
 const floor=height(p.x,z),drop=p.y-floor
 if(drop<2||drop>5)return
 for(let d=-.9;d<=.91;d+=.3){
   if(world.blocked(p.x,z+d,.32)||world.people?.some(q=>!q.offDuty&&Math.hypot(p.x-q.x,z+d-q.z)<.72))return
 }
 const launch=2.58
 return {z,from:p.z,y:p.y,floor,launch,time:0,duration:(launch+Math.sqrt(launch*launch+23.6*drop))/11.8}
}
export function fallStep(p,path,dt){
 const t=path.time=Math.min(path.duration,path.time+dt)
 p.z=path.from+(path.z-path.from)*t/path.duration
 p.y=path.y+(path.launch-5.9*t)*t
 if(t<path.duration)return false
 p.y=path.floor
 p.deck=false
 return true
}
