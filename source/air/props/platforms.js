import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Service floats outside the fishing corridor. The deck clears the largest
// swell. Its rendered triangles are the support surface, including the ends.
export function platforms(){
 const pieces=[]
 function add(g,x,y,z,color){
   const c=new T.Color(color),a=new Float32Array(3*g.attributes.position.count)
   for(let i=0;i<a.length;i+=3)c.toArray(a,i)
   g.setAttribute('color',new T.BufferAttribute(a,3))
   pieces.push(g.translate(x,y,z))
 }
 for(const [x,z] of [[116,316],[256,616]]){
   const box=(u,y,v,w,h,d,c)=>add(new T.BoxGeometry(w,h,d),x+u,y,z+v,c)
   box(0,2.18,0,16,.68,20,0x375369)
   for(const s of [-1,1]){
     box(s*5,.42,0,2.9,3,19,0x1b344c)
     box(s*7.62,2.54,0,.32,.06,20,0xf89c2c)
     box(0,2.54,s*9.62,15,.06,.32,0xf89c2c)
     for(const k of [-1,1]){
       box(s*7.76,2.92,k*9.75,.42,.9,.42,0x213649)
       box(s*7.76,3.45,k*9.75,.46,.21,.46,0x55fafa)
     }
   }
   add(new T.RingGeometry(5,5.18,48).rotateX(-Math.PI/2),x,2.54,z,0x81f6ff)
   for(const s of [-1,1])box(s*1.52,2.53,0,.54,.04,5,0xf2f5f0)
   box(0,2.53,0,2.52,.04,.5,0xf2f5f0)
 }
 const mesh=new T.Mesh(mergeGeometries(pieces),new T.MeshStandardMaterial({vertexColors:true,roughness:.65}))
 mesh.name='海峡 · 检修平台'
 return mesh
}
