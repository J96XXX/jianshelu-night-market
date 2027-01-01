import {MathUtils} from 'three'
import {rocketboxLegs} from '../../heroSkin.js'
import {stride} from '../../gait.js'
import {dressGuest,guestLooks} from './look.js'

const {damp,smoothstep}=MathUtils
const tau=Math.PI*2

export function guestCast(pool,cast,index,role){
 if(!pool.guest||cast.gender!=='female'||cast.age!=='adult')return cast
 if(role?role!=='visitor'||index%3!==0:!guestLooks.includes(index))return cast
 return Object.freeze({...cast,model:'Female_Adult_Army'})
}

// One pose clock for the clip, two-link foot placement and swing. Keep
// jump and vehicle transforms under bodyMotion and the existing game physics.
export function guestRig(root,model,index,motion,speech){
 const wardrobe=dressGuest(model,index)
 const legs=rocketboxLegs(root,model,true)
 const jaw=model.getObjectByName('jaw'),rest=jaw.quaternion.clone()
 let run=0,planted=false,previous
 const speechRig={
  clear(){speech.clear();jaw.quaternion.copy(rest)},
  speak(kind,t,level,...args){
   speech.speak(kind,t,level,...args)
   jaw.quaternion.copy(rest)
   jaw.rotateX(.18*level)
  }
 }
 function prepare(t,ride,jump,state){
  planted=!(ride||jump>0||state.boarding||state.sit||state.seat||state.down||
   state.recline||state.reaction?.impact||state.islandActivity==='cycle'||state.islandActivity==='sun')
  const reset=previous==null||t<previous||t-previous>.24
  legs.restore(!planted||reset)
  if(reset)run=0
  previous=t
  return planted
 }
 function step(dt,phase,speed,moving){
  run=damp(run,planted?smoothstep(speed,1.85,3.27):0,14,dt)
  if(!planted||moving<.001)return
  legs.apply(((phase/tau)%1+1)%1,stride(speed),moving,run,0,1)
 }
 function lift(moving,state,jump){
  // The native idle and the planted ankle solver have different sole heights.
  const h=.051-.030*moving
  if(planted)return h
  if(state.boarding)return h*(1-state.boarding.fold)
  if(jump>0)return h*(1-smoothstep(jump,0,.2))
  return 0
 }
 function swing(phase,moving,state){
  const door=state.boarding
  if(door){
   // Look into the cabin, duck the door frame and reach with the near hand.
   // Reverse the same arc on exit. The vehicle owns all root displacement.
   const reach=Math.sin(Math.PI*door.seated)
   motion.head.rotateX(-door.side*.28*reach)
   motion.head.rotateZ(.21*reach)
   motion.arm(door.side>0,.36*reach,.24*reach,.22*reach)
   return
  }
  if(!planted||state.gun||state.bump||state.reaction||state.islandActivity||state.dancing)return
  const w=run*moving
  if(w<.001)return
  const arc=-.26*w*Math.cos(phase)
  motion.arm(true,arc-.31*w,.87*w,.058*w,.16*w)
  motion.arm(false,-arc-.31*w,.87*w,.058*w,.16*w)
  motion.chest.rotateZ(.13*w)
  motion.head.rotateZ(-.078*w)
 }
 return {speechRig,prepare,step,lift,swing,setBeach(on){wardrobe(on);previous=undefined}}
}
