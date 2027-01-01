import * as T from 'three'

// Keep the original inner/outer radii and state colours. The radial strips
// interpolate coverage without a blur pass or a screen-space overlay.
export function ringShape(inner,outer,segments,wave=false){
 const alpha=wave?[0,.26,.09,.15,.38,.96,.35,0]:[0,.52,1,.79,0]
 const geometry=new T.RingGeometry(inner,outer,segments,alpha.length-1)
 const rgba=new Uint8Array(geometry.attributes.position.count*4).fill(255)
 for(let row=0;row<alpha.length;row++){
  for(let col=0;col<=segments;col++){
   rgba[((segments+1)*row+col)*4+3]=Math.round(alpha[row]*255)
  }
 }
 geometry.setAttribute('color',new T.BufferAttribute(rgba,4,true))
 return geometry
}

export function ringMaterial(color,opacity){
 return new T.MeshBasicMaterial({
  color,opacity,vertexColors:true,transparent:true,side:T.DoubleSide,
  depthTest:true,depthWrite:false,forceSinglePass:true
 })
}

// One pool and one instanced draw for both small impacts and full bursts.
export function sparkShower(scene){
 const particles=Array.from({length:22},()=>({
  pos:new T.Vector3(),vel:new T.Vector3(),life:0,duration:0
 }))
 const geo=new T.ConeGeometry(.013,.104,4).rotateX(Math.PI)
 const pos=geo.attributes.position,rgba=new Float32Array(pos.count*4)
 for(let i=0;i<pos.count;i++){
  rgba.set(pos.getY(i)>0?[1,.88,.54,.97]:[1,.36,.08,.09],4*i)
 }
 geo.setAttribute('color',new T.BufferAttribute(rgba,4))
 const mat=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false})
 const batch=new T.InstancedMesh(geo,mat,particles.length)
 batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
 batch.frustumCulled=false
 batch.setColorAt(0,new T.Color())
 batch.count=0
 batch.visible=false
 scene.add(batch)
 const pose=new T.Object3D(),up=new T.Vector3(0,1,0),axis=new T.Vector3(),tint=new T.Color()
 function impact(origin,burst){
  for(let i=0;i<(burst?particles.length:7);i++){
   const p=particles[i]
   p.pos.copy(origin)
   p.life=p.duration=(.15+Math.random()*.38)*(burst?1:.52)
   p.vel.set(Math.random()*5-2.5,Math.random()*4,Math.random()*5-2.5)
  }
 }
 function update(dt){
  let count=0
  for(let i=0;i<particles.length;i++){
   const p=particles[i]
   if(p.life<=0)continue
   p.life-=dt
   p.vel.y-=9.81*dt
   p.pos.addScaledVector(p.vel,dt)
   if(p.life<=0)continue
   const heat=p.life/p.duration,size=Math.min(1,heat*3)
   pose.position.copy(p.pos)
   pose.quaternion.setFromUnitVectors(up,axis.copy(p.vel).normalize())
   pose.scale.set(size,size*(.46+.25*p.vel.length()),size)
   pose.updateMatrix()
   batch.setMatrixAt(count,pose.matrix)
   tint.setRGB(1.46,.85+.18*(i%3),.31).multiplyScalar(.41+.59*heat)
   batch.setColorAt(count++,tint)
  }
  batch.count=count
  batch.visible=count>0
  if(count){
   batch.instanceMatrix.needsUpdate=true
   batch.instanceColor.needsUpdate=true
  }
 }
 return {impact,update,batch}
}

