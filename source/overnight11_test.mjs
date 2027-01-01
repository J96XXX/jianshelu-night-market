import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,PerspectiveCamera} from 'three'
import {grip,steerDrive,resetDrive,settleDrive,driveTune,collisionResponse,wheelAngle,rackAngle} from './streetDrive.js'
import {weapons} from './equipment.js'
import {inventory,packKey} from './inventory.js'
import {clipCameraArm} from './handFeel.js'
import {handling,initialReserve,reserveLimit,spread,coneRay,conePixels,beginReload,tickReload,triggerReady,kickGun,recoverGun,incomingHit} from './fireControl.js'
const close=(a,b,epsilon=1e-6)=>assert.ok(Math.abs(a-b)<epsilon,a+' vs '+b)
const car=(speed=0)=>({car:true,speed,steer:0,a:0,x:0,z:0,model:{profile:{A:1.1}}})
function step(v,f=1,r=0,h=false,dt=1/120){
 const old=v.speed
 v.a=steerDrive(v,f,r,h,dt)
 v.x+=v.speed*Math.sin(v.a-v.slip)*dt
 v.z-=v.speed*Math.cos(v.a-v.slip)*dt
 settleDrive(v,old,Math.abs(v.speed)*dt,h,dt)
}
function sequence(v,n,...args){for(let i=0;i<n;i++)step(v,...args)}
test('11.1 | torque tapers near redline, high speed steering and rack travel contract',()=>{
 const low=car(1),high=car(14)
 step(low);step(high)
 assert.ok(low.speed-1>high.speed-14)
 sequence(high,250)
 assert.equal(high.speed,15)
 const yaw=[3,7,15,23].map(speed=>{
   const v=car(speed)
   v.steer=1
   return speed*Math.tan(rackAngle(v,speed))/2.2
 })
 assert.ok(yaw[0]>yaw[3]&&yaw[1]>yaw[2]&&yaw[2]>yaw[3])
})
test('11.1 | Ackermann wheel normals meet at one centre, inner wheel turns further, reverse flips yaw',()=>{
 for(const sign of [-1,1]){
   const left=wheelAngle(sign*.48,2.2,.74,-1),right=wheelAngle(sign*.48,2.2,.74,1)
   close(2.2/Math.tan(left)-.74,2.2/Math.tan(right)+.74)
   assert.ok(Math.abs(sign>0?right:left)>Math.abs(sign>0?left:right))
   const v=car(-3)
   step(v,-1,sign)
   assert.ok(v.a*sign<0)
 }
})
test('11.1 | opposing pedal brakes to rest, delay before reverse, handbrake cannot reverse',()=>{
 const v=car(6)
 sequence(v,60,-1)
 assert.ok(!v.speed&&v.shiftTime>0&&v.bodyPitch<0)
 sequence(v,180,-1)
 assert.equal(v.speed,-driveTune.reverse)
 sequence(v,100,0,0,true)
 assert.ok(!v.speed)
 step(v,1)
 assert.ok(v.speed>0)
})
test('11.2 | tyre grip peak, symmetry, bounded tail, handbrake entry and countersteer recovery',()=>{
 assert.equal(grip(.1),1)
 assert.ok(grip(.2)>grip(.6)&&grip(.6)>grip(2)&&grip(2)>=driveTune.slide)
 close(grip(.45),grip(-.45))
 const v=car(14)
 sequence(v,72,1,1,true)
 assert.ok(v.slip>.35&&v.breakaway&&v.driftDistance>4)
 const passive={...v}
 step(v,1,-1)
 assert.ok(v.counter)
 sequence(v,7,1,-1)
 sequence(passive,8,1,0)
 assert.ok(v.slip<passive.slip*.68)
 sequence(v,72)
 assert.equal(v.driftPoints,5)
 assert.ok(v.driftLock>0&&!v.driftDistance)
})
test('11.2 | 30–120 Hz mirrored slip trajectories converge and a clean exit pays once',()=>{
 let reference
 for(const hz of [120,90,60,30])for(const sign of [1,-1]){
   const v=car(14)
   let awards=0
   for(let i=0;i<hz*2;i++){
     const t=i/hz
     step(v,1,sign*(t<.6?1:t<.73?-1:0),t<.6,1/hz)
     if(v.driftPoints){awards+=v.driftPoints;v.driftPoints=0}
     if(i===hz-1){
       reference??=v.x
       close(sign*v.x,reference,.22)
     }
   }
   assert.equal(awards,5)
   assert.ok(Math.abs(v.slip)<.01)
 }
})
test('11.2 | steering alone, low speed and straight handbraking never pay',()=>{
 for(const [speed,steer,hand] of [[13,1,false],[4,1,true],[14,0,true]]){
   const v=car(speed)
   sequence(v,90,1,steer,hand);sequence(v,120)
   assert.ok(!v.driftPoints&&!v.driftDistance)
 }
})
test('11.3 | hard impact interrupts a drift, limits rebound, body settles, damage recovers',()=>{
 const v=car(15)
 sequence(v,60,1,-1,true)
 collisionResponse(v,13,13,1,true)
 assert.ok(v.speed<0&&v.speed>=-1.65&&!v.slip&&!v.driftDistance&&v.bump<0)
 const before=v.damage
 collisionResponse(v,9,9,1,true)
 assert.equal(v.damage,before)
 sequence(v,60,0,0,true)
 assert.ok(v.damage<before&&v.damage>0&&Math.abs(v.bodyPitch)<.005)
 sequence(v,120,1)
 assert.ok(v.speed>0&&!v.driftPoints)
 resetDrive(v,true)
 assert.ok(!v.damage&&!v.bodyRoll&&!v.bump)
})
test('11.3 | shallow side contacts retain forward motion with directional roll, lower damage',()=>{
 const v=car(13),hard=car(13)
 for(const a of [v,hard])resetDrive(a)
 collisionResponse(v,13,4,-1,false)
 collisionResponse(hard,13,13,0,true)
 assert.ok(v.speed>0&&v.damage<hard.damage&&v.sway<0)
})
const player=(gun=1)=>({gun,ammo:weapons.map(w=>w.capacity),reserve:initialReserve(),money:25,player:{x:1,z:2},time:1,pitch:0,yaw:0})
test('11.4 | all six profiles widen with movement and heat, ADS narrows the projected cone',()=>{
 for(let k=1;k<=6;k++){
   const s=player(k),base=spread(s)
   s.ads=true
   const tight=spread(s)
   assert.ok(tight<base*.5)
   assert.ok(conePixels(tight,47,900)<conePixels(base,62,900))
   s.footSpeed=3
   assert.ok(spread(s)>tight)
   s.ads=false;s.footSpeed=0;kickGun(s,.8)
   assert.ok(spread(s)>base)
 }
})
test('11.4 | 4096 deterministic cone rays cover the disc uniformly, also for steep aim',()=>{
 const cam=new PerspectiveCamera()
 cam.rotation.set(1.38,-2.47,.3,'YXZ')
 const axis=cam.getWorldDirection(new Vector3()),dir=axis.clone(),angle=.045
 let mean=0
 for(let i=0;i<4096;i++){
   coneRay(dir.copy(axis),cam.matrixWorld,angle,(i+.5)/4096,(i*.61803)%1)
   close(dir.length(),1)
   const a=axis.angleTo(dir)
   assert.ok(a<=angle)
   mean+=(Math.tan(a)/Math.tan(angle))**2
 }
 close(mean/4096,.5)
})
test('11.5 | burst recoil bounded and signed, player compensation cancels automatic return',()=>{
 const s=player(2)
 for(let i=0;i<25;i++){
   kickGun(s,i%2?.1:.9)
   recoverGun(s,.084)
 }
 assert.ok(s.pitch<-.1&&s.pitch>=-.161&&s.yaw>0)
 const p={...s}
 p.pitch=p.yaw=0
 recoverGun(p,.13)
 close(p.pitch,0);close(p.yaw,0)
 recoverGun(s,1.4)
 close(s.pitch,0);close(s.yaw,0)
 assert.equal(s.bloom,0)
})
test('11.5 | damage directions resolve left, right, rear relative to the camera',()=>{
 const s=player()
 for(const [x,z,yaw] of [[0,2,-Math.PI/2],[2,2,Math.PI/2],[1,3,Math.PI]]){
   incomingHit(s,{x,z})
   close(s.damageFrom,yaw)
   close(s.damageUntil,1.84)
 }
})
test('11.6 | tactical cancellation, locked final phase, partial reload conserves rounds',()=>{
 for(let k=1;k<=6;k++){
   const s=player(k)
   s.ammo[k]=1;s.reserve[k]=2
   assert.ok(beginReload(s)&&!beginReload(s))
   assert.equal(s.reload,handling[k].seconds)
   assert.ok(!triggerReady(s,false)&&triggerReady(s,true))
   assert.equal(s.reloadPhase,'idle')
   assert.ok(beginReload(s))
   tickReload(s,.7*s.reloadDuration)
   assert.ok(!triggerReady(s,true)&&s.reloadPhase==='seat')
   assert.equal(tickReload(s,1),2)
   assert.equal(tickReload(s,1),0)
   assert.ok(s.ammo[k]===3&&!s.reserve[k]&&!beginReload(s))
 }
})
test('11.6 | empty fire cannot abort, switching, boarding, fishing and knockdown cancel atomically',()=>{
 for(const stop of [{gun:2},{down:1},{boarding:{}},{seat:{}},{fishing:{}}]){
   const s=player()
   s.ammo[1]=0;s.buffs={focus:1}
   assert.ok(beginReload(s)&&!triggerReady(s,true))
   close(s.reload,handling[1].seconds*.85)
   Object.assign(s,stop)
   assert.equal(tickReload(s,3),0)
   assert.deepEqual([s.reload,s.ammo[1],s.reserve[1]],[0,0,24])
 }
})
function boot(saved){
 const s=player(),store={getItem:()=>saved,setItem(k,v){assert.equal(k,packKey);saved=v}}
 s.pack=inventory(s,weapons,()=>store)
 s.snapshot=()=>saved
 return s
}
test('11.6 | carried ammo pickups capped, restock prorated, empty wallet cannot spend, saved zeros persist',()=>{
 const s=boot()
 s.pack.select(1)
 s.reserve[1]=46
 assert.match(s.pack.scavenge(),/手枪/)
 assert.equal(s.pack.restock(),1)
 assert.equal(s.money,24)
 assert.equal(s.reserve[1],reserveLimit(1))
 assert.ok(!s.pack.scavenge()&&!s.pack.restock())
 s.reserve[1]=0;s.money=0
 assert.ok(!s.pack.restock())
 s.pack.save()
 assert.equal(boot(s.snapshot()).reserve[1],0)
 const save=JSON.parse(s.snapshot())
 delete save.reserve
 assert.equal(boot(JSON.stringify(save)).reserve[1],24)
 save.reserve=[0,-1,9000,.5,0]
 assert.deepEqual(boot(JSON.stringify(save)).reserve.slice(1,5),[24,64,12,0])
})
test('11.7 | a thin intermediate wall clips the camera even if the endpoint is clear',()=>{
 const arm=new Vector3(0,0,-5.18),target=new Vector3(0,2,0)
 let calls=0
 clipCameraArm(target,arm,(x,z,r)=>{calls++;return Math.abs(z+1.48)<r+.02})
 assert.ok(arm.z>-1.4&&arm.z<-1.23&&calls<25)
 const free=new Vector3(3,0,-4)
 clipCameraArm(target,free,()=>false)
 close(free.length(),5)
})

// Run the real hitscan with a camera deliberately peeking around the edge
// of cover. The wall is built in world space like a street chunk.
import * as T from 'three'
import {readFileSync} from 'node:fs'
async function firingLane(k=1){
 const noop=()=>{}
 if(!globalThis.document){
   const {boxes,cylinders,terrain}=JSON.parse(readFileSync('../resources/port/collision.json','utf8'))
   const samples=Array(57*57)
   for(let i=0;i<terrain.length;i+=3){
     const x=Math.round((terrain[i]+70)/2.5),z=Math.round((terrain[i+2]+70)/2.5)
     samples[x+57*z]=Math.round(terrain[i+1]*1000)
   }
   const ctx=new Proxy({createRadialGradient:()=>({addColorStop:noop}),createLinearGradient:()=>({addColorStop:noop})},{get:(o,k)=>o[k]||noop})
   globalThis.self=globalThis
   globalThis.document={
     createElement:()=>({getContext:()=>ctx}),
     getElementById:()=>({textContent:JSON.stringify({boxes,cylinders,samples}),remove:noop})
   }
 }
 const {initAction}=await import('./action.js')
 const scene=new T.Scene(),grip=new T.Group(),camera=new T.PerspectiveCamera()
 camera.position.set(0,1.6,0);grip.position.set(.85,1.35,0)
 const mesh=new T.Mesh(new T.BoxGeometry(.55,2,.12).translate(.7,1.3,-.7),new T.MeshBasicMaterial())
 const chunks=[{mesh,box:new T.Box3().setFromObject(mesh)}]
 const s={...player(k),player:new T.Vector3(),hits:0,targets:[],kick:0,ads:true}
 const notes=[]
 const a=initAction({scene,camera,chunks,uniforms:{flash:{value:new T.Vector4()}}},
   {people:[],clear:()=>true},s,{grip},{toast:noop},{note:f=>notes.push(f),shot:noop})
 for(const b of s.targets)b.done=true
 const [far,near]=s.targets
 for(const [b,z] of [[far,-7],[near,-4]]){
   b.done=false
   b.root.position.set(0,1.6,z)
 }
 return {s,a,near,far,mesh,notes,trace:scene.children.find(n=>n.isLine).geometry.attributes.position}
}
test('11.4/5 | shoulder sees target, muzzle behind cover blocks tracer and hit, nearest visible target confirms once',async()=>{
 const {s,a,near,far,mesh,notes,trace}=await firingLane()
 a.attack()
 assert.ok(!s.hits&&!near.done&&!s.hitUntil&&!notes.includes(1310))
 assert.ok(trace.getZ(1)>-.8&&trace.getZ(1)<-.6)
 mesh.visible=false
 s.time+=.3
 a.attack()
 assert.ok(near.done&&!far.done&&s.hits===1&&s.hitUntil>s.time)
 assert.equal(notes.filter(x=>x===1310).length,1)
 assert.equal(s.ammo[1],10)
})
test('11.5 | continuous SMG input keeps the same cadence across display rates',async()=>{
 for(const fps of [30,60,90,120]){
   const {s,a,mesh}=await firingLane(2)
   mesh.visible=false
   for(const b of s.targets)b.done=true
   for(let i=0;i<fps*2;i++){
     s.time=1+i/fps
     recoverGun(s,1/fps)
     a.attack(0,!i)
   }
   assert.equal(32-s.ammo[2],24,'shots at '+fps+'Hz')
 }
})
test('11.6 | all six weapons exhaust an entire saved inventory without generating ammunition',()=>{
 for(let gun=1;gun<=6;gun++){
   const s=player(gun),cap=weapons[gun].capacity
   for(let i=0;i<3*cap;i++){
     if(!s.ammo[gun]){
       assert.ok(beginReload(s))
       for(let j=0;j<200;j++)tickReload(s,.01)
     }
     s.ammo[gun]--
     assert.equal(s.ammo[gun]+s.reserve[gun],3*cap-i-1)
   }
   assert.ok(!beginReload(s))
 }
})
