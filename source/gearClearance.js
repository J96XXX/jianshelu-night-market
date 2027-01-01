import {Vector3} from 'three'
import {BOW} from './equipment.js'

// Wrist-local shaft of the single merged carry model. The casting rig owns
// its own pose. Never move the player, change the grip or scale the mesh.
const shaft=new Vector3(0,.34,-.94).normalize(),dir=new Vector3()
const rest=Math.atan2(.34,.94),length=1.81
// Raise the wrist first. Under a low ceiling turn the rod along the wall.
const poses=[[0,.55],[0,1.07],[0,1.55],[-1.57,.43],[1.57,.43],[-2.14,.23],[2.14,.23]]
export function carryRod(holder,player,wall,dt){
 const parent=holder.parent
 parent.updateWorldMatrix(true,false)
 const m=parent.matrixWorld.elements
 const pitch=Math.atan2(-m[9],m[5]),c=Math.cos(pitch),s=Math.sin(pitch)
 const floor=Math.asin(Math.max(-1,Math.min(1,(player.y+.2-m[13])/length)))
 let elevation=Math.max(floor,-.34,Math.min(1.44,rest+pitch)),yaw=0
 function fits(turn,lift){
   const x=-Math.sin(turn)*Math.cos(lift)
   const up=Math.sin(lift),forward=-Math.cos(turn)*Math.cos(lift)
   const y=c*up+s*forward,z=c*forward-s*up
   dir.set(x,y,z)
   const dx=m[0]*x+m[4]*y+m[8]*z,dy=m[1]*x+m[5]*y+m[9]*z,dz=m[2]*x+m[6]*y+m[10]*z
   for(let i=12;i>0;i--){
     const t=length*i/12
     if(wall(m[12]+dx*t,m[14]+dz*t,.071,m[13]+dy*t))return false
   }
   return true
 }
 if(!fits(yaw,elevation)){
   for(const pose of poses){
     yaw=pose[0];elevation=pose[1]
     if(fits(yaw,elevation))break
   }
 }
 // Ease out of avoidance only along a clear path. Remember no world matrices.
 const pose=holder.userData
 if((pose.turn||pose.raised)&&!yaw&&elevation<1.5){
   const k=Math.min(1,dt*10)
   const lo=pose.elevation+(elevation-pose.elevation)*k,side=pose.turn*(1-k)
   if(Math.abs(side)>.01||lo>elevation+.01){
     if(fits(side,lo)){yaw=side;elevation=lo}
     else fits(yaw,elevation)
   }
 }
 pose.raised=elevation>Math.max(floor,-.34,rest+pitch)+.02
 pose.turn=yaw;pose.elevation=elevation
 holder.quaternion.setFromUnitVectors(shaft,dir)
}

// A bow has three projecting parts (both limbs and the arrow). Near a
// partition turn the wrist sideways, keeping the hand on the same grip.
const bowEnds=[[.026,.045,-.65],[0,.69,.13],[0,-.69,.13]]
const clubEnd=[[0,.52,-.26]]
export function tuckWeapon(holder,k,wall,dt){
 const parent=holder.parent
 parent.updateWorldMatrix(true,false)
 const m=parent.matrixWorld.elements,ends=k===BOW?bowEnds:clubEnd
 const pitch=Math.atan2(-m[9],m[5])
 function fits(turn){
   holder.rotation.set(-pitch*Math.abs(turn),-Math.PI*.5*turn,0)
   for(const end of ends){
     dir.fromArray(end).applyQuaternion(holder.quaternion)
     const dx=m[0]*dir.x+m[4]*dir.y+m[8]*dir.z
     const dy=m[1]*dir.x+m[5]*dir.y+m[9]*dir.z
     const dz=m[2]*dir.x+m[6]*dir.y+m[10]*dir.z
     for(let i=5;i>0;i--){
       const u=i*.2
       if(wall(m[12]+dx*u,m[14]+dz*u,.067,m[13]+dy*u))return false
     }
   }
   return true
 }
 const old=holder.userData.turn||0
 const turn=Math.sign(old)*Math.max(0,Math.abs(old)-dt*5)
 // Test the neutral pose first. Easing toward a still blocked pose
 // every frame would make the weapon repeatedly pop back against the wall.
 if(fits(0)){
   if(turn&&fits(turn))holder.userData.turn=turn
   else {holder.rotation.set(0,0,0);holder.userData.turn=0}
 }else if(fits(1))holder.userData.turn=1
 else if(fits(-1))holder.userData.turn=-1
 else {holder.rotation.set(0,0,0);holder.userData.turn=0}
}
