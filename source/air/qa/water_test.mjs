import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Vector3} from 'three'
import {seaHeight} from '../ocean/index.js'
import {createFlight,stepFlight,landHere,createRig} from '../flight/index.js'
const sea={x:0,z:420,y:0,kind:'water',yaw:0}
const make=()=>createFlight({start:sea,goal:{x:0,z:800},afloat:(x,z)=>z<455})
function run(f,n,input={}){
 for(let i=0;i<n;i++)stepFlight(f,{throttle:0,lift:0,turn:0,boost:false,...input},.01,true)
}
test('animated water touchdown, wave lock, propulsion, shore, steering and lift',()=>{
 const f=make(),rig=createRig(new Scene(),{})
 Object.assign(f,{phase:'cruise',float:0,y:7,fold:.9})
 assert.ok(landHere(f,sea))
 run(f,100)
 rig.update(f)
 const hull=rig.node.getObjectByName('伸缩浮筒')
 assert.ok(hull.visible&&hull.scale.z>.1&&hull.scale.z<.99)
 run(f,130)
 assert.equal(f.phase,'water')
 assert.equal(f.y,seaHeight(f.x,f.z,f.time)+1.18)
 run(f,350,{throttle:1,boost:true})
 assert.ok(f.ashore&&f.z<455&&f.z>454)
 run(f,190,{turn:1,throttle:1})
 assert.ok(f.x< -5&&f.speed>6)
 run(f,100,{throttle:-1})
 assert.ok(f.speed<.5)
 run(f,60,{lift:1})
 assert.ok(f.phase==='lift'&&f.float>0&&f.float<1)
 run(f,175)
 rig.update(f)
 assert.ok(f.phase==='cruise'&&!hull.visible&&rig.muzzle(0,new Vector3()).y>2)
 rig.dispose()
})
test('manual abort retracts partially deployed hulls',()=>{
 const f=make()
 Object.assign(f,{phase:'cruise',float:0,y:9})
 landHere(f,sea)
 run(f,110)
 const w=f.float
 run(f,2,{lift:1})
 assert.ok(w>0&&Math.abs(f.float-w)<.01)
 run(f,210)
 assert.equal(f.float,0)
})
