import * as T from 'three'
import {materialDetail} from './surfaceMaps.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {repeatMap,tileNoise} from './personSurface.js'

// One identifier per vertex before merging. A triangle always belongs to one
// surface, even when a hand and the bag it carries share one draw call.
export const S=Object.freeze({
 cloth:0,denim:1,pack:2,shoe:3,sole:4,skin:5,hair:6,helmet:7,
 metal:8,paper:9,plastic:10,grip:11
})

let weave
function threads(){
 if(weave)return weave
 const size=128,bytes=new Uint8Array(size*size*4),grain=tileNoise(size,size,1357)
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=(y*size+x)*4,a=x*Math.PI/2,b=y*Math.PI/2
  const speck=(grain(x/size,y/size)-.5)*40
  bytes[i]=128+62*Math.sin(a+.7*Math.cos(b))+30*Math.sin(b)+speck
  bytes[i+1]=128+71*Math.cos(a+b)+23*Math.sin(a)*Math.sin(b)+speck
  bytes[i+2]=101+((x%16===0||y%16===0)?85:0)+40*Math.cos(a)*Math.cos(b)+speck
  bytes[i+3]=128+58*Math.cos(b)+2.5*speck
 }
 return weave=repeatMap(bytes,size)
}

export const apparel=new T.MeshStandardMaterial({vertexColors:true,roughness:.78,side:T.DoubleSide})
apparel.onBeforeCompile=shader=>{
 shader.uniforms.clothDetail=materialDetail
  shader.uniforms.threadMap={value:threads()}
 shader.vertexShader='attribute float surfaceKind; varying vec4 vGarment;\n'+shader.vertexShader
  .replace('#include <begin_vertex>',`#include <begin_vertex>
    vGarment=vec4(position,surfaceKind);`)
 shader.fragmentShader='varying vec4 vGarment; uniform sampler2D threadMap; uniform float clothDetail;\n'+shader.fragmentShader
  .replace('#include <metalnessmap_fragment>',`
   #include <metalnessmap_fragment>
   vec3 p=vGarment.xyz;
   float kind=floor(vGarment.w+.5);
   if(kind<=${S.shoe}.0){
     // Coordinates belong to the rigid limb, before pose or world transforms.
     vec2 uv=vec2(p.x+.81*p.z,p.y+.19*p.z);
     vec3 thread=clothDetail>.5?texture2D(threadMap,uv*4.8).rgb:vec3(.5);
     bool canvas=kind==${S.pack}.0;
     float yarn=(canvas?thread.b:(kind==${S.denim}.0?thread.g:thread.r))-.5;
     float fold=sin(uv.y*84.+sin(uv.x*36.)*1.7)*cos(uv.x*22.);
     diffuseColor.rgb*=1.+yarn*.35+fold*(canvas?.028:.065);
     roughnessFactor=(canvas ? .68 : (kind==${S.shoe}.0 ? .59 : .84))-.16*yarn;
   }else if(kind==${S.skin}.0){
     roughnessFactor=.63;
   }else if(kind==${S.sole}.0){
     roughnessFactor=.92;
   }else if(kind==${S.hair}.0){
     roughnessFactor=.56;
   }else if(kind==${S.helmet}.0){
     roughnessFactor=.25;
     metalnessFactor=.085;
   }else if(kind==${S.metal}.0){
     roughnessFactor=.31;
     metalnessFactor=.74;
   }else if(kind==${S.paper}.0){
     float fiber=clothDetail>.5?texture2D(threadMap,p.yx*vec2(3.,6.)+p.zy*2.).a:.5;
     diffuseColor.rgb*=.93+.14*fiber;
     roughnessFactor=.88;
   }else if(kind==${S.plastic}.0){
     float line=clothDetail>.5?texture2D(threadMap,vec2(p.x+p.z,p.y)*3.).a-.5:0.;
     roughnessFactor=.39+.12*line;
     diffuseColor.rgb*=1.+.07*line;
   }else if(kind==${S.grip}.0){
     float rib=clothDetail>.5?texture2D(threadMap,vec2(p.x+p.y,p.z)*7.).a-.5:0.;
     diffuseColor.rgb*=1.+.49*rib;
     roughnessFactor=.77+.15*rib;
   }
  `)
}

// Retain primitive indices when merging. Keep vertex colours linear.
export function panel(g,hex,kind){
 g.deleteAttribute('uv')
 const n=g.attributes.position.count,c=new T.Color(hex),rgb=new Float32Array(n*3)
 for(let i=0;i<n;i++)c.toArray(rgb,i*3)
 g.setAttribute('color',new T.BufferAttribute(rgb,3))
 if(kind!=null)g.setAttribute('surfaceKind',new T.BufferAttribute(new Uint8Array(n).fill(kind),1))
 return g
}

// Bent peak, contrasting binding and radial crown seams. All in head space.
const caps=new Map()
export function makeCap(hex,uniform=false){
 const key=hex+':'+uniform
 if(!caps.has(key)){
  const parts=[],rim=uniform?0xb4b8ab:new T.Color(hex).multiplyScalar(1.55)
  const crown=new T.SphereGeometry(1,16,7,0,Math.PI*2,0,Math.PI*.52)
  parts.push(panel(crown.scale(.121,.115,.135).translate(0,.198,.002),hex,S.cloth))
  const band=new T.CylinderGeometry(1,1,.016,16,1,true)
  parts.push(panel(band.scale(.122,1,.136).translate(0,.198,.002),rim,S.pack))
  const button=new T.SphereGeometry(.009,7,4).scale(1,.6,1).translate(0,.314,.002)
  parts.push(panel(button,hex,S.cloth))
  const peak=new T.CylinderGeometry(1,1,.009,24).scale(.11,1,.079).translate(0,.203,-.103)
  const v=peak.attributes.position
  for(let i=0;i<v.count;i++){
   const x=v.getX(i),z=v.getZ(i)
   v.setY(i,v.getY(i)-1.32*x*x+.097*(z+.103))
  }
  peak.computeVertexNormals()
  parts.push(panel(peak,uniform?0x172032:hex,uniform?S.plastic:S.pack))
  const edge=[]
  for(let i=0;i<=12;i++){
   const a=(i/12-.5)*Math.PI,x=.106*Math.sin(a),z=-.103-.075*Math.cos(a)
   edge.push(new T.Vector3(x,.2076-1.32*x*x+.097*(z+.103),z))
  }
  parts.push(panel(new T.TubeGeometry(new T.CatmullRomCurve3(edge),14,.0015,3),rim,S.cloth))
  for(let k=0;k<6;k++){
   const arc=[],a=k*Math.PI/3
   for(let i=0;i<=6;i++){
    const b=i*Math.PI/12
    arc.push(new T.Vector3(.121*Math.sin(b)*Math.cos(a),.198+.115*Math.cos(b),.002+.135*Math.sin(b)*Math.sin(a)))
   }
   parts.push(panel(new T.TubeGeometry(new T.CatmullRomCurve3(arc),6,.0015,3),rim,S.cloth))
  }
  if(uniform)parts.push(panel(new T.CylinderGeometry(.013,.012,.004,6).rotateX(Math.PI/2).translate(0,.222,-.13),0xe0c47b,S.metal))
  caps.set(key,mergeGeometries(parts))
 }
 const cap=new T.Mesh(caps.get(key),apparel)
 cap.name='stitched_cap'
 return cap
}

// Paper side gussets crease inwards. Keep top, base and handle anchors fixed.
export function paperBag(w,h,d){
 const g=new T.BoxGeometry(w,h,d,4,5,4),p=g.attributes.position
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
  const lift=.5+y/h,crease=Math.max(0,1-2*Math.abs(z)/d)
  p.setX(i,x*(1-.24*crease*lift))
  p.setZ(i,z*(1-.028*lift*(1-lift)*(1-2*Math.abs(x)/w)))
 }
 g.computeVertexNormals()
 return g
}
