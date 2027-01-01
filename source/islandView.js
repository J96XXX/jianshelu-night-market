import {unpackBytes} from './bytes.js'
import {plantBatches} from './plantBatches.js'
import workerCode from './islandWorkerCode.js'
import {coastalPalms,duneSites} from './islandLandscape.js'
import {marinaBounds} from './islandZones.js'
import {beachRegions} from './islandBeach.js'
import {plant,tileSteps} from './islandTiles.js'
import {Group,BoxGeometry,Vector3,Matrix4,InstancedMesh,Mesh,DoubleSide,MeshBasicMaterial,
 BufferGeometry,BufferAttribute,Sphere,Float32BufferAttribute,Color,InstancedBufferAttribute} from 'three'
import {islandMaterial} from './islandFinish.js'
import {signs} from './islandSigns.js'
export {islandMaterial}
import {data,bridgeX,islandZ,bridgeStart,bridgeEnd} from './island.js'
import {warmBatches,inBend} from './frameWork.js'
import {painter,boxOf} from './islandDraw.js'

const kit={Color}
export function createIslandView(city,clock=()=>performance.now()){
 const {scene,uniforms,compact}=city
 const root=new Group()
 root.position.set(...data.origin)
 root.name='西礁岛'
 scene.add(root)
 const {rgb}=painter(kit),matrix=new Matrix4(),scale=new Vector3()
 const solid=islandMaterial(uniforms)
 const glow=new MeshBasicMaterial({side:DoubleSide,vertexColors:true,toneMapped:false})
 const cube=new BoxGeometry(),trees=[],shared=new Set([cube])
 // Use the same vertex color shader for colored mesh batches and white unit boxes.
 cube.setAttribute('color',new Float32BufferAttribute(new Float32Array(cube.attributes.position.count*3).fill(1),3))
 cube.setAttribute('finish',new Float32BufferAttribute(new Float32Array(cube.attributes.position.count*3),3))
 const tiles=[],loaded=[],mounted=new Set(),capacity=[0,0]
 let atlas
 function tile(name,bounds,range,houses=[],palms=[],trees=[],dunes=[]){
   // Dense rows along the beach should not force an entire 80 m block
   // into the highest plant LOD. Split only dense lists into half cells.
   const groves=[]
   for(const [kind,sites] of [palms,trees].entries()){
     capacity[kind]+=sites.length
     const groups=new Map()
     sites.forEach(([x,z,h,a],i)=>{
       const key=compact&&sites.length>9?Math.floor(x/40)*64+Math.floor(z/40):0
       let g=groups.get(key)
       if(!g){
         g={kind,list:[],bounds:null,mesh:null,near:false,box:[x,z,x,z]}
         groves.push(g);groups.set(key,g)
       }
       g.list.push([x,z,h,a,[0xfff7c4,0xd9ffc5,0xffeaba,0xddffff][i%4]])
       const b=g.box
       b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],z)
       b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],z)
     })
   }
   tiles.push({name,bounds,range,ids:houses.map(([,i])=>i),groves,dunes,node:null})
 }
 function plantShape(k){
   if(!trees[k]){
     trees[k]=plant(k)
     shared.add(trees[k])
   }
   return trees[k]
 }
 function unpack(g){
   if(!g)return
   const geo=new BufferGeometry()
   for(const key of ['position','color','normal'])geo.setAttribute(key,new BufferAttribute(g[key],3,!(g[key] instanceof Float32Array)))
   if(g.finish)geo.setAttribute('finish',new BufferAttribute(g.finish,3))
   geo.setIndex(new BufferAttribute(g.index,1))
   geo.boundingSphere=new Sphere(new Vector3(...g.center),g.radius)
   return geo
 }
 function attach(c,g){
   if(g.shapes)g.shapes.forEach((shape,k)=>{
     if(trees[k])return
     trees[k]=unpack(shape)
     shared.add(trees[k])
   })
   const node=c.node=new Group()
   node.name=c.name
   const attachMesh=(geo,mat)=>{
     if(geo)node.add(new Mesh(geo,mat))
   }
   for(const group of c.groves){
     const {kind,list,near}=group
     const obj=new InstancedMesh(plantShape(kind+(near?0:2)),solid,list.length)
     obj.userData.plant=kind
     group.mesh=obj
     mounted.add(group)
     group.bounds=[]
     for(let i=0;i<list.length;i++){
       const [x,z,h,a,tint]=list[i],s=h/(kind?7.4:8.3)
       matrix.makeRotationY(a).scale(scale.setScalar(s)).setPosition(x,data.level-.12,z)
       obj.setMatrixAt(i,matrix)
       obj.setColorAt(i,rgb(tint))
     }
     node.add(obj)
   }
   attachMesh(unpack(g.surface),solid);attachMesh(unpack(g.light),glow)
   for(const [batch,mat] of [[g.boxes,solid],[g.bulbs,glow]]){
     if(!batch.count)continue
     // Transferred buffers already contain all transforms. Avoid creating
     // and then throwing away an identity matrix for every porch slat.
     const obj=new InstancedMesh(cube,mat,0)
     obj.count=batch.count
     obj.instanceMatrix=new InstancedBufferAttribute(batch.matrix,16)
     obj.instanceColor=new InstancedBufferAttribute(batch.color,3)
     obj.boundingSphere=new Sphere(new Vector3(...batch.center),batch.radius)
     node.add(obj)
   }
   if(g.labels.length){
     atlas??=signs()
     if(atlas)node.add(atlas.make(g.labels))
   }
   for(const o of node.children){
     // Three culls shadow draws to the market's existing small sun frustum.
     o.castShadow=o.material===solid&&c.name!=='ground'
     o.matrixAutoUpdate=false
     if(o.isInstancedMesh){if(!o.boundingSphere)o.computeBoundingSphere()}
     else if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere()
   }
   if(!c.name.startsWith('bridge-'))islandResident++
   loaded.push(c)
   root.add(node)
 }
 function retire(c){
   for(const o of c.node.children){
     if(!shared.has(o.geometry))o.geometry.dispose()
     if(o.isInstancedMesh)o.dispose()
   }
   for(const group of c.groves){mounted.delete(group);group.mesh=group.bounds=null}
   if(!c.name.startsWith('bridge-'))islandResident--
   loaded.splice(loaded.indexOf(c),1)
   root.remove(c.node)
   c.node=null
 }
 for(let s=0;s<720;s+=80){
   const z=data.bridge.start+s
   tile('bridge-'+s,[-6,z,6,z+80],224)
   // Only the spans visible from the mainland gate get the longer
   // approach belt. Keep the island and portal readiness radii intact.
   const c=tiles.at(-1)
   c.mainland=s<c.range
 }
 const bridgeCount=tiles.length
 tile('ground',[-248,-244,248,246],232)
 tile('waterfront',[-286,-244,298,285],205)
 beachRegions(data).forEach((bounds,i)=>tile('beach-'+i,bounds,compact?68:96))
 data.piers.forEach((p,i)=>tile('marina-'+i,marinaBounds(p),compact?104:139))
 const cells=new Map()
 function cell(x,z){
   const u=Math.floor(x/80)*80,v=Math.floor(z/80)*80,key=u+':'+v
   if(!cells.has(key))cells.set(key,{a:u,b:v,c:u+80,d:v+80,houses:[],palms:[],trees:[],dunes:[]})
   return cells.get(key)
 }
 data.buildings.forEach((b,i)=>{
   const [x,z,u,v]=boxOf(b.p),c=cell((x+u)/2,(z+v)/2)
   c.a=Math.min(c.a,x);c.b=Math.min(c.b,z);c.c=Math.max(c.c,u);c.d=Math.max(c.d,v)
   c.houses.push([b,i])
 })
 for(const k of ['palms','trees'])for(const p of data[k])cell(p[0],p[1])[k].push(p)
 for(const p of coastalPalms(data))cell(p[0],p[1]).palms.push(p)
 for(const p of duneSites(data))cell(p[0],p[1]).dunes.push(p)
 for(const [key,{a,b,c,d,houses,palms,trees,dunes}] of cells){
   const bounds=[a-5,b-5,c+5,d+5]
   if(houses.length||palms.length||trees.length)tile('block-'+key,bounds,compact?128:156,houses,palms,trees)
   if(houses.length||dunes.length)tile('facade-'+key,bounds,compact?30:53,houses,[],[],dunes)
 }
 // All non-bridge bounds are relative to the same origin. Skip the
 // entire district while on the mainland, after the last retirement.
 const wakeZ=Math.min(...tiles.slice(bridgeCount).map(c=>islandZ+c.bounds[1]-c.range-78))
 let islandResident=0
 const canopy=compact?plantBatches(root,capacity,solid):null
 function prepare(camera){
   if(canopy)stats.plantDraws=canopy.prepare(mounted,camera,city.renderer?.shadowMap.enabled)
 }
 let worker,pending,packet,sentAt=0,job
 function stop(){
   if(worker){
     worker.onmessage=worker.onerror=worker.onmessageerror=null
     worker.terminate()
   }
   worker=pending=packet=job=null
 }
 // Backpressure is deliberate. There is at most one task or completed
 // transferable packet, and a stale reply cannot mount at a new location.
 if(typeof Worker!=='undefined'){
   let url
   try{
     url=URL.createObjectURL(new Blob([unpackBytes(workerCode)],{type:'text/javascript'}))
     worker=new Worker(url)
     worker.onerror=e=>{e.preventDefault();stop()}
     worker.onmessageerror=stop
     worker.onmessage=e=>{
       if(!pending||!e.data?.boxes?.matrix){stop();return}
       packet=e.data
     }
     worker.postMessage({data})
   }catch{stop()}
   finally{if(url)URL.revokeObjectURL(url)}
 }
 const gap=(p,bounds)=>{
   const x=p.x-bridgeX,z=p.z-islandZ
   const dx=Math.max(0,bounds[0]-x,x-bounds[2]),dz=Math.max(0,bounds[1]-z,z-bounds[3])
   return Math.sqrt(dx*dx+dz*dz)
 }
 // Prioritize visible gaps, then preheat a destination, then the outer band.
 // Never swap out a live cell while preparing a teleport at the other end.
 const focus={x:0,z:0}
 const stats={resident:0,visible:0,built:0,last:'',ms:0,work:0,warmed:0,retired:0,queued:0,stale:0,swaps:0}
 // Share the measured time with the post-render approach queue.
 if(city.performanceStats)city.performanceStats.offshore=stats
 function plants(c,p,target){
   for(const g of c.groves){
     const distance=Math.min(gap(p,g.box),target&&target!==p?gap(target,g.box):Infinity)
     const near=distance<(compact?(g.near?42:32):(g.near?62:48))
     if(near===g.near)continue
     const obj=g.mesh
     if(obj){
       g.bounds[+g.near]=obj.boundingSphere
       obj.geometry=plantShape(g.kind+(near?0:2))
       obj.boundingSphere=g.bounds[+near]??null
       if(!obj.boundingSphere)obj.computeBoundingSphere()
       stats.swaps++
     }
     g.near=near
   }
 }
 // Index the possible visibility sets of both bridge joints once.
 // Their rectangles include the full lateral trigger and the 6 m skirt.
 // Other world cells cannot become visible until the traveller leaves it.
 function jointTiles(lo,hi){
   return tiles.filter(c=>{
     const b=c.bounds
     const dx=Math.max(0,b[0]-8,-8-b[2])
     const dz=Math.max(0,b[1]+islandZ-hi,lo-islandZ-b[3])
     return dx*dx+dz*dz<=(c.range+6)**2
   })
 }
 const portJoint=jointTiles(bridgeStart,bridgeStart+18)
 const islandJoint=jointTiles(bridgeEnd-13,bridgeEnd+13)
 function covered(p,band){
   for(let i=0;i<band.length;i++){
     const c=band[i]
     if(!c.node&&gap(p,c.bounds)<=c.range+6)return false
   }
   return true
 }
 function visibleAt(p){
   stats.visible=0
   for(let i=0;i<loaded.length;i++){
     const c=loaded[i]
     c.node.visible=gap(p,c.bounds)<=c.range+6
     stats.visible+=+c.node.visible
   }
 }
 let settleFrames=0,previousX,previousZ,still=0
 function update(p,target,budget=compact?1.6:2.2,commit=false){
   // Cap the extra time requested by a blocking portal transfer.
   if(commit)budget=Math.min(budget,2.5)
   const begin=clock()
   if(pending&&!packet&&begin-sentAt>1500)stop()
   let ahead=p
   if(p.z>540&&p.z<850){focus.x=p.x;focus.z=Math.min(850,p.z+88);ahead=focus}
   let next=null,priority=Infinity,discard=null,ready=true,farthest=0,missing=false
   // Preserve existing coverage over both expansion joints. On a cold
   // spawn or after a jump, visible gaps always override the hold.
   const joint=Math.abs(p.x-bridgeX)<8&&((p.z>=bridgeStart&&p.z<=bridgeStart+18)||Math.abs(p.z-bridgeEnd)<=13)
   // On return the fourth span can cross its retirement line inside
   // the turn. Defer background work there just as at a covered joint.
   still=previousX===p.x&&previousZ===p.z?Math.min(3,still+1):0
   previousX=p.x;previousZ=p.z
   const hold=settleFrames>0||(joint||inBend(p))&&still<3
   if(settleFrames)settleFrames--
   stats.resident=stats.visible=stats.built=stats.retired=stats.warmed=stats.work=stats.swaps=0
   stats.last=''
   const night=uniforms.lampLevel?.value??0
   glow.color.setRGB(.72+night*2.15,.72+night*1.43,.68+night*.96)
   // Keep the exact visible set. Skip priority sorting, atlas painting,
   // LOD swaps and eviction while crossing a covered joint. A cold start,
   // missing cell or explicit transfer still takes the full update path.
   stats.jointFast=false
   if(joint&&hold&&!target){
     const band=p.z<bridgeEnd-13?portJoint:islandJoint
     if(covered(p,band)){
       visibleAt(p)
       stats.held=stats.jointFast=true
       stats.candidates=band.length
       stats.resident=loaded.length
       stats.queued=+(!!job||!!pending)
       stats.worker=!!worker
       stats.ms=clock()-begin
       return true
     }
   }
   if(!atlas&&typeof document!=='undefined'&&(p.z>125||target?.z>760))atlas=signs()
   atlas?.step();atlas?.update(night)
   const awake=islandResident||pending||job||p.z>=wakeZ||target?.z>=wakeZ
   const limit=awake?tiles.length:bridgeCount
   stats.candidates=limit
   for(let i=0;i<limit;i++){
     const c=tiles[i]
     const r=gap(p,c.bounds),to=target===p?r:target?gap(target,c.bounds):Infinity
     const lead=ahead===p?r:Math.min(r,gap(ahead,c.bounds))
     const range=c.range
     c.distance=r
     c.excess=Math.min(lead,to)-range
     if(c.node){
       const visible=r<=range+6
       c.node.visible=visible
       if(visible||to<=range+6)plants(c,p,target)
       stats.visible+=+visible
       stats.resident++
       if(c.excess>(c.mainland?130:78)&&c.excess>farthest){discard=c;farthest=c.excess}
     }else{
       // Ready must match show(), including the six-metre visibility skirt.
       // A landing can immediately turn back across the joint. Include
       // the bridge's existing 42 m prefetch belt before releasing input.
       const landingRange=range+(i<bridgeCount?42:6)
       if(to<=landingRange)ready=false
       if(r<=range+6)missing=true
       const score=r<=range+6?r-range-300:to<=landingRange?to-landingRange-40:
         i<bridgeCount&&r<=landingRange?r-landingRange-10:lead-range
       if(c!==pending&&score<=(c.mainland?90:42)&&score<priority){priority=score;next=c}
     }
   }
   // Keep the packet owned by its tile while pausing. An explicit new
   // transfer never waits on this guard, even on the first frame back.
   stats.held=!!(commit&&ready||hold&&!target&&!missing)
   if(stats.held){
     stats.queued=+(!!job||!!pending)
     stats.worker=!!worker
     stats.ms=clock()-begin
     return ready
   }
   // Keep at most one outstanding packet, including the generator path.
   // A cancelled trip cannot attach a late result to a different district.
   const stale=c=>c.excess>(c.mainland?130:60)
   if(job&&stale(job.tile)){job=null;stats.stale++}
   const following=next
   if(packet){
     if(!stale(pending))next=pending
     else{packet=null;stats.stale++}
     pending=null
   }
   function dispatch(tile){
     pending=tile;sentAt=begin
     try{worker.postMessage({name:tile.name,ids:tile.ids,dunes:tile.dunes})}catch{stop()}
   }
   if(next&&worker&&!packet&&!pending)dispatch(next)
   if(!worker&&!packet&&(job||next)){
     job??={tile:next,steps:tileSteps(data,next)}
     next=job.tile
     // Always progress at least one primitive group even on a slow frame.
     // The step cap also bounds work when the browser coarsens its timer.
     do{
       const part=job.steps.next()
       stats.work++
       if(part.done){packet=part.value;job=null;break}
     }while(stats.work<96&&clock()-begin<budget)
   }
   // A cold portal can reach street signs before the last row has been
   // painted. Hold the single packet instead of flushing every row at once.
   // Don't stack a GPU upload on top of a full geometry time slice.
   // A held packet never waits a second time on account of CPU work.
   if(packet&&((packet.labels.length&&atlas&&!atlas.ready)||
     (stats.work&&clock()-begin>=budget*.75)))pending=next
   else if(packet){
     plants(next,p,target)
     attach(next,packet)
     packet=null
     next.node.visible=next.distance<=next.range+6
     stats.built=1;stats.last=next.name;stats.resident++;stats.visible+=+next.node.visible
     // One offscreen pass per mounted tile. Hidden cells and portal
     // destinations have their GPU buffers before first visible use.
     if(!next.node.visible||target||next.name.startsWith('bridge-')){
       const list=canopy?next.node.children.filter(m=>m.userData.plant==null):next.node.children
       stats.warmed=+warmBatches(city,list)
     }
     // A completed packet frees the one worker slot immediately. The
     // priority scan already omitted that tile, so no duplicate requests.
     if(worker&&following)dispatch(following)
   }
   if(discard&&(!stats.built&&!stats.work||clock()-begin<budget)){
     retire(discard);stats.resident--;stats.retired=1
   }
   stats.queued=+(!!job||!!pending)
   stats.worker=!!worker
   stats.ms=clock()-begin
   return ready
 }
 function show(p){
   settleFrames=3
   visibleAt(p)
 }
 function dispose(){
   stop()
   canopy?.dispose()
   for(const c of tiles)if(c.node)retire(c)
   for(const geo of shared)geo.dispose()
   atlas?.dispose();solid.uniforms.islandSpill.value.dispose();solid.dispose();glow.dispose()
   root.removeFromParent()
 }
 return {root,stats,update,prepare,show,dispose}
}
