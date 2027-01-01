import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {Worker as Thread} from 'node:worker_threads'
import {resolveObjectURL} from 'node:buffer'
import {setTimeout as delay} from 'node:timers/promises'
import {Scene,Vector3,PerspectiveCamera,Frustum,Matrix4} from 'three'
import {islandCover,data,island,shops,npcs,stores,shopNear,landing,portalAt,spawn,section,bridgeEnd} from './island.js'
import {crossingTurn} from './islandRadar.js'
import {createIslandView} from './islandView.js'
import {menuFor} from './goods.js'
import {harborWater} from './sea.js'
import {gunzipSync} from 'node:zlib'
import archive from './islandDatabase.js'
import workerCode from './islandWorkerCode.js'

test('ODbL source archive, building clearance, shop facing and distinct tasting IDs',()=>{
 const raw=fs.readFileSync('../maps-expansion/map-data.json')
 assert.deepEqual(gunzipSync(Buffer.from(archive,'base64')),raw)
 assert.equal(data.buildings.length,414)
 assert.equal(new Set(data.roads.filter(q=>q.src!=null).map(q=>q.src)).size,48)
 assert.deepEqual([shops.length,npcs.length],[58,44])
 for(const b of data.buildings){
   const [x,z]=b.p[0]
   assert.ok(island.wall(176.5+x,1043+z,.2))
 }
 for(const p of stores){
   assert.equal(p.id,undefined)
   const ray={origin:{...p,y:p.y+1.4},direction:{x:Math.sin(p.a),y:0,z:-Math.cos(p.a)}}
   assert.ok(islandCover(ray,4)<3)
   assert.equal(island.wall(p.x,p.z),false)
   assert.equal(shopNear(p,p.a,()=>true),p)
   assert.notEqual(shopNear(p,p.a+Math.PI,()=>true),p)
   assert.equal(shopNear(p,p.a,()=>false),undefined)
   assert.ok(menuFor(p).length>1)
 }
 const html=fs.readFileSync('index.html','utf8')
 assert.equal(html.match(/© OpenStreetMap contributors/g).length,2)
 assert.match(html,/opendatacommons.org\/licenses\/odbl\/1-0\//)
})

test('spawn alternatives check bodies and vehicles without chaining portals',()=>{
 const free={free:()=>true},world={blocked:()=>false,fits:(v,x,z)=>z!==825}
 assert.equal(landing(world,free,'arrival',null).z,825)
 const alt=landing(world,free,'arrival',{car:true})
 assert.ok(alt.z!==825&&!portalAt(alt))
 assert.equal(landing(world,{free:()=>false},'arrival',{car:true}),undefined)
 assert.equal(landing(world,free,'approach',null).a,0)
 assert.equal(crossingTurn(spawn('approach'),spawn('town')).z,855.45)
 assert.equal(crossingTurn(spawn('town'),spawn('approach')).x,2.1)
 assert.ok(crossingTurn(spawn('return'),spawn('approach')).z<83)
 assert.ok(section(83).y>1.9)
})

test('one continuous sea keeps both fishing patches, wave phase, and restored offset',()=>{
 const u={surfaceDetail:{value:1}}
 const mesh=harborWater(u)
 mesh.position.set(166,0,83)
 const orig=mesh.geometry
 mesh.userData.updateGrid({x:458.5,z:1148})
 assert.notEqual(mesh.geometry,orig)
 assert.equal(mesh.material.uniforms.gridOffset.value.y,1065)
 mesh.geometry.computeBoundingBox()
 assert.ok(mesh.geometry.boundingBox.containsPoint(new Vector3(0,0,12)))
 mesh.userData.updateGrid({x:176.5,z:89})
 assert.equal(mesh.geometry,orig)
 assert.equal(mesh.material.uniforms.gridOffset.value.length(),0)
})

// Run the exact browser worker bytecode with transferable buffers in Node.
class TestWorker{
 constructor(url){
   const blob=resolveObjectURL(url)
   assert.ok(blob)
   this.queue=[]
   this.started=blob.text().then(source=>{
     assert.equal(source,gunzipSync(Buffer.from(workerCode,'base64')).toString())
     this.thread=new Thread(`const {parentPort}=require('node:worker_threads')
       globalThis.self=globalThis;self.postMessage=(p,t)=>parentPort.postMessage(p,t);
       ${source}
       parentPort.on('message',data=>self.onmessage({data}))`,{eval:true})
     this.thread.on('message',data=>this.onmessage({data}))
     this.thread.on('error',e=>{throw e})
     for(const job of this.queue)this.thread.postMessage(job)
   })
 }
 postMessage(job){if(this.thread)this.thread.postMessage(job);else this.queue.push(job)}
 terminate(){this.started.then(()=>this.thread.terminate())}
}
function count(root,camera){
 const pv=new Matrix4()
 root.updateMatrixWorld(true)
 camera.updateMatrixWorld()
 const f=new Frustum().setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
 let draws=0,tris=0
 root.traverseVisible(o=>{
   if(!o.isMesh||!f.intersectsObject(o))return
   draws++
   tris+=(o.geometry.index.count/3)*(o.isInstancedMesh?o.count:1)
 })
 return {draws,tris}
}
const peak=a=>Math.max(...a).toFixed(3)
test('one real worker, bounded streaming across both ends, LOD and unloading',async()=>{
 globalThis.Worker=TestWorker
 const camera=new PerspectiveCamera(64,16/9,.06,220)
 const view=createIslandView({scene:new Scene(),uniforms:{},compact:true})
 const {root,stats}=view
 const wall=[],cross=[],mount=[],shots=[]
 let arrival,ground,maxNodes=0,worst={}
 const tick=p=>{
   view.update(p)
   assert.ok(stats.worker&&stats.built<=1)
   wall.push(stats.ms)
   if(stats.ms>(worst.ms||0))worst={z:p.z,tile:stats.last,ms:+stats.ms.toFixed(3)}
   if(stats.built)mount.push(stats.ms)
   if(p.z>=790&&p.z<=816){cross.push(stats.ms);assert.equal(stats.built,0,p.z+' '+stats.last)}
   maxNodes=Math.max(maxNodes,stats.resident)
   if(!ground&&root.getObjectByName('ground'))ground=p.z
   if(!arrival&&root.getObjectByName('block-0:-240'))arrival=p.z
 }
 try{
   for(let n=0;n<1500&&!root.getObjectByName('bridge-240');n++){tick({x:176.5,z:76});await delay(3)}
   assert.ok(root.getObjectByName('bridge-0'))
   for(let i=0;i<=750;i++){
     const p={x:176.5,z:76+i}
     tick(p)
     if([83,395,803,825].includes(p.z)){
       camera.position.set(p.x,island.height(p.x,p.z)+2.6,p.z-5)
       camera.rotation.y=Math.PI
       shots.push({z:p.z,...count(root,camera)})
     }
     await delay(3)
   }
   assert.ok(ground<620&&arrival<740,JSON.stringify({ground,arrival}))
   assert.ok(root.getObjectByName('ground')?.visible)
   assert.ok(!root.getObjectByName('bridge-0'))
   for(let n=0;n<180;n++){tick(spawn('town'));await delay(3)}
   camera.position.set(1.2,4.4,1046)
   shots.push({z:1051,...count(root,camera)})
   assert.ok(maxNodes<70)
   for(let n=0;n<110;n++){tick(spawn('approach'));await delay(2)}
   assert.ok(root.children.every(c=>c.name.startsWith('bridge-')))
   console.log('worker CPU ms',JSON.stringify({worst,ground,arrival,maxNodes,frames:wall.length,mounts:mount.length,
     peak:peak(wall),p99:wall.sort((a,b)=>a-b)[Math.floor(wall.length*.99)].toFixed(3),
     switchPeak:peak(cross),shots}))
 }finally{view.dispose();delete globalThis.Worker}
 assert.equal(root.children.length,0)
})
