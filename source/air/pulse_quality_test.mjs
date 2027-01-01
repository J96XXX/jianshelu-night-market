import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {pulseCannon,pulseRay} from './pulse.js'
import {createOcean,seaHeight} from './ocean/index.js'

const near=(a,b,e=1e-5)=>assert.ok(Math.abs(a-b)<e,a+' vs '+b)
function fixture(kind='',ocean=false){
 const root=new T.Scene(),camera=new T.PerspectiveCamera(52,1.66,.16,1800)
 const wet=kind==='water'
 const f={phase:wet?'water':'cruise',x:0,y:20,z:420,time:0,aim:{x:0,y:0}}
 const notes=[],sides=[],hits=[]
 const env={detail:{value:0}}
 const sea=ocean?createOcean(root,env):null
 camera.position.set(0,wet?25:8,wet?420:2)
 if(wet)camera.rotation.x=-Math.PI/2
 camera.updateMatrixWorld()
 const list=['person','balloon','vehicle'].includes(kind)?
   [{kind,x:0,y:7.8,z:-10,a:0,h:1.8,w:1,d:1}]:[]
 const rig={muzzle(s,v){sides.push(s);return wet?v.set(0,20,420):v.set(s?1:-1,8,0)}}
 const trace=(r,max)=>kind==='solid'?Math.min((-7-r.origin.z)/r.direction.z,max):max
 const cannon=pulseCannon(root,rig,trace,{update:()=>list,hit:p=>hits.push(p)},{note:(...n)=>notes.push(n)})
 const mesh=root.children.at(-1),g=mesh.geometry
 const {tail,tip,ink}=g.attributes
 const rows=mode=>Array.from({length:g.instanceCount},(_,i)=>i).filter(i=>tail.getW(i)===mode)
 function frame(t,fire=false){
   f.time=t
   sea?.update({yaw:0})
   const result=cannon.update(f,camera,fire)
   assert.ok(g.instanceCount<=tail.data.count)
   assert.ok(tail.data.array.subarray(0,g.instanceCount*12).every(Number.isFinite))
   assert.equal(mesh.visible,!!g.instanceCount)
   return result
 }
 return {frame,rows,mesh,g,tail,tip,ink,cannon,notes,hits,sides,f,root,env,sea}
}

test('misses use a single depth-tested batch and the live viewport, with no residual flash',()=>{
 const {frame,mesh,g,rows,notes,sides,tail,root,cannon,f}=fixture()
 const m=mesh.material
 assert.equal(root.children.length,1)
 assert.ok(!mesh.visible&&!mesh.frustumCulled&&g.isInstancedBufferGeometry)
 assert.ok(m.transparent&&m.depthTest&&!m.depthWrite&&m.forceSinglePass)
 assert.equal(m.blending,T.AdditiveBlending)
 assert.equal(g.index.count,6)
 assert.equal(tail.data.usage,T.DynamicDrawUsage)
 assert.ok(tail.data.isInstancedInterleavedBuffer)
 const pool=tail.data.array
 for(const h of [320,1080]){
   mesh.onBeforeRender({getCurrentViewport:v=>v.set(0,0,720,h)})
   assert.equal(m.uniforms.viewport.value.w,h)
 }
 f.phase='lift'
 frame(.7,true)
 assert.equal(notes.length,0)
 f.phase='cruise'
 assert.equal(frame(1,true),'')
 assert.deepEqual(rows(0),[0])
 assert.equal(g.instanceCount,2)
 assert.equal(tail.getX(0),-1)
 frame(1.15,true)
 assert.equal(g.instanceCount,0)
 frame(1.2,true)
 assert.equal(tail.getX(0),1)
 assert.equal(notes.length,4)
 cannon.clear()
 assert.equal(g.instanceCount,0)
 assert.equal(mesh.visible,false)
 frame(0,true)
 assert.deepEqual(sides,[0,1,0])
 assert.equal(g.attributes.ink.data.array,pool)
})

test('dry contacts retain their tints, target dispatch and HUD lifetimes',()=>{
 for(const [kind,text,hex] of [['solid','撞击',0xffd290],['person','震退',0x96ffff],
   ['vehicle','装甲命中',0xffad42],['balloon','金星 + ¥10',0xffe051]]){
   const {frame,rows,g,ink,hits,notes}=fixture(kind)
   assert.equal(frame(1,true),text)
   assert.equal(rows(4).length,0)
   const [i]=rows(3),rgb=new T.Color(hex)
   near(ink.getX(i),rgb.r);near(ink.getY(i),rgb.g);near(ink.getZ(i),rgb.b)
   assert.equal(rows(1).length,12)
   assert.equal(frame(1.16),text)
   assert.equal(rows(0).length,0)
   assert.equal(frame(1.29),text)
   assert.equal(g.instanceCount,0)
   assert.equal(frame(1.36),'')
   assert.deepEqual(hits.map(p=>p.kind),kind==='solid'?[]:[kind])
   assert.equal(notes.length,4)
 }
})

test('three splashes can overlap without erasing the first or growing the pool',()=>{
 const {frame,g,rows,tail,notes,sides,cannon}=fixture('water')
 const pool=tail.data.array
 for(let round=0;round<5;round++){
   for(let j=0;j<3;j++){
     assert.equal(frame(15.2+.2*j,true),'水花')
     assert.equal(g.instanceCount,2+14*(j+1))
     assert.equal(rows(4).length,j+1)
     assert.equal(rows(0).length,1)
   }
   assert.equal(tail.data.count,g.instanceCount)
   assert.equal(frame(15.96),'')
   assert.equal(rows(4).length,1)
   frame(16.15)
   assert.equal(g.instanceCount,0)
   assert.equal(g.attributes.tip.data.array,pool)
   cannon.clear()
 }
 assert.deepEqual(sides,Array(5).fill([0,1,0]).flat())
 assert.equal(notes.length,45)
})

test('only an unobstructed in-range muzzle may reuse a water endpoint missed by the last march step',()=>{
 const camera=new T.PerspectiveCamera(),f={phase:'cruise',time:1,aim:{x:0,y:0}}
 camera.position.set(0,25,420);camera.rotation.x=-Math.PI/2;camera.updateMatrixWorld()
 const clear=(r,max)=>max,ray=new T.Ray(camera.position.clone(),new T.Vector3(0,-1,0))
 const aim=pulseRay(ray,210,clear,[],f.time)
 assert.equal(aim.kind,'water')
 ray.origin.y=20
 assert.equal(pulseRay(ray,20-aim.point.y+.1,clear,[],1).kind,'')
 const target={kind:'balloon',x:0,y:22,z:420,w:.5,a:0}
 const cases=[
   [20,clear,[],'水花',3],
   [20,(r,max)=>r.origin.y===20?2:max,[],'撞击',4],
   [218,clear,[],'',2],
   [20,(r,max)=>r.origin.y===20?.6:max,[target],'撞击',4],
   [240,clear,[target],'',2]
 ]
 for(const [height,trace,targets,label,n] of cases){
   const scene=new T.Scene(),notes=[]
   const cannon=pulseCannon(scene,{muzzle:(side,v)=>v.set(0,height,420)},trace,
     {update:()=>targets,hit:()=>assert.fail('camera-only contact')},{note:(...a)=>notes.push(a)})
   assert.equal(cannon.update(f,camera,true),label)
   assert.equal(notes.length,n)
   const g=scene.children[0].geometry
   let rings=0
   for(let i=0;i<g.instanceCount;i++)if(g.attributes.tail.getW(i)===4)rings++
   assert.equal(rings,Number(label==='水花'))
 }
})

test('world-space droplets obey gravity, freeze on pause and agree across frame steps',()=>{
 const {frame,tail,tip,rows,g}=fixture('water')
 assert.equal(frame(15.2,true),'水花')
 const heights=[]
 for(const dt of [.1,.2,.3]){
   frame(15.2+dt)
   heights.push(rows(1).map(i=>tip.getY(i)))
 }
 for(let j=0;j<12;j++)near(heights[2][j]-2*heights[1][j]+heights[0][j],-.0981)
 // Only the live prefix is submitted. The unused capacity can contain old streaks.
 const snapshot=tail.data.array.slice(0,g.instanceCount*tail.data.stride)
 frame(15.5)
 assert.deepEqual(tail.data.array.subarray(0,g.instanceCount*tail.data.stride),snapshot)
 const other=fixture('water')
 other.frame(15.2,true)
 other.frame(15.5)
 assert.deepEqual(other.tail.data.array.subarray(0,other.g.instanceCount*other.tail.data.stride),snapshot)
})

// Use the actual index buffer, independent of the runtime's knot search.
test('water rim follows the indexed triangle across grid swaps without touching the sea buffers',()=>{
 const {root,frame,env,sea,rows,tail,tip,f}=fixture('water',true)
 const water=root.getObjectByName('丰城外海')
 assert.equal(frame(15.2,true),'水花')
 for(const [k,x,z,t] of [[0,-10,9,0],[1,24.3,-20.1,.08],[0,85.3,-65.7,.18],[1,-111.5,7.3,.27]]){
   f.x=x;f.z=420+z;env.detail.value=k;frame(15.2+t)
   const [id]=rows(4),g=water.geometry,p=g.attributes.position
   assert.equal(g.parameters.widthSegments,k?208:96)
   assert.equal(p.version,0)
   near(tail.getX(id),0);near(tail.getZ(id),420)
   const corner=i=>{
     const j=g.index.getX(i),dx=p.getX(j),dz=p.getZ(j)
     return new T.Vector3(dx,dz,seaHeight(f.x+dx,f.z+dz,f.time)*(1-T.MathUtils.smoothstep(Math.hypot(dx,dz),85,400)))
   }
   function sample(u,v){
     const point=new T.Vector3(u-x,v-z,0)
     for(let j=0;j<g.index.count;j+=3){
       const l=g.index.getX(j)
       if(Math.abs(p.getX(l)-point.x)>45||Math.abs(p.getZ(l)-point.y)>45)continue
       const a=corner(j),b=corner(j+1),c=corner(j+2)
       const valid=T.Triangle.containsPoint(point,new T.Vector3(a.x,a.y,0),new T.Vector3(b.x,b.y,0),new T.Vector3(c.x,c.y,0))
       if(!valid)continue
       const plane=new T.Plane().setFromCoplanarPoints(a,b,c)
       return -plane.distanceToPoint(point)/plane.normal.z
     }
     assert.fail('ring must be on the grid')
   }
   const r=.79*tip.getW(id)
   near(tail.getY(id)-.04,sample(0,0))
   near(tip.getX(id),(sample(r,0)-sample(-r,0))/(2*r))
   near(tip.getZ(id),(sample(0,r)-sample(0,-r))/(2*r))
 }
 sea.dispose()
})

test('screen-space ribbon preserves centre and coverage, with a finite axial fallback',()=>{
 const {vertexShader:v,fragmentShader:p}=fixture().mesh.material
 assert.match(v,/length\(d\)>.00001\?normalize\(d\):vec2\(1\.,0\.\)/)
 assert.match(v,/q.x\*w,q.y,w/)
 assert.match(p,/st.x\/max\(st.z,.001\)/)
 assert.match(p,/shape.y\/max\(st.z,.001\)/)
 assert.match(p,/gl_FragCoord.w/)
 assert.ok(!/texture|sampler|discard/.test(p+v))
})
