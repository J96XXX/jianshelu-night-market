import {readFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {tag} from './fixture.mjs'
import {makeActor} from '../../../actors.js'
import {firstPersonArm,loadHeroSkin} from '../../../heroSkin.js'
import {inspectSurvival,survivalVersion} from '../survival.js'

import {compact,peopleArchive} from '../tools/archive.cjs'
import {verifyHero} from './compare.mjs'

// Exercise the original pages, new inline slot and both fallback paths.
const glb=readFileSync('../resources/rocketbox/Male_Adult_10.low.glb')
const spec={version:survivalVersion,glb,bodyMaterial:'m024_body'}
assert.equal(inspectSurvival(glb,glb.length,spec.bodyMaterial).version,survivalVersion)
assert.throws(()=>inspectSurvival(glb,glb.length-1,spec.bodyMaterial))
assert.throws(()=>inspectSurvival(glb,glb.length,'absent'))
const unexpected=readFileSync('assets/people/models/army_girl.low.glb')
assert.throws(()=>inspectSurvival(unexpected,unexpected.length,'CoastCotton'))
const original=gzipSync(glb).toString('base64')
async function run(option,name,stream=original,crowd=null){
 const hero=makeActor()
 const animation=tag(readFileSync('rocketbox-anims.json.gz').toString('base64'))
 hero.skin=await loadHeroSkin(hero,tag(stream),animation,option,crowd)
 assert.equal(hero.skin.model.name,name)
 assert.equal(hero.root.children.filter(o=>o===hero.skin.model).length,1)
 assert.equal(hero.grip.parent.name,'Bip01_R_Hand')
 assert.equal(hero.carry.parent.name,'Bip01_L_Hand')
 assert.ok(firstPersonArm(hero).geometry.index.count>0)
 let phase=0
 for(let i=0;i<40;i++){
  const speed=i<10?0:i<20?1.4:3.9
  phase+=hero.skin.stride(1/30,speed/30)
  hero.skin.update(1/30,phase,speed,i>33?.3:0,0,{time:i/30})
  hero.root.updateMatrixWorld(true)
  hero.root.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite)))
 }
}
await run(null,'Rocketbox_Male_Adult_10')
await run(spec,'Survival_Bip01')
const actual=readFileSync('assets/people/models/survival_character.low.glb')
const stream=compact(readFileSync('assets/people/models/survival_character.low.glb.gz'))
verifyHero(stream)
verifyHero(original)
await run({...spec,glb:actual,bodyMaterial:'Survival_body'},'Survival_Bip01')
await run(null,'Survival_Bip01',stream)
let warnings=0
const warn=console.warn
try{
 console.warn=()=>warnings++
 await run({...spec,glb:unexpected},'Rocketbox_Male_Adult_10')
 await run({...spec,version:'unrecognized'},'Rocketbox_Male_Adult_10')
 await run(null,'Rocketbox_Male_Adult_07',stream.slice(0,37),tag(peopleArchive(['Male_Adult_07'])))
}finally{console.warn=warn}
assert.equal(warnings,3)
console.log('Survival GLB, inline archive, legacy hero, compatible slot, invalid model/version and damaged archive fallback passed.')
