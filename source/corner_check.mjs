// Replay held keyboard inputs against the check build, including irregular
// timestamps. Only set the initial car pose. Afterwards physics owns it.
import assert from 'node:assert/strict'
import {road,roadEnd,bendStart,radius} from './crossing.js'
export function verifyDrive({move,state,camera,world,press,release,offshore},frame,scene){
 const car=world.vehicles.find(v=>v.kind==='sports'),model=car.model
 const harbor=scene.getObjectByName('丰城港'),wild=scene.getObjectByName('海滨林地 · 野兽与猎获')
 const held=new Set()
 function hold(key,value){
   if(value===held.has(key))return
   if(value){held.add(key);press(key)}
   else{held.delete(key);release(key)}
 }
 move(0,53,Math.PI)
 Object.assign(car,{x:0,z:53,a:Math.PI,speed:0,steer:0})
 state.ride=car;state.pitch=.13
 for(let j=0;j<110;j++)frame(1000/60)
 let minBoom=Infinity,maxDeviation=0,seenWild=false,seenPort=false,frames=0
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
 while(car.x<112&&frames<1100){
   const {x,z,a}=car
   const s=z<bendStart?z-bendStart:x>=radius?roadEnd+x-radius:radius*Math.atan2(z-bendStart,radius-x)
   const p=road(s),q=road(s+3)
   maxDeviation=Math.max(maxDeviation,Math.hypot(x-p.x,z-p.z))
   const e=wrap(Math.atan2(q.x-x,z-q.z)-a)-.095*car.steer
   hold('KeyW',car.speed<(s<22?7:12))
   hold('KeyA',e<-.012);hold('KeyD',e>.012)
   const ms=frames%57===31?65:frames%3===0?1000/30:1000/60
   frame(ms);frames++
   assert.ok(state.ride===car&&car.model===model&&!state.down)
   assert.ok(Math.hypot(x-car.x,z-car.z)<=car.maxSpeed*ms/1000+1e-4)
   assert.ok(Math.abs(wrap(car.a-a))<.09)
   if(s>=-3&&s<=21){
     const c=camera.position
     minBoom=Math.min(minBoom,Math.hypot(c.x-car.x,c.z-car.z))
     assert.ok(!world.wall(c.x,c.z,.09,c.y),'camera collision at '+s)
     assert.ok(Math.abs(camera.rotation.z)<1e-7)
     assert.ok(!world.wall(car.x,car.z,.31),'car entered obstacle at '+s)
     assert.equal(offshore.stats.built,0)
     seenWild||=wild.visible
     seenPort||=harbor.visible
   }
 }
 for(const key of held)release(key)
 assert.ok(car.x>=112&&seenWild&&seenPort&&maxDeviation<1.5&&minBoom>4,JSON.stringify({maxDeviation,minBoom,seenPort,seenWild,x:car.x}))
 press('Space')
 for(let i=0;i<65;i++)frame(1000/60)
 release('Space')
 assert.equal(car.speed,0)
 console.log('corner drive and brake OK',JSON.stringify({frames,maxDeviation,minBoom,x:car.x}))
}
