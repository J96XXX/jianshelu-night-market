import {makeBoard} from './board.js'
import {makeShadow} from './atmosphere.js'
import {sin,cos,abs,clamp,damp,height} from './world.js'

export function skateboard(scene,world,sound){
 const model=makeBoard(),{root,wheels}=model
 const shadow=makeShadow(scene,.66,1.28)
 const v={skate:true,car:false,id:-1000,model,shadow,steer:0,speed:0,vy:0,lift:0,push:0}
 scene.add(root)
 function hide(){
   root.visible=shadow.visible=false
   v.lift=v.vy=v.speed=v.steer=v.push=0
 }
 hide()
 function fits(x,z,a){
   for(const k of [0,-.31,.31]){
     const px=x+sin(a)*k,pz=z-cos(a)*k
     if(world.blocked(px,pz,k?.145:.24))return false
   }
   return true
 }
 function place(p,angle){
   if(!fits(p.x,p.z,angle))return false
   hide()
   v.x=p.x;v.z=p.z;v.a=angle
   root.visible=shadow.visible=true
   drive(0,0,0)
   return true
 }
 function pop(){
   if(v.vy||v.lift)return
   v.vy=3.94
   v.push=0
   sound.deck(true)
 }
 function drive(throttle,steer,dt){
   v.steer=damp(v.steer,clamp(steer,-1,1),10,dt)
   if(v.vy||v.lift){
     v.vy-=13.6*dt
     v.lift+=v.vy*dt
     if(v.lift<=0){
       v.lift=v.vy=0
       sound.deck(false)
     }
   }else{
     if(throttle>0&&v.speed<8.3||v.push>0){
       v.push+=dt*(1.43+v.speed*.046)
       if(v.push>=1)v.push=0
     }
     const push=Math.max(0,sin((v.push-.1)*Math.PI*1.6))
     const accel=throttle<0?10*throttle:Math.min(1,throttle)*(2.35+push*4.9)
     v.speed=clamp(v.speed+(accel-.52-.008*v.speed*v.speed-abs(v.steer)*.42)*dt,0,8.5)
   }
   const a=v.a+dt*v.steer*(v.lift?.84:2.55-.085*v.speed)
   if(fits(v.x,v.z,a))v.a=a
   const nx=v.x+sin(v.a)*v.speed*dt,nz=v.z-cos(v.a)*v.speed*dt
   let impact=0
   if(fits(nx,nz,v.a)){v.x=nx;v.z=nz}
   else{impact=v.speed;v.speed=0;v.push=0}
   const y=height(v.x,v.z)
   root.position.set(v.x,y+v.lift,v.z)
   root.rotation.set(v.vy*v.lift*.082,-v.a,-v.steer*.047,'YXZ')
   shadow.position.set(v.x,y+.009,v.z)
   shadow.rotation.order='YXZ'
   shadow.rotation.y=-v.a
   for(const w of wheels)w.rotation.x-=v.speed*dt/.029
   return impact
 }
 return {v,hide,place,pop,drive}
}
