import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {decodeBytes} from './bytes.js'
import {streetRay} from './streetRay.js'
import {MarketScene,groupShadows,reflectWorld,warmBatches} from './frameWork.js'
import {stickInput} from './pad.js'

test('legacy offline decoder handles padded, unpadded and wrapped archives across quartets',()=>{
 const native=Uint8Array.fromBase64
 try{
   Uint8Array.fromBase64=undefined
   for(const n of [0,1,2,3,49151,49152,49153,98308]){
     const src=Buffer.alloc(n)
     for(let i=0;i<n;i++)src[i]=(i*107)&255
     const b64=src.toString('base64')
     for(const text of [b64,b64.replace(/=/g,''),b64.replace(/.{79}/g,'$&\n')])
       assert.ok(src.equals(decodeBytes(text)))
   }
   assert.throws(()=>decodeBytes('ab!d'))
 }finally{if(native)Uint8Array.fromBase64=native;else delete Uint8Array.fromBase64}
})

test('typed-array decoder is preferred when present',()=>{
 const original=Uint8Array.fromBase64,marker=new Uint8Array([13])
 try{
   Uint8Array.fromBase64=text=>{assert.equal(text,'DQ==');return marker}
   assert.equal(decodeBytes('DQ=='),marker)
 }finally{if(original)Uint8Array.fromBase64=original;else delete Uint8Array.fromBase64}
})

function piece(g,kind='solid'){
 g.computeBoundingBox()
 const mesh=new T.Mesh(g,new T.MeshBasicMaterial())
 return {mesh,kind,box:g.boundingBox}
}
function check(trace,parts,origin,dir,max){
 const ray=new T.Ray(origin,dir.normalize())
 const caster=new T.Raycaster(origin,dir,.05,max)
 const hits=caster.intersectObjects(parts.filter(o=>o.mesh.visible&&!o.crowd&&o.kind!=='shadow').map(o=>o.mesh),false)
 assert.equal(trace(ray,max),hits[0]?.distance??max)
}
test('static index blocks match Three for both windings, LOD boundaries, interior and grazing shots',()=>{
 const g=new T.SphereGeometry(2,17,11),part=piece(g)
 const parts=[part,piece(new T.BoxGeometry(.7,.6,.8))]
 const trace=streetRay(parts)
 for(const side of [T.FrontSide,T.DoubleSide,T.BackSide]){
   part.mesh.material.side=side
   for(const [start,n] of [[0,Infinity],[0,192],[0,195],[183,18],[195,264],[0,0]]){
     g.setDrawRange(start,n)
     for(let i=0;i<60;i++){
       const v=new T.Vector3(Math.sin(i),Math.sin(i*7),Math.cos(i))
       const origin=v.clone().multiplyScalar([0,.42,1.99,4][i%4])
       check(trace,parts,origin,v.negate(),i%5?18:1)
     }
     check(trace,parts,new T.Vector3(0,0,4),new T.Vector3(0,0,-1),9)
   }
 }
})
test('hidden chunks, shadows, crowd, layers, near plane and non-indexed fallback',()=>{
 const pieces=[.01,.4,.5,.6,.7,2].map((d,i)=>{
   const g=new T.PlaneGeometry(2,2).translate(0,0,-d)
   return piece(i===5?g.toNonIndexed():g)
 })
 pieces[1].kind='shadow';pieces[2].crowd=true
 pieces[3].mesh.visible=false;pieces[4].mesh.layers.set(1)
 const trace=streetRay(pieces),ray=new T.Ray(new T.Vector3(),new T.Vector3(0,0,-1))
 assert.equal(trace(ray,7),2)
 pieces[3].mesh.visible=true
 check(trace,pieces,ray.origin,ray.direction,7)
 pieces[3].mesh.position.z=-.4
 pieces[3].mesh.updateMatrixWorld()
 pieces[3].box=pieces[3].box.clone().applyMatrix4(pieces[3].mesh.matrixWorld)
 check(trace,pieces,ray.origin,ray.direction,7)
})

test('invisible branches resume at their current world position and forced updates still propagate',()=>{
 const scene=new MarketScene(),group=new T.Group(),child=new T.Group()
 scene.add(group);group.add(child)
 group.visible=false;group.position.x=5;child.position.x=3
 scene.updateMatrixWorld()
 assert.equal(child.matrixWorld.elements[12],0)
 group.visible=true;scene.updateMatrixWorld()
 assert.equal(child.matrixWorld.elements[12],8)
 group.visible=false;group.position.x=-1;scene.updateMatrixWorld(true)
 assert.equal(child.matrixWorld.elements[12],2)
})
test('mirror does not propagate matrices twice and restores auto-update after failures',()=>{
 const s=new MarketScene()
 for(const flag of [true,false]){
   s.matrixWorldAutoUpdate=flag
   assert.throws(()=>reflectWorld(s,()=>{assert.equal(s.matrixWorldAutoUpdate,false);throw Error('draw')}),/draw/)
   assert.equal(s.matrixWorldAutoUpdate,flag)
 }
})
test('contact shadow instances keep world transforms, fall scale, visibility and mirror originals',()=>{
 const scene=new MarketScene(),camera=new T.PerspectiveCamera(61,1,.04,80)
 const mat=new T.MeshBasicMaterial({transparent:true,depthWrite:false})
 const people=[-4,-5,-7,9].map(z=>{
   const shadow=new T.Mesh(new T.PlaneGeometry(1.13,1.17),mat)
   shadow.position.z=z;shadow.rotation.set(-Math.PI/2,.64,0,'YXZ')
   shadow.renderOrder=2;scene.add(shadow)
   return {shadow}
 })
 people[1].shadow.visible=false;people[2].shadow.scale.y=2.25
 const group=groupShadows(scene,people)
 group.update(camera)
 const batch=scene.children.find(m=>m.isInstancedMesh)
 assert.equal(batch.count,2);assert.equal(batch.material,mat);assert.equal(batch.renderOrder,2)
 for(const [i,p] of [people[0],people[2]].entries()){
   const m=new T.Matrix4()
   batch.getMatrixAt(i,m)
   assert.deepEqual(m.elements,p.shadow.matrixWorld.elements.map(Math.fround))
 }
 group.mirror(true)
 assert.ok(group.originals.visible&&!batch.visible&&!people[1].shadow.visible)
 group.mirror(false)
 for(const p of people)p.shadow.visible=false
 group.update(camera);group.mirror(true);group.mirror(false)
 assert.ok(!batch.visible&&!group.originals.visible)
})
test('touch pad reads layout once per drag or resize and normalizes diagonal movement',()=>{
 let reads=0,left=0
 const pad={getBoundingClientRect(){reads++;return {width:112,height:112,left,top:0}}}
 const joy={},stick={style:{}},input=stickInput(pad,stick,joy)
 input.move(91,56);assert.equal(joy.x,1)
 for(let i=0;i<120;i++)input.move(130,-18)
 assert.ok(Math.abs(Math.hypot(joy.x,joy.y)-1)<1e-9)
 assert.equal(reads,1)
 left=40;input.invalidate();input.move(96,56)
 assert.equal(reads,2);assert.equal(joy.x,0);assert.equal(stick.style.transform,'translate(0px,0px)')
})

test('translated harbor cover respects actual openings, LOD, group visibility and range',()=>{
 const group=new T.Group()
 group.position.set(166,0,83)
 const g=new T.BoxGeometry(2,3,.2).translate(-2,1.5,-3)
 const wall=new T.Mesh(g,new T.MeshBasicMaterial())
 group.add(wall);group.updateMatrixWorld()
 const trace=streetRay([], {group,meshes:[wall]})
 const ray=new T.Ray(new T.Vector3(164,1.4,83),new T.Vector3(0,0,-1))
 const ref=new T.Raycaster(ray.origin,ray.direction,.05,12).intersectObject(wall,false)[0]
 assert.equal(trace(ray,12),ref.distance)
 assert.equal(trace(ray,2),2)
 group.visible=false;assert.equal(trace(ray,12),12)
 group.visible=true;wall.visible=false;assert.equal(trace(ray,12),12)
 wall.visible=true;g.setDrawRange(0,0);assert.equal(trace(ray,12),12)
 g.setDrawRange(0,Infinity);ray.origin.x=166;assert.equal(trace(ray,12),12)
})

test('mirror shares one contact plane for identical shadows without changing its dimensions',()=>{
 const scene=new MarketScene(),mat=new T.MeshBasicMaterial()
 const people=Array.from({length:5},()=>({shadow:new T.Mesh(new T.PlaneGeometry(1.13,1.17),mat)}))
 const grouped=groupShadows(scene,people)
 grouped.mirror(true)
 assert.equal(new Set(grouped.originals.children.map(m=>m.geometry)).size,1)
 assert.equal(people[3].shadow.geometry.parameters.height,1.17)
})

test('interrupted touch capture never commits a stale owner',async()=>{
 const {captureTouch}=await import('./pad.js')
 assert.equal(captureTouch({setPointerCapture(){throw new DOMException('expired','NotFoundError')}},3),false)
 assert.equal(captureTouch({},4),false)
 let seen
 assert.equal(captureTouch({setPointerCapture(id){seen=id}},9),true)
 assert.equal(seen,9)
})

test('GLB parser reuses full buffers and isolates subarrays from archive padding',async()=>{
 const {exactBuffer}=await import('./bytes.js')
 const data=Uint8Array.of(5,8,9,2,4)
 assert.equal(exactBuffer(data),data.buffer)
 assert.deepEqual([...new Uint8Array(exactBuffer(data.subarray(1,4)))],[8,9,2])
})

for(const fail of [false,true])test('approach batches restore shared geometry, nested visibility and target on '+(fail?'failure':'success'),t=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),group=new T.Group()
 const geometry=new T.BoxGeometry(),a=new T.Mesh(geometry),b=new T.Mesh(geometry)
 const omitted=new T.Mesh(new T.BoxGeometry()),lamp=new T.PointLight()
 a.add(b);group.add(a,omitted);scene.add(group,lamp)
 group.visible=omitted.visible=b.frustumCulled=false
 geometry.setDrawRange(6,18)
 const original=scene.children.slice(),back={},warmTarget={}
 let now=back,pass,observed
 const renderer={autoClear:true,sortObjects:true,shadowMap:{autoUpdate:true,needsUpdate:false},
   getRenderTarget:()=>now,setRenderTarget:t=>now=t,render(s){
     pass=s
     observed=[s.children.slice(),geometry.drawRange.count,geometry.drawRange.start,now,
       group.visible,a.frustumCulled,b.frustumCulled,omitted.frustumCulled,omitted.geometry.drawRange.count]
     if(fail)throw Error('lost during warm pass')
   }}
 const warn=t.mock.method(console,'warn',()=>{})
 const city={scene,camera,renderer,warmTarget}
 assert.equal(warmBatches(city,[group,group]),!fail)
 assert.deepEqual(observed,[[lamp,group],3,6,warmTarget,true,false,false,true,Infinity])
 assert.equal(warn.mock.callCount(),+fail)
 assert.equal(geometry.drawRange.start,6)
 assert.equal(geometry.drawRange.count,18)
 assert.equal(now,back)
 assert.deepEqual(scene.children,original)
 assert.equal(pass.children.length,0)
 assert.ok(a.parent===group&&b.parent===a&&a.frustumCulled&&!b.frustumCulled&&!group.visible&&!omitted.visible)
 assert.ok(renderer.autoClear&&renderer.sortObjects&&renderer.shadowMap.autoUpdate&&!renderer.shadowMap.needsUpdate)
 const first=pass
 lamp.visible=false
 assert.equal(warmBatches(city,[a]),!fail)
 assert.equal(pass,first)
 assert.deepEqual(observed[0],[a])
 assert.equal(warmBatches(city,[]),false)
})

test('回市预热逐帧一个，跳过已上传、转弯、慢帧、繁忙和远端，失败恢复常规渲染',async()=>{
 const {entranceWarmup}=await import('./frameWork.js')
 const chunk=z=>{
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(48000),3))
  return {mesh:new T.Mesh(geometry),box:{min:{z:z-3},max:{z:z+3}}}
 }
 const chunks=[chunk(-33),chunk(15),chunk(33),chunk(46),chunk(61)]
 const city={chunks,performanceStats:{}}
 const calls=[]
 const prime=entranceWarmup(city,(_,batch)=>{
   assert.equal(batch.length,1);calls.push(batch[0]);return calls.length<2
 })
 const step=(x,z,dt=.016,busy=false,spent=0)=>prime({x,z},dt,busy,performance.now()-spent)
 const stats=city.performanceStats.entrance
 assert.equal(stats.pending,4)
 const p=chunks[4].mesh.geometry.attributes.position
 p.onUploadCallback()
 step(3,71);step(132,76,.08);step(86,75,.02,true);step(166,83);step(105,76,.02,false,21)
 assert.equal(calls.length,0)
 step(84,75);assert.equal(stats.pending,2);assert.equal(calls[0],chunks[3].mesh)
 step(61,76);step(58,76)
 assert.equal(stats.failed,1)
 assert.equal(stats.pending,0)
 assert.equal(calls.length,2)
 assert.equal(stats.passes,1)
})
