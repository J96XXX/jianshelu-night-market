// From work/game: node stream_probe.mjs result.json
// Real bundled Worker, transfers and Three.js camera. No raster or simulated
// frame pacing in the measured span. Sleep outside the timer to let jobs run.
import assert from 'node:assert/strict'
import {Worker as Thread} from 'node:worker_threads'
import {resolveObjectURL} from 'node:buffer'
import {setTimeout as pause} from 'node:timers/promises'
import {writeFileSync} from 'node:fs'
import {PerspectiveCamera,Scene} from 'three'
import {createIslandView} from './islandView.js'
import {island,bridgeX,spawn} from './island.js'
import {islandCamera} from './islandCameras.js'

class LocalWorker {
 constructor(url){
   const blob=resolveObjectURL(url)
   this.start=blob.text().then(source=>{
     this.thread=new Thread(`const {parentPort}=require('node:worker_threads')
globalThis.self=globalThis;self.postMessage=(packet,transfer)=>parentPort.postMessage(packet,transfer);
${source}
parentPort.on('message',data=>self.onmessage({data}))`,{eval:true})
     this.thread.on('message',data=>this.onmessage?.({data}))
   })
 }
 postMessage(job){this.start.then(()=>this.thread.postMessage(job))}
 terminate(){this.start.then(()=>this.thread.terminate())}
}
const origin=globalThis.Worker
const round=n=>+n.toFixed(4)
async function run(compact,worker){
 globalThis.Worker=worker?LocalWorker:undefined
 const view=createIslandView({scene:new Scene(),uniforms:{},compact})
 const camera=new PerspectiveCamera(64,16/9,.06,220)
 const samples=[]
 async function tick(region,q,target){
   const {x,z,a}=q
   camera.position.set(x,island.height(x,z)+2.6,z)
   camera.rotation.set(0,-a,0,'YXZ')
   camera.updateMatrixWorld()
   const cpu=process.threadCpuUsage(),start=performance.now()
   const ready=view.update(q,target,compact?1.6:2.2,region==='preload')
   view.prepare(camera)
   const combined=performance.now()-start,spent=process.threadCpuUsage(cpu)
   const {ms,last,built,retired,resident,plantDraws=0,work,queued}=view.stats
   assert.equal(view.stats.worker,worker)
   assert.ok(built<=1&&retired<=1&&queued<=1&&work<=96&&plantDraws<=4)
   samples.push({region,x,z,built,last,resident,retired,plantDraws,work,queued,
     stream:round(ms),combined:round(combined),cpu:(spent.user+spent.system)/1000})
   if(worker)await pause(3)
   return ready
 }
 async function settle(region,q,target=q){
   for(let i=0;i<400;i++){
     if(await tick(region,q,target)&&(region==='preload'||!view.stats.queued))return
   }
   throw Error(region+' never settled')
 }
 const port=spawn('approach'),arrival=spawn('arrival')
 try{
   await settle('port',port)
   for(const dir of [1,-1]){
     const label=dir===1?'out':'back'
     for(let i=0;i<=750;i++){
       const z=dir===1?76+i:826-i
       await tick(label+(z>=790&&z<=816?'Island':z>=83&&z<=101?'Port':'Road'),{x:bridgeX,z,a:dir===1?Math.PI:0})
       if(z>=790&&z<=816){
         assert.ok(view.root.getObjectByName('ground')?.visible)
         assert.ok(view.root.getObjectByName('bridge-640')?.visible)
       }
     }
     if(dir===1){
       await settle('arrival',arrival)
       for(const name of ['street','cycle','walk'])await settle(name,islandCamera(name))
       await settle('arrival',arrival)
     }
   }
   for(let i=0;i<80;i++)await tick('drain',port)
   assert.ok(view.root.children.every(c=>c.name.startsWith('bridge-')))
   await settle('preload',port,arrival)
   assert.equal(view.root.getObjectByName('ground')?.visible,false)
   assert.equal(view.stats.built+view.stats.retired+view.stats.work,0)
   view.show(arrival)
   assert.equal(view.root.getObjectByName('ground')?.visible,true)
   for(let n=0;n<3;n++){
     await tick('commit',arrival)
     assert.equal(view.stats.built+view.stats.retired+view.stats.work,0)
   }
 }finally{view.dispose()}
 const summary={}
 for(const key of ['all','outIsland','backIsland','outPort','backPort','preload','commit']){
   const rows=samples.filter(s=>key==='all'||s.region===key)
   const stat={n:rows.length,mounts:rows.reduce((sum,s)=>sum+s.built,0),maxTrees:Math.max(...rows.map(s=>s.plantDraws)),resident:Math.max(...rows.map(s=>s.resident))}
   for(const metric of ['stream','combined','cpu']){
     const a=rows.map(s=>s[metric]).sort((a,b)=>a-b)
     stat[metric]=[.5,.95,.99,1].map(p=>a[Math.ceil(a.length*p)-1])
     stat[metric+'Over16']=a.filter(t=>t>1000/60).length
   }
   summary[key]=stat
 }
 for(const region of ['outIsland','backIsland','outPort','backPort','commit']){
   const blocked=samples.filter(r=>r.region===region&&(r.built||r.work||r.retired))
   assert.deepEqual(blocked,[],region+' background work '+JSON.stringify(blocked.slice(0,2)))
 }
 return {compact,worker,summary,samples}
}
const results=[]
try{
 for(const compact of [true,false])for(const worker of [true,false]){
   const result=await run(compact,worker)
   results.push(result)
   const {all,outIsland,backIsland,outPort,backPort}=result.summary
   console.log({compact,worker,all,seams:[outIsland,backIsland,outPort,backPort].map(s=>[s.n,s.mounts,s.combined.at(-1)])})
 }
 writeFileSync(process.argv[2],JSON.stringify(results))
}finally{
 if(origin)globalThis.Worker=origin
 else delete globalThis.Worker
}
