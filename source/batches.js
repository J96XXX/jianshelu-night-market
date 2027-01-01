import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// One repeatable, offline aggregate texture in metres for the new surfaces.
let grain
export function finish(){
 if(!grain){
   const data=new Uint8Array(256*256*4)
   let seed=4523
   for(let i=0;i<data.length;i+=4){
     seed=Math.imul(seed,1664525)+1013904223>>>0
     const n=seed>>>24,u=i/4%256,v=i>>10
     const c=198+(n%58)-(n<6?66:0)-10*Math.sin(u*.09817+Math.sin(v*.12272))
     data[i]=data[i+1]=data[i+2]=Math.min(255,c);data[i+3]=255
   }
   grain=new T.DataTexture(data,256,256)
   grain.wrapS=grain.wrapT=T.RepeatWrapping
   grain.generateMipmaps=true;grain.minFilter=T.LinearMipmapLinearFilter
   grain.magFilter=T.LinearFilter;grain.anisotropy=4;grain.needsUpdate=true
 }
 return new T.MeshStandardMaterial({vertexColors:true,map:grain,roughness:.77})
}
export function batch(){
 const parts=[]
 const color=new T.Color()
 function add(g,x,y,z,tint,rx=0,ry=0,rz=0){
   g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z)
   const rgb=new Float32Array(3*g.attributes.position.count)
   color.set(tint)
   for(let i=0;i<rgb.length;i+=3)color.toArray(rgb,i)
   g.setAttribute('color',new T.BufferAttribute(rgb,3))
   parts.push(g)
 }
 function box(x,y,z,w,h,d,c,rx,ry,rz){
   const g=new T.BoxGeometry(w,h,d)
   g.attributes.uv.array.forEach((v,i,a)=>{a[i]=v*(i%2?Math.max(h,d):Math.max(w,d))*.5})
   add(g,x,y,z,c,rx,ry,rz)
 }
 function merge(){
   const g=mergeGeometries(parts)
   for(const p of parts)p.dispose()
   parts.length=0
   return g
 }
 return {add,box,merge,get count(){return parts.reduce((n,g)=>n+g.index.count,0)}}
}
