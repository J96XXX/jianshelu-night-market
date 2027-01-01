import {cooker as stallKind} from './marketRhythm.js'
// Player coordinates choose the acoustic space. The camera only steers emitters.
import {island,bridgeX,islandZ,bridgeEnd} from './island.js'
import {streetGate,inPort,offsetX,offsetZ,trail,trees} from './crossing.js'
import {pierCentres} from './portSurface.js'

export const unit=x=>Math.max(0,Math.min(x,1))
export function smooth(x,a,b){
 const t=unit((x-a)/(b-a))
 return t*t*(3-2*t)
}
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export function period(hour){
 return hour<6||hour>=23?'late':hour<9?'dawn':hour<16?'day':'peak'
}
export function climateMix({hour=20,rain=0,wet=0,fog=0,clouds=.12,night=0},people,open){
 const time=period(hour),density=unit(people/10),wind=.12+.35*clouds+.45*rain
 const activity=time==='late'?0:time==='dawn'?.44:time==='day'?.7:.75+.25*unit(night)
 const calm=(1-rain*.93)*(1-.55*fog)
 return {time,hour,wind,rain:rain>.02?rain**.8:0,rainHz:2200+5000*rain,wet:smooth(wet,.2,.9),
   horizon:8000-5600*fog,crowdHz:2400+4600*density,
   crowd:Math.sqrt(density)*(.5+.5*open)*activity*(1-.61*rain),
   birds:hour>=6&&hour<19?calm*(1-smooth(hour,16,19))*(1-.35*clouds):0,
   insects:hour<6?calm:calm*smooth(hour,16,19)}
}
export {stallKind}
export function groundKind({x,z},room){
 if(room==='home')return 'wood'
 if(z>=bridgeEnd){
   if(island.zone(x,z)==='pier')return 'wood'
   return Math.max(Math.abs(x-bridgeX),Math.abs(z-islandZ))>204?'sand':'road'
 }
 if(!inPort(x)){
   if(z+.45*Math.sin(x*.54)+.19*Math.sin(x*1.86)+.21*Math.cos(x*.22)>83)return 'sand'
   if(x>=17&&z<70)return 'soil'
 }
 return 'road'
}
export function geography(sheds,hillside){
 const courts=hillside.map(b=>b.at(0,1))
 return ({x,z,y=0},covered,previous)=>{
   const u=x-offsetX,v=z-offsetZ,port=inPort(x)
   let bay=-1,hill=0,grove=0,pier,tree,court
   if(port){
     if(y<5)bay=sheds.findIndex((b,i)=>Math.abs(u-b.x)<b.w/2&&Math.abs(v-b.z)<b.d/2+(previous===i?.4:0)&&(covered||previous===i))
     if(v < -20){
       for(const [a,b] of courts){
         const d=Math.hypot(a-u,b-v)
         if(d<(court?.d??16))court={x:a+offsetX,z:b+offsetZ,d}
       }
       hill=Math.max(smooth(-v,29,40),court?1-smooth(court.d,5,16):0)
     }
     const pz=Math.min(26,Math.max(0,v))
     for(const a of pierCentres){
       const d=Math.hypot(u-a,v-pz)
       if(d<(pier?.d??12))pier={x:a+offsetX,z:pz+offsetZ,d}
     }
   }else if(x>12&&z>34&&z<83){
     for(const [a,b] of trees){
       const d2=(a-x)**2+(b-z)**2
       if(d2<(tree?.d2??144))tree={x:a,z:b,d2}
     }
     grove=Math.max(tree?1-smooth(Math.sqrt(tree.d2),3,12):0,
       smooth(x,16,25)*(1-smooth(Math.abs(z-trail(x)),2,10)))
   }
   const street=1-smooth(Math.hypot(x,Math.max(0,z-streetGate)),15,68)
   const shore=z>=bridgeEnd?.22+.78*smooth(Math.max(Math.abs(x-bridgeX),Math.abs(z-islandZ)),145,214):smooth(z,streetGate,offsetZ+3)*(1-hill)*(1-grove)
   const room=bay<0?null:bay===4?'home':'warehouse'
   const zone=room||(hill>.2?'hill':grove>.2?'grove':street>=shore&&street>0?'market':port||shore>0?'coast':'quiet')
   return {bay,room,zone,port,tree,court,pier,street,shore,grove,hill}
 }
}

// One transition per pair, including simultaneous travel and clock changes.
// Reversing direction uses the existing angle so neither loop has to restart.
export function transition(){
 let a,b,x=1
 return (key,dt,seconds)=>{
   if(key!==b){
     if(key===a||x<.5){[a,b]=[b,a];x=1-x}
     if(key!==b){a=b;b=key;x=0}
   }
   x=Math.min(1,x+dt/seconds)
   if(x===1){a=null;return [[b,1]]}
   const angle=x*Math.PI/2
   return a?[[a,Math.cos(angle)],[b,Math.sin(angle)]]:[[b,Math.sin(angle)]]
 }
}
// The mesh centre is solid. Test visibility to the near face of the
// counter, keeping the source itself on the hob.
export function stallBlocked(world,p,s){
 const dx=p.x-s.x
 return world.clear?.(p,{x:s.x+Math.sign(dx)*Math.min(.7,Math.abs(dx)),z:s.z})===false
}
export function localActors(world,p,ride,previous,elapsed,checkPeople=true,previousHeat){
 const hot=[],riders=[],walkers=[]
 let nearby=0,open=0,people=0
 for(const s of world.stalls||[]){
   if(Math.abs(s.z-p.z)>20)continue
   const d=distance(p,s)
   if(d>=20)continue
   nearby++
   if(s.closed||world.vendors?.get(s)?.offDuty)continue
   open++
   const kind=stallKind(s.name)
   if(kind==='wok'||kind==='grill'||kind==='broth'){
     // Hold a small distance margin at the third slot. Walking along
     // the centre line should not keep restarting two competing loops.
     const retained=previousHeat?.some(h=>h.s===s)
     hot.push({s,d,kind,score:d-(retained?.84:0)})
   }
 }
 hot.sort((a,b)=>a.score-b.score)
 const fourth=hot[3]
 hot.length=Math.min(hot.length,3)
 for(const h of hot){
   // Soften the last voice before the next one takes its slot. Use real
   // distances for the level and hysteresis only for admission.
   h.blend=fourth?.24+.76*smooth(fourth.d-h.d,-.84,1.65):1
   h.blocked=stallBlocked(world,p,h.s)
 }
 for(const c of world.couriers||[]){
   const b=c.bike,last=previous.get(b)
   previous.set(b,{x:b.x,z:b.z})
   if(!last||b===ride||c.borrowed||c.wait>0||c.passenger?.stopped||c.passenger?.focus||c.blocked||!elapsed)continue
   const speed=distance(last,b)/elapsed,d=distance(p,b)
   if(d<16&&speed>.1&&speed<16)riders.push({b,d,speed})
 }
 riders.sort((a,b)=>a.d-b.d)
 if(checkPeople){
   const seen=new Set()
   for(const list of [world.people,world.extras])for(const q of list||[]){
     if(seen.has(q)||q.offDuty||q.down||q.riding||q.courier&&!q.courier.borrowed||q.ride||Math.abs(q.z-p.z)>12)continue
     const d=distance(p,q)
     if(!(d<12))continue
     seen.add(q)
     const blocked=q.stall?stallBlocked(world,p,q.stall):world.clear?.(p,q)===false
     if(!blocked)people++
     if(d<7&&!q.sit&&q.mode!=='idle'&&!q.stun&&Number.isFinite(q.phase))walkers.push({q,d,blocked})
   }
   walkers.sort((a,b)=>a.d-b.d)
 }
 return {hot,riders:riders.slice(0,2),walkers:walkers.slice(0,2),people,open:nearby?open/nearby:0}
}
export function bgmFor(area,hour,fishing){
 if(fishing)return '03-fishing'
 const night=hour>=19||hour<6
 if(area.room)return area.room==='home'&&night?'04-home':null
 if(area.zone==='market'&&night)return '01-nightmarket'
 if(area.zone==='coast'&&area.port&&period(hour)==='dawn')return '02-harbor'
 return null
}
