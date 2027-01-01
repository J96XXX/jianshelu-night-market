import test from 'node:test'
import assert from 'node:assert/strict'
import {arrowPosition,bowDamage,arrowSpeed,bowPower,weapons,BOW,CLUB,MACHETE,keys,slotFor} from './equipment.js'
import {meleeArcHit,nextMeleeCombo,bowShot} from './weaponLogic.js'

test('bow charge curve is monotonic, capped, and produces a visible parabola',()=>{
 const low=bowDamage(0),mid=bowDamage(.5),full=bowDamage(1)
 assert.deepEqual([low,mid,full],[18,42,80])
 assert.equal(bowPower({drawAt:0,time:2}),1)
 const p=arrowPosition({x:0,y:1,z:0},{x:0,y:arrowSpeed(1),z:-20},1)
 assert.ok(p.y<1+arrowSpeed(1))
 assert.equal(arrowSpeed(2),48)
})

test('three-step melee combo resets after the recovery window',()=>{
 const state={meleeCombo:0,meleeLastAt:-Infinity}
 assert.deepEqual([nextMeleeCombo(state,0),nextMeleeCombo(state,.4),nextMeleeCombo(state,.8),nextMeleeCombo(state,2)],[1,2,3,1])
 assert.equal(weapons[CLUB].melee,true)
 assert.equal(weapons[MACHETE].melee,true)
})

test('melee arc only accepts targets in range and in front of the player',()=>{
 const origin={x:0,z:0},forward={x:0,z:-1}
 assert.equal(meleeArcHit(origin,forward,{x:0,z:-2},{range:2.5,arc:1}),true)
 assert.equal(meleeArcHit(origin,forward,{x:2,z:0},{range:2.5,arc:1}),false)
 assert.equal(meleeArcHit(origin,forward,{x:0,z:-4},{range:2.5,arc:1}),false)
})

test('the new slot remains reachable by touch and wheel code paths',()=>{
 assert.equal(keys.length,weapons.length)
 assert.equal(slotFor('Equal'),MACHETE)
 assert.equal(weapons[BOW].arrowCost,1)
 assert.equal(bowShot(.75).consumed,1)
})
