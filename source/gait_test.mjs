import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {makeHero} from './hero.js'
import {makeActor} from './actors.js'
import {phaseDelta,faceTravel} from './gait.js'
T.TextureLoader.prototype.load=()=>new T.Texture()
const tau=Math.PI*2
function rig(hero,start=0){
 const a=hero?makeHero(()=>[]):makeActor(4)
 const r=a.root
 const right=hero?r.getObjectByName('thighR'):r.children[0].children[2]
 const knee=right.children.find(o=>!o.isMesh),boot=knee.children.find(o=>!o.isMesh)
 const arm=hero?r.getObjectByName('upperArmR'):a.grip.parent.parent.parent
 let phase=start,time=0
 function tick(v,dt,goal=0){
   r.rotation.y=faceTravel(a,r.rotation.y,goal,dt)
   r.position.x-=Math.sin(goal)*dt*v
   r.position.z-=Math.cos(goal)*dt*v
   phase+=phaseDelta(dt,v,r.scale.x)
   time+=dt
   a.pose(time,phase,v,false,0,false,0,0)
   a.perform(time,phase,v,hero?{}:{i:4})
   r.updateMatrixWorld(true)
   const foot=boot.getWorldPosition(new T.Vector3())
   assert.ok(Number.isFinite(foot.lengthSq()))
   return {foot,cycle:phase/tau%1,hip:right.getWorldPosition(new T.Vector3()).y}
 }
 return {a,r,right,knee,boot,arm,tick}
}
test('continuous stride lengths, including the old 3 m/s speed boundary',()=>{
 for(const speed of [1,1.85,2.57,3,3.27,5.6]){
   const distance=dt=>tau*dt*speed/phaseDelta(dt,speed)
   assert.ok(Math.abs(distance(1/120)-distance(1/30))<1e-6)
   assert.ok(Math.abs(phaseDelta(.03,speed)-phaseDelta(.03,speed+.0001))<.0001)
   assert.ok(Math.abs(phaseDelta(.03,speed,1.1)*1.1-phaseDelta(.03,speed))<1e-6)
 }
})
for(const hero of [true,false]){
 const name=hero?'hero':'citizen'
 test(name+' foot contacts, counter-swing and weight transfer at walk, jog and sprint',()=>{
   for(const v of [1,2.57,5.6]){
     const {r,tick,arm,knee,boot}=rig(hero)
     const dt=1/120
     let prev,maxSlide=0,checks=0,low=2,high=0,forward=0,back=0
     for(let i=0;i<550;i++){
       const {foot,cycle,hip}=tick(v,dt)
       if(i<80)continue
       assert.ok(knee.rotation.x<0&&knee.rotation.x> -2.8)
       if(cycle>=.08&&cycle<.15){
         // The ankle travels in an arc during heel strike. Measure the
         // supporting heel in world space through the flat stance.
         const heel=boot.localToWorld(new T.Vector3(0,-.08,.062))
         if(prev){maxSlide=Math.max(maxSlide,prev.distanceTo(heel));checks++}
         prev=heel
       }else prev=null
       if(cycle<.035&&foot.z<r.position.z&&arm.rotation.x<0)forward++
       if(Math.abs(cycle-.5)<.025&&arm.rotation.x>0)back++
       low=Math.min(low,hip);high=Math.max(high,hip)
     }
     assert.ok(checks>12&&maxSlide<.0005,JSON.stringify({v,checks,maxSlide}))
     assert.ok(forward&&back)
     assert.ok(high-low>.009&&high-low<.135,JSON.stringify({low,high}))
   }
 })
 test(name+' idle and 180° pivot keep the hips stable, feet settle after a hard stop',()=>{
   const {r,tick,arm}=rig(hero)
   for(let i=0;i<18;i++)tick(0,1/60)
   assert.ok(arm.rotation.z>.08&&arm.rotation.z<.21)
   let lifted=false,prev
   for(let i=0;i<120;i++){
     const before=r.rotation.y
     const {foot,hip}=tick(0,1/60,Math.PI)
     assert.ok(Math.abs(r.rotation.y-before)<.15&&hip>.82)
     if(foot.y>.1)lifted=true
   }
   assert.ok(lifted&&Math.abs(r.rotation.y-Math.PI)<.001)
   for(let i=0;i<114;i++)prev=tick(5.6,1/60,Math.PI).foot
   for(let i=0;i<90;i++){
     const {foot}=tick(0,1/60,Math.PI)
     assert.ok(foot.distanceTo(prev)<.16)
     if(i>70)assert.ok(foot.distanceTo(prev)<.0001)
     prev=foot
   }
 })
}
test('one animated distant outfit draw, independent skeletons and shared buffers',()=>{
 const a=makeActor(3),b=makeActor(3)
 a.setHeadLod(false);b.setHeadLod(true)
 const mesh=h=>h.root.getObjectByName('tailored_pedestrian')
 const far=mesh(a),near=mesh(b)
 const visible=h=>{let count=0;h.root.traverseVisible(o=>{if(o.isMesh)count++});return count}
 assert.equal(visible(a),1)
 assert.ok(visible(b)>4)
 assert.notEqual(far.skeleton,near.skeleton)
 assert.equal(far.geometry.index,near.geometry.index)
 assert.equal(far.geometry.drawRange.start,0)
 assert.ok(near.geometry.drawRange.start>0)
 const {skinWeight:w,skinIndex:j}=near.geometry.attributes
 let blended=0
 for(let i=0;i<w.count;i++){
   assert.ok(Math.abs(w.getX(i)+w.getY(i)-1)<1e-6)
   if(w.getX(i)>0&&w.getY(i)>0)blended++
   assert.ok(j.getX(i)<far.skeleton.bones.length&&j.getY(i)<far.skeleton.bones.length)
 }
 assert.ok(blended>160)
 a.root.position.set(-3,0,41)
 a.pose(.5,1.4,2,false,0,false,0,0)
 a.perform(.5,1.4,2,{i:2})
 a.root.updateMatrixWorld(true)
 const v=new T.Vector3()
 for(let i=0;i<w.count;i+=9)assert.ok(far.getVertexPosition(i,v).length()<2.2)
 a.setHeadLod(true)
 assert.equal(far.geometry,near.geometry)
})
test('walkers can enter view mid-swing, accelerate, reverse and brake at uneven frame intervals',()=>{
 for(const start of [.18,.32,.56,.68,.81,.93]){
   const {r,tick}=rig(false,tau*start)
   r.scale.setScalar(.96)
   for(let i=0;i<128;i++){
     const dt=[1/30,1/90,1/60,.041][i%4]
     const {hip}=tick(i<30?1.1:i<65?3.45:i<90?2.2:0,dt,i>48?-Math.PI:0)
     assert.ok(hip>.62&&hip<.92)
     if(i===26)r.position.z+=55
   }
   r.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite)))
 }
})

test('standing proportions from deformed chin to crown, excluding hats and glasses',()=>{
 const v=new T.Vector3()
 for(const index of [0,1,2,3,5,11,14]){
   const a=index?makeActor(index):makeHero(()=>[])
   a.pose(.2,0,0,false,0,false,0,0)
   a.perform(.2,0,0,index?{i:index}:{})
   a.root.updateMatrixWorld(true)
   const [face,hair]=index?a.head.getObjectByName('npc_hm08_head').children:
     ['hm08_face','hm08_hair'].map(n=>a.root.getObjectByName(n))
   let yMax=-Infinity,chin=Infinity
   for(const mesh of [face,hair]){
     for(let j=0;j<mesh.geometry.attributes.position.count;j++){
       mesh.getVertexPosition(j,v).applyMatrix4(mesh.matrixWorld)
       yMax=Math.max(yMax,v.y)
       if(mesh===face&&v.z<-.09)chin=Math.min(chin,v.y)
     }
   }
   const ratio=yMax/(yMax-chin)
   assert.ok(ratio>6.9&&ratio<7.6,JSON.stringify({index,ratio}))
 }
})
