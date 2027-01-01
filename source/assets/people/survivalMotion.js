import {BOW,CLUB,MACHETE} from '../../equipment.js'
import {Group,MathUtils,Vector3} from 'three'

const {damp,smoothstep,clamp}=MathUtils
const {PI,sin,cos}=Math

// The auxiliary phalanges all use their wrist frame in the converted bind
// pose. Find the curl axis from the palm instead of mirroring Euler angles.
function hand(model,right){
 const side=right?'r':'l',get=name=>model.getObjectByName(name+'_'+side)
 const axis=get('pinky_metacarpal').position.clone().sub(get('index_metacarpal').position).normalize()
 if(right)axis.negate()
 const fingers=[]
 for(const finger of ['index','middle','ring','pinky']){
  for(let n=1;n<=3;n++){
   const joint=get(finger+'_0'+n)
   fingers.push({joint,rest:joint.quaternion.clone(),flex:[0,.34,.68,.38][n]})
  }
 }
 let grip=0
 return (dt,hold)=>{
  const target=hold?1:0
  if(!target&&!grip)return
  grip=damp(grip,target,19,dt)
  if(grip<.0001)grip=0
  for(const {joint,rest,flex} of fingers){
   joint.quaternion.copy(rest)
   joint.rotateOnAxis(axis,grip*flex)
  }
 }
}

// Layer only visual corrections after the original clip, foot IK and prop
// solver. bodyMotion.restore owns the underlying limb pose on the next tick.
export function survivalMotion(hero,model,meshes,motion){
 const left=hand(model,false),right=hand(model,true)
 const face=meshes.m024_head,pack=meshes.m024_pack
 const legs=['L','R'].map(side=>['Thigh','Calf','Foot'].map(k=>model.getObjectByName('Bip01_'+side+'_'+k)))
 let airborne=false,impact=0,call=0,clock=0
 function pose(dt,phase,run,jump,vy,state){
  clock+=dt
  const blink=clock%4.37
  face.morphTargetInfluences[0]=blink>3.81&&blink<3.99?sin(PI*(blink-3.81)/.18)**2:0
  const step=state.boarding,seated=step?!step.bike&&step.seated>.42:state.ride?.car
  // Allow for the extra hair volume under low roofs. Match the slide clock
  // on both sides of the seat handover and leave the physics root alone.
  model.position.y-=.014*(step?(step.bike?0:step.seated):state.ride?.car?1:0)
  const mounted=state.mount!=null
  pack.visible=!(seated||state.seat||state.sleep||state.watching?.sit||mounted&&state.mount>.5)
  const busy=(step?(step.bike?step.grab>.35:step.u>.24):state.ride)||state.fishing||mounted
  const held=!step&&state.gun
  const support=held&&held!==CLUB&&held!==MACHETE&&(held!==BOW||state.drawAt!=null)
  left(dt,busy||state.inHand||support)
  right(dt,busy||held)
  if(airborne&&!jump)impact=.29
  airborne=jump>0&&!mounted
  impact=Math.max(0,impact-dt)
  call=Math.max(0,call-dt)
  if(mounted){
   const grab=smoothstep(state.mount,.02,.57),tuck=smoothstep(state.mount,.31,.91)
   motion.arm(true,1.33*grab,.53*tuck,-.32*grab,.13*grab)
   motion.arm(false,1.05*grab,.52*tuck,-.33*grab,.16*grab)
   motion.head.rotateZ(-.22*grab+.29*tuck)
   motion.chest.rotateZ(.27*tuck)
   legs[1][0].rotateZ(.43*tuck)
   legs[0][0].rotateZ(.58*tuck)
   return
  }
  if(step?.bike){
   motion.head.rotateX(-.17*step.side*step.swing)
   motion.head.rotateZ(-.13*step.swing)
   return
  }
  if(step){
   const reach=sin(PI*step.seated)
   const latch=sin(PI*step.fold)
   motion.head.rotateX(-step.side*.34*(reach+.45*latch))
   motion.head.rotateZ(.22*reach)
   motion.chest.rotateX(-step.side*.16*latch)
   if(!state.aim)motion.arm(step.side>0,.52*latch+.18*reach,.33*reach,.35*latch)
   return
  }
  if(busy||state.seat||state.watching||state.sleep||state.down||state.reaction||state.dancing)return
  const free=!state.gun&&!state.inHand&&!state.bump
  if(jump>0){
   const lift=smoothstep(jump,0,.17),arc=clamp(vy/4,-1,1)
   motion.head.rotateZ(lift*(.04-.11*arc))
   if(free){
    motion.arm(false,lift*(.22+.26*arc),.33*lift)
    motion.arm(true,lift*(-.18-.15*arc),.26*lift)
   }
   return
  }
  if(impact>0){
   const weight=sin(PI*impact/.29)
   motion.chest.rotateZ(.115*weight)
   motion.head.rotateZ(-.078*weight)
   // Preserve the moving foot locks. A stationary landing can also bend
   // both knees symmetrically with a matching vertical hip displacement.
   const bend=.25*weight*(1-smoothstep(state.footSpeed||0,0,.55))
   for(const [thigh,knee,ankle] of legs){
    thigh.rotateZ(bend)
    knee.rotateZ(-2*bend)
    ankle.rotateZ(bend)
   }
   model.position.y-=.79*(1-cos(bend))
  }
  if(!free||state.toggleUntil>state.time)return
  if(call>0){
   const salute=sin(PI*call/.7)**2
   motion.arm(true,.68*salute,1.29*salute,.17*salute,.55*salute)
   motion.head.rotateZ(-.17*salute)
  }else if(run>.001){
   const arc=-.23*run*cos(phase)
   motion.arm(true,arc-.29*run,.83*run,.07*run,.13*run)
   motion.arm(false,-arc-.29*run,.83*run,.07*run,.13*run)
   motion.chest.rotateZ(.112*run)
   motion.head.rotateZ(-.071*run)
  }
 }

 // The flight controller switches scenes immediately. Borrow just the skin
 // for the climb, leaving the player, collision and camera clocks untouched.
 function embark(root){
  const pivot=new Group(),start=hero.root.position.clone(),end=new Vector3()
  const carry=hero.carry.visible
  hero.carry.visible=false
  root.add(pivot)
  pivot.add(model)
  let elapsed=0
  function release(){
   hero.root.add(model)
   hero.carry.visible=carry
   pivot.removeFromParent()
   pack.visible=true
   hero.skin.update(.4,0,0,0,0,{time:clock})
  }
  function advance(dt,rig){
   elapsed+=dt
   const t=Math.min(1,elapsed/.69)
   if(t===1){release();return false}
   // Aim at the near side of the armor, rising before closing the gap.
   const dx=start.x-rig.position.x,dz=start.z-rig.position.z
   const span=Math.max(.01,Math.hypot(dx,dz))
   end.set(dx*.33/span,-.72,dz*.33/span).add(rig.position)
   pivot.position.lerpVectors(start,end,smoothstep(t,.08,1))
   pivot.position.y+=.33*sin(PI*t)**2
   const a=Math.atan2(dx,dz),turn=a-hero.root.rotation.y
   pivot.rotation.y=hero.root.rotation.y+Math.atan2(sin(turn),cos(turn))*smoothstep(t,0,.35)
   hero.skin.update(dt,0,0,.25,2-4*t,{time:clock,mount:t})
   return true
  }
  return {release,advance}
 }
 return {pose,embark,signal(){call=.7},land(){impact=.29}}
}
