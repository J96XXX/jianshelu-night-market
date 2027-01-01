import {streetLife,chatBeat,speaker,makeRoom} from './dailyLife.js'
import {streetPace,footTraffic,counterSlot,atCounter} from './marketRhythm.js'
// Autonomous night-market citizen ecology powered by Mugen87/yuka (MIT).
import {EntityManager, Vehicle as YVehicle, StateMachine, State, ArriveBehavior, Vector3 as YVec3} from 'yuka'
import {underArcade} from './weather.js'
import {footpath} from './footpath.js'
import {catalogFor,foodTone} from './goods.js'
import {makeFood} from './food.js'
import {makeUmbrella} from './rainGear.js'
import {cos,sin,abs,PI,clamp,distance} from './world.js'

const UMBRELLA_COLORS=[0xd94b43,0x3a8fb7,0xe5b23a,0x58a88d,0x7e6bc4,0xd9809c]
const SNACKS=['skewer','tea','bowl','wrap']
const unavailable=p=>p&&(p.reaction||p.down||p.stun||p.fear||p.anger||p.focus||p.social)
const facing=(p,q)=>Math.atan2(p.x-q.x,p.z-q.z)

export function createEcology(scene,world,state,sound,compact=false){
 const em=new EntityManager()
 const agents=[]
 const zhou=state.hosts?.find(p=>p.storyId==='zhou')||{x:2.15,z:-173.5}
 const concert=()=>state.night!==false&&!unavailable(zhou)
 const rainingNow=()=>state.raining??(state.weather==='rain'||state.weather==='drizzle')
 const stoolOwner=new Map() // "tbId:sIdx" -> p
 const queues=new Map() // Two independently released standing positions per cart.
 let traffic=footTraffic(state.climate?.sky?.hour,state.climate?.sky?.rain)
 // Fixed shoppers are present even before any of the 43 walkers arrive.
 const regulars=world.people.filter(p=>p.job==='buy'||p.job==='story'||p.job==='local'&&!p.islander)
 function clearQueue(x,z){
   for(const p of regulars){
     if(!p.offDuty&&abs(p.z-z)<.61&&(p.x-x)**2+(p.z-z)**2<.61**2)return false
   }
   return !world.blocked(x,z,.18)
 }
 function reserve(a,stall,spot){
   a.slot=spot.slot
   queues.set(stall.id,(queues.get(stall.id)||0)|a.slot)
   a.target.set(spot.x,0,spot.z)
   a.queueTime=0
   a.blockedTime=0
 }
 const flow=p=>streetPace(p.i,state.time||0,p.z,traffic)

 function setSnack(p,kind,tone=p.i%3){
  if(p.snackMesh){p.snackMesh.removeFromParent();p.snackMesh=null}
  p.snackKind=kind||null
  if(!kind)return
  const mesh=makeFood(kind,tone)
  mesh.scale.setScalar(.82)
  p.actor.carry.add(mesh)
  p.snackMesh=mesh
 }
 function stoolKey(tb,sIdx){return tb.id+':'+sIdx}
 const exits=[[1.1,0],[.85,0],[1.35,0],[.95,.72],[.95,-.72],[1.8,0],[.65,.67],[.65,-.67]]
 function clearStool(a,explicit=false){
  if(a.stoolRef){
   // The seat centre is inside the baked stool collider. Step down on
   // the aisle side just as the player does, unless reset already moved us.
   const {p,stoolRef:seat}=a
   if(p.sit&&distance(p,seat)<.1){
    if(!explicit&&a.retryExit>0)return false
    for(const [dx,dz] of exits){
     const x=seat.x-Math.sign(seat.x)*dx,z=seat.z+dz
     if(world.blocked(x,z,.18)||Math.hypot(x-state.player.x,z-state.player.z)<.59)continue
     if(state.contacts&&!state.contacts.free(x,z,p))continue
     p.x=x;p.z=z
     a.v.position.set(x,0,z)
     break
    }
    if(distance(p,seat)<.1){
     // One quick retry for passing feet, then stagger blocked diners.
     if(a.trapped)a.retryExit=.15+(p.i%5)*.01
     a.trapped=true
     return false
    }
   }
   if(stoolOwner.get(seat.key)===p)stoolOwner.delete(seat.key)
   a.trapped=false;a.retryExit=0
   a.stoolRef=null
  }
  a.p.sit=false
  a.p.listening=false
  return true
 }
 function clearStall(a){
  if(a.stallRef){
   const id=a.stallRef.id, next=(queues.get(id)||0)&~a.slot
   if(next)queues.set(id,next)
   else queues.delete(id)
   a.slot=0
   a.stallRef=null
  }
 }
 function findFreeStool(a,preferTableId=null){
  const list=world.tables||[]
  if(!list.length)return null
  const ordered=preferTableId!==null
   ? list.filter(tb=>tb.id===preferTableId)
   : list.filter(tb=>tb.id!==0) // Keep table 0 near entrance open for player
  for(const tb of ordered){
   for(let sIdx=0;sIdx<tb.stools.length;sIdx++){
    const key=stoolKey(tb,sIdx)
    if(stoolOwner.has(key))continue
    const st=tb.stools[sIdx]
    if(state.seat&&distance(state.seat,st)<.65)continue
    if(preferTableId===null&&distance(a.p,tb)>34)continue
    return {tb,sIdx,key,x:st.x,z:st.z,yaw:st.yaw}
   }
  }
  return null
 }
 function pickAwningSpot(a){
  const side=a.p.x>=0?1:-1
  const tx=side*6.62
  let tz=clamp(a.p.z+(Math.sin(a.p.i*19.7)*3.2),-164,46)
  for(const d of world.doors){
   if(d.side===side&&abs(tz-d.z)<1.6)tz+=tz>=d.z?1.9:-1.9
  }
  tz=clamp(tz,-164,46)
  if(world.blocked(tx,tz,.22)){
   for(const off of [1.2,-1.2,2.4,-2.4]){
    if(!world.blocked(tx,clamp(tz+off,-164,46),.22)){tz=clamp(tz+off,-164,46);break}
   }
  }
  return {x:tx,z:tz,yaw:side>0?PI/2:-PI/2}
 }

 class StrollState extends State{
  enter(v){
   const a=v.agent
   a.stateName='stroll'
   a.passing=0
   a.arrived=false
   a.blockedTime=0
   a.detour=false
   clearStool(a);clearStall(a)
   a.p.watchingMusic=false
   a.timer=(7.6+(a.p.i%7)*1.3)*(1.38-.85*flow(a.p))
   v.maxSpeed=a.p.speed*(1.09-.19*flow(a.p))
   a.arrive.active=true
   a.nextWaypoint()
  }
  execute(v){
   const a=v.agent,p=a.p
   a.timer-=a.dt
   // Finish stepping clear before trying the same awning again.
   if(a.detour&&distance(p,a.target)>.30)return
   a.detour=false
   const raining=rainingNow()
   if(raining&&!p.hasUmbrella){
    a.sm.changeTo('shelter');return
   }
   const dx=a.target.x-v.position.x,dz=a.target.z-v.position.z
   if(dx*dx+dz*dz<1.1)a.nextWaypoint()
   if(a.timer<=0){
    if(raining&&!p.hasUmbrella){a.sm.changeTo('shelter');return}
    if(p.z<-145&&p.i%3===0&&concert()){a.sm.changeTo('music');return}
    const r=(p.i*7+Math.floor(state.time*.3))%5
    // After the last stall closes, diners may still finish what they carry.
    if(!raining&&r<=1&&(p.snackKind||world.stalls.some(s=>!s.closed))&&findFreeStool(a)){a.sm.changeTo('dine');return}
    a.sm.changeTo('browse')
   }
  }
  exit(v){v.agent.arrive.active=false}
 }

 class BrowseStallState extends State{
  enter(v){
   const a=v.agent,p=a.p
   a.stateName='browse'
   clearStool(a);clearStall(a)
   p.watchingMusic=false
   const wave=flow(p)
   let best=null,standing,bestD=28
   for(const s of world.stalls){
    if(s.closed||abs(s.z-p.z)>28||unavailable(world.vendors?.get(s)))continue
    const mask=queues.get(s.id)||0
    if(mask===3)continue
    const d=distance(p,s)+(mask?3.3-4.2*wave:0)
    if(d>=bestD)continue
    const spot=counterSlot(s,mask,p,state.player,clearQueue)
    if(!spot)continue
    best=s;bestD=d;standing=spot
   }
   if(!best){a.sm.changeTo('stroll');return}
   a.stallRef=best
   reserve(a,best,standing)
   a.arrived=false
   a.wait=2.3+(p.i%4)*.58+wave*2.7
   v.maxSpeed=p.speed*1.05
   a.arrive.active=true
  }
  execute(v){
   const a=v.agent,p=a.p,cook=world.vendors?.get(a.stallRef)
   if(unavailable(cook)){a.sm.changeTo('stroll');return}
   if(atCounter(a.target.x,a.target.z,state.player)){
     // Never walk into a player's new shopping position. After the sale
     // just leave with the snack, never repeat the handover.
     if(a.arrived){a.sm.changeTo('stroll');return}
     const s=a.stallRef,mask=(queues.get(s.id)||0)&~a.slot
     const free=counterSlot(s,mask,p,state.player,clearQueue)
     if(!free){a.sm.changeTo('stroll');return}
     queues.set(s.id,mask)
     reserve(a,s,free)
   }
   if(rainingNow()&&!p.hasUmbrella){a.sm.changeTo('shelter');return}
   if(!a.arrived){
    const dx=a.target.x-v.position.x,dz=a.target.z-v.position.z
    if(dx*dx+dz*dz<(queues.get(a.stallRef.id)===3?.09:.32)){
     if(cook?.talking>0){
      // A handover lasts 1.6 s, longer than the 1.5 s path-stall timeout.
      // Reset progress only once the customer is inside the reserved spot.
      a.blockedTime=0
      a.queueTime+=a.dt
      a.faceTargetYaw=facing(p,cook)
      if(a.queueTime>1.7)a.sm.changeTo('stroll')
      return
     }
     a.arrived=true
     a.arrive.active=false
     v.velocity.set(0,0,0)
     // Share the existing handover animation. Player purchases have priority.
     if(cook){
      cook.serviceYaw=facing(cook,p)
      cook.served=state.time
      sound?.serve(a.stallRef,cook,true)
      cook.talking=1.6
     }
     a.faceTargetYaw=a.faceYaw=facing(p,cook||a.stallRef)
     p.served=state.time
     p.talking=Math.max(p.talking,1.4)
     const item=catalogFor(a.stallRef)?.goods[0]
     if(item)setSnack(p,item.kind,foodTone(item))
     else setSnack(p,SNACKS[p.i%SNACKS.length])
     a.snackLife=18
    }
    return
   }
   a.faceTargetYaw=a.faceYaw
   a.wait-=a.dt
   if(a.wait<=0){
    if(!rainingNow()&&findFreeStool(a)&&p.i%2===0)a.sm.changeTo('dine')
    else a.sm.changeTo('stroll')
   }
  }
  exit(v){v.agent.arrive.active=false;clearStall(v.agent)}
 }

 class DineTableState extends State{
  enter(v){
   const a=v.agent,p=a.p
   a.stateName='dine'
   clearStall(a);clearStool(a)
   p.watchingMusic=false
   const seat=a.seededSeat||findFreeStool(a)
   a.seededSeat=null
   if(!seat){a.sm.changeTo('stroll');return}
   a.stoolRef=seat
   stoolOwner.set(seat.key,p)
   a.target.set(seat.x,0,seat.z)
   a.arrived=false
   a.wait=16+(p.i%5)*2.5
   v.maxSpeed=p.speed*1.08
   a.arrive.active=true
   if(!p.snackKind)setSnack(p,SNACKS[p.i%SNACKS.length])
   a.snackLife=30
  }
  execute(v){
   const a=v.agent,p=a.p
   // The pavement tables are outdoors. Reserve the seat while the aisle
   // is blocked, then take the snack along to shelter.
   if(rainingNow()){
    if(clearStool(a))a.sm.changeTo('shelter')
    return
   }
   if(!a.arrived){
    const dx=a.target.x-v.position.x,dz=a.target.z-v.position.z
    if(dx*dx+dz*dz<.38){
     // A reservation does not guarantee the landing is still clear.
     const seat=a.stoolRef
     if(distance(state.player,seat)<.59||state.contacts&&!state.contacts.free(seat.x,seat.z,p)){
      a.sm.changeTo('stroll');return
     }
     a.arrived=true
     a.arrive.active=false
     v.velocity.set(0,0,0)
     v.position.set(a.stoolRef.x,0,a.stoolRef.z)
     p.x=a.stoolRef.x;p.z=a.stoolRef.z
     p.angle=a.stoolRef.yaw
     p.sit=true
    }
    return
   }
   p.sit=true
   p.x=a.stoolRef.x;p.z=a.stoolRef.z
   p.angle=a.stoolRef.yaw
   // Check if opposite stool has a tablemate (NPC or player) for Sitting_Talking_Loop
   const otherKey=stoolKey(a.stoolRef.tb,1-a.stoolRef.sIdx)
   const otherSeat=a.stoolRef.tb.stools[1-a.stoolRef.sIdx]
   const mate=stoolOwner.get(otherKey)?.sit||(state.seat&&distance(state.seat,otherSeat)<.65)
   p.listening=!!mate&&!chatBeat(state.time,a.stoolRef.tb.id,a.stoolRef.sIdx)
   if(mate)p.talking=Math.max(p.talking,1.4)
   a.wait-=a.dt
   if(a.wait<=0){
    if(!clearStool(a)){a.wait=.35;return}
    a.sm.changeTo('stroll')
   }
  }
  exit(v){
   const a=v.agent
   a.arrive.active=false
   clearStool(a)
  }
 }

 class WatchMusicState extends State{
  enter(v){
   const a=v.agent,p=a.p
   a.stateName='music'
   clearStool(a);clearStall(a)
   const ang=-1.4+((p.i%7)-3)*.36
   const rad=3.5+(p.i%3)*.55
   const tx=clamp(zhou.x+cos(ang)*rad,-4.8,4.8)
   const tz=clamp(zhou.z+sin(ang)*rad,-188,-168)
   a.target.set(tx,0,tz)
   a.arrived=false
   a.wait=9+(p.i%4)*2
   v.maxSpeed=p.speed
   a.arrive.active=true
  }
  execute(v){
   const a=v.agent,p=a.p
   if(!concert()){a.sm.changeTo('stroll');return}
   if(rainingNow()&&!p.hasUmbrella){a.sm.changeTo('shelter');return}
   if(!a.arrived){
    const dx=a.target.x-v.position.x,dz=a.target.z-v.position.z
    if(dx*dx+dz*dz<.38){a.arrived=true;a.arrive.active=false;v.velocity.set(0,0,0)}
    return
   }
   p.watchingMusic=true
   a.faceTargetYaw=facing(p,zhou)
   a.wait-=a.dt
   if(a.wait<=0){p.watchingMusic=false;a.sm.changeTo('stroll')}
  }
  exit(v){v.agent.arrive.active=false;v.agent.p.watchingMusic=false}
 }

 // Share one incremental search across the street. Never ask every
 // diner to find a path through the stalls on the first frame of rain.
 const shelterPaths=footpath(world,96,.21)
 let planner,search,planned
 function nextLeg(a){
  const spot=a.route.pop()
  a.target.set(spot.x,0,spot.z)
  a.arrive.active=true
  a.blockedTime=0
 }
 class RainShelterState extends State{
  enter(v){
   const a=v.agent,p=a.p
   a.stateName='shelter'
   clearStool(a);clearStall(a)
   p.watchingMusic=false
   a.arrived=a.arrive.active=false
   a.blockedTime=0
   v.velocity.set(0,0,0)
   v.maxSpeed=2.85
  }
  execute(v){
   const a=v.agent,p=a.p
   if(!rainingNow()){a.sm.changeTo('stroll');return}
   if(a.arrived){
    if(underArcade(p.x,p.z)){a.faceTargetYaw=a.faceYaw;return}
    a.arrived=false
   }
   if(!a.arrive.active){
    if(planned||planner&&planner!==a)return
    planned=true
    if(!planner){
     planner=a
     const spot=pickAwningSpot(a)
     a.faceYaw=spot.yaw
     search=shelterPaths.access({x:p.x,z:p.z},0,spot)
    }
    shelterPaths.begin()
    const result=search.next()
    if(!result.done)return
    planner=search=null
    if(!result.value.length){detour(a);return}
    a.route=result.value
    nextLeg(a)
   }
   const dx=a.target.x-p.x,dz=a.target.z-p.z
   if(dx*dx+dz*dz<.095){
    if(a.route.length){nextLeg(a);return}
    if(!underArcade(p.x,p.z)){detour(a);return}
    a.arrived=true
    a.arrive.active=false
    a.route=null
    v.velocity.set(0,0,0)
   }
  }
  exit(v){
   const a=v.agent
   if(planner===a)planner=search=null
   a.route=null
   a.arrive.active=false
  }
 }

 // Register only the 43 dynamic street walkers (keep阿斌/小周/cook/story/courier fixed & deterministic!)
 const dyn=world.people.filter(p=>!p.fixed&&!p.courier)
 for(const p of dyn){
  p.hasUmbrella=(p.i%9)>=4
  const umbrella=p.hasUmbrella?makeUmbrella(UMBRELLA_COLORS[p.i%UMBRELLA_COLORS.length]):null
  if(umbrella)p.actor.root.add(umbrella)
  p.umbrella=umbrella

  const v=new YVehicle()
  v.position.set(p.x,0,p.z)
  v.maxSpeed=p.speed
  v.maxForce=6.5
  const target=new YVec3(p.x,0,p.z)
  const arrive=new ArriveBehavior(target,2.4,0.18)
  v.steering.add(arrive)
  const sm=new StateMachine(v)
  const agent={
   p,v,sm,arrive,target,
   stateName:'stroll',
   timer:6,wait:0,arrived:false,dt:.016,
   stoolRef:null,stallRef:null,seededSeat:null,
   faceYaw:p.angle,faceTargetYaw:null,snackLife:0,
   nextWaypoint(){
    const lane=(p.i%2?1:-1)*(1.05+(abs(sin(p.i*3.7+state.time*.1))*.85))
    const dir=p.dir||(p.i%2?1:-1)
    let nz=p.z+dir*(8+(p.i%5)*2.5)
    if(nz>42){p.dir=-1;nz=p.z-10}
    else if(nz<-184){p.dir=1;nz=p.z+10}
    target.set(clamp(lane,-2.12,2.12),0,clamp(nz,-184,42))
   }
  }
  v.agent=agent
  sm.add('stroll',new StrollState())
  sm.add('browse',new BrowseStallState())
  sm.add('dine',new DineTableState())
  sm.add('music',new WatchMusicState())
  sm.add('shelter',new RainShelterState())
  sm.changeTo('stroll')
  em.add(v)
  agents.push(agent)
 }

 // Pre-seed 4 seated dining citizens in chatting pairs at table 1 (21.86) and table 3 (-84.895)
 // leaving table 0 (-3.251, 28.89) completely free for the player & plus.py!
 const seedTables=[world.tables?.[1],world.tables?.[3]].filter(Boolean)
 let usedIdx=0
 for(const tb of seedTables){
  for(let sIdx=0;sIdx<2;sIdx++){
   const st=tb.stools[sIdx]
   // Pick nearest available dynamic citizen
   const a=agents[usedIdx++]
   if(!a)break
   a.p.x=st.x;a.p.z=st.z;a.p.angle=st.yaw
   a.v.position.set(st.x,0,st.z)
   a.seededSeat={tb,sIdx,key:stoolKey(tb,sIdx),x:st.x,z:st.z,yaw:st.yaw}
   a.sm.changeTo('dine')
   // Snap right into seated chatting posture immediately on load
   a.arrived=true
   a.arrive.active=false
   a.p.sit=true
   a.p.talking=2.5
   setSnack(a.p,SNACKS[a.p.i%SNACKS.length])
  }
 }
 // Pre-seed 4 citizens holding snacks / browsing
 for(let k=0;k<4&&usedIdx+k<agents.length;k++){
  const a=agents[usedIdx+k]
  setSnack(a.p,SNACKS[a.p.i%SNACKS.length])
  a.snackLife=24
 }

 function vacateStool(stool){
  for(const a of agents){
   if(a.stoolRef&&distance(a.stoolRef,stool)<.7){
    if(!clearStool(a,true))return false
    a.sm.changeTo('stroll')
   }
  }
  return true
 }

 function detour(a){
  const p=a.p,retry=a.detour
  // Release any reservation and walk along a clear segment, preferring
  // the aisle. Probe only on a stall, using the normal collision radius.
  p.dir=a.target.z>=p.z?-1:1
  a.sm.changeTo('stroll')
  a.v.velocity.set(0,0,0)
  const side=p.x>0?-1:1
  let best=0
  const directions=[[side,0],[0,p.dir],[0,-p.dir],[-side,0],
                    [side,1],[side,-1],[-side,1],[-side,-1]]
  for(const [dx,dz] of directions){
   // A parked wheel can clip the first step but be clear at 10 cm.
   // On a failed detour also test the initial sweep at walking resolution.
   if(retry){
    let clear=true
    for(let i=1;i<10;i++){
     const x=p.x+dx*i*.01,z=p.z+dz*i*.01
     if(world.blocked(x,z,.18)){clear=false;break}
    }
    if(!clear)continue
   }
   for(let i=1;i<=20;i++){
    const x=p.x+dx*i*.1,z=p.z+dz*i*.1
    if(world.blocked(x,z,.18))break
    if(i>best){best=i;a.target.set(x,0,z)}
   }
   if(best===20)break
  }
  a.detour=best>0
 }

 let distantTime=0
 const life=streetLife(world,state,agents,compact)
 function update(dt,t=state.time){
  const player=state.player,ride=state.ride
  const raining=rainingNow()
  life.tick(t,raining)
  // Beyond the mainland, batch only the unseen market steering. Island
  // decisions above, all reaction timers and player physics stay full rate.
  if(player.z>240){
   distantTime+=dt
   if(distantTime+1e-9<(compact?1/20:1/30))return
   dt=Math.min(.06,distantTime)
  }
  distantTime=0
  const voice=speaker(state)
  planned=false
  traffic=footTraffic(state.climate?.sky?.hour,state.climate?.sky?.rain??(raining?1:0))
  for(const a of agents){
   const p=a.p
   a.dt=dt
   if(a.retryExit>0)a.retryExit-=dt
   a.faceTargetYaw=null
   if(p.umbrella)p.umbrella.visible=raining&&p.hasUmbrella&&!p.reaction&&!p.down&&!p.stun&&!p.sit&&!p.anger&&!p.fear&&!p.swing&&!underArcade(p.x,p.z)
   if(p.snackMesh)p.snackMesh.visible=!p.stun&&!p.anger&&!p.swing
   // Talking over a bump does not evict a diner from a solid stool.
   // Keep the reservation and pause the meal until the incident resolves.
   if(p.focus&&p.sit&&!p.reaction&&!p.down&&!p.stun&&!p.anger&&!p.fear){
    p.ecoActive=false
    a.v.velocity.set(0,0,0)
    continue
   }
   const busy=!!p.focus||!!p.reaction||p.down>0||p.stun>0||p.anger>0||p.fear>0||p.social>0
   if(busy){
    if(planner===a)planner=search=null
    a.blockedTime=0
    p.ecoActive=false
    if(p.focus&&p.focus!==player)a.depart=Math.sign(p.z-p.focus.z)||p.dir
    if((p.sit||a.stoolRef||a.stallRef||p.watchingMusic)&&clearStool(a))a.sm.changeTo('stroll')
    if(p.snackMesh&&(p.reaction||p.down>0))setSnack(p,null)
    a.v.position.set(p.x,0,p.z)
    a.v.velocity.set(0,0,0)
    continue
   }
   if(a.depart){
    if(!clearStool(a)){
     p.ecoActive=false
     continue
    }
    p.dir=a.depart
    a.depart=0
    a.sm.changeTo('stroll')
   }else if(a.stallRef?.closed)a.sm.changeTo('stroll')
   // Standing under a roof or watching a show should not freeze the meal.
   if(a.snackLife>0&&a.stateName!=='dine'&&(a.snackLife-=dt)<=0)setSnack(p,null)
   p.ecoActive=true
   // Sync position before Yuka steering step
   a.v.position.set(p.x,0,p.z)
   if(p.outing||p===voice&&a.stateName==='stroll'&&!raining){
    a.faceTargetYaw=facing(p,p.outing?.target||player)
    a.v.velocity.set(0,0,0)
    a.arrive.active=false
    a.paused=true
    continue
   }
   if(a.paused){
    a.paused=false
    if(a.stateName==='stroll')a.arrive.active=true
   }
   a.sm.update()
   // Active avoidance of player & player's vehicle while strolling/browsing
   if(a.arrive.active&&a.stateName!=='dine'&&!p.sit)makeRoom(a,player,ride?.car,dt)
   else a.passing=0
  }
  em.update(dt)
  for(const a of agents){
   const p=a.p
   if(!p.ecoActive)continue
   if(p.sit&&a.stoolRef){
    p.x=a.stoolRef.x;p.z=a.stoolRef.z;p.angle=a.stoolRef.yaw
    p.ecoSpeed=0
    continue
   }
   const vx=a.v.velocity.x,vz=a.v.velocity.z
   const spd=Math.hypot(vx,vz)
   if(spd>.06&&!a.arrived){
    const nx=p.x+vx*dt,nz=p.z+vz*dt
    const okX=!world.blocked(nx,p.z,.18)
    const okZ=!world.blocked(okX?nx:p.x,nz,.18)
    if(okX)p.x=nx
    if(okZ)p.z=nz
    // Yuka can keep requesting full speed into a parked car or table.
    // Measure actual movement so an unreachable goal cannot hold a seat
    // or stall forever.
    p.ecoSpeed=Math.hypot(okX?vx:0,okZ?vz:0)
    p.ecoHeading=p.ecoSpeed>.01?Math.atan2(okX?-vx:0,okZ?-vz:0):p.angle
   }else{
    p.ecoSpeed=0
    p.ecoHeading=a.faceTargetYaw??p.angle
   }
   a.v.position.set(p.x,0,p.z)
   // Test actual progress across steps, including displacement from other
   // bodies after steering. Never time out an intentional stop.
   if(a.arrived||!a.arrive.active)a.blockedTime=0
   else{
    if(!a.blockedTime||(p.x-a.lastX)**2+(p.z-a.lastZ)**2>.04){
     a.lastX=p.x;a.lastZ=p.z;a.blockedTime=0
    }
    a.blockedTime+=dt
    if(a.blockedTime>1.5)detour(a)
   }
  }
 }

 function countByState(){
  const counts={}
  for(const a of agents)counts[a.stateName]=(counts[a.stateName]||0)+1
  return counts
 }

 // The clock skips overnight without simulating hours of pedestrian movement.
 // Release yesterday's meals in place, retrying a blocked aisle as usual.
 function morning(){
  distantTime=0
  life.reset()
  for(const a of agents){
   const p=a.p
   if(p.focus||p.reaction||p.down||p.stun||p.anger)continue
   if(p.snackMesh)setSnack(p,null)
   p.talking=0
   p.served=-10
   if(!clearStool(a)){a.wait=.35;continue}
   a.v.velocity.set(0,0,0)
   a.sm.changeTo('stroll')
  }
  for(const p of world.vendors?.values()||[]){
   if(!p.focus&&!p.reaction){p.talking=p.social=0;p.served=-10}
  }
 }
 function reset(){
  distantTime=0
  life.reset()
  for(const p of world.people){
   p.talking=0;p.served=-10;p.serviceYaw=null
  }
  for(const a of agents){
   a.depart=0
   a.p.sit=false
   a.snackLife=0
   if(a.p.umbrella)a.p.umbrella.visible=false
   clearStool(a);clearStall(a)
   setSnack(a.p,null)
   a.v.position.set(a.p.home.x,0,a.p.home.z)
   a.v.velocity.set(0,0,0)
   a.sm.changeTo('stroll')
  }
 }

 return {em,agents,life,update,morning,vacateStool,countByState,reset}
}
