import {Frustum,Matrix4,PerspectiveCamera} from 'three'
import {road} from './crossing.js'
import {bridgeX,island} from './island.js'
import {islandCamera} from './islandCameras.js'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

// Fixed input and fixed camera for comparisons. Only frame() is timed.
// This runner uses game_smoke's simulated renderer. No GPU or FPS estimate.
export function profile(sim,frame,scene){
 const {move,offshore,performanceStats:perf,world,state}=sim
 assert.deepEqual([world.doors.length,world.stalls.length,world.vendors.size],[61,75,58])
 const rows=[],shots=[],camera=new PerspectiveCamera(64,16/9,.06,220),f=new Frustum(),mat=new Matrix4()
 const sample=(section,x,z,a,shot)=>{
   move(x,z,a)
   const start=process.threadCpuUsage(),t=performance.now()
   frame(1000/60)
   const wall=performance.now()-t,spent=process.threadCpuUsage(start)
   const {ms,built,last,resident,visible,work,warmed,retired,queued}=offshore.stats
   assert.ok(built<=1)
   rows.push({section,x,z,cpu:(spent.user+spent.system)/1000,wall,ms,built,last,resident,visible,work,warmed,retired,queued})
   if(!shot)return
   camera.position.set(x,island.height(x,z)+2.6,z-5)
   camera.rotation.set(0,-a,0,'YXZ')
   camera.updateMatrixWorld()
   f.setFromProjectionMatrix(mat.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
   let calls=0,tris=0,plants=0,parts=0,instances=0,bytes=0
   const used=new Set()
   offshore.prepare?.(camera)
   offshore.root.updateMatrixWorld(true)
   offshore.root.traverse(o=>{
     if(!o.geometry)return
     if(!used.has(o.geometry)){
       used.add(o.geometry)
       for(const attr of [...Object.values(o.geometry.attributes),o.geometry.index])bytes+=attr?.array.byteLength||0
     }
     if(o.isInstancedMesh)bytes+=o.instanceMatrix.array.byteLength+(o.instanceColor?.array.byteLength||0)
     if(!o.visible||!o.parent.visible||o.frustumCulled&&!f.intersectsObject(o))return
     const g=o.geometry,n=o.isInstancedMesh?o.count:1,tri=n*Math.min(g.index?.count??g.attributes.position.count,g.drawRange.count)/3
     calls++;tris+=tri
     if(o.isInstancedMesh)instances+=n
     if(o.userData.plant!=null)plants+=tri
     if(o.parent.name.startsWith('facade-'))parts+=tri
   })
   shots.push({shot,calls,tris,plants,parts,instances,bytes})
 }
 for(let i=0;i<100;i++)frame(1000/60)
 for(let i=0;i<300;i++)sample('market',0,-107+i*.5,Math.PI)
 for(let i=-60;i<260;i++){const q=road(i*.5);sample('bend',q.x,q.z,q.a)}
 for(let i=0;i<90;i++)sample('port',bridgeX,78,Math.PI,i===89?'port':null)
 for(let z=79;z<=825;z++)sample(z>=790&&z<=816?'landing':'cross',bridgeX,z,Math.PI,[395,803,825].includes(z)?'z'+z:null)
 for(let x=176;x>=1;x--)sample('avenue',x,825,-Math.PI/2)
 for(let z=826;z<=1083;z++)sample('duval',1.4,z,Math.PI)
 for(const key of ['street','walk','cycle','arrival']){
   const q=islandCamera(key)
   for(let j=0;j<110;j++)sample('settle',q.x,q.z,q.a,j===109?key:null)
 }
 for(let z=825;z>=76;z--)sample(z>=790&&z<=816?'returnSeam':'return',bridgeX,z,0)
 for(let i=0;i<100;i++)sample('leave',0,30,0)
 assert.ok(offshore.root.children.every(o=>o.name.startsWith('bridge-')))
 const stats={}
 for(const group of ['total',...new Set(rows.map(r=>r.section))]){
   const v=rows.filter(r=>group==='total'||r.section===group),summary={n:v.length,mounts:v.reduce((s,x)=>s+x.built,0),resident:Math.max(...v.map(x=>x.resident))}
   for(const k of ['ms','cpu','wall']){
     const a=v.map(r=>r[k]).sort((a,b)=>a-b)
     summary[k]=[.5,.95,.99,1].map(p=>+a[Math.ceil(p*a.length)-1].toFixed(3))
     summary[k+'Over16']=a.filter(ms=>ms>1000/60).length
   }
   stats[group]=summary
 }
 console.log(JSON.stringify({stats,shots,perf}))
 writeFileSync(process.env.STREAM_OUT,JSON.stringify({stats,shots,perf,rows}))
}
