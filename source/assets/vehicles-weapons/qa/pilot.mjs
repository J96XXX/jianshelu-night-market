import {readFileSync} from 'node:fs'
import {tag} from '../../people/qa/fixture.mjs'
import {compact} from '../../people/tools/archive.cjs'
import {makeActor} from '../../../actors.js'
import {loadHeroSkin} from '../../../heroSkin.js'
import {Vector3} from 'three'
export const hero=makeActor()
export const skin=hero.skin=await loadHeroSkin(hero,tag(compact(readFileSync('assets/people/models/survival_character.low.glb.gz'))),
 tag(readFileSync('rocketbox-anims.json.gz').toString('base64')))
export const joint=name=>skin.model.getObjectByName('Bip01_'+name).getWorldPosition(new Vector3())
let time=0
export function tick(state={},dt=1/60){
 time+=dt
 skin.update(dt,0,0,0,0,{time,...state})
 hero.root.updateMatrixWorld(true)
}
