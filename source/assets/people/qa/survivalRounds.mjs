// CPU poses only. Serial rounds append immediately so an interrupted run
// reports exactly which cases finished. No renderer, page or game build.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,appendFileSync,mkdirSync} from 'node:fs'
import {Group,Vector3} from 'three'
import {tag} from './fixture.mjs'
import {compact} from '../tools/archive.cjs'
import {makeActor} from '../../../actors.js'
import {loadHeroSkin,firstPersonArm} from '../../../heroSkin.js'
import {advanceBoarding,startBoarding} from '../../../boarding.js'
import {createFlight,stepFlight,createRig} from '../../../air/flight/index.js'

const out='outputs/survival/qa'
mkdirSync(out,{recursive:true})
const journal=out+'/rounds.jsonl'
writeFileSync(journal,'')
const hero=makeActor(),root=hero.root
const skin=hero.skin=await loadHeroSkin(hero,
 tag(compact(readFileSync('assets/people/models/survival_character.low.glb.gz'))),
 tag(readFileSync('rocketbox-anims.json.gz').toString('base64')))
assert.equal(skin.model.name,'Survival_Bip01')
const {model,meshes,pilot}=skin
const body=meshes.m024_body,face=meshes.m024_head,pack=meshes.m024_pack
const arm=firstPersonArm(hero)
const bone=k=>model.getObjectByName('Bip01_'+k)
const point=k=>bone(k).getWorldPosition(new Vector3())
const local=k=>root.worldToLocal(point(k))
const v=new Vector3(),shoes=[]
const [,first,n]=body.userData.regions.find(([name])=>name==='Shoes')
for(let i=first;i<first+n;i++)shoes.push(i)
function ground(){
 let low=Infinity
 for(const i of shoes)low=Math.min(low,body.getVertexPosition(i,v).applyMatrix4(body.matrixWorld).y)
 return low-root.position.y
}
const totals={rounds:0,poses:0,plantPairs:0,maxPlantDrift:0,maxStand:0,minWalk:1,maxWalk:-1,
 minJump:10,maxCorrelation:-1,minSeatDrop:10,maxFlightHand:0}
function run(hz,action){
 const dt=1/hz
 let phase=0,time=0,poses=0
 const result={round:totals.rounds+1,hz,action}
 root.position.set(0,0,0)
 root.rotation.set(0,0,0)
 const finite=()=>{
  for(const b of body.skeleton.bones){
   assert.ok(b.matrixWorld.elements.every(Number.isFinite),b.name)
   assert.ok(Math.abs(b.quaternion.length()-1)<5.e-5,b.name)
  }
  poses++
 }
 function tick(speed=0,state={},height=0,vy=0){
  time+=dt
  root.position.y=height
  const side=state.stepSide||0,forward=state.stepForward??1,a=root.rotation.y
  root.position.x+=speed*dt*(side*Math.cos(a)-forward*Math.sin(a))
  root.position.z-=speed*dt*(forward*Math.cos(a)+side*Math.sin(a))
  const before=root.position.clone()
  phase+=skin.stride(dt,speed*dt)
  skin.update(dt,phase,speed,height,vy,{time,footSpeed:speed,...state})
  assert.ok(root.position.equals(before))
  root.updateMatrixWorld(true)
  finite()
 }
 const settle=(s=0,state={})=>{for(let i=0;i<.75*hz;i++)tick(s,state)}
 settle()
 const stand=local('Pelvis').y
 const checkIdle=()=>{
  const y=ground()
  totals.maxStand=Math.max(totals.maxStand,Math.abs(y))
  assert.ok(Math.abs(y)<.007,'idle '+y)
  assert.equal(model.parent,root)
  assert.equal(pack.visible,true)
  assert.ok(Math.abs(stand-local('Pelvis').y)<.009)
 }
 checkIdle()
 if(action==='idle'){
  let blink=0
  for(let i=0;i<5*hz;i++){
   tick()
   blink=Math.max(blink,face.morphTargetInfluences[0])
  }
  assert.ok(blink>.58)
  hero.dye(0x237955,0x111111,4)
  assert.equal(arm.material,body.material)
  assert.equal(arm.material.color.getHex(),0x237955)
  assert.ok(arm.geometry.attributes.region.array.includes(1))
  hero.dye(0,0)
  result.blink=blink
 }else if(action==='walk'||action==='run'){
  const walk=action==='walk',speed=walk?2.57:5.6
  settle(speed)
  let energy=0,arms=0,legs=0,low=Infinity,high=-Infinity,prev,contacts=0,flight=0
  for(let i=0;i<2.6*hz;i++){
   if(i>hz*1.5)root.rotation.y+=.61*dt
   tick(speed)
   const a=local('R_Hand').z-local('L_Hand').z,b=local('R_Foot').z-local('L_Foot').z
   energy+=a*b;arms+=a*a;legs+=b*b
   const y=ground(),cycle=(phase/(2*Math.PI))%1
   low=Math.min(low,y)
   high=Math.max(high,y)
   if(y<.01)contacts++
   if(y>.025)flight++
   if(walk&&cycle>.11&&cycle<.27){
    const ankle=point('R_Foot')
    if(prev){
     totals.plantPairs++
     totals.maxPlantDrift=Math.max(totals.maxPlantDrift,ankle.distanceTo(prev))
    }
    prev=ankle
   }else prev=null
  }
  const corr=energy/Math.sqrt(arms*legs)
  Object.assign(result,{low,high,corr,contacts,flight})
  totals.maxCorrelation=Math.max(totals.maxCorrelation,corr)
  assert.ok(corr<-.78&&contacts>hz*.6&&low>-.009,JSON.stringify(result))
  if(walk){
   totals.minWalk=Math.min(totals.minWalk,low)
   totals.maxWalk=Math.max(totals.maxWalk,high)
   assert.ok(high<.052)
  }else assert.ok(flight>0&&high>.035)
 }else if(action==='strafe'){
  let span=0
  for(const [stepSide,stepForward] of [[1,0],[-1,0],[0,-1]]){
   for(let i=0;i<hz;i++){
    tick(1.6,{stepSide,stepForward})
    span=Math.max(span,Math.abs(local('R_Foot').x-local('L_Foot').x))
   }
  }
  assert.ok(span>.32&&root.position.z>1.5)
  result.span=span
 }else if(action==='jump'||action==='leap'){
  const speed=action==='jump'?0:4.75
  settle(speed)
  let high=-10,clearance=0
  const before=local('R_Hand')
  for(let i=1;i<=hz;i++){
   const t=i*dt,j=Math.max(0,4.5*t-5*t*t)
   tick(speed,{},j,4.5-10*t)
   if(j>.7){
    high=Math.max(high,ground())
    clearance=Math.max(clearance,point('Head').y)
   }
  }
  assert.ok(high>.12&&clearance>2.45&&root.position.y===0,JSON.stringify({high,clearance}))
  assert.ok(before.distanceTo(local('R_Hand'))>.02)
  totals.minJump=Math.min(totals.minJump,high)
  Object.assign(result,{high,clearance})
 }else if(action==='left'||action==='right'){
  const side=action==='left'?-1:1
  const car={car:true,x:0,z:0,a:0,model:{door:{rotation:{}},passenger:{rotation:{}},
    profile:{W:.85,L:1.84,bumper:1.7,hinge:-.44,lift:.025}}}
  const outside={x:side*1.84,z:1.21},state={}
  let peak=0
  for(const enter of [true,false]){
   root.position.set(enter?0:outside.x,0,enter?0:outside.z)
   state.ride=enter?car:null
   startBoarding(state,car,outside,enter)
   const door=state.boarding.door
   let folded=false,hidden=false
   assert.equal(state.boarding.side,side)
   while(state.boarding){
    const step=state.boarding
    peak=Math.max(peak,Math.abs(door.rotation.y))
    if(step.fold>step.seated+.13)folded=true
    tick(0,state)
    assert.ok(Math.abs(point('Pelvis').x-step.px)<.01)
    hidden||=!pack.visible
    advanceBoarding(state,dt)
    assert.ok(time<6)
   }
   assert.ok(folded&&hidden&&peak>.88&&door.rotation.y===0)
   settle(0,state)
   assert.equal(pack.visible,!enter)
   if(enter){
    const hip=local('Pelvis')
    assert.ok(Math.abs(hip.x+.33)<.01&&Math.abs(hip.z-.11)<.01&&stand-hip.y>.38)
    totals.minSeatDrop=Math.min(totals.minSeatDrop,stand-hip.y)
    result.seatDrop=stand-hip.y
   }
  }
  result.peak=peak
 }else if(action==='aim'){
  const r=hero.grip.parent
  assert.equal(r,bone('R_Hand'))
  const rest=local('R_Hand')
  settle(0,{gun:4,aim:true,pitch:.2})
  assert.ok(hero.guns[3].visible&&hero.guns.filter(g=>g.visible).length===1)
  result.reach=rest.distanceTo(local('R_Hand'))
  assert.ok(result.reach>.36)
  for(const side of ['l','r'])assert.ok(Math.abs(model.getObjectByName('index_02_'+side).quaternion.w)<.97)
  assert.ok(arm.geometry.index.count>600)
  settle(0,{gun:4,reload:true})
 }else if(action==='fish'){
  assert.equal(hero.carry.parent,bone('L_Hand'))
  const rest=local('R_Hand')
  settle(0,{gun:9,fishing:{phase:'reel',tension:.55,holding:true}})
  assert.ok(hero.guns.every(g=>!g.visible))
  result.reel=rest.distanceTo(local('R_Hand'))
  assert.ok(result.reel>.28)
  settle(0,{inHand:true})
  const left=local('L_Hand')
  hero.carryPose('food',.77)
  assert.ok(left.distanceTo(local('L_Hand'))>.2)
 }else{
  const cancel=action==='abort',flightRoot=new Group(),rig=createRig(flightRoot,{})
  const start={x:.2,y:0,z:-3.2,kind:'street',yaw:0}
  const flight=createFlight({start,goal:{x:0,y:0,z:180},floor:()=>0,probe:{surface:()=>({y:0})}})
  flight.yaw=0
  const rest=local('R_Hand')
  pilot.signal()
  let salute=0
  for(let i=0;i<.7*hz;i++){
   tick()
   salute=Math.max(salute,rest.distanceTo(local('R_Hand')))
  }
  assert.ok(salute>.25)
  const original=root.position.clone(),carriage=pilot.embark(flightRoot)
  let nearest=Infinity,high=0,complete=false
  for(let i=0;i<hz;i++){
   stepFlight(flight,{throttle:0,turn:0,lift:0,boost:0},dt,true)
   rig.update(flight)
   if(!carriage.advance(dt,rig.node)){complete=true;break}
   flightRoot.updateMatrixWorld(true)
   finite()
   assert.ok(model.parent.parent===flightRoot&&root.position.equals(original))
   const r=point('R_Hand')
   high=Math.max(high,r.y)
   nearest=Math.min(nearest,r.distanceTo(rig.node.position))
   if(cancel&&i>=.22*hz){carriage.release();break}
  }
  assert.equal(complete,!cancel)
  assert.equal(root.children.filter(o=>o===model).length,1)
  assert.ok(hero.carry.visible&&root.position.equals(original))
  if(!cancel){
   assert.ok(nearest<1.15&&high>1.95,JSON.stringify({nearest,high}))
   totals.maxFlightHand=Math.max(totals.maxFlightHand,high)
   pilot.land()
  }
  Object.assign(result,{salute,high,nearest})
  rig.dispose()
 }
 settle()
 checkIdle()
 result.poses=poses
 totals.poses+=poses
 totals.rounds++
 appendFileSync(journal,JSON.stringify(result)+'\n')
 console.log(totals.rounds,hz,action,poses,'PASS')
}
for(const hz of [15,24,30,45,60]){
 for(const k of ['idle','walk','run','strafe','jump','leap','left','right','aim','fish','mecha','abort'])run(hz,k)
}
console.log(JSON.stringify(totals))
assert.ok(totals.rounds===60&&totals.plantPairs>12&&totals.maxPlantDrift<.015)
writeFileSync(out+'/summary.json',JSON.stringify(totals,null,2)+'\n')
