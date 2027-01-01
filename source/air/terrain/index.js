import * as T from 'three'
import {clearance} from './clearance.js'
import {horizons,rockVertex,rockFragment} from './rock.js'
import {seam,offsetX,offsetZ} from '../../crossing.js'

const {lerp:mix,smoothstep:smooth}=T.MathUtils
const {abs,min,max,hypot,floor}=Math
const east=offsetX+70,back=offsetZ-70
function hash(i,j){
 let k=Math.imul(i,374761393)+Math.imul(j,668265263)|0
 k=Math.imul(k^k>>>13,1274126177)
 return ((k^k>>>16)>>>0)/4294967296
}
function noise(x,z){
 const i=floor(x),j=floor(z),u=smooth(x-i,0,1),v=smooth(z-j,0,1)
 return mix(mix(hash(i,j),hash(i+1,j),u),mix(hash(i,j+1),hash(i+1,j+1),u),v)
}

// A folded north-south spine, subsidiary spurs and a lower western range.
// Warp the ridges before carving ravines so the two sides do not mirror.
function relief(x,z){
 const warp=noise(x*.019,z*.017)-.5
 let u=x+warp*26,v=z+19*noise(z*.024,x*.013)
 const spine=abs(u-65-14*Math.sin(v*.041)-.09*v)
 const west=abs(u+102-21*Math.sin(.026*v))
 const spur=abs(v+74-.46*(u-90))
 const ridge=max(0,1-spine/65, .78-west/98,.91-spur/74-abs(u-141)/236,
   .87-hypot((u-194)*.64,v+175)/126,.95-hypot(u*.7,v+260)/110)
 let rock=0,weight=.53
 u*=.026;v*=.016
 for(let n=0;n<5;n++){
   const crease=1-abs(2*noise(u,v)-1)
   rock+=weight*crease*crease
   weight*=.53
   const a=1.79*u-1.04*v
   v=1.04*u+1.79*v+14;u=a+29
 }
 const rise=ridge*(37+55*rock)+7*rock+6*warp
 // Return to the sea along an irregular headland outside the built map.
 const edge=min(x+172,317-x,z+355,106-z-.12*abs(x-25))+warp*39
 return mix(-6,4+rise,smooth(edge,0,53))
}

// The imported landscape owns these three adjoining rectangles. Sample
// its actual edge at every boundary knot, including the 2.5 m port lattice.
function surface(x,z,height){
 const h=relief(x,z)
 const street=max(abs(x)-16,-205-z,z-64)
 let y=mix(-.18,h,smooth(street,0,x>0?43:64))
 const dockX=T.MathUtils.clamp(x,seam,east),dockZ=T.MathUtils.clamp(z,back,offsetZ)
 const portGap=hypot(dockX-x,dockZ-z)
 if(portGap<28){
   const lip=height(dockX,dockZ)-.012
   const end=mix(lip,-3,smooth(z,offsetZ,offsetZ+5))
   y=mix(end,y,smooth(portGap,0,28))
 }
 // The road itself is never raised. Only the bank behind it grows into
 // the foothills. Keep the street entrance clear right up to the bend.
 const cx=T.MathUtils.clamp(x,18,seam),cz=T.MathUtils.clamp(z,34,64)
 const bx=T.MathUtils.clamp(x,-24,seam),bz=T.MathUtils.clamp(z,64,102)
 const d1=hypot(cx-x,cz-z),d2=hypot(bx-x,bz-z)
 const gap=min(d1,d2)
 if(gap<20&&x<seam){
   const edge=d1<d2?height(cx,cz):height(bx,bz)
   const blend=smooth(gap,0,x<18&&x>0?3:20)
   const bank=mix(edge-.012,-4,smooth(z,102,109))
   y=mix(bank,y,blend)
 }
 // Reserve the full width of the market, including the side alleys. The
 // coast bank must not bleed back into the narrow street near the bend.
 const reserve=max(abs(x)-15,z-61,-205-z)
 return mix(-.18,y,smooth(reserve,0,3))
}
function knots(stops){
 const values=[]
 for(let i=0;i<stops.length-1;i++){
   const [a,step]=stops[i],b=stops[i+1][0]
   const n=Math.ceil((b-a)/step)
   for(let j=0;j<n;j++)values.push(a+(b-a)*j/n)
 }
 values.push(stops.at(-1)[0])
 return values
}
export function mountains(height,compact){
 const s=compact?3.6:2.25
 const xs=knots([[-200,s*2],[-120,s],[-24,1],[18,1],[seam,2.5],[east,s],[296,s*2],[344]])
 const zs=knots([[-380,s*2],[-245,s],[-205,s],[back,2.5],[33,1],[34,1],[64,1],[83,1],[102,2],[118]])
 const w=xs.length,p=new Float32Array(w*zs.length*3),idx=[]
 for(let j=0;j<zs.length;j++)for(let i=0;i<w;i++){
   const k=j*w+i,x=xs[i],z=zs[j]
   p[k*3]=x;p[k*3+2]=z
   const inside=x>seam&&x<east&&z>back||x>18&&x<=seam&&z>34||x> -24&&x<=18&&z>64&&(x> -16||z<102)
   p[k*3+1]=inside?-4:surface(x,z,height)
   if(!i||!j)continue
   if(x>seam&&x<=east&&z>back||x>18&&x<=seam&&z>34||x> -24&&x<=18&&z>64&&(x> -16||z<=102))continue
   idx.push(k-w-1,k-1,k,k-w-1,k,k-w)
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.BufferAttribute(p,3))
 geo.setAttribute('horizon',new T.BufferAttribute(horizons(p,w),4,true))
 geo.setIndex(idx)
 geo.computeVertexNormals()
 return geo
}

// One instanced draw. Plant in elevation and moisture bands on actual
// triangles, away from cliffs and the road. No floating trunks on slopes.
function grove(geo,compact){
 const p=geo.attributes.position,n=geo.attributes.normal,idx=geo.index.array
 // Average the rock's sky obstruction at the triangle centroid. The
 // crowns sit above the ground, so apply a lighter ambient reduction.
 const h=geo.attributes.horizon.array
 const cover=i=>h[i*4]+h[i*4+1]+h[i*4+2]+h[i*4+3]
 const trees=[]
 for(let i=0;i<idx.length;i+=3){
   const a=idx[i],b=idx[i+1],c=idx[i+2],seed=hash(i,23)
   const y=(p.getY(a)+p.getY(b)+p.getY(c))/3
   if(y<4||y>41||n.getY(a)<.68||n.getY(c)<.67)continue
   const x=(p.getX(a)+p.getX(b)+p.getX(c))/3,z=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3
   const wet=noise(x*.081,z*.075)
   if(seed>wet*wet*(compact?.26:.42)*(1-smooth(y,25,41)))continue
   const shade=1-.36*(cover(a)+cover(b)+cover(c))/(3*4*255)
   trees.push([x,y,z,2.6+hash(i,4)*3.9,.5+wet*.51,shade])
 }
 const pos=[],rgb=[]
 for(let j=0;j<3;j++)for(let i=0;i<5;i++){
   const ring=k=>[Math.cos(k*1.257+j)*(.26-.055*j),j*.216+.11+.034*(k%2),Math.sin(k*1.257+j)*(.26-.055*j)]
   pos.push(...ring(i),0,.59+j*.205,0,...ring((i+1)%5))
   for(const l of [.6,1.24,.69])rgb.push(.063*l,.19*l,.103*l)
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 g.computeVertexNormals()
 const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:1})
 const wood=new T.InstancedMesh(g,mat,trees.length),matrix=new T.Matrix4(),color=new T.Color()
 trees.forEach(([x,y,z,h,t,shade],i)=>{
   matrix.makeRotationY(i*2.4).scale(new T.Vector3(h,h,h)).setPosition(x,y-.22*h,z)
   wood.setMatrixAt(i,matrix)
   wood.setColorAt(i,color.setRGB(.58+t*.49,t,.7+t*.21).multiplyScalar(shade))
 })
 wood.name='山麓 · 针叶林'
 return wood
}
export function createTerrain(root,env,height,compact){
 const geometry=mountains(height,compact)
 const rock=new T.Mesh(geometry,new T.ShaderMaterial({uniforms:env,vertexShader:rockVertex,fragmentShader:rockFragment}))
 rock.name='建设路 · 分水岭'
 const trees=grove(geometry,compact)
 // Keep the trunk positions from the exact mesh used by this quality tier.
 const trunks=new Map(),key=(x,z)=>floor(x/5)+1024*floor(z/5)
 const pose=new T.Matrix4()
 for(let i=0;i<trees.count;i++){
   trees.getMatrixAt(i,pose)
   const e=pose.elements,x=e[12],z=e[14],k=key(x,z)
   if(!trunks.has(k))trunks.set(k,[])
   trunks.get(k).push([x,z,e[5]])
 }
 function wooded(x,z,r){
   const k=key(x,z)
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
     const row=trunks.get(k+i+j*1024)
     if(row?.some(([a,b,h])=>hypot(a-x,b-z)<r+.17*h))return true
   }
   return false
 }
 root.add(rock,trees)
 return {rock,wooded,floor:clearance(geometry.attributes.position.array),
   update(f){trees.visible=f.z<620},
   dispose(){
     root.remove(rock,trees)
     for(const mesh of [rock,trees]){mesh.geometry.dispose();mesh.material.dispose()}
     trees.dispose()
   }}
}
