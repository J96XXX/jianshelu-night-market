import {mounts,reloadMotion,recoil,supportPoint} from './assets/vehicles-weapons/weapons.js'
import {rideHands} from './assets/vehicles-weapons/ride.js'
import {BOW,CLUB,MACHETE,drawDrop,bowPower} from './equipment.js'
import {pageAngle} from './leisure.js'
import {bed,sofa} from './homeLayout.js'
import * as T from 'three'
import {rodLift} from './anglingRules.js'
const {sin,cos,PI,min,max,abs}=Math
const {smoothstep,damp,clamp}=T.MathUtils
const X=new T.Vector3(1,0,0)

// Bip01 has X along the limb, -Z flexes elbows and knees. Always restore the
// sample before advancing the mixer, even for equal or paused animation times.
export function bodyMotion(model,grip,carry){
 const get=name=>model.getObjectByName('Bip01_'+name)
 const spine=get('Spine'),chest=get('Spine2'),head=get('Head'),pelvis=get('Pelvis')
 const parentQ=new T.Quaternion(),deltaQ=new T.Quaternion()
 const saved=new Map(),weights={}
 const q=new T.Quaternion(),base=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),PI)
 const v=new T.Vector3(),local=new T.Matrix4()
 // The flared skirt extends beyond the hip joint on the casual template.
 const skirt=model.name==='Rocketbox_Female_Adult_16'
 const contacts=[[pelvis,skirt?.227:.173],[chest,.16],[head,.135]]
 const limbs=[-1,1].map(s=>{
  const part=name=>get((s<0?'L_':'R_')+name)
  const [arm,elbow,wrist,thigh,knee,foot,toe]=['UpperArm','Forearm','Hand','Thigh','Calf','Foot','Toe0'].map(part)
  contacts.push([arm,.062],[knee,.075],[foot,.096],[toe,.014])
  return {s,arm,elbow,wrist,thigh,knee,foot,toe}
 })
 for(const bone of [spine,chest,head,...limbs.flatMap(l=>[l.arm,l.elbow,l.wrist,l.thigh,l.knee,l.foot])])saved.set(bone,bone.quaternion.clone())
 limbs[0].wrist.add(carry)
 limbs[1].wrist.add(grip)
 grip.position.x=.078
 carry.position.x=.07
 // Bound angular velocity through contact changes and IK singularities. The
 // previous rendered pose is distinct from the unmodified mixer sample.
 const previous=new Map()
 for(const bone of saved.keys())previous.set(bone,bone.quaternion.clone())
 let applied=false,dt=0,first=true,settle=0,active=false
 function smoothContact(reaction){
  if(reaction)settle=.32
  if(settle<=0)return
  settle=max(0,settle-dt)
  for(const [bone,last] of previous){
   last.rotateTowards(bone.quaternion,dt*8.5)
   bone.quaternion.copy(last)
  }
 }
 function restore(){
  if(applied)for(const [bone,raw] of saved){
   previous.get(bone).copy(bone.quaternion)
   bone.quaternion.copy(raw)
  }
  applied=false
  model.position.set(0,.002,0)
  model.rotation.set(0,PI,0)
 }
 function blend(name,target,rate=13){
  const w=first?+target:damp(weights[name]||0,+target,rate,dt)
  return weights[name]=w<.0001?0:w
 }
 function socket(node,pitch=0,yaw=0){
  // Props follow the wrist position but don't inherit the Bip01 hand twist.
  node.parent.getWorldQuaternion(q).invert()
  node.quaternion.multiplyQuaternions(q,model.parent.getWorldQuaternion(node.quaternion))
  node.rotateY(yaw)
  node.rotateX(pitch)
 }
 function arm(l,raise,bend,out=0,across=0){
  l.arm.rotateY(l.s*out)
  l.arm.rotateZ(-raise)
  l.elbow.rotateY(-l.s*across)
  l.elbow.rotateZ(-bend)
 }
 function leg(l,lift,bend,spread=0){
  l.thigh.rotateY(-l.s*spread)
  l.thigh.rotateZ(lift)
  l.knee.rotateZ(-bend)
  l.foot.rotateZ(bend-lift)
 }
 function carryPose(kind,eat){
  arm(limbs[0],kind==='bag'?.08:.38+eat*.44,kind==='bag'?0:.82+.42*eat,.08,.4*eat)
  socket(carry,eat*.45)
 }
 // Aim a limb's long axis in actor space while retaining the clip's twist.
 // Solve upper limb first so the elbow/knee sees its parent's new transform.
 function direct(bone,x,y,z,w){
  if(w<=0)return
  bone.getWorldQuaternion(q).invert().multiply(model.parent.getWorldQuaternion(parentQ))
  v.set(x,y,z).normalize().applyQuaternion(q)
  q.setFromUnitVectors(X,v)
  bone.quaternion.multiply(deltaQ.identity().slerp(q,w))
 }
 // Two-link reach in player space. Bias the elbow down and out so a
 // wrist can cross the body to turn a page without folding through the ribs.
 const axis=new T.Vector3(),joint=new T.Vector3(),shoulder=new T.Vector3()
 function reach(l,x,y,z,w){
   if(!w)return
   model.parent.worldToLocal(l.arm.getWorldPosition(shoulder))
   axis.set(x,y,z).sub(shoulder)
   const a=l.elbow.position.length(),b=l.wrist.position.length()
   const d=clamp(axis.length(),.055,a+b-.0001)
   axis.normalize()
   const along=(a*a+d*d-b*b)/(2*d)
   joint.set(.76*l.s,-1,.43)
   joint.addScaledVector(axis,-joint.dot(axis)).setLength(Math.sqrt(max(0,a*a-along*along))).addScaledVector(axis,along)
   direct(l.arm,joint.x,joint.y,joint.z,w)
   axis.multiplyScalar(d).sub(joint)
   direct(l.elbow,axis.x,axis.y,axis.z,w)
   direct(l.wrist,-.54*l.s,.05,-1,w)
 }
 // Solve the ankle over its pedal with the knee pointing forward.
 function pedal(l,angle,rest,deck=0){
   const s=l.s,b=l.knee.position.length(),a=l.foot.position.length()
   model.parent.worldToLocal(l.thigh.getWorldPosition(shoulder))
   const plant=s>0?rest:0
   if(deck)axis.set(.098*s,.363,-.134).sub(shoulder)
   else axis.set(.168*s+plant*.087,.437+(.152*s*cos(angle))*(1-plant)-.322*plant,.032+.152*s*sin(angle)*(1-plant)).sub(shoulder)
   const d=clamp(axis.length(),.055,a+b-.0001)
   axis.normalize()
   const along=(b*b+d*d-a*a)/(2*d)
   joint.set(.132*s,0,-1)
   joint.addScaledVector(axis,-joint.dot(axis)).setLength(Math.sqrt(max(0,b*b-along*along))).addScaledVector(axis,along)
   direct(l.thigh,joint.x,joint.y,joint.z,deck||1)
   axis.multiplyScalar(d).sub(joint)
   direct(l.knee,axis.x,axis.y,axis.z,deck||1)
   direct(l.foot,0,deck?-1.55:-.38,-1,deck||1)
 }
 function wash(a){
   const t=a.time,rub=sin(10*t),stroke=sin(t*5)
   head.rotateZ(.24*a.scrub+.13*a.wipe)
   chest.rotateY(.095*stroke*a.wipe)
   for(const l of limbs){
     const s=l.s,k=a.scrub,j=a.wipe
     // Cross the towel over the chest and upper arm, then down the ribs.
     reach(l,s*(.145+.032*rub),1.72+s*.042*rub,-.134+.083*stroke,k)
     reach(l,s>0?-.04-.14*stroke:-.225,s>0?1.29+.183*stroke:1.06+.05*stroke,
       s>0?-.268:-.35,j)
     if(k)direct(l.wrist,-s,.54,-.26,k)
   }
 }
 function meal(a){
   const h=a.lift||0,fruit=a.kind==='fruit',soup=a.kind==='stove'
   const y=fruit?.966+.265*h:1.12+.446*h
   head.rotateZ(.22-.25*h)
   const pull=a.kind==='fridge'?.143*((a.draw||0)-h):0
   reach(limbs[0],soup?-.19:-.112,y,-.422+.238*h+pull,1)
   if(soup||fruit)reach(limbs[1],soup?.19:.103,y,-.422+.238*h,1)
 }
 function relax(a){
   const [left,right]=limbs
   if(a.kind==='book'){
     const k=a.desk?1:smoothstep(a.time,0,.54),angle=pageAngle(a.flip)
     const back=smoothstep(a.flip,.76,1),lift=sin(angle)
     head.rotateZ(.26*k)
     const level=a.desk?.986:.875
     reach(left,-.216,level,-.36,k)
     // Track the rotated outer edge, then clear the new page on return.
     reach(right,.036+.176*(cos(angle)*(1-back)+back),
       level+.194*lift+.149*sin(PI*back),-.368+.096*lift,k)
   }else if(a.kind==='wc'){
     const r=a.press||0
     chest.rotateY(.5*r)
     head.rotateY(.35*r)
     reach(right,.19+.028*r,.81+.346*r,-.31+.591*r,1)
     direct(right.wrist,-.57,-1,.81,r)
     reach(left,-.18,.79,-.34,1)
   }else if(a.kind==='fruit')meal(a)
   else{
     head.rotateZ(.23*smoothstep(a.time,0,1)-.296*a.sip)
     // Clear the tray before sliding it in. Move the hands along arcs
     // above the slats, including the resting hand during the other grip.
     const g=a.grip,h=a.hold,k=a.table?1:smoothstep(a.slide,.08,.72)
     const rest=a.table?.985:.806
     reach(right,.29+(a.potX+.034+.159*cos(a.tilt)-.29)*g,
       rest+(a.potY-rest-.014+.159*sin(a.tilt))*g+.12*sin(PI*g),
       -.162+(a.z+.23)*g,k)
     reach(left,-.29+(a.cupX+.187)*h,
       rest+(a.cupY-rest+.007)*h+.105*sin(PI*h),-.162+(a.cupZ+.23)*h,k)
   }
 }
 function heightOf(bone){
  return v.setFromMatrixPosition(bone.matrixWorld).applyMatrix4(local).y
 }
 // Limiting joint velocity after the pose solve can leave the final wrist
 // and shoe below the pavement. Fit these contacts on the smoothed rig.
 function fitImpact(kind,u,h){
  model.updateWorldMatrix(true,true)
  const rise=kind==='rise'?u:0
  const tuck=smoothstep(rise,.1,.25)*(1-smoothstep(rise,.29,.48))
  // The heels plant as the legs tuck under the rising torso.
  const planted=1-smoothstep(rise,.48,.85)
  let lift=h.pose==='back'?(skirt?.227:.173)+.058*tuck-heightOf(pelvis):0
  for(const [bone,radius] of contacts)lift=max(lift,radius-heightOf(bone))
  for(const l of limbs){
   const y=heightOf(l.wrist)
   const shoe=heightOf(l.foot),toe=heightOf(l.toe)
   lift=max(lift,.014+.062*planted*smoothstep(shoe-toe,.075,.13)-toe,.096+.032*tuck-shoe)
   if(skirt)lift=max(lift,.155-heightOf(l.knee))
   lift=max(lift,.067-y,.07-heightOf(l.elbow))
   if(y<.23){
    v.setFromMatrixColumn(l.wrist.matrixWorld,0).transformDirection(local)
    if(v.y<0)direct(l.wrist,v.x,.06,v.z,1)
   }
  }
  model.position.y+=lift
 }
 function collapse(kind,u,h){
  const back=h.pose==='back',side=h.pose==='side'
  const r=kind==='rise'?u:0
  const drop=kind==='fall'?(h.fast?u*u*(1.4-.4*u):smoothstep(u,0,1)):1
  const stand=smoothstep(r,.62,1),f=drop*(1-stand)
  const roll=side?1-smoothstep(r,.02,.46):0
  const push=smoothstep(r,side?.33:.05,.6)
  const brace=smoothstep(r,0,.22)*(1-smoothstep(r,.49,.78))
  const tuck=smoothstep(r,.22,.64)*(1-stand)
  const turn=roll*PI/2
  const axis=v.set((back?1:-1)*cos(turn),0,-h.side*sin(turn))
  const pitch=(1.54-(back?1.87:1.06)*push)*f
  // Side landings roll onto the chest, supine actors curl forward over a
  // planted heel. Rotate around the pelvis before fitting ground contacts.
  model.quaternion.copy(base).premultiply(q.setFromAxisAngle(axis,pitch))
  if(kind==='ground'&&h.roll)model.rotateY(h.roll)
  v.set(0,.9,0).applyQuaternion(model.quaternion)
  model.position.set(-v.x,.902-v.y,-v.z)
  spine.rotateZ((back?.06:.025)*f+.27*tuck)
  head.rotateZ((back?.09:-.06)*f+.14*brace)
  const weight=smoothstep(drop,.12,.98)*(1-stand)
  const legsIn=smoothstep(r,.14,.6)
  for(const l of limbs){
   const lead=l.s===h.side
   const loose=(lead?1:-.72)*(h.swing||0)
   leg(l,(lead?1.3:.84)*tuck+loose*.35,(lead?1.35:1.64)*tuck+max(0,loose),.11*f)
   // On a side landing the feet extend away from the head.
   const dx=-h.side*sin(turn),dz=(back?-1:1)*cos(turn)
   const stance=1-legsIn
   direct(l.thigh,dx*stance+.16*l.s,.04+loose*.36-(lead?.33:.95)*legsIn,dz*stance-(lead?.9:.21)*legsIn,weight)
   direct(l.knee,dx*stance+.07*l.s,.12-loose*.15-(lead?1.05:.2)*legsIn,dz*stance+(lead?.17:.98)*legsIn,weight)
  }
  model.updateWorldMatrix(true,true)
  local.copy(model.parent.matrixWorld).invert()
  let low=Infinity
  for(const [bone,radius] of contacts)low=min(low,heightOf(bone)-radius)
  const floor=low*smoothstep(f,0,.09)
  // Brace palms behind the hips for a back fall or under the shoulders for
  // a front fall. The elbows straighten as the hips and chest rise.
  for(const l of limbs){
   const loose=(l.s===h.side?1:-.72)*(h.swing||0)
   const reach=l.elbow.position.length()+l.wrist.position.length()
   const down=clamp((heightOf(l.arm)-floor-.065)/reach,.01,.96)
   const z=(back?-1:1)*cos(turn)
   const out=-h.side*sin(turn)
   const spread=(.32+.17*l.s*h.side)+loose*.38
   const horizontal=Math.sqrt(1-down*down)
   const bend=brace*(back?-.6:1)
   const dirX=out+z*spread*l.s,dirZ=z-out*spread*l.s
   const aim=(bone,x,y,z)=>{
    const k=horizontal/(Math.hypot(x,z)||1)
    direct(bone,x*k,y,z*k,weight)
   }
   arm(l,.15*f+loose,.23*f,.31*f)
   aim(l.arm,dirX+l.s*.38*brace,-down,dirZ)
   aim(l.elbow,dirX-l.s*.42*brace,-down,dirZ*(1-2*brace)+bend*.18)
  }
  model.position.y+=(h.bounce||0)-floor
 }
 function apply(delta,t,phase,speed,state={},jump=0,vy=0){
  dt=delta
  for(const [bone,raw] of saved)raw.copy(bone.quaternion)
  applied=true
  const {ride,gun,kick=0,aim,fishing,shock=0,reaction:r}=state
  const islandAction=state.islandActivity
  if(islandAction==='cycle'&&!r){
   const {crank,turn,rest=0}=state.routine
   model.parent.worldToLocal(pelvis.getWorldPosition(v))
   model.position.sub(v)
   model.position.y+=.977-.076*rest
   model.position.x+=.045*rest
   model.position.z+=.123
   spine.rotateZ(.26)
   chest.rotateX(-.52*turn)
   head.rotateZ(-.14)
   for(const l of limbs){
     pedal(l,crank,rest)
     reach(l,.272*l.s,1.148,-.343,1)
   }
   return
  }
  const recline=state.recline??Number(islandAction==='sun')
  if(recline>0&&!r){
   const lie=smoothstep(recline,0,1),rise=sin(PI*lie)
   model.quaternion.copy(base).premultiply(q.setFromAxisAngle(X,PI*.5*lie))
   for(const l of limbs){
     // Supine actor space has the feet along -Z and the sand below Y.
     const stretch=.5+.5*sin(.65*t+phase)
     direct(l.arm,(.36+.13*stretch)*l.s,-1+.945*lie,-lie+.55*rise,1)
     direct(l.elbow,.17*l.s,-1+1.035*lie,-lie+.38*rise,1)
     direct(l.wrist,.06*l.s,-1+1.03*lie,-lie,1)
     direct(l.thigh,.106*l.s,-1+1.036*lie+.55*rise,-lie-.36*rise,1)
     direct(l.knee,.071*l.s,-1+.908*lie,-lie+.66*rise,1)
   }
   const centre=pelvis.getWorldPosition(v)
   model.parent.worldToLocal(centre)
   model.position.sub(centre)
   model.position.y+=.956*(1-lie)+(skirt?.236:.186)*lie+.005*sin(1.71*t+phase)
   spine.rotateZ(.45*rise)
   head.rotateX(.16*sin(.62*t+phase))
   chest.rotateZ(.016*sin(1.71*t+phase))
   return
  }
  const couch=state.watching?.phase!=='approach'&&state.watching
  if(state.watching?.take&&!couch){
   const k=smoothstep(state.watching.take,.1,.45)-smoothstep(state.watching.take,.55,1)
   reach(limbs[0],-.11,1.377,-.315,k)
   return
  }
  if(couch?.place&&!couch.place.top){
   const a=couch.phase==='seated'&&couch.leisure
   if(!a)return
   if(a.kind==='shower')wash(a)
   else if(a.kind==='stove'||a.kind==='fridge')meal(a)
   else if(a.kind==='robe'){
     const r=1-smoothstep(a.time-(a.change||0),.3,1.05)
     for(const l of limbs)reach(l,l.s*(.12+.08*r),1.15+.29*r,-.26,r)
     chest.rotateY(.15*sin(2*a.time))
   }else{
     head.rotateY(.18*sin(a.time*1.5))
     reach(limbs[1],.15+.17*sin(a.time),1.51+.13*sin(a.time*1.45),-.278,smoothstep(a.time,0,.56))
   }
   return
  }
  if(couch||state.sleep&&!state.sleep.woke){
   const {sit,lie=0,lift=0}=couch||state.sleep,fold=sit*(1-lie)
   // Bend at the hips to sit, then roll back about the pelvis. All limb
   // targets are in actor space, including when sitting on a long edge.
   model.quaternion.copy(base).premultiply(q.setFromAxisAngle(X,PI*.5*lie))
   spine.rotateZ(.2*fold+.082*lie)
   head.rotateZ(.11*fold+.1*lie)
   for(const l of limbs){
     direct(l.thigh,.12*l.s,(couch?(couch.activity==='wc'?-.455:couch.place?-.343:-.23):-.465)*(1-lift)+.09*lift+.61*(lift-lie),-1,sit)
     direct(l.knee,.045*l.s,-1+lift,-.12-lift,sit)
     direct(l.arm,.25*l.s,-1+lie,-.17-lie,sit)
     direct(l.elbow,-.16*l.s,-.85+.99*lie,-1,sit)
   }
   const y=pelvis.getWorldPosition(v)
   model.parent.worldToLocal(y)
   model.position.addScaledVector(v,-sit)
   // The deeper sofa cushion needs less knee drop and a lower pelvis.
   if(couch){
     // Compensate the shoe arc as both knees bend over the edge of the rug.
     const u=1-sit
     model.position.y+=((couch.place?.top??sofa.top)+(couch.activity==='wc'?.121:couch.place?.118:.123)+.207*u+.23*u*u)*sit+.008*u
     if(couch.leisure&&couch.phase==='seated')relax(couch.leisure)
     else if(couch.place?.sideSeat){
       for(const l of limbs)reach(l,.29*l.s,.985,-.162,smoothstep(sit,.19,.68))
     }
   }else model.position.y+=(bed.top+.152+.036*fold+.103*(1-sit))*sit
   return
  }
  const contact=!r&&!state.down&&state.bump?.end>t?state.bump:null
  const step=state.boarding
  const special=!!(islandAction||state.toggleUntil>t||step||contact||ride||gun||kick||fishing||shock||r||jump||state.seat||state.sit||state.dancing||state.down)
  if(!active&&!special&&!settle){first=false;return}
  const seat=blend('sit',!!(state.seat||state.sit))
  const bike=step?(weights.bike=step.bike?step.seated:0):blend('bike',!!(ride&&!ride.skate&&!ride.car))
  const car=step?(weights.car=step.bike?0:step.seated):blend('car',!!ride?.car),skate=blend('skate',!!ride?.skate)
  const airborne=blend('air',jump>0,21),dance=blend('dance',!!state.dancing)
  const armed=blend('gun',!!(gun&&!step&&!fishing&&(!ride||ride.skate||aim)),21)
  const focus=blend('aim',!!(gun&&aim),21),load=blend('load',!!state.reload)
  const fish=blend('fish',!!fishing)
  const cower=blend('cower',r?.kind==='cower'),duck=blend('duck',r?.kind==='duck')
  const flee=blend('flee',r?.kind==='flee'),call=blend('call',r?.kind==='call_police')
  const wound=blend('wound',r?.kind==='stagger',18)
  active=special||!!(seat+car+bike+skate+airborne+dance+armed+focus+load+fish+cower+duck+flee+call+wound)
  first=false
  if(r?.impact&&r.kind!=='stagger'){
   collapse(r.kind,r.age/r.duration,r.impact)
   smoothContact(true)
   fitImpact(r.kind,r.age/r.duration,r.impact)
   return
  }
  if(state.down){
   const left=state.down
   collapse(left>3.32?'fall':left>1.65?'ground':'rise',left>3.32?(3.9-left)/.58:1-left/1.65,{pose:'back',side:1})
   smoothContact(true)
   return
  }
  // Load one shoulder, bend at the waist, then extend the hands and
  // settle over the planted leg. The mixer keeps driving the feet.
  const weight=contact?contact.force*smoothstep(t-contact.start,0,.115)*smoothstep(contact.end-t,0,.25):0
  const push=contact?.push?weight:0,turn=weight*(contact?.side||0)
  if(weight){
   spine.rotateX(.32*turn)
   chest.rotateX(.26*turn)
   spine.rotateZ(.21*weight-.36*push)
   head.rotateX(-.19*turn)
  }
  const beat=sin(t*6)*dance,lean=shock*.85+wound*(.33+.12*sin(t*14))
  if(islandAction==='dance'){
   // Alternate a high hand accent and a shoulder roll every four beats.
   const accent=sin(1.5*t+phase)
   chest.rotateX(.23*beat)
   spine.rotateY(.11*dance*accent)
   head.rotateZ(.092*sin(6*t+.57)*dance)
   for(const l of limbs)arm(l,.25*dance,.18,.13*beat,.65*max(0,accent*l.s)*dance)
  }
  const drive=bike+car,rideGrip=drive*(1-armed)
  const pull=!fishing?0:fishing.phase==='reel'?.24+.38*fishing.tension:
    fishing.phase==='caught'?.42:rodLift(fishing)
  const reel=fishing?.phase==='reel'&&fishing.holding?sin(t*12)*.17:0
  const pitch=clamp(-(state.pitch||0),-1.25,1.25)
  const drop=gun&&!fishing?drawDrop(state):0
  const swing=(gun===CLUB||gun===MACHETE)?sin(PI*(1-kick)):0
  const draw=gun===BOW?bowPower(state):0
  const punch=kick&&!gun?sin(PI*clamp((1-kick)*1.16,0,1)):0
  const lift=seat+car,low=duck+.32*skate
  model.position.y-=lift*.42+low*.205+.045*dance*(1+sin(t*12))
  const cockpit=(step?.v||ride)?.model?.profile
  model.position.y+=.06*bike+(cockpit?.lift||0)*car
  if(step){
   const arc=4*car*(1-car)
   if(step.bike){
    model.position.y+=.05*step.swing
    chest.rotateX(-step.side*.11*step.swing)
    spine.rotateZ(.22*step.swing)
   }
   model.position.x+=step.px-(step.enter?0:step.x)
   model.position.z+=step.pz-(step.enter?0:step.z)
   model.position.y-=.074*arc
   spine.rotateZ(.34*arc)
   chest.rotateX(.24*arc)
  }else{
   model.position.x-=.33*car
   model.position.z+=.11*car+.09*bike
  }
  spine.rotateZ(.12*drive+lean+.43*duck+.2*flee+.12*skate+.11*airborne-.12*fish*pull+.06*beat-.27*pitch*focus)
  chest.rotateX(.23*beat+.33*skate+lean*.32)
  head.rotateZ(-.09*drive+.13*duck-.32*pitch*focus+.1*lean+.045*beat)
  if(flee)head.rotateX(.33*sin(t*3)*flee)
  for(const l of limbs){
   const s=l.s,right=s>0
   const tuck=airborne*(right?.84+.16*clamp(vy,-1,1):.39)
   if(step?.stride){
    const reach=step.stride*s
    leg(l,.38*reach+.21*abs(reach),.42*abs(reach),.21*(step.cross||0))
    arm(l,-.27*reach,.13*abs(reach))
   }
   if(lift||step?.fold||bike||airborne||low||dance){
    const squat=.78*low+.21*dance*(1+sin(t*12))
    const fold=step?.fold||car
    leg(l,1.43*seat+1.855*fold+1.19*bike+tuck+squat,1.48*seat+.83*fold+1.64*bike+1.24*airborne+2*squat,.11*lift+.32*bike+.28*skate)
   }
   if(step?.bike){
    // The far foot swings through the open footwell before settling.
    const k=step.swing
    if(s!==step.side)leg(l,.96*k,1.12*k,.26*k)
    else leg(l,.24*k,.48*k,.15*k)
   }
   if(weight&&!armed&&!fish&&!drive&&!state.inHand&&!punch)arm(l,.19*weight+.97*push,.56*weight-.28*push,.15*weight)
   if(drive)arm(l,(.95+.18*s*(ride?.steer||0))*rideGrip,.47*rideGrip,0,.16*rideGrip)
   if(skate||dance||airborne)arm(l,(.45+s*.44)*dance+.19*airborne,.36*dance,
    (.65+s*.32)*skate*(1-armed)+.56*airborne+.56*dance+s*.47*beat)
   if(armed){
    const a=right?armed:armed*((gun===CLUB||gun===MACHETE)?0:gun>1?1:.84)
    const angle=focus*(1+.72*pitch)
    arm(l,.42*a+angle*(right?.92:.77)+.22*kick*a-.42*load-.46*drop*a+(right?.42*swing:0),
      (.38+(right?0:.15))*a-.23*focus+.72*load,.02*a,right?.09*a:.94*a)
   }else if(right&&punch)arm(l,1.49*punch,.09*punch)
   if(focus){
    const hold=focus*(1-load)*(1-drop)*((gun===CLUB||gun===MACHETE)&&!right?0:1)
    direct(l.arm,right?-.19:.61,-.19+.87*pitch,-1,hold)
    direct(l.elbow,right?-.13:.45,.15+pitch,right?-1:-1+.93*draw,hold)
   }
   if(state.toggleUntil>t&&right&&!gun)reach(l,.25,1.36,-.44,sin(PI*(state.toggleUntil-t)/.51))
   if(fish)arm(l,fish*(.56+.78*pull+.03*sin(t*3)),fish*(.66+.21*pull+(right?0:reel)),0,right?.23:.7)
   if(cower){
    arm(l,.83*cower,1.38*cower,.62*cower)
    direct(l.arm,.8*s,-.19,-.62,cower)
    direct(l.elbow,.12*s,1,-.05,cower)
   }
   if(duck)arm(l,1.25*duck,1.54*duck,.61*duck,.18*duck)
   if(call&&right){
    arm(l,.84*call,1.65*call,.12*call)
    direct(l.arm,.16,-.66,-.78,call)
    direct(l.elbow,-.45,.9,.58,call)
   }
   if(wound||shock)arm(l,(right?.06:.17)*lean,(right?.84:.36)*(wound+shock),.2*lean,right?1.16*wound:0)
   if(wound&&right){
    direct(l.arm,.22,-1,-.29,wound)
    direct(l.elbow,-1,.14,-.36,wound)
   }
   if(flee)arm(l,-s*.32*sin(phase)*flee,.74*flee)
  }
  if(bike&&(step?.bike||ride?.model)){
   spine.rotateZ(.455*bike)
   head.rotateZ(-.39*bike)
   if(bike>.37)for(const l of limbs)pedal(l,0,0,smoothstep(bike,.37,1))
  }
  if((ride?.model&&!ride.skate||step)&&!shock&&!r&&!state.inHand){
   for(const l of limbs)rideHands(reach,l,step?.v||ride,step,step?1:rideGrip)
  }
  if(islandAction==='chat'||islandAction==='listen'||islandAction==='look'){
   const speak=islandAction==='chat'
   const beat=sin(5.6*t+phase)
   head.rotateZ((speak?.038:.065)*beat)
   chest.rotateX(.055*sin(2.1*t+phase))
   if(speak){
    const r=limbs[1]
    direct(r.arm,.4,-.88,-.32,.76)
    direct(r.elbow,.16+.28*beat,.24+.26*beat,-1,.87)
    r.wrist.rotateY(.22*beat)
   }
  }
  if(islandAction==='dog'){
   reach(limbs[1],.302,.987+.033*sin(phase),-.298,1)
   if(state.routine.sniff)head.rotateZ(.3)
  }
  if(islandAction==='photo'||islandAction==='drink'||islandAction==='queue'){
   const photo=islandAction==='photo'
   const sip=islandAction==='drink'
   const frame=.038*sin(t*2.2+phase),lift=sip?.5+.5*cos(2.33*t):0
   const offer=state.routine?.wait>2.36
   const easing=smoothstep(state.gesture??1,0,1)
   // Carry a cup from the serving rail rather than dropping the hand
   // when the drink changes hands. A photographer frames with both hands.
   const start=sip?1.09:.92
   const y=photo?1.447+frame:sip?1.11+.3*lift:offer?1.09:.95+frame
   reach(limbs[1],photo?.092:.15,start+(y-start)*easing,
     photo?-.24-.18*easing:sip?-.29+.127*lift:offer?-.442:-.18,1)
   if(photo){
     reach(limbs[0],-.053,1.433+frame,-.411,easing)
     head.rotateX(.092*sin(1.2*t+phase))
   }
   if(sip)head.rotateZ(-.11*lift)
   socket(grip,sip?.49*lift:0)
  }
  smoothContact(r||contact)
  if(mounts[gun]&&armed&&!r&&!shock&&!fishing&&!step){
   // Set the primary wrist relative to the current shoulder. Seat the stock
   // first, then solve the other hand against the actual moving grip frame.
   const load=reloadMotion(state),kick=recoil(state)
   const w=armed*(1-drop),aimed=focus*(1-load)
   const a=-.53*(1-aimed)+pitch*aimed+.105*kick-.23*load-.57*drop
   const distance=(gun===1?.395:gun===3?.179:.218)-.033*kick
   const [left,right]=limbs
   model.parent.worldToLocal(right.arm.getWorldPosition(shoulder))
   reach(right,shoulder.x-.095-.033*aimed,shoulder.y+distance*sin(a)-.088*(1-aimed),
    shoulder.z-distance*cos(a),w)
   direct(right.wrist,-.24,sin(a),-cos(a),w)
   socket(grip,a,.08*load)
   model.parent.worldToLocal(grip.localToWorld(supportPoint(gun,load,shoulder)))
   reach(left,shoulder.x,shoulder.y,shoulder.z,w)
   direct(left.wrist,.52,sin(a)+.26,-cos(a),w)
  }else if(gun===BOW&&focus&&!step&&!shock&&!r){
   const w=focus*(1-drop)
   const y=1.39+.48*sin(pitch)
   reach(limbs[1],.121,y,-.435*cos(pitch),w)
   socket(grip,pitch)
   model.parent.worldToLocal(grip.localToWorld(shoulder.set(-.037,.032,.18+.306*draw)))
   reach(limbs[0],shoulder.x,shoulder.y,shoulder.z,w)
  }else if(gun||fish)socket(grip,armed?-.68*armed+focus*(.68+pitch)+.12*kick-.56*load-.68*drop-.89*swing:0)
 }
 // The overlay can run while a menu holds the animation mixer still.
 // Save the underlying pose once per update, avoiding accumulated rotations.
 let overlay,voiced=false
 function unvoice(){
  if(!voiced)return
  for(const [bone,rotation] of overlay)bone.quaternion.copy(rotation)
  voiced=false
 }
 function voice(t,level,k,wave,gesture){
  const r=limbs[1]
  overlay??=[head,r.arm,r.elbow,r.wrist].map(b=>[b,b.quaternion.clone()])
  for(const [bone,rotation] of overlay)rotation.copy(bone.quaternion)
  voiced=true
  head.rotateZ(k*(.046*sin(5.1*t)+.04*level))
  if(!gesture)return
  const beat=sin(t*(wave?8.6:5.7))
  if(wave){
   direct(r.arm,.76,.09,-.58,k)
   direct(r.elbow,.43*beat,1,-.22,k)
   r.wrist.rotateY(k*.3*beat)
  }else{
   direct(r.arm,.31,-.92,-.37,k*.72)
   direct(r.elbow,.05,.18+.25*beat+.14*level,-1,k*.75)
  }
 }
 return {restore,apply,head,carryPose,voice,unvoice,arm:(right,...args)=>arm(limbs[+right],...args),chest}
}
