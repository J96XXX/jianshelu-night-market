import * as T from 'three'
import {walkSurface} from './landing.js'

// The hero and the island streamer have a single owner at a time. Outside
// the original street atlas, never run street contacts through the roof.
export function explorer({hero,state,sound,camera,root,scene,look,probe,joy,held}){
 const p=state.player,dir=new T.Vector3(),ray=new T.Ray()
 let time=0,phase=0
 const shadow=new T.Mesh(new T.CircleGeometry(.4,20),new T.MeshBasicMaterial({
   color:0x092236,transparent:true,depthWrite:false,opacity:.38}))
 shadow.rotation.x=-Math.PI/2
 function frame(site,dt){
   time+=dt
   look?.tick(dt,false)
   state.yaw+=(held('ArrowRight')-held('ArrowLeft'))*dt*1.95
   state.pitch=T.MathUtils.clamp(state.pitch+(held('ArrowDown')-held('ArrowUp'))*dt*1.3,-.8,1.15)
   const a=state.yaw,c=Math.cos(a),s=Math.sin(a)
   const f=held('KeyW')-held('KeyS')+joy.y,r=held('KeyD')-held('KeyA')+joy.x
   const speed=held('ShiftLeft')||held('ShiftRight')?4.7:2.65
   const k=dt*speed/Math.max(1,Math.hypot(f,r))
   const x=p.x,z=p.z
   const d=walkSurface(p,(f*s+r*c)*k,(r*s-f*c)*k,site,probe)
   const pace=dt?d/dt:0
   if(d)p.a=Math.atan2(p.x-x,z-p.z)
   if(hero){
     hero.root.rotation.set(0,-p.a,0)
     const before=phase
     phase+=hero.skin.stride(dt,d)
     if(Math.floor(before/Math.PI)!==Math.floor(phase/Math.PI))sound.foot(p,state.climate.sky)
     hero.skin.update(dt,phase,pace,0,0,{...state,time:state.time+time,gun:0,stepForward:1,stepSide:0,
       footSpeed:pace,sprinting:pace>3,stairZ:undefined})
   }
   shadow.position.set(p.x,p.y+.025,p.z)
   const tilt=state.pitch,arm=state.view===2?5:3.65
   ray.origin.set(p.x,p.y+1.5,p.z)
   dir.set(-s*Math.cos(tilt),Math.sin(tilt),c*Math.cos(tilt)).normalize()
   ray.direction.copy(dir)
   let distance=probe.trace(ray,arm)
   // Stop a trailing camera in front of the parked fuselage.
   const near=ray.intersectSphere(new T.Sphere(new T.Vector3(site.x,site.y+1.9,site.z),1.19),dir)
   if(near)distance=Math.min(distance,ray.origin.distanceTo(near))
   if(state.view===1)distance=0
   if(hero)hero.root.visible=distance>1
   camera.position.copy(ray.origin).addScaledVector(ray.direction,Math.max(0,distance-.2))
   camera.rotation.set(-tilt-.08,-a,0,'YXZ')
   camera.near=.055;camera.far=1800;camera.fov=62
   camera.updateProjectionMatrix()
   return {x:p.x,y:p.y+1.5,z:p.z,time,yaw:Math.PI-a,speed:0}
 }
 return {frame,enter(){
   root.add(shadow)
   if(hero)root.add(hero.root)
 },leave(){
   root.remove(shadow)
   if(hero&&hero.root.parent===root)scene.add(hero.root)
 }}
}
