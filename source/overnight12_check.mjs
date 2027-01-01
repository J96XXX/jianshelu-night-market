import assert from 'node:assert/strict'
import {bridgeX,bridgeEnd,spawn,portals} from './island.js'

export function check({sim,frame,tap,get,touchPress,clickListeners,options,pick}){
 const {state:s,world,move,press,release}=sim,p=s.player
 const desktop=process.argv.includes('--desktop'),use=desktop?tap:touchPress
 const text=k=>get(k).textContent,way=()=>text('waypoint'),prompt=()=>get('prompt').hidden?'':get('prompt').innerHTML
 const run=(n=1,ms=34)=>{for(let i=0;i<n;i++)frame(ms)}
 const at=(x,z,a=0)=>{move(x,z,a);run()}
 const home={x:p.x,z:p.z,a:p.a}
 const tour=()=>{tap('KeyM');get('tourRoute').click();run()}
 assert.deepEqual([world.doors.length,world.stalls.length,world.vendors.size],[61,75,58])
 assert.equal(s.checkpoint,'home')
 run(10)
 tour()
 assert.match(way(),/花拱门/)
 assert.match(text('objective'),/夜游 1\/5/)
 at(125,76,-Math.PI/2)
 assert.doesNotMatch(prompt(),/返街|返回建设路/)
 at(0,45,0)
 press('KeyW');run(16);release('KeyW');run(4)
 assert.match(way(),/丰城港/)
 assert.ok(s.journal.prints.has(0))
 // Buy a real serving en route. The order receipt cannot replace the tour.
 const stall=world.stalls.filter(q=>!q.closed).sort((a,b)=>b.z-a.z)[0]
 const x=Math.sign(stall.x)
 at(1.75*x,stall.z,x*Math.PI/2)
 use('KeyE')
 if(text('shopTitle')!==stall.name)pick(stall.name)
 assert.equal(text('shopTitle'),stall.name)
 options()[0].click();run(2)
 assert.ok(s.tasted.size===1&&s.money<108)
 assert.match(way(),/丰城港/)
 // A manual pin takes over, and the menu offers the same unfinished leg.
 tap('KeyM');get('toHome').click();run()
 assert.match(way(),/回家/)
 tour();assert.match(way(),/丰城港/)
 at(125,76,Math.PI/2)
 assert.match(way(),/群岛大桥/)
 at(bridgeX,76,Math.PI)
 assert.doesNotMatch(prompt(),/返回建设路|返街/)
 at(bridgeX,96,Math.PI)
 assert.match(way(),/杜瓦尔街/)
 assert.match(prompt(),/快速通行/)
 tap('KeyK');run()
 assert.ok(s.ride?.skate)
 assert.match(prompt(),desktop?/按 K 收板.*按 E/:/点收板.*点互动/)
 tap('KeyK');run(4)
 assert.ok(!s.ride)
 const trip=(dest)=>{
   use('KeyE')
   for(let i=0;i<240&&Math.abs(p.z-dest.z)>16;i++)frame()
   assert.ok(Math.abs(p.z-dest.z)<=16,'unreached '+dest.id+' at '+p.z)
   assert.ok(!s.ride&&!s.boarding)
   run(4)
 }
 // Cancel a cold jump before the landing, then reuse the same gate.
 at(bridgeX,96,Math.PI);use('KeyE');tap('Escape');run(3)
 assert.ok(Math.abs(p.z-96)<1)
 assert.match(text('toast'),/取消/)
 trip(spawn('arrival'))
 assert.ok(p.z>bridgeEnd)
 assert.match(way(),/杜瓦尔街/)
 at(bridgeX,portals[1].z,Math.PI)
 assert.match(prompt(),/反向快返/)
 const town=spawn('town')
 at(town.x,town.z,Math.PI)
 assert.match(way(),/回家/)
 assert.match(text('objective'),/夜游 5\/5/)
 at(bridgeX,774,Math.PI)
 assert.match(text('district'),/691 m 到港/)
 at(bridgeX,816);trip(spawn('approach'))
 assert.match(text('district'),/到港/)
 assert.match(way(),/回家/)
 at(bridgeX,76)
 assert.match(way(),/^→.*回家/)
 at(home.x,home.z,home.a)
 assert.equal(way(),'')
 assert.match(text('toast'),/五站到齐/)
 tap('KeyM')
 assert.ok(get('tourRoute').hidden)
 assert.match(text('tourTicket'),/票根.*花拱门.*丰城港.*群岛大桥.*西礁岛.*回家/)
 console.log(desktop?'keyboard':'touch',text('tourTicket'),s.tasted.size,'stall visited')
 get('resume').click()
 at(45,76,Math.PI/2)
 tap('Digit2');run(9)
 assert.equal(s.gun,1)
 const shoot=()=>{use('Fire');frame(20)}
 const before=s.ammo[1]
 assert.equal(before,12)
 // A redundant R before the next render must not eat the shot.
 use('Fire');tap('KeyR');frame(20)
 assert.equal(s.ammo[1],before-1)
 run(4,40);shoot()
 assert.equal(s.ammo[1],before-1)
 frame(40)
 assert.equal(s.ammo[1],before-1)
 frame(21);run(4)
 assert.equal(s.ammo[1],before-2)
 run(5)
 for(const cancel of [()=>clickListeners.blur(),()=>{tap('KeyM');get('resume').click()},()=>tap('Digit1'),()=>tap('KeyR')]){
   tap('Digit2');run(9)
   shoot();run(4,40);shoot()
   const count=s.ammo[1]
   cancel();run(7)
   assert.equal(s.ammo[1],count,'stale shot')
 }
 run(28)
 assert.equal(s.ammo[1],12)
 const car=world.vehicles.find(v=>v.series==='roadster')
 assert.ok(world.mount(car))
 Object.assign(car,{x:38,z:76,a:Math.PI/2,speed:1})
 car.damage=.26
 s.ride=car;at(38,76,Math.PI/2)
 press('KeyS');press('Space');run(8)
 assert.equal(car.speed,0)
 release('Space');run(2)
 assert.equal(car.speed,0)
 assert.match(get('counter').innerHTML,/倒挡/)
 run(8)
 assert.ok(car.speed<0)
 assert.match(get('counter').innerHTML,/倒车.*车损/)
 const x0=car.x,speed=-car.speed
 release('KeyS');run(Math.ceil(speed/2.1/.034)+1)
 assert.equal(car.speed,0)
 const slide=x0-car.x
 assert.ok(slide>0&&Math.abs(slide-speed**2/(2*2.1))<.04,'coasting distance '+slide)
 console.log('reverse coast',speed.toFixed(3),'m/s',slide.toFixed(3),'m')
 console.log('queued tap, focus/menu/weapon/reload cancel, reload, brake hold and reverse HUD OK')
}
