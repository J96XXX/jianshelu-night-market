import * as T from 'three'
import {bendStart,roadZ} from './crossing.js'

// The game scene has an identity transform. Explicit forced updates (including
// hierarchy edits) and world-space queries retain Three's normal semantics.
export class MarketScene extends T.Scene{
 constructor(){
   super()
   this.matrixAutoUpdate=false
 }
 updateMatrixWorld(force){
   if(force||this.matrixWorldNeedsUpdate||this.matrixAutoUpdate)return super.updateMatrixWorld(force)
   for(const o of this.children)if(o.visible)o.updateMatrixWorld()
 }
}

// Crowd contact shadows share the same plane, soft alpha map and draw order.
// Keep the original objects for gameplay and the mirror's distance filter.
export function groupShadows(scene,people){
 const originals=new T.Group()
 const first=people[0].shadow
 const batch=new T.InstancedMesh(first.geometry,first.material,people.length)
 const frustum=new T.Frustum(),pv=new T.Matrix4()
 batch.renderOrder=first.renderOrder
 batch.frustumCulled=false
 batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
 originals.visible=false
 // All makeCrowd planes have the same dimensions. Share the geometry before
 // first upload so the mirror never allocates a buffer per pedestrian.
 for(const {shadow} of people){
   shadow.geometry=first.geometry
   originals.add(shadow)
 }
 scene.add(originals,batch)
 function update(camera){
   frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
   let n=0
   for(const o of originals.children){
     if(!o.visible)continue
     o.updateMatrixWorld()
     if(frustum.intersectsObject(o))batch.setMatrixAt(n++,o.matrixWorld)
   }
   batch.count=n
   batch.visible=n>0
   if(n)batch.instanceMatrix.needsUpdate=true
 }
 function mirror(on){
   originals.visible=on
   batch.visible=!on&&batch.count>0
 }
 return {update,mirror,originals}
}

// Reflector renders the very same world a second time with a virtual camera.
// Matrices were just propagated for the main pass.
export function reflectWorld(scene,render){
 const auto=scene.matrixWorldAutoUpdate
 scene.matrixWorldAutoUpdate=false
 try{return render()}finally{scene.matrixWorldAutoUpdate=auto}
}

// Three r171 compile() alone does not bind vertex, index or instance buffers.
// Use a tiny target with the same colour type, without HDR mip generation.
// One triangle per batch forces pipeline creation without rasterizing a city.
const warmScenes=new WeakMap()
export function warmBatches({renderer,scene,camera,warmTarget,lighting},roots,compile=false){
 if(!renderer?.render||!warmTarget||!roots.length)return false
 let pass=warmScenes.get(scene)
 if(!pass){
   pass=new T.Scene()
   pass.name='bend-warmup'
   pass.matrixWorldAutoUpdate=false
   warmScenes.set(scene,pass)
 }
 pass.fog=scene.fog
 pass.environment=scene.environment
 const previous=renderer.getRenderTarget?.()??null
 const {autoClear,sortObjects,shadowMap={}}=renderer
 const {autoUpdate,needsUpdate}=shadowMap
 const ranges=new Map(),counts=new Map(),culling=new Map(),visibility=new Map()
 function prepare(o){
   const g=o.geometry
   if(!g||culling.has(o))return
   culling.set(o,o.frustumCulled)
   o.frustumCulled=false
   if(o.isInstancedMesh){counts.set(o,o.count);o.count=Math.min(o.count,1)}
   if(!ranges.has(g)){
     ranges.set(g,g.drawRange.count)
     g.drawRange.count=Math.min(g.drawRange.count,3)
     if(!compile&&!g.boundingSphere&&!o.isInstancedMesh&&g.attributes.position?.usage===T.StaticDrawUsage)g.computeBoundingSphere()
   }
 }
 try{
   // Borrow the live objects without reparenting or changing world matrices.
   // The game owns a fixed set of lights. A new bridge section should
   // not have to walk all the skinned actors and invisible street groups.
   const light=o=>{if(o.isLight&&o.visible)pass.children.push(o)}
   if(lighting?.objects){
     lighting.objects.forEach(light)
     if(camera.parent===scene&&camera.visible)camera.children.forEach(light)
   }else scene.traverseVisible(light)
   for(const root of roots){
     if(visibility.has(root))continue
     visibility.set(root,root.visible)
     root.visible=true
     root.traverseVisible(prepare)
     pass.children.push(root)
   }
   renderer.autoClear=renderer.sortObjects=false
   shadowMap.autoUpdate=shadowMap.needsUpdate=false
   renderer.setRenderTarget(warmTarget)
   // r171 collects materials synchronously, even for compileAsync. Its
   // promise polls program readiness only. Restore the borrowed pass now.
   if(compile){
     if(renderer.compileAsync&&renderer.extensions?.has('KHR_parallel_shader_compile'))
       return renderer.compileAsync(pass,camera)
     renderer.compile(pass,camera)
   }else renderer.render(pass,camera)
   return true
 }catch(error){
   console.warn('弯道资源预热失败',error)
   return false
 }finally{
   pass.children.length=0
   for(const [o,count] of counts)o.count=count
   for(const [g,count] of ranges)g.drawRange.count=count
   for(const [o,value] of culling)o.frustumCulled=value
   for(const [o,value] of visibility)o.visible=value
   renderer.autoClear=autoClear
   renderer.sortObjects=sortObjects
   shadowMap.autoUpdate=autoUpdate
   shadowMap.needsUpdate=needsUpdate
   renderer.setRenderTarget(previous)
 }
}

// Six metres before steering until the follow camera clears the arc.
export function inBend(p){
 return p.x>=-9&&p.x<=37&&p.z>=bendStart-6&&p.z<=roadZ+16
}

// The approach includes both tangents of the bend. Keep a warm queue
// through short reversals, but never submit speculative work mid-turn.
export function entranceWarmup(city,upload=warmBatches,clock=()=>performance.now()){
 const {approach=[],actors:people=[]}=city.harborCover??{}
 const street=[],port=[],actors=[],seen=new Set(),uploaded=new WeakSet()
 const programs=new WeakMap(),textures=new WeakSet(),tracked=new WeakSet()
 const stats=city.performanceStats.entrance={pending:0,passes:0,bytes:0,peak:0,failed:0,
   active:false,entries:0,releases:0,compiles:0,textures:0,actors:0,overruns:0}
 const {renderer}=city
 function add(queue,mesh,depth=0){
   const g=mesh.geometry,attr=g?.attributes.position
   const pos=mesh.instanceMatrix??(attr?.isInterleavedBufferAttribute?attr.data:attr)
   if(!pos||!mesh.material||seen.has(mesh)||mesh.isSprite)return
   const bytes=Object.values(g.attributes).reduce((n,a)=>n+(a.array?.byteLength||0),g.index?.array.byteLength||0)
   const map=mesh.material.uniforms?.atlas?.value?.image
   if(queue===street&&bytes<128*1024&&!(map&&map.width*map.height>=256*256))return
   seen.add(mesh)
   queue.push({mesh,bytes,depth,pos})
   if(tracked.has(pos))return
   tracked.add(pos)
   // Normal rendering (including reflections) can beat the warm queue.
   const prev=pos.onUploadCallback
   pos.onUpload(function(){
     pos.onUploadCallback=prev
     uploaded.add(pos)
     prev.call(this)
   })
 }
 for(const {mesh,box,bike,facade} of city.chunks){
   if(bike>=0||facade||box.max.z<5||box.min.z>83)continue
   add(street,mesh,box.max.z)
 }
 street.sort((a,b)=>a.depth-b.depth||a.bytes-b.bytes)
 for(const root of approach)root.traverse(o=>add(port,o))
 for(const root of people)root.traverse(o=>add(actors,o))
 port.reverse()
 actors.reverse()
 seen.clear()
 stats.pending=street.length+port.length+actors.length
 let waiting=false,task=null,turn=0
 const single=[]
 function prepare(job){
   const maps=[]
   const mat=job.mesh.material
   const materials=Array.isArray(mat)?mat:[mat]
   function texture(t){
     if(t?.isTexture&&t.image&&t.version&&!t.isRenderTargetTexture&&!t.isVideoTexture&&
        !textures.has(t)&&!renderer.properties?.has(t))maps.push(t)
   }
   if(renderer?.initTexture)for(const m of materials){
     for(const k of ['map','normalMap','roughnessMap','metalnessMap','emissiveMap','alphaMap'])texture(m[k])
     if(m.uniforms)for(const u of Object.values(m.uniforms))texture(u.value)
   }
   const mesh=job.mesh
   const variant=mesh.isSkinnedMesh?2:mesh.isInstancedMesh?(mesh.instanceColor?8:4):1
   return {job,maps,materials,variant}
 }
 function fail(){
   stats.failed++
   // Normal rendering always owns the objects. No retry loop on GL errors.
   street.length=port.length=actors.length=stats.pending=0
   task=null
 }
 function submit(mesh,compile){
   // One drawable, even for an actor carrying a prop. Do not change parent
   // pointers, local transforms, pose, or the scene's visibility policy.
   const children=mesh.children
   if(children.length)mesh.children=[]
   single[0]=mesh
   try{return upload(city,single,compile)}
   finally{single.length=0;mesh.children=children}
 }
 return (p,dt,busy,start)=>{
   if(!stats.pending&&!stats.active)return
   const dx=Math.max(0,-p.x,p.x-35),dz=Math.max(0,bendStart-p.z,p.z-roadZ)
   const near=dx*dx+dz*dz<=(stats.active?130:90)**2
   if(near!==stats.active){
     stats.active=near
     if(near)stats.entries++
     else{stats.releases++;task=null}
   }
   if(!stats.pending||!near||waiting||busy||inBend(p)||!(dt>0&&dt<=.043))return
   const inbound=p.x>37&&Math.abs(p.z-roadZ)<16
   if(!inbound&&!(Math.abs(p.x)<9&&p.z<bendStart))return
   const before=clock(),headroom=(city.compact?10:12)-(before-start)
   const spent=city.performanceStats.offshore?.ms??0
   const slice=Math.min(2.5-spent,city.performanceStats.budget?.streamMs??2.5,headroom)
   if(slice<=0)return
   // At most one driver call per frame, even with a coarse timer. Bound
   // the scan of jobs already satisfied by normal rendering as well.
   const first=inbound?street:port,second=inbound?port:street
   const queue=actors.length&&turn%5===4?actors:first.length?first:second.length?second:actors
   try{
     for(let checks=0;queue.length&&checks<12;checks++){
       if(clock()-before>=slice)return
       const job=queue.at(-1)
       if(uploaded.has(job.pos)){
         queue.pop();stats.pending--;task=null;continue
       }
       if(task?.job!==job)task=prepare(job)
       if(clock()-before>=slice)return
       const {maps,materials,variant}=task
       turn++
       if(renderer?.compile&&materials.some(m=>!(programs.get(m)&variant))){
         const result=submit(job.mesh,true)
         if(!result){fail();return}
         stats.compiles++
         for(const m of materials)programs.set(m,programs.get(m)|variant)
         if(result.then){
           waiting=true
           result.then(()=>{waiting=false},()=>{waiting=false;fail()})
         }
         return
       }
       while(maps.length){
         const t=maps.pop()
         if(textures.has(t))continue
         renderer.initTexture(t)
         textures.add(t);stats.textures++
         return
       }
       if(!submit(job.mesh,false)){fail();return}
       stats.passes++;stats.bytes+=job.bytes
       if(queue===actors)stats.actors++
       queue.pop();stats.pending--;task=null
       return
     }
   }catch{fail()}
   finally{
     const ms=clock()-before
     stats.peak=Math.max(stats.peak,ms)
     if(ms>slice)stats.overruns++
   }
 }
}
