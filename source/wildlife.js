import {Sphere,Vector3} from 'three'
import {seam,trees,roadZ} from './crossing.js'
import {gameMeat,pelt} from './inventory.js'
import {meleeArcHit} from './weaponLogic.js'

// r is the torso hit radius. Reach includes the muzzle or tail as it turns.
export const breeds={
 boar:{name:'野猪',hp:96,damage:24,speed:4.2,r:.48,reach:1.24,h:.64,meat:.91,fur:.35},
 wolf:{name:'野狼',hp:68,damage:17,speed:4.9,r:.36,reach:1.23,h:.67,meat:.58,fur:.82},
 hare:{name:'野兔',hp:18,damage:0,speed:5.2,r:.23,reach:.53,h:.25,meat:.72,fur:.42}
}
const roster=['boar','wolf','hare','boar','hare','wolf','boar','hare']
export const inWoods=(x,z,pad=0)=>x>=21-pad&&x<=seam-3+pad&&z>=48-pad&&z<=roadZ-6.5+pad
const {hypot,sin,cos,atan2,abs,min,max,PI}=Math
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z)
const turns=[0,.72,-.72,1.45,-1.45,2.32,-2.32,PI]
const pressing=a=>a.mode==='chase'||a.mode==='windup'
export function rollGame(type,random=Math.random){
 const items=[],b=breeds[type]
 if(random()<b.meat)items.push(gameMeat)
 if(random()<b.fur)items.push(pelt)
 return items
}

// The coast is outside streetRay's building meshes. Clip both tracers
// and individual arrow steps against the same land and trunk surfaces.
function forestCover(ray,limit,height){
 const o=ray.origin,d=ray.direction,ex=o.x+d.x*limit,ez=o.z+d.z*limit
 if(max(o.x,ex)<18||min(o.x,ex)>seam||max(o.z,ez)<46||min(o.z,ez)>71)return limit
 const flat=d.x*d.x+d.z*d.z
 for(const [x,z,s] of trees){
   const dx=x-o.x,dz=z-o.z,r=.18*s
   if(abs(dx)>limit+r||abs(dz)>limit+r)continue
   const u=flat?(dx*d.x+dz*d.z)/flat:0
   const gap=r*r-(dx-d.x*u)**2-(dz-d.z*u)**2
   if(gap<0)continue
   const half=flat?Math.sqrt(gap/flat):limit
   const start=max(0,u-half),end=min(limit,u+half)
   if(start>end)continue
   const y=height(x,z),top=y+3.4*s
   const entry=d.y?max(start,((d.y>0?y:top)-o.y)/d.y):start
   const h=o.y+d.y*entry
   if(entry<=end&&h>=y-.001&&h<=top+.001)limit=entry
 }
 // Interpolate the exact landing point rather than leaving an arrow in
 // the last clear frame, potentially half a metre above the path.
 if(min(o.y,o.y+d.y*limit)<2.4){
   const steps=max(1,Math.ceil(limit)),dt=limit/steps
   let prev=0
   for(let i=0;i<=steps;i++){
     const t=i*dt,x=o.x+d.x*t,z=o.z+d.z*t
     if(x<18||x>=seam||z<46||z>71){prev=0;continue}
     const h=o.y+d.y*t-height(x,z)
     if(h<=0)return prev>0?t+dt*h/(prev-h):t
     prev=h
   }
 }
 return limit
}

export function createWildlife(world,state,hud,sound,height,random=Math.random){
 const animals=roster.map(type=>({type,breed:breeds[type]})),player=state.player
 const sphere=new Sphere(),point=new Vector3()
 let elapsed=0,nextStep=0,nextNotice=0,photo=false
 function clear(a,x,z,gap=0,escaping=false){
   const blocked=escaping?world.wall:world.blocked
   if(!inWoods(x,z)||blocked(x,z,a.breed.reach))return false
   for(const other of animals){
     if(other===a||!other.hp)continue
     const limit=gap||a.breed.reach+other.breed.reach
     if(abs(other.x-x)<limit&&(other.x-x)**2+(other.z-z)**2<limit*limit)return false
   }
   return true
 }
 // Slide along live bodies. Never turn a blocked step into a teleport or
 // prevent someone already touching an animal from stepping away.
 function slide(x,z){
   // Bodies can extend over the boundary even though attacks cannot.
   if(state.ride||!inWoods(player.x,player.z,1.7))return
   for(const a of animals){
     if(!a.hp||abs(a.x-x)>1.7)continue
     const dx=x-a.x,dz=z-a.z,dist=hypot(dx,dz)
     const r=min(dist,a.breed.reach+.2),d=distance(a,player)
     if(d>=r||r===0)continue
     const u=a.x+(player.x-a.x)*r/(d||1),v=a.z+(player.z-a.z)*r/(d||1)
     const conflict=animals.some(b=>b!==a&&b.hp&&hypot(u-b.x,v-b.z)<min(b.breed.reach+.2,hypot(x-b.x,z-b.z)))
     if(!d||conflict||world.blocked(u,v,.24)||hypot(x-u,z-v)>hypot(x-player.x,z-player.z)+1e-5){
       player.x=x;player.z=z
     }else{player.x=u;player.z=v}
     return true
   }
 }
 function place(a,x,z,angle){
   Object.assign(a,{x,z,y:height(x,z),angle,hp:a.breed.hp,mode:'wander',phase:random()*6,
     turn:angle,steer:1,until:state.time+random()*3,pace:.66,anger:0,hurt:0,death:0,items:[]})
 }
 function spawn(a,initial){
   for(let i=0;i<40;i++){
     const x=22+70*random(),z=49+20*random()
     if(!initial&&hypot(player.x-x,player.z-z)<13)continue
     if(clear(a,x,z,i<25?6:3)){
       place(a,x,z,random()*2*PI)
       return
     }
   }
   a.retry=state.time+3
 }
 function reset(){
   elapsed=nextStep=nextNotice=0
   photo=false
   for(const a of animals){a.hp=0;a.mode='gone';a.items=[]}
   for(const a of animals)spawn(a,true)
 }
 function poseForPhoto(){
   photo=true
   for(const a of animals)a.hp=0
   for(const [i,x,z,angle] of [[0,48.45,61.6,1.04],[1,46.28,59.32,.51],[2,50.18,62.42,-.93]]){
     const a=animals[i]
     place(a,x,z,angle);a.mode='alert';a.pace=0;a.until=state.time+.75
   }
   for(const a of animals.slice(3)){a.mode='gone';spawn(a,false)}
 }
 function cue(a,event){
   const d=distance(a,player)
   if(d>24||event==='step'&&(d>9||state.time<nextStep))return
   const wolf=a.type==='wolf',hare=a.type==='hare'
   const o={family:'wildlife',bus:'outside',position:{x:a.x,z:a.z},y:a.y+a.breed.h,rank:event==='step'?0:2}
   const note=(f,to,t,g,type,delay=0)=>sound.note(f,to,t,g,type,delay,o)
   if(event==='step'){
     nextStep=state.time+.125
     note(hare?1550:740,122,.115,hare?.075:.145,'noise')
   }else if(event==='hurt'){
     note(890,89,.16,.25,'noise')
     note(hare?1390:wolf?560:278,hare?735:wolf?185:68,.27,.18,'triangle')
   }else if(!hare){
     // A short rasp under the voiced bark or boar grunt.
     note(wolf?610:380,118,.46,.32,'noise')
     note(wolf?236:119,wolf?92:49,.44,.18,'sawtooth',.018)
     note(wolf?295:103,wolf?154:61,.26,.12,'triangle',.112)
   }
 }
 function damage(a,amount){
   if(!a.hp||!(amount>0))return
   photo=false
   const t=state.time
   a.hp=max(0,a.hp-amount)
   a.hurt=t+.23
   cue(a,'hurt')
   if(a.hp){
     a.anger=t+5
     a.mode='alert';a.until=a.hurt
     a.turn=atan2(a.x-player.x,a.z-player.z)
     hud.toast(a.breed.name+'　−'+amount+'　·　剩余 '+a.hp)
     return
   }
   a.mode='dead';a.death=t;a.pace=0
   a.retry=t+48+random()*24
   a.items=rollGame(a.type,random)
   a.pick=t+.65
   hud.toast(a.breed.name+'倒地　·　'+(a.items.length?'靠近拾取 '+a.items.map(g=>g.name).join('、'):'未掉落物品'))
 }
 function remains(a,t){
   if(a.mode==='dead'&&t-a.death>=12)a.mode='gone'
   if(a.items.length&&t-a.death>=40)a.items.length=0
   if(t>=a.retry){spawn(a,false);return}
   if(!a.items.length||t<a.pick||state.down||state.ride||player.deck||distance(a,player)>1.75||!world.clear(a,player))return
   a.pick=t+.65
   const found=[]
   a.items=a.items.filter(item=>{
     if(!state.pack.add(item))return true
     found.push(item.name+' +1')
     return false
   })
   if(found.length){
     state.pack.save()
     sound.coin()
     hud.toast('拾取 '+found.join('　')+(a.items.length?'　背包已满':''))
   }else if(t>nextNotice){
     nextNotice=t+3
     hud.toast('背包已满　·　腾出空位后靠近拾取')
   }
 }
 const cover=(ray,limit)=>forestCover(ray,limit,height)
 function rayHit(ray,limit,extra=0,clipped=false){
   let hit
   for(const a of animals){
     if(!a.hp||abs(ray.origin.x-a.x)>limit+1.2||abs(ray.origin.z-a.z)>limit+1.2)continue
     const {h,r}=a.breed
     for(let i=-1;i<=1;i++){
       const head=i===1,offset=i*r*(head?1.42:.72)
       sphere.center.set(a.x+sin(a.angle)*offset,a.y+h+(head&&a.type!=='boar'?h*.29:0),a.z+cos(a.angle)*offset)
       sphere.radius=(head?.78:1)*r+extra
       if(!ray.intersectSphere(sphere,point))continue
       const d=sphere.containsPoint(ray.origin)?0:point.distanceTo(ray.origin)
       if(d<limit){limit=d;hit=a}
     }
   }
   if(hit&&(clipped||cover(ray,limit)>=limit))return {a:hit,d:limit}
 }
 function melee(forward,w,best){
   let hit
   for(const a of animals){
     if(!a.hp||!meleeArcHit(player,forward,a,w)||distance(player,a)>=best||!world.clear(player,a))continue
     best=distance(player,a);hit=a
   }
   return hit
 }
 function blast(p,except,radius){
   for(const a of animals)if(a.hp&&a!==except&&hypot(a.x-p.x,a.y+a.breed.h-p.y,a.z-p.z)<radius&&world.clear(a,p))damage(a,64)
 }
 // Keep moving around trunks and turn back inside the forest at its edges.
 function travel(a,speed,dt){
   let len=0,facing=a.turn
   const d=distance(a,player),space=a.breed.reach+.2
   // A moving vehicle can enter this footprint between AI ticks. Let
   // the animal walk out, while retaining terrain and trunk collisions.
   const escaping=speed&&world.wall&&world.blocked(a.x,a.z,a.breed.reach)
   if(speed)for(const turn of turns){
     const q=a.turn+turn*a.steer,step=speed*dt
     const x=a.x+sin(q)*step,z=a.z+cos(q)*step
     if(hypot(player.x-x,player.z-z)<min(d,space)||!clear(a,x,z,0,escaping))continue
     a.x=x;a.z=z;a.y=height(x,z)
     len=step
     if(a.mode==='wander')a.turn=q
     else if(turn<0)a.steer=-a.steer
     facing=q
     break
   }
   const desired=a.hurt>state.time?a.turn+PI:facing
   const delta=desired-a.angle
   a.angle+=atan2(sin(delta),cos(delta))*min(1,dt*10)
   a.pace=len?speed:0
   const prev=a.phase
   a.phase+=len*(a.type==='hare'?5.3:3.7)
   if(Math.floor(prev/PI)!==Math.floor(a.phase/PI))cue(a,'step')
 }
 function think(a,d,canHunt,dt,night,attacking){
   const t=state.time,b=a.breed,dir=atan2(player.x-a.x,player.z-a.z)
   const danger=canHunt&&d<(a.anger>t?17:night?13:8)
   const close=d<(a.anger>t?14:night?10:a.type==='wolf'?5:3.6)
   if(a.hurt>t){travel(a,1.65,dt);return}
   if(state.ride&&d<4.5){
     a.mode='flee';a.until=t+1.6
   }else if(a.mode==='windup'){
     if(!canHunt||d>2.8){a.mode='alert';a.until=t+.35}
     else if(t>=a.until){
       a.mode='recover';a.until=t+(night?.86:1.3)
       if(d<1.97&&player.y<a.y+.76&&world.clear(a,player)&&!state.immune){
         state.social.struck(a,b.damage+(night?6:0))
         if(!state.down)state.contacts.knockback(a,a.type==='boar'?7.2:5)
       }
     }
   }else if(a.mode==='recover'&&t>=a.until){
     a.mode='alert';a.until=t+.1
   }else if(a.mode==='wander'&&danger){
     a.mode='alert';a.until=t+(night?.42:.95)
     if(d<10)cue(a,'call')
   }else if(a.mode==='alert'&&t>=a.until){
     if(!danger){a.mode='wander';a.until=0}
     else if(!b.damage||!close||attacking>=2){a.mode='flee';a.until=t+1.8}
     else{a.mode='chase';a.giveUp=t+5}
   }else if(a.mode==='chase'){
     if(!canHunt||d>16||t>=a.giveUp||attacking>2){a.mode='flee';a.until=t+1.6}
     else if(d<1.62&&world.clear(a,player)){
       a.mode='windup';a.until=t+(night?.29:.44)
       cue(a,'call')
     }
   }else if(a.mode==='flee'&&t>=a.until){
     a.mode='wander';a.until=0
   }
   let speed=0
   if(a.mode==='wander'){
     if(t>=a.until){
       a.turn=random()*PI*2
       a.until=t+1.4+random()*3
       a.pace=random()<.26?0:.46+random()*.43
     }
     speed=a.pace
   }else{
     a.turn=dir
     if(a.mode==='flee'){a.turn+=PI;speed=b.speed*.91}
     if(a.mode==='chase')speed=b.speed*(night?1.15:.92)
     if(a.mode==='windup'&&d>1.5)speed=1.4
   }
   travel(a,speed,dt)
 }
 function update(dt){
   elapsed+=dt
   if(elapsed<1/30-1e-6)return
   dt=min(.065,elapsed);elapsed=0
   const t=state.time
   if(photo&&hypot(player.x-48,player.z-66.5)>.25)photo=false
   const canHunt=inWoods(player.x,player.z)&&!state.down&&!state.seat&&!state.ride&&!state.boarding&&!state.fishing
   let attacking=0
   // A fast vehicle, teleport or return home can leave an attack outside
   // the simulation radius. Release its slot before evaluating nearer animals.
   for(const a of animals)if(pressing(a)){
     if(!canHunt||distance(a,player)>16){a.mode='flee';a.until=t+1.6;a.pace=0}
     else attacking++
   }
   for(const a of animals){
     if(!a.hp){remains(a,t);continue}
     if(photo)continue
     const d=distance(a,player)
     if(d>38){a.pace=0;continue}
     const before=pressing(a)
     think(a,d,canHunt,dt,state.night,attacking)
     attacking+=Number(pressing(a))-Number(before)
   }
 }
 function prompt(){
   if(!inWoods(player.x,player.z))return ''
   let nearest,dist=13
   for(const a of animals){
     const d=distance(a,player)
     if(a.items.length&&d<5)return '靠近拾取　·　'+a.items.map(g=>g.name).join('、')
     if(a.hp&&d<dist){nearest=a;dist=d}
   }
   if(!nearest)return '海滨林地　·　'+(state.night?'夜间留意狼群和野猪':'沿林间小径寻找野兽')
   const a=nearest,label={wander:'游荡',alert:'警觉',flee:'逃跑',chase:'追击',windup:'即将扑击',recover:'喘息'}[a.mode]
   return a.breed.name+'　'+label+'　·　'+a.hp+' / '+a.breed.hp+'　·　'+Math.ceil(dist)+' 米'
 }
 reset()
 return {animals,slide,update,reset,damage,rayHit,cover,melee,blast,prompt,poseForPhoto}
}
