// Optional short encounters borrow a walker between errands. They own no
// seat, order, actor, audio channel or pathfinder. Time is simulation time.
const {abs,hypot,atan2,min,sin,cos}=Math
const gap=(p,q)=>hypot(p.x-q.x,p.z-q.z)
export const interrupted=p=>!!(p.offDuty||p.focus||p.reaction||p.bump||p.fear||p.anger||
 p.social||p.talking||p.swing||p.stun||p.down||p.sit||p.nudge||p.returning)
export const facing=(p,q)=>atan2(p.x-q.x,p.z-q.z)
export function speaker(state){
 return state.dialogue?.bubble?.p||state.dialogue?.waitingFor
}
// Two distinct speech beats with a gap for the listener. Both keep their
// conversational reservation, so neither starts a second greeting.
export function chatBeat(t,id,side){
 const u=(t+id*.731)%3.8
 return side?u>1.96&&u<3.44:u<1.52
}
const excursion=p=>p.point&&!p.point.walking&&!p.point.activity&&['visitor','local'].includes(p.point.role)
export function streetLife(world,state,agents,compact){
 const limit=compact?3:5
 const active=new Set(),near=[],islanders=world.people.filter(p=>p.islander)
 const player=state.player
 let next=0,cursor=0,review=false
 function end(p,t){
   const a=p.outing
   active.delete(p)
   if(!a)return
   p.outing=null
   if(a.kind==='view'&&p.point===a.slot&&!p.offDuty&&p.walkBack&&gap(p,p.home)>.12){
     // The outbound segment may have filled up with a newly parked car.
     p.resume={x:p.home.x,z:p.home.z}
   }
   p.freeAt=t+6+p.i%7
   if(a.kind==='chat'&&a.target.outing?.target===p)end(a.target,t)
 }
 function start(p,kind,target,t,duration,side=false){
   p.outing={kind,target,start:t,end:t+duration,side,slot:p.point,check:t+.55}
   active.add(p)
 }
 function reset(){
   for(const p of active)p.outing=null
   active.clear()
   for(const a of agents)a.p.freeAt=0
   for(const p of islanders)p.freeAt=0
   next=cursor=0;review=false
 }
 // Probe the whole short trip before departure. Check the next stride
 // again in the normal motion solver for vehicles entering afterwards.
 function overlook(p,t){
   const a=p.home.angle+(p.i%2?1:-1)*(1.18+.22*sin(t))
   const x=-sin(a),z=-cos(a),steps=9+p.i%6
   for(let k=1;k<=steps;k++){
     const u=p.x+x*k*.25,v=p.z+z*k*.25
     if(world.blocked(u,v,.29)||hypot(player.x-u,player.z-v)<1.12)return
     for(const q of islanders)if(p!==q&&!q.offDuty&&hypot(q.x-u,q.z-v)<(q.routine?.goal?2:.94))return
   }
   start(p,'view',{x:p.x+x*steps*.25,z:p.z+z*steps*.25,angle:p.home.angle},t,7.6)
 }
 function tick(t,rain){
   if(!active.size&&t<next)return
   const hour=state.climate?.sky?.hour??20
   const closed=rain||hour<6||hour>=23.5||state.ride||state.aim||state.dispute||state.down||state.heat
   const voice=speaker(state)
   for(const p of active){
     const a=p.outing
     if(closed||!a||p.point!==a.slot||t>=a.end||interrupted(p)||p===voice||
        gap(p,player)<1.15||gap(p,player)>21||
        (a.kind==='watch'&&(!state.dancing||gap(p,player)>6.8))||
        (a.kind==='chat'&&(state.dancing||a.target.outing?.target!==p||gap(p,a.target)>2.9||gap(p,a.target)<.73))||
        (a.kind==='view'&&t-a.start>4.9&&gap(p,a.target)>.13))end(p,t)
   }
   if(closed||t<next)return
   next=t+(compact?.32:.21)
   // Alternate admissions with at most one overdue sightline. Check the
   // oldest spectator first even when the pool is full.
   if(review||active.size>=limit){
     let due
     for(const p of active){
       const a=p.outing
       if((a.kind==='watch'||a.kind==='chat'&&!a.side)&&t>=a.check&&(!due||a.check<due.outing.check))due=p
     }
     if(due){
       // A pair shares one ray and one deadline, including after a car parks.
       const a=due.outing
       if(!(a.kind==='chat'?world.clear(due,a.target):world.clear(player,due)))end(due,t)
       else a.check=t+.55
       review=false
       return
     }
   }
   if(active.size>=limit)return
   review=true
   near.length=0
   if(player.z>750||player.x>95&&player.z>40){
     for(const p of islanders)if(!p.offDuty&&!p.resume&&(p.trip||p.point?.walking||excursion(p)&&gap(p,p.home)<.16))near.push(p)
   }else if(abs(player.x)<20&&player.z<65){
     for(const a of agents)if(a.stateName==='stroll'&&!a.detour&&abs(a.p.z-player.z)<17)near.push(a.p)
   }
   // Round robin. Admit at most one pair or solo per decision, and do
   // no more than one sightline / route check, even in a dense crowd.
   for(let n=near.length;n>0;n--){
     const p=near[cursor++%near.length]
     if(p.outing||p===voice||t<p.freeAt||interrupted(p)||p.snackKind)continue
     const d=gap(p,player)
     if(d<1.4||d>17)continue
     if(state.dancing){
       if(d>=5.9)continue
       if(world.clear(player,p))start(p,'watch',player,t,4.6+p.i%3)
       return
     }
     if(active.size+2<=limit){
       for(const q of near){
         if(q===p||q===voice||q.outing||interrupted(q)||q.snackKind||t<q.freeAt||gap(q,player)<1.4)continue
         const dist=gap(p,q)
         if(dist<.95||dist>2.38||abs(p.x-q.x)>1.75)continue
         if(world.clear(p,q)){
           start(p,'chat',q,t,4.85)
           start(q,'chat',p,t,4.85,true)
         }
         return
       }
     }
     if(p.islander&&!p.point?.walking&&!p.trip&&t>(p.departAt??Infinity)){
       p.departAt=t+3
       overlook(p,t)
       return
     }
   }
 }
 return {tick,reset,limit,get count(){return active.size}}
}

// Resolve attention only after combat and contacts. The phone comes up
// after turning, with a short release before service or walking resumes.
export function attention(p,t,speed){
 const a=p.outing
 if(!a||speed>.06||interrupted(p))return null
 const age=t-a.start
 if(a.kind==='chat'){
   // Give a passer-by time to turn around before launching into a story.
   if(age<.16||cos(facing(p,a.target)-p.angle)<-.25)return 'look'
   return chatBeat(age,0,a.side)?'chat':'listen'
 }
 if(a.kind==='view'&&(gap(a.target,p)>.13||p.point.role==='local'))return 'look'
 const yaw=a.kind==='watch'?facing(p,a.target):a.target.angle
 if(age<.55||cos(yaw-p.angle)<.94||p.i%3===1&&a.kind==='watch')return 'look'
 p.gesture=min(1,Math.max(0,(t-(a.lift??=t))*2.9),(a.end-t)*3)
 return 'photo'
}

// Keep the chosen passing side through tiny steering corrections. The
// existing collision solver still owns the actual step and any detour.
export function makeRoom(a,player,car,dt){
 const dx=a.p.x-player.x,dz=abs(a.p.z-player.z)
 const width=car?1.65:.8,depth=car?5.2:2.15
 if(dz>=depth||abs(dx)>=width){
   a.passing=0
   return
 }
 if(!a.passing||abs(dx)>.28)a.passing=Math.sign(dx)||(a.p.dir||1)
 const t=min(1,(depth-dz)/(car?1.75:.94),(width-abs(dx))/.33)
 const strength=t*t*(3-2*t)
 a.v.velocity.x+=a.passing*(car?28:12.8)*dt*strength
}
