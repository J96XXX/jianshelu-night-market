// CPU only. From work/game run
// NODE_OPTIONS=--max-old-space-size=384 node air/props/props_test.mjs
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
import * as T from 'three'
import {createExteriors} from './index.js'
import {data} from '../../island.js'
import {MAT} from '../../surfaceMaps.js'

// Resolve the two actual ground shader factories. No renderer, canvases,
// texture decoding, city archive or full scene. portGround reads one JSON tag.
globalThis.document={getElementById(id){
 assert.equal(id,'portTerrain')
 return {textContent:readFileSync(new URL('../../../resources/port/collision.json',import.meta.url),'utf8'),remove(){}}
}}
const {cityMaterial}=await import('../../city.js')
const {portMaterial}=await import('../../harbor.js')
delete globalThis.document
const roof=new T.PlaneGeometry(8,12).rotateX(-Math.PI/2).translate(0,8,0)
roof.setAttribute('surfaceId',new T.Uint8BufferAttribute([MAT.roof,MAT.roof,MAT.roof,MAT.roof],1))
roof.computeBoundingBox()
const tex=new T.Texture()
const walls=cityMaterial(null,'solid',false,true)
const quay=portMaterial(walls.uniforms,tex,tex)
const ground=new T.Mesh(roof,walls),harbor=new T.Mesh(roof,quay)
const trees=new T.InstancedMesh(roof,walls,1)
const chunk={mesh:ground,box:roof.boundingBox,kind:'solid',texture:-1,bike:-1}
const root=new T.Scene(),isle=new T.Group()
const city={harborCover:{group:new T.Group(),meshes:[harbor]},coastExterior:[trees],
 chunks:[chunk,{...chunk,facade:true},{...chunk,crowd:true}]}
city.harborCover.group.position.set(166,0,83)
const env=Object.freeze({
 detail:{value:0},night:{value:0},rain:{value:0},time:{value:0},
 haze:{value:new T.Color(0x789aaa)},sun:{value:new T.Vector3(0,1,0)},
 pilot:{value:new T.Vector3()},power:{value:0}
})
const e=createExteriors(root,city,env)
assert.equal(createExteriors.length,3)
assert.equal(root.children.at(-1),e.far)
assert.equal(e.update.length,2)
assert.equal(typeof e.dispose,'function')
assert.equal(e.street.children.length,2)
assert.equal(e.far.children.length,39)
assert.equal(e.far.children.filter(m=>m.name.startsWith('bridge-')).length,9)
assert.equal(data.buildings.length,414)
assert.equal(e.floats.name,'海峡 · 检修平台')
assert.deepEqual(e.floats.position.toArray(),[0,0,0])
assert.deepEqual(e.far.position.toArray(),data.origin)

function digest(meshes,attrs){
 const hash=createHash('sha256')
 for(const m of meshes){
   hash.update(m.name)
   for(const key of attrs)hash.update(m.geometry.getAttribute(key).array)
   hash.update(m.geometry.index.array)
 }
 return hash.digest('hex')
}
function surveyBaseline(){
 // Raw attributes, draw order and indices captured before this visual pass.
 assert.equal(digest([e.floats],['position','normal','color']),
   '8f94056ab7a8915ac03024383500af61de98ed27bd27b0d084c8773494a21cc0')
 assert.equal(digest(e.far.children,['position']),
   '0f7b3dd39db4063ca3e5ff17c12c33013c7e7a8d4576a3fd2790bb42e29d1f05')
}
surveyBaseline()
const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0))
function height(x,z){
 ray.ray.origin.set(x,10,z)
 return ray.intersectObject(e.floats,false)[0]?.point.y
}
for(const [x,z] of [[116,316],[256,616]]){
 assert.ok(Math.abs(height(x+3,z)-2.52)<.00001)
 assert.ok(Math.abs(height(x,z)-2.55)<.00001)
 assert.ok(Math.abs(height(x+5.09,z)-2.54)<.00001)
 assert.ok(Math.abs(height(x+7.76,z+9.75)-3.555)<.00001)
 for(const s of [-1,1]){
   assert.ok(height(x+s*7.99,z)>2.5&&height(x,z+s*9.99)>2.5)
   assert.equal(height(x+s*8.01,z),undefined)
   assert.equal(height(x,z+s*10.01),undefined)
 }
}
console.log('PASS interface, platform bytes + edge/ring/H/corner rays, 39 original survey batches')

const group=root.getObjectByName('海峡 · 外景装饰')
const lights=group.getObjectByName('海峡 · 导航灯晕')
const block=e.far.children.find(m=>m.name.startsWith('block-'))
assert.ok(lights.isInstancedMesh&&lights.material.depthTest&&!lights.material.depthWrite)
assert.equal(group.getObjectByName('建设路 · 女儿墙').geometry.index.count,4*3*6)
assert.equal(group.getObjectByName('丰城港 · 仓檐').geometry.index.count,4*3*6)
const port=e.port.children[0],street=e.street.children[0]
assert.equal(port.geometry,roof)
assert.notEqual(street.geometry,roof)
assert.equal(street.geometry.getAttribute('position'),roof.getAttribute('position'))
assert.equal(e.street.children[1].material,street.material)
for(const [mesh,base] of [[port,quay],[street,walls]]){
 assert.notEqual(mesh.material,base)
 const fs=mesh.material.fragmentShader
 assert.equal(fs.match(/void\s+main\s*\(/g)?.length,1)
 assert.match(fs,/void originalCity\(\)/)
 assert.match(fs,/originalCity\(\); flightCoat\(/)
 assert.doesNotMatch(base.fragmentShader,/flightCoat/)
 assert.equal(mesh.material.uniforms.cDetail,env.detail)
 assert.equal(mesh.material.uniforms.cAir,env.haze)
}
assert.equal(port.material.uniforms.panelMap,quay.uniforms.panelMap)
assert.equal(port.material.uniforms.panelMap.value,tex)
assert.notEqual(port.material.uniforms.beaconDir,quay.uniforms.beaconDir)
for(const m of [block,e.floats,lights,e.far.getObjectByName('bridge-320'),group.children[0]]){
 for(const [key,u] of Object.entries(env))assert.equal(m.material.uniforms[key],u)
}
console.log('PASS private port/street shader assembly, roof boundaries, borrowed uniforms + texture identity')

let panels=0,wallCount=0,roofCount=0
for(const mesh of e.far.children)if(mesh.name.startsWith('block-')){
 const g=mesh.geometry,a=g.getAttribute('panel')
 assert.equal(a.count,g.attributes.position.count)
 panels+=a.array.byteLength
 for(let i=0;i<a.count;i++){
   const w=a.getW(i)
   assert.ok(w<0||w>=1&&w<3)
   if(w<0)roofCount++
   else wallCount++
 }
}
assert.ok(wallCount>0&&roofCount>0)
const sources=readdirSync(new URL('.',import.meta.url)).filter(file=>file.endsWith('.js'))
let powers=0
for(const file of sources){
 const src=readFileSync(new URL(file,import.meta.url),'utf8')
 for(const hit of src.matchAll(/\bpow\s*\(/g)){
   assert.match(src.slice(hit.index),/^pow\s*\(\s*(?:clamp\s*\(\s*\w+\s*,\s*0\.?\s*,\s*1\.?\s*\)|max\s*\(\s*0\.?\s*,)/,file)
   powers++
 }
 assert.doesNotMatch(src,/\b(?:requestAnimationFrame|setInterval|fetch|addEventListener|normalize)\s*\(/,file)
}
assert.ok(powers>=1)
root.traverse(m=>{
 if(!m.isMesh)return
 // WebGLProgram places material.name directly after #define SHADER_NAME.
 if(m.material.isShaderMaterial)assert.match(m.material.name,/^[a-zA-Z0-9_]*$/)
 for(const a of Object.values(m.geometry.attributes))assert.ok(a.array.every(Number.isFinite),m.name)
})
assert.ok(lights.instanceMatrix.array.every(Number.isFinite))
let flashing=0
for(let i=0;i<lights.count;i++){
 const seconds=lights.instanceMatrix.array[i*16+10]
 if(seconds){assert.ok(seconds>=3.8&&seconds<7);flashing++}
}
assert.equal(flashing,8)
assert.match(lights.material.vertexShader,/mod\(time,period\)/)
assert.match(lights.material.vertexShader,/smoothstep\(-\.45,\.95,cos\(arc\)\)/)
console.log('PASS finite buffers, guarded pow, 8 slow signals, wall/roof vertices',wallCount,roofCount,'chart bytes',panels)

const f={x:0,y:8,z:100,time:19}
function update(){
 const old=JSON.stringify(env)
 e.update(f,isle)
 assert.equal(JSON.stringify(env),old)
}
function budget(){
 let meshes=0,triangles=0
 group.traverseVisible(m=>{
   if(!m.isMesh)return
   meshes++
   triangles+=m.geometry.index.count/3*(m.isInstancedMesh?m.count:1)
 })
 return {meshes,triangles,lights:lights.count}
}
update()
assert.ok(!lights.visible&&!e.street.children[1].visible)
env.night.value=1;env.time.value=4;env.rain.value=.9
update()
assert.ok(lights.visible)
assert.ok(Math.abs(port.material.uniforms.beaconDir.value.x-Math.sin(2.2))<1e-8)
assert.deepEqual(quay.uniforms.beaconDir.value.toArray(),[0,1])
const low=budget()
env.detail.value=1
update()
const high=budget()
assert.ok(high.lights>low.lights&&high.triangles>low.triangles&&high.meshes>low.meshes)
assert.ok(e.street.children[1].visible)
assert.ok(group.getObjectByName('主拱 · 吊索锚具').visible)
for(const [name,proxy] of [['ground'],[block.name],['bridge-320','桥梁构件 bridge-320'],
 ['waterfront','西礁灯塔与街灯'],...data.piers.map((_,i)=>['marina-'+i,'外码头 '+(i+1)])]){
 const cell=new T.Group()
 cell.name=name;isle.add(cell)
 const far=e.far.getObjectByName(name),detail=group.getObjectByName(proxy)
 if(proxy)assert.ok(detail)
 for(const on of [true,false,true]){
   cell.visible=on;update()
   if(far)assert.equal(far.visible,!on)
   if(proxy)assert.equal(detail.visible,!on)
   assert.equal(cell.visible,on)
 }
 isle.remove(cell);update()
 if(proxy)assert.equal(detail.visible,true)
}
env.detail.value=0
update()
assert.deepEqual(budget(),low)
f.z=650;update()
assert.ok(!e.street.visible)
surveyBaseline()
console.log('PASS day/night, rain, env read-only, cell swaps, detail 0/1/0. Added fixture batches',low,high)

const shared=new Set([tex,roof,walls,quay,trees]),releases=new Map()
function watch(r){
 if(releases.has(r))return
 releases.set(r,0)
 r.addEventListener('dispose',()=>releases.set(r,releases.get(r)+1))
}
for(const r of shared)watch(r)
root.traverse(m=>{
 if(!m.isMesh)return
 watch(m.material);watch(m.geometry)
 if(m.isInstancedMesh)watch(m)
})
const sentinel=new T.Group()
root.add(sentinel)
e.dispose();e.dispose()
assert.equal(root.children.length,1)
assert.equal(root.children[0],sentinel)
assert.equal(e.street.children[1].geometry.index,null)
assert.ok(street.geometry.index&&roof.index&&roof.attributes.position)
assert.equal(roof.index.count,6)
assert.equal(ground.material,walls)
assert.equal(harbor.material,quay)
for(const [r,count] of releases)assert.equal(count,shared.has(r)?0:1,r.name||r.type)
console.log('PASS idempotent disposal',releases.size-shared.size,'owned,',shared.size,'borrowed')
