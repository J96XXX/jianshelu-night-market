import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createRig,follow} from './index.js'

const base={x:0,y:4,z:0,yaw:0,pitch:0,bank:0,fold:0,boost:0,orbit:0,time:0,ground:0}
function armor(node,visible=false){
 const meshes=[]
 node[visible?'traverseVisible':'traverse'](o=>{
   if(o.isMesh&&o.geometry.hasAttribute('coat'))meshes.push(o)
 })
 return meshes
}
function sample(objects,from,point){
 const ray=new T.Raycaster(from,point.clone().sub(from).normalize())
 const hit=ray.intersectObjects(objects,false)[0]
 assert.ok(hit,'missing front face')
 const {coat,emission}=hit.object.geometry.attributes,i=hit.face.a
 return {mesh:hit.object,color:new T.Color().fromBufferAttribute(coat,i).getHex(),
   glow:emission.getX(i),point:hit.point}
}

test('unchanged armor batches and native vertex layout, fewer triangles, single disposal',()=>{
 const scene=new T.Scene(),env=Object.freeze({}),rig=createRig(scene,env)
 const all=armor(rig.node),materials=new Set(),released=new Set()
 let triangles=0
 assert.equal(all.length,15)
 for(const {geometry:g,material:m} of all){
   materials.add(m)
   assert.equal(m.uniforms,env)
   assert.equal(g.index,null)
   const count=g.attributes.position.count
   for(const key of ['position','normal','coat','emission']){
     const a=g.attributes[key]
     assert.ok(a.array instanceof Float32Array&&a.array.every(Number.isFinite))
     assert.equal(a.itemSize,key==='emission'?1:3)
     assert.equal(a.count,count)
   }
   const n=new T.Vector3()
   for(let i=0;i<count;i++)assert.ok(Math.abs(n.fromBufferAttribute(g.attributes.normal,i).lengthSq()-1)<1e-5)
   triangles+=count/3
   g.addEventListener('dispose',()=>{assert.ok(!released.has(g));released.add(g)})
 }
 assert.equal(materials.size,1)
 assert.ok(triangles<11724)
 for(const w of [0,.5,1,0]){
   rig.update({...base,float:w})
   assert.equal(armor(rig.node,true).length,w?15:13)
   armor(rig.node).forEach((mesh,i)=>assert.equal(mesh.geometry,all[i].geometry))
 }
 rig.dispose()
 assert.equal(released.size,15)
 assert.equal(scene.children.length,0)
})

test('all four exhausts have a white core, dark separator, recessed luminous ring and twelve bevels',()=>{
 const rig=createRig(new T.Scene(),{})
 let engines=0
 for(const m of armor(rig.node)){
   if(!m.parent.children.some(child=>child.isSprite))continue
   engines++
   const k=m.parent.scale.x===1?.279:.174
   const local=new T.Mesh(m.geometry,m.material)
   function radial(i,r){
     const a=i*Math.PI/6,x=k*r*Math.sin(a),z=k*r*Math.cos(a)
     return sample([local],new T.Vector3(x,-1,z),new T.Vector3(x,0,z))
   }
   assert.ok(radial(.5,.24).glow>5)
   assert.equal(radial(.5,.55).glow,0)
   for(let i=0;i<12;i++){
     const ring=radial(i+.5,.79),lip=radial(i+.5,1.035),gap=radial(i,1.035)
     assert.equal(ring.color,0x36efff)
     assert.ok(ring.glow>3&&ring.point.y>lip.point.y+.02)
     assert.equal(lip.color,0x869bb1)
     assert.ok(gap.point.y>lip.point.y+.02)
   }
 }
 assert.equal(engines,4)
 rig.dispose()
})

test('louvers rise above the deck and both halves of each chevron face out on either wing',()=>{
 const rig=createRig(new T.Scene(),{}),body=rig.node.children[0]
 for(const s of [-1,1]){
   const m=body.children.find(o=>o.position.x===s*.92).children[0]
   const local=new T.Mesh(m.geometry,m.material),rake=new T.Euler(.078,s*.421,0)
   const origin=new T.Vector3(s*1.264,.145,-.45)
   function skin(x,z){
     const p=y=>new T.Vector3(s*x,y,z).applyEuler(rake).add(origin)
     return sample([local],p(1),p(0))
   }
   for(let i=0;i<4;i++){
     const x=-.274+i*.162
     const edge=skin(x+.102,0),gap=skin(x+.15,0)
     assert.equal(edge.color,0x869bb1)
     assert.equal(gap.color,0x101626)
     assert.ok(edge.point.distanceTo(gap.point)>.055)
   }
   for(const z of [-.127,.127]){
     assert.equal(skin(.67,z).color,0xff7a18)
     assert.equal(skin(.815,z).color,0x101626)
   }
 }
 rig.dispose()
})

test('folded wings stay on their own side and lift clear of the engine core',()=>{
 const rig=createRig(new T.Scene(),{}),body=rig.node.children[0],p=new T.Vector3()
 for(const pose of [{float:1},{fold:1,skim:true},{fold:.6,skim:true},{fold:.3,float:.4}]){
   rig.update({...base,...pose})
   rig.node.updateMatrixWorld()
   for(const s of [-1,1]){
     const wing=body.children.find(o=>o.position.x===s*.92)
     const engine=body.children.find(o=>o.position.x===s*.67)
     const v=wing.children[0].geometry.attributes.position,local=engine.matrix.clone().invert()
     for(let i=0;i<v.count;i++){
       p.fromBufferAttribute(v,i).applyMatrix4(wing.matrix)
       assert.ok(s*p.x>.15)
       // Keep the outer tip and light out of the cylindrical exhaust path.
       if(Math.abs(v.getX(i))>2.4){
         p.applyMatrix4(local)
         assert.ok(p.y>-.34||Math.hypot(p.x,p.z)>.38)
       }
     }
   }
 }
 rig.dispose()
})

test('chase camera sees tip lights, 07 in order, the open zero and the deployed engine rings',()=>{
 const rig=createRig(new T.Scene(),{}),body=rig.node.children[0],camera=new T.PerspectiveCamera()
 const samples=[[-5.6,5],[-3.5,5],[-3.5,9],[-1.4,5],[-3.5,1],[2,9],[4.4,5],[2.4,1]]
 for(const pose of [{},{fold:.29,skim:true},{fold:1,skim:true,pitch:.12},
   {fold:1,y:35,pitch:.11},{fold:1,y:110},{float:1},{float:.85},{fold:1,dive:true}]){
   const state=Object.freeze({...base,...pose})
   rig.update(state)
   follow(camera,state,16/9)
   rig.node.updateMatrixWorld()
   camera.updateMatrixWorld()
   const visible=armor(rig.node,true)
   const xs=samples.map(([x,y],i)=>{
     const p=body.localToWorld(new T.Vector3(-.024*(x+.14*(y-5)),.184+.024*y,-.632))
     const h=sample(visible,camera.position,p)
     assert.equal(h.mesh.parent,body)
     assert.equal(h.color,i===1?0x101626:0xdde6ed)
     return p.project(camera).x
   })
   assert.ok(Math.max(...xs.slice(0,5))<Math.min(...xs.slice(5)))
   for(const s of [-1,1]){
     const wing=body.children.find(o=>o.position.x===s*.92)
     const tip=wing.localToWorld(new T.Vector3(s*2.515,.17,-1.345))
     const lamp=sample(visible,camera.position,tip)
     assert.equal(lamp.mesh.parent,wing)
     assert.equal(lamp.color,s===1?0x36efff:0xff9c31)
     assert.ok(lamp.glow>1)
     if(!state.dive&&(state.fold===1||state.float>.8)){
       const jet=body.children.find(o=>o.position.x===s*.67)
       for(let i=0;i<12;i++){
         const a=(i+.5)*Math.PI/6,r=.279*.79
         const p=jet.localToWorld(new T.Vector3(r*Math.sin(a),-.716,r*Math.cos(a)))
         const h=sample(visible,camera.position,p)
         assert.equal(h.mesh.parent,jet)
         assert.equal(h.color,0x36efff)
       }
     }
   }
 }
 rig.dispose()
})
