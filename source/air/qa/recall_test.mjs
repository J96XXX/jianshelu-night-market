import test from 'node:test'
import assert from 'node:assert/strict'
import {setup} from './routeFixture.mjs'

test('I opens picker, Esc cancels, Enter dispatches once, X restores and cooldown expires',()=>{
 const {air,ui,tick,world,city,state}=setup(false)
 air.press('KeyI')
 assert.ok(air.selecting&&!air.current)
 air.press('Escape')
 assert.ok(!air.selecting&&!air.parked)
 air.choose()
 ui('airClose').onclick()
 assert.ok(!air.selecting)
 air.choose()
 ui('airUnit07').onclick()
 ui('airCall').onclick()
 tick(12)
 assert.ok(air.arriving&&world.parked&&!air.current)
 assert.ok(city.scene.getObjectByName('海隼 07').position.y>16)
 air.press('KeyI')
 assert.ok(air.arriving&&!air.selecting)
 air.press('KeyX')
 assert.ok(!air.parked&&!world.parked&&!air.arriving)
 air.press('KeyI');air.press('Enter');tick(90)
 const old=air.parked
 assert.ok(old&&world.parked===old)
 air.press('KeyI');air.press('Enter')
 assert.ok(air.selecting&&!air.arriving)
 assert.match(ui('airDispatch').textContent,/冷却/)
 tick(150);air.press('Enter')
 assert.ok(air.arriving)
 tick(4);air.press('Escape')
 assert.equal(air.parked,old)
 assert.equal(world.parked,old)
 state.inside=true
 air.choose()
 assert.ok(!air.selecting)
})
test('crowding gives a reason and a late intruder cancels the touchdown',()=>{
 const {air,ui,tick,world}=setup(false)
 world.blocked=()=>true
 air.choose();air.press('Enter')
 assert.match(ui('airDispatch').textContent,/拥挤|太挤/)
 world.blocked=()=>false
 air.press('Enter');tick(5)
 world.people.push({...world.parked})
 tick(1)
 assert.ok(!air.parked&&!air.arriving&&!world.parked)
})
test('a call facing offshore parks afloat within boarding distance of shore',()=>{
 const {air,player,state,tick,city}=setup(false)
 player.set(0,.23,96)
 state.yaw=Math.PI
 air.choose();air.press('Enter');tick(80)
 assert.equal(air.parked?.kind,'water')
 assert.ok(city.scene.getObjectByName('伸缩浮筒').visible)
 assert.ok(Math.hypot(air.parked.x-player.x,air.parked.z-player.z)<4)
})
test('F requires proximity and free hands on foot and switches to dive in flight',()=>{
 const {air,player,state,tick,ui,world}=setup(false)
 assert.equal(air.board(),false)
 air.choose();air.press('Enter');tick(90)
 assert.equal(ui('airBoard').textContent,'F · 上机')
 player.x+=6
 assert.equal(air.board(),false)
 player.x-=6
 for(const name of ['inside','ride','seat','fishing','down','modal','boarding','sleep','watching','leap']){
   state[name]=true
   assert.equal(air.board(),false,name)
   state[name]=false
 }
 air.press('KeyF')
 assert.ok(air.current&&!world.parked&&!air.current.dive)
 air.press('KeyF')
 assert.equal(air.current.dive,true)
 air.press('KeyX')
 assert.ok(world.parked===air.parked&&air.boardHint())
})
