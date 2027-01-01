// Split the four distant marinas from the lamps. Assign each primitive
// to its own pier during recording so a hull, a cap or a pile is never doubled.
import {shoreBirds} from './islandBeach.js'
import {waterfrontSteps} from './islandLandscape.js'
const cache=new WeakMap()
export function marinaBounds(p){
 const [a,b]=p.p,x=a+p.dir[0]*p.length,z=b+p.dir[1]*p.length
 return [Math.min(x,a)-34,Math.min(z,b)-34,Math.max(x,a)+34,Math.max(z,b)+34]
}
function* record(d){
 const zones=new Map([['waterfront',[]]])
 const quay=d.piers.map(p=>marinaBounds(p))
 quay.forEach((_,i)=>zones.set('marina-'+i,[]))
 const add=(light,fn,x,z,args)=>{
   const id=quay.findIndex(([a,b,c,e])=>x>=a&&z>=b&&x<=c&&z<=e)
   zones.get(id<0?'waterfront':'marina-'+id).push([light,fn,args])
 }
 function group(light){
   return {
     face(...args){add(light,'face',args[0][0][0],args[0][0][2],args)},
     pipe(...args){add(light,'pipe',args[0][0],args[0][2],args)},
     box(...args){add(light,'box',args[0],args[2],args)},
     labels:{push(label){add(light,'label',label[1][0],label[1][2],label)}}
   }
 }
 yield* waterfrontSteps(group(false),group(true),d)
 yield
 shoreBirds(group(false),d)
 return zones
}
export function* marinaSteps(g,l,data,name){
 if(!cache.has(data))cache.set(data,yield* record(data))
 let steps=0
 for(const [light,fn,args] of cache.get(data).get(name)){
   if(++steps%24===1)yield
   const batch=light?l:g
   if(fn==='label')batch.labels.push(args)
   else batch[fn](...args)
 }
}
