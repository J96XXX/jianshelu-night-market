import * as T from 'three'
import {apparel} from './apparel.js'

// One bind-space buffer per outfit. Order the index ranges so near portraits
// and distant pedestrians share all body vertices, even when both are visible.
const cache=new Map()
function tailor(key,panels,inverses){
 if(cache.has(key))return cache.get(key)
 const count=panels.reduce((n,{mesh})=>n+mesh.geometry.attributes.position.count,0)
 const pos=new Float32Array(count*3),norm=new Int16Array(count*3)
 const tint=new Uint16Array(count*3),kind=new Uint8Array(count)
 const joint=new Uint8Array(count*4),weight=new Uint8Array(count*4)
 const face=[],body=[],trim=[]
 const bind=new T.Vector3()
 let start=0
 for(const {mesh,bone,base,bend} of panels){
   const {attributes:a,index}=mesh.geometry
   bind.setFromMatrixPosition(inverses[bone]).negate()
   for(let i=0;i<a.position.count;i++){
     const n=start+i,y=a.position.getY(i)
     for(let k=0;k<3;k++){
       pos[n*3+k]=a.position.getComponent(i,k)+bind.getComponent(k)
       norm[n*3+k]=Math.round(a.normal.getComponent(i,k)*32767)
       tint[n*3+k]=Math.round(65535*a.color.getComponent(i,k))
     }
     kind[n]=a.surfaceKind.getX(i)
     let main=bone,adjacent=bone,mix=0
     if(bend){
       const leg=bend>.36
       if(y>-.09){
         adjacent=leg?0:1
         mix=(leg?.54:.33)*T.MathUtils.smoothstep(y,-.09,.06)
       }else if(y<-(leg?.74:.54)){
         main=bone+1
         adjacent=bone+2
         mix=.34*T.MathUtils.smoothstep(-y,leg?.74:.54,leg?.82:.59)
       }else{
         adjacent=bone+1
         mix=T.MathUtils.smoothstep(-y,bend-.076,bend+.076)
       }
     }
     joint[n*4]=main
     joint[n*4+1]=adjacent
     weight[n*4+1]=Math.round(255*mix)
     weight[n*4]=255-weight[n*4+1]
   }
   for(let i=0;i<index.count;i++){
     const list=bone===2?face:base&&i>=base?trim:body
     list.push(start+index.getX(i))
   }
   start+=a.position.count
 }
 const far=new T.BufferGeometry()
 far.setAttribute('position',new T.BufferAttribute(pos,3))
 far.setAttribute('normal',new T.BufferAttribute(norm,3,true))
 far.setAttribute('color',new T.BufferAttribute(tint,3,true))
 far.setAttribute('surfaceKind',new T.BufferAttribute(kind,1))
 far.setAttribute('skinIndex',new T.BufferAttribute(joint,4))
 far.setAttribute('skinWeight',new T.BufferAttribute(weight,4,true))
 far.setIndex(face.concat(body,trim))
 far.setDrawRange(0,face.length+body.length)
 const near=new T.BufferGeometry()
 for(const [name,attribute] of Object.entries(far.attributes))near.setAttribute(name,attribute)
 near.setIndex(far.index)
 near.setDrawRange(face.length,body.length+trim.length)
 const result={near,far}
 cache.set(key,result)
 return result
}

export function wardrobeRig(key,root,pelvis,chest,head,legs,arms,details){
 const bones=[pelvis,chest,head,...legs.flatMap(l=>[l.hip,l.knee,l.foot]),
  ...arms.flatMap(a=>[a.shoulder,a.elbow,a.hand])]
 // Capture the undeformed rig before it is placed, scaled or seated.
 root.updateMatrixWorld(true)
 const inverses=bones.map(o=>o.matrixWorld.clone().invert())
 const panels=[]
 bones.forEach((node,bone)=>{
   const mesh=node.children.find(o=>o.isMesh&&o.material===apparel)
   if(!mesh)return
   const base=details.find(d=>d.mesh===mesh)?.far.drawRange.count
   const bend=bone===3||bone===6?.417:bone===9||bone===12?.302:0
   panels.push({mesh,bone,base,bend})
 })
 let batch,geometry
 return near=>{
   if(!batch){
     geometry=tailor(key,panels,inverses)
     batch=new T.SkinnedMesh(geometry.near,apparel)
     batch.name='tailored_pedestrian'
     batch.bind(new T.Skeleton(bones,inverses),new T.Matrix4())
     // A conservative local bound covers seated, prone and reaching poses.
     batch.boundingSphere=new T.Sphere(new T.Vector3(0,.86,0),1.33)
     root.add(batch)
     for(const {mesh} of panels)mesh.visible=false
   }
   batch.geometry=near?geometry.near:geometry.far
 }
}
