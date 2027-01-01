import {loop} from './harborRoad.js'
import {bridgeX,bridgeEnd} from './island.js'
import {available,schedule} from './streetGames.js'
import {footpath} from './footpath.js'
import {approachX,roadZ,offsetZ,seam,onCoast} from './crossing.js'
import {nearestStall,stallOffer} from './wish.js'

// Use the same point for the menu, radar, distance and arrival checks.
// Older street tips give only a block's Z coordinate. Aim for its centre line.
export function point([name,z,x=0,home]){
 return {name,z,x,home}
}

function offer(world,state){
 const stall=nearestStall(world,state)
 if(!stall)return
 const {cost,full}=stallOffer(stall,state)
 const label=stall.name.trim()+' · '+(stall.closed?stall.schedule:'¥'+cost+' 起')
 return {stall,cost,full,stop:[label,stall.z,stall.x]}
}
export function tasting(world,state){return offer(world,state)?.stop}

// A menu preview only. Browsing the guide must never replace an active pin.
export function firstSteps(world,state,touch){
 const n=state.tasted.size,total=world.stalls.length
 const item=offer(world,state)
 if(!item)return {title:'首购返现已完成 · '+n+' 家',tip:'试试小游戏集章，或沿海滨路去丰城港。到水边'+(touch?'点互动':'按 E')+' 装备海钓竿，按住'+(touch?'「蓄力」':'左键')+'，松开抛竿。'}
 const {stall,cost,stop}=item
 const left=Math.min(total-n,5-n%5)
 const title='再购 '+left+' 家新摊返 ¥30'
 const use=touch?'点互动':'按 E'
 if(item.full&&!stall.closed)return {title:'背包已满',tip:(touch?'点背包':'按 B')+'使用小吃腾出空位，或把物品存到二楼。'}
 if(stall.closed||state.money<cost){
   const reason=stall.closed?'剩余摊位都在休息，营业时间见下方。':'这摊还差 ¥'+(cost-state.money)+'。'
   return {stop,title,free:true,tip:reason+'小游戏免费，赢了有奖金。到青色菱形旁'+use+'。'}
 }
 let tip=n?'跟着金线换一家，重复消费不计数。'+(touch?'点背包':'按 B')+'使用小吃。':
   (touch?'左手摇杆移动，右侧滑动转向。':'WASD 移动，鼠标转向。')+'沿金线到摊前'+use+'选购。首购每 5 家返 ¥30。'
 if(state.ride)tip=(state.ride.skate?(touch?'点收板':'按 K 收板'):(touch?'点下车':'按 F 下车'))+'后再选购。'+tip
 return {stop,title,tip}
}

export function gamePin(host,hour,quick=false){
 const {game,storyDef:d}=host,open=available(game,hour)
 return {name:game.title+' · '+d.name+(open?'':' '+schedule(game)),z:d.z,x:d.x,host,quick,open}
}

// Manual navigation replaces the entire object, including any follow mode.
// Hold the chosen stop while walking, even if a different stall becomes closer.
export function refresh(d,world,state){
 if(d?.vehicle){
   const v=d.vehicle
   return v===state.ride||v.x!==d.vx||v.z!==d.vz||v.a!==d.va?null:d
 }
 if(d?.openStall&&!d.follow){
   const s=d.openStall
   if(!!s.closed!==!!d.closed){
     d.closed=s.closed
     d.name=s.closed?s.name+' · 歇业 '+s.schedule:s.name
   }
   return d
 }
 if(d?.host){
   const hour=state.climate.sky.hour
   if(d.open===available(d.host.game,hour))return d
   // Manual pins stay on the chosen host. A free challenge needs an open one.
   if(!d.quick)return gamePin(d.host,hour)
   let best,dist=Infinity
   for(const host of state.hosts)if(available(host.game,hour)){
     const r=gap(state.player,host.storyDef)
     if(r<dist){best=host;dist=r}
   }
   return best?gamePin(best,hour,true):null
 }
 if(!d?.follow)return d
 const food=d.follow==='food'
 if(!food&&d.follow!==state.tracked)return null
 const progress=food?state.tasted.size:state.social.wishLabel()
 // Spending the last cash or filling the bag can invalidate a purchase
 // between two visits. Preserve reachable pins when the player walks.
 const balance=food?state.money:undefined
 const slots=food?state.pack?.bag?.length:undefined
 const hour=Math.floor(state.climate.sky.hour)
 if(d.progress===progress){
   const changed=d.balance!==balance||d.slots!==slots
   if(!changed&&d.hour===hour&&(!d.openStall||!d.openStall.closed))return d
   if(d.openStall&&!d.openStall.closed){
     // A coin pickup must not move an affordable destination the player
     // already chose. Only abandon it when it actually becomes unusable.
     const item=food&&changed?stallOffer(d.openStall,state):null
     if(!item||!item.full&&item.cost<=balance){
       d.balance=balance;d.slots=slots;d.hour=hour
       return d
     }
   }
 }
 const option=food?offer(world,state):null
 if(option?.full&&!option.stall.closed)return null
 const stop=food?option?.stop:state.social.wishRoute()
 if(!stop)return null
 const openStall=world.stalls?.find(s=>s.x===stop[2]&&s.z===stop[1]&&!s.closed)
 return {...point(stop),follow:d.follow,progress,hour,openStall,balance,slots}
}

// Local directions through the bend. On a pier, go back along the deck
// before pointing across the harbor. These are turns, not a road length.
export function nextTurn(p,d){
 if(d.z>=bridgeEnd||d.z>offsetZ&&d.x===bridgeX)d={x:bridgeX,z:roadZ}
 const {x,z}=p
 if(d.x>18&&x<9){
   if(z<64)return {x:0,z:66}
   if(z<71)return {x:3,z:73}
   return {x:10,z:roadZ}
 }
 if(d.x>=seam&&x>=seam&&Math.abs(x-d.x)>1.5){
   if(z>offsetZ)return {x,z:roadZ}
   if(d.z>offsetZ)return {x:d.x,z:roadZ}
 }
 if(Math.abs(d.x)<10&&d.z<64&&onCoast(x,z)){
   if(x>=seam){
     if(x>approachX+2&&z<offsetZ-9){
       const lane=offsetZ+loop.north
       return Math.abs(z-lane)>1.5?{x,z:lane}:{x:approachX,z:lane}
     }
     if(Math.abs(z-roadZ)>1.5)return {x,z:roadZ}
   }
   if(x>12)return {x:10,z:roadZ}
   if(z>73&&x>4)return {x:3,z:73}
   if(z>68)return {x:0,z:66}
 }
 return d
}

const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export function arrivedAt(d,p,ride,distance=gap(d,p)){
 if(d.precise&&!ride)return distance<.5
 if(d.home&&!ride)return distance<.68
 // Standing opposite a shop on the other side of the pavement is not
 // close enough to trigger the same E prompt as the actual front door.
 if(!ride&&Math.abs(d.x)===6.17&&d.z<64)
   return Math.sign(d.x)*p.x>=4.75&&Math.abs(p.z-d.z)<1.52
 return distance<2.3
}

// The road centre and the two warehouse lanes are clear across districts.
// Walk along them before turning towards a stall, pier or shop entrance.
function waypoints(p,d,world){
 if(d.z>=bridgeEnd||d.z>offsetZ&&d.x===bridgeX)d={x:bridgeX,z:roadZ}
 const points=[]
 const street=q=>!onCoast(q.x,q.z)
 const end=!d.precise&&street(d)&&Math.abs(d.x)>1.6&&Math.abs(d.x)<4?{x:Math.sign(d.x)*1.55,z:d.z}:d
 const add=(x,z)=>points.push({x,z})
 const ramp=approachX+1.4,north=offsetZ+loop.north
 const bend=[{x:0,z:66},{x:3,z:73},{x:10,z:roadZ}]
 let exit
 if(street(p)&&Math.abs(p.x)>=7.34){
   const door=world.doors?.find(q=>p.x*q.side>0&&Math.abs(p.z-q.centre)<q.width/2)
   if(door){
     // Match the threshold actually used by E/X. Some doors only admit
     // the player's own radius on their centre line.
     exit={x:door.side*6.17,z:door.z,door:true}
     points.push(exit)
   }
 }
 if(gap(p,end)>5){
   if(street(p)){
     add(0,exit?.z??p.z)
     if(!street(d))points.push(...bend)
   }else{
     if(p.x>=seam&&p.z<offsetZ-17){
       add(p.x,north);add(ramp,north);add(ramp,roadZ)
     }else add(p.x,roadZ)
     if(street(d))points.push(...bend.reverse())
   }
   if(street(d))add(0,d.z)
   else if(d.x>=seam&&d.z<offsetZ-17){
     add(ramp,roadZ);add(ramp,north);add(d.x,north)
   }else add(d.x,roadZ)
 }
 points.push(end)
 return points
}

export function walkGuide(world,d){
 const {access,clear,begin}=footpath(world)
 let stops,path=[],origin,search,last,failed
 return (p,time=0)=>{
   if(!last||gap(p,last)>2){
     stops=waypoints(p,d,world)
     path=[];search=failed=null
   }else if(last.turn&&time-last.time<.6&&gap(p,last)<.26&&gap(p,last.turn)>.34)return last.turn
   last={x:p.x,z:p.z,time}
   begin()
   while(stops.length>1&&gap(p,stops[0])<.36){
     stops.shift();path=[];search=failed=null
   }
   const goal=stops[0]
   if(gap(p,goal)<.36)return d
   while(path.length&&gap(p,path.at(-1))<.17)path.pop()
   if(path.length&&!clear(p,path.at(-1)))path=[]
   if(failed&&gap(p,failed)<.6&&time<failed.until)return false
   if(!path.length){
     if(!search){
       origin={x:p.x,z:p.z}
       const n=gap(p,goal)
       let stop=goal
       // Keep long sweeps bounded without putting a required waypoint
       // inside a parked vehicle, bollard or furniture.
       if(n>36)for(let i=22;i<=34;i++){
         const x=p.x+(goal.x-p.x)*i/n,z=p.z+(goal.z-p.z)*i/n
         if(!world.blocked(x,z,.26)){stop={x,z};break}
       }
       search=access(origin,0,stop)
     }
     const result=search.next()
     if(!result.done)return null
     search=null
     path=result.value
     if(!path.length){
       failed={...origin,until:time+1}
       return false
     }
     failed=null
     if(gap(p,origin)>.08&&!clear(p,path.at(-1))){path=[];return null}
   }
   return last.turn=path.at(-1)
 }
}
