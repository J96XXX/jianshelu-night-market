import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// The last west shop and the curved arcade have a shared overhang but no
// upward-facing paving between their slabs. The collision bake reads this mesh.
export function arcadePath(){
 const parts=[]
 function block(x,y,z,w,h,d,hex){
   const g=new T.BoxGeometry(w,h,d).translate(x,y,z)
   const c=new T.Color(hex),rgb=new Float32Array(g.attributes.position.count*3)
   for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,3*i)
   parts.push(g.setAttribute('color',new T.BufferAttribute(rgb,3)))
 }
 block(-9.29,.058,-166,3.8,.158,4.014,0x505458)
 for(let j=0;j<8;j++){
   for(let k=0;k<6;k++){
     const shade=[0x797672,0x777572,0x807d79,0x7d7b74][(j*19+k*7+j*k)%4]
     block(-7.69-k*.6,.139,-164.25-j*.5,.589,.008,.488,shade)
   }
 }
 // A drainage grate and a slim handrail mark the unsupported outer edge.
 block(-11.09,.142,-166,.19,.015,4,0x292e33)
 for(let i=0;i<52;i++)block(-11.09,.152,-164.04-i*.077,.18,.009,.02,0x62676b)
 for(let i=0;i<5;i++)block(-11.15,.62,-164.05-i*.975,.056,.98,.056,0x343f45)
 for(const y of [.5,.79,1.1])block(-11.15,y,-166,.055,.045,3.98,0x889291)
 const mesh=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,roughness:.73}))
 mesh.name='西侧骑楼转角通道'
 return mesh
}
