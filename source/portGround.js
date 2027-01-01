import {atWindow} from './seaWindow.js'
import {apron,apronLight,gateFoot} from './harborRoad.js'
import {island,bridgeEnd,bridgeX,islandZ} from './island.js'
import {stairBase,loftProbe} from './armory.js'
import {rooms,yard,highFittings,porchPosts,porchRails} from './homeLayout.js'
import {terraces,porch} from './hillSteps.js'
import {dock,atGate} from './passages.js'
import {terrainSurface,cargoShift} from './portSurface.js'
export {cargoShift}
import {gateX,gateZ,offsetX,offsetZ,seam,streetLights,roadZ,trees,parasols,clearRoad} from './crossing.js'
export * from './crossing.js'

const terrainNode = document.getElementById('portTerrain')
const {boxes, cylinders, samples} = JSON.parse(terrainNode.textContent)
terrainNode.remove()
for (const item of [...boxes.slice(10,36), ...cylinders.slice(21,27)]) {
  item[2]+=cargoShift(item[0],item[2])
}
export const harbor = {boxes, gateX, gateZ, offsetX, offsetZ, drums:cylinders.slice(21,27)}

const ground=terrainSurface(samples)
export const hillside=samples?terraces(boxes,ground):[]
// A tree's leaves are permeable. Only the original trunk touches the ground.
const trunks=cylinders.slice(27).filter(([x,,z])=>!clearRoad(x,z))
const [towerX,,towerZ,towerR]=cylinders[1]
export const floorY=1.858, lintel=4.2, doorHalf=2.05
export const sheds=boxes.slice(5,10).map(([x,,z,w,,d])=>({
 x,z,w,d,y:floorY,front:z+d/2,back:z-d/2,
 // Local x,z, width, depth, height, type. Shared with the instanced furniture.
 fittings:[[-w/2+1.28,0,1.46,d-2.4,3.55,'rack'],[w/2-1.28,-1.9,1.46,3.05,3.55,'rack'],
   [w/2-1.75,1.76,1.65,2.8,2.15,'lift'],[-w/2+2.88,-1.2,1.3,1.4,1.55,'cargo']]
}))
export const homeBay=sheds[4]
// Raise the timber finish above the terrain crown under the south window.
if(homeBay)Object.assign(homeBay,{y:floorY+.04,fittings:rooms,lit:true,tv:false,window:0,lower:false})
function shedAt(x,z){
 if(z> -9||z< -22)return
 return sheds.find(b=>Math.abs(x-b.x)<=b.w/2+.45&&Math.abs(z-b.z)<=b.d/2+.48)
}
const mix=(a,b,t)=>a+(b-a)*Math.min(1,Math.max(0,t))
const beachY=z=>1.736-(z-83)*.12
// The walkable slope runs out at the exposed rock face at the edge of
// the land mesh. Use the same profile for rendering, feet, tyres and cameras.
export function bank(x,z){
 return Math.max(-19-x+Math.sin(z*.38),39-z+Math.sin(x*.42))
}
// Blend the road into the original sloping western beach on both axes.
export function coastHeight(x,z){
 const rise=Math.min(1,Math.max(0,(x+z-66)/29))
 const y=z>=83?beachY(z):mix(.024+1.712*rise*rise*(3-2*rise),1.736,(z-76)/7)
 // West of the six-metre blend, the terrain sampler has zero weight.
 let level=y
 if(x>seam-6){
   const h=ground(x>=seam?x-offsetX:-70,z-offsetZ)
   const lip=Number.isFinite(h)?h:beachY(z)
   level=x>=seam?lip:mix(y,lip,(x-seam+6)/6)
 }
 if(x>=36&&x<=126&&Math.abs(z-roadZ)<4.8)
   level=mix(level,1.883,Math.min((x-36)/4,(126-x)/3,(4.8-Math.abs(z-roadZ))/.9))
 if(x<seam){
   const dune=Math.max(0,-9-x)*.21*Math.min(1,Math.max(0,(96-z)/12))
   level+=dune+Math.max(0,bank(x,z))*1.65*Math.min(1,(seam-x)/6)
 }
 return level+.012
}
export const rampDepth=1.16
export function rampHeight(b,x,side,t){
 const z=side>0?b.front:b.back
 return mix(b.y,ground(x,z+side*rampDepth)+.008,t)
}
export function portHeight(x,worldZ){
 const u=x-offsetX,v=worldZ-offsetZ
 if(u<-40&&Math.abs(v-gateZ)<5)return coastHeight(x,worldZ)
 if(v< -8&&v> -23)for(const b of sheds){
   const d=Math.abs(v-b.z)-b.d/2
   if(d<=rampDepth&&Math.abs(u-b.x)<=doorHalf)
     return rampHeight(b,u,Math.sign(v-b.z),d/rampDepth)+.012
   if(d<=0&&Math.abs(u-b.x)<b.w/2)return b.y+.012
 }
 const y=Math.max(ground(u,v),v< -29?porch(hillside,u,v)??-Infinity:-Infinity)
 return Number.isFinite(y)?y+.012:0
}
function rectangle(x,z,w,d,r){
 return Math.max(0,Math.abs(x)-w*.5)**2+Math.max(0,Math.abs(z)-d*.5)**2<r*r
}
// A follow camera probes the arm every 12 cm. Outside these fixed
// footprints skip the whole set, retaining the exact circle tests inside.
function footprint(items,pad){
 let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity
 for(const [x,z] of items){
   x0=Math.min(x0,x-pad);x1=Math.max(x1,x+pad)
   z0=Math.min(z0,z-pad);z1=Math.max(z1,z+pad)
 }
 return (x,z,r)=>x>=x0-r&&x<=x1+r&&z>=z0-r&&z<=z1+r
}
const nearWoods=footprint(trees,.28),nearShade=footprint(parasols,.08)
export function coastWall(x,z,r,eye){
 if(eye!==undefined&&eye<coastHeight(x,z)+.1)return true
 if(eye===undefined&&(bank(x,z)>-r||z>85&&coastHeight(x,z)<.12+r*.12))return true
 if(nearWoods(x,z,r))for(const [a,b,s] of trees)if(Math.abs(x-a)<r+.28&&(x-a)**2+(z-b)**2<(r+.19*s)**2)return true
 if(nearShade(x,z,r))for(const [a,b] of parasols)if((x-a)**2+(z-b)**2<(r+.07)**2)return true
 return false
}
export function lampWall(x,z,r){
 if(Math.abs(z-(roadZ-4.55))<r+.15)
   for(const a of streetLights)if((x-a)**2+(z-roadZ+4.55)**2<(r+.15)**2)return true
 return false
}
const garden=[...yard,...porchPosts,...porchRails]
export function portWall(worldX,worldZ,radius=.24,eyeY){
 const x=worldX-offsetX,z=worldZ-offsetZ
 const camera=eyeY!==undefined
 const surface=camera?ground(x,z):0
 if(camera&&eyeY<surface+.12)return true
 if(homeBay&&z>homeBay.front&&z<homeBay.front+1.3+radius&&Math.abs(x-homeBay.x)<7+radius){
   if(!(eyeY>homeBay.y+.15+radius)&&rectangle(Math.abs(x-homeBay.x)-4.42,z-homeBay.z-5.44,3.31,.4,radius))return true
   const u=Math.abs(x-homeBay.x),v=z-homeBay.z
   // The shingled brow and threshold lamp overhang the open aisle.
   if(camera&&u<6.44+radius&&v<6.12+radius&&eyeY>homeBay.y+2.81-radius&&eyeY<homeBay.y+3.13+radius)return true
   if(camera&&u<.38+radius&&Math.abs(v-5.22)<.15+radius&&Math.abs(eyeY-homeBay.y-2.66)<.08+radius)return true
   // The hanging tassel is at head height. Only the camera can reach
   // the wider shade above it, so retain the walkable strip beside it.
   const lantern=Math.hypot(u-2.55,v-5.5)
   if(lantern<.049+radius&&!(eyeY>homeBay.y+2.44+radius))return true
   if(camera&&lantern<.267+radius&&Math.abs(eyeY-homeBay.y-2.16)<.31+radius)return true
   if(garden.some(([u,v,w,d,h])=>!(eyeY>homeBay.y+h+radius)&&rectangle(x-homeBay.x-u,z-homeBay.z-v,w,d,radius)))return true
 }
 const bay=shedAt(x,z)
 if(bay){
   const dx=x-bay.x,dz=z-bay.z
   if(camera&&bay===homeBay&&dz>=4.5-radius&&Math.abs(dx)<6.38-radius&&eyeY>bay.y+3.66+2.62*(1-bay.window)+radius&&eyeY<bay.y+6.26-radius)return false
   const end=Math.abs(dz)>bay.d/2-.21-radius
   if(Math.abs(dx)>bay.w/2-.22-radius||end&&(Math.abs(dx)>doorHalf-radius||eyeY>lintel-radius))return true
   if(camera&&bay!==homeBay&&eyeY>6.09-radius)return true
   if(bay===homeBay){
     if(camera?loftProbe(dx,dz,radius,eyeY-bay.y):stairBase(dx,dz,radius))return true
     if(Math.abs(dz)>4.73-radius&&Math.abs(dx)>1.70-radius)return true
     if(camera&&highFittings.some(([x,z,w,d,h])=>eyeY<bay.y+h+radius&&rectangle(dx-x,dz-z,w,d,radius)))return true
   }
   return bay.fittings.some(([a,b,w,d,h])=>!(eyeY>bay.y+h+radius)&&rectangle(dx-a,dz-b,w,d,radius))
 }
 // The western edge of the baked atlas is no longer the edge of the world.
 // A tyre near the seam may straddle the old seawall atlas. Its entire
 // disc must fit between the real bridge kerbs before ignoring dry cells.
 if(z>=-2.4&&z<=0&&Math.abs(worldX-bridgeX)+radius<3)return false
 const joining=x< -68&&z> -46+radius&&z<12.9-radius
 const entry=z< -29?porch(hillside,x,z,radius,eyeY):undefined
 if(entry===true)return true
 if(apronLight(x,z,radius))return true
 if(entry===undefined&&!joining&&!apron(x,z,radius)&&dock.blocked(x,z,radius,camera&&eyeY>surface+1.35))return true
 // The full-height tower is closed, but the lower apron around it is walkable.
 if((x-towerX)**2+(z-towerZ)**2<towerR*towerR)return true
 if(atGate(z-gateZ,x-gateFoot,radius))return true
 for(let i=0;i<trunks.length;i++){
   const post=trunks[i],dx=x-post[0]
   if(Math.abs(dx)>post[3]+radius)continue
   const dz=z-post[2]
   if(dx*dx+dz*dz>=(post[3]+radius)**2)continue
   const bottom=post[1]-post[4]/2,top=bottom+post[4]
   const y=camera?eyeY:ground(x,z)
   if(y<top&&y+(camera?0:1.7)>bottom)return true
 }
 return false
}

// A missing atlas cell can also mean a wall. Test the actual sea surface
// against the terrain, decks and breakwater instead of using walkability.
export function openWater(x,z){
 if(z<offsetZ)return false
 const zone=island.zone(x,z)
 if(zone!==null){
   if(zone!=='sea')return false
   // Terrain extends to scale 1.04 below the water. Exclude the exposed
   // sand apron even though the walkable shoreline ends earlier.
   if(z>bridgeEnd-14&&island.zone(bridgeX+(x-bridgeX)/1.044,islandZ+(z-islandZ)/1.044)==='land')return false
   return true
 }
 if(z>offsetZ+52)return true
 if(x<seam)return coastHeight(x,z)<.072
 return !Number.isFinite(ground(x-offsetX,z-offsetZ))
}
// Probe the line's full sweep only when a cast starts. Walking prompts
// still use the inexpensive centre ray.
export function castSite(p,heading=p.a||0,casting=false){
 let fallback
 if(p.deck){
   if(!homeBay||homeBay.window!==1||!atWindow(p.x-offsetX-homeBay.x,p.z-offsetZ-homeBay.z))return null
   // Telescoping bank rod. Keep both the tip and the final retrieve past
   // the quay edge; low casts and full-power casts share one safe corridor.
   const edge=offsetZ-p.z,stop=edge+5.8,min=stop+3
   for(let t=stop;t<=min+3;t+=.25)if(!openWater(p.x,p.z+t))return null
   return {loft:true,a:Math.PI,dx:0,dz:1,edge,spot:'东栈桥',name:'恶搞之家 · 二楼海窗',stop,min,narrow:true}
 }
 if(p.z<offsetZ-3.5||p.x<seam-4&&p.z<offsetZ+9)return null
 const zone=island.zone(p.x,p.z)
 // No shore can be reached by a 3.5 m cast in the interior.
 if(zone==='land'&&Math.abs(p.x-bridgeX)<187&&Math.abs(p.z-islandZ)<187)return null
 for(let k=0;k<32;k++){
   const a=heading+Math.ceil(k/2)*(k%2?-1:1)*Math.PI/16
   const dx=Math.sin(a),dz=-Math.cos(a)
   const wet=t=>openWater(p.x+t*dx,p.z+t*dz)
   const beach=zone==='land'||zone==='pier'
   // A low island shore has 6–11 metres of sloping sand. Demand a real
   // seaward exit within reach, then carry the line beyond the whole slope.
   const shore=beach&&!wet(3.5)
   if(shore&&island.zone(p.x+3.5*dx,p.z+3.5*dz)!=='sea')continue
   if(!shore&&(!wet(3.5)||!wet(6.5)))continue
   if(shore&&!wet(16))continue
   let edge=0,clear=true
   for(let s=.25;s<=(shore?16:6.5);s+=.25){
     if(!wet(s)){
       if(s>(shore?15.5:3.5)){clear=false;break}
       edge=s
     }
   }
   if(!clear)continue
   // Retain the original species distributions across west, central and east.
   const x=p.x-offsetX
   const spot=x< -10?'西栈桥':x<15?'中央栈桥':'东栈桥'
   const pier=[-22,2,28].some(u=>Math.abs(x-u)<1.9)&&p.z>offsetZ
   const aim={a,dx,dz,edge,spot,name:p.z>=bridgeEnd?(zone==='pier'?'西礁岛栈桥':'西礁岛海岸'):zone==='bridge'?'群岛大桥':pier?spot:x< -36?'沙滩':x>55?'灯塔岸边':'滨水码头'}
   if(zone==='bridge'||shore){
     const bridge=zone==='bridge'
     const stop=bridge?edge+Math.max(7.5,p.y+4):Math.max(7,edge+2.7)
     const min=stop+1
     for(let s=stop;s<=min+3;s+=.25)if(!wet(s)){clear=false;break}
     if(!clear)continue
     return {...aim,bridge,stop,min,narrow:true}
   }
   if(!casting)return aim
   // Leave enough water beyond a raised lip for the sloping line, fish and camera.
   const high=p.y>1
   let lip=edge+.25
   for(let s=6.5;s>=lip;s-=.25){
     const u=p.x+dx*s,v=p.z+dz*s
     if(!openWater(u+dz,v-dx)||!openWater(u-dz,v+dx)){lip=s+.25;break}
   }
   const setRange=(lip,narrow)=>{
     // In rain a wave trough and a bite can put the float 53 cm below
     // mean sea level. Keep it visible over the last strip of sloping sand.
     aim.stop=Math.max(1.8,lip+(high?2.15:1.05))
     aim.min=Math.min(6.12,Math.max(3.5,aim.stop+(high?.55:.75)))
     aim.narrow=narrow
   }
   if(!fallback){setRange(edge+.25,true);fallback=aim}
   if(lip>3.5)continue
   // A narrow concrete apron can put the lighthouse between player and sea.
   if(x>56&&p.z>offsetZ+43){
     let blocked=false
     for(let s=.25;s<=edge;s+=.25)
       if((x+s*dx-towerX)**2+(p.z-offsetZ+s*dz-towerZ)**2<(towerR+.15)**2){blocked=true;break}
     if(blocked)continue
   }
   setRange(lip,false)
   return aim
 }
 return fallback||null
}
