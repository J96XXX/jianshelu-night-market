import {residents,islandClock,walkIsland,walkPose,remember,shopPost} from './islandSchedule.js'
import {castFor,counterRole,bindCast} from './voiceCast.js'
import {nearestCounter} from './trading.js'
import {activityPoints,pastime,lifeProps,islandCounters,sunWeather,phoneLift} from './islandLife.js'
import {vacationWear} from './islandGear.js'
import {attention,speaker,interrupted} from './dailyLife.js'
import {circuits,beginRoutine,followRoutine,recoveryPlanner} from './islandRoutine.js'
import {coastalRoutes,coastalWalk,startWalk} from './coastalLife.js'
import {bridgeEnd} from './island.js'
import {available} from './streetGames.js'
import {advanceReaction,checkVehicle} from './reactions.js'
import {phaseDelta,faceTravel} from './gait.js'
import {makeActor} from './actors.js'
import {makeShadow} from './atmosphere.js'
import {cos,sin,abs,PI,hypot,damp,wrap,clamp,height,distance} from './world.js'

export function tumble(remaining){
 const a=clamp((3.9-remaining)/.46,0,1),b=clamp(remaining/.95,0,1)
 return a*a*(3-2*a)*b*b*(3-2*b)
}
export function makeCrowd(city,couriers,capacity=0){
 const people=[]
 const counters=(city.stalls||[]).map(([x,z,name])=>({x,z,name}))
 const shops=(city.doors||[]).map(([side,z,,name,centre])=>({side,z,name,centre}))
 const men=['阿斌','小周','彦哥','阿东','老胡','小乐','阿伟','小夏','大齐','晓松','小梁','老余']
 const women=['阿宁','小满','小慧','林姐','小雅','小溪','晓芳','思思']
 function spawn(x,z,angle,job='',courier=null,look=1+(people.length+1)%19){
   const i=people.length
   const shop=job==='shop'
   const site=(shop||job==='cook')&&nearestCounter(shop?shops:counters,x,z,shop)
   const role=counterRole(job,site,i)
   const actor=courier?.rider||makeActor(look,role)
   const female=(actor.cast||castFor(look,role)).gender==='female'
   actor.root.scale.setScalar(1+sin(i*3421)*.046)
   city.scene.add(actor.root)
   const p={i,x,z,actor,job,courier,angle,home:{x,z,angle},phase:i,dir:i%2?1:-1,speed:1+.27*sin(i*5),
    name:shop?(role==='tea'?'奶茶妹':'店员'):job==='cook'?'摊主':job==='rider'?'骑手':(female?women[i%women.length]:men[i%men.length]),
    fixed:!!job,brave:!courier&&job!=='cook'&&(i%3===0||i%7===2),
    fear:0,stun:0,down:0,anger:0,social:0,swing:0,cool:0,hurt:0,talking:0,insults:0,
    shadow:makeShadow(city.scene,1.13,1.17),animClock:0,animHz:60,animUpdates:0,animSkips:0}
   bindCast(p,look,role)
   people.push(p)
   if(courier)courier.passenger=p
 }
 spawn(.18,48.34,PI+.35,'local')
 spawn(1.52,45.74,2.87,'local')
 for(let i=0;i<43;i++)spawn((i%2?1:-1)*(1.15+sin(i*531)*.49),38-i*5.37,i%2?PI:0)
 for(const [x,z,a,job] of city.staff)spawn(x,z,a,job)
 for(const c of couriers)spawn(c.bike.x,c.bike.z,-c.bike.a,'rider',c)
 for(let k=0;k<capacity;k++){
   // Two adult guest looks in the existing six/nine leased slots.
   spawn(0,-1000,0,'local',null,[5,14][k])
   const p=people.at(-1)
   p.islander=p.offDuty=true
   vacationWear(p.actor,k)
   p.actor.root.scale.x*=.94+.044*(k%4)
   p.actor.root.scale.z*=.964+.036*(k%3)
   p.actor.root.visible=p.shadow.visible=false
 }
 return people
}

// Stable actors keep their rig, shadow and identity in the contact solver.
// Only their jobs change. Keep nearby conversations and falls intact.
export function islandPopulation(people,blocked){
 const slots=people.filter(p=>p.islander)
 const resume=recoveryPlanner(blocked)
 const labels={local:'街坊',visitor:'游客',vendor:'店主',keeper:'守塔人',sailor:'水手',angler:'钓友'}
 const routes=coastalRoutes()
 const locals=slots.length?residents():[],clock=islandClock(locals)
 const posts=[...activityPoints.filter(q=>q.activity),...circuits,...routes,...locals],candidates=[]
 const scores=new Map()
 const byPriority=(a,b)=>scores.get(a)-scores.get(b)
 const roles={cycle:'骑行客',dog:'遛狗街坊',dance:'街舞艺人'}
 const range=(p,q)=>hypot(p.x-q.x,p.z-q.z)
 let next=0,active=false,x=0,z=0
 function populate(player,t,sky,state){
   clock(player,t,sky)
   const coast=player.z>35&&player.z<bridgeEnd+65&&Math.abs(player.x-177)<105
   if(!slots.length||!active&&!coast&&player.z<bridgeEnd-65)return
   if(t<next&&hypot(x-player.x,z-player.z)<3)return
   next=t+.19;x=player.x;z=player.z
   active=coast||player.z>=bridgeEnd-65
   candidates.length=0
   const voice=state&&speaker(state)
   if(active)for(const q of (player.z<bridgeEnd-65?routes:posts)){
     if(Math.abs(q.z-player.z)>=45||Math.abs(q.x-player.x)>=45)continue
     const dist=range(q,player)
     if(dist>=45)continue
     candidates.push(q)
     scores.set(q,dist-(q.actor?2:0)-(q.activity||q.stop==='fish'?4:0))
   }
   candidates.sort(byPriority)
   for(const p of slots){
     if(p.offDuty)continue
     const rank=candidates.indexOf(p.point)
     if(active&&range(p,player)<30&&(voice===p||p.routine||p.social||p.talking||p.down||p.focus||p.reaction||p.outing))continue
     if(active&&range(p,player)<65&&(rank>=0?rank<slots.length:candidates.length<slots.length))continue
     p.actor.root.visible=p.shadow.visible=false
     if(p.actor.activityProp)p.actor.activityProp.visible=false
     if(p.point?.walking){remember(p,t);p.point.actor=null}
     p.actor.setBeach?.(false)
     p.offDuty=true;p.trip=null;p.point=null;p.outing=null;p.resume=null;p.routine=null;p.activity=null;p.islandSite=null
   }
   for(const q of candidates){
     if(slots.some(p=>p.point===q))continue
     const beach=q.activity==='sun'
     const p=slots.find(p=>p.offDuty&&!!p.actor.setBeach===beach)||slots.find(p=>p.offDuty)
     if(!p)break
     if(blocked(q.x,q.z,.25)||range(q,player)<.64||slots.some(s=>s!==p&&!s.offDuty&&range(s,q)<.6))continue
     const home={x:q.x,z:q.z,angle:-q.a}
     if(q.walking)q.actor=p
     p.actor.setBeach?.(beach)
     p.actor.turnRate=0
     p.walkBack=resume;p.resume=p.outing=null
     p.departAt=t+3+p.i%5;p.freeAt=0
     // A rig is a lease. Never give a new passer-by a previous speaker's
     // listening pose, dance beat, or partially raised phone.
     p.animClock=0
     p.listening=p.watchingMusic=false
     p.activity=null
     p.recline=p.gesture=p.poseTime=undefined
     if(p.actor.activityProp)p.actor.activityProp.visible=false
     Object.assign(p,home,{home,trip:startWalk(q),point:q,routine:beginRoutine(q),offDuty:false,islandRole:q.role,islandSite:q.walking?shopPost(q):islandCounters.get(q),name:q.job||roles[q.activity]||labels[q.role]||'岛民',
       anger:0,stun:0,hurt:0,down:0,swing:0,fear:0,cool:0,social:0,talking:0,insults:0,served:-10,
       bump:null,nudge:0,pressure:0,focus:null,bumperRide:null,bumper:0,grace:0,reaction:null,mode:'idle',lastMode:null,
       lastBumper:-10,lastPress:-10,serviceYaw:null,lootAt:-99})
   }
 }
 populate.locals=locals
 return populate
}

export function advanceCrowd(people,couriers,dt,t,state,blocked,clear,islanders=people){
 const player=state.player,v=state.ride,voice=speaker(state)
 for(const p of people){
   if(p.islander&&p.offDuty)continue
   // A contact is an envelope with an end time. It must not lock out
   // subsequent actions for the rest of this actor's residency.
   if(p.bump&&p.bump.end<=t)p.bump=null
   const {actor,shadow,courier}=p,root=actor.root
   for(const k of ['fear','anger','social','cool','hurt','talking'])if(p[k])p[k]=Math.max(0,p[k]-dt)
   const site=p.site||p.stall
   if(site){
     p.offDuty=site.closed&&!p.focus&&!p.reaction&&!p.down&&!p.stun&&!p.social&&!p.talking&&!p.anger&&!p.fear&&!p.swing
     if(p.offDuty){root.visible=shadow.visible=false;continue}
   }
   const closed=p.gameOnly&&!available(p.game,state.climate?.sky.hour??20)
   if(p.gameOnly){
     // Finish a live conversation or apology without offering another round.
     p.offDuty=closed&&!p.focus&&!p.talking&&!p.reaction
     if(p.offDuty){root.visible=shadow.visible=p.storyRing.visible=false;continue}
   }
   checkVehicle(p,state)
   if(p.islander&&p.walkBack&&(p.reaction||p.fear)){
     p.resume??={x:p.x,z:p.z}
     p.resume.probe=p.resume.path=p.resume.goal=p.resume.best=p.resume.nextCheck=null
   }
   const reaction=advanceReaction(p,state,dt,blocked)
   if(courier&&!courier.borrowed){
     const bike=courier.bike
     p.stopped=!!(reaction||p.down||p.stun||p.social)
     p.x=bike.x;p.z=bike.z
     shadow.visible=false
     if(!p.stopped){
       root.rotation.x=0
       p.mode='ride'
       if(p.riding!==true||root.visible&&t>=(p.rideFrame||0)){
        actor.pose(t,0,0,true,0,false,0,0,0,{bump:p.bump})
        p.rideFrame=t+(abs(player.z-p.z)<12?1/30:1/12)
       }
       p.riding=true
       continue
     }
     p.riding=false
     p.x+=bike.x>0?.59:-.59
   }
   const dx=player.x-p.x,dz=player.z-p.z,d=hypot(dx,dz)
   root.visible=shadow.visible=d<(p.fixed?27:41)
   // A cyclist can leave the animation radius on the back half of a lap.
   // Keep the route ticking without evaluating any bones beyond the cut.
   const distantLap=p.routine?.goal&&!reaction&&!p.fear&&!p.anger&&!p.down&&!p.stun
   if(!root.visible&&!distantLap&&!p.point?.walking){
    p.lastMode=null
    if(p.storyRing)p.storyRing.visible=false
    continue
   }
   p.portrait=d<(p.portrait?13:11)&&!(courier&&!courier.borrowed)
   actor.setHeadLod?.(p.portrait,false)
   const face=Math.atan2(-dx,-dz)
   if(p.storyRing){
     p.storyRing.visible=!closed&&abs(dz)<40
     if(p.storyRing.visible){
       p.storyRing.position.set(p.x,height(p.x,p.z)+.025,p.z)
       const s=.94+.1*sin(t*3.2+p.i)
       p.storyRing.scale.setScalar(s)
     }
   }
   if(state.down||v||d>8.8||p.down){p.anger=0;p.swing=0}
   let heading=p.angle,speed=0,mx=0,mz=0
   function toward(x,z,n){
     const k=hypot(x,z)
     if(k<(p.routine?.goal ? .00001:.015))return
     heading=Math.atan2(-x,-z)
     speed=Math.min(n,k/dt)
     mx=x/k*speed;mz=z/k*speed
   }
   if(reaction){
     heading=reaction.heading
     speed=reaction.speed
   }else if(p.down||p.stun){
     if(!p.down)heading=face
   }else if(v&&p.bumperRide===v&&t-p.lastBumper<.18){
     heading=face
   }else if(p.anger>0){
     heading=face
     if(p.swing>0){
       const before=p.swing
       p.swing=Math.max(0,p.swing-dt)
       if(before>.215&&p.swing<=.215&&d<1.64&&clear(p,player)&&player.y<(p.islander?height(p.x,p.z):0)+.95)state.social.struck(p)
     }else if(d>1.04)toward(dx,dz,2.86)
     else if(!p.cool&&clear(p,player)){p.swing=.72;p.cool=1.6}
   }else if(p.focus&&!p.fear){
     const x=p.focus.x-p.x,z=p.focus.z-p.z
     heading=Math.atan2(-x,-z)
     if(p.focus!==player&&!p.fixed&&hypot(x,z)>2.7&&d>1.45)toward(x,z,1.12)
   }else if(p.serviceYaw!=null&&t-p.served<1.6&&!p.social){
     heading=p.serviceYaw
   }else if(p.social>0||(p.job==='cook'||p.job==='story')&&d<2.85){
     heading=face
   }else if(p.fear>0&&p.job!=='cook'&&p.job!=='story'&&!courier){
     if(p.fear>1.8)p.dir=dz>0?-1:1
     toward(clamp(-dx,-1,1),p.dir*2.6,3.45)
   }else if(p.ecoActive){
     heading=p.sit?p.angle:(p.ecoHeading??p.angle)
     speed=p.sit?0:(p.ecoSpeed||0)
   }else if(p.islander&&voice===p&&!p.routine&&p.point?.role!=='angler'){
     heading=face
   }else if(p.islander&&p.resume&&p.walkBack(p,t,player,toward)){
     // A search may yield without taking a step.
   }else if(p.islander&&p.outing&&!p.talking&&!p.bump){
     const a=p.outing,q=a.target
     if(a.kind==='view'){
       if(distance(p,q)>.08)toward(q.x-p.x,q.z-p.z,p.speed)
       else heading=q.angle
     }else heading=Math.atan2(p.x-q.x,p.z-q.z)
    }else if(p.point?.walking){
     if(p.talking||p.bump)heading=face
     else heading=walkIsland(p,islanders,state,blocked,t,dt,toward)??p.angle
   }else if(p.trip&&!p.talking&&!p.bump){
     const facing=coastalWalk(p,islanders,state,blocked,t,d,toward)
     if(facing!=null)heading=facing
   }else if((p.trip||p.routine)&&(p.talking||p.bump)){
     heading=face
   }else if(p.routine){
     const facing=followRoutine(p,islanders,state,blocked,dt,t,toward)
     if(facing!=null)heading=facing
   }else if(p.fixed){
     const shade=p.islander&&p.point?.shelter&&!sunWeather(state.climate?.sky)
     const h=shade&&!p.recline?p.point.shelter:p.home
     if(courier)heading=face
     else if(distance(h,p)>.08&&(d>.64||(h.x-p.x)*dx+(h.z-p.z)*dz<=0))toward(h.x-p.x,h.z-p.z,1.58)
     else if(p.islander){
       // Idle gaze follows the promenade. Give the phone, rod and towels
       // their own horizon instead of snapping to the nearest camera.
       const scan=.29*sin(.83*t+p.i)+.14*sin(1.52*t+.9*p.i)
       const aiming=p.point?.activity==='sun'||p.point?.role==='angler'
       heading=d<1.58?face:h.angle+(aiming?0:p.activity==='photo'?.19*scan:scan)
     }else heading=p.job==='local'&&d<3?face:h.angle
   }else{
     const avoid=abs(dz)<(v?.car?6:2.12)&&abs(dx)<(v?.car?1.7:.78)
     let goal=avoid?clamp(player.x+(dx>0?-1:1)*(v?.car?1.99:1.06),-2.17,2.17):p.home.x+.21*sin(t*.63+p.z*.29)
     for(const c of couriers){
       if(c.borrowed||!c.passenger||c.passenger.courier!==c||c.passenger.stopped)continue
       const {bike}=c
       if(!avoid&&abs(bike.z-p.z)<3.7&&abs(bike.x-p.x)<.93)goal=clamp(bike.x+(p.x>bike.x?.94:-.94),-2.11,2.11)
     }
     if(abs(dx)<.52&&abs(dz)<.8&&p.dir*dz>0)toward(goal-p.x,0,1.3)
     else toward(clamp((goal-p.x)*(avoid?2:1),-1.62,1.62),p.dir,p.speed*(avoid?1.42:1))
   }
   const startX=p.x,startZ=p.z
   // A witness can turn to look without sliding off a reserved seat.
   if(p.sit&&!reaction)speed=0
   if(speed){
     const nx=p.x+mx*dt,nz=p.z+mz*dt
     if(!blocked(nx,p.z,.18))p.x=nx
     if(blocked(p.x,nz,.18)){if(!p.fixed)p.dir*=-1}
     else p.z=nz
   }
   if(!p.ecoActive&&!reaction&&dt>0)speed=hypot(p.x-startX,p.z-startZ)/dt
   if(p.nudge){
     if(!reaction&&!p.sit)speed=Math.max(speed,Math.min(2.75,p.nudge/dt))
     p.nudge=0
   }
   if(!reaction)p.mode=p.sit?'sit':p.fear?'flee':speed>.05?'wander':'idle'
   p.phase+=phaseDelta(dt,speed,actor.strideScale??root.scale.x)
   p.angle=faceTravel(actor,p.angle,heading,dt)
   if(p.point?.walking){
     remember(p,t)
     p.islandSite=shopPost(p.point)
   }
   if(p.routine?.goal&&!reaction){
     const r=p.routine
     const travelled=speed*dt/root.scale.z
     // At top dead centre the pedal travels forward (-Z), like the tyre.
     r.crank=(r.crank+2*PI-travelled*1.52)%(2*PI)
     r.spin=(r.spin+travelled/.342)%(2*PI)
     r.turn=damp(r.turn,clamp(wrap(heading-p.angle),-.24,.24),9,dt)
   }
   if(!root.visible){p.lastMode=null;continue}
   root.position.set(p.x,height(p.x,p.z),p.z)
   root.rotation.y=p.angle
   const swing=p.swing>0&&p.swing<.32?sin(PI*p.swing/.32):0
   const u=reaction?reaction.age/reaction.duration:0
   const fall=p.mode==='fall'?u:p.mode==='ground'?1:p.mode==='rise'?1-u:0
   // Keep close portraits at render cadence while distant Rocketbox rigs run
   // at 30/15 Hz. World motion and collision remain full-rate, so this only
   // removes redundant mixer and bone work during long street views.
   p.animClock=(p.animClock??0)+dt
   p.animHz=d<12?60:d<24?30:15
   const event=p.outing&&!reaction&&voice!==p?attention(p,t,speed):null
   let activity=p.outing||p.resume||voice===p&&p.point?.role!=='angler'?event:p.islander?pastime(p,state,t,d,speed):null
   if(p.point?.walking&&!p.outing&&!p.resume&&voice!==p)
     activity=interrupted(p)?null:walkPose(p,speed)
   const animate=(p.activity??null)!==activity||p.lastMode!==p.mode||p.animClock+1e-8>=1/p.animHz
   if(animate){
    p.animClock=dt>=1/p.animHz?0:Math.max(0,p.animClock-1/p.animHz)
    p.lastMode=p.mode
    p.animUpdates=(p.animUpdates||0)+1
    if(p.islander||activity||p.activity){
      // Let a passer-by get up from the towel or lower a phone. Direct
      // contact and reactions still take precedence on this very frame.
      const hard=reaction||p.down||p.stun||p.social||p.focus||p.fear||p.talking||p.bump||p.anger||speed>.06||d<1
      const goal=Number(activity==='sun')
      const elapsed=Math.min(.1,Math.max(0,t-(p.poseTime??t)))
      p.recline=hard||p.recline==null?goal:p.recline+clamp(goal-p.recline,-elapsed*1.85,elapsed*1.34)
      if(!event){
        p.gesture=p.activity===activity?Math.min(1,(p.gesture??1)+elapsed*3.6):p.poseTime==null?1:0
        if(activity==='photo')p.gesture=Math.min(p.gesture,phoneLift(p,t))
      }
      p.poseTime=t
      p.activity=activity
      lifeProps(actor,activity)
    }
    const dance=state.dancing&&voice!==p&&!activity&&!p.outing&&!p.routine&&!p.resume&&d<4.8&&p.job==='local'&&!p.anger&&!p.fear&&!p.down&&!p.social&&!p.focus&&!speed?t-state.danceStart-.52-.18*(p.i%3):(p.watchingMusic&&!p.anger&&!p.fear&&!p.down&&!speed?(t+p.i*.7)%4:-1)
    actor.pose(t,p.phase,speed,false,0,false,swing,0,0,{reaction,bump:p.bump,sit:!!p.sit,dancing:!reaction&&(dance>=0||activity==='dance'),islandActivity:activity,routine:p.routine,recline:p.recline,gesture:p.gesture})
    if(!reaction)actor.perform(t,p.phase,speed,{i:p.i,fall,kick:swing,serve:t-(p.served??-10),stun:p.stun,talk:(activity==='chat'||p.talking>0&&!p.listening)&&!p.anger,alert:p.anger>0||p.swing>0,dance,sit:!!p.sit,carrying:!!p.snackKind})
    if(!reaction&&p.snackKind&&!p.down&&!p.anger&&!p.swing&&!p.stun)actor.carryPose(p.snackKind,0)
    actor.posture(fall,p.stun?sin(PI*p.stun/.46):0,p.swing>.32?sin(PI*(p.swing-.32)/.4):0,p.talking?t:0,p.anger>0&&!p.swing?1:0)
   }else p.animSkips=(p.animSkips||0)+1
   shadow.position.copy(root.position)
   shadow.position.x+=sin(p.angle)*fall*.2
   shadow.position.z+=cos(p.angle)*fall*.2
   shadow.position.y+=.01
   shadow.rotation.order='YXZ';shadow.rotation.y=p.angle
   shadow.scale.y=activity==='cycle'?1.85:1+fall*1.25+.85*(p.recline||0)
 }
}

