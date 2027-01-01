import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {frameBudget,portalDwell,streetWindows} from './frameBudget.js'
import {warmBatches} from './frameWork.js'
import {data,spawn,bridgeX,portalAt} from './island.js'
import {tileSteps,buildTile} from './islandTiles.js'
import {createIslandView} from './islandView.js'
import {islandCamera} from './islandCameras.js'

test('automatic tier ignores individual stalls, defers on stream work and recovers only after sustained headroom',()=>{
 const b=frameBudget(true)
 const run=(n,dt,auto=true,busy=false)=>{for(let i=0;i<n;i++)b.sample(dt,auto,busy)}
 run(120,1/60);run(1,.4);run(10,1/60);run(1,40)
 assert.equal(b.stats.changes,0)
 assert.equal(b.stats.samples,131)
 run(40,1/24,true,true)
 assert.equal(b.stats.scale,3)
 assert.ok(b.stats.streamMs<1)
 run(1,1/24)
 assert.equal(b.stats.scale,2)
 assert.equal(b.stats.p95ms,42)
 run(120,1/60);assert.equal(b.stats.scale,2)
 run(150,1/60);assert.equal(b.stats.scale,3)
 run(200,1/20,false);assert.equal(b.stats.scale,3)
 b.reset();run(350,1/20)
 assert.equal(b.stats.scale,0)
 assert.equal(b.stats.changes,5)
 assert.equal(b.stats.p95ms,50)
 assert.equal(b.stats.over33,592)
})

test('driving through either portal cannot request a remote preview, stopping can',()=>{
 const linger=portalDwell()
 for(const z of [96,816]){
   for(let i=-10;i<=10;i++){
     const p={x:bridgeX,z:z+i*.42}
     assert.equal(linger(p,portalAt(p),.05),null)
   }
   const p={x:bridgeX,z},portal=portalAt(p)
   for(let i=0;i<15;i++)linger(p,portal,1/60)
   assert.equal(linger(p,portal,1/60),portal.to)
   assert.equal(linger(p,null,1/60),null)
 }
})

test('street windows handle negative bins, teleports, stolen bikes and close-up detail on both tiers',()=>{
 function chunk(z,extra={}){
   return {mesh:new T.Mesh(new T.BoxGeometry()),bike:-1,medium:24,large:12,
     box:new T.Box3(new T.Vector3(-1,-1,z),new T.Vector3(1,1,z+1)),...extra}
 }
 const chunks=[chunk(-48),chunk(24,{bike:1}),chunk(0,{crowd:true}),chunk(-25,{facade:true}),chunk(150)]
 const removed=new Set(),street=streetWindows(chunks,removed),eye=new T.Vector3()
 for(const low of [false,true])for(const z of [-252,-132,-72,-48,0,24,36,71,144,230,800,-24]){
   if(z===36)removed.add(1)
   street.update(eye.set(0,0,z),low)
   for(const c of chunks){
     const limit=c.facade?(low?32:53):c.crowd?34:c.bike>=0?39:low?61:86
     assert.equal(c.mesh.visible,c.box.distanceToPoint(eye)<limit&&!removed.has(c.bike))
   }
 }
 const draw=z=>{street.update(eye.set(0,0,z),false);return chunks[0].mesh.geometry.drawRange.count}
 assert.deepEqual([-48,-26.5,-25,-26.5,-27,-10.5,-9,-11].map(draw),[Infinity,Infinity,24,24,Infinity,24,12,24])
})

test('paged buffers retain every position, index, normalized face normal and finish on resume',()=>{
 for(const job of [{name:'ground'},{name:'facade-golden',ids:[0,4,8,11,15,23,60,130]},{name:'bridge-320'},{name:'marina-1'},{name:'beach-1'}]){
   const it=tileSteps(data,job)
   let part,frames=0
   do{part=it.next();frames++}while(!part.done)
   assert.ok(frames>2)
   assert.deepEqual(part.value,buildTile(data,job))
   const m=part.value.surface,geo=new T.BufferGeometry()
   assert.ok(m.color instanceof Uint16Array&&m.normal instanceof Int16Array)
   geo.setAttribute('position',new T.BufferAttribute(m.position,3))
   geo.setIndex(new T.BufferAttribute(m.index,1))
   geo.computeVertexNormals();geo.computeBoundingSphere()
   assert.deepEqual(m.center,geo.boundingSphere.center.toArray())
   assert.equal(m.radius,geo.boundingSphere.radius)
   const expected=geo.attributes.normal.array
   assert.ok(m.normal.every((v,i)=>Math.abs(expected[i]-v/32767)<.000017))
   assert.equal(m.finish.length,m.position.length)
 }
})

test('expired jobs discard partial geometry, progress a step per frame and retire all tiles after departure',()=>{
 let now=0
 const v=createIslandView({scene:new T.Scene(),uniforms:{},compact:true},()=>now++)
 try{
   const p=spawn('arrival'),q={x:-1000,z:-1000}
   assert.equal(v.update(p,p,.1),false)
   assert.equal(v.stats.work,1)
   assert.equal(v.stats.queued,1)
   v.update(q)
   assert.equal(v.stats.stale,1)
   assert.equal(v.stats.queued,0)
   let ready=false
   for(let i=0;i<160&&!ready;i++){
     ready=v.update(p,p,20)
     assert.ok(v.stats.built<=1&&v.stats.work<=96&&v.stats.retired<=1)
   }
   assert.ok(ready&&v.root.getObjectByName('ground').visible)
   for(let i=0;i<100;i++)v.update(q)
   assert.equal(v.root.children.length,0)
 }finally{v.dispose()}
})

test('worker backpressure, stale transferable reply and dropped job timeout all preserve the landing',()=>{
 let worker,t=0,stopped=false
 const prior=globalThis.Worker
 globalThis.Worker=class{
   constructor(){worker=this;this.jobs=[]}
   postMessage(job){if(job.name)this.jobs.push(job)}
   terminate(){stopped=true}
 }
 const v=createIslandView({scene:new T.Scene(),uniforms:{},compact:true},()=>t)
 const p=spawn('arrival'),q={x:-1000,z:-1000}
 try{
   for(let i=0;i<6;i++)assert.equal(v.update(p,p),false)
   assert.equal(worker.jobs.length,1)
   worker.onmessage({data:buildTile(data,worker.jobs[0])})
   v.update(q)
   assert.equal(v.stats.stale,1)
   assert.equal(v.stats.built,0)
   v.update(p,p)
   t=1510
   v.update(p,p)
   assert.ok(stopped&&!v.stats.worker)
   for(let i=0;i<80;i++)v.update(p,p)
   assert.ok(v.update(p,p))
   assert.ok(v.root.getObjectByName('ground').visible)
 }finally{
   v.dispose()
   if(prior)globalThis.Worker=prior
   else delete globalThis.Worker
 }
})

test('compact canopy submits the same visible transforms in four draws, skips clean uploads, frees them on exit',()=>{
 const scene=new T.Scene(),view=createIslandView({scene,uniforms:{},compact:true})
 const cam=new T.PerspectiveCamera(64,16/9,.06,220)
 try{
   for(const key of ['street','arrival','walk','town']){
     const q=islandCamera(key)
     for(let j=0;j<96;j++)view.update(q,q)
     cam.position.set(q.x,4,q.z)
     cam.rotation.set(0,-q.a,0,'YXZ')
     cam.updateMatrixWorld()
     scene.updateMatrixWorld(true)
     const f=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
     const list=m=>Array.from({length:m.count},(_,i)=>[m.geometry.uuid,...m.instanceMatrix.array.slice(i*16,i*16+16),...m.instanceColor.array.slice(i*3,i*3+3)].join())
     const expected=[]
     view.root.traverse(m=>{
       if(m.userData.plant!=null&&m.parent.visible&&m.parent.name.startsWith('block-')&&f.intersectsObject(m))expected.push(...list(m))
     })
     view.prepare(cam)
     const canopy=view.root.getObjectByName('西礁 · 林冠')
     assert.ok(canopy&&view.stats.plantDraws>0&&view.stats.plantDraws<=4)
     const draws=canopy.children.filter(o=>o.visible)
     assert.deepEqual(draws.flatMap(list).sort(),expected.sort())
     const versions=draws.map(m=>m.instanceMatrix.version)
     view.prepare(cam)
     assert.deepEqual(draws.map(m=>m.instanceMatrix.version),versions)
   }
   for(let j=0;j<80;j++){view.update(spawn('approach'));view.prepare(cam)}
   assert.ok(view.root.children.every(o=>o.name.startsWith('bridge-')))
 }finally{view.dispose()}
})

test('warm pass submits only one instance and restores the original count and draw range',()=>{
 const scene=new T.Scene(),mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),300)
 mesh.visible=false
 let count
 const renderer={render(){count=mesh.count},setRenderTarget(){}}
 assert.ok(warmBatches({scene,renderer,warmTarget:{}},[mesh]))
 assert.equal(count,1)
 assert.equal(mesh.count,300)
 assert.equal(mesh.geometry.drawRange.count,Infinity)
 assert.ok(!mesh.visible)
})

test('a full fallback slice yields before mounting, then commits even with a coarse clock',()=>{
 let t=0
 const v=createIslandView({scene:new T.Scene(),compact:true,uniforms:{}},()=>++t)
 try{
   const p=spawn('approach')
   for(let i=0;i<150;i++){
     v.update(p,null,.1)
     if(v.stats.built){
       assert.equal(v.stats.work,0)
       assert.equal(v.stats.queued,0)
       return
     }
     assert.equal(v.stats.work,1)
     assert.equal(v.stats.queued,1)
   }
   assert.fail('bridge never committed')
 }finally{v.dispose()}
})

test('single worker reuses its slot on commit, wakes the remote district and drains on cancellation',t=>{
 let worker
 const prev=globalThis.Worker
 globalThis.Worker=class{
   constructor(){worker=this;this.requests=[]}
   postMessage(job){if(job.name)this.requests.push(job)}
   terminate(){}
 }
 const v=createIslandView({scene:new T.Scene(),uniforms:{},compact:true},()=>0)
 t.after(()=>{v.dispose();if(prev)globalThis.Worker=prev;else delete globalThis.Worker})
 const here=spawn('approach'),there=spawn('arrival')
 const deliver=()=>worker.onmessage({data:buildTile(data,worker.requests.at(-1))})
 v.update(here)
 assert.equal(v.stats.candidates,9)
 deliver();v.update(here)
 assert.equal(v.stats.built,1)
 assert.equal(worker.requests.length,2)
 assert.notEqual(worker.requests[0].name,worker.requests[1].name)
 for(let n=0;n<6;n++)v.update(here)
 assert.equal(worker.requests.length,2)
 let ready=false
 for(let n=0;n<70&&!ready;n++){
   if(v.stats.queued)deliver()
   ready=v.update(here,there)
   assert.ok(v.stats.candidates>9)
   assert.ok(v.stats.built<=1&&v.stats.queued<=1)
   assert.ok(v.root.children.filter(c=>!c.name.startsWith('bridge-')).every(c=>!c.visible))
 }
 assert.ok(ready&&v.root.getObjectByName('ground'))
 const q={x:-999,z:-999}
 for(let n=0;n<90;n++){
   if(v.stats.queued)deliver()
   v.update(q)
 }
 assert.equal(v.stats.candidates,9)
 assert.equal(v.root.children.length,0)
 assert.equal(new Set(worker.requests.map(c=>c.name)).size,worker.requests.length)
})

test('warm pass uses registered lights and camera lamp without traversing the whole street',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),lamp=new T.PointLight(),sun=new T.DirectionalLight()
 const hidden=new T.HemisphereLight(),mesh=new T.Mesh(new T.BoxGeometry())
 hidden.visible=false
 camera.add(lamp)
 scene.add(camera,sun,hidden)
 scene.traverseVisible=()=>assert.fail('walked the street')
 let pass
 const renderer={render(o){pass=o.children.slice()},setRenderTarget(){}}
 assert.ok(warmBatches({scene,camera,renderer,warmTarget:{},lighting:{objects:[sun,sun.target,hidden]}},[mesh]))
 assert.deepEqual(pass,[sun,lamp,mesh])
})

test('long fast and slow runs do not store unbounded credit for later quality changes',()=>{
 const b=frameBudget(true)
 for(let n=0;n<600;n++)b.sample(1/24,true,true)
 for(let n=0;n<120;n++)b.sample(1/60,true,true)
 b.sample(1/60,true,false)
 assert.equal(b.stats.scale,3)
 assert.equal(b.stats.over16,600)
 assert.equal(b.stats.over33,600)
})

for(const compact of [true,false])test('both portal directions hold background work for landing and resume, compact='+compact,()=>{
 const view=createIslandView({scene:new T.Scene(),uniforms:{},compact},()=>1)
 try{
   const ground=()=>view.root.getObjectByName('ground')
   for(const [from,to] of [['approach','arrival'],['arrival','approach']]){
     const p=spawn(from),q=spawn(to),s=view.stats
     let ready=false
     for(let i=0;i<150&&!ready;i++)ready=view.update(p,q,3.5,true)
     assert.ok(ready&&s.held)
     assert.equal(s.work+s.built+s.retired,0)
     view.show(q)
     const live=()=>view.root.children.filter(c=>c.visible).map(c=>c.name).sort()
     const start=live()
     assert.equal(ground().visible,to==='arrival')
     for(let i=0;i<3;i++){
       view.update(q)
       assert.ok(s.held)
       assert.equal(s.work+s.built+s.retired,0)
       assert.deepEqual(live(),start)
     }
     for(let i=0;i<90;i++)view.update(q)
     assert.ok(!s.held&&!s.queued)
     assert.deepEqual(live(),start)
   }
 }finally{view.dispose()}
})

test('moving over either joint defers background retirement, cold gaps and stationary loads still progress',()=>{
 const v=createIslandView({scene:new T.Scene(),uniforms:{},compact:true},()=>1)
 try{
   const s=v.stats
   for(const z of [83,803]){
     const p={x:bridgeX,z}
     v.update(p)
     assert.ok(!s.held&&s.work>0)
     for(let j=0;j<100;j++)v.update(p)
     for(const step of [1,-1])for(let j=1;j<=5;j++){
       v.update({x:bridgeX,z:z+(step>0?j:5-j)})
       assert.ok(s.held)
       assert.equal(s.built+s.retired+s.work,0)
     }
   }
 }finally{v.dispose()}
})

test('cold arrival preloads the return span before releasing input, even on coarse fallback clocks',()=>{
 let t=0
 const view=createIslandView({scene:new T.Scene(),uniforms:{},compact:true},()=>t++)
 try{
   const a=spawn('arrival')
   let ready=false
   for(let i=0;i<2000&&!ready;i++)ready=view.update(a,a,.1,true)
   assert.ok(ready&&view.root.getObjectByName('bridge-400'))
   view.show(a)
   for(let z=825;z>=790;z--){
     view.update({x:bridgeX,z},null,.1)
     if(z<=816){
       const {work,built,retired}=view.stats
       assert.equal(work+built+retired,0,'cold return at '+z)
     }
   }
 }finally{view.dispose()}
})
