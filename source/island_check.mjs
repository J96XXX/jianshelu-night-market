import {ROD} from './equipment.js'
import assert from 'node:assert/strict'

export function checkIsland({sim,frame,tap,get,pick}){
 const {state,world,island,offshore,move,press,release,camera}=sim
 const {player:p}=state
 const {npcs,shops,spawns,portals,games}=island.points
 assert.deepEqual([world.doors.length,world.stalls.length,world.vendors.size],[61,75,58])
 assert.deepEqual([npcs.length,shops.length],[44,58])
 const cars=world.vehicles.filter(v=>v.car)
 const car=cars[0],model=car.model
 const point=id=>spawns.find(q=>q.id===id)
 function go(q){move(q.x,q.z,q.a);frame()}
 function settle(n=60){for(let i=0;i<n;i++)frame()}
 function driveTo(q){
   Object.assign(car,q,{speed:0,steer:0})
   state.ride=car;go(q)
 }
 for(const v of cars){
   for(let j=0;j<=60;j++){
     const a=j*Math.PI/120
     assert.ok(world.fits(v,173.5+3*Math.sin(a),78.6-3*Math.cos(a),Math.PI/2+a),v.label+' turn '+j)
   }
   for(let j=0;j<=180;j++){
     const z=78+j*.07
     assert.ok(world.fits(v,176.5,z,Math.PI),v.label+' quay '+z)
     assert.ok(world.fits(v,176.5,z,0),v.label+' return '+z)
   }
 }
 let poses=0
 function testCar(x,z,a){
   assert.ok(world.fits(car,x+176.5,z+1043,a),'route '+[x,z,a])
   poses++
 }
 for(let i=0;i<=7655;i++)testCar(0,-958+i/10,Math.PI)
 for(let i=0;i<=100;i++){
   const t=Math.PI*i/200
   testCar(-5+5*Math.cos(t),-192.5+5*Math.sin(t),Math.PI+t)
 }
 for(let i=0;i<=1645;i++)testCar(-5-i/10,-187.5,1.5*Math.PI)
 for(let i=0;i<=100;i++){
   const t=Math.PI*i/200
   testCar(-169.5-5*Math.sin(t),-182.5-5*Math.cos(t),1.5*Math.PI-t)
 }
 for(let i=0;i<=2400;i++)testCar(-174.5-i/3000,-182.5+i/10,Math.PI)
 console.log(cars.length,'cars quay both ways, Southard to Duval poses',poses)
 const walker={x:176.5,z:76}
 for(let i=0;i<7500;i++)world.walk(walker,0,.1)
 assert.ok(walker.z>825.9,'walk '+walker.z)
 assert.ok(world.wall(181.99,450,.24)&&!world.wall(181.99,450,.24,21))
 const marina=games.find(q=>q.id==='fishing')
 assert.ok(!world.wall(marina.x,marina.z)&&!world.fits(car,marina.x,marina.z,marina.a))
 const q=shops.find(q=>q.id===15)
 assert.ok(world.wall(q.x+Math.sin(q.a)*2.6,q.z-Math.cos(q.a)*2.6,.25))
 driveTo({x:176.5,z:78,a:Math.PI})
 settle(6)
 press('KeyW')
 let builds=0,readyAt,arrival=0
 for(let i=0;i<620&&p.z<826;i++){
   frame(90)
   assert.equal(state.ride,car)
   assert.equal(car.model,model)
   assert.ok(offshore.stats.built<=1)
   builds+=offshore.stats.built
   if(p.z>500&&!readyAt&&offshore.root.getObjectByName('ground'))readyAt=p.z
   if(p.z>790&&p.z<816)arrival+=offshore.stats.built
   assert.ok(Number.isFinite(p.y)&&Math.abs(p.y-island.height(p.x,p.z))<.24||p.z<83)
 }
 release('KeyW')
 assert.ok(p.z>=826&&p.z<828,'W blocked at '+p.z)
 assert.ok(readyAt<650)
 assert.equal(arrival,0)
 console.log('W complete',p.z.toFixed(2),'ground loaded',readyAt.toFixed(2),'builds',builds,'arrival builds',arrival)
 driveTo({...portals[1],a:0})
 tap('KeyE');settle()
 assert.ok(Math.abs(p.z-89)<.05&&state.ride===car)
 assert.equal(car.steer,0);assert.equal(car.speed,0)
 driveTo({...portals[0],a:Math.PI})
 tap('KeyE');settle()
 assert.ok(Math.abs(p.z-825)<.05&&car.z===p.z&&state.ride===car)
 assert.ok(camera.position.z>810)
 tap('KeyF');settle(36)
 assert.ok(!state.ride&&!state.boarding)
 go({...portals[1],a:0});tap('KeyE');settle()
 assert.ok(Math.abs(p.z-89)<.05)
 go({...portals[0],a:Math.PI});tap('KeyE');settle()
 assert.ok(Math.abs(p.z-825)>2&&p.z>803,'occupied landing '+p.z)
 console.log('E returns, retained car, parked-car alternate landing OK')
 go(q);settle()
 assert.match(get('prompt').innerHTML,/西礁/)
 const {money}=state,visits=state.journal.shops.size,tasted=state.tasted.size
 tap('KeyE');frame()
 assert.ok(state.modal)
 pick('香烤海鱼');frame()
 assert.equal(state.money,money-18)
 assert.equal(state.tasted.size,tasted)
 assert.equal(state.journal.shops.size,visits)
 assert.ok(!state.inside)
 const slots=world.people.filter(a=>a.islander)
 assert.ok(slots.length<=9&&slots.every(a=>a.actor.root.userData.rocketbox))
 // Visit the current location of every original identity instead of
 // requiring them to respawn at yesterday's doorway.
 assert.equal(world.residents.filter(a=>a.source).length,npcs.length)
 for(const a of world.residents.filter(a=>a.source)){
   // Let the 190 ms admission pass run. A moving witness can start
   // behind another guest or within their reserved footprint. Follow the
   // same identity for at most six seconds, never accept a substitute.
   go({x:a.x+1.36,z:a.z,a:0})
   const present=()=>slots.some(r=>!r.offDuty&&r.point===a&&r.actor.root.visible)
   for(let i=0;i<72&&!present();i++){
     if(i%8===0&&i)move(a.x+1.28*Math.cos(i),a.z+1.28*Math.sin(i),0)
     frame(80)
   }
   assert.ok(present(),'NPC '+[a.id,a.x,a.z,p.x,p.z,...slots.map(r=>r.point?.id)])
 }
 // Real skinned actors must enter the optional routines on the same bounded
 // pool and put down props when a real social interaction interrupts them.
 const hour=state.climate.sky.hour,rain=state.climate.sky.rain
 go({x:-46,z:1095,a:2.25});settle(7)
 const beach=slots.filter(p=>!p.offDuty&&p.point?.activity)
 assert.ok(beach.length>=2)
 for(const p of beach){
   assert.ok(p.actor.root.userData.rocketbox)
   p.actor.root.updateMatrixWorld(true)
   p.actor.root.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite)))
 }
 // Fisher assignments rotate and officers may be in conversation.
 // Approach an occupied pier, then require a real rod on a live rig.
 let angler
 for(let i=0;i<45&&!angler;i++){
   const fishers=world.residents.filter(q=>q.action==='fish'&&q.pause>1.8)
   if(!fishers.length){for(let j=0;j<6;j++)frame(80);continue}
   const f=fishers[i%fishers.length]
   go({x:f.x-1.52,z:f.z-1.22,a:0})
   for(let j=0;j<16&&!angler;j++){
     frame(60)
     angler=slots.find(p=>!p.offDuty&&p.point?.stop==='fish'&&p.activity==='fish'&&p.actor.root.visible&&p.actor.activityProp?.visible)
   }
 }
 assert.ok(angler,'no live fishing shift with rod')
 angler.social=1;settle(5)
 assert.ok(!angler.actor.activityProp.visible)
 console.log('island life, skinned beach group and interrupted angler OK',hour,rain)
 // Verify actors, moving props and queue handoff on the same running pool,
 // including the contact and interaction passes used in the playable build.
 const [details,cycle,wheels]=sim.drawIslandLife.batches
 const find=key=>slots.find(a=>!a.offDuty&&a.point?.activity===key)
 go({x:-45.63,z:1099.2,a:.87});settle(14)
 const dog=find('dog')
 assert.ok(dog?.routine.dog&&dog.activity==='dog'&&details.count>=33)
 const start=dog.z
 for(let i=0;i<40;i++)frame(85)
 assert.ok(Math.abs(start-dog.z)>.8)
 assert.ok(Math.hypot(dog.routine.dog.x-dog.x,dog.routine.dog.z-dog.z)<1.65)
 go({x:6.34,z:1091.7,a:-.78});settle(12)
 const rider=find('cycle')
 assert.equal(rider?.activity,'cycle')
 // Yielding and changing direction are legal. Measure actual wheel
 // travel, including a U turn, and require the visible bike to resume.
 let travelled=0
 function pedal(){
   const {x,z}=rider
   frame(75)
   const step=Math.hypot(rider.x-x,rider.z-z)
   assert.ok(step<.44,'cycle discontinuity '+step)
   travelled+=step
 }
 for(let i=0;i<200&&(travelled<=5||!cycle.visible||!wheels.visible);i++)pedal()
 assert.ok(travelled>5&&cycle.visible&&wheels.visible,'travelled '+travelled)
 assert.ok(wheels.instanceMatrix.array.every(Number.isFinite))
 rider.social=.31;settle(4)
 assert.ok(!cycle.visible&&!wheels.visible)
 settle(20)
 assert.ok(cycle.visible&&wheels.visible)
 rider.bump={start:state.time,end:state.time+.38,force:.57,side:1}
 settle(3)
 assert.ok(!cycle.visible&&!wheels.visible)
 travelled=0
 for(let j=0;j<150&&(travelled<=.25||!cycle.visible||!wheels.visible);j++)pedal()
 assert.ok(cycle.visible&&wheels.visible&&travelled>.25,'pedal recovery '+travelled)
 console.log('post-contact cycling resumed, both wheels rebound')
 go({x:46.52,z:1080.75,a:-1.02});settle(15)
 const guests=slots.filter(a=>!a.offDuty&&a.point?.activity==='queue')
 assert.equal(guests.length,2)
 const served=new Set()
 for(let i=0;i<172;i++){
   frame(85)
   for(const g of guests)if(g.activity==='drink'&&g.actor.activityProp?.visible)served.add(g)
   assert.ok(Math.hypot(guests[0].x-guests[1].x,guests[0].z-guests[1].z)>.66)
 }
 assert.equal(served.size,2)
 assert.equal(world.people.filter(a=>a.islander).length,slots.length)
 console.log('live island slots',slots.length,'dog, bike, conversation interrupt, two orders OK')
 // Clear the purchased food. Holding an item deliberately blocks fishing.
 sim.social.putAway()
 go(marina);settle()
 assert.ok(sim.fishing.near()?.name.includes('西礁'),JSON.stringify([p.x,p.z,state.yaw,!!state.inHand,!!state.inside,!!state.down]))
 tap('KeyE');frame();assert.equal(state.gun,ROD,'fishing rod')
 tap('KeyM')
 assert.match(get('islandRoute').textContent,/丰城港/)
 get('islandRoute').click();frame()
 assert.match(get('waypoint').textContent,/丰城港/)
 go({x:176.5,z:76,a:Math.PI});settle(86)
 assert.ok(slots.every(a=>a.offDuty||a.point?.zone==='port'))
 assert.ok(slots.some(a=>!a.offDuty&&a.trip))
 assert.ok(sim.drawIslandLife.batches.every(o=>!o.visible))
 assert.ok(offshore.root.children.every(c=>c.name.startsWith('bridge-')))
 assert.equal(get('locationName').textContent,'丰城港')
 console.log('58 shop locations, purchase, 44 mobile identities, fishing, menu, unload OK')
}
