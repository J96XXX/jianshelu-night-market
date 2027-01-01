// One lamp batch, no city, renderer or timers.
import assert from 'node:assert/strict'
import {after,test} from 'node:test'
import * as T from 'three'
import {signals} from './lights.js'

const env=Object.freeze({night:{value:1},rain:{value:0},time:{value:0},detail:{value:1}})
const lamps=signals(env)
lamps.add(228,14.2,131,11,0xffca78,5.8,1.14)
lamps.add(10,4,600,3.2,0xffca78,0,.37,true)
lamps.add(103,2.14,301,3.45,0x6af8ff,3.85,.19)
lamps.add(75.5,27,822,14,0xffca78,6.4,2.18)
lamps.add(20,3,6,14,0xffffff)
const {mesh,update}=lamps.build()
const {material,geometry,instanceMatrix,instanceColor}=mesh
after(()=>{mesh.dispose();geometry.dispose();material.dispose()})
const row=i=>Array.from(instanceMatrix.array.subarray(16*i,16*i+16))
const near=(x,y,e=1e-5)=>assert.ok(Math.abs(x-y)<e,x+' vs '+y)

test('only two swept lanterns get a shaft, both after every ordinary lamp',()=>{
 assert.equal(instanceMatrix.count,7)
 assert.equal(instanceColor.count,7)
 assert.equal(geometry.index.count,6)
 for(const [source,shaft] of [[0,5],[2,6]]){
   const a=row(source),b=row(shaft)
   for(const k of [0,1,4,12,13,14,15])assert.equal(a[k],b[k])
   assert.ok(a[8]===0&&a[10]>0&&b[8]>0&&b[10]===0)
   assert.ok(new T.Color().fromBufferAttribute(instanceColor,source).equals(
     new T.Color().fromBufferAttribute(instanceColor,shaft)))
 }
 near(row(1)[10],3.85)
 for(const i of [1,3,4])for(const k of [1,4,8])assert.equal(row(i)[k],0)
 assert.ok(instanceMatrix.array.every(Number.isFinite))
 assert.equal(material.blending,T.AdditiveBlending)
 assert.ok(material.transparent&&material.depthTest&&!material.depthWrite)
 assert.equal(material.side,T.FrontSide)
 assert.equal(mesh.frustumCulled,false)
})

test('daylight, rain and repeated quality changes keep all bindings and both static buffers',()=>{
 const original=instanceMatrix.array.slice(),colors=instanceColor.array.slice()
 for(const detail of [0,1,0,1])for(const rain of [0,.5,1])for(const night of [0,.015,.1,1]){
   env.detail.value=detail;env.rain.value=rain;env.night.value=night
   env.time.value+=.1
   const before=structuredClone(env)
   update(!!detail)
   assert.deepEqual(env,before)
   assert.equal(mesh.visible,night>.015)
   assert.equal(mesh.count,detail?7:4)
   assert.equal(mesh.instanceMatrix,instanceMatrix)
   assert.equal(mesh.instanceColor,instanceColor)
   assert.equal(mesh.material,material)
   for(const k in env)assert.equal(material.uniforms[k],env[k])
 }
 assert.deepEqual(instanceMatrix.array,original)
 assert.deepEqual(instanceColor.array,colors)
 assert.equal(instanceMatrix.version,0)
 assert.equal(instanceColor.version,0)
})

const axis=(a,t)=>new T.Vector3(Math.sin(a[1]*t),-a[4],Math.cos(a[1]*t)).normalize()
test('port throw meets sea level 38 m away, West Reef turns in 6.4 s above the water',()=>{
 const port=row(5),west=row(6)
 for(let i=0;i<=72;i++){
   const t=i/72*2*Math.PI/.55
   const v=axis(port,t).multiplyScalar(port[8])
   near(v.x,38*Math.sin(.55*t),.00002)
   near(v.z,38*Math.cos(.55*t),.00002)
   near(port[13]+v.y,0)
   const w=axis(west,t)
   assert.ok(west[13]+west[8]*w.y>18)
   near(w.distanceTo(axis(west,t+6.4)),0)
 }
 near(axis(west,1.6).z,0)
 assert.ok(axis(west,1.6).x>.99)
})

// The GPU projects a tapered strip with the plane's original index order.
// Verify its winding on both sides of the sweep and the end-on fade.
test('visible shafts face the observer, degenerate and axial views fade before the side flips',()=>{
 const {position:p}=geometry.attributes
 let visible=0,hidden=0
 for(const i of [5,6])for(const rain of [0,1])for(const t of [0,1,4,12]){
   const a=row(i),dir=axis(a,t)
   for(const camera of [[0,0,0],[0,1,0],[28,8,55],[-65,-15,4],[0,80,0],
      dir.clone().multiplyScalar(50).toArray(),dir.clone().multiplyScalar(-50).toArray()]){
     const eye=new T.Vector3(...camera)
     const side=new T.Vector3().crossVectors(eye,dir),gap=side.length()
     const facing=Math.abs(eye.dot(dir))/Math.max(.01,eye.length())
     const corners=[]
     for(let j=0;j<p.count;j++){
       const s=(p.getX(j)+.5)*a[8],r=.44+s*(.066+.018*rain)
       const v=dir.clone().multiplyScalar(s).addScaledVector(side,p.getY(j)*2*r/Math.max(.01,gap))
       assert.ok(v.toArray().every(Number.isFinite))
       corners.push(v)
     }
     if(gap<=2||facing>=.998){hidden++;continue}
     visible++
     for(let j=0;j<6;j+=3){
       const tri=new T.Triangle(...[0,1,2].map(k=>corners[geometry.index.getX(j+k)]))
       assert.ok(tri.getArea()>0)
       assert.ok(tri.getNormal(new T.Vector3()).dot(eye.clone().sub(tri.a))>0)
     }
   }
 }
 assert.equal(visible,48);assert.equal(hidden,64)
})

test('shader uses the packed axes, bias along the sight line, pixel footprint and soft shaft edges',()=>{
 const v=material.vertexShader,f=material.fragmentShader
 assert.match(v,/rate=instanceMatrix\[0\]\.y/)
 assert.match(v,/sin\(time\*rate\),-instanceMatrix\[1\]\.x,cos\(time\*rate\)/)
 assert.match(v,/reach=instanceMatrix\[2\]\.x/)
 assert.match(v,/cross\(view,axis\)/)
 assert.match(v,/smoothstep\(2\.,8\.,gap\).*abs\(facing\)/)
 assert.match(v,/eye\.xyz\*=1\.-offset\/max\(d,offset\+\.01\)/)
 assert.match(f,/fwidth\(point\.x\)/)
 assert.match(f,/point\.x\/point\.y/)
 assert.match(f,/fall\*rim\*rim/)
 assert.doesNotMatch(v+f,/sampler|texture\(|gl_FragDepth|discard/)
})
