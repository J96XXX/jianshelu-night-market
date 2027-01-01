// Only geometry, shader factories and ownership. No WebGL renderer or full city.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {cityFinishes} from './cityFinish.js'
import {createExteriors} from './index.js'
import {MAT} from '../../surfaceMaps.js'

globalThis.document={getElementById(id){
 assert.equal(id,'portTerrain')
 return {textContent:readFileSync(new URL('../../../resources/port/collision.json',import.meta.url),'utf8'),remove(){}}
}}
const {cityMaterial}=await import('../../city.js')
const {portMaterial}=await import('../../harbor.js')
delete globalThis.document

function panel(x,y,z,w=1,h=2,dz=0){
 return [x,y,z,x+w,y,z+dz,x+w,y+h,z+dz,x,y+h,z]
}
function mesh(quads,material=cityMaterial(null,'pane',false,true)){
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(quads.flat(),3))
 g.setAttribute('surfaceId',new T.Uint8BufferAttribute(new Uint8Array(4*quads.length).fill(MAT.glass),1))
 g.setIndex(quads.flatMap((_,j)=>[0,1,2,0,2,3].map(i=>4*j+i)))
 g.computeVertexNormals()
 g.computeBoundingBox()
 return new T.Mesh(g,material)
}
function decode(a,i){
 const u=a.getX(i),v=a.getY(i)
 return [u&1,v&1,(u>>1)/16,v>>1]
}
function env(){
 return Object.freeze({night:{value:1},rain:{value:0},detail:{value:1},time:{value:0},
   sun:{value:new T.Vector3(0,1,0)},haze:{value:new T.Color(.3,.4,.5)}})
}

test('packed corners, aspect and per-window light are continuous across both triangles, including rotated windows',()=>{
 const coat=cityFinishes(env(),new Set())
 const wall=panel(-7,4,18,0,1.8,-.9),corner=panel(2,6,9,.6,1.5,.8)
 const m=mesh([wall,corner]),reverse=mesh([corner,wall],m.material)
 coat.apply(m,false);coat.apply(reverse,false)
 assert.equal(m.material,reverse.material)
 const a=m.geometry.attributes.paneChart,b=reverse.geometry.attributes.paneChart
 assert.ok(a.array instanceof Uint8Array&&!a.normalized)
 assert.equal(a.array.byteLength,16)
 for(const j of [0,4]){
   const seed=decode(a,j)[3]
   assert.ok(seed>0&&seed<128)
   for(const [k,uv] of [[0,[0,0]],[1,[1,0]],[2,[1,1]],[3,[0,1]]]){
     assert.deepEqual(decode(a,j+k),[...uv,j===0?2:1.5,seed])
     assert.deepEqual(decode(a,j+k),decode(b,4-j+k))
   }
 }
})

test('exclude shop glazing, strips, nonrectangular quads, out-of-range and incomplete pairs',()=>{
 const skew=panel(1,5,2);skew[6]+=.11
 const ok=panel(0,5,3)
 const m=mesh([ok,panel(1,.4,2,2,2.5),panel(0,5,0,.12),skew,panel(2,5,9),ok])
 m.geometry.setDrawRange(6,4*6+3)
 const coat=cityFinishes(env(),new Set())
 coat.apply(m,false)
 const bytes=m.geometry.attributes.paneChart.array
 assert.ok(bytes.slice(0,32).every(x=>x===0)&&bytes.slice(32,40).every(x=>x>0)&&bytes.slice(40).every(x=>!x))
 const small=mesh([panel(3,1,2)]),orig=small.material
 coat.apply(small,false)
 assert.equal(small.material,orig)
 assert.equal(small.geometry.hasAttribute('paneChart'),false)
})

test('unknown source, missing index and unsupported layer data retain the source material',()=>{
 for(const key of ['curtain','vertex','index','layer']){
   const m=mesh([panel(1,6,3)]),orig=m.material
   if(key==='curtain')orig.fragmentShader=orig.fragmentShader.replace('#ifdef PANE_SURFACE','#ifdef UNKNOWN')
   if(key==='vertex')orig.vertexShader=''
   if(key==='index')m.geometry.setIndex(null)
   if(key==='layer')m.geometry.deleteAttribute('surfaceId')
   const owned=new Set()
   cityFinishes(env(),owned).apply(m,false)
   assert.equal(m.material,orig)
   assert.equal(owned.size,0)
   assert.equal(m.geometry.hasAttribute('paneChart'),false)
 }
})

test('only the flight copies alter roof shading, with separate clay, sheet and flat finishes',()=>{
 const u=env(),owned=new Set(),coat=cityFinishes(u,owned)
 for(const port of [false,true]){
   const wall=cityMaterial(null,'solid',false,true)
   const src=port?portMaterial(wall.uniforms,null,null):wall
   const g=new T.PlaneGeometry(5,6).rotateX(-Math.PI/2).translate(0,8,0)
   g.setAttribute('surfaceId',new T.Uint8BufferAttribute(new Uint8Array(4).fill(MAT.roof),1))
   const m=new T.Mesh(g,src)
   coat.apply(m,port)
   const f=m.material.fragmentShader
   assert.equal(m.geometry,g)
   assert.equal(m.material.vertexShader,src.vertexShader)
   assert.equal(g.hasAttribute('paneChart'),false)
   assert.equal(m.material.uniforms.keyTint,src.uniforms.keyTint)
   assert.equal(m.material.uniforms.cWet,u.rain)
   assert.equal(m.material.uniforms.cSun,u.sun)
   assert.equal(!!m.material.defines.C_QUAY,port)
   assert.match(f,/cameraPosition-modelMatrix\[3\].xyz-p/)
   assert.match(f,/part< -4\.5\)\{\s*float kiln/)
   assert.match(f,/if\(flatTop\)/)
   assert.match(f,/cDetail>\.5&&reach>0\./)
   assert.doesNotMatch(src.fragmentShader,/flightCoat/)
 }
 assert.equal(owned.size,2)
})

test('weather and quality changes reuse the private window material, releasing only the owned pane buffer',()=>{
 const ground=mesh([panel(1,4,8)]),g=ground.geometry,original=ground.material
 const chunks=[{mesh:ground,kind:'pane',texture:-1,bike:-1,box:g.boundingBox}]
 const root=new T.Scene(),empty=new T.Group(),u=env()
 const ex=createExteriors(root,{harborCover:{group:empty,meshes:[]},coastExterior:[],chunks},u)
 const copy=ex.street.children[0],mat=copy.material,geo=copy.geometry,a=geo.attributes.paneChart
 assert.notEqual(mat,original)
 assert.notEqual(geo,g)
 assert.equal(geo.index,g.index)
 assert.equal(geo.attributes.position,g.attributes.position)
 assert.ok(a&&!g.hasAttribute('paneChart'))
 assert.equal(mat.fragmentShader.match(/void main\s*\(/g).length,1)
 assert.match(mat.fragmentShader,/if\(bay.w<\.5\)\{\s*float id=hash/)
 assert.match(mat.fragmentShader,/if\(bay.w<\.5\)return;/)
 assert.match(mat.fragmentShader,/if\(cDetail>\.5&&coverage>0\.\)/)
 assert.doesNotMatch(original.vertexShader,/paneChart/)
 for(const [key,v] of Object.entries({cAir:u.haze,cSun:u.sun,cDetail:u.detail,cWet:u.rain,cNight:u.night}))
   assert.equal(mat.uniforms[key],v)
 for(const detail of [0,1,0])for(const night of [0,.52,1])for(const rain of [0,1]){
   u.detail.value=detail;u.rain.value=rain;u.night.value=night
   const saved=JSON.stringify(u)
   ex.update({x:0,y:8,z:0},empty)
   assert.equal(JSON.stringify(u),saved)
   assert.equal(copy.material,mat)
   assert.equal(geo.attributes.paneChart,a)
 }
 const releases=[]
 for(const item of [g,original,geo,mat])item.addEventListener('dispose',()=>releases.push(item))
 ex.dispose();ex.dispose()
 assert.equal(releases.length,2)
 assert.ok(releases.includes(geo)&&releases.includes(mat))
 assert.deepEqual(Object.keys(geo.attributes),['paneChart'])
 assert.equal(geo.index,null)
 assert.ok(g.index&&g.attributes.position)
 assert.equal(ground.material,original)
})
