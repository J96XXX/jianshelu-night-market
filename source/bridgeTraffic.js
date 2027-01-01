import {driver} from './coastalFigures.js'
import {bridgeX as X,bridgeStart,bridgeEnd,section} from './island.js'
import {makeFleetCar,groundShade} from './fleet.js'
const {abs,min,max,hypot,PI,sin,cos}=Math
// A circulating route keeps the same vehicles in sight through both
// turnarounds. The middle is kept free for overtaking and portal arrivals.
const south=bridgeStart-4,north=bridgeEnd+10,R=2.44,L=north-south,arc=PI*R,lap=2*(L+arc)
function pose(c){
 const back=c.s>=L+arc,u=c.s-(back?L+arc:0),sign=back?-1:1
 c.sign=sign
 if(u>=L){
   const a=(u-L)/R
   c.z=(back?south:north)+sign*R*sin(a)
   c.x=X-sign*R*cos(a)
   c.a=(back?0:PI)-a
 }else{
   c.z=back?north-u:south+u
   const lane=c.z<bridgeStart?R-(R-2.01)*(c.z-south)/(bridgeStart-south):c.z<bridgeStart+60?min(R,section(c.z).half-1.31):R
   c.x=X-sign*(lane-c.shift)
   c.a=back?0:PI
 }
 c.toTurn=L-u
}
// Local, transient traffic is separate from the player's 15 persistent
// vehicles, so borrowing, saving and resetting a car cannot alias a commuter.
export function trafficFlow(compact,random=Math.random){
 const count=compact?12:18,space=lap/count
 const cars=Array.from({length:count},(_,i)=>{
   const c={s:(i+.18+.62*random())*space,cruise:9.2+random()*4,speed:8,shift:0,steer:0,
     kind:['city','taxi','sports','delivery'][Math.floor(random()*4)]}
   pose(c)
   return c
 })
 const nearby=[],loans=[]
 // A loan moves the same chassis between owners. Never clone a car into
 // the player's lane or leave a second traffic collider at the door.
 const initial=cars.slice()
 for(const [i,c] of cars.entries())Object.assign(c,{car:true,commuter:true,id:-1000-i,hold:0,passed:false})
 function eligible(c,p){
   return active&&c.speed<=3.6&&hypot(c.x-p.x,c.z-p.z)<=3.35&&cars.includes(c)
 }
 function closest(p){
   if(!active||abs(p.x-X)>8)return
   let best,dist=Infinity
   for(const c of cars)if(eligible(c,p)){
     const d=hypot(p.x-c.x,p.z-c.z)
     if(d<dist){dist=d;best=c}
   }
   return best
 }
 function take(c,p,vehicles){
   if(!eligible(c,p))return false
   cars.splice(cars.indexOf(c),1)
   loans.push(c);vehicles.push(c)
   c.speed=c.shift=c.steer=c.hold=0
   c.borrowed=true;c.passed=false
   return true
 }
 function release(c,vehicles){
   const i=vehicles.indexOf(c)
   if(i>=0)vehicles.splice(i,1)
   loans.splice(loans.indexOf(c),1)
   c.driver?.reset()
   if(c.model){
     c.model.door.rotation.y=c.model.passenger.rotation.y=0
     c.model.turn(0)
     c.model.root.visible=c.shadow.visible=false
   }
   c.borrowed=false;c.speed=c.steer=c.shift=c.hold=0;c.passed=false
 }
 function reset(vehicles){
   for(const c of loans.slice())release(c,vehicles)
   cars.splice(0,cars.length,...initial)
   for(const [i,c] of cars.entries()){
     c.s=(i+.5)*space;c.speed=8;c.shift=c.hold=0;c.passed=false
     pose(c)
   }
   placed=active=false
 }
 // On leaving a borrowed car behind, the passenger resumes the commute
 // off camera. Insert in a real gap in lap order, at most one per tick.
 function returnLoan(c,p,vehicles){
   let index=-1,insert=0,size=22
   for(let i=0;i<max(1,cars.length);i++){
     const a=cars[i]?.s||0,b=cars[(i+1)%cars.length]?.s||0
     const width=cars.length<2?lap:(b-a+lap)%lap
     if(width<=size)continue
     for(const f of [.5,.24,.76]){
       const q={s:(a+width*f)%lap,shift:0}
       pose(q)
       if(hypot(q.x-p.x,q.z-p.z)<140||vehicles.some(v=>hypot(q.x-v.x,q.z-v.z)<7))continue
       index=i+1;insert=q.s;size=width;break
     }
   }
   if(index<0)return false
   release(c,vehicles)
   c.s=insert;pose(c);cars.splice(index,0,c)
   return true
 }
 let active=false,placed=false
 function blocked(x,z,r,ignore){
   if(!active||z<south-6||z>north+6||abs(x-X)>5+r)return false
   for(const c of cars){
     if(c===ignore||abs(z-c.z)>2.1+r||abs(x-c.x)>2.1+r)continue
     const dx=x-c.x,dz=z-c.z,s=sin(c.a),k=cos(c.a)
     if(max(0,abs(dx*k+dz*s)-.57)**2+max(0,abs(dx*s-dz*k)-1.58)**2<(r+.26)**2)return true
   }
   return false
 }
 function update(dt,state,vehicles,people,parkedRig){
   const p=state.player,ride=state.ride
   for(const c of loans){
     c.driver?.yieldSeat(dt)
     if(c!==ride&&state.boarding?.v!==c&&hypot(c.x-p.x,c.z-p.z)>145&&returnLoan(c,p,vehicles))break
   }
   active=p.z>south-120&&p.z<north+120&&abs(p.x-X)<145
   if(!active)return
   nearby.length=0
   if(parkedRig&&abs(parkedRig.x-X)<6)nearby.push(parkedRig)
   for(const v of vehicles)if(v!==ride&&abs(v.x-X)<6&&v.z>south-6&&v.z<north+6)nearby.push(v)
   // Once, before the first visible frame, move a random starting slot
   // clear of an existing parked car. A slot owns at least 31 m of road.
   if(!placed){
     placed=true
     const overlaps=c=>hypot(c.x-p.x,c.z-p.z)<5||
       nearby.some(v=>hypot(v.x-c.x,v.z-c.z)<5)
     for(const c of cars)if(overlaps(c)){
       const initial=c.s
       for(const offset of [12,-12,6,-6]){
         c.s=(initial+lap+offset)%lap
         pose(c)
         if(!overlaps(c))break
       }
     }
   }
   const rain=state.climate?.sky?.rain||0
   for(let i=0;i<cars.length;i++){
     const c=cars[i],lead=cars[(i+1)%cars.length],gap=c===lead?lap:(lead.s-c.s+lap)%lap
     let speed=min(c.cruise*(1-.22*rain),max(0,(gap-6.2)*.76))
     if(c.toTurn<18)speed=min(speed,3.25+max(0,c.toTurn)*.45)
     let shift=0,obstacle=40,room=true
     const dir=c.sign
     // Do not overtake a car while the player is walking around its
     // bumper. State.player already follows the seat during boarding.
     const boarding=state.boarding?.v
     if(boarding?.commuter&&abs(boarding.x-c.x)<2.2&&abs(boarding.z-c.z)<32)room=false
     // Only one direction can reserve the centre for an overtake. Check
     // both straight lanes and leave an unoccupied space behind a queue.
     function check(q,r){
       const dz=(q.z-c.z)*dir,u=(X-q.x)*dir
       if(dz< -5||dz>32||abs(u-R)>r+.95)return
       if(abs(u)<r+.91)room=false
       obstacle=min(obstacle,dz)
     }
     check(p,ride?.97:.4)
     for(const v of nearby)if(abs(v.z-c.z)<33)check(v,v.car||v===parkedRig?1:.42)
     for(const q of people)if(!q.offDuty&&abs(q.z-c.z)<32&&abs(q.x-X)<4.25)check(q,.37)
     if(obstacle<32){
       if(c.toTurn<6)room=false
       for(const q of cars)if(q.sign!==dir&&abs(q.z-c.z)<70&&q.shift>0&&c.shift===0)room=false
       if(room)shift=c.z<bridgeStart+60?min(R,section(max(c.z,bridgeStart)).half-1.31):R
       if(!room||c.shift<1.98)speed=min(speed,max(0,(obstacle-5.3)*.75))
       if(obstacle<0&&!room)speed=min(c.cruise,max(0,(gap-6.2)*.76))
     }
     // A pedestrian waiting by a railing can flag the near lane without
     // stepping in front of a bumper. Release after a single short stop.
     const ahead=(p.z-c.z)*dir,lateral=abs(p.x-c.x)
     if(ahead>32||ahead< -5){c.hold=0;c.passed=false}
     if(!ride&&!state.boarding&&!state.fishing&&!c.passed&&c.toTurn>3&&
         (X-p.x)*dir>0&&ahead>=-1.4&&ahead<24&&lateral>=1.38&&lateral<=3.23){
       speed=min(speed,max(0,(ahead-.1)*1.16))
       if(ahead<1.4&&(c.hold+=dt)>4.2)c.passed=true
     }
     const previous=c.shift
     c.shift+=max(-dt*1.68,min(dt*1.68,shift-c.shift))
     c.speed=max(0,min(c.speed+dt*2.3,max(c.speed-dt*7.8,speed)))
     const step=min(c.speed*dt,max(0,gap-5.7))
     const old=c.s,oldX=c.x,oldZ=c.z
     c.s=(c.s+step)%lap
     pose(c)
     // Last metre guard, including the approach to the curved end bays.
     const near=(q,d)=>abs(q.z-c.z)<d&&abs(q.x-c.x)<(c.toTurn<0?d:d-2.04)&&hypot(q.x-c.x,q.z-c.z)<d&&hypot(q.x-c.x,q.z-c.z)<hypot(q.x-oldX,q.z-oldZ)
     if(near(p,ride?3.9:3.25)||nearby.some(v=>near(v,v.car||v===parkedRig?3.9:3.25))){
       c.s=old;c.shift=previous;c.speed=0;pose(c)
     }
   }
 }
 return {cars,loans,closest,take,reset,blocked,update,get active(){return active}}
}
export function bridgeTraffic(scene,compact,height,fleet){
 const flow=trafficFlow(compact)
 for(const [i,c] of flow.cars.entries()){
   const spec=fleet.find(s=>(s.kind||'city')===c.kind)
   Object.assign(c,spec)
   c.model=makeFleetCar(c.kind)
   c.driver=driver(c.model,i)
   c.shadow=groundShade(scene,c.model.profile)
   scene.add(c.model.root)
   c.model.root.visible=c.shadow.visible=false
 }
 flow.draw=p=>{
   for(const c of flow.cars){
     const d=abs(p.z-c.z)+abs(p.x-c.x),model=c.model
     model.root.visible=flow.active&&d<(compact?84:126)
     c.shadow.visible=model.root.visible&&d<42
     if(!model.root.visible)continue
     model.show(d,false)
     model.brake.value=c.speed<3?1:0
     for(const w of model.wheels)w.rotation.x=-c.s/model.profile.R
     model.place(c,height,false)
   }
 }
 return flow
}
