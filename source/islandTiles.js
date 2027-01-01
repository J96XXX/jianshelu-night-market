import {Vector3,Vector2,ShapeUtils,Color,BufferGeometry,Float32BufferAttribute} from 'three'
import {painter,hardwood,farPalm,farTree} from './islandDraw.js'
import {architecture,K} from './islandArchitecture.js'
import {tileBuffer} from './tileBuffer.js'
import {marinaSteps} from './islandZones.js'
import {beachSteps} from './islandBeach.js'
import {palm,groundSteps,crossingSteps,dune} from './islandLandscape.js'

const kit=painter({Vector3,Vector2,ShapeUtils,Color,BufferGeometry,Float32BufferAttribute})
const {batch,rgb}=kit
const quad=[[0,0],[1,0],[1,1],[0,1]]
// One key and two local coordinates per vertex, including custom panels.
// Unlabelled geometry (including the imported pipe shapes) defaults to 0.
function surfaces(){
 const raw=batch(),attrs=[]
 function face(p,c,kind=0,coords=quad){
   if(kind){
     while(attrs.length<raw.count*3)attrs.push(0)
     for(let i=0;i<p.length;i++)attrs.push(kind,...(coords[i]||quad[0]))
   }
   raw.face(p,c)
 }
 return {...raw,face,
   flat(poly,y,c,k){for(const tri of raw.triangles(poly))face(tri.map(([x,z])=>[x,y,z]),c,k,tri)},
   geo(){
     const g=raw.geo()
     if(g){
       while(attrs.length<raw.count*3)attrs.push(0)
       g.setAttribute('finish',new Float32BufferAttribute(attrs,3))
     }
     return g
   }}
}
export function plant(k){
 const g=surfaces()
 ;[palm,hardwood,farPalm,farTree][k](g)
 const geo=g.geo()
 if(!k){
   const {finish,position}=geo.attributes
   for(let i=0;i<finish.count;i++)if(!finish.getX(i)&&position.getY(i)<7.8)finish.setX(i,K.bark)
 }
 return geo
}
export function packMesh(mesh){
 if(!mesh)return null
 mesh.computeBoundingSphere()
 const {position,color,normal,finish}=mesh.attributes
 return {position:position.array,color:color.array,normal:normal.array,index:mesh.index.array,finish:finish?.array,
   center:mesh.boundingSphere.center.toArray(),radius:mesh.boundingSphere.radius}
}
// Compute transforms and conservative bounds off the render thread. No
// object-per-box structured clone, and no scan through all matrices on mount.
function* transforms(rows){
 const count=rows.length
 const matrix=new Float32Array(count*16),color=new Float32Array(count*3)
 let a=Infinity,b=Infinity,c=Infinity,u=-Infinity,v=-Infinity,w=-Infinity
 for(let i=0;i<count;i++){
   const [x,y,z,s,h,t,ink,angle]=rows[i],cos=Math.cos(angle),sin=Math.sin(angle)
   if(i&&i%192===0)yield
   const k=16*i
   matrix[k]=s*cos;matrix[k+2]=-s*sin;matrix[k+5]=h
   matrix[k+8]=t*sin;matrix[k+10]=t*cos
   matrix[k+12]=x;matrix[k+13]=y;matrix[k+14]=z;matrix[k+15]=1
   rgb(ink).toArray(color,3*i)
   const r=.5*Math.hypot(s,t)
   a=Math.min(a,x-r);b=Math.min(b,y-h/2);c=Math.min(c,z-r)
   u=Math.max(u,x+r);v=Math.max(v,y+h/2);w=Math.max(w,z+r)
 }
 return {count,matrix,color,center:count?[(a+u)/2,(b+v)/2,(c+w)/2]:[0,0,0],radius:count?.5*Math.hypot(a-u,b-v,c-w):0}
}
// Geometry computation has no scene, material or DOM dependencies.
// Drain the same generator in a worker, or resume it against a small
// main-thread budget if Blob workers are blocked or a worker stops.
export function* tileSteps(data,{name,ids,dunes=[]}){
 const g=tileBuffer(kit,true),l=tileBuffer(kit,false)
 if(name.startsWith('bridge-'))yield* crossingSteps(g,l,data,Number(name.slice(7)))
 else if(name==='ground')yield* groundSteps(data,g)
 else if(name.startsWith('beach-'))yield* beachSteps(g,data,Number(name.slice(6)))
 else if(name==='waterfront'||name.startsWith('marina-'))yield* marinaSteps(g,l,data,name)
 else for(const i of ids){
   architecture(g,l,data.buildings[i],i,data.level,name.startsWith('facade-'),data)
   yield
 }
 for(const site of dunes){dune(g,data.level,site);yield}
 const surface=yield* g.pack(),light=yield* l.pack()
 const boxes=yield* transforms(g.boxes),bulbs=yield* transforms(l.boxes)
 return {surface,light,boxes,bulbs,labels:g.labels}
}
export function buildTile(data,job){
 const it=tileSteps(data,job)
 let result
 do result=it.next();while(!result.done)
 return result.value
}
