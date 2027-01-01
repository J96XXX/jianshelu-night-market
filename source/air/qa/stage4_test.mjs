import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setup} from './routeFixture.mjs'

test('I → water recall → F → fire and lift → splashdown → platform walk → recall → abort → reset',()=>{
 const {air,world,city,state,player,tick,run,ui,notes,down,hero,offshore}=setup(false)
 player.set(0,.23,96)
 state.yaw=Math.PI
 air.press('KeyI');air.press('Enter');tick(80)
 air.press('KeyF')
 const f=air.current
 assert.equal(f.phase,'water')
 assert.equal(ui('airLower').dataset.key,'KeyW')
 assert.equal(ui('airLand').dataset.key,'KeyS')
 assert.match(ui('airRise').textContent,/起飞/)
 air.press('KeyF');air.press('KeyV');air.press('Fire')
 run(4);down.clear()
 assert.ok(notes.some(n=>n[0]===1740)&&f.view===1)
 air.press('Space');down.clear();run(32)
 assert.equal(f.phase,'cruise')
 assert.equal(ui('airLower').dataset.key,'KeyC')
 assert.equal(ui('airLand').dataset.key,'KeyE')
 Object.assign(f,{x:75,z:380,y:6,speed:0,yaw:0})
 air.press('KeyE');run(20)
 assert.ok(f.float>0&&f.float<1)
 air.press('KeyM');const saved=f.float;run(10)
 assert.equal(f.float,saved)
 air.press('KeyM');run(30)
 assert.equal(f.phase,'water')
 air.press('KeyW');run(20);down.clear()
 assert.ok(f.speed>7&&f.z>384)
 air.press('Space');down.clear();run(32)
 Object.assign(f,{x:116,z:316,y:8,speed:0,yaw:0})
 air.press('KeyE');run(60)
 assert.ok(air.walking&&hero.root.parent===air.root)
 const pad=air.parked
 air.press('KeyI');air.press('Enter')
 assert.ok(air.arriving)
 run(95)
 assert.ok(air.walking&&air.parked!==pad&&air.parked.kind==='platform')
 air.press('KeyF');run(4);air.press('KeyX')
 assert.ok(air.walking&&air.boardHint())
 air.press('KeyX')
 assert.ok(!air.current&&!air.walking&&!air.parked&&!world.parked)
 assert.ok(hero.root.parent===city.scene&&offshore.root.parent===city.scene)
 assert.equal(player.z,96)
})
test('pending landing times out, reset clears a pending call and a picker',()=>{
 const {air,offshore,run,ui,world,tick}=setup()
 offshore.synced=false
 air.press('KeyE');run(164)
 assert.equal(air.current.phase,'lift')
 assert.match(ui('airSite').textContent,/复飞/)
 air.press('KeyX');tick(180);air.choose();air.press('Enter')
 assert.ok(air.arriving)
 air.clear()
 assert.ok(!air.arriving&&!world.parked&&ui('airIncoming').hidden)
 air.choose();air.clear()
 assert.ok(!air.selecting&&ui('airHangar').hidden)
})
test('menu, touch, F order, room isolation and traffic hooks',()=>{
 const read=name=>readFileSync(name,'utf8')
 const hud=read('air/hud.html'),main=read('main.js')
 assert.match(hud,/id="airBoard" hidden data-key="KeyF">上机/)
 assert.match(hud,/id="airCall"/)
 assert.match(main,/flightTrip.*summonMecha/)
 assert.ok(main.indexOf('fishing.press(code)')<main.indexOf('air.board()'))
 assert.match(main,/air\.board\(\)\)return\s+changeRide\(\)/)
 assert.match(read('world.js'),/commuters\?\.update\(dt,state,vehicles,islanders,parkedRig\)/)
 assert.match(read('bridgeTraffic.js'),/nearby\.push\(parkedRig\)/)
 for(const name of ['air/index.js','air/pulse.js','air/recall.js','air/flight/water.js'])
   assert.doesNotMatch(read(name),/client-net|protocol\.js|\.send\(|WebSocket|roomParty/)
})
test('actual bridge centre supports a low cross-channel pass and safe lateral exit before ascent',()=>{
 const {air,run,down}=setup()
 const f=air.current
 Object.assign(f,{x:124,y:3.7,z:443,yaw:Math.PI/2,trim:3.7,speed:74})
 air.press('ShiftLeft')
 let crossed=false
 for(let i=0;i<26;i++){
   run(1)
   if(f.under)crossed=true
   assert.ok(f.y<5)
 }
 assert.ok(crossed&&f.x>201)
 down.clear()
 Object.assign(f,{x:176.5,y:3.7,z:443,speed:0,boost:0})
 run(1);air.press('KeyE')
 assert.match(f.notice,/桥下/)
 air.press('Space')
 for(let i=0;i<48;i++){
   run(1)
   assert.ok(Math.abs(f.x-176.5)>=9||f.y<6.5)
 }
 assert.ok(f.y>15)
})
