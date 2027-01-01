// Run with node bake_access.mjs after changing the two source meshes.
// Bake once, independent of render LOD. No scene graph or GPU reads in play.
import fs from 'node:fs'
import {arcadePath} from './arcadePath.js'
import {gzipSync} from 'node:zlib'
import {cityArchive} from './cityArchive.mjs'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {cargoShift,terrainSurface} from './portSurface.js'

const {abs,min,max,ceil,floor,round}=Math
const maps={}
const step=.18, shoulder=1.7
function tile(name,x0,z0,w,h,scale){
 const cols=w*scale,rows=h*scale,bytes=new Uint8Array(rows*cols)
 // Fill a projected triangle a strip at a time, including vertical walls.
 // Floor passes use cell centres, collision passes cover the entire cell.
 function triangle(a,b,c,paint,surface=false){
   const lo=max(0,floor((min(a.z,b.z,c.z)-z0)*scale))
   const hi=min(rows-1,floor((max(a.z,b.z,c.z)-z0)*scale))
   for(let j=lo;j<=hi;j++){
     let left=Infinity,right=-Infinity
     const start=z0+(j+(surface?.5:0))/scale,end=surface?start:start+1/scale
     const edge=(u,v)=>{
       if(u.z>v.z){const tmp=u;u=v;v=tmp}
       if(u.z>end||v.z<start)return
       const dx=v.x-u.x,dz=v.z-u.z
       const p=u.z>=start?u.x:u.x+dx*((start-u.z)/dz)
       const q=v.z<=end?v.x:u.x+dx*((end-u.z)/dz)
       left=min(left,p,q);right=max(right,p,q)
     }
     edge(a,b);edge(b,c);edge(c,a)
     let i=max(0,surface?ceil((left-x0)*scale-.5):floor((left-x0)*scale))
     const last=min(cols-1,floor((right-x0)*scale-(surface?.5:0)))
     for(;i<=last;i++){
       const k=j*cols+i
       if(surface)bytes[k]=max(bytes[k],paint)
       else if(bytes[k])bytes[k]|=paint
     }
   }
 }
 function clip(points,y,above){
   const cut=[]
   let p=points.at(-1)
   for(const q of points){
     if((p.y>y)!==(q.y>y)){
       const t=(y-p.y)/(q.y-p.y)
       cut.push({x:p.x+t*(q.x-p.x),z:p.z+t*(q.z-p.z),y})
     }
     if((q.y>y)===above)cut.push(q)
     p=q
   }
   return cut
 }
 function obstruction(a,b,c,ground){
   const bottom=ground+step,top=ground+shoulder
   const lo=min(a.y,b.y,c.y),hi=max(a.y,b.y,c.y)
   if(lo>=top||hi<=bottom)return
   let points=[a,b,c]
   if(lo<bottom)points=clip(points,bottom,true)
   if(hi>top)points=clip(points,top,false)
   const flag=hi>ground+1.35?128:64
   for(let i=2;i<points.length;i++)triangle(points[0],points[i-1],points[i],flag)
 }
 function save(){
   let blocked=0,supported=0
   for(const b of bytes){if(b)supported++;if(b>=64)blocked++}
   // Vertical differences preserve every height and obstruction bit.
   // Walk backwards to read the unmodified previous row.
   for(let i=bytes.length-1;i>=cols;i--)bytes[i]-=bytes[i-cols]
   const data=gzipSync(bytes,{level:9})
   maps[name]={x0,z0,cols,rows,scale,data:data.toString('base64')}
   console.log(name,'ground m²',round(supported/scale**2),'occupied m²',round(blocked/scale**2),'bytes',data.length)
 }
 return {bytes,cols,rows,triangle,obstruction,save}
}

async function street(){
 const {meta,read}=await cityArchive()
 const x0=-18,z0=-205,scale=32
 const {cols,rows,bytes,triangle,obstruction,save}=tile('street',x0,z0,36,272,scale)
 const a={},b={},c={}
 const path=arcadePath().geometry
 const point=i=>({x:path.attributes.position.getX(i),y:path.attributes.position.getY(i),z:path.attributes.position.getZ(i)})
 for(let i=0;i<path.index.count;i+=3){
   const [l,m,n]=[0,1,2].map(j=>point(path.index.getX(i+j)))
   if(abs(l.y-.137)<.001&&abs(m.y-l.y)<.001&&abs(n.y-l.y)<.001)triangle(l,m,n,35,true)
   else if(max(l.y,m.y,n.y)>.32)obstruction(l,m,n,.137)
 }
 for(const floorPass of [true,false]){
   for(const {attrs,origin,unit,kind,bike} of meta.chunks){
     if(bike>=0||kind==='shadow'||kind==='leaf')continue
     const pos=read(Int16Array,attrs[0]),idx=read(pos.length<196608?Uint16Array:Uint32Array,attrs[4])
     const point=(v,i)=>{
       v.x=origin[0]+unit[0]*pos[i*3];v.y=origin[1]+unit[1]*pos[i*3+1];v.z=origin[2]+unit[2]*pos[i*3+2]
     }
     for(let j=0;j<idx.length;j+=3){
       point(a,idx[j]);point(b,idx[j+1]);point(c,idx[j+2])
       const lo=min(a.y,b.y,c.y),hi=max(a.y,b.y,c.y)
       if(floorPass){
         if(lo<-.025||hi>.23||hi-lo>.004)continue
         const area=(b.z-a.z)*(c.x-a.x)-(b.x-a.x)*(c.z-a.z)
         if(area>1.5)triangle(a,b,c,round(hi*200)+8,true)
       }else if(hi>.15&&lo<1.94){
         const i=floor(((a.x+b.x+c.x)/3-x0)*scale),j=floor(((a.z+b.z+c.z)/3-z0)*scale)
         const code=i>=0&&i<cols&&j>=0&&j<rows?bytes[j*cols+i]&63:0
         obstruction(a,b,c,code?(code-8)/200:0)
       }
     }
   }
   if(floorPass){
     // Close only sub-cell seams where separate pavement slabs abut.
     for(let i=cols;i<bytes.length-cols;i++)if(!bytes[i]){
       if(bytes[i-1]&&bytes[i+1])bytes[i]=min(bytes[i-1],bytes[i+1])
       else if(bytes[i-cols]&&bytes[i+cols])bytes[i]=min(bytes[i-cols],bytes[i+cols])
     }
   }
 }
 save()
}
async function port(){
 const {terrain}=JSON.parse(fs.readFileSync('../resources/port/collision.json'))
 const samples=[]
 for(let i=0;i<terrain.length;i+=3){
   const x=round((terrain[i]+70)/2.5),z=round((terrain[i+2]+70)/2.5)
   samples[x+57*z]=round(terrain[i+1]*1000)
 }
 const floorY=terrainSurface(samples)
 const x0=-70,z0=-70,scale=16
 const {cols,rows,bytes,obstruction,save}=tile('port',x0,z0,140,123,scale)
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
   const y=floorY(x0+(i+.5)/scale,z0+(j+.5)/scale)
   if(Number.isFinite(y))bytes[j*cols+i]=1
 }
 const glb=fs.readFileSync('../resources/port/harbor.glb')
 const {scene}=await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.length),'')
 scene.updateMatrixWorld(true)
 scene.traverse(o=>{
   if(!o.isMesh||! /^(Build|Detail|Facade|Rock)/.test(o.name))return
   const g=o.geometry.clone().applyMatrix4(o.matrixWorld)
   const p=g.attributes.position,ids=g.index.array
   const detail=o.name.startsWith('Detail')
   const points=Array.from({length:p.count},(_,i)=>{
     const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
     return {x,y,z:detail?z+cargoShift(x,z):z}
   })
   for(let i=0;i<ids.length;i+=3){
     const a=points[ids[i]],b=points[ids[i+1]],c=points[ids[i+2]]
     const x=(a.x+b.x+c.x)/3,z=(a.z+b.z+c.z)/3
     const ground=floorY(x,z)
     if(!Number.isFinite(ground))continue
     // Top and fascia of the concrete quay, including the step down to timber.
     if(z>=-1.31&&z<=.101&&max(a.y,b.y,c.y)<=1.901)continue
     obstruction(a,b,c,ground)
   }
 })
 save()
}
await street()
await port()
fs.writeFileSync('passageData.js','// Generated by node bake_access.mjs from city2.gz and harbor.glb.\nexport default '+JSON.stringify(maps)+'\n')
