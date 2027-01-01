import {initialReserve,beginReload,clearReload,tickReload,triggerReady,bufferTap,spread,coneRay,clearRecoil,kickGun,recoverGun} from './fireControl.js'
import {islandCover} from './island.js'
import {inWoods} from './wildlife.js'
import {rise} from './armory.js'
import {homeBay,offsetX,offsetZ} from './portGround.js'
import {streetRay} from './streetRay.js'
import {bystanders,threaten,startle} from './reactions.js'
import * as T from 'three'
import {ringMaterial,ringShape,sparkShower} from './feedback.js'
import {weapons,allowed,BOW,CLUB,arrowSpeed,bowDamage} from './equipment.js'
import {nextMeleeCombo,meleeArcHit} from './weaponLogic.js'
import {distance,cos,sin,PI,height} from './world.js'
import {cameraJolt} from './handFeel.js'
function starTexture(){
 const cv=document.createElement('canvas')
 cv.width=cv.height=128
 const c=cv.getContext('2d')
 c.beginPath()
 for(let i=0;i<10;i++){
  const angle=i*PI/5-PI/2,r=i%2?25:57
  c.lineTo(64+cos(angle)*r,64+sin(angle)*r)
 }
 c.closePath()
 const foil=c.createLinearGradient(31,16,90,112)
 foil.addColorStop(0,'#fff9dd')
 foil.addColorStop(.45,'#ffe9a3')
 foil.addColorStop(.5,'#fffef2')
 foil.addColorStop(1,'#ffdc7c')
 c.fillStyle=foil
 c.lineJoin='round'
 c.lineWidth=7
 c.strokeStyle='#ba631c'
 c.stroke()
 c.fill()
 c.lineWidth=2
 c.strokeStyle='#fff9d4'
 c.stroke()
 const t=new T.CanvasTexture(cv)
 t.colorSpace=T.SRGBColorSpace
 return t
}
// The targets hang from above. Draw the gathered shoulder, knot and
// rolled mouth on the cord axis, in the same shared mesh as the globe.
function latexBalloon(){
 const profile=[new T.Vector2(0,-.356)]
 for(let i=1;i<=14;i++){
  const a=PI*i/16,t=-cos(a)
  const r=.356*sin(a)*(1-.075*t-.14*Math.max(0,t)**3)
  profile.push(new T.Vector2(r,.356*t))
 }
 for(const [r,y] of [[.061,.345],[.028,.354],[.013,.362],[.024,.368],[.022,.379],
                      [.012,.384],[.029,.403],[.031,.41],[.021,.411],[.015,.401],[0,.396]]){
  profile.push(new T.Vector2(r,y))
 }
 const segments=24,geo=new T.LatheGeometry(profile,segments)
 const p=geo.attributes.position,colors=new Float32Array(3*p.count)
 const amber=new T.Color(0xf57712),honey=new T.Color(0xffbf42),tint=new T.Color()
 for(let i=0;i<p.count;i++){
  const y=p.getY(i),angle=Math.atan2(p.getX(i),p.getZ(i))
  const gather=T.MathUtils.smoothstep(y,.265,.36)
  const folds=gather*sin(6*angle+19*y)
  const shrink=1+.1*folds
  p.setXYZ(i,p.getX(i)*shrink,y,p.getZ(i)*shrink)
  tint.lerpColors(amber,honey,T.MathUtils.smoothstep(y,-.35,.28))
  tint.multiplyScalar(1-.23*gather+.17*folds-(y>.39?.21:0)).toArray(colors,i*3)
 }
 geo.computeVertexNormals()
 // Join normals at the duplicated UV seam and at the lower pole.
 const normal=geo.attributes.normal,v=new T.Vector3(),opposite=new T.Vector3()
 const seam=segments*profile.length
 for(let i=0;i<profile.length;i++){
  v.fromBufferAttribute(normal,i).add(opposite.fromBufferAttribute(normal,i+seam)).normalize()
  for(const j of [i,i+seam])normal.setXYZ(j,v.x,v.y,v.z)
 }
 for(let i=0;i<=segments;i++)normal.setXYZ(i*profile.length,0,-1,0)
 geo.setAttribute('color',new T.BufferAttribute(colors,3))
 return geo
}

export function initAction(city,world,state,hero,hud,sound,firstArm){
 const {camera,scene}=city
 const sprite=new T.SpriteMaterial({map:starTexture(),depthWrite:false})
 const cord=new T.MeshStandardMaterial({color:0xf7af41,roughness:.76})
 const stringGeo=new T.CylinderGeometry(.006,.006,1.02,4)
 const gold=new T.MeshPhysicalMaterial({
  vertexColors:true,emissive:0xe45503,emissiveIntensity:.12,
  roughness:.31,clearcoat:.38,clearcoatRoughness:.21
 })
 const pop=latexBalloon()
 for(const [x,z] of [[-1.6,34],[1.81,19.4],[-1.9,-3],[1.98,-27],[-1.87,-49.4],[1.64,-77],[-1.77,-107],[1.6,-132],[-1.74,-157],[1.28,-187]]){
   const root=new T.Group()
   const balloon=new T.Mesh(pop,gold)
   balloon.scale.y=1.13
   root.add(balloon)
   const star=new T.Sprite(sprite)
   star.scale.setScalar(.42)
   root.add(star)
   const string=new T.Mesh(stringGeo,cord)
   string.position.y=.84
   root.add(string)
   scene.add(root)
   state.targets.push({x,z,root,star,done:false})
 }
 const tracerMat=new T.LineBasicMaterial({transparent:true,depthWrite:false,vertexColors:true})
 const tracer=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]),tracerMat)
 tracer.geometry.setAttribute('color',new T.Float32BufferAttribute([1,1,1,.56,1,1,1,1],4))
 tracer.visible=false
 tracer.frustumCulled=false
 scene.add(tracer)
 // Expanding non-gore shockwave ring for weapon 6 (震荡冲击炮)
 const waveMat=ringMaterial(new T.Color(.54,.94,1.28),0)
 const waveRing=new T.Mesh(ringShape(.5,.85,32,true),waveMat)
 waveRing.rotation.x=-PI/2
 waveRing.visible=false
 scene.add(waveRing)
 let waveLife=0
 const {impact,update:updateSparks,batch}=sparkShower(scene)
 const dir=new T.Vector3(),point=new T.Vector3(),end=new T.Vector3(),prev=new T.Vector3(),stepVec=new T.Vector3()
 const arrowAxis=new T.Vector3(0,1,0),arrowHead=new T.ConeGeometry(.035,.12,6),arrowShaft=new T.CylinderGeometry(.009,.009,.56,5)
 const arrowMat=new T.MeshStandardMaterial({color:0x8f5a2c,roughness:.78})
 const arrowTip=new T.MeshStandardMaterial({color:0xc7d3d3,metalness:.55,roughness:.3})
 const arrows=[]
 const ray=new T.Ray(),trace=streetRay(city.chunks,city.harborCover),start=new T.Vector3()
 const sphere=new T.Sphere()
 state.reserve??=initialReserve()
 const muzzleRay=new T.Ray()
 let lastFire=-5,lastTrace=-5,lastDry=-5
 function confirmHit(){
   state.hitUntil=state.time+.17
   sound.note(1310,1820,.057,.14,'triangle')
 }
 let prewarmed=false,prewarmMs=0
 function warmGear(...objects){
   // compile() only traverses. Keep the live objects parented, including the
   // RGBA tracer and spark instance colours. Match the game's lights and FBO.
   const warm=new T.Group(),renderer=city.renderer
   if(!renderer?.compile)return false
   warm.children.push(...objects)
   const prev=renderer?.getRenderTarget?.()
   try{
     if(city.warmTarget)renderer.setRenderTarget(city.warmTarget)
     renderer?.compile(warm,camera,scene)
     warm.traverse(o=>{
       const map=o.material?.map
       if(map?.image)renderer?.initTexture?.(map)
     })
   }catch(err){console.warn('武器预热失败',err);return false}
   finally{if(city.warmTarget)renderer.setRenderTarget(prev??null)}
   return true
 }
 function prewarm(...extra){
   if(!prewarmed){
     const now=()=>globalThis.performance?.now?.()??0
     const start=now()
     prewarmed=warmGear(tracer,waveRing,batch,...(hero.guns||[]),...(firstArm?[firstArm]:[]),...extra)
     tracer.geometry.computeBoundingSphere()
     waveRing.geometry.computeBoundingSphere()
     prewarmMs=Math.max(0,now()-start)
   }
   return {prewarmed,ms:prewarmMs}
 }
 function makeArrow(){
   const root=new T.Group()
   const shaft=new T.Mesh(arrowShaft,arrowMat)
   const tip=new T.Mesh(arrowHead,arrowTip)
   tip.position.y=.34
   root.add(shaft,tip)
   root.visible=false
   scene.add(root)
   return root
 }
 function removeArrow(shot){
   const i=arrows.indexOf(shot)
   if(i>=0)arrows.splice(i,1)
   scene.remove(shot.root)
 }
 function clearArrows(){
   while(arrows.length)removeArrow(arrows[arrows.length-1])
 }
 function spawnArrow(power){
   if(!state.pack?.consumeArrow?.())return false
   camera.getWorldDirection(dir)
   hero.grip.getWorldPosition(start)
   // Converge the offset bow grip with the reticle on small targets.
   // The projectile still travels from the hand, with gravity and cover.
   ray.set(camera.position,dir)
   const target=state.wildlife?.rayHit(ray,weapons[BOW].range)
   if(target){
     ray.at(target.d+.18,point)
     dir.subVectors(point,start).normalize()
   }
   start.addScaledVector(dir,.22)
   const speed=arrowSpeed(power)
   const root=makeArrow()
   root.position.copy(start)
   root.quaternion.setFromUnitVectors(arrowAxis,dir)
   root.visible=true
   arrows.push({root,velocity:dir.clone().multiplyScalar(speed),age:0,landedAt:null,damage:bowDamage(power)})
   sound.note(420,94,.17,.2,'triangle')
   tracerMat.color.setRGB(.82,.76,.58)
   return true
 }
 function obstruction(ray,length){
   const wall=islandCover(ray,trace(ray,length))
   return state.wildlife?state.wildlife.cover(ray,wall):wall
 }
 function projectileHit(a,b){
   stepVec.subVectors(b,a)
   const length=stepVec.length()
   if(length<1e-5)return null
   dir.copy(stepVec).multiplyScalar(1/length)
   ray.set(a,dir)
   let max=obstruction(ray,length),hit=null
   for(const target of state.targets){
     if(target.done)continue
     sphere.center.copy(target.root.position);sphere.radius=.42
     if(ray.intersectSphere(sphere,point)&&point.distanceTo(a)<max){max=point.distanceTo(a);hit=target}
   }
   for(const p of bystanders(world)){
     if(p.down||!p.actor.root.visible||distance(p,state.player)>58)continue
     sphere.center.set(p.x,(p.groundY??p.actor.root.position.y)+1.04,p.z);sphere.radius=.34
     if(ray.intersectSphere(sphere,point)&&point.distanceTo(a)<max){max=point.distanceTo(a);hit=p}
   }
   const wild=state.wildlife?.rayHit(ray,max,0,true)
   if(wild){hit=wild.a;max=wild.d}
   if(hit||max<length)return {hit,at:ray.at(max,point)}
   return null
 }
 function updateArrows(dt){
   for(let i=arrows.length-1;i>=0;i--){
     const shot=arrows[i]
     if(shot.landedAt!=null){
       const age=state.time-shot.landedAt
       if(age>9){removeArrow(shot);continue}
       const p=shot.root.position
       if(age>.35&&!state.down&&distance(state.player,p)<1.2&&Math.abs(state.player.y-p.y)<2.1&&state.pack?.recoverArrow?.()){
         removeArrow(shot)
         if(!shot.trophy)hud.toast('回收箭矢　·　箭矢 +1')
       }
       continue
     }
     shot.age+=dt
     prev.copy(shot.root.position)
     shot.velocity.y-=9.8*dt
     shot.root.position.addScaledVector(shot.velocity,dt)
     const result=projectileHit(prev,shot.root.position)
     shot.root.quaternion.setFromUnitVectors(arrowAxis,dir.copy(shot.velocity).normalize())
     if(result){
       shot.root.position.copy(result.at)
       shot.landedAt=state.time
       if(result.hit){
         confirmHit()
         if(result.hit.breed){
           state.wildlife.damage(result.hit,shot.damage)
           // The shaft drops at the point of impact even if the animal runs.
           const p=shot.root.position
           p.y=height(p.x,p.z)+.045
           dir.y=0
           if(dir.lengthSq())shot.root.quaternion.setFromUnitVectors(arrowAxis,dir.normalize())
           shot.trophy=!result.hit.hp&&result.hit.items.length>0
         }
         else if(result.hit.actor){
           const speed=Math.min(8,shot.velocity.length()*.19)
           state.social.hit(result.hit,true,speed,{x:state.player.x+(result.hit.x-state.player.x)*.01,z:state.player.z+(result.hit.z-state.player.z)*.01,a:state.yaw})
           startle(world,state,result.hit,result.hit)
         }else popBalloon(result.hit)
       }
     }else{
       if(shot.age>5||shot.root.position.y<.05)removeArrow(shot)
     }
   }
 }
 function reload(){
   if(!beginReload(state)){
     const k=state.gun
     if(weapons[k].capacity&&!state.ammo[k]&&!state.reserve[k]&&state.time-lastDry>1.5){
       lastDry=state.time
       sound.note(460,190,.08,.12,'noise')
       const stop=state.ride?.skate?'收板':state.ride?'下车':''
       hud.toast('弹药用尽 · '+(stop?stop+'后打开背包补给':'拾取金币或打开背包补给'))
     }
     return
   }
   state.dialogue?.aimed?.(null)
   sound.note(1700,360,.14,.32,'noise')
   return true
 }
 function equip(n,temporary=false){
   const k=Math.max(0,Math.min(weapons.length-1,n))
   if(k&&!temporary&&state.switchCooldown&&state.time<(state.equipLockUntil||0))return
   if(k&&(state.down||state.fishing||state.seat||state.boarding))return
   if(!allowed(k,state.ride)){hud.toast('请先下车或收板');return}
   const changed=state.gun!==k
   if(state.pack&&!state.pack.select(k,temporary)){
     hud.toast(weapons[k].name+'未携带　·　请到家中二楼武器库取用')
     return
   }
   if(state.ride)hud.toast(weapons[k].name+(hud.touch?(k?' · 按住攻击腰射，瞄准可收束':state.ride.skate?'':' · 点鸣笛'):'　·　右键瞄准'))
   if(!state.pack){
     state.gun=k
     state.reload=state.kick=0
     if(!k)state.aim=false
   }
   clearReload(state)
   if(changed){
     clearRecoil(state)
     state.ads=false
     state.clearUse?.()
     state.drawAt=null
     state.lit=false
     state.equipAt=state.time
     state.aim=false
     state.dialogue?.aimed?.(null)
     state.equipLockUntil=state.time+.18
     state.meleeCombo=0
     state.meleeSwing=0
     if(k)state.social?.putAway?.()
   }
   sound.note(2600,340,.11,.28,'noise')
 }
 function popBalloon(target){
   target.done=true
   target.root.visible=false
   state.hits++
   state.money+=10
   sound.note(910,1450,.32,.2,'sine',.08)
   hud.toast(state.hits===state.targets.length?'金星挑战完成！':'击破金星气球　+ ¥10')
 }
 // Threats use the centre of the cone, before shot dispersion.
 function observe(){
   if(!state.aim||!state.gun||weapons[state.gun].tool||state.gun===CLUB||state.boarding||state.down||state.seat||state.fishing||state.reload){
     state.dialogue?.aimed?.(null)
     return
   }
   camera.getWorldDirection(dir)
   ray.set(camera.position,dir)
   let best=null,range=18
   for(const p of bystanders(world)){
     if(p.down||!p.actor.root.visible||distance(state.player,p)>12)continue
     const y=p.groundY??p.actor.root.position.y
     sphere.center.set(p.x,y+(p.sit?.82:1.22),p.z)
     sphere.radius=.66
     if(!ray.intersectSphere(sphere,point))continue
     const d=point.distanceTo(camera.position)
     if(d<range&&world.clear(state.player,p)){range=d;best=p}
   }
   const raised=best&&threaten(best)
   state.dialogue?.aimed?.(raised)
   return best
 }
 function attackMelee(w){
   const {time,player}=state
   const focusBoost=state.buffs?.focus>0?.85:1
   if(state.down||state.seat||state.boarding||state.fishing||state.ride&&!state.ride.skate||time-lastFire<w.rate*focusBoost)return
   const cost=w.stamina||16
   if((state.stamina??100)<cost){
     if(time>(state.staminaWarnAt||0)){hud.toast('体力不足　·　稍候恢复');state.staminaWarnAt=time+.9}
     return
   }
   const combo=nextMeleeCombo(state,time)
   state.stamina=Math.max(0,(state.stamina??100)-cost)
   state.meleeSwing=1
   state.kick=1
   cameraJolt(state,.075,Math.sin(time*5.3))
   lastFire=time
   state.meleeDamage=Math.round((combo===3?1.3:combo===2?1.08:.9)*(w.knockback||2.6)*12)
   sound.note(combo===3?190:285,combo===3?38:52,.18,.22,'noise')
   const forward={x:sin(state.yaw),z:-cos(state.yaw)}
   let hit=null,best=Infinity
   for(const p of bystanders(world)){
     if(p.down||!p.actor.root.visible||distance(p,player)>w.range+.6)continue
     if(!meleeArcHit(player,forward,p,{range:w.range,arc:w.arc}))continue
     if(!world.clear(player,p))continue
     const d=distance(player,p)
     if(d<best){best=d;hit=p}
   }
   for(const target of state.targets){
     if(target.done||distance(player,target)>w.range+.5||!meleeArcHit(player,forward,target,{range:w.range+.35,arc:w.arc}))continue
     if(distance(player,target)<best){best=distance(player,target);hit=target}
   }
   hit=state.wildlife?.melee(forward,w,best)||hit
   if(hit){
     confirmHit()
     cameraJolt(state,.12,Math.sin(time*7.1))
     const hp=hit.actor?.root?.position||hit.root?.position
     if(hp)impact(hp,true)
     if(hit.breed)state.wildlife.damage(hit,state.meleeDamage)
     else if(hit.actor){
       const source={x:player.x,z:player.z,a:state.yaw}
       state.social.hit(hit,combo===3,w.knockback*(combo===3?1.25:.72),source)
       startle(world,state,player,hit,false)
     }else popBalloon(hit)
   }
 }
 function attack(power=0,pressed=true){
   const {gun,time,player}=state,w=weapons[gun]
   const focusBoost=state.buffs?.focus>0?.85:1
   // Allow weapons & punches while on foot or skateboarding; only block unarmed horn on vehicles.
   if(w.melee){attackMelee(w);return}
   if(w.tool||state.boarding||state.down||state.fishing||state.seat||(state.ride&&!state.ride.skate&&!gun))return
   const remaining=w.rate*focusBoost-(time-lastFire)
   if(remaining>1e-8)return bufferTap(state,pressed,remaining)
   if(!triggerReady(state,pressed))return
   if(w.bow){
     if(!spawnArrow(Math.max(0,Math.min(1,power))))hud.toast('箭矢用尽　·　请到背包补充箭矢')
     lastFire=time
     state.kick=1
     return
   }
   if(w.capacity&&!state.ammo[gun]){reload();return}
   if(w.capacity){state.ammo[gun]--;state.pack?.ammoChanged()}
   state.kick=1
   cameraJolt(state,w.shockwave?.17:w.energy?.11:.095,Math.sin(time*6.7))
   // Keep the fractional frame of an automatic burst at 30 / 60 Hz.
   const period=w.rate*focusBoost
   lastFire=!pressed&&w.capacity&&time-lastFire<1.5*period?lastFire+period:time
   const ranged=w.capacity||gun===BOW
   const range=gun===BOW?12+(w.range-12)*power:w.range
   if(gun===BOW){
     sound.note(420,94,.17,.2,'triangle')
     tracerMat.color.setRGB(.82,.76,.58)
   }else if(gun===CLUB){
     sound.note(285,52,.18,.22,'noise')
   }else if(w.energy){
     sound.note(1480,320,.19,.24,'sawtooth')
     tracerMat.color.setRGB(.16,.93,1.44)
   }else if(w.shockwave){
     sound.note(240,42,.38,.52,'triangle')
     sound.note(1800,120,.26,.34,'noise')
     tracerMat.color.setRGB(1.46,.97,.22)
   }else{
     sound.shot(gun)
     tracerMat.color.setRGB(1.44,.68,.12)
   }
   camera.getWorldDirection(dir)
   if(w.capacity){
     coneRay(dir,camera.matrixWorld,spread(state),Math.random(),Math.random())
     kickGun(state,Math.random())
   }
   ray.set(camera.position,dir)
   hero.grip.getWorldPosition(start)
   let max=obstruction(ray,range+camera.position.distanceTo(start)),hit=null
   for(const target of state.targets){
     if(target.done)continue
     sphere.center.copy(target.root.position)
     sphere.radius=gun===3?.78:w.shockwave?.92:.444
     if(ray.intersectSphere(sphere,point)&&point.distanceTo(camera.position)<max){
      hit=target;max=point.distanceTo(camera.position)
     }
   }
   for(const p of bystanders(world)){
     if(!ranged||p.down)continue
     if(!p.actor.root.visible||distance(p,player)>range+2)continue
     for(const y of [.48,.98,1.44]){
      sphere.center.set(p.x,y*(p.sit?.74:1)+(p.groundY??p.actor.root.position.y),p.z)
      sphere.radius=gun===3?.45:w.shockwave?.52:.27
      if(ray.intersectSphere(sphere,point)&&point.distanceTo(camera.position)<max){
       hit=p;max=point.distanceTo(camera.position)
      }
     }
   }
   if(!ranged)hit=state.social.target(gun===CLUB?range:1.92,true)||hit
   const wild=ranged&&state.wildlife?.rayHit(ray,max,gun===3?.095:0,true)
   if(wild){hit=wild.a;max=wild.d}
   ray.at(max,end)
   if(ranged){
    // attack() runs after the last simulation substep. Publish the new
    // tracer now, even when the next frame is more than 64 ms away.
    lastTrace=time
    tracer.visible=true
    tracerMat.opacity=.94
    const attr=tracer.geometry.attributes.position
    if(state.view===1||(state.ride&&!state.ride.skate))start.copy(camera.position).addScaledVector(dir,.52).add(point.set(cos(state.yaw)*.21,-.16,sin(state.yaw)*.21))
    // Shoulder cameras can peek round cover. Reject a shot whose muzzle
    // does not have the same clear path, including shockwave detonation.
    muzzleRay.origin.copy(start)
    const reach=muzzleRay.direction.subVectors(end,start).length()
    if(reach>.05){
      muzzleRay.direction.multiplyScalar(1/reach)
      const barrier=obstruction(muzzleRay,reach)
      if(barrier<reach-.015){
        hit=null
        max=barrier
        muzzleRay.at(barrier,end)
      }
    }
    attr.setXYZ(0,start.x,start.y,start.z)
    attr.setXYZ(1,end.x,end.y,end.z)
    attr.needsUpdate=true
    if(w.capacity)city.uniforms.flash.value.set(start.x,start.y,start.z,w.energy?4.2:3.4)
   }
   if(hit){
     confirmHit()
     cameraJolt(state,w.shockwave?.2:.13,Math.sin(time*8.3))
     impact(end,true)
     if(hit.breed)state.wildlife.damage(hit,[0,36,23,84,49,58,104][gun])
     else if(hit.actor)state.social.hit(hit,!!gun)
     else popBalloon(hit)
   }else if(w.capacity&&!state.inside&&state.patrol){
     state.patrol.addHeat(w.shockwave?22:6,w.shockwave?'使用冲击炮制造骚动':'当街鸣枪警示')
   }
   if(w.capacity)startle(world,state,player,hit,true)
   else if(gun&&hit?.actor)startle(world,state,hit,hit)
   // Non-gore AoE shockwave pulse for 震荡冲击炮
   if(w.shockwave){
     const loft=homeBay&&Math.abs(end.x-offsetX-homeBay.x)<homeBay.w/2&&
       Math.abs(end.z-offsetZ-homeBay.z)<homeBay.d/2&&end.y>=homeBay.y+rise-.03
     waveRing.position.set(end.x,loft?homeBay.y+rise+.04:inWoods(end.x,end.z)?height(end.x,end.z)+.04:Math.max(.18,end.y*.35),end.z)
     waveRing.scale.setScalar(.3)
     waveRing.visible=true
     waveMat.opacity=.68
     waveLife=.42
     for(const p of bystanders(world)){
       if(loft||p.down||p===hit)continue
       if(distance(p,end)<=w.shockwave&&world.clear(end,p))state.social.hit(p,true)
     }
     for(const target of state.targets){
       if(target.done||target===hit)continue
       if(distance(target,end)<=w.shockwave+.6)popBalloon(target)
     }
     state.wildlife?.blast(end,hit,w.shockwave)
     impact(end,true)
   }else if(w.capacity&&!hit?.actor&&!hit?.breed&&max<w.range)impact(end,hit&&!hit.actor)
 }
 function animate(dt){
   const {time}=state
   for(const b of state.targets){
     if(b.done)continue
     b.root.position.set(b.x+sin(time+b.z)*.102,2.87+.105*sin(time*1.42+b.x),b.z)
     b.star.position.copy(camera.position).sub(b.root.position).setLength(.385)
   }
   state.kick=Math.max(0,state.kick-dt*5.2)
   state.cameraKick=Math.max(0,(state.cameraKick||0)-dt*7.5)
   state.meleeSwing=Math.max(0,state.meleeSwing-dt*4.6)
   // A sustained run keeps one melee strike in reserve. Cleaning still
   // reduces the initial cost, and low stamina never gates the run state.
   if(state.sprinting&&state.stamina>20)
     state.stamina=Math.max(20,state.stamina-dt*(state.buffs?.clean>0?14:18))
   else if((state.stamina??100)<100&&!state.drawAt&&!state.meleeSwing)
     state.stamina=Math.min(state.sprinting?20:100,state.stamina+dt*22)
   recoverGun(state,dt)
   if(tickReload(state,dt)){
     state.pack?.ammoChanged()
     sound.note(730,1490,.11,.34,'noise')
   }
   tracer.visible=!!(weapons[state.gun]?.capacity||state.gun===BOW)&&time-lastTrace<.064
   if(tracer.visible)tracerMat.opacity=.94*(1-((time-lastTrace)/.064)**2)
  city.uniforms.flash.value.w*=Math.exp(-dt*37)
   if(waveLife>0){
     waveLife=Math.max(0,waveLife-dt)
     const k=1-waveLife/.42
     waveRing.scale.setScalar(.4+k*3.6)
     waveMat.opacity=(1-k)*.68
     if(!waveLife)waveRing.visible=false
   }
   updateSparks(dt)
   updateArrows(dt)
 }
 return {attack,observe,animate,popBalloon,reload,equip,clearArrows,prewarm,warmGear,get prewarmed(){return prewarmed},get prewarmMs(){return prewarmMs},get activeArrows(){return arrows.length}}
}
