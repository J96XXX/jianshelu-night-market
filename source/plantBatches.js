import {DynamicDrawUsage,Frustum,Group,InstancedBufferAttribute,InstancedMesh,Matrix4} from 'three'

// Cull the small groves against the final camera, then submit at most four
// batches (palm/hardwood × near/far). The source matrices stay with their
// owning tiles. Frustum changes only upload the changed prefix of a pool.
export function plantBatches(root,capacity,material){
 const group=new Group(),frustum=new Frustum(),pv=new Matrix4()
 group.name='西礁 · 林冠'
 group.matrixAutoUpdate=false
 const pools=new Map()
 function poolFor(mesh){
   const shape=mesh.geometry
   let pool=pools.get(shape)
   if(pool)return pool
   const kind=mesh.userData.plant,n=capacity[kind]
   const draw=new InstancedMesh(shape,material,n)
   draw.userData.plant=kind
   draw.instanceMatrix.setUsage(DynamicDrawUsage)
   draw.instanceColor=new InstancedBufferAttribute(new Float32Array(n*3),3).setUsage(DynamicDrawUsage)
   draw.castShadow=true
   draw.frustumCulled=draw.matrixAutoUpdate=draw.visible=false
   group.add(draw)
   pool={draw,sources:[],size:0,changed:false}
   pools.set(shape,pool)
   return pool
 }
 function prepare(groves,camera,shadows){
   if(!groves.size&&!group.parent)return 0
   root.updateMatrix()
   frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(root.matrix))
   for(const pool of pools.values()){pool.size=0;pool.changed=false}
   for(const g of groves){
     const m=g.mesh
     m.visible=false
     if(!m.parent.visible||(!shadows&&!frustum.intersectsSphere(m.boundingSphere)))continue
     const pool=poolFor(m),j=pool.size++
     if(pool.sources[j]!==m){pool.sources[j]=m;pool.changed=true}
   }
   let calls=0
   for(const {draw,sources,size,changed} of pools.values()){
     if(changed||sources.length!==size){
       sources.length=size
       let n=0
       for(const m of sources){
         draw.instanceMatrix.array.set(m.instanceMatrix.array,n*16)
         draw.instanceColor.array.set(m.instanceColor.array,n*3)
         n+=m.count
       }
       draw.count=n
       if(n)for(const a of [draw.instanceMatrix,draw.instanceColor]){
         a.clearUpdateRanges()
         a.addUpdateRange(0,n*a.itemSize)
         a.needsUpdate=true
       }
     }
     draw.visible=size>0
     if(draw.visible)calls++
   }
   if(calls&&!group.parent)root.add(group)
   if(!calls&&group.parent)root.remove(group)
   return calls
 }
 function dispose(){
   for(const {draw} of pools.values())draw.dispose()
   pools.clear()
   group.removeFromParent()
 }
 return {prepare,dispose}
}
