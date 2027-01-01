import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {pulseCannon,pulseRay,pulseSound} from '../pulse.js'
import {flightTargets} from '../targets.js'
import {createRig} from '../flight/index.js'

const clear=(ray,d)=>d
const ray=(x,y,z,target)=>new T.Ray(new T.Vector3(x,y,z),new T.Vector3(...target).sub(new T.Vector3(x,y,z)).normalize())
const person={x:0,y:6,z:-7,w:.4,h:1.8,d:.4,a:0,kind:'person'}
const vehicle={x:0,y:6,z:-14,w:.93,h:1.55,d:2.1,a:Math.PI/2,kind:'vehicle'}
test('nearest hit wins against rotated car, street cover, an empty sky ray and sea waves',()=>{
 const r=ray(0,7,0,[0,7,-9])
 assert.equal(pulseRay(r,99,clear,[vehicle,person],0).target,person)
 const car=pulseRay(r,99,clear,[vehicle],0)
 assert.equal(car.kind,'vehicle')
 assert.ok(Math.abs(car.point.z+13.07)<.001)
 const wall=pulseRay(r,99,()=>4,[vehicle,person],0)
 assert.equal(wall.kind,'solid')
 assert.equal(wall.point.z,-4)
 assert.ok(!wall.target)
 assert.equal(pulseRay(r,5,clear,[person],0).kind,'')
 assert.equal(pulseRay(ray(0,24,415,[0,0,415]),99,clear,[],0).kind,'water')
})
test('procedural impact timbres separate splash, armor and pulse launch',()=>{
 const notes=kind=>{
   const log=[]
   pulseSound({note:(...args)=>log.push(args)},kind)
   return log
 }
 assert.equal(notes('').length,2)
 assert.notDeepEqual(notes('vehicle'),notes('water'))
 assert.notDeepEqual(notes('person'),notes('solid'))
 assert.ok(notes('water').some(n=>n[4]==='noise'))
})
test('camera sees the target but the muzzle is behind cover, then alternating emitters can fire clear',()=>{
 const root=new T.Scene(),camera=new T.PerspectiveCamera(),hits=[],notes=[]
 const rig=createRig(root,{})
 const f={x:0,y:7,z:0,bank:0,pitch:0,yaw:Math.PI,time:1,boost:0,fold:1,aim:{x:0,y:0},phase:'cruise'}
 camera.position.set(0,7,3);camera.updateMatrixWorld()
 rig.update(f)
 assert.ok(rig.muzzle(0,new T.Vector3()).distanceTo(rig.muzzle(1,new T.Vector3()))>1.6)
 let obstruction=true
 const trace=(r,max)=>r.origin.z<2&&obstruction?2:max
 const cannon=pulseCannon(root,rig,trace,{update:()=>[person],hit:t=>hits.push(t)},{note:(...args)=>notes.push(args)})
 assert.equal(cannon.update(f,camera,true),'撞击')
 assert.equal(hits.length,0)
 obstruction=false
 f.time+=.07
 cannon.update(f,camera,true)
 assert.equal(hits.length,0)
 f.time+=.14
 assert.equal(cannon.update(f,camera,true),'震退')
 assert.equal(hits[0],person)
 f.phase='approach';f.time+=.46
 assert.equal(cannon.update(f,camera,true),'')
 assert.equal(hits.length,1)
 assert.equal(notes.length,8)
 cannon.clear()
 assert.ok(root.children.slice(1).every(c=>!c.visible))
})
test('flight borrowing restores NPC, vehicle, parent, pose and visibility, balloon pops once',()=>{
 const scene=new T.Scene(),root=new T.Scene(),camera=new T.PerspectiveCamera()
 const make=()=>{const n=new T.Group();n.visible=false;n.position.set(3,2,1);scene.add(n);return n}
 const p={x:0,z:-14,angle:1,actor:{root:make()}},hidden={...p,offDuty:true,actor:{root:make()}}
 const car={x:0,z:-17,a:.7,car:true,speed:8,model:{root:make()}}
 const balloon={x:0,z:-16,root:make()}
 let hits=0
 const t=flightTargets(root,{people:[p,hidden],vehicles:[car]},{targets:[balloon]},()=>0,true,q=>{q.done=true;hits++})
 t.collect()
 const visible=t.update(camera,1)
 assert.equal(visible.length,3)
 assert.equal(hidden.actor.root.parent,scene)
 for(const q of visible)t.hit(q,1)
 assert.ok(p.fear>0)
 assert.equal(t.update(camera,1.1).length,2)
 assert.equal(hits,1)
 assert.ok(car.model.root.rotation.z!==0)
 assert.equal(car.speed,8)
 t.clear()
 assert.equal(root.children.length,0)
 for(const n of scene.children){
   assert.equal(n.visible,false)
   assert.equal(n.rotation.z,0)
   assert.deepEqual(n.position.toArray(),[3,2,1])
 }
 assert.equal(scene.children.length,4)
})
