import * as T from 'three'
import {streetRay} from '../../streetRay.js'
import {island} from '../../island.js'
import {seam,offsetZ} from '../../crossing.js'
import {airspace} from './clearance.js'

// Query the stable exterior batches even while another LOD is being drawn.
// All batches are in group-local metres. Reuse the street block index with
// independent, double-sided collision views. No copy of the vertex buffers.
function shell(meshes,offset=new T.Vector3()){
 const local=new T.Ray()
 const chunks=[]
 for(const m of meshes){
   if(!m.isMesh||m.isInstancedMesh)continue
   const g=m.geometry
   if(!g.boundingBox)g.computeBoundingBox()
   const mesh=new T.Mesh(g,{side:T.DoubleSide})
   chunks.push({mesh,box:g.boundingBox})
 }
 const cast=streetRay(chunks)
 return (ray,limit)=>{
   local.copy(ray).origin.sub(offset)
   return cast(local,limit)
 }
}

// The district owns a rectangle of open sea. Collision must be available
// before its first visual tile arrives and stay stable across tile swaps.
function districtLayer(district){
 const {origin,bounds}=district.config
 const left=origin.x+bounds.minX,right=origin.x+bounds.maxX
 const north=origin.z+bounds.minZ,south=origin.z+bounds.maxZ
 const inside=(x,z,pad=0)=>x>=left-pad&&x<=right+pad&&z>=north-pad&&z<=south+pad
 // All houses face +/-90 degrees. Include door and roof overhang in the
 // footprint, and reserve the dome for low flight without offering a pad.
 const houses=district.buildings.map(b=>{
   const x=origin.x+b.x,z=origin.z+b.z,w=b.sz/2+.18,d=b.sx/2+.18
   const roof=b.roof==='dome'?Math.min(b.sx,b.sz)*.47:b.height*.11
   return new T.Box3(new T.Vector3(x-w,origin.y,z-d),new T.Vector3(x+w,origin.y+b.y+b.height+roof,z+d))
 })
 const top=Math.max(origin.y+34,...houses.map(b=>b.max.y))
 const volume=new T.Box3(new T.Vector3(left,origin.y,north),new T.Vector3(right,top,south))
 const point=new T.Vector3()
 function surface(x,z){
   if(!inside(x,z))return
   const q=district.surfaceAt(x,z)
   if(!q||q.world.y<=0)return
   const house=houses.find(b=>x>=b.min.x&&x<=b.max.x&&z>=b.min.z&&z<=b.max.z)
   // Above mean sea level the hull stops, but feet need to clear the swell.
   return {kind:'santorini',y:house?Math.max(q.world.y,house.max.y):q.world.y,
     walkable:q.walkable&&!house&&q.world.y>1.5}
 }
 function trace(ray,limit){
   let start=0
   if(!volume.containsPoint(ray.origin)){
     if(!ray.intersectBox(volume,point))return limit
     start=ray.origin.distanceTo(point)
     if(start>=limit)return limit
   }
   for(const house of houses)if(ray.intersectBox(house,point))limit=Math.min(limit,ray.origin.distanceTo(point))
   for(let t=start;t<limit;t+=.35){
     ray.at(t,point)
     if(t>start&&!volume.containsPoint(point))break
     if(point.y<=origin.y+district.heightAt(point.x-origin.x,point.z-origin.z))return t
   }
   return limit
 }
 // Same climb gradient as the host clearance field, for guided overflight.
 function floor(x,z){
   const dx=Math.max(left-x,0,x-right),dz=Math.max(north-z,0,z-south)
   return top+9-.29*Math.hypot(dx,dz)
 }
 return {surface,trace,floor,inside}
}

export function survey(terrain,{street,port,coast,far,floats},height,offshore,district){
 const extension=district&&districtLayer(district)
 const ridge=shell([terrain.rock])
 const market=shell([...street.children,...coast.children])
 const harbor=shell(port.children,port.position)
 const blocks=shell(far.children,far.position)
 const deck=shell([floats])
 // Never keep a retired tile alive. Recheck detailed roofs and galleries
 // after the streamer swaps cells, even during the final descent.
 const cache=new WeakMap(),near=[],samples=new Map()
 let version=0
 function sync(){
   if(!offshore)return
   let n=0
   for(const cell of offshore.children){
     if(!cell.visible||cell.name==='ground')continue
     let cast=cache.get(cell)
     if(!cast){
       cast=shell(cell.children,offshore.position)
       cache.set(cell,cast)
     }
     if(near[n]!==cast){samples.clear();version++}
     near[n++]=cast
   }
   if(n!==near.length){samples.clear();version++}
   near.length=n
 }
 function structures(ray,limit){
   let d=blocks(ray,harbor(ray,market(ray,limit)))
   if(near.length&&Math.max(ray.origin.z,ray.origin.z+ray.direction.z*d)>75)
     for(const cast of near)d=cast(ray,d)
   return d
 }
 function trace(ray,limit){
   const d=deck(ray,structures(ray,ridge(ray,limit)))
   return extension?extension.trace(ray,d):d
 }
 const down=new T.Ray(new T.Vector3(),new T.Vector3(0,-1,0))
 function read(x,z){
   if(x<airspace.west||x>airspace.east||z<airspace.north||z>airspace.south)return
   const extra=extension?.surface(x,z)
   if(extra)return extra
   down.origin.set(x,200,z)
   const platform=200-deck(down,200)
   if(platform>0)return {kind:'platform',y:platform}
   const zone=island.zone(x,z)
   const streetLand=Math.abs(x)<18&&z>=-205&&z<64
   const coastLand=x>=-24&&x<seam&&z>=(x>=18?34:64)&&z<=102
   const portLand=x>=seam&&x<=seam+140&&z>=offsetZ-70&&z<=offsetZ+52
   const native=zone?zone!=='sea':streetLand||coastLand||portLand
   const ground=native?height(x,z):0
   const rock=200-ridge(down,200)
   const top=200-structures(down,200)
   if(rock>.15&&rock>top&&(!native||rock>ground+.24))return {kind:'ridge',y:rock}
   if(top>Math.max(.24,ground+.35))return {kind:'roof',y:top}
   if(native&&Number.isFinite(ground)&&(ground>.1||streetLand||coastLand&&z<84))
     return {kind:zone==='pier'||portLand&&z>offsetZ?'pier':zone==='bridge'?'bridge':'street',y:ground}
   // Out of bounds returns undefined. A ray which reaches sea level
   // inside the map is navigable, subject to a footprint/shore check.
   return {kind:'water',y:0}
 }
 function surface(x,z){
   const key=x+','+z
   if(samples.has(key))return samples.get(key)
   if(samples.size>=128)samples.clear()
   const q=read(x,z)
   samples.set(key,q)
   return q
 }
 const floor=extension?(x,z)=>Math.max(terrain.floor(x,z),extension.floor(x,z)):terrain.floor
 return {sync,surface,trace,floor,inDistrict:extension?.inside,get version(){return version},wooded:terrain.wooded}
}
