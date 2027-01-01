import {Vector3} from 'three'
import assert from 'node:assert/strict'
import {pool} from './fixture.mjs'
import {phaseDelta} from '../../../gait.js'
import {startBoarding,advanceBoarding} from '../../../boarding.js'

const source=await pool(),point=new Vector3()
const stats={rounds:0,poses:0,standMax:0,walkMin:1,walkMax:-1,runMax:0,contactDrift:0,contactPairs:0,
 jumpClearance:10,seatDrop:10,doorPeak:0,headSpeed:0,armLegCorrelation:-1}
function exercise(id,hz,action){
 const actor=source.create(id,''),root=actor.root
 const mesh=actor.model.getObjectByName('ArmyGuest')
 const bones=mesh.skeleton.bones
 const bone=key=>actor.model.getObjectByName('Bip01_'+key)
 const pos=k=>root.worldToLocal(bone(k).getWorldPosition(new Vector3()))
 const foot=[]
 const cut=mesh.geometry.attributes._cut
 for(let i=0;i<cut.count;i++)if(cut.getZ(i)<500)foot.push(i)
 function ground(){
  let y=10
  for(const i of foot)y=Math.min(y,mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld).y)
  return y-root.position.y
 }
 const dt=1/hz
 let time=0,phase=0,previous=null,stance=null
 if(action==='gait'||action==='jump')root.scale.set(.92+(id%4)*.044,.96+(id%5)*.019,.98+(id%3)*.035)
 function tick(speed=0,ride=false,state={}){
  time+=dt
  phase+=phaseDelta(dt,speed,root.scale.z)
  root.position.z-=speed*dt*Math.cos(root.rotation.y)
  root.position.x-=speed*dt*Math.sin(root.rotation.y)
  actor.pose(time,phase,speed,ride,0,false,0,root.position.y,0,state)
  root.updateMatrixWorld(true)
  for(const b of bones)assert.ok(b.matrixWorld.elements.every(Number.isFinite))
  const h=bone('Head').getWorldPosition(new Vector3())
  if(previous)stats.headSpeed=Math.max(stats.headSpeed,h.distanceTo(previous)/dt)
  previous=h
  stats.poses++
 }
 for(let i=0;i<hz/2;i++)tick()
 const stand=pos('Pelvis').y
 assert.ok(Math.abs(ground())<.006)
 stats.standMax=Math.max(stats.standMax,Math.abs(ground()))
 if(action==='gait'){
  let support=0,flight=0,reverse=false
  for(const speed of [1.3,3.9]){
   let product=0,armEnergy=0,legEnergy=0
   for(let i=0;i<2*hz;i++){
    root.rotation.y=i<hz?0:(i-hz)*dt*.83
    tick(speed)
    if(i<hz*.42)continue
    const y=ground()
    const arms=pos('R_Hand').z-pos('L_Hand').z,legs=pos('R_Foot').z-pos('L_Foot').z
    product+=arms*legs
    armEnergy+=arms*arms
    legEnergy+=legs*legs
    if(speed<2){
     stats.walkMin=Math.min(stats.walkMin,y)
     stats.walkMax=Math.max(stats.walkMax,y)
     if(y<.012)support++
     const f=phase/(2*Math.PI)%1
     if(f>.11&&f<.28){
      const ankle=bone('R_Foot').getWorldPosition(new Vector3())
      if(stance&&time-stance.t<1.5*dt){
       stats.contactPairs++
       stats.contactDrift=Math.max(stats.contactDrift,ankle.distanceTo(stance.p))
      }
      stance={p:ankle,t:time}
     }
    }else{
     stats.runMax=Math.max(stats.runMax,y)
     if(y>.025)flight++
     if(pos('L_Foot').z>pos('R_Foot').z+.24)reverse=true
    }
   }
   const counter=product/Math.sqrt(armEnergy*legEnergy)
   stats.armLegCorrelation=Math.max(stats.armLegCorrelation,counter)
  }
  assert.ok(support>hz*.5&&flight>0&&reverse)
 }else if(action==='jump'){
  let peak=-1
  for(let i=1;i<=hz;i++){
   const t=i*dt
   root.position.y=Math.max(0,4.4*t-5*t*t)
   tick(1.25,false,{vy:4.4-10*t})
   peak=Math.max(peak,ground())
  }
  stats.jumpClearance=Math.min(stats.jumpClearance,peak)
  assert.ok(peak>.13&&root.position.y===0)
 }else{
  const car={car:true,x:0,z:0,a:0,model:{door:{rotation:{}},passenger:{rotation:{}},
    profile:{W:.85,L:1.84,bumper:1.7,hinge:-.44,lift:0}}}
  const outside={x:action==='left'?-1.84:1.84,z:1.21}
  const state={}
  for(const enter of [true,false]){
   state.ride=enter?car:null
   startBoarding(state,car,outside,enter)
   const door=state.boarding.door
   assert.equal(state.boarding.side,Math.sign(outside.x))
   if(!enter)root.position.set(outside.x,0,outside.z)
   let peak=0,folded=false,frames=0
   if(enter)previous=null
   while(state.boarding){
    assert.ok(++frames<hz*3)
    peak=Math.max(peak,Math.abs(door.rotation.y))
    if(state.boarding.fold>state.boarding.seated+.12)folded=true
    tick(0,state.ride,state)
    advanceBoarding(state,dt)
   }
   assert.ok(folded&&peak>.85&&door.rotation.y===0)
   stats.doorPeak=Math.max(stats.doorPeak,peak)
   for(let i=0;i<hz*.4;i++)tick(0,state.ride,state)
   if(enter){
    const hip=pos('Pelvis')
    stats.seatDrop=Math.min(stats.seatDrop,stand-hip.y)
    assert.ok(Math.abs(hip.x+.33)<.01&&Math.abs(hip.z-.11)<.01&&stand-hip.y>.4)
   }
  }
 }
 for(let i=0;i<hz*.7;i++)tick()
 assert.ok(Math.abs(pos('Pelvis').y-stand)<.009)
 assert.ok(Math.abs(ground())<.009)
 console.log(++stats.rounds,id,hz,action,'OK')
}
for(const id of [5,9,10,14,19])for(const hz of [15,30,60])
 for(const action of ['gait','jump','left','right'])exercise(id,hz,action)
console.log(JSON.stringify(stats))
assert.equal(stats.rounds,60)
assert.ok(stats.armLegCorrelation<-.75&&stats.headSpeed<9)
assert.ok(stats.walkMin>-.01&&stats.walkMax<.05&&stats.contactPairs>=30&&stats.contactDrift<.022)
