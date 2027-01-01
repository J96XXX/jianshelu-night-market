import {handProp} from "./islandGear.js"
import {Mesh} from 'three'
import {routeActivity} from './islandRoutine.js'
import {npcs,stores,bridgeX,islandZ,data} from './island.js'
import {towels} from './islandBeach.js'

// Reserve no new actor slots. Stable optional activities fill the unused
// places in the local pool only after all nearby original NPCs are assigned.
export const extras=[
 ...towels.map(([x,z])=>[bridgeX+x,islandZ+z,-Math.PI/2,'sun']),
 [-46.4,1090,-1.45,'photo'],
 [42.55,1078.43,-1.55,'queue'],[43.76,1078.43,-1.55,'queue'],
 [5.7,1090,-1.46,'dance'],[6,1094,-.075,'photo'],[-2.8,1087,1.44,'photo']
].map(([x,z,a,activity])=>({x,z,a,role:'visitor',activity}))
// On a shower or after sunset, stand first and walk to the gap between
// the chairs and surfboard. Do not move the original towel/spawn point.
for(const p of extras){
 if(p.activity!=='sun')continue
 let best=Infinity
 for(const [x,z] of data.umbrellas){
   const d=Math.hypot(x+bridgeX-p.x,z+islandZ-p.z)
   if(d<best){best=d;p.shelter={x:x+bridgeX-.45,z:z+islandZ-1,angle:1.16}}
 }
}
export function sunWeather(sky){
 const hour=sky?.hour??12
 return hour>=8&&hour<18&&(sky?.rain??0)<=.22
}
export const activityPoints=[...npcs,...extras]
// Each vendor post stands just under two metres from its counter. Resolve
// once using the post, not the current position of a moving NPC.
export const islandCounters=new Map()
for(const point of npcs){
 if(point.role!=='vendor')continue
 let distance=2.05
 for(const s of stores){
   const d=Math.hypot(point.x-s.x,point.z-s.z)
   if(d<distance){distance=d;islandCounters.set(point,s)}
 }
}
export function pastime(p,state,t,d,speed){
 if(!p.islander||p.offDuty||p.focus||p.social||p.talking||p.anger||p.fear||p.down||p.stun||p.swing||p.reaction||p.bump)return null
 if(p.trip)return speed<.06&&p.trip.rest>t?p.trip.action:null
 if(p.routine)return routeActivity(p)
 if(speed>.06||d<1.58||Math.hypot(p.home.x-p.x,p.home.z-p.z)>.14)return null
 const point=p.point
 const hour=state.climate?.sky?.hour??12
 const wet=(state.climate?.sky?.rain??0)>.22
 // Finish turning back from a conversation before a long prop appears.
 // A five-degree error at the wrist is already 72 cm at the float.
 if(point.role==='angler')return Math.cos(p.angle-p.home.angle)>.997?'fish':null
 if(wet)return null
 const kind=point.activity||(point.role==='visitor'?'photo':null)
 const beat=(t+p.i*2.317)%13
 if(kind==='sun')return sunWeather(state.climate?.sky)?'sun':null
 if(kind==='photo')return beat<4.3||beat>9.8&&beat<11.6?'photo':null
 if(kind==='dance')return hour>=9&&hour<23&&(beat<11||state.dancing&&d<4.8)?'dance':null
 if(kind==='queue')return beat<8?'queue':'drink'
 return null
}
export function phoneLift(p,t){
 const beat=(t+p.i*2.317)%13
 return Math.min(1,Math.max(0,((beat<=4.3?4.3:11.6)-beat)*3.5))
}
const props={}
export function lifeProps(actor,kind){
 if(actor.activityProp)actor.activityProp.visible=false
 if(!actor.grip||!['photo','drink','fish'].includes(kind))return
 const {geo,material}=props[kind]??=handProp(kind)
 if(!actor.activityProp){
   actor.activityProp=new Mesh(geo,material)
   actor.activityProp.name='海岛随身物件'
   actor.grip.add(actor.activityProp)
 }
 const o=actor.activityProp
 o.geometry=geo;o.material=material;o.visible=true
 o.position.set(0,kind==='fish'?0:.051,kind==='photo'?-.044:0)
}
