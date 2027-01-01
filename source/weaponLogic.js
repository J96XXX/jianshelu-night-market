import {bowDamage,arrowSpeed} from './equipment.js'

const hypot=Math.hypot

// Three-step melee timing is shared by the stick and machete. A pause longer
// than the combo window starts a fresh opening swing.
export function nextMeleeCombo(state,time,window=.82){
 const previous=state.meleeLastAt??-Infinity
 const step=time-previous<=window?(state.meleeCombo||0)%3+1:1
 state.meleeCombo=step
 state.meleeLastAt=time
 return step
}

export function meleeArcHit(origin,forward,target,{range=2.7,arc=1.15}={}){
 const dx=target.x-origin.x,dz=target.z-origin.z
 const distance=hypot(dx,dz)
 if(!distance||distance>range)return false
 const dot=(dx*forward.x+dz*forward.z)/distance
 return dot>=Math.cos(arc)
}

export function bowShot(power){
 const charge=Math.max(0,Math.min(1,power))
 return {power:charge,damage:bowDamage(charge),speed:arrowSpeed(charge),consumed:1}
}
