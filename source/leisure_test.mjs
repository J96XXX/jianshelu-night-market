import assert from 'node:assert/strict'
import test from 'node:test'
import {drawHomeSign,houseName} from './homeSign.js'
import {WAREHOUSES} from './quaySigns.js'
import {beginLeisure,advanceLeisure,nextLeisure,teaPose,pages} from './leisure.js'

test('only the four title glyphs reach the residential sign, with an illustrated cat and no side panels',()=>{
 const home=WAREHOUSES.filter(w=>w.home)
 assert.equal(home.length,1)
 const [h]=home
 assert.equal(h.main.title,'恶搞之家')
 assert.ok(!h.bay&&!h.side&&!h.fascia)
 assert.deepEqual(Object.keys(h.main).sort(),['h','rect','title','w','y'])
 assert.ok(h.main.w>9&&h.main.h>2)
 const glyphs=[],strokes=[]
 let ellipses=0
 const canvas=new Proxy({
   roundRect:undefined,fillText:s=>glyphs.push(s),strokeText:s=>strokes.push(s),ellipse(){ellipses++}
 },{get:(obj,k)=>k in obj?obj[k]:(()=>{})})
 drawHomeSign(canvas,h.main.rect)
 assert.equal(glyphs.join(''),houseName)
 assert.deepEqual(strokes,[...'恶恶搞搞之之家家'])
 assert.ok(ellipses>10)
 assert.equal(WAREHOUSES.filter(w=>w.main&&w.bay&&w.side).length,4)
})

function seat(kind,hp=66,warmth=0){
 const a=beginLeisure(kind),state={hp,buffs:{warmth}},sounds=[]
 const note=(...args)=>sounds.push(args)
 function tick(seconds){
   for(let i=0;i<Math.round(seconds*100);i++)advanceLeisure(a,.01,state,note)
   if(kind==='tea')teaPose(a)
 }
 return {a,tick,state,sounds}
}
test('lift, pour, sip, award once, refill explicitly, cap HP and retain a longer shower buff',()=>{
 const {a,tick,state,sounds}=seat('tea',81,45)
 tick(.1)
 assert.ok(a.z< -1.4&&a.tilt===0)
 tick(2.2)
 assert.equal(a.tilt,.82)
 assert.ok(a.potY>a.cupY+.2&&a.grip===1)
 assert.equal(nextLeisure(a),false)
 tick(2.7)
 assert.equal(state.hp,81)
 assert.ok(a.sip>.96&&a.hold===1&&a.cupY>1.16)
 tick(.2)
 assert.equal(state.hp,93)
 assert.match(a.caption,/生命 \+12/)
 tick(34)
 assert.equal(state.hp,93)
 assert.equal(state.buffs.warmth,45)
 assert.ok(nextLeisure(a))
 assert.equal(nextLeisure(a),false)
 tick(5)
 assert.equal(state.hp,100)
 assert.match(a.caption,/生命 \+7/)
 assert.ok(sounds.some(s=>s[4]==='noise'&&s[2]>1))
})
test('tea at full health still grants warmth and cancelled pouring gives no benefits',()=>{
 const {a,tick,state}=seat('tea',100)
 tick(4)
 assert.equal(state.buffs.warmth,0)
 tick(2)
 assert.equal(state.buffs.warmth,30)
 assert.equal(state.hp,100)
 assert.match(a.caption,/已满/)
})
test('a manual page turn cannot be stacked and an idle reader continues to the next spread',()=>{
 const {a,tick,state,sounds}=seat('book')
 tick(1)
 assert.equal(a.caption,pages[0])
 for(let i=1;i<=pages.length;i++){
   assert.ok(nextLeisure(a))
   tick(.44)
   assert.ok(a.flip>.4&&a.flip<.6)
   assert.equal(nextLeisure(a),false)
   tick(.51)
   assert.equal(a.caption,pages[i%pages.length])
 }
 tick(7.4)
 assert.equal(a.caption,pages[1])
 assert.equal(state.hp,66)
 assert.ok(sounds.length>pages.length&&sounds.every(s=>s[4]==='noise'))
})

test('page turns and pours do not enqueue a second action or a burst of delayed water accents',()=>{
 const {a,tick,sounds}=seat('tea')
 tick(1.87)
 const water=()=>sounds.filter(s=>s[2]===.099)
 assert.equal(water().length,1)
 assert.ok(!nextLeisure(a))
 tick(1.5)
 assert.equal(water().length,4)
 assert.ok(water().every(s=>!s[5]))
 tick(3)
 assert.ok(nextLeisure(a))
 tick(1)
 assert.equal(water().length,5)
})
