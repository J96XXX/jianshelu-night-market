import * as T from 'three'
import {approach} from './homeActivities.js'
import {sofa,screen,bookPickup} from './homeLayout.js'

const {smoothstep,clamp}=T.MathUtils
const walkSpeed=2.38
const turn=(a,b,k)=>a+k*Math.atan2(Math.sin(b-a),Math.cos(b-a))
const gap=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z)
const exitZ=2.59

// Routes stay in the lounge. Test the whole segment (including vehicles and
// people's footprints), so a short approach can't cut across a table corner.
function route(from,free,pickup){
 const end={x:sofa.x,z:exitZ}
 function clear(a,b){
   const n=Math.max(1,Math.ceil(gap(a,b)/.055))
   for(let i=1;i<=n;i++)if(!free(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n))return false
   return true
 }
 if(pickup){
   if(!clear(from,bookPickup))return
   const onward=route(bookPickup,free,false)
   if(onward)return [bookPickup,...onward]
   return
 }
 if(clear(from,end))return [end]
 for(const x of (from.x<sofa.x?[-5.86,-3.07]:[-3.07,-5.86])){
   const near={x,z:.87},far={x,z:2.52}
   if(!clear(far,end))continue
   if(clear(from,far))return [far,end]
   if(clear(from,near)&&clear(near,far))return [near,far,end]
 }
}

// The sofa pose is independent of the dining-table reservation in state.seat.
export function sofaSeat({state,world,X,Z,floor,move,resetInput,stride,ready,close,notice,depart}){
 const p=state.player
 const free=(x,z)=>!world.blocked(X+x,Z+z)&&(!state.contacts||state.contacts.free(X+x,Z+z))
 const local=()=>({x:p.x-X,z:p.z-Z})
 function start(immediate=false,activity,place){
   if(state.watching||state.sleep||state.seat||state.boarding||state.down||state.fishing||state.ride)return false
   const pickup=activity==='book'&&!immediate&&!place
   const path=immediate?[]:place?approach(local(),place,free):route(local(),free,pickup)
   if(!path){notice(place?'家具旁的过道被挡住了':pickup?'书架到沙发的过道被挡住了':'沙发前的过道被挡住了');return false}
   resetInput()
   state.social?.putAway()
   state.stepSide=0;state.stepForward=1
   state.portrait=state.dancing=state.sprinting=false
   const w=state.watching={path,activity,place,entry:place&&(path.at(-1)||place.landings[0]),phase:'approach',sit:0,age:0,elapsed:immediate?2:0,gun:state.gun,eyeX:0,eyeY:0,
     x:p.x,z:p.z,original:p.a}
   state.gun=state.reload=state.kick=state.footSpeed=0
   if(!immediate){
     const a=local(),b=path[0]
     w.heading=gap(a,b)>.04?Math.atan2(b.x-a.x,a.z-b.z):p.a
     w.align=Math.min(.24,.11*Math.abs(turn(p.a,w.heading,1)-p.a))
   }else{
     w.age=2;w.sit=1
     plant(w,place?.x??sofa.x,place?.z??sofa.z,place?.yaw||0)
     sit(w)
   }
   return true
 }
 function plant(w,x,z,yaw){
   p.set(X+x,floor+(w.activity==='shower'?.04*w.sit:0),Z+z)
   p.a=yaw
   w.x=p.x;w.z=p.z
 }
 function sit(w){
   w.phase='seated'
   state.footSpeed=0
   ready()
   w.retry=false
   if(w.pendingExit){w.pendingExit=false;leave()}
 }
 function finish(){
   const w=state.watching
   if(!w)return
   close()
   state.gun=w.gun
   state.footSpeed=0
   state.watching=null
   resetInput()
 }
 function landing(){
   const w=state.watching
   if(w.place){
     if(free(w.entry.x,w.entry.z))return w.entry
     const {x,z,landings,top}=w.place
     if(!top&&free(x,z))return {x,z}
     for(const q of landings)if(free(q.x,q.z))return q
     // Both normal exits can be covered by one visitor in the bathroom.
     // Probe the open aisle on the same side of the seat, only on exit.
     for(const q of landings){
       const dx=q.x-x,dz=q.z-z,d=Math.hypot(dx,dz)
       if(d<.05)continue
       for(const step of [.26,.52]){
         const u=q.x+dx*step/d,v=q.z+dz*step/d
         if(free(u,v))return {x:u,z:v}
       }
     }
     return
   }
   for(const dx of [0,.31,-.31,.61,-.61,.89,-.89])
     for(const z of [exitZ,2.73,2.44])if(free(sofa.x+dx,z))return {x:sofa.x+dx,z}
 }
 function leave(){
   const w=state.watching
   if(!w||w.phase==='rising'||w.retry)return
   // Cancelling the walk should restore the current location's free
   // camera without snapping across the room or walking to the seat.
   w.cancel=w.phase==='approach'
   if(w.cancel)state.footSpeed=0
   const target=w.cancel?local():landing()
   if(!target){notice('落脚处被占用，请稍后再试');return}
   if(!w.cancel&&w.place&&w.sit<1&&target!==w.entry){
     // Finish lowering first, otherwise switching sides would snap the root
     // across the chair when cancelling partway through a sit.
     w.pendingExit=true
     return
   }
   w.exit=target;w.exitAngle=p.a;w.phase='rising';w.age=0;w.initial=w.sit
   w.wasOn=w.power
   close()
   resetInput()
   depart?.()
 }
 function tick(dt){
   const w=state.watching
   if(!w)return
   // Never pull a respawn or external relocation back onto the cushion.
   const moved=Math.hypot(p.x-w.x,p.z-w.z)>.25||Math.abs(p.y-floor)>.3
   if(moved||state.down){
     if(!moved&&w.sit>0){
       const q=landing()
       if(q)move(X+q.x,Z+q.z,0)
     }
     finish();return
   }
   w.elapsed=Math.min(2,w.elapsed+dt)
   w.age=Math.min(2,w.age+dt)
   if(w.phase==='seated')return
   if(w.cancel){
     if(w.age>=.38)finish()
     return
   }
   if(w.phase==='approach'){
     if(w.age<w.align){
       p.a=turn(w.original,w.heading,smoothstep(w.age,0,w.align))
       return
     }
     const a=local(),[b,next]=w.path,d=gap(a,b)
     if(b===bookPickup&&d<.018){
       w.take=Math.min(1,(w.take||0)+dt/1.02)
       plant(w,b.x,b.z,turn(p.a,b.yaw,Math.min(1,dt*14)))
       state.footSpeed=0
       if(w.take===1)w.path.shift()
       return
     }
     // Shorten the stride and turn before a corner. Waiting until the
     // root reaches the waypoint lets a swinging shoe hit the sofa base.
     const corner=next?1-smoothstep(d,.11,.62):0
     const step=Math.min(d,dt*(walkSpeed-.92*corner))
     const k=d?step/d:1,x=a.x+(b.x-a.x)*k,z=a.z+(b.z-a.z)*k
     if(!free(x,z)){finish();notice('过道被挡住了');return}
     let yaw=d>.015?Math.atan2(b.x-a.x,a.z-b.z):p.a
     if(corner)yaw=turn(yaw,Math.atan2(next.x-b.x,b.z-next.z),corner)
     plant(w,x,z,turn(p.a,yaw,Math.min(1,dt*15)))
     state.footSpeed=step/dt
     stride(dt,step)
     if(k===1)w.path.shift()
     if(!w.path.length){
       w.phase='sitting';w.age=0;w.original=p.a;state.footSpeed=0
     }
     return
   }
   const up=w.phase==='rising'
   // Hold the selected landing even if a nearer point becomes free. If
   // someone steps into it during the rise, reverse without teleporting.
   if(up&&!free(w.exit.x,w.exit.z)){
     w.phase='sitting';w.retry=true
     w.initial=w.sit;w.age=w.elapsed=0;w.original=p.a
     return
   }
   const t=up?w.initial*(1-smoothstep(w.age,.1,.72)):w.retry?
     w.initial+(1-w.initial)*smoothstep(w.age,0,.65):smoothstep(w.age,.17,.85)
   const a=w.exit||w.entry||{x:sofa.x,z:exitZ},dest=w.place||sofa
   w.sit=t
   // Set the heels ahead of the chair before shifting the pelvis sideways.
   const k=dest.sideSeat?smoothstep(t,.30,1):smoothstep(t,.06,.99)
   const x=a.x+(dest.x-a.x)*k,z=a.z+(dest.z-a.z)*(dest.sideSeat?smoothstep(t,.06,.72):k)
   const yaw=up&&w.place?w.exitAngle:turn(w.original,dest.yaw||0,up?1:smoothstep(w.age,0,.32))
   const dx=X+x-p.x,dz=Z+z-p.z
   plant(w,x,z,yaw)
   if(w.place&&!dest.top){
     const distance=Math.hypot(dx,dz)
     state.footSpeed=dt>0?distance/dt:0
     if(distance>0){
       const dir=Math.atan2(dx,-dz)-yaw
       state.stepForward=Math.cos(dir);state.stepSide=Math.sin(dir)
       stride(dt,distance)
     }
   }
   if(!up&&t===1&&(!w.retry||w.age>=.65))sit(w)
   if(up&&w.age>=.88){
     const q=w.exit
     const yaw=state.yaw,pitch=state.pitch
     move(X+q.x,Z+q.z,yaw)
     state.pitch=pitch
     p.a=w.place?.yaw||0
     finish()
   }
 }
 return {start,tick,leave}
}

// The regular camera still computes its collision-clipped destination during
// the rise. Blend from the actual last eye pose, including a dragged look.
export function sofaCamera(camera,X,Z,Y,wall){
 const start=new T.Vector3(),rotation=new T.Euler(0,0,0,'YXZ')
 const eye=new T.Vector3(X+screen.x,Y+1.36,Z+sofa.z-.11),activityEye=new T.Vector3()
 const side=new T.Vector3()
 function frameSide(activity,place){
   if(place){
     const [x,y,z]=place.eye
     side.set(X+x,Y+y,Z+z)
     sideYaw=Math.atan2(x-place.x,z-place.z)
     return
   }
   if(activity)side.set(X-2.09,Y+1.82,Z+1.53)
   else side.set(X+sofa.x+1.45,Y+1.77,Z+4.04)
   sideYaw=Math.atan2(side.x-X-sofa.x,side.z-Z-1.85)
   sidePitch=Math.atan2(Y+1.16-side.y,Math.hypot(side.x-X-sofa.x,side.z-Z-1.85))
 }
 let sideYaw,sidePitch
 frameSide()
 const pivot=new T.Vector3(),sample=new T.Vector3()
 // Instant seating (?tvtest=1) has no approach or previous frame to capture.
 let fov=camera.fov,via
 // Slerping compound yaw and pitch can bank the horizon during a turn.
 // Select a single yaw arc at capture time. Re-selecting it every frame
 // can reverse the turn as the target moves from the side to the TV.
 function blend(pitch,yaw,k){
   camera.rotation.set(pitch+(rotation.x-pitch)*k,yaw+(rotation.y-yaw)*k,0,'YXZ')
 }
 // Low free-look angles can put the starting eye between the TV and table.
 // Route the blend through the regular collision-tested shoulder anchor only
 // when a direct sweep would run through a furnishing.
 function blocked(a,b){
   if(!wall)return false
   const n=Math.ceil(a.distanceTo(b)/.055)
   for(let i=1;i<n;i++){
     const q=sample.lerpVectors(a,b,i/n)
     if(wall(q.x,q.z,.09,q.y))return true
   }
   return false
 }
 function capture(player,activity,place){
   if(player){
     frameSide(activity,place)
     pivot.set(player.x,player.y+1.51,player.z)
     via=blocked(camera.position,side)
   }else via=undefined
   start.copy(camera.position);rotation.setFromQuaternion(camera.quaternion);fov=camera.fov
   if(player)rotation.y=turn(sideYaw,rotation.y,1)
 }
 function view(w,hero){
   const rise=w.phase==='rising',walk=w.phase==='approach'
   if(rise){
     const k=smoothstep(w.age,0,w.cancel?.38:.88)
     if(via===undefined){
       via=blocked(start,camera.position)
       pivot.set(X+w.exit.x,Y+1.522,Z+w.exit.z)
     }
     if(!via)camera.position.lerpVectors(start,camera.position,k)
     else if(k<.4)camera.position.lerpVectors(start,pivot,smoothstep(k,0,.4))
     else camera.position.lerp(pivot,1-smoothstep(k,.4,1))
     blend(camera.rotation.x,turn(rotation.y,camera.rotation.y,1),1-k)
     camera.fov=fov+(camera.fov-fov)*k
   }else{
     const k=walk?0:smoothstep(w.age,.16,1.04)
     let pitch,targetYaw,seated
     if(w.place){
       const {eye:[x,y,z],look:[u,h,v,angle],panel}=w.place
       const d=Math.hypot(x-u,z-v),portrait=camera.aspect<.96
       // A fixed eye keeps the camera inside the bathroom at both drag limits.
       activityEye.set(X+x,Y+y,Z+z)
       // The portrait drawer takes up the bottom 46% of the screen.
       // Fit the full outfit above it, including both toes.
       const dressing=portrait&&w.activity==='robe'
       seated=dressing?88:angle+(portrait?12:0)
       const split=panel&&!portrait?Math.min(.48,.28*camera.aspect):0
       const pan=Math.atan(split*Math.tan(seated*Math.PI/360))
       targetYaw=Math.atan2(x-u,z-v)-pan-w.eyeX*.68
       pitch=Math.atan2(h-y,d)+(dressing?clamp(w.eyeY,-.026,.014)-.391:w.eyeY-(panel&&portrait?.265:0))
     }else if(w.activity){
       // Keep the face, both hands and the working surface in frame.
       const portrait=clamp((1-camera.aspect)*1.75,0,1)
       const radius=1.64+.51*portrait
       targetYaw=2.27-w.eyeX*1.75
       pitch=-.32+w.eyeY
       activityEye.set(X+sofa.x+Math.sin(targetYaw)*radius,Y+.91-Math.tan(pitch)*radius,
         Z+sofa.z-.27+Math.cos(targetYaw)*radius)
       seated=48+portrait*16
     }else{
       // Leave room below the bezel for the remote, including short phones.
       const a=camera.aspect
       const h=Math.max(screen.h/(innerHeight<480?.55:.63),screen.w/(a*(a<1?.87:.76)))
       const d=eye.z-Z-screen.z
       const q=Math.atan2(1.36-screen.y+h*(a<1?.035:innerHeight<480?.091:.055),d)
       const look=clamp(h/d,.36,.82)
       // Constrain the near corners too: at full yaw they project higher
       // and wider than the unrotated glass. Re-evaluate on rotation/resize.
       const span=Math.atan(.93*a*h/(2*d))-Math.atan(screen.w/(2*d))
       const yaw=w.eyeX*Math.min(look,span/.19)
       const depth=d*Math.cos(yaw)-screen.w*.5*Math.abs(Math.sin(yaw))
       const top=Math.atan((screen.y+screen.h/2-1.36)/depth)
       const bottom=Math.atan((screen.y-screen.h/2-1.36)/depth)
       pitch=clamp(-q+w.eyeY*look,top-Math.atan(.418*h/d),
         bottom+Math.atan((innerHeight<480?.235:.286)*h/d))
       targetYaw=-yaw
       seated=2*Math.atan(h/(2*d))*180/Math.PI
     }
     camera.position.lerpVectors(side,w.activity?activityEye:eye,k)
     const mix=smoothstep(w.elapsed,0,.74)
     if(!via)camera.position.lerp(start,1-mix)
     else if(mix<.6)camera.position.lerpVectors(start,pivot,smoothstep(mix,0,.6))
     else camera.position.lerp(pivot,1-smoothstep(mix,.6,1))
     // Track the walker past the bookcase, including in portrait mode.
     const dx=side.x-hero.position.x,dz=side.z-hero.position.z
     const yaw0=w.activity?turn(rotation.y,Math.atan2(dx,dz),1):sideYaw
     const pitch0=w.activity?Math.atan2(Y+1.08-side.y,Math.hypot(dx,dz)):sidePitch
     if(w.place)targetYaw=turn(yaw0,targetYaw,1)
     blend(pitch0+(pitch-pitch0)*k,yaw0+(targetYaw-yaw0)*k,1-mix)
     const wide=w.activity?68:54
     camera.fov=fov+(wide+(seated-wide)*k-fov)*mix
   }
   if(Math.hypot(camera.position.x-hero.position.x,camera.position.z-hero.position.z)<.53)hero.visible=false
   camera.updateProjectionMatrix()
   camera.updateMatrixWorld()
 }
 return {capture,view}
}
