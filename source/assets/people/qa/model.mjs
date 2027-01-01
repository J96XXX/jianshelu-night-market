import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {Matrix4,ShaderLib,Vector3} from 'three'
import {loadCrowdSkinPool} from '../../../crowdSkin.js'
import {bindCast,castKey} from '../../../voiceCast.js'
import {compact,peopleArchive} from '../tools/archive.cjs'
import {comparisonModels} from './compare.mjs'
import {expand} from '../archive.js'
import {tag,clips,ids} from './fixture.mjs'

const read=name=>readFileSync('assets/people/models/army_girl.'+name)
const info=JSON.parse(read('json')),binary=read('low.glb'),packed=read('low.glb.gz')
const hash=b=>createHash('sha256').update(b).digest('hex')
assert.deepEqual(binary,gunzipSync(packed))
assert.equal(hash(binary),info.glbSHA256)
assert.equal(hash(packed),info.gzipSHA256)
assert.equal(binary.length,binary.readUInt32LE(8))
assert.equal(binary.toString('ascii',0,4),'glTF')
const jsonEnd=20+binary.readUInt32LE(12)
const file=JSON.parse(binary.toString('utf8',20,jsonEnd)),data=jsonEnd+8
assert.equal(file.buffers[0].byteLength,binary.length-data)
assert.ok(!file.images&&!file.buffers[0].uri)
assert.equal(file.skins[0].joints.length,77)
for(const view of file.bufferViews)assert.ok(view.byteOffset%4===0&&view.byteOffset+view.byteLength<=binary.length-data)
const prim=file.meshes[0].primitives[0]
function accessor(name){
 const a=file.accessors[prim.attributes[name]],start=data+file.bufferViews[a.bufferView].byteOffset
 const Type={5121:Uint8Array,5126:Float32Array}[a.componentType]
 return new Type(binary.buffer,binary.byteOffset+start,a.count*4)
}
const j0=accessor('JOINTS_0'),j1=accessor('JOINTS_1'),w0=accessor('WEIGHTS_0'),w1=accessor('WEIGHTS_1')
assert.ok(info.triangles<info.sourceTriangles*.75)
assert.equal(info.keptAboveFour,164)
assert.ok(info.maxWeightError<1e-7)

for(const n of [0,1,2,3,5,7,8,13,15,256,1023,8193]){
 const sample=Buffer.from(Array.from({length:n},(_,i)=>(i*127+n)&255))
 const c=compact(sample)
 assert.ok(!/[<"\\]/.test(c))
 assert.deepEqual(Buffer.from(expand(c)),sample)
}
assert.throws(()=>expand('..abc'))
const current=peopleArchive(ids)
const legacy=readFileSync('outputs/mecha-p1-release/pages/assets/crowdModels.txt','utf8')
assert.equal(JSON.stringify(comparisonModels(current)),legacy)
assert.ok(current.length<legacy.length)
for(const {id,data} of JSON.parse(current)){
 const model=readFileSync('../resources/rocketbox/low/'+id+'.low.glb')
 assert.deepEqual(gunzipSync(expand(data)),model)
}
const samples=JSON.parse(current).slice(0,1)
const pool=await loadCrowdSkinPool(tag(JSON.stringify(samples)),clips())
const first=pool.create(5,''),other=pool.create(5,'')
const person=bindCast({actor:first},5,'')
assert.equal(castKey(person,'sample'),'F/sample')
const mesh=first.model.getObjectByName('ArmyGuest')
const second=other.model.getObjectByName('ArmyGuest')
assert.equal(mesh.geometry,second.geometry)
assert.notEqual(mesh.skeleton,second.skeleton)
assert.notEqual(mesh.material,second.material)
assert.equal(mesh.geometry.index.count,info.triangles*3)
assert.equal(mesh.geometry.attributes.position.count,info.vertices)
assert.equal(mesh.skeleton.bones.length,77)
assert.equal(new Set(mesh.skeleton.bones.map(b=>b.userData.fbxJoint)).size,77)
for(const track of [...pool.walk.tracks,...pool.idle.tracks])assert.ok(first.model.getObjectByName(track.name.split('.')[0]))
assert.ok(mesh.geometry.index.array.every(i=>i<info.vertices))
const point=new Vector3(),p=new Vector3(),expected=new Vector3(),tmp=new Matrix4()
const {bones,boneInverses}=mesh.skeleton
const jaw=first.model.getObjectByName('jaw'),rest=jaw.quaternion.clone()
first.root.position.set(2,1,-4)
first.root.rotation.y=1.4
first.pose(.5,1.45,2)
first.speechRig.speak('greeting',.5,.78,1)
assert.ok(rest.angleTo(jaw.quaternion)>.1)
first.root.updateMatrixWorld(true)
let maxError=0,extra=0,maxInfluences=0
for(let i=0;i<info.vertices;i++){
 const v=mesh.getVertexPosition(i,point)
 expected.setScalar(0)
 let sum=0,count=0
 for(let k=0;k<8;k++){
  const offset=4*i+k%4
  const weight=(k<4?w0:w1)[offset],joint=(k<4?j0:j1)[offset]
  if(!weight)continue
  count++
  assert.ok(joint<77&&weight>0)
  sum+=weight
  tmp.multiplyMatrices(bones[joint].matrixWorld,boneInverses[joint])
  p.fromBufferAttribute(mesh.geometry.attributes.position,i).applyMatrix4(mesh.bindMatrix).applyMatrix4(tmp)
  expected.addScaledVector(p,weight)
 }
 if(count>4)extra++
 maxInfluences=Math.max(maxInfluences,count)
 assert.ok(Math.abs(sum-1)<1e-7)
 expected.applyMatrix4(mesh.bindMatrixInverse)
 maxError=Math.max(maxError,expected.distanceTo(v))
}
assert.ok(maxError<1e-6&&extra>=164&&maxInfluences===7)
first.speechRig.clear()
assert.ok(rest.angleTo(jaw.quaternion)<1e-6)
for(const [material,key] of [[mesh.material,'standard'],[mesh.customDepthMaterial,'depth'],[mesh.customDistanceMaterial,'distanceRGBA']]){
 const shader={...ShaderLib[key],uniforms:{}}
 material.onBeforeCompile(shader)
 assert.match(shader.vertexShader,/getBoneMatrix\(joints_1.x\)/)
 if(key==='standard'){
  assert.match(shader.fragmentShader,/ink\*diffuse/)
  first.setBeach(true)
  assert.equal(shader.uniforms.bathing.value,1)
  assert.ok(!other.model.userData.beach)
  first.setBeach(false)
  assert.equal(shader.uniforms.bathing.value,0)
 }
}
const old=JSON.parse(legacy).slice(0,1)
assert.equal((await loadCrowdSkinPool(tag(JSON.stringify(old)),clips())).create(5,'').setBeach,undefined)
const warn=console.warn
let warned=false
console.warn=()=>{warned=true}
try{
 old[0].guest='.x'
 const fallback=await loadCrowdSkinPool(tag(JSON.stringify(old)),clips())
 assert.equal(fallback.create(5,'').cast.model,'Female_Adult_02')
 assert.ok(warned)
}finally{console.warn=warn}
console.log({originalModels:ids.length,legacy:legacy.length,withGuest:current.length,
 delta:current.length-legacy.length,maxInfluences,extra,maxError,verified:info.vertices})
