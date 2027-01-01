import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {Matrix4,ShaderLib,Vector3} from 'three'
import {tag} from './fixture.mjs'
import {compact} from '../tools/archive.cjs'
import {verifyHero} from './compare.mjs'
import {makeActor} from '../../../actors.js'
import {firstPersonArm,loadHeroSkin} from '../../../heroSkin.js'

const read=ext=>readFileSync('assets/people/models/survival_character.'+ext)
const bytes=read('low.glb'),gzip=read('low.glb.gz'),info=JSON.parse(read('json'))
const hash=b=>createHash('sha256').update(b).digest('hex')
assert.equal(hash(bytes),info.glbSHA256)
assert.equal(hash(gzip),info.gzipSHA256)
assert.ok(info.triangles<info.sourceTriangles*.2&&info.maxWeightError<1e-7)
const text=compact(gzip)
assert.ok(!text.includes('<'))
verifyHero(text)
const legacy=readFileSync('outputs/mecha-p1-release/pages/assets/heroModel.txt','utf8')
verifyHero(legacy)
console.log('heroModel',legacy.length,'->',text.length,'delta',text.length-legacy.length)
const data=20+bytes.readUInt32LE(12),json=JSON.parse(bytes.toString('utf8',20,data))
assert.equal(json.buffers[0].byteLength,bytes.length-data-8)
for(const view of json.bufferViews)assert.ok(view.byteOffset%4===0&&view.byteOffset+view.byteLength<=bytes.length-data-8)
const hero=makeActor()
const skin=hero.skin=await loadHeroSkin(hero,tag(text),tag(readFileSync('rocketbox-anims.json.gz').toString('base64')))
assert.equal(skin.model.name,'Survival_Bip01')
const arm=firstPersonArm(hero)
for(const a of ['uv','color','region','sleeveRest','normal'])assert.equal(arm.geometry.attributes[a].count,arm.geometry.attributes.position.count)
assert.ok(arm.geometry.attributes.position.array.every(Number.isFinite))
const seen=new Set()
for(const clip of Object.values(skin.animationClips))for(const track of clip.tracks){
 const bone=skin.model.getObjectByName(track.name.split('.')[0])
 assert.ok(bone?.isBone)
 seen.add(bone)
}
assert.equal(seen.size,22)
const v=new Vector3(),p=new Vector3(),expect=new Vector3(),m=new Matrix4()
hero.root.position.set(2,.1,-4)
hero.root.rotation.y=-.81
for(let i=0;i<37;i++)skin.update(1/30,i*.17,1.6,0,0,{time:i/30,gun:4,aim:true,pitch:-.12})
hero.root.updateMatrixWorld(true)
let vertices=0,aboveFour=0,weighted=0,max=0,sumError=0,maxDistance=0,maxWeightError=0
const joints=new Set()
for(const mesh of Object.values(skin.meshes)){
 const g=mesh.geometry
 const {bones,boneInverses}=mesh.skeleton
 assert.equal(bones.length,info.joints)
 assert.equal(new Set(bones.map(b=>b.userData.fbxJoint)).size,info.joints)
 const prim=json.meshes[json.nodes.find(n=>n.name===mesh.name).mesh].primitives[0]
 function accessor(name){
  const a=json.accessors[prim.attributes[name]],view=json.bufferViews[a.bufferView]
  const arrayType={5121:Uint8Array,5126:Float32Array}[a.componentType]
  return new arrayType(bytes.buffer,bytes.byteOffset+data+8+view.byteOffset,4*a.count)
 }
 const sets=[]
 for(let s=0;prim.attributes['WEIGHTS_'+s]!=null;s++){
  sets.push([accessor('JOINTS_'+s),accessor('WEIGHTS_'+s)])
 }
 assert.ok(sets.length>1&&sets.length<=5)
 // Compare every transformed point against the raw sets, independently of
 // GLTFLoader's renormalization, including the wrist under weapon aim.
 for(let i=0;i<g.attributes.position.count;i++){
  expect.setScalar(0)
  mesh.getVertexPosition(i,v)
  let count=0,sum=0
  for(let s=0;s<sets.length;s++){
   const [ids,w]=sets[s]
   const attr=g.attributes[s?'weights_'+s:'skinWeight']
   for(let k=0;k<4;k++){
    const index=4*i+k,j=ids[index],weight=w[index]
    const stored=attr.getComponent(i,k)
    maxWeightError=Math.max(maxWeightError,Math.abs(weight-stored))
    assert.equal(weight>0,stored>0)
    if(!weight)continue
    assert.ok(j<bones.length&&weight>0)
    sum+=weight
    count++
    joints.add(j)
    m.multiplyMatrices(bones[j].matrixWorld,boneInverses[j])
    p.fromBufferAttribute(g.attributes.position,i).applyMatrix4(mesh.bindMatrix).applyMatrix4(m)
    expect.addScaledVector(p,weight)
   }
  }
  weighted+=count
  vertices++
  max=Math.max(max,count)
  if(count>4)aboveFour++
  sumError=Math.max(sumError,Math.abs(sum-1))
  maxDistance=Math.max(maxDistance,expect.applyMatrix4(mesh.bindMatrixInverse).distanceTo(v))
 }
 for(const [mat,source] of [[mesh.material,ShaderLib.standard],[mesh.customDepthMaterial,ShaderLib.depth],
    [mesh.customDistanceMaterial,ShaderLib.distanceRGBA]]){
  const params={...source,uniforms:{}}
  mat.onBeforeCompile(params)
  assert.match(params.vertexShader,/boneMatX\+=extra/)
  for(let s=1;s<sets.length;s++)assert.ok(params.vertexShader.includes('getBoneMatrix(joints_'+s+'.w)'))
  if(mat===mesh.material){
   assert.ok(params.fragmentShader.includes('vRest')&&params.vertexShader.includes('sleeveRest'))
   hero.dye(0x22725c,0xe9c477,4)
   assert.equal(params.uniforms.style.value,4)
   assert.equal(params.uniforms.shoeTint.value.getHex(),0xe9c477)
   hero.dye(null)
   assert.equal(params.uniforms.style.value,0)
  }
 }
 // Four extra sets, position, normal, uv, color, skin indices and weights,
 // plus one region. The arm-only attribute is guarded by !USE_SKINNING.
 assert.ok(Object.keys(g.attributes).length<=16)
}
console.log({vertices,aboveFour,weighted,joints:joints.size,max,sumError,maxWeightError,maxDistance,armTriangles:arm.geometry.index.count/3})
assert.equal(vertices,info.vertices)
assert.equal(weighted,info.influences)
assert.equal(aboveFour,info.aboveFour)
assert.equal(joints.size,info.weightedJoints)
assert.equal(max,18)
assert.ok(sumError<1e-7&&maxWeightError<2e-7&&maxDistance<2e-6)
