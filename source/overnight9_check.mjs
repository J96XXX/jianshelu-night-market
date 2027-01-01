import assert from 'node:assert/strict'

// Exercise held input, real scene physics, graphics and the inventory callbacks.
export function overnight9({sim,frame,tap,boxes}){
 const {state,press,release,world,move,fishing,camera}=sim
 const {player:p}=state,X=166+boxes[9][0],Z=83+boxes[9][2]
 const step=(n,ms=50)=>{for(let i=0;i<n;i++)frame(ms)}
 assert.deepEqual([world.doors.length,world.stalls.length,world.vendors.size],[61,75,58])
 move(176.5,229,Math.PI)
 state.stamina=0
 press('ShiftRight');press('KeyW')
 for(let i=0;i<260;i++){
   frame(50)
   assert.ok(state.sprinting,'lost sprint '+i)
   if(i>6)assert.ok(state.footSpeed>5.4,'speed '+state.footSpeed)
 }
 release('KeyW');release('ShiftRight')
 assert.ok(p.z>300)
 console.log('13s held sprint from zero stamina',p.z-229)
 assert.ok(world.people.some(a=>a.trip&&!a.offDuty&&a.point.zone==='bridge'))
 assert.ok(world.commuters.cars.some(c=>c.model.root.visible))
 move(X-2.26,Z+1.6,0)
 press('KeyW');step(71);release('KeyW');step(6)
 assert.ok(p.deck&&p.z<Z-3.2)
 press('KeyA');step(12);release('KeyA');step(6)
 state.yaw=Math.PI
 press('KeyW');step(74);release('KeyW');step(6)
 assert.ok(p.deck&&p.z>Z+3.3,'window '+[p.x-X,p.z-Z])
 tap('Digit0');step(6)
 assert.equal(state.gun,9)
 tap('Fire');step(3)
 assert.ok(!state.fishing)
 tap('Space');step(19)
 assert.ok(p.deck&&p.z<Z+4.5)
 tap('KeyE');step(30)
 assert.ok(!world.wall(p.x,Z+4.82,.09,p.y+1.5))
 press('Fire');step(27)
 assert.equal(state.fishing?.phase,'charge')
 const old=Math.random
 try{Math.random=()=>.04;release('Fire')}finally{Math.random=old}
 const f=state.fishing
 assert.ok(f.site.includes('二楼')&&f.distance>20)
 const start=fishing.bag.count
 for(let i=0;i<110&&f.phase!=='bite';i++)frame(55)
 assert.equal(f.phase,'bite')
 const bob=fishing.rig.bobber.position
 assert.ok(bob.z>88&&Math.abs(bob.y)<.65)
 const screen=bob.clone().project(camera)
 assert.ok(Math.abs(screen.x)<1&&Math.abs(screen.y)<1)
 press('Fire')
 let held=true
 for(let j=0;f.phase==='reel'&&j<360;j++){
   const want=f.barY+.14*f.velocity<f.fishY
   if(held!==want){held=want;held?press('Fire'):release('Fire')}
   frame(66)
   if(f.phase==='reel')assert.ok(bob.z>88,'dry retrieve '+bob.z)
 }
 if(held)release('Fire')
 assert.equal(f.phase,'caught')
 assert.equal(fishing.bag.count,start+1)
 tap('Digit1');step(8)
 assert.ok(!state.fishing&&state.gun===0)
 tap('KeyE');step(30)
 assert.ok(world.wall(p.x,Z+4.82,.09,p.y+1.5))
 tap('KeyE');step(30)
 const hp=state.hp
 tap('Space')
 let y=p.y
 for(let i=0;i<30;i++){
   frame(45)
   assert.ok(Math.abs(p.y-y)<.54)
   y=p.y
 }
 assert.ok(!p.deck&&p.z>Z+8&&!world.blocked(p.x,p.z,.24))
 assert.equal(hp,state.hp)
 console.log('stairs, closed pane, rod, cast, catch, switch, close, reopen, jump',f.distance,p.z-Z)
}
