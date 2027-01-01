import * as T from 'three'

// Street simulation is suspended while flying. Borrow only nearby models
// in the camera frustum, including ones the ground camera previously hid.
// Hit volumes and rendering share the same list. No duplicate actors or AI.
export function flightTargets(root,world,state,height,compact,popBalloon){
 const borrowed=new Map(),list=[],visible=[],frustum=new T.Frustum()
 const sphere=new T.Sphere(),pv=new T.Matrix4()
 function collect(){
   list.length=0
   function add(p,kind,node){
     if(!node||p.offDuty||p.down||p.done||p.courier&&!p.courier.borrowed)return
     const y=kind==='balloon'?2.87:p.groundY??height(p.x,p.z)
     const h=kind==='person'?(p.sit?1.25:1.8):kind==='balloon'?0:p.car?1.62:1.23
     const w=p.car?.96:.41,d=p.car?(p.model?.profile?.bumper??1.86)+.22:kind==='vehicle'?.92:.41
     list.push({kind,p,node,x:p.x,y,z:p.z,h,w,d,a:p.a||0,hitAt:-1})
   }
   for(const p of world.people||[])add(p,'person',p.actor?.root)
   for(const p of world.extras||[])add(p,'person',p.actor?.root)
   for(const p of world.vehicles||[])add(p,'vehicle',p.model?.root)
   for(const p of world.commuters?.cars||[])add(p,'vehicle',p.model?.root)
   for(const p of state.targets||[])add(p,'balloon',p.root)
 }
 function release(t){
   const saved=borrowed.get(t),node=t.node
   saved.parent.add(node)
   node.position.copy(saved.position)
   node.rotation.copy(saved.rotation)
   node.visible=saved.visible&&!t.p.done
   node.updateMatrix()
   borrowed.delete(t)
 }
 function update(camera,time){
   frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
   visible.length=0
   for(const t of list){
     if(t.p.done)continue
     sphere.center.set(t.x,t.y+t.h*.5,t.z)
     t.dist=sphere.center.distanceToSquared(camera.position)
     if(t.dist>125**2)continue
     sphere.radius=t.d+1
     if(frustum.intersectsSphere(sphere))visible.push(t)
   }
   visible.sort((a,b)=>a.dist-b.dist)
   visible.length=Math.min(visible.length,compact?12:22)
   for(const t of borrowed.keys())if(!visible.includes(t))release(t)
   for(const t of visible){
     const {node,p}=t
     if(!borrowed.has(t)){
       borrowed.set(t,{parent:node.parent,position:node.position.clone(),rotation:node.rotation.clone(),visible:node.visible})
       root.add(node)
       node.visible=true
       node.position.set(t.x,t.y,t.z)
     }
     // Local, short-lived flinch or suspension roll. Never modify driving
     // velocity, contact state, passenger ownership or the shared paint.
     const age=time-t.hitAt,k=age<.34?Math.sin(age*25)*(1-age/.34):0
     if(t.kind==='person')node.rotation.set(-.24*k,p.angle||0,.11*k,'YXZ')
     if(t.kind==='vehicle')node.rotation.set(0,-t.a,.083*k,'YXZ')
     node.updateMatrix()
   }
   return visible
 }
 function hit(t,time){
   t.hitAt=time
   if(t.kind==='balloon'&&!t.p.done){
     popBalloon(t.p)
     release(t)
   }
   if(t.kind==='person'&&!t.p.fixed&&!t.p.post&&!t.p.sit&&!t.p.reaction)
     t.p.fear=Math.max(t.p.fear||0,1.2)
 }
 return {collect,update,hit,clear(){
   for(const t of borrowed.keys())release(t)
   list.length=visible.length=0
 }}
}
