// Planar body contacts. The walker still owns walls, kerbs, parked vehicles
// and water. Only motion INTO a person counts as pressure.
const {abs,hypot,min,max,sin,cos}=Math
const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z)
const busy=p=>p.reaction||p.down||p.stun||p.fear||p.anger||p.swing||p.offDuty
const anchored=p=>p.sit||p.courier||p.job==='pier'||p.down
export const clearance=p=>.27+.295*(p.actor?.root.scale.x||1)
// The root is at the pelvis during a fall. Project onto the trunk and
// legs in the same direction as bodyMotion.collapse, folding the footprint
// back in as the person gets up. Reuse one vector for the physics step.
const normal={x:0,z:0}
function body(p,x,z){
 let dx=p.x-x,dz=p.z-z
 const r=p.reaction
 if(p.down&&r?.impact){
   const u=min(1,r.age/r.duration),fall=r.kind==='fall',rise=r.kind==='rise'
   const tilt=fall?u*u*(3-2*u):rise?min(1,(1-u)*2.5):1
   const span=.73*tilt*(p.actor?.root.scale.x||1)
   const turn=r.impact.pose==='side'?r.impact.side*1.570796*(rise?max(0,1-u/.46):1):0
   const a=p.angle-turn,s=sin(a),c=cos(a)
   const along=max(-span,min(span,dx*s+dz*c))
   dx-=s*along;dz-=c*along
   if(dx*dx+dz*dz<1e-12){dx=c*1e-6;dz=-s*1e-6}
 }
 normal.x=dx;normal.z=dz
 return dx*dx+dz*dz
}
// Squared distance to the core of a rounded outline. Measured bumpers
// and body width define a car. Bikes retain the original capsule.
export const vehicleRadius=v=>v.model?.profile?.corner??(v.car?.78:.28)
export const contactRadius=v=>vehicleRadius(v)+(v.car?.28:.27)
export function vehicleGap(v,x,z,cx=v.x,cz=v.z,a=v.a){
 const s=sin(a),c=cos(a),dx=x-cx,dz=z-cz,p=v.model?.profile
 const forward=dx*s-dz*c
 if(p){
  const u=max(0,abs(dx*c+dz*s)-p.side)
  const w=max(0,abs(forward)-p.bumper)
  return u*u+w*w
 }
 const l=v.car?.91:.55,k=max(-l,min(l,forward))
 return (dx-k*s)**2+(dz+k*c)**2
}
// Only part of the pedestrian's mass couples to the vehicle. The person
// deflects or rolls away. Charge the impulse once, never on each substep.
export const injurySpeed=2.5
function transfer(v,fraction){
 const shape=v.model?.profile
 const mass=v.mass||(!v.car?165:shape?.cart?620:shape?.boxVan||shape?.truck||shape?.trail?1950:1380)
 v.speed*=1-fraction*70/(mass+70)
}
export function vehicleHit(p,state,v,speed=abs(v.speed)){
 if(p.down||p.stun||p.offDuty)return
 state.social.hit(p,true,speed)
 if(p.reaction?.impact)p.reaction.impact.vehicle=v
 transfer(v,.35)
}
function pose(who,t,side,force,push=false){
 const b=who.bump
 if(b&&b.end>t+.16&&!push&&b.push)return
 if(b&&b.end>t&&!push&&!b.push){
   b.force=max(force,b.force)
   b.end=t+.38
 }else who.bump={start:t,end:t+(push?.52:.38),side,force,push}
}
export function createContacts(world,state,sound){
 const me=state.player,people=[...world.people,...world.extras],near=[]
 let recoilX=0,recoilZ=0,brakeUntil=0,complaint=null
 // A short sweep along the street keeps unrelated aisles out of the
 // narrow phase. Store a private ordering so interaction priority is stable.
 const street=people.filter(p=>p.job!=='pier').sort((a,b)=>a.z-b.z)
 const mobile=p=>!p.fixed&&!anchored(p)&&!p.reaction&&!p.stun&&!p.anger&&p.focus!==me
 function sync(p){
   if(!p.actor)return
   const v=p.actor.root.position
   v.x=p.x;v.z=p.z
   if(p.shadow){p.shadow.position.x=p.x;p.shadow.position.z=p.z}
   if(p.badge){p.badge.position.x=p.x;p.badge.position.z=p.z}
 }
 function yieldStep(p,x,z,step){
   const r=p.post?.2:.18
   let u=p.x+x,w=p.z+z
   if(world.blocked(u,w,r)){
     // Slide along a stall instead of squeezing between it and its customer.
     u=p.x;w=p.z+Math.sign(z)*step
     if(!z||world.blocked(u,w,r)){
       u=p.x+Math.sign(x)*step;w=p.z
       if(!x||world.blocked(u,w,r))return false
     }
   }
   if((u-me.x)**2+(w-me.z)**2<clearance(p)**2)return false
   p.x=u;p.z=w
   sync(p)
   return true
 }
 function space(dt){
   // Only neighbours that crossed since the previous step need reordering.
   for(let i=1;i<street.length;i++){
     const p=street[i]
     if(p.z>=street[i-1].z)continue
     let j=i
     do{street[j]=street[j-1];j--}while(j&&p.z<street[j-1].z)
     street[j]=p
   }
   for(let i=0;i<street.length;i++){
     const p=street[i]
     if(p.offDuty||p.courier)continue
     for(let j=i+1;j<street.length;j++){
       const q=street[j],dz=q.z-p.z
       if(dz>.58)break
       if(q.offDuty||q.courier||p.fixed&&q.fixed)continue
       const dx=q.x-p.x,r2=dx*dx+dz*dz
       if(r2>=.54*.54)continue
       const a=mobile(p),b=mobile(q)
       if(!a&&!b)continue
       const d=Math.sqrt(r2),nx=d?dx/d:1,nz=d?dz/d:0
       const step=min(.54-d,.08,3*dt)
       // A small tangent breaks the symmetry of a head-on meeting.
       const slip=min(dt*.84,step*.5)
       const x=nx*step-nz*slip,z=nz*step+nx*slip
       const k=a&&b?.5:1
       const moved=a&&yieldStep(p,-x*k,-z*k,step*k)
       const share=moved?k:1
       if(b&&!yieldStep(q,x*share,z*share,step*share)&&moved)yieldStep(p,-x*k,-z*k,step*k)
     }
   }
 }
 // Landing sites for doors, seats and dismounts use the same bodies as walking.
 function free(x,z,ignore){
   for(const p of people){
     if(p===ignore||p.offDuty||abs(x-p.x)>1.65||abs(z-p.z)>1.65)continue
     if(body(p,x,z)<clearance(p)**2)return false
   }
   return true
 }
 function shift(p,x,z,r,traffic=false){
   const a=p.x+x,b=p.z+z
   if(p!==me){
     if(anchored(p)&&!(traffic&&p.job==='pier'))return false
     if(!traffic&&p.fixed&&p.home&&hypot(a-p.home.x,b-p.home.z)>(p.job==='cook'?.17:.32))return false
   }
   if(world.blocked(a,b,r,state.ride)||x*x+z*z>.01&&!world.clear(p,{x:a,z:b}))return false
   if(p!==me)p.nudge=(p.nudge||0)+hypot(x,z)
   p.x=a;p.z=b
   return true
 }
 function line(p,text,seconds=2.25,delta=0){
   state.speech={p,text,start:state.time,end:state.time+seconds,delta}
   if(p&&!busy(p))p.talking=seconds
 }
 function finish(){
   const d=state.dispute
   if(!d)return
   d.p.focus=null
   d.p.grace=state.time+4
   for(const p of d.watch)p.focus=null
   state.dispute=null
   state.dialogue?.stop('dispute')
   sound?.stopDispute()
 }
 function mediate(officer){
   const d=state.dispute
   if(!d)return
   line(officer,officer?'各退一步，别堵着路。都散了吧！':'巡逻广播　请双方保持距离，街坊别围着了。',2.6)
   finish()
   state.dialogue?.mediate(officer)
 }
 function knockback(p,force){
   const dx=me.x-p.x,dz=me.z-p.z,k=force/(hypot(dx,dz)||1)
   recoilX=dx*k;recoilZ=dz*k
   brakeUntil=state.time+.42
 }
 function repel(p,side,hard){
   let dx=p.x-me.x,dz=p.z-me.z
   if(!dx&&!dz){dx=sin(me.a||0);dz=-cos(me.a||0)}
   const k=1/hypot(dx,dz)
   const dodge=p.storyDef?.id==='dou'||(!p.brave&&!p.post&&!p.fixed&&!hard)
   const force=dodge?2.6:hard?6.9:5.4
   knockback({x:me.x+dx,z:me.z+dz},force)
   pose(state,state.time,-side,1)
   pose(p,state.time,side,1,!dodge)
   const d=state.dispute
   d.vx=(dx*(hard?2.9:1.6)-dz*side*(dodge?3.6:1.1))*k
   d.vz=(dz*(hard?2.9:1.6)+dx*side*(dodge?3.6:1.1))*k
   if(state.ride?.skate)state.ride.speed=state.ride.push=0
   return dodge
 }
 function adjust(p,n){
   const old=p.favor||0
   p.favor=max(-100,min(0,old+n))
   return p.favor-old
 }
 function begin(p,side,fast,traffic=false){
   const watch=people.filter(q=>q!==p&&!q.post&&!q.courier&&!q.sit&&!q.social&&!q.talking&&!busy(q)
     &&q.job!=='cook'&&q.job!=='story'
     &&dist(q,p)>1.25&&dist(q,p)<7&&world.clear(q,p))
     .sort((a,b)=>dist(a,p)-dist(b,p)).slice(0,4)
   for(const q of watch)q.focus=p
   p.focus=me
   state.reply=null
   state.dispute={p,watch,side,age:0,stage:'warn',pressure:0,vx:0,vz:0}
   state.social?.interruptConversation?.()
   sound?.dispute(p,false,watch[0],traffic)
   state.dialogue?.dispute(p,false,fast||traffic)
   if(traffic){
     line(p,'刚才开车太危险了，你得给个说法！')
     return
   }
   const dodge=repel(p,side,false)
   const change=adjust(p,fast?-8:-5)
   line(p,p.job==='cook'?'小心热锅！往后让让。':p.job==='patrol'?'慢点！请保持距离。':
     dodge?'哎！看着点路啊！':p.favor< -10?'怎么又是你？别再挤了！':fast?'撞到人了！你跑这么快干吗？':'别挤了，往后退一步！',2.3,change)
 }
 function escalate(d){
   const p=d.p
   if(d.stage!=='warn')return
   state.social?.interruptConversation?.()
   sound?.dispute(p,true)
   state.dialogue?.dispute(p,true)
   d.stage='shove';d.age=d.nextSight=d.nextDispatch=0
   repel(p,d.side,true)
   pose(state,state.time,-d.side,1,true)
   line(p,p.job==='patrol'?'停手！退后，慢慢说。':p.storyDef?.id==='dou'?'别推我！我叫人啦！':'还推人？叫巡逻员来评评理！',2.6,adjust(p,-10))
 }
 function answer(code){
   const d=state.dispute
   if(!d||busy(d.p)||state.down||state.fishing)return false
   const {p}=d
   if(dist(p,me)>5||!world.clear(p,me)){finish();state.speech=null;return true}
   if(code==='KeyQ'){
     state.social?.interruptConversation?.()
     line(p,'没事，下次慢点走。',2.5,adjust(p,3))
     state.reply={text:'对不起，刚才撞到你了。',end:state.time+2.1}
     finish()
     state.dialogue?.reconcile?.(p)
   }else if(code==='KeyT'){
     if(dist(p,me)<=1.85)escalate(d)
     else line(p,'离远点，别再过来！')
   }else return false
   return true
 }
 function pressure(p,speed,dt,side){
   if(speed<.13||busy(p)||state.down||state.seat||state.fishing)return
   const t=state.time
   if(p.grace>t)return
   const hard=speed>=4
   pose(p,t,side,hard?1:.53)
   pose(state,t,-side,hard?1:.4)
   const d=state.dispute
   if(d){
     if(p===d.p&&d.stage==='warn'&&d.age>.7){
       if(t-(d.lastPush??t)>.55)d.pressure=0
       d.lastPush=t
       d.pressure+=dt
       if(d.pressure>.36||hard)escalate(d)
     }
     return
   }
   const gap=t-(p.lastPress??-10)
   p.pressure=dt+(gap>.65?0:max(0,(p.pressure||0)-max(0,gap-dt)*.28))
   p.lastPress=t
   if((hard||p.pressure>=(p.favor< -10?.27:.39))&&world.clear(me,p)){
     p.pressure=0
     begin(p,side,hard)
   }
 }
 // Split the normal correction. A pinned person gives the remaining
 // correction to the other body. Recheck tight groups after each pass.
 // AI moves once per step. Reuse the expanded set until it moves again.
 let scanX=Infinity,scanZ=Infinity
 function solve(dx,dz,dt,after=false){
   if(me.deck)return false
   if(after||abs(me.x-scanX)>.35||abs(me.z-scanZ)>.35){
     scanX=me.x;scanZ=me.z
     near.length=0
     for(const p of people){
       if(abs(p.x-me.x)>2||abs(p.z-me.z)>2||p.offDuty)continue
       near.push(p)
     }
   }
   let hit=false
   const planted=state.seat||state.fishing||state.down
   for(let pass=0;pass<5&&near.length;pass++){
     let changed=false
     for(const p of near){
       if(p.offDuty)continue
       const squared=body(p,me.x,me.z),radius=clearance(p)
       if(squared>=radius*radius)continue
       const x=normal.x,z=normal.z,length=Math.sqrt(squared),gap=radius-length
       if(gap<.00001)continue
       const nx=length?x/length:sin(me.a||0),nz=length?z/length:-cos(me.a||0)
       const speed=(dx*nx+dz*nz)/dt
       const side=p.i%2?1:-1
       const share=planted||after?1:p.fixed||busy(p)?.16:.46
       let left=gap
       if(shift(p,nx*gap*share,nz*gap*share,.18))left-=gap*share
       if(left>.000001&&(planted||!shift(me,-nx*left,-nz*left,.24)))
         shift(p,nx*left,nz*left,.18)
       if(!pass&&speed>.13&&!planted){
         if(!busy(p)){
           // Give a glancing encounter a lateral step, without pulling
           // either actor across a counter or through a wall.
           const cross=nx*dz-nz*dx
           const s=abs(cross)>.002?-Math.sign(cross):side
           const slip=s*min(.38*dt,gap*.5)
           shift(p,-nz*slip,nx*slip,.18)
         }
         pressure(p,speed,dt,side)
       }
       changed=hit=true
     }
     if(!changed||near.length===1)break
   }
   if(after&&hit){
     // The AI has already posed its rigs. Apply its final correction before
     // this frame is drawn, including shadows. Pier actors have local roots.
     for(const p of near)if(!anchored(p))sync(p)
   }
   return hit
 }
 function deeper(x,z){
   for(const p of near){
     if(p.offDuty)continue
     const d=body(p,me.x,me.z)
     if(d<(clearance(p)-.0001)**2&&d<body(p,x,z))return true
   }
   return false
 }
 function walk(dx,dz,dt){
   if(!dx&&!dz)return 0
   const n=max(1,Math.ceil(hypot(dx,dz)/.09))
   let total=0
   for(let i=0;i<n;i++){
     const x=me.x,z=me.z,deck=me.deck
     const moved=world.walk(me,dx/n,dz/n)
     if(!moved)break
     // Walker recovery is not player input. Neither charge for it nor
     // put the player back inside the wall that recovery just cleared.
     const recovered=hypot(me.x-x,me.z-z)>moved+.0001
     const slid=!recovered&&state.wildlife?.slide(x,z)
     const hit=solve(recovered?0:me.x-x,recovered?0:me.z-z,dt/n)||slid
     if(hit&&!recovered&&deeper(x,z)){
       me.x=x;me.z=z;me.deck=deck
       return total
     }
     total+=hit?min(moved,hypot(me.x-x,me.z-z)):moved
   }
   return total
 }
 // A driver can stop, get out and apologise. Never ask an injured
 // person to stand up early or replace a flight/call/first-aid reaction.
 function traffic(p,speed){
   if(p.grace>state.time||p===complaint?.p)return
   const delta=adjust(p,speed>=4?-12:-5)
   complaint={p,until:state.time+16}
   line(null,'请停车，下车处理纠纷。'+(p.name||'街坊').split(' · ')[0]+' 好感 '+delta,3)
 }
 // Follow a slow bumper around the corner to the nearest free side.
 // Keep the forward component small when the person is already alongside.
 function giveWay(p,v,dt,sideways,ahead,s,c,r){
   const core=v.model?.profile?.side||0,nose=v.model?.profile?.bumper??(v.car?.91:.55)
   const speed=abs(v.speed)
   if(!p.bumperRide){
     transfer(v,.08)
     p.bumperRide=v
     p.yieldSide=Math.sign(sideways)||(p.i%2?1:-1)
   }
   let side=p.yieldSide
   function step(sign){
     const across=sign*min(2.15*dt,max(0,core+r+.02-sideways*sign))
     // Follow the rounded end, even if a wall forces a change of side.
     const corner=max(0,abs(sideways+across)-core)
     const depth=nose+Math.sqrt(max(0,r*r-corner*corner))
     const push=ahead>nose?Math.sign(v.speed)*min((speed+2.15)*dt,max(0,depth-ahead)):0
     return shift(p,c*across+s*push,s*across-c*push,.18,true)
   }
   if(!step(side)&&ahead>nose&&step(-side))side=p.yieldSide=-side
   pose(p,state.time,side,.6)
   p.bumper=dt+(state.time-(p.lastBumper??-1)<.15?p.bumper||0:0)
   p.lastBumper=state.time
   if(p.bumper>.39&&p.bumper-dt<=.39&&!busy(p))traffic(p,speed)
 }
 function drive(v,x,z,dt,oldAngle=v.a){
   if(v.skate){
     if(!solve(me.x-x,me.z-z,dt))return
     if(deeper(x,z)){me.x=x;me.z=z}
     v.speed=v.push=0
     v.x=me.x;v.z=me.z
     return true
   }
   if(me.x===x&&me.z===z&&v.a===oldAngle)return
   const s=sin(v.a),c=cos(v.a),r=contactRadius(v),speed=abs(v.speed)
   for(const p of people){
     const dx=p.x-me.x,dz=p.z-me.z
     if(p.offDuty||abs(dx)>2.6||abs(dz)>2.6){
       if(p.bumperRide)p.bumperRide=null
       continue
     }
     if(p.down||p.stun)continue
     const gap=vehicleGap(v,p.x,p.z)
     const closing=gap<=r*r&&gap<vehicleGap(v,p.x,p.z,x,z,oldAngle)-1e-10
     if(speed>=injurySpeed){
       if(closing)vehicleHit(p,state,v,speed)
     }else if(closing||p.bumperRide){
       const ahead=(dx*s-dz*c)*Math.sign(v.speed),sideways=dx*c+dz*s
       const edge=(v.model?.profile?.side||0)+r
       const end=(v.model?.profile?.bumper??(v.car?.91:.55))+r
       if(p.bumperRide!==v||abs(ahead)>end+.12||abs(sideways)>edge+.12)p.bumperRide=null
       if(closing||p.bumperRide&&ahead>=0&&abs(sideways)<edge)
         giveWay(p,v,dt,sideways,ahead,s,c,r)
     }
   }
 }
 function advance(dt){
   if(complaint){
     const {p,until}=complaint
     if(state.time>until||p.offDuty||dist(p,me)>18)complaint=null
     else if(!state.dispute&&!state.ride&&!state.seat&&!state.fishing&&!state.down&&!busy(p)
       &&dist(p,me)<4&&world.clear(p,me)){
       begin(p,p.i%2?1:-1,false,true)
       complaint=null
     }
   }
   const d=state.dispute
   if(d){
     const {p,watch}=d
     const checkSight=d.age>=(d.nextSight||0)
     if(busy(p)||state.down||state.seat||state.fishing||state.ride&&!state.ride.skate||dist(p,me)>5||checkSight&&!world.clear(p,me)){
       finish();state.speech=null
       recoilX=recoilZ=0
     }else{
       d.age+=dt
       if(checkSight)d.nextSight=d.age+.16
       for(let i=watch.length-1;i>=0;i--){
         const q=watch[i]
         if(busy(q)||q.social||checkSight&&(dist(q,p)>7.5||!world.clear(q,p))){q.focus=null;watch.splice(i,1)}
       }
       if(d.stage==='warn'&&d.age>2.4&&!d.replied){
         d.replied=true
         if(watch.length)line(watch[0],'哎，有话好好说。')
         else line(p,'撞了人，总得说声对不起吧？')
       }
       if(abs(d.vx)+abs(d.vz)>.04)shift(p,d.vx*dt,d.vz*dt,.18)
       d.vx*=Math.exp(-7*dt);d.vz*=Math.exp(-7*dt)
     }
   }
   if(state.ride||state.seat||state.fishing||state.down)recoilX=recoilZ=0
   if(abs(recoilX)+abs(recoilZ)>.04){
     const x=me.x,z=me.z,deck=me.deck
     world.walk(me,recoilX*dt,recoilZ*dt)
     state.wildlife?.slide(x,z)
     if(solve(0,0,dt)&&deeper(x,z)){me.x=x;me.z=z;me.deck=deck}
     recoilX*=Math.exp(-6*dt);recoilZ*=Math.exp(-6*dt)
   }
   if(state.speech&&(state.time>=state.speech.end||busy(state.speech.p||{})))state.speech=null
   if(state.reply&&state.time>=state.reply.end)state.reply=null
 }
 function reset(){
   finish()
   state.speech=state.reply=state.bump=null
   complaint=null
   scanX=Infinity
   recoilX=recoilZ=brakeUntil=0
   for(const p of people){
     if(p.gameOnly||(p.site||p.stall)&&p.offDuty)Object.assign(p,p.home)
     if(p.focus||p.bump)p.talking=0
     p.served=-10
     p.nudge=p.bumper=0
     p.bumperRide=null
     p.focus=p.bump=null
     p.favor=p.pressure=p.grace=0
     p.lastPress=p.lastBumper=-10
   }
 }
 return {free,walk,solve,space,drive,advance,knockback,answer,mediate,traffic,reset,
   get control(){return min(1,max(0,1-(brakeUntil-state.time)/.27))}
 }
}
