import {readFileSync} from 'node:fs'
import {pool,ids,tag} from './fixture.mjs'
import {setCrowdSkinPool} from '../../../actors.js'
import assert from 'node:assert/strict'
import {Scene,Vector3} from 'three'
import {island} from '../../../island.js'
import {extras} from '../../../islandLife.js'
const ctx={createRadialGradient:()=>({addColorStop(){}}),fillRect(){}}
globalThis.document={
 getElementById:id=>tag(id==='portTerrain'?readFileSync('outputs/mecha-p1-release/pages/assets/portTerrain.txt','utf8'):''),
 createElement:()=>({getContext:()=>ctx})
}
const {makeCrowd,islandPopulation,advanceCrowd}=await import('../../../crowd.js')
const source=await pool(ids)
assert.ok(source.guest)
setCrowdSkinPool(source)
for(const role of ['dou','linwan','tea','patrol','rider','angler','cook','clerk','grill','hai']){
 const person=source.create(5,role)
 assert.equal(person.setBeach,undefined)
}
assert.ok(source.create(6,'visitor').setBeach)
assert.equal(source.create(6,'').setBeach,undefined)
const all=makeCrowd({scene:new Scene(),staff:[]},[],6)
const street=all.filter(p=>!p.islander&&p.actor.setBeach)
assert.equal(all.length,51)
assert.equal(new Set(street.map(p=>p.actor.model.getObjectByName('ArmyGuest').geometry)).size,5)
assert.ok(street.every(p=>p.cast.gender==='female'&&p.cast.age==='adult'&&!p.actor.model.userData.beach))
const slots=all.filter(p=>p.islander)
const blocked=(x,z,r)=>island.wall(x,z,r)
const populate=islandPopulation(slots,blocked),q=extras[0]
const player={x:q.x+2,z:q.z+4},sky={hour:12,rain:0}
const state={player,climate:{sky}}
populate(player,1,sky)
const visitors=slots.filter(p=>p.point?.activity==='sun')
assert.equal(visitors.length,2)
const height=p=>p.actor.head.getWorldPosition(new Vector3()).y-p.actor.root.position.y
for(const p of visitors){
 assert.equal(p.actor.model.userData.beach,true)
 assert.equal(p.cast.age,'adult')
 assert.equal(p.cast.gender,'female')
}
assert.notEqual(visitors[0].actor.model.getObjectByName('ArmyGuest').material,
 visitors[1].actor.model.getObjectByName('ArmyGuest').material)
function advance(i){
 advanceCrowd(visitors,[],1/30,1+i/30,state,blocked,()=>true,slots)
 for(const p of visitors)p.actor.root.updateMatrixWorld(true)
}
for(let i=0;i<30;i++)advance(i)
const sun=visitors.map(height)
for(const p of visitors){
 assert.ok(p.actor.root.visible)
 assert.equal(p.activity,'sun')
 assert.ok(height(p)>.065&&height(p)<.55)
}
sky.rain=.6
for(let i=30;i<75;i++)advance(i)
const rain=visitors.map(height)
assert.ok(rain.every(h=>h>1.2))
populate({x:0,z:0},5,sky)
assert.ok(slots.every(p=>p.offDuty&&!p.actor.model.userData.beach))
console.log({adults:street.length,looks:5,capacity:slots.length,sun,rain,returned:true})
setCrowdSkinPool(null)
