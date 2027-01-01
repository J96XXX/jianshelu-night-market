import {unpackJSON} from './bytes.js'
import {createMapRuntime,bridgeSection} from '../maps-expansion/map-module.js'
import {beachBounds} from './islandBeach.js'
import archive from './islandDatabase.js'

export const data=unpackJSON(archive)
// Flare the entrance into two lanes, retaining the fishing channel. The runtime
// wall, worker tiles and fallback all consume this same profile.
for(const section of data.bridge.profile)if(section[0]<60)section[2]=3.32
// The westernmost parasol had a lounger over the sloping sand skirt.
// Move the pole and its collision point together, leaving the archive intact.
const edge=data.umbrellas.findIndex(([x,z])=>x===-229&&z===-6)
if(edge!==-1){
 data.umbrellas[edge][0]+=1.9
 const pole=data.aabbs.find(b=>b[5]==='shade'&&b[6]===edge)
 pole[0]+=1.9;pole[2]+=1.9
}
// Add the furniture to the existing 16 m grid once. Keep the OSM archive
// and the worker input unchanged and avoid scanning every chair on a step.
export const island=createMapRuntime({...data,aabbs:data.aabbs.concat(beachBounds(data))})
export const [bridgeX,,islandZ]=data.origin
export const bridgeStart=islandZ+data.bridge.start,bridgeEnd=islandZ+data.bridge.end
export const section=z=>bridgeSection(data,z-bridgeStart)
export const {npcs,shops,portals,spawns,games}=island.points
export const spawn=id=>spawns.find(p=>p.id===id)
export const portalAt=p=>portals.find(q=>Math.hypot(q.x-p.x,q.z-p.z)<=q.r)
export const district=p=>p.z<bridgeStart?null:island.zone(p.x,p.z)
export function islandName(p){
 const k=district(p)
 return k==='bridge'?data.bridge.name:k==='land'||k==='pier'?'西礁岛':''
}

const labels={bar:'日落酒吧',florist:'鲜花礼品',restaurant:'海湾鲜烤',supermarket:'岛民百货',souvenir:'海螺礼品',
 clothes:'海风衣坊',bistro:'码头小馆',bait:'海钓用品',second_hand:'中古衣铺',nightclub:'棕榈俱乐部',beauty:'海岛美妆',
 juice:'鲜榨果汁',record:'黑胶唱片',ice:'椰子冰屋',market:'码头百货',bakery:'晨光面包房',oyster:'生蚝小馆',
 surf:'冲浪运动',cafe:'阳光咖啡',diner:'老城餐馆'}
// Keep OSM building indices separate from tasting IDs and interior doors.
export const stores=shops.map(({id,type,...q})=>({...q,building:id,type,name:'西礁 · '+labels[type]}))
export function shopNear(p,yaw,clear){
 if(p.z<bridgeEnd)return
 let best,range=1.65
 for(const q of stores){
   const dx=q.x-p.x,dz=q.z-p.z,r=Math.hypot(dx,dz)
   if(r>=range||Math.cos(q.a-yaw)<-.1||!clear(p,q))continue
   best=q;range=r
 }
 return best
}

// Check again at commit time. A returning player may have parked at the exit.
export function landing(world,contacts,to,v){
 const q=spawn(to)
 if(!q)return
 const step=to==='approach'?1:-1
 for(const offset of [0,5,10,15]){
   const z=q.z+offset*step,x=q.x
   if(portals.some(t=>Math.hypot(x-t.x,z-t.z)<=t.r+.5))continue
   if(v?!world.fits(v,x,z,q.a):world.blocked(x,z))continue
   const length=v?(v.model?.profile?.bumper??.65):0
   let free=true
   for(let j=-length;j<=length+.01;j+=.45){
     for(const k of v?.car?[-.6,0,.6]:[0])if(!contacts.free(x+k,z+j))free=false
   }
   if(free)return {x,z,a:q.a}
 }
}

export function islandCover({origin:o,direction:d},max){
 if(Math.max(o.z,o.z+d.z*max)<bridgeStart)return max
 for(let t=.05;t<max;t+=.16){
   const z=o.z+d.z*t
   if(z>=bridgeStart&&island.wall(o.x+d.x*t,z,.045,o.y+d.y*t))return t
 }
 return max
}
