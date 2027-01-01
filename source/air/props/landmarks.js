import * as T from 'three'
import {data} from '../../island.js'
import {bridgeSection,shoreLife} from '../../islandDraw.js'
import {marinaBounds} from '../../islandZones.js'
import {pierCentres} from '../../portSurface.js'
import {lampXs} from '../../harborRoad.js'
import {streetLights,roadZ} from '../../crossing.js'
import {roofEdges} from './cityFinish.js'
import {finish} from './finish.js'
import {signals} from './lights.js'

const steel=0x345165,cap=0xd2d9d2,bronze=0xb56b39,amber=0xffca78,ice=0x6af8ff
const [ox,oy,oz]=data.origin

// Six faces go straight into a shared indexed batch, including the box data
// left separate by the island painter. No per-post meshes or geometries.
function box(g,x,y,z,w,h,d,c){
 const a=x-w/2,b=x+w/2,k=z-d/2,l=z+d/2
 const low=y-h/2,high=y+h/2
 const top=[[a,high,k],[a,high,l],[b,high,l],[b,high,k]]
 const bottom=[[a,low,k],[a,low,l],[b,low,l],[b,low,k]]
 g.face(top,c);g.face(bottom,c)
 for(let i=0;i<4;i++){
   const j=(i+1)%4
   g.face([top[i],top[j],bottom[j],bottom[i]],c)
 }
}

function coping(g,group,port){
 const {x,y,z}=group.position
 function strip(a,h,b,u,k,v){
   const length=Math.hypot(u-a,v-b)
   const dx=(b-v)*.096/length,dz=(u-a)*.096/length
   function at(t,side,lift){
     return [x+(t?u:a)+dx*side,y+(t?k:h)+lift,z+(t?v:b)+dz*side]
   }
   // Dark drip edge below a chalk parapet cap. Close both sides.
   for(const s of [-1,1])g.face([at(0,s,-.17),at(1,s,-.17),at(1,s,.11),at(0,s,.11)],steel)
   g.face([at(0,-1,.11),at(1,-1,.11),at(1,1,.11),at(0,1,.11)],cap)
 }
 for(const mesh of group.children){
   if(!mesh.isMesh||mesh.userData.near||mesh.isInstancedMesh)continue
   roofEdges(mesh.geometry,port,strip)
 }
}

function portLights(port,coast,add){
 if(port.children.length){
   const {x,z}=port.position
   add(x+62,14.2,z+48,11,amber,5.8,1.14)
   for(const u of lampXs)add(x+u,5.62,z+1.02,3.9,amber)
   for(const u of pierCentres)for(const s of [-1,1]){
     add(x+u+s*1.5,2.19,z+25.4,2.8,amber)
     for(let j=0;j<4;j++)add(x+u+s*1.75,2.06,z+.6+6*j,1.7,s>0?amber:ice,0,.15,true)
   }
 }
 // Find the existing lamp housings on the sloping coast, without a second
 // ground sampler or loading the port runtime into the exterior module.
 const p=coast.children[1]?.geometry?.attributes.position
 if(!p)return
 for(const x of streetLights){
   let top=0
   const z=roadZ-3.1
   for(let i=0;i<p.count;i++)if(Math.abs(p.getX(i)-x)<.4&&Math.abs(p.getZ(i)-z)<.26)
     top=Math.max(top,p.getY(i))
   if(top>4)add(x,top-.14,z,3.4,amber,0,.39)
 }
}

function arch(g,add){
 const at=(s,x,y)=>[x,bridgeSection(data,s).y+y,data.bridge.start+s]
 for(const sign of [-1,1]){
   const x=sign*5.66
   for(let s=324;s<400;s+=4){
     const rise=1.1+21.5*(1-((s-360)/40)**2)
     // Bronze collars on both ends of the original suspension rods.
     for(const y of [.23,rise-.96])g.pipe(at(s,x,y),at(s,x,y+.42),.16,bronze,6,.135)
     g.pipe(at(s,x,.65),at(s,x,.78),.126,cap,6)
     if(s%8===0){
       const [u,y,v]=at(s,x+sign*.61,rise)
       box(g,u,y,v,.16,.52,.59,steel)
       box(g,u+sign*.095,y,v,.09,.19,.38,amber)
     }
   }
   const [u,y,v]=at(360,x,23.33)
   add(ox+u,y+oy,v+oz,4.8,0xff6244,4.6,.38)
 }
}

// A folded rubbing plate over a steel web. Both ends meet the existing
// pontoon / deck faces. Keep all the hardware below the walkable surface.
function brace(g,x,z,s){
 function side(t){
   const at=(u,y,v)=>[x+s*u,y,z+t*v]
   const foot=at(6.45,.63,.26),head=at(7.8,1.84,.26)
   const low=at(6.45,.52,.17),high=at(7.92,1.84,.17)
   g.face([foot,head,at(6.45,1.84,.26)],steel)
   g.face([foot,head,high,low],0x182937)
   return [low,high]
 }
 const [a,b]=side(-1),[c,d]=side(1)
 g.face([a,b,d,c],0xed892d)
}

function service(g,add){
 for(const [x,z] of [[116,316],[256,616]]){
   for(const s of [-1,1]){
     for(const dz of [-7.5,0,7.5])brace(g,x,z+dz,s)
     for(const t of [-1,1])add(x+s*7.76,3.48,z+t*9.75,2.5,ice,0,.31)
     // Slender spar marks outside the deck. The dark stem spans the swell.
     const a=x+s*13,b=z+s*15
     // Join open rings from the submerged keel up to the sealed lantern.
     const tier=(y,k,r,t,c,sealed=false)=>g.pipe([a,y,b],[a,k,b],r,c,8,t,sealed)
     tier(-1.64,.67,.34,.53,steel)
     tier(.67,1.16,.53,.24,s===1?0xdb492a:0x249887)
     tier(1.16,1.34,.24,.108,cap)
     tier(1.34,1.98,.108,.082,steel)
     tier(1.98,2.21,.15,.15,amber,true)
     add(a,2.14,b,3.45,s===1?0xff6338:ice,3.85,.19)
   }
 }
}

function pier(g,p){
 const [x,z]=p.p,[dx,dz]=p.dir
 const run=p.length-p.w/2
 // Butt the two spans together, so the cap never shares a coplanar top.
 function timber(a,b,w,d){
   box(g,a,data.level-.31,b,w,.59,d,w>d?0xbc8957:0xb78053)
   for(const side of [-1,1]){
     const along=w>d
     box(g,a+(along?0:side*w*.48),data.level+.012,b+(along?side*d*.48:0),
       along?w:.13,.058,along?.13:d,0xe0bb81)
   }
 }
 timber(x+dx*run/2,z+dz*run/2,dx?run:p.w,dx?p.w:run)
 timber(x+dx*p.length,z+dz*p.length,dx?p.w:p.head,dx?p.head:p.w)
}

function waterfront(batch,mount,add){
 const bounds=data.piers.map(marinaBounds)
 const groups=[batch(),...data.piers.map(()=>batch())]
 function zone(x,z){
   const id=bounds.findIndex(([a,b,c,d])=>x>=a&&x<=c&&z>=b&&z<=d)
   return groups[id+1]
 }
 const [x,z]=data.light,y=data.level
 const g=zone(x,z)
 // Reuse the actual tiers, balcony and lens. Lamps and piles below are
 // assigned to the same marina cells as the streamer.
 shoreLife(g,{pipe:(a,b,r,c,n)=>g.pipe(a,b,r,amber,n)},
   {...data,piers:[],lamps:[],aabbs:[],umbrellas:[]})
 for(const row of g.boxes)box(g,...row)
 add(x+ox,y+oy+25.12,z+oz,14,amber,6.4,2.18)
 data.piers.forEach((p,i)=>pier(groups[i+1],p))
 for(const [a,b,c,d,,kind] of data.aabbs)if(kind==='pile'){
   const u=(a+c)/2,v=(b+d)/2,m=zone(u,v)
   m.pipe([u,-.49,v],[u,y+.77,v],.16,0x795539,5)
   box(m,u,y+.78,v,.29,.16,.29,amber)
   add(u+ox,y+oy+.79,v+oz,2,amber,0,.23,true)
 }
 data.lamps.forEach(([u,v],i)=>{
   const m=zone(u,v)
   m.pipe([u,y-.09,v],[u,y+4.09,v],.103,steel,4,.075)
   box(m,u,y+4.29,v,.48,.68,.48,amber)
   add(u+ox,y+oy+4.29,v+oz,3.2,amber,0,.37,i%3!==0)
 })
 groups.forEach((m,i)=>mount(m,i?'外码头 '+i:'西礁灯塔与街灯',i?'marina-'+(i-1):'waterfront'))
}

// All decorations live outside the survey groups. A streamed tile replaces
// its exact counterpart. Only accents absent from both models persist.
export function landmarks(env,port,coast,street,spans,owned,batch){
 const group=new T.Group(),lights=signals(env)
 group.name='海峡 · 外景装饰'
 const mat=finish(env,'HARDWARE')
 owned.add(mat)
 const byCell=new Map()
 function mount(g,name,cell='',fine=false,local=true){
   if(!g.count)return
   const mesh=new T.Mesh(g.geo(),mat)
   mesh.name=name
   if(local)mesh.position.set(ox,oy,oz)
   group.add(mesh)
   if(cell)byCell.set(cell,mesh)
   mesh.userData.fine=fine
   mesh.visible=!fine
   return mesh
 }
 const trim=batch()
 coping(trim,street,false)
 const roofs=mount(trim,'建设路 · 女儿墙','',true,false)
 const stores=batch()
 coping(stores,port,true)
 mount(stores,'丰城港 · 仓檐','',true,false)
 portLights(port,coast,lights.add)
 const marks=batch()
 service(marks,lights.add)
 mount(marks,'检修区 · 杆形浮标','',false,false)
 const stays=batch()
 arch(stays,lights.add)
 mount(stays,'主拱 · 吊索锚具','',true)
 for(const [name,rows] of spans){
   const m=batch()
   for(const [x,y,z,w,h,d,c] of rows){
     const lamp=c===16760676||c===16762995
     if(lamp)lights.add(ox+x,oy+y,oz+z,w>.6?3.3:2.7,amber,0,w>.6?.39:.77,w<.6)
     if(w<.2)continue
     box(m,x,y,z,w,h,d,lamp?amber:c)
   }
   mount(m,'桥梁构件 '+name,name,true)
 }
 waterfront(batch,mount,lights.add)
 const halos=lights.build()
 group.add(halos.mesh)
 owned.add(halos.mesh.material)
 return {group,update(fine,near){
   for(let i=0;i<group.children.length;i++){
     const mesh=group.children[i]
     mesh.visible=fine||!mesh.userData.fine
   }
   if(roofs)roofs.visible=fine&&street.visible
   for(let i=0;i<near.length;i++)if(near[i].visible){
     const proxy=byCell.get(near[i].name)
     if(proxy)proxy.visible=false
   }
   halos.update(fine)
 },dispose(){
   for(const m of group.children)m.geometry.dispose()
   halos.mesh.dispose()
 }}
}
