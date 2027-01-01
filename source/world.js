import {steerDrive,settleDrive,collisionResponse,resetDrive} from './streetDrive.js'
import {promenade} from './coastalFigures.js'
import {bridgeTraffic} from './bridgeTraffic.js'
import {island} from './island.js'
import {accessRoute,doorGap,standZ} from './boarding.js'
import {vehicleGap,vehicleRadius} from './contacts.js'
import {street,atGate} from './passages.js'
import {makeWalker} from './groundMotion.js'
import {diningCenters} from './marketRegions.js'
import * as T from 'three'
import {inPort,portHeight,portWall,offsetX,offsetZ,streetGate,coastHeight,coastWall,onCoast,lampWall,road,roadEnd,radius,bendStart} from './portGround.js'
import {makeScooter,scooterPaint} from './scooter.js'
import {makeCrowd,advanceCrowd,islandPopulation} from './crowd.js'
import {makeFleetCar,arrivals,groundShade,pulseBeacons} from './fleet.js'
import {makeActor} from './actors.js'
import {makeShadow} from './atmosphere.js'
export const {sin,cos,abs,hypot,PI}=Math
export const clamp=T.MathUtils.clamp
export const damp=T.MathUtils.damp
export const wrap=x=>Math.atan2(sin(x),cos(x))
export const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z)
export const height=(x,z)=>island.height(x,z)??(inPort(x)?portHeight(x,z):onCoast(x,z)?coastHeight(x,z):street.height(x,z)+.016)
// Match the road ribbon and kerbs rendered by coast.js, not the sand below.
export function tyreHeight(x,z){
 const y=height(x,z)
 if(z>=173||x>radius+116||z<bendStart-2)return y
 const side=x>radius?abs(z-(bendStart+radius)):z>=bendStart?
   abs(hypot(x-radius,z-bendStart)-radius):abs(x)
 if(side<3.75)return y+.029
 if(side<4.59&&z>=bendStart-1&&x<=radius+110)return y+.024
 return y
}
export function initWorld(city,islandCapacity=0){
 const {scene}=city
 const stalls=city.stalls.map(([x,z,name],id)=>({x,z,name,id}))
 const vehicles=city.bikes.map(([x,y,z,a],id)=>({id,x,z,a:-a,car:false,model:null}))
 const paints=[0xc72e2e,0xe9d8b2,0x338f9f,0x324259]
 const paintCache=new Map()
 let original
 function createVehicle(v){
   if(v.car){
     const m=makeFleetCar(v.kind||v.special||v.portModel||v.series||'city')
     v.model=m
     v.shadow=groundShade(scene,m.profile)
     m.root.position.set(v.x,height(v.x,v.z),v.z)
     m.root.rotation.y=-v.a
     scene.add(m.root)
     return
   }
   if(!original){
     original=makeScooter(paints[0])
     original.wheels.forEach((w,i)=>w.name='rolling'+i)
     original.steering.name='turning'
   }
   const root=original.root.clone()
   const color=city.bikePaints?.[v.id]??paints[Math.abs(v.id)%paints.length]
   if(!paintCache.has(color))paintCache.set(color,scooterPaint(color))
   root.traverse(o=>{if(o.material===original.paint)o.material=paintCache.get(color)})
   const wheels=original.wheels.map((w,i)=>root.getObjectByName('rolling'+i))
   const tail=root.children.find(o=>o.material===original.tail)
   v.model={root,wheels,tail,steering:root.getObjectByName('turning')}
   v.shadow=makeShadow(scene,1.22,2.55)
   root.position.set(v.x,height(v.x,v.z),v.z)
   root.rotation.y=-v.a
   scene.add(root)
   if(v.id>=0)city.removed.add(v.id)
 }
 for(const [x,z,a] of [[1.49,49.8,0],[-1.77,-56,.2]]){
   const v={x,z,a,car:false,id:-vehicles.length}
   vehicles.push(v)
   createVehicle(v)
 }
 // North of the warehouse loop. Leave the through lanes and pier approaches clear.
 // The two dispatch cars and the rescue van now use the same driving, collision
 // and reset paths as the rest of the fleet.
 const bay=i=>({x:offsetX-3.2+i*3.65,z:offsetZ-(i>=7?33.3:32.5),a:PI-.23})
 const police={special:'police',label:'夜市治安巡逻车',maxSpeed:17.6,accel:7.9,turnRate:.43,hornFreq:620}
 const ambulance={special:'ambulance',label:'夜市急救救护车',maxSpeed:15.2,accel:6.3,turnRate:.39,hornFreq:540}
 const fleet=[
   {label:'城市电动汽车'},{label:'城市电动汽车'},
   {kind:'sports',label:'街跑双门轿跑',maxSpeed:18,accel:8.2,turnRate:.44,hornFreq:520},
   {kind:'taxi',label:'夜市出租车',maxSpeed:15.5,accel:6.4,turnRate:.40,hornFreq:430},
   {kind:'delivery',label:'配送厢车',maxSpeed:12.5,accel:4.8,turnRate:.34,hornFreq:280},
   police,ambulance,police,police,ambulance
 ]
 fleet.forEach((spec,i)=>{
   const v={...bay(i),...spec,car:true,id:-vehicles.length-10,speed:0,steer:0,siren:false}
   vehicles.push(v)
   createVehicle(v)
 })
 // The pier fleet shares parking, driving and reset with the night market.
 for(const [x,a,portModel,label] of [
   [-54,PI/2-.045,'pickup','港务平板皮卡'],
   [-61,-PI/2+.045,'harborVan','渔港客货车']
 ]){
   const v={x:x+offsetX,z:offsetZ-3.85,a,portModel,label,car:true,id:-410-vehicles.length,
     speed:0,steer:0,maxSpeed:13,accel:5.2,turnRate:.36,hornFreq:330}
   vehicles.push(v)
   createVehicle(v)
 }
 for(const spec of arrivals){
   const v={...spec,x:offsetX+spec.x,z:offsetZ+spec.z,car:true,id:-600-vehicles.length,speed:0,steer:0}
   vehicles.push(v)
   createVehicle(v)
 }
 // 7 real folding tables with red plastic stools extracted from original street GLB
 const tables=diningCenters.map(([x,z],id)=>({
   id,x,z,
   topY:height(x,z)+.635,
   seatY:height(x,z)+.34,
   stools:[{x,z:z-.77,yaw:PI},{x,z:z+.77,yaw:0}]
 }))
 const commuters=islandCapacity?bridgeTraffic(scene,city.compact,height,fleet):null
 const parking=vehicles.map(({x,z,a})=>({x,z,a}))
 function resetVehicles(){
   commuters?.reset(vehicles)
   if(commuters)for(const car of commuters.cars)resetDrive(car,true)
   vehicles.length=parking.length
   vehicles.forEach((v,i)=>{
     Object.assign(v,parking[i],{speed:0,steer:0,pushTime:0,slideDelay:0})
     resetDrive(v,true)
     if(v.special)v.siren=false
     if(!v.model)return
     if(v.id>=0){
       scene.remove(v.shadow,v.model.root)
       v.shadow.geometry.dispose()
       v.model=null
       city.removed.delete(v.id)
     }else{
       if(v.car){
         v.model.turn(0)
         v.model.door.rotation.y=v.model.passenger.rotation.y=0
         v.model.brake.value=v.model.reverse.value=0
         pulseBeacons(v.model,0,false)
       }else if(v.model.steering)v.model.steering.rotation.y=0
       for(const w of v.model.wheels)w.rotation.x=0
     }
   })
   for(const c of couriers){
     const {bike,initial}=c
     c.borrowed=false
     c.trip=null
     c.dir=initial.dir
     c.intro=initial.intro
     c.wait=initial.wait
     Object.assign(bike,{x:initial.x,z:initial.z,a:initial.a,speed:0,steer:0})
     const {root,wheels,steering}=bike.model
     bike.model.tail.material=original.tail
     root.position.set(bike.x,height(bike.x,bike.z),bike.z)
     root.rotation.set(0,-bike.a,0)
     if(steering)steering.rotation.y=0
     for(const w of wheels)w.rotation.x=0
     bike.shadow.position.set(bike.x,height(bike.x,bike.z)+.009,bike.z)
     bike.shadow.rotation.order='YXZ'
     bike.shadow.rotation.y=-bike.a
     const p=c.passenger
     if(p){
       p.courier=c
       p.reaction=null
       p.fixed=true
       p.riding=true
       p.stopped=false
       p.x=bike.x
       p.z=bike.z
       p.angle=-bike.a
       p.home.x=bike.x
       p.home.z=bike.z
       p.home.angle=-bike.a
       p.dir=c.dir
       p.fear=p.stun=p.down=p.anger=p.social=p.swing=p.cool=p.hurt=p.talking=p.insults=0
       p.shadow.visible=false
       p.actor.root.position.copy(root.position)
       p.actor.root.rotation.set(0,root.rotation.y,0)
       p.actor.pose(0,0,0,true,0,false,0,0)
     }
   }
 }
 function wall(x,z,r=.24,eyeY){
   return island.wall(x,z,r,eyeY)??mainlandWall(x,z,r,eyeY)
 }
 function mainlandWall(x,z,r,eyeY){
   if(lampWall(x,z,r))return true
   if(inPort(x))return portWall(x,z,r,eyeY)
   if(onCoast(x,z))return coastWall(x,z,r,eyeY)
   return atGate(x,z-streetGate,r)||street.blocked(x,z,r,eyeY!==undefined&&eyeY>height(x,z)+1.35)
 }
 let contactVehicle,parkedRig
 function parkRig(site){parkedRig=site}
 function blocked(x,z,r=.24,ignore=null,overhang=false,vehicle=false,heading){
   if(parkedRig&&(x-parkedRig.x)**2+(z-parkedRig.z)**2<(r+1.03)**2)return true
   // The street atlas reports "solid" beyond its baked bounds. A bumper
   // projecting past the continuous coast mesh still checks real obstacles.
   if(commuters?.blocked(x,z,r,ignore))return true
   const ext=island.wall(x,z,r,undefined,vehicle)
   if(ext!=null){if(ext)return true}
   else if(overhang&&!onCoast(x,z)){
     if(atGate(x,z-streetGate,r)||lampWall(x,z,r)||coastWall(x,z,r))return true
   }else if(mainlandWall(x,z,r))return true
   for(const v of vehicles){
     if(v===ignore||abs(z-v.z)>3||abs(x-v.x)>3)continue
     // A scooter also tests its centre and both tyres against the car.
     // Use those same three discs from the driver's side so a push cannot
     // leave the bike trapped in a gap between two bumper probes.
     if(heading!=null&&!v.car&&v.model){
       const limit=(.31+vehicleRadius(ignore))**2
       for(let i=-1;i<=1;i++){
         if(vehicleGap(ignore,v.x+i*.55*sin(v.a),v.z-i*.55*cos(v.a),x,z,heading)<limit){
           contactVehicle=v
           return true
         }
       }
     }
     if(vehicleGap(v,x,z)<(r+vehicleRadius(v))**2){contactVehicle=v;return true}
   }
   return false
 }
 function fits(v,x,z,a){
   contactVehicle=null
   const p=v.model?.profile,s=sin(a),c=cos(a)
   const r=p?.W??(v.car?.81:.31),span=p?p.bumper+p.corner-r:(v.car?.91:.55)
   if(blocked(x,z,r,v,false,true,v.car?a:undefined))return false
   // A wider moving car can catch the stationary car's bumper between
   // its own corner probes. Check the other four corners once per pose.
   // Keep the extra work out of pedestrian, bike and scenery queries.
   if(p&&v.car)for(const other of vehicles){
     if(!other.car||other===v)continue
     const q=other.model?.profile
     if(!q)continue
     const reach=p.bumper+p.W+q.bumper+q.W
     if(abs(x-other.x)>reach||abs(z-other.z)>reach)continue
     const sn=sin(other.a),cs=cos(other.a),limit=(p.corner+q.corner)**2
     for(let side=-1;side<=1;side+=2)for(let end=-1;end<=1;end+=2){
       const u=other.x+side*q.side*cs+end*q.bumper*sn
       const w=other.z+side*q.side*sn-end*q.bumper*cs
       if(vehicleGap(v,u,w,x,z,a)<limit){contactVehicle=other;return false}
     }
   }
   for(const dir of [-1,1]){
    if(blocked(x+s*span*dir,z-c*span*dir,r,v,false,true))return false
    if(!p)continue
    // A disc at either axle alone misses a bollard grazing a bumper corner.
    const endX=x+s*p.bumper*dir,endZ=z-c*p.bumper*dir
    const coastal=onCoast(x,z)&&onCoast(x+s*span*dir,z-c*span*dir)
    if(blocked(endX+c*p.side,endZ+s*p.side,p.corner,v,coastal,true)||
       blocked(endX-c*p.side,endZ-s*p.side,p.corner,v,coastal,true))return false
   }
   return true
 }
 // Match walker clearance from the seat to the landing. Ignore only the
 // scooter being used. Baked racks deploy a bike into the aisle separately.
 function bikePath(v,x,z){
   const dx=x-v.x,dz=z-v.z,n=Math.ceil(hypot(dx,dz)/.04)
   for(let i=1;i<n;i++)if(blocked(v.x+dx*i/n,v.z+dz*i/n,.24,v))return false
   return true
 }
 function mount(v,free,from){
   if(from&&!v.car&&v.model&&!bikePath(v,from.x,from.z))return false
   const courier=couriers.find(c=>c.bike===v&&!c.borrowed)
   let angle=v.a
   if(!v.model||!fits(v,v.x,v.z,v.a)){
    if(v.car||onCoast(v.x,v.z))return false
    const side=Math.sign(v.x)||1
    angle=Math.cos(v.a)>0?0:PI
    let found=false
    for(const dz of [0,1,-1,2,-2,3,-3]){
     for(const offset of [1.84,1.21,.52,-.34,-1.2,-1.8]){
      // A scooter pushed off its stand needs a clear bike length ahead.
      const x=side*offset,z=v.z+dz
      if(!v.model&&(!fits(v,x,z-.7*cos(angle),angle)||!fits(v,x,z-1.4*cos(angle),angle)))continue
      if(fits(v,x,z,angle)&&(!free||free(x,z,courier?.passenger))){
       v.x=x
       v.z=z
       v.a=angle
       found=true
       break
      }
     }
     if(found)break
    }
    if(!found)return false
   }
   if(v.commuter&&!v.borrowed&&(!from||!commuters.take(v,from,vehicles)))return false
   if(!v.model)createVehicle(v)
   resetDrive(v)
   v.speed=v.slideDelay=v.pushTime=0
   v.steer=0
   if(courier){
     courier.borrowed=true
     courier.intro=null
     courier.wait=0
     if(!vehicles.includes(v))vehicles.push(v)
     const {root,steering}=v.model
     root.visible=v.shadow.visible=true
     root.position.set(v.x,height(v.x,v.z),v.z)
     root.rotation.set(0,-v.a,0)
     if(steering)steering.rotation.y=0
     v.shadow.position.set(v.x,height(v.x,v.z)+.009,v.z)
     v.shadow.rotation.order='YXZ'
     v.shadow.rotation.y=-v.a
     const p=courier.passenger
     if(p){
       p.courier=null
       p.fixed=false
       p.riding=false
       p.stopped=false
       const spot=exit(v,free,p)||exit(v)||{x:v.x+(v.x>0?-.83:.83),z:v.z}
       if((p.down<=0&&p.stun<=0)||blocked(p.x,p.z,.18)){
         p.x=spot.x
         p.z=spot.z
       }
       p.home.x=onCoast(p.x,p.z)?p.x:clamp(p.x,-2.1,2.1)
       p.home.z=p.z
       p.dir=courier.dir
       p.angle=Math.atan2(-(v.x-p.x),-(v.z-p.z))
       p.actor.root.position.set(p.x,height(p.x,p.z),p.z)
       p.actor.root.rotation.set(0,p.angle,0)
       p.actor.root.visible=true
       if(p.down<=0&&p.stun<=0)p.actor.pose(0,p.phase,0,false,0,false,0,0)
       p.shadow.visible=true
       p.shadow.position.set(p.x,height(p.x,p.z)+.01,p.z)
     }
   }
   return true
 }
 function exit(v,free,ignore){
   if(v.car&&v.model?.profile){
    // Stand behind the open door, preferring the driver's side. Test the
    // opposite hinge too before considering a confined-space dismount.
    const c=cos(v.a),s=sin(v.a)
    for(const side of [-doorGap,doorGap]){
     const x=v.x+c*side-s*standZ,z=v.z+s*side+c*standZ
     if(!blocked(x,z)&&(!free||free(x,z,ignore))&&accessRoute(v,{x,z},blocked))return {x,z}
    }
   }
   for(const radius of v.car?[1.22,1.7,2.14,2.7]:[.83,1.18,1.6,2.12]){
    for(const off of [-.5,.5,-.75,.75,1,0,-.25,.25]){
     const x=v.x+sin(v.a+PI*off)*radius,z=v.z-cos(v.a+PI*off)*radius
     if(!blocked(x,z)&&(!free||free(x,z,ignore))&&(v.car?clear(v,{x,z}):bikePath(v,x,z)))return {x,z}
    }
   }
 }
 // Roll at most two loose scooters. Test both final capsules against
 // each other, the car, and the world before applying either wheel spin.
 // The fleet list excludes couriers in service and undeployed racks have
 // no model. Neither is eligible to move here.
 const loose=b=>b?.model&&!b.car&&!b.speed
 function roll(b,x,z){
   const spin=((b.x-x)*sin(b.a)-(b.z-z)*cos(b.a))/.265
   for(const wheel of b.model.wheels)wheel.rotation.x-=spin
 }
 function nudge(v,b,x,z,s,c){
   if(!loose(b))return false
   const bx=b.x,bz=b.z,dx=x-v.x,dz=z-v.z
   const side=Math.sign((bx-x)*c+(bz-z)*s)||1
   const shift=side*hypot(dx,dz)*.55
   for(let i=0;i<2;i++){
     const u=bx+dx+(i?0:c*shift),w=bz+dz+(i?0:s*shift)
     const clear=fits(b,u,w,b.a)
     b.x=u;b.z=w
     if(clear&&fits(v,x,z,v.a)){roll(b,bx,bz);return true}
     const other=contactVehicle
     if(other!==b&&loose(other)){
       const ox=other.x,oz=other.z
       const outward=(Math.sign((ox-x)*c+(oz-z)*s)||-side)*abs(shift)
       for(let j=0;j<2;j++){
         other.x=ox+dx+(j?0:c*outward)
         other.z=oz+dz+(j?0:s*outward)
         if(fits(other,other.x,other.z,other.a)&&fits(b,u,w,b.a)&&fits(v,x,z,v.a)){
           roll(other,ox,oz);roll(b,bx,bz)
           return true
         }
       }
       other.x=ox;other.z=oz
     }
     b.x=bx;b.z=bz
   }
   return false
 }
 // Resolve glancing contacts only. Probe short arcs in both directions,
 // then allow a shallow corner to slip past a bumper. No teleport across
 // the obstacle: each committed move is bounded by one physics step.
 function slide(v,dx,dz){
   const distance=hypot(dx,dz)
   if(!distance)return false
   const sign=Math.sign(v.steer*v.speed)||1
   for(let i=0;i<6;i++){
     const side=i%2?-sign:sign
     const forward=i<2?.92:i<4?.6:0
     const lateral=side*(i<2?.38:i<4?.8:.65)
     const x=v.x+dx*forward-dz*lateral,z=v.z+dz*forward+dx*lateral
     // Only slide sideways if there is a clear continuation very close by.
     if(!forward){
       const k=side*.62/distance
       if(!fits(v,v.x+dx-dz*k,v.z+dz+dx*k,v.a))continue
     }
     if(!fits(v,x,z,v.a))continue
     // Turn the nose out of repeated grazing, but only if the swept
     // rear still clears. Signed distance handles reverse contacts.
     const turn=v.a+side*Math.sign(v.speed)*Math.min(.035,distance*.36)
     if(fits(v,x,z,turn))v.a=turn
     v.x=x;v.z=z
     v.speed*=1-Math.min(.35,distance*(forward?.42:1.3))
     v.driftDistance=0
     if(abs(v.speed)>6&&forward<.9){
       const normal=abs(v.speed*lateral)
       collisionResponse(v,v.speed,normal,side,false)
       v.speed*=1-.22*lateral*lateral
     }
     return true
   }
   return false
 }
 function drive(v,throttle,steer,brake,dt){
   const stopped=!v.speed
   const slowing=throttle*v.speed<0
   const previous=v.speed,priorSlip=v.slip||0
   const angle=steerDrive(v,throttle,steer,brake,dt)
   if(angle!==v.a){
     if(fits(v,v.x,v.z,angle))v.a=angle
     else {v.yawRate=0;v.slip=priorSlip*.85;v.driftDistance=0}
   }
   const s=sin(v.a),c=cos(v.a),heading=v.a-v.slip
   const dx=sin(heading)*v.speed*dt,dz=-cos(heading)*v.speed*dt
   const nx=v.x+dx,nz=v.z+dz,speed=v.speed,ox=v.x,oz=v.z
   let impact=0
   if(v.pushTime>0)v.pushTime-=dt
   // A held throttle at a flat wall keeps checking the forward step.
   // Reuse only the failed side search, for at most a tenth of a second.
   const retry=stopped&&!steer&&v.slideDelay>0&&throttle===v.stopDir
   if(!retry)v.slideDelay=0
   if(!speed||fits(v,nx,nz,v.a)){v.x=nx;v.z=nz;v.slideDelay=0}
   else if(v.car&&nudge(v,contactVehicle,nx,nz,s,c)){
     v.x=nx;v.z=nz
     v.speed*=1-Math.min(.25,dt*2)
     if(!(v.pushTime>0)){
       impact=abs(speed)*.55
       collisionResponse(v,speed,impact,v.steer,false)
     }
     v.pushTime=.26
     v.slideDelay=0
   }else if(!v.car||retry||!slide(v,dx,dz)){
     if(v.car&&stopped&&!steer){
       v.stopDir=throttle
       v.slideDelay=retry?v.slideDelay-dt:.1
     }
     impact=abs(speed)
     v.speed=0
     if(v.car)collisionResponse(v,speed,impact,v.steer,true)
   }
   const {root,wheels,steering}=v.model
   const wheelR=v.car?v.model.profile.R:.265
   // The two rear wheels stop rolling while the handbrake is locked.
   // Use committed travel so blocked cars never spin through a wall.
   const spin=((v.x-ox)*s-(v.z-oz)*c)/wheelR
   const rolling=v.breakaway?2:wheels.length
   for(let i=0;i<rolling;i++)wheels[i].rotation.x-=spin
   if(v.car){
     settleDrive(v,previous,hypot(v.x-ox,v.z-oz),brake,dt)
     v.model.turn(v.steer,v.rack)
     v.model.brake.value=brake||slowing?1:0
     v.model.reverse.value=v.speed<-.025&&!v.impactDelay?1:0
   }else{
     if(steering)steering.rotation.y=-v.rack
     v.model.tail.material=brake||slowing?original.stop:original.tail
     root.rotation.z=v.bikeLean
   }
   return impact
 }
 function displayVehicles(z,active,t=0,x=active?.x??0){
   for(const v of vehicles){
     if(!v.model)continue
     const {root}=v.model
     const dist=hypot(v.z-z,v.x-x)
     root.visible=v.shadow.visible=dist<54
     if(!root.visible)continue
     if(v.car){
       v.model.show(dist,v===active)
       v.model.place(v,tyreHeight,v===active)
       if(v.special)pulseBeacons(v.model,t,!!v.siren)
       continue
     }
     root.position.set(v.x,height(v.x,v.z),v.z)
     root.rotation.order='YXZ'
     root.rotation.y=-v.a
     root.rotation.x=0
     if(onCoast(v.x,v.z)){
       const dx=sin(v.a)*.7,dz=-cos(v.a)*.7
       const rise=height(v.x+dx,v.z+dz)-height(v.x-dx,v.z-dz)
       root.rotation.x=Math.atan2(rise,1.4)
     }
     if(v!==active){
       root.rotation.z=.057
       v.model.tail.material=original.tail
     }
     v.shadow.position.copy(root.position)
     v.shadow.position.y+=.009
     v.shadow.rotation.order='YXZ'
     v.shadow.rotation.y=-v.a
   }
 }
 const couriers=[]
 for(let i=0;i<5;i++){
   const intro=i===0?'approach':null
   const wait=i===0?6:0
   const dir=i===0?1:(i%2?1:-1)
   const x=i===0?-1.55:-dir*.63
   const z=i===0?45:21-i*45
   const a=dir>0?PI:0
   const rider=makeActor(7+i,'rider')
   rider.pose(0,0,0,true,0,false,0,0)
   scene.add(rider.root)
   const bike={id:-202-i,x,z,a,car:false,speed:0,steer:0}
   createVehicle(bike)
   rider.root.position.copy(bike.model.root.position)
   rider.root.rotation.y=bike.model.root.rotation.y
   bike.shadow.position.set(x,height(x,z)+.009,z)
   bike.shadow.rotation.order='YXZ'
   bike.shadow.rotation.y=-a
   couriers.push({bike,rider,dir,speed:3.2+i*.34,borrowed:false,intro,wait,initial:{x,z,a,dir,intro,wait}})
 }
 function traffic(dt,t,player){
   for(const courier of couriers){
    if(courier.borrowed)continue
    const {rider,bike}=courier
    const {root,wheels}=bike.model
    const visible=distance(player,bike)<48
    rider.root.visible=root.visible=bike.shadow.visible=visible
    if(courier.passenger?.stopped||courier.passenger?.focus)continue
    let dir=courier.dir,delta=0,moveSpeed=courier.speed
    if(courier.intro==='wait'){
      courier.wait=Math.max(0,courier.wait-dt)
      if(courier.wait<=0)courier.intro=null
      moveSpeed=0
    }else if(courier.intro==='approach'){
      moveSpeed=1.1
      let lane=-1.55
      for(const v of vehicles){
        if(!v.model||abs(v.z-bike.z)>4.4||abs(v.x-lane)>(v.car?1.22:.76))continue
        lane=clamp(v.x+(v.x>0?-1:1)*(v.car?1.46:.94),-1.79,1.79)
      }
      const x=damp(bike.x,lane,3.5,dt)
      delta=(x-bike.x)/Math.max(dt,.001)
      bike.x=x
      bike.z=Math.min(47,bike.z+moveSpeed*dt)
      if(bike.z>=47)courier.intro='wait'
    }else if(courier===couriers[0]&&(courier.trip!=null||dir>0&&bike.z>=58)){
      // Extend one delivery run around the same bend without re-spawning it.
      const s=courier.trip??(bike.z-bendStart)
      const next=s+dir*dt*moveSpeed
      const lane=.63+clamp((s+8)/8,0,1)*.74
      const q=road(next,lane),a=q.a+(dir<0?PI:0)
      const near=distance(player,q)<(player.car?2.25:1.21)
      if((near&&distance(player,q)<distance(player,bike))||!fits(bike,q.x,q.z,a)){
        moveSpeed=0
      }else{
        courier.trip=next
        Object.assign(bike,q,{a})
        if(next>roadEnd+132-radius)courier.dir=-1
        if(next< -8)courier.trip=null
      }
    }else{
      const targetX=dir*-.63
      const clearance=player.car?1.36:.93
      const passOffset=(player.x>bike.x?-1:1)*(player.car?1.73:1.15)
      // Hold the passing line beyond the stop threshold, or the rider
      // immediately steers back in front of the player and brakes again.
      const yielding=abs(player.z-bike.z)<7&&abs(player.x-bike.x)<abs(passOffset)
      let lane=yielding?clamp(player.x+passOffset,-1.86,1.86):targetX
      for(const v of vehicles){
        if(!v.model||abs(v.z-bike.z)>4.4||abs(v.x-lane)>(v.car?1.22:.76))continue
        lane=clamp(v.x+(v.x>0?-1:1)*(v.car?1.46:.94),-1.79,1.79)
      }
      // A parked car can push the chosen lane back into the yield zone.
      // Take the other side if clear, otherwise keep waiting.
      if(yielding&&abs(lane-player.x)<clearance){
        const other=clamp(player.x-passOffset,-1.86,1.86)
        if(abs(other-player.x)>=clearance&&!vehicles.some(v=>v.model&&v!==player&&
          abs(v.z-bike.z)<=4.4&&abs(v.x-other)<=(v.car?1.22:.76)))lane=other
      }
      const x=damp(bike.x,lane,3.5,dt)
      delta=(x-bike.x)/Math.max(dt,.001)
      bike.x=x
      if(abs(player.x-bike.x)>=clearance||abs(player.z-bike.z)>1.7)bike.z+=moveSpeed*dir*dt
      else moveSpeed=0
      if(bike.z< -185||bike.z>60){
       courier.dir*=-1
       dir=courier.dir
       bike.z=clamp(bike.z,-185,60)
       bike.a=dir>0?PI:0
      }
    }
    if(!visible)continue
    const y=height(bike.x,bike.z)
    root.position.set(bike.x,y,bike.z)
    root.rotation.y=-bike.a+dir*clamp(delta*.16,-.32,.32)
    for(const w of wheels)w.rotation.x-=moveSpeed*dt/.265
    rider.root.position.copy(root.position)
    rider.root.rotation.y=root.rotation.y
    bike.shadow.position.set(bike.x,y+.009,bike.z)
    bike.shadow.rotation.order='YXZ'
    bike.shadow.rotation.y=root.rotation.y
   }
 }
 const people=makeCrowd(city,couriers,islandCapacity)
 // The island's bounded actor pool is the only possible route traffic.
 const islanders=people.filter(p=>p.islander)
 const populate=islandPopulation(islanders,blocked)
 const walkers=islandCapacity?promenade(scene,populate.locals,city.compact,height,blocked):null
 const doors=city.doors.map(([side,z,depth,name,centre,width])=>({side,x:side*7.4,z,depth,name,centre,width}))
 const clear=(a,b)=>{
   // The street contact solver is planar. Downstairs bystanders cannot
   // reach through the loft floor or follow someone up a guarded flight.
   if(!!a.deck!==!!b.deck)return false
   const n=Math.ceil(distance(a,b)*10)
   for(let i=1;i<n-1;i++)if(wall(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n,.03))return false
   return true
 }
 function borrowable(player,range=3){
   if(!player)return null
   let best=null,bestDist=Infinity
   for(const c of couriers){
     if(c.borrowed||!c.bike.model)continue
     const d=distance(player,c.bike)
     if(d>range||d>=bestDist||!clear(player,c.bike))continue
     best=c.bike
     bestDist=d
   }
   return best
 }
 function pedestrians(dt,t,state){
   traffic(dt,t,state.ride||state.player)
   commuters?.update(dt,state,vehicles,islanders,parkedRig)
   populate(state.player,t,state.climate?.sky,state)
   advanceCrowd(people,couriers,dt,t,state,blocked,clear,islanders)
 }
 return {...makeWalker(blocked,wall),parkRig,extras:[],residents:populate.locals,walkers,commuters,clear,bikePath,fits,doors,stalls,tables,shops:city.shops,vehicles,couriers,borrowable,people,resetVehicles,displayVehicles,pedestrians,wall,blocked,mount,exit,drive}
}

