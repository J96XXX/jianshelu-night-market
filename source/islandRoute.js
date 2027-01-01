import {data,island,bridgeX,islandZ} from './island.js'
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const width=car=>car?1.08:.29
function *clear(a,b,car,budget){
 const n=Math.ceil(distance(a,b)/.32)
 for(let i=1;i<=n;i++){
   if(!budget.left--){budget.left=191;yield}
   if(island.wall(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n,width(car),undefined,car))return false
 }
 return true
}

// Keep shared OSM junctions. The approach and three beach paths terminate
// on the middle of a road segment, so join both ends of that segment.
let network
function roads(){
 const nodes=new Map(),segments=[]
 function node([x,z]){
   const k=x+','+z
   if(!nodes.has(k))nodes.set(k,{x:x+bridgeX,z:z+islandZ,links:[]})
   return nodes.get(k)
 }
 function edge(a,b,drive){
   if(a===b)return
   const cost=distance(a,b)
   a.links.push({to:b,cost,drive});b.links.push({to:a,cost,drive})
   if(drive)a.drive=b.drive=true
 }
 for(const r of data.roads){
   const drive=r.w>=3.4&&r.type!=='lane'
   for(let i=1;i<r.p.length;i++){
     const a=node(r.p[i-1]),b=node(r.p[i])
     edge(a,b,drive)
     if(r.src!=null)segments.push({a,b,drive})
   }
 }
 for(const r of data.roads)if(r.src==null){
   const p=node(r.type==='link'?r.p.at(-1):r.p[0])
   for(const {a,b,drive} of segments){
     if(p===a||p===b)continue
     const x=b.x-a.x,z=b.z-a.z,t=((p.x-a.x)*x+(p.z-a.z)*z)/(x*x+z*z)
     if(t<=0||t>=1||Math.hypot(p.x-a.x-x*t,p.z-a.z-z*t)>.18)continue
     edge(p,a,drive&&r.type==='link');edge(p,b,drive&&r.type==='link')
   }
 }
 for(const {p,dir,length} of data.piers)edge(node(p),node([p[0]+length*dir[0],p[1]+length*dir[1]]),false)
 return [...nodes.values()]
}
function *nearest(p,car,budget,goal=false){
 let best=null,min=Infinity
 for(const q of network){
   if(car&&!q.drive)continue
   const r=(p.x-q.x)**2+(p.z-q.z)**2
   if(r<min){min=r;best=q}
 }
 if(car&&goal&&island.zone(p.x,p.z)==='pier')return best
 if(best&&(yield* clear(p,best,car,budget)))return best
 const nearby=network.filter(q=>(!car||q.drive)&&distance(p,q)<85)
   .sort((a,b)=>distance(p,a)-distance(p,b))
 for(const q of nearby)if(q!==best&&(yield* clear(p,q,car,budget)))return q
}
// Each slice traces at most 192 collision samples and visits at most
// 64 junctions. A cancelled pin drops its entire iterator.
export function *pathSteps(p,d,car=false){
 const budget={left:192}
 if(distance(p,d)<50&&(yield* clear(p,d,car,budget)))return [d]
 if(!network){network=roads();yield}
 const start=yield* nearest(p,car,budget)
 if(!start)return []
 const goal=yield* nearest(d,car,budget,true)
 if(!goal)return []
 const costs=new Map([[start,0]]),prev=new Map(),open=[start]
 let expanded=0
 while(open.length){
   if(++expanded>64){expanded=1;yield}
   let k=0
   for(let i=1;i<open.length;i++)if(costs.get(open[i])<costs.get(open[k]))k=i
   const a=open[k]
   open[k]=open.at(-1);open.pop()
   if(a===goal)break
   for(const {to,cost,drive} of a.links){
     if(car&&!drive)continue
     const next=costs.get(a)+cost
     if(next>=(costs.get(to)??Infinity))continue
     if(!costs.has(to))open.push(to)
     costs.set(to,next);prev.set(to,a)
   }
 }
 if(!costs.has(goal))return []
 const route=[]
 for(let a=goal;a;a=prev.get(a))route.push({x:a.x,z:a.z})
 route.reverse()
 if(yield* clear(goal,d,car,budget))route.push(d)
 else if(car)route.at(-1).walk=true
 // Skip tiny bends only when the full resulting leg has body clearance.
 const path=[]
 for(let a=p,i=0;i<route.length;){
   let j=i
   while(j+1<route.length){
     const b=route[j],c=route[j+1]
     const span=distance(a,c)
     const error=Math.abs((b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x))
     if(error>span*.8||!(yield* clear(a,c,car,budget)))break
     j++
   }
   path.push(a=route[j]);i=j+1
 }
 return path
}


export function islandPath(p,d,car=false){
 const work=pathSteps(p,d,car)
 let result
 do result=work.next();while(!result.done)
 return result.value
}

let pin,route,mode,origin,work
export function islandTurn(p,d,car){
 // Island buildings are static. Cache a failed search until the player
 // actually moves. A new pin or dismount supersedes pending work.
 const step=route?.[0]
 const off=step?distance(p,origin)+distance(p,step)-distance(origin,step)>3:
   origin&&distance(p,origin)>(work?10:.5)
 if(pin!==d||mode!==car||off){
   pin=d;mode=car;origin={x:p.x,z:p.z}
   route=null
   work=pathSteps(origin,d,car)
 }
 if(work){
   const result=work.next()
   if(!result.done)return null
   work=null
   route=result.value
   // Skip junctions already passed while driving during the search.
   while(route.length>1&&distance(p,route[1])<distance(origin,route[1])-distance(origin,route[0]))
     origin=route.shift()
 }
 if(!route.length)return car?{x:p.x,z:p.z,walk:true}:false
 while(route.length>1&&distance(p,route[0])<(car?2.4:.55))origin=route.shift()
 return route[0]
}
