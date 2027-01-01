import * as T from 'three'

// Street and frontage vertices are already in world space. Bound consecutive
// index runs without reordering them, since each detail level draws a prefix.
const span=64*3
function bounds(g){
 const idx=g.index.array,p=g.attributes.position.array
 const out=new Float32Array(6*Math.ceil(idx.length/span))
 for(let i=0,k=0;i<idx.length;k+=6){
   let x=Infinity,y=x,z=x,X=-x,Y=X,Z=X
   const end=Math.min(i+span,idx.length)
   for(;i<end;i++){
     const j=idx[i]*3,a=p[j],b=p[j+1],c=p[j+2]
     if(a<x)x=a
     if(b<y)y=b
     if(c<z)z=c
     if(a>X)X=a
     if(b>Y)Y=b
     if(c>Z)Z=c
   }
   out[k]=x;out[k+1]=y;out[k+2]=z
   out[k+3]=X;out[k+4]=Y;out[k+5]=Z
 }
 return out
}

export function streetRay(chunks,harbor){
 const box=new T.Box3(),point=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
 const identity=new T.Matrix4(),caster=new T.Raycaster(),local=new T.Ray()
 function prepare(o){
   const {geometry:g,material:m}=o.mesh
   const fast=g.index&&g.attributes.position.array instanceof Float32Array&&
     !g.attributes.position.isInterleavedBufferAttribute&&!Array.isArray(m)&&!g.morphAttributes.position
   return {o,blocks:fast?bounds(g):null}
 }
 const list=chunks.filter(o=>o.kind!=='shadow'&&!o.crowd).map(prepare)
 const port=harbor?.meshes.map(mesh=>{
   const g=mesh.geometry
   if(!g.boundingBox)g.computeBoundingBox()
   return prepare({mesh,box:g.boundingBox})
 })
 // These two static meshes live in local house coordinates. Reuse the
 // block index without copying geometry or testing every stair triangle.
 const rooms=(harbor?.home||[]).map(({root,mesh,offset})=>{
   const g=mesh.geometry
   if(!g.boundingBox)g.computeBoundingBox()
   return {root,offset,entries:[prepare({mesh,box:g.boundingBox})]}
 })
 const translated=new T.Ray(),roomRay=new T.Ray()
 function trace(entries,ray,max,worldRay){
   // Mesh.raycast normalizes the direction again on entry to local space.
   local.copy(ray).applyMatrix4(identity)
   const origin=ray.origin
   for(const {o,blocks} of entries){
     const {mesh,box:outer}=o
     if(!mesh.visible||!mesh.layers.test(caster.layers)||!ray.intersectBox(outer,point)||
        (!outer.containsPoint(origin)&&point.distanceTo(origin)>max))continue
     if(!blocks||(!worldRay&&!mesh.matrixWorld.equals(identity))){
       caster.ray.copy(worldRay||ray);caster.near=.05;caster.far=max
       const hit=caster.intersectObject(mesh,false)[0]
       if(hit)max=hit.distance
       continue
     }
     const {attributes:{position:p},index,drawRange:r}=mesh.geometry
     const end=Math.min(index.count,r.start+r.count),side=mesh.material.side
     const back=side===T.BackSide
     for(let i=Math.floor(r.start/span);i*span<end;i++){
       box.min.fromArray(blocks,i*6);box.max.fromArray(blocks,i*6+3)
       if(!local.intersectBox(box,point)||(!box.containsPoint(origin)&&point.distanceTo(origin)>max))continue
       const stop=Math.min(end,(i+1)*span)
       for(let j=Math.max(i*span,r.start);j<stop;j+=3){
         a.fromBufferAttribute(p,index.array[j])
         b.fromBufferAttribute(p,index.array[j+1])
         c.fromBufferAttribute(p,index.array[j+2])
         if(!local.intersectTriangle(back?c:a,b,back?a:c,side!==T.DoubleSide,point))continue
         const d=point.distanceTo(origin)
         if(d>=.05&&d<max)max=d
       }
     }
   }
   return max
 }
 return (ray,max)=>{
   max=trace(list,ray,max)
   if(!harbor?.group.visible)return max
   // All cover meshes are static children of one translation-only group.
   // Use its current offset before the first draw following a teleport.
   translated.copy(ray).origin.sub(harbor.group.position)
   max=trace(port,translated,max,ray)
   const pane=harbor.home?.pane
   if(pane?.root.visible&&pane.bay.window!==1&&Math.abs(ray.direction.z)>1e-6){
     const {root,plane,half,h,bay,rise}=pane
     const t=(root.position.z+plane-translated.origin.z)/ray.direction.z
     if(t>.05&&t<max){
       translated.at(t,point).sub(root.position)
       if(Math.abs(point.x)<half&&point.y>=rise&&point.y<=rise+h*(1-bay.window))max=t
     }
   }
   for(const {root,offset,entries} of rooms){
     if(!root.visible)continue
     roomRay.copy(translated).origin.sub(offset)
     max=trace(entries,roomRay,max,ray)
   }
   return max
 }
}
