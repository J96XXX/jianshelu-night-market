import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {firstSteps,tasting,refresh} from './guidance.js'
import {games,available} from './streetGames.js'

function tour(n=0){
 const stalls=Array.from({length:75},(_,id)=>({id,name:'果汁',x:3,z:id*4,schedule:'10:00–23:00'}))
 const state={money:108,player:{x:0,z:0},tasted:new Set(stalls.slice(0,n).map(s=>s.id)),climate:{sky:{hour:20}}}
 const world={stalls}
 return {world,state,steps:touch=>firstSteps(world,state,touch)}
}

test('the first stop uses the real menu price and the active input method',()=>{
 const {world,state,steps}=tour()
 const desktop=steps(false),mobile=steps(true)
 assert.match(desktop.title,/5 家新摊返 ¥30/)
 assert.equal(mobile.title,desktop.title)
 assert.match(desktop.tip,/WASD.*金线.*按 E.*5 家.*¥30/)
 assert.match(mobile.tip,/摇杆.*滑动.*金线.*点互动.*5 家.*¥30/)
 assert.doesNotMatch(mobile.tip,/[A-Z]/)
 assert.deepEqual(mobile.stop,tasting(world,state))
 assert.equal(desktop.stop[0],'果汁 · ¥6 起')
})
test('a menu preview never consumes a stall, changes money or moves the active pin',()=>{
 const {world,state,steps}=tour()
 const pin=refresh({follow:'food'},world,state)
 state.player.z=22
 assert.notEqual(steps(true).stop[1],pin.z)
 assert.equal(refresh(pin,world,state),pin)
 assert.equal(state.money,108)
 assert.equal(state.tasted.size,0)
})
test('all intermediate counts lead to the next five-stall payout, including exact multiples',()=>{
 for(let n=1;n<75;n++){
   const {steps}=tour(n)
   assert.equal(steps(true).title,'再购 '+(5-n%5)+' 家新摊返 ¥30')
   assert.match(steps(true).tip,/重复消费不计数.*点背包/)
   assert.match(steps(false).tip,/按 B/)
 }
})
test('free challenge is offered only below the cost of the next open stall',()=>{
 const {state,steps}=tour()
 state.money=5
 assert.match(steps(true).tip,/还差 ¥1.*免费.*点互动/)
 assert.ok(steps(true).free)
 state.money=6
 assert.ok(!steps(false).free)
})
test('hours take priority over price and reopening restores the closest trading stall',()=>{
 const {world,state,steps}=tour()
 for(const s of world.stalls)s.closed=true
 state.money=0
 const closed=steps(false)
 assert.match(closed.tip,/都在休息.*免费.*按 E/)
 assert.doesNotMatch(closed.tip,/还差/)
 assert.match(closed.stop[0],/10:00–23:00/)
 assert.equal(closed.free,true)
 for(let h=0;h<24;h++)assert.ok(Object.values(games).some(g=>available(g,h)))
 world.stalls[4].closed=false
 state.money=108
 assert.equal(steps(true).stop[1],16)
 assert.ok(!steps(true).free)
})
test('boarding tips distinguish skateboards, vehicles and on-foot controls',()=>{
 const {state,steps}=tour(4)
 state.ride={}
 assert.match(steps(true).tip,/点下车/)
 assert.match(steps(false).tip,/按 F 下车/)
 state.ride.skate=true
 assert.match(steps(true).tip,/点收板/)
 assert.match(steps(false).tip,/按 K 收板/)
 state.ride=null
 assert.doesNotMatch(steps(true).tip,/下车|收板/)
})
test('after the last stamp no stale route, payout or low-balance prompt remains',()=>{
 const {state,steps}=tour(75)
 state.money=0
 assert.equal(steps(true).stop,undefined)
 assert.match(steps(true).title,/完成.*75/)
 assert.doesNotMatch(steps(false).title,/¥/)
 assert.match(steps(false).tip,/按 E.*海钓/)
 assert.match(steps(true).tip,/点互动.*海钓/)
})
test('release menu keeps first actions before the keyboard reference and explains save scope',()=>{
 const html=readFileSync('index.html','utf8')
 assert.match(html,/<title>丰城建设路夜市 · 究极版<\/title>/)
 const menu=html.slice(html.indexOf('<div id="panel">'),html.indexOf('<div id="fishNotice"'))
 let cursor=0
 for(const id of ['resume','tripTip','freeRoute','tasteRoute','wishRoute','gameRoutes','keyHelp','hits','travel']){
   const next=menu.indexOf('id="'+id+'"')
   assert.ok(next>cursor,id)
   cursor=next
 }
 assert.match(menu,/从客厅出发.*存档.*睡醒在床边，重进在客厅.*本次漫游/)
})
