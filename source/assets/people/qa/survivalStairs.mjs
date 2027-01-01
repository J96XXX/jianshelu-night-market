import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {tag} from './fixture.mjs'
import {compact} from '../tools/archive.cjs'
import {makeActor} from '../../../actors.js'
import {loadHeroSkin} from '../../../heroSkin.js'
import {stair,tread,treadHeight,stairPose} from '../../../armory.js'

const hero=makeActor(),dt=1/60,root=hero.root,point=new Vector3()
const skin=hero.skin=await loadHeroSkin(hero,
 tag(compact(readFileSync('assets/people/models/survival_character.low.glb.gz'))),
 tag(readFileSync('rocketbox-anims.json.gz').toString('base64')))
const mesh=skin.meshes.m024_body
const [,start,count]=mesh.userData.regions.find(([k])=>k==='Shoes')
let phase=0,time=0,frames=0,clipped=0,peak=-Infinity,min=Infinity
for(let i=0;i<12;i++){
 const angle=i*Math.PI/6,dir=i%2===0?1:-1
 root.rotation.y=-angle
 for(let j=0;j<=200;j++){
  const step=dir===1?j/10:20-j/10,z=stair.start-step*tread
  root.position.set(stair.x,treadHeight(z)+.012,z)
  phase+=skin.stride(dt,tread/10)
  for(let k=0;k<(j%50===0?18:1);k++){
   const state={time:time+=dt,gun:i%3,aim:i%2===0,stepForward:dir*Math.cos(angle),
    stepSide:dir*Math.sin(angle),stairZ:stairPose(stair.x,z,z<stair.start)}
   skin.update(dt,phase,k?0:tread/10/dt,0,0,state)
   root.updateMatrixWorld(true)
   let gap=Infinity
   for(let id=start;id<start+count;id++){
    mesh.getVertexPosition(id,point).applyMatrix4(mesh.matrixWorld)
    gap=Math.min(gap,point.y-treadHeight(point.z-.014))
   }
   if(gap<-.002)clipped++
   min=Math.min(min,gap)
   peak=Math.max(peak,gap)
   frames++
  }
 }
}
console.log({frames,clipped,min,peak})
assert.equal(clipped,0)
assert.ok(peak<.045)
