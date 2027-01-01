import assert from 'node:assert/strict'

// Run against the self-contained check bundle with actual event handlers.
export function check({sim,frame,tap,get,touchPress}){
 const {state:s,world,press,release,move,loot,camera,social}=sim
 const step=(n,ms=33.333)=>{for(let i=0;i<n;i++)frame(ms)}
 assert.deepEqual([world.doors.length,world.stalls.length,world.vendors.size],[61,75,58])
 const v=world.vehicles.find(c=>c.series==='roadster')
 assert.ok(world.mount(v))
 Object.assign(v,{x:35,z:75.1,a:Math.PI/2,speed:14})
 move(v.x,v.z,v.a)
 s.ride=v
 const start=s.money
 press('KeyW');press('KeyD');press('Space')
 step(16)
 assert.ok(v.breakaway&&v.driftDistance>=2.4&&v.slip>.25,'running drift '+[v.driftDistance,v.slip,v.speed])
 assert.match(get('counter').innerHTML,/漂移/)
 assert.ok(v.model.knuckles[0].rotation.y>v.model.knuckles[1].rotation.y)
 const slip=v.slip
 const spin=v.model.wheels.map(w=>w.rotation.x)
 step(1)
 assert.ok(v.model.wheels[0].rotation.x<spin[0])
 assert.equal(v.model.wheels[2].rotation.x,spin[2])
 assert.equal(v.model.wheels[3].rotation.x,spin[3])
 release('KeyD');release('Space');press('KeyA')
 step(4);release('KeyA');step(3);release('KeyW')
 assert.ok(s.money>start&&s.money<=start+12&&v.driftLock>0&&Math.abs(v.slip)<.08)
 assert.ok(v.model.wheels[2].rotation.x<spin[2])
 const paid=s.money
 step(2)
 assert.equal(s.money,paid)
 console.log('drift, HUD, axle, clean exit, one payout',slip.toFixed(3),paid-start)
 Object.assign(v,{x:.4,z:26.1,a:-Math.PI/2,speed:12,steer:0,slip:0})
 move(v.x,v.z,v.a)
 step(5)
 assert.ok(v.damage>0&&v.speed<=0&&world.fits(v,v.x,v.z,v.a),'hard stop '+[v.x,v.damage,v.speed])
 assert.match(get('counter').innerHTML,/车损/)
 press('KeyS');step(16);release('KeyS')
 assert.ok(v.speed<0&&v.x>.35)
 console.log('wall impact, damage HUD, reverse clearance',v.x.toFixed(2),v.damage.toFixed(3))
 s.ride=null
 world.resetVehicles()
 move(40,76,Math.PI/2)
 tap('Digit2');step(10)
 let radius,hit=false
 const sight=get('reticle')
 sight.style.setProperty=(name,value)=>{if(name==='--gap')radius=parseInt(value)}
 sight.classList.toggle=(name,value)=>{if(name==='hit')hit=value}
 const fov=camera.fov
 press('Aim');step(10)
 assert.ok(s.ads&&camera.fov<fov-10)
 const small=radius
 release('Aim');step(10)
 assert.ok(!s.ads&&small>radius)
 const hip=radius
 // Aim a balloon clear of the street. The checked position is recomputed
 // by the original animation each step, so test the camera ray in flight.
 const b=s.targets[0]
 s.view=1
 s.pitch=-.32
 b.x=s.player.x+4;b.z=s.player.z;b.done=false
 step(5)
 const target=b.root.position
 s.yaw=Math.atan2(target.x-camera.position.x,camera.position.z-target.z)
 s.pitch=-Math.atan2(target.y-camera.position.y,Math.hypot(target.x-camera.position.x,target.z-camera.position.z))
 frame()
 console.log('balloon NDC',target.clone().project(camera).toArray().map(x=>x.toFixed(3)),camera.position.toArray(),target.toArray())
 tap('Fire');frame()
 assert.ok(!s.ads&&s.kick&&s.bloom&&s.ammo[1]===11&&radius<hip)
 assert.ok(b.done&&hit&&s.hitUntil>s.time,'balloon '+[s.hits,b.done,hit])
 assert.ok(s.riseLeft>0)
 move(s.player.x,s.player.z,s.yaw)
 assert.equal(s.riseLeft,0)
 step(10)
 assert.ok(!hit)
 console.log('hip, ADS, cone gaps and hitscan marker',hip,small)
 tap('KeyR');step(3)
 assert.equal(s.reloadPhase,'extract')
 touchPress('Fire');frame()
 assert.equal(s.reload,0)
 assert.equal(s.ammo[1],10)
 const spare=s.reserve[1]
 tap('KeyR');step(22)
 assert.equal(s.reloadPhase,'seat')
 tap('Fire');frame()
 assert.ok(s.reload&&s.ammo[1]===10)
 step(10)
 assert.deepEqual([s.reload,s.ammo[1],s.reserve[1]],[0,12,spare-2])
 s.reserve[1]=0;s.ammo[1]=0
 tap('Fire');frame()
 assert.equal(s.reload,0)
 assert.match(get('toast').textContent,/弹药用尽/)
 const cash=s.money
 loot.drop(s.player.x,s.player.z,1,4)
 Object.assign(s.coins[0],{vx:0,vz:0})
 step(12)
 assert.equal(s.reserve[1],1)
 assert.equal(s.money,cash+4)
 tap('KeyR');step(31)
 assert.deepEqual([s.ammo[1],s.reserve[1]],[1,0])
 tap('KeyB')
 const buy=get('packActions').children.find(c=>c.textContent.includes('备弹'))
 assert.ok(buy)
 buy.click();buy.click()
 assert.equal(s.money,cash-1)
 assert.equal(s.reserve[1],12)
 tap('Escape');step(2)
 console.log('press-interrupt, locked reload, empty, real pickup, partial load, priced refill, stale click OK')
 s.immune=0
 social.struck({x:s.player.x,z:s.player.z-1},10)
 frame()
 const indicator=get('incoming')
 assert.ok(!indicator.hidden&&indicator.style.transform.includes('rotate('))
 const old=indicator.style.transform
 s.yaw+=1
 frame()
 assert.notEqual(old,indicator.style.transform)
 step(30)
 assert.equal(indicator.hidden,true)
 console.log('damage direction follows view and expires')
}
