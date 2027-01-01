import assert from 'node:assert/strict'
import {bridgeX} from './island.js'
export function check({sim,frame,tap,get,touchPress}){
 const {state,world,move,press,release}=sim
 const {commuters:flow,walkers,residents}=world,slots=world.people.filter(p=>p.islander)
 const step=n=>{for(let i=0;i<n;i++)frame(50)}
 const finishEntry=()=>{
   assert.equal(state.boarding?.side,-1)
   for(let i=0;i<64&&state.boarding;i++){
     const b=state.boarding
     if(b.px>0)assert.ok(b.px>1||Math.abs(b.pz)>b.v.model.profile.L+.18,'passenger already seated')
     assert.equal(b.v.model.passenger.rotation.y,0)
     step(1)
   }
   assert.ok(!state.boarding&&state.ride)
 }
 const player=state.player,count=flow.cars.length,vehicles=world.vehicles.length
 assert.equal(get('streetGoal').hidden,true)
 assert.deepEqual([world.doors.length,world.stalls.length,world.vendors.size],[61,75,58])
 assert.ok(residents.length>=124)
 const source=residents.find(q=>q.source?.role==='local'),before={x:source.x,z:source.z}
 move(bridgeX+12,360,0);step(5)
 const c=flow.cars.find(c=>c.sign===1&&c.z>180&&c.z<620)
 assert.ok(c&&c.driver.body.parent===c.model.root)
 move(bridgeX-4.6,c.z+26,Math.PI)
 for(let i=0;i<130&&flow.closest(player)!==c;i++)step(1)
 assert.equal(flow.closest(player)?.id,c.id,'walking distance from stopped car')
 assert.ok(c.model.root.visible&&c.model.near.visible&&c.driver.body.visible)
 assert.match(get('prompt').innerHTML,/接手驾驶/)
 assert.ok(world.blocked(c.x,c.z,.28)&&!world.blocked(c.x,c.z,.28,c))
 touchPress('KeyF');step(1)
 assert.equal(state.ride?.id,c.id,'touch shoulder pickup')
 assert.ok(state.boarding&&c.borrowed&&world.vehicles.includes(c)&&!flow.cars.includes(c))
 assert.equal(world.vehicles.length,vehicles+1)
 assert.equal(flow.cars.length,count-1)
 finishEntry()
 assert.equal(c.driver.body.position.x,.33)
 assert.equal(state.boarding,null)
 assert.ok(state.journal.rides.has(c.label)&&state.journal.models.includes(c.label))
 const start=c.z
 press('KeyW');step(29);release('KeyW')
 assert.ok(c.z>start+2&&Math.hypot(player.x-c.x,player.z-c.z)<.01)
 tap('KeyF');step(32)
 assert.ok(!state.ride&&!world.blocked(player.x,player.z,.21))
 tap('KeyF');step(32)
 assert.equal(state.ride?.id,c.id,'reboard parked car')
 tap('KeyF');step(32)
 assert.ok(!state.ride)
 console.log('Touch takeover, driver, boarding, ticket, acceleration, exit and reboard OK',c.kind,c.z-start)
 move(1.1,1051,0);step(10)
 assert.equal(flow.cars.length,count)
 assert.equal(world.vehicles.length,vehicles)
 assert.equal(c.driver.body.position.x,-.33)
 assert.ok(!c.borrowed&&!flow.loans.length)
 assert.ok(Math.hypot(source.x-before.x,source.z-before.z)>4)
 const p=slots.find(p=>!p.offDuty&&p.point.walking)
 assert.ok(p&&p.actor.root.visible)
 const origin={x:p.x,z:p.z},identity=p.point
 step(54)
 assert.ok(Math.hypot(identity.x-origin.x,identity.z-origin.z)>.1||identity.pause>0)
 assert.ok(walkers.meshes[0].count>0&&walkers.meshes[0].count<=walkers.cap)
 for(const b of walkers.meshes)assert.ok(b.instanceMatrix.array.every(Number.isFinite))
 console.log('Island background clock, live rigs and walkers',residents.length,slots.length,walkers.meshes[0].count)
 // Re-enter the bridge from the opposite sidewalk using a real key event.
 move(bridgeX+12,300,0);step(3)
 const back=flow.cars.find(q=>q.sign<0&&q.z>180&&q.z<630)
 move(bridgeX+4.6,back.z-24,0)
 for(let i=0;i<130&&flow.closest(player)!==back;i++)step(1)
 assert.equal(flow.closest(player)?.id,back.id)
 tap('KeyF');finishEntry()
 assert.equal(state.ride?.id,back.id)
 tap('KeyF');step(35)
 world.resetVehicles()
 assert.equal(flow.cars.length,count)
 assert.equal(world.vehicles.length,vehicles)
 assert.ok(flow.cars.every(c=>!c.borrowed&&c.driver.body.position.x===-.33))
 console.log('Keyboard pickup, reverse lane, loan cleanup and reset OK')
}
