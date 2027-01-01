import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {tag} from './fixture.mjs'
import {compact} from '../tools/archive.cjs'
import {makeActor} from '../../../actors.js'
import {loadHeroSkin} from '../../../heroSkin.js'
import {setup} from '../../../air/qa/routeFixture.mjs'

// Keep the route fixture's original Group and its shared player position.
const {air,hero,player,city,run,tick,state,joy,world}=setup(false)
const {grip,carry,guns}=makeActor()
Object.assign(hero,{grip,carry,guns})
hero.skin=await loadHeroSkin(hero,tag(compact(readFileSync('assets/people/models/survival_character.low.glb.gz'))),
 tag(readFileSync('rocketbox-anims.json.gz').toString('base64')))
const skin=hero.skin.model
assert.equal(skin.name,'Survival_Bip01')
function restored(owner){
 assert.equal(hero.root.position,player)
 assert.equal(hero.root.parent,owner)
 assert.equal(hero.root.children.filter(m=>m===skin).length,1)
 assert.ok(skin.visible&&carry.visible&&hero.skin.meshes.m024_pack.visible)
}
const here=player.clone()
air.press('KeyI');air.press('Enter')
assert.ok(air.arriving)
for(let i=0;i<90;i++){
 tick(1)
 state.time+=.05
 hero.skin.update(.05,0,0,0,0,state)
}
assert.ok(air.parked&&world.parked===air.parked)
air.press('KeyF')
assert.ok(air.current)
run(4)
assert.ok(skin.parent.parent===air.root&&player.equals(here))
const frozen=skin.parent.position.clone()
air.press('KeyM');run(6)
assert.ok(skin.parent.position.equals(frozen))
air.press('KeyM');air.press('KeyX')
restored(city.scene)
assert.ok(player.equals(here))
air.press('KeyF');run(40)
assert.equal(air.current.phase,'cruise')
restored(city.scene)
Object.assign(air.current,{x:116,z:316,y:22,trim:22,yaw:0})
air.press('KeyE');run(62)
assert.ok(air.walking&&air.parked.kind==='platform')
restored(air.root)
joy.y=-1;run(23);joy.y=0
air.press('KeyF')
assert.ok(!air.current)
joy.y=1;run(23);joy.y=0
air.press('KeyF');run(5)
assert.ok(air.current&&skin.parent.parent===air.root)
air.press('KeyX')
restored(air.root)
air.press('KeyF');run(60)
Object.assign(air.current,{x:0,z:-86,y:35,trim:35,yaw:0})
air.press('KeyE');run(90)
restored(city.scene)
assert.ok(!air.walking&&!air.current&&air.parked.z===-86)
air.press('KeyF');run(1);air.clear()
restored(city.scene)
assert.ok(!air.current&&!air.parked&&!world.parked)
console.log('Survival rig in airRoute: recall, pause, abort, flight, platform walk, distance gating, reboard, street return and reset passed.')
