import * as T from 'three'
import {data,bridgeStart,bridgeEnd} from '../../island.js'
import {groundSteps} from '../../islandLandscape.js'
import {painter,bridge,boxOf} from '../../islandDraw.js'
import {conchPlan} from '../../conchHouse.js'
import {platforms} from './platforms.js'
import {house,houseGeometry} from './architecture.js'
import {finish} from './finish.js'
import {cityFinishes} from './cityFinish.js'
import {landmarks} from './landmarks.js'

// Keep the street's real roofs, shop fronts, trees, road and lit windows.
// Use a separate index so ground culling and draw ranges remain untouched.
function skyline(chunks){
 const street=new T.Group()
 street.name='建设路 · 夜市'
 for(const c of chunks){
   if(c.crowd||c.bike>=0||c.kind==='shadow'||c.kind==='glass')continue
   const src=c.mesh.geometry
   if(!src.index)continue
   const g=new T.BufferGeometry()
   for(const [key,a] of Object.entries(src.attributes))g.setAttribute(key,a)
   const index=src.index.array,limit=Math.min(index.length,c.large??Infinity)
   if(c.kind==='solid'&&c.texture===-1&&!c.facade){
     const p=src.attributes.position.array,keep=[]
     // Ignore screws, furniture and interior details smaller than a pixel.
     for(let i=0;i<limit;i+=3){
       const a=index[i]*3,b=index[i+1]*3,d=index[i+2]*3
       const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
       const u=p[d]-p[a],v=p[d+1]-p[a+1],w=p[d+2]-p[a+2]
       if((y*w-z*v)**2+(z*u-x*w)**2+(x*v-y*u)**2>.008)
         keep.push(index[i],index[i+1],index[i+2])
     }
     g.setIndex(keep)
   }else{
     g.setIndex(src.index)
     g.userData.borrowedIndex=true
     g.setDrawRange(0,limit)
   }
   g.boundingBox=c.box;g.boundingSphere=src.boundingSphere
   const mesh=new T.Mesh(g,c.mesh.material)
   mesh.userData.near=c.facade||c.texture>=0&&c.kind!=='road'
   street.add(mesh)
 }
 return street
}

// The ground streamer only owns a neighbourhood. Fill absent cells from
// the same coastline, road data, bridge profile and 414 building footprints.
// Swap by cell name so the two versions never fight for the depth buffer.
function distantCells(env,owned,batch,spans){
 const far=new T.Group()
 far.position.set(...data.origin)
 const land=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.83})
 const homes=finish(env,'HOUSE'),span=finish(env,'BRIDGE')
 owned.add(land).add(homes).add(span)
 function add(name,geo,material){
   const mesh=new T.Mesh(geo,material)
   mesh.name=name
   far.add(mesh)
 }
 const soil=batch()
 for(const _ of groundSteps(data,soil)){}
 add('ground',soil.geo(),land)
 const blocks=new Map()
 data.buildings.forEach((b,i)=>{
   const [x,z,u,v]=boxOf(b.p),name='block-'+Math.floor((x+u)/160)*80+':'+Math.floor((z+v)/160)*80
   if(!blocks.has(name))blocks.set(name,{g:batch(),chart:[]})
   const plan=conchPlan(data,b,i)
   // architecture() gives even imported flat footprints a pitched tin
   // roof. Keep that ridge identical through the near/far handover.
   house(blocks.get(name),b,plan,data.level,i)
 })
 for(const [name,cell] of blocks)add(name,houseGeometry(cell),homes)
 for(let s=0;s<bridgeEnd-bridgeStart;s+=80){
   const g=batch()
   bridge(g,g,data,s,s+80)
   spans.set('bridge-'+s,g.boxes)
   add('bridge-'+s,g.geo(),span)
 }
 return far
}
export function createExteriors(root,city,env){
 const owned=new Set(),spans=new Map()
 const {batch}=painter({Color:T.Color,Vector2:T.Vector2,Vector3:T.Vector3,
   ShapeUtils:T.ShapeUtils,BufferGeometry:T.BufferGeometry,Float32BufferAttribute:T.Float32BufferAttribute})
 const port=new T.Group(),coast=new T.Group()
 port.position.copy(city.harborCover.group.position)
 for(const source of city.harborCover.meshes)if(source.visible)port.add(source.clone())
 for(const source of city.coastExterior){
   const m=source.clone()
   m.visible=true
   coast.add(m)
 }
 const street=skyline(city.chunks),far=distantCells(env,owned,batch,spans)
 const coatings=cityFinishes(env,owned)
 for(const mesh of port.children)coatings.apply(mesh,true)
 for(const mesh of street.children)if(!mesh.material?.defines?.ROAD_SURFACE)coatings.apply(mesh,false)
 const floats=platforms()
 // Preserve the entire support mesh, down to the painted H and ring.
 floats.material.dispose()
 floats.material=finish(env,'DECK')
 owned.add(floats.material)
 const decor=landmarks(env,port,coast,street,spans,owned,batch)
 root.add(floats,port,coast,street,decor.group,far)
 const cells=new Map(far.children.map(m=>[m.name,m]))
 let disposed=false
 return {port,coast,street,far,floats,update(f,islandRoot){
   coatings.turn(env.time?.value??f.time??0)
   const near=islandRoot.children
   for(let i=0;i<far.children.length;i++)far.children[i].visible=true
   for(let i=0;i<near.length;i++)if(near[i].visible){
     const mesh=cells.get(near[i].name)
     if(mesh)mesh.visible=false
   }
   street.visible=f.z<650
   decor.update(env.detail.value>.5,near)
   if(street.visible)for(let i=0;i<street.children.length;i++){
     const m=street.children[i]
     m.visible=!m.userData.near||m.geometry.boundingBox.distanceToPoint(f)<(env.detail.value?123:76)
   }
 },dispose(){
   if(disposed)return
   disposed=true
   root.remove(floats,port,coast,street,decor.group,far)
   decor.dispose()
   floats.geometry.dispose()
   for(const m of far.children)m.geometry.dispose()
   // Three r171 removes every attached buffer from WebGLAttributes on
   // dispose. Detach the ground-owned channels and any shared index first.
   for(const {geometry:g} of street.children){
     for(const key in g.attributes)if(key!=='paneChart')g.deleteAttribute(key)
     if(g.userData.borrowedIndex)g.setIndex(null)
     g.dispose()
   }
   for(const group of [coast,port])group.traverse(m=>{if(m.isInstancedMesh)m.dispose()})
   for(const material of owned)material.dispose()
 }}
}
