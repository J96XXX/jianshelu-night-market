import * as T from 'three'
import {rebuildApron} from './harborRoad.js'
import {makeHome} from './homeMesh.js'
import {sheds,homeBay,doorHalf,lintel,floorY,offsetX,offsetZ,clearRoad,rampDepth,rampHeight} from './portGround.js'
import {batch,finish} from './batches.js'

// Split triangles along the loading aperture on both faces. Interpolate all
// source attributes, including the panel UVs. Shadow and colour use one mesh.
export function openDoors(g){
 // The exported dock plinth spans the entire bay, including the floor on
 // either side of the cut-out. Lower its four top corners before clipping.
 // Match the projecting edge, leaving the original skin and other bays alone.
 const pos=g.attributes.position
 for(let i=0;i<pos.count;i++){
   if(Math.abs(pos.getY(i)-2.4)>.01)continue
   const dx=Math.abs(pos.getX(i)-homeBay.x),dz=Math.abs(pos.getZ(i)-homeBay.z)
   if(Math.abs(dx-homeBay.w/2-.1)<.01&&Math.abs(dz-homeBay.d/2-.1)<.01)
     pos.setY(i,floorY-.03)
 }
 const attrs=Object.entries(g.attributes)
 const data=attrs.map(([,a])=>Array.from(a.array)),idx=[],p=g.attributes.position
 const point=i=>[p.getX(i),p.getY(i),p.getZ(i),i]
 function split(a,b,k){
   const q=a.slice()
   q[3]=data[0].length/3
   attrs.forEach(([,attr],i)=>{
     const n=attr.itemSize,d=data[i]
     for(let j=0;j<n;j++)d.push(d[a[3]*n+j]*(1-k)+d[b[3]*n+j]*k)
   })
   for(let i=0;i<3;i++)q[i]=a[i]+(b[i]-a[i])*k
   return q
 }
 function emit(poly){
   for(let i=2;i<poly.length;i++)idx.push(poly[0][3],poly[i-1][3],poly[i][3])
 }
 // The loading doors and both sea-facing windows cut the original shell.
 // Only triangles crossing an aperture need interpolated vertices.
 function clip(poly,left,right,bottom,top,back,front,keepOutside=emit){
   for(const [axis,at,sign] of [[0,left,1],[0,right,-1],[1,top,-1],[1,bottom,1],[2,back,1],[2,front,-1]]){
     if(!poly.length)break
     const keep=[],inside=[]
     let a=poly.at(-1)
     for(const b of poly){
       const u=sign*(a[axis]-at),v=sign*(b[axis]-at)
       if((u<0)!==(v<0)){
         const hit=split(a,b,u/(u-v))
         keep.push(hit);inside.push(hit)
       }
       ;(v<0?keep:inside).push(b)
       a=b
     }
     if(keep.length>2)keepOutside(keep)
     poly=inside
   }
 }
 const src=g.index.array,limit=g.userData.structureCount
 for(let i=0;i<limit;i+=3){
   let poly=[point(src[i]),point(src[i+1]),point(src[i+2])]
   const x=homeBay.x,front=homeBay.front
   if(poly.every(v=>Math.abs(v[0]-x)<7.5)&&poly.some(v=>v[2]>front-.45)&&poly.some(v=>v[1]>5.55)){
     clip(poly,x-6.43,x+6.43,5.55,8.19,front-.45,front+1.12,doors)
   }else doors(poly)
 }
 function doors(poly){
   const bay=sheds.find(b=>!poly.every(v=>v[0]<b.x-doorHalf)&&!poly.every(v=>v[0]>b.x+doorHalf)&&
      !poly.every(v=>v[2]<b.back-.47)&&!poly.every(v=>v[2]>b.front+.47)&&!poly.every(v=>v[1]>lintel))
   if(!bay){emit(poly);return}
   clip(poly,bay.x-doorHalf,bay.x+doorHalf,-Infinity,lintel,bay.back-.47,bay.front+.47)
 }
 g.userData.structureCount=idx.length
 for(let i=limit;i<src.length;i++)idx.push(src[i])
 attrs.forEach(([key,a],i)=>g.setAttribute(key,new T.BufferAttribute(new a.array.constructor(data[i]),a.itemSize,a.normalized)))
 g.setIndex(idx)
 return g
}

export function clearApproach(scene){
 scene.updateMatrixWorld(true)
 const remove=[]
 scene.traverse(m=>{
   if(!m.isMesh)return
   rebuildApron(m)
   const center=m.geometry.boundingBox.getCenter(new T.Vector3()).applyMatrix4(m.matrixWorld)
   if(/^(Bush|Pine|Round|Rock)/.test(m.name)&&clearRoad(center.x,center.z))remove.push(m)
   // The western decorative skyline used to occupy the landward approach.
   if(m.name.startsWith('Far')){
     const p=m.geometry.attributes.position
     const q=new T.Vector3(),inverse=m.matrixWorld.clone().invert()
     for(let i=0;i<p.count;i++){
       q.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld)
       if(q.x>=-68||q.z>35)continue
       q.y=Math.min(-8,q.y)
       q.applyMatrix4(inverse)
       p.setXYZ(i,q.x,q.y,q.z)
     }
   }
 })
 remove.forEach(m=>m.removeFromParent())
}

export function furnish(group,cover,approach){
 const material=finish(),lamps=batch(),fixtures=[]
 const steel=0x375469,gold=0xfbb52c,black=0x202930
 let residence
 for(const b of sheds){
   if(b===homeBay){residence=makeHome(group,b,cover);continue}
   const {w,d}=b
   const {box,add,merge}=batch()
   function carton(x,y,z,w,h,d,c){
     box(x,y,z,w,h,d,c)
     box(x,y,z,w*.12,h+.009,d+.01,0xd4b587)
     box(x+w*.23,y+.04,z+d*.5,.17,.11,.012,0xede5cd)
   }
   // Slab, expansion joints, wheel tracks and illuminated exit thresholds.
   // Feathered pools under the two pendants. Vertex colours cost no
   // additional lights, textures or transparent passes.
   const slab=new T.PlaneGeometry(w,d+.06,16,16).rotateX(-Math.PI/2)
   add(slab,0,0,0,0x898d8d)
   const floor=slab.attributes.position,rgb=slab.attributes.color
   for(let i=0;i<floor.count;i++){
     const x=floor.getX(i),z=floor.getZ(i)
     const t=Math.exp(-.14*x*x-.46*(Math.abs(z)-1.96)**2)
     const f=.66+.63*t
     rgb.setXYZ(i,rgb.getX(i)*(f+.16*t),rgb.getY(i)*f,rgb.getZ(i)*(f-.13*t))
   }
   box(0,-.068,0,w,.12,d+.06,0x646665)
   for(let i=-1;i<=1;i++)box(i*3,.002,0,.022,.004,d,0x454c4e)
   for(let s of [-1,1]){
     box(0,.002,s*1.96,w,.005,.021,0x454c4e)
     box(s*1.56,.004,0,.085,.006,d,0xf0c15b)
     box(s*.76,.003,0,.14,.005,d,0x697173)
     box(0,.006,s*(d/2-.19),4.1,.009,.36,0x68747a)
     const ramp=new T.PlaneGeometry(doorHalf*2,rampDepth,8,1).rotateX(-Math.PI/2)
     const pos=ramp.attributes.position
     for(let j=0;j<pos.count;j++){
       const t=.5+s*pos.getZ(j)/rampDepth
       pos.setY(j,rampHeight(b,b.x+pos.getX(j),s,t)-floorY+.005)
     }
     ramp.computeVertexNormals()
     add(ramp,0,0,s*(d+rampDepth)/2,0x8a8e8a)
     const z=s*(d/2-.055)
     box(0,3.36,z,w-.24,2.04,.1,0x667684)
     box(0,2.42,z,4.39,.15,.28,steel)
     // Recessed teal skirting with an hatch sight line above pallet height.
     {
       const x=s*(w/2-.16)
       box(x,.38,0,.053,.76,d-.23,0x26565a)
       box(x,.802,0,.054,.052,d-.23,gold)
     }
     for(const k of [-1,1]){
       box(k*(w/4+doorHalf/2),1.18,z,w/2-doorHalf,2.36,.106,0x677884)
       box(k*(doorHalf+.08),1.17,z,.16,2.34,.34,gold)
       for(let j=0;j<5;j++)box(k*(doorHalf+.08),.15+j*.45,z,.164,.18,.35,black)
     }
     box(s*(w/2-.07),2.12,0,.14,4.25,d,0x687b83)
     box(0,3.88,s*1.96,3.94,.16,.5,steel)
     lamps.box(b.x,5.66,b.z+s*1.96,3.77,.09,.38,0xffe6b3)
   }
   // Under-roof beams, purlins, diagonal braces and suspended luminaires.
   box(0,4.29,0,w,.1,d,0x3e4c54)
   for(let i=-4;i<=4;i++)box(i*w/10,4.18,0,.109,.12,d,steel)
   for(let z of [-d*.38,0,d*.38]){
     box(0,4,z,w,.22,.153,steel)
     for(let s of [-1,1])box(s*(w/2-.93),3.51,z,2.06,.129,.13,steel,0,0,-s*.57)
   }
   for(const [x,z,a,l,h,kind] of b.fittings){
     box(x,.005,z,a+.05,.009,l+.08,0x45494a)
     if(kind==='rack'){
       for(const sx of [-1,1])for(const sz of [-1,1])
         box(x+sx*(a/2-.055),h/2,z+sz*(l/2-.05),.109,h,.1,steel)
       for(let i=0;i<3;i++){
         const y=.22+i*1.12,n=Math.floor(l/1.12)
         box(x,y,z,a,.122,l,0xca662a)
         for(let j=0;j<n;j++){
           if((j+i)%5===3)continue
           const size=.54+.14*((j+i)%3)
           carton(x,y+.063+size/2,z-l/2+l*(j+.5)/n,1.04,size,.97,[0xc48b54,0x9d7546,0x63818c][(i+j)%3])
         }
       }
     }else if(kind==='cargo'){
       for(let k=-1;k<=1;k++)box(x+k*.48,.07,z,.21,.14,l,0x916a48)
       for(let i=0;i<2;i++)carton(x,.49+i*.69,z,1.24,.68,1.31,0xb57b4b)
     }else{
       // Yellow parking outline, counterweight, tyres, overhead guard and forks.
       for(let s of [-1,1]){
         box(x+s*.91,.009,z,.08,.012,3.11,gold)
         box(x,.009,z+s*1.53,1.88,.012,.08,gold)
         box(x+s*.38,.124,z-.92,.14,.065,.94,steel)
         box(x+s*.43,1.05,z-.51,.105,2.1,.115,black)
         box(x+s*.57,1.35,z+.94,.062,1.49,.088,steel)
         for(let t of [-.28,.92])add(new T.CylinderGeometry(.32,.32,.2,12),x+s*.63,.32,z+t,black,0,0,Math.PI/2)
       }
       box(x,.55,z+.39,1.22,.55,1.72,gold)
       box(x,.99,z+1.06,1.19,.56,.51,0xef9123)
       box(x,1.14,z+.56,.71,.65,.145,black)
       box(x,.91,z+.35,.67,.16,.61,black)
       box(x,2.08,z+.29,1.3,.105,1.66,gold)
     }
   }
   const mesh=new T.Mesh(merge(),material)
   mesh.name='丰城港大仓 '+(fixtures.length+1)
   mesh.position.set(b.x,floorY,b.z)
   mesh.receiveShadow=true
   group.add(mesh);fixtures.push(mesh)
 }
 const bulbs=new T.MeshBasicMaterial({vertexColors:true})
 const lighting=new T.Mesh(lamps.merge(),bulbs)
 group.add(lighting)
 approach?.push(lighting)
 return (p,level=1,time=0,eye)=>{
   residence?.(p,level,time,eye)
   bulbs.color.setScalar(.55+level*.93)
   for(const m of fixtures){
     const d=Math.hypot(m.position.x+offsetX-p.x,m.position.z+offsetZ-p.z)
     m.visible=d<46;m.castShadow=d<19
   }
 }
}
