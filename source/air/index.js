import * as T from 'three'
import {createPipeline} from './pipeline/index.js'
import {createOcean} from './ocean/index.js'
import {createTerrain} from './terrain/index.js'
import {createSantoriniDistrict} from './santorini/index.js'
import {createExteriors} from './props/index.js'
import {createFlight,stepFlight,createRig,follow,bearing,retarget,landHere,goAround} from './flight/index.js'
import {survey} from './terrain/survey.js'
import {landingSites,elevated,label} from './landing.js'
import {findPad,incoming,canReach} from './recall.js'
import {explorer} from './explore.js'
import {flightTargets} from './targets.js'
import {pulseCannon} from './pulse.js'
import {landing,spawn,bridgeEnd} from '../island.js'

const id=k=>document.getElementById(k)
const phases={water:'涉水航行',lift:'垂直起飞',cruise:'自由飞行',approach:'进场着陆',landed:'已降落'}
const keys=new Set(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','Space','KeyC',
 'ArrowLeft','ArrowRight','ArrowUp','ArrowDown'])
function instruments(f,ready,inDistrict){
 const wet=f.phase==='water'
 const trouble=f.phase==='approach'&&f.progress>=.48&&!ready
 const status=trouble?'等待落点净空':f.phase!=='cruise'?phases[f.phase]:
   f.under?'桥下通行 · 上升先移出桥面':f.guide?'领航着陆':f.avoiding?'避障爬升':f.rush>.22?'低空疾飞':f.bound?'地图边缘 · 请转向':f.distance<42?'领航可降落':
   inDistrict?'圣托里尼':f.x> -25&&f.x<20&&f.z<65?'建设路夜市':f.z<39?'丰城山脉':f.z<143?'丰城港':
   f.z>bridgeEnd?'西礁岛':f.boost>.6?'加力推进':'自由飞行'
 id('airGoal').textContent=f.inbound?'丰城港 ⇄':'西礁岛 ⇄'
 id('airMode').textContent=status
 id('airSpeed').textContent=Math.round(f.speed*3.6)
 id('airAlt').textContent=Math.round(f.y)
 id('airRange').textContent=Math.ceil(f.distance)+' m'
 id('airTrack').style.transform='scaleX('+T.MathUtils.clamp(1-f.distance/f.length,0,1)+')'
 id('airNeedle').style.transform='rotate('+(-bearing(f))+'rad)'
 id('airCompass').hidden=f.phase==='approach'||f.phase==='landed'
 id('airGuide').textContent=f.guide?'手动':'领航'
 id('airLand').textContent=wet?'制动':f.local?'复飞':'降落'
 id('airRise').textContent=wet?'上升起飞':'上升'
 id('airLower').textContent=wet?'涉水前进':'下降'
 id('airLand').dataset.key=wet?'KeyS':'KeyE'
 id('airLower').dataset.key=wet?'KeyW':'KeyC'
 id('airAim').textContent=f.dive?'跟飞':'俯瞄'
 const sight=id('airSight')
 sight.hidden=!wet&&f.phase!=='cruise'
 sight.style.left=50+f.aim.x*50+'%'
 sight.style.top=50-f.aim.y*50+'%'
 sight.className=f.hit?'hit':''
 id('airHit').textContent=f.hit||''
 const site=f.preview
 id('airSite').textContent=f.noticeUntil>f.time?f.notice:
   wet?(f.ashore?'已近岸 · 转向或上升起飞':'涉水 · W 推进 / S 制动 · 空格起飞'):f.local?'垂直降落 · 移动可复飞':
   f.phase!=='cruise'?'':site?.reason||(site?label[site.kind]+'可降 · 离地 '+Math.round(f.y-site.y)+' m':'')
}
export function airRoute({city,world,offshore,contacts,state,sound,height,resetInput,move,hud,down,joy,holdGround,enterMap,muted,hero,look,popBalloon,stow}){
 const {camera,scene}=city
 let root,pipeline,rig,ocean,terrain,exteriors,district,f,projection,paused=false
 let sites,probe,parked,walker,walking=false,targets,cannon,groundStart
 const held=k=>Number(down.has(k))
 const distance=()=>Math.hypot(state.player.x-parked.x,state.player.z-parked.z)
 let selecting=false,arrival=null,cooldown=0,embarking=null
 const busy=()=>!!(state.ride||state.fishing||state.seat||state.modal||state.inside||state.down||
   state.boarding||state.sleep||state.watching||state.leap||state.player.deck)
 const near=()=>!arrival&&!selecting&&!busy()&&canReach(state.player,parked,probe?.trace)
 function closePicker(){
   selecting=false
   id('airHangar').hidden=true
   resetInput()
   boardHint()
 }
 function choose(){
   if(f||paused||selecting||arrival)return
   if(busy()){hud.toast('请在室外空地站稳，结束当前互动');return}
   resetInput()
   if(document.pointerLockElement)document.exitPointerLock()
   selecting=true
   boardHint()
   id('airHangar').hidden=false
   id('airDispatch').textContent=cooldown>0?'召回冷却 · '+Math.ceil(cooldown)+' 秒':'抵达后靠近，按 F 或点「上机」'
   id('airCall').focus?.()
 }
 function confirm(){
   if(!selecting||arrival||busy())return
   if(cooldown>0){id('airDispatch').textContent='召回冷却 · '+Math.ceil(cooldown)+' 秒';return}
   if(!root)init()
   probe.sync()
   const p=state.player
   const site=findPad(p,state.yaw,walking?parked.kind:null,probe,sites,world)
   if(!site){
     id('airDispatch').textContent='附近太挤或上方有遮挡 · 请到开阔处重试'
     return
   }
   arrival=incoming(site,probe.floor)
   hero?.skin?.pilot?.signal()
   closePicker()
   state.portrait=false
   state.yaw=Math.atan2(site.x-p.x,p.z-site.z)
   state.pitch=-.14
   ;(walking?root:scene).add(rig.node)
   if(!walking)world.parkRig?.(site)
   id('airIncoming').hidden=false
   id('airIncoming').textContent=hud.touch?'海隼进场 · 点此取消':'海隼进场 · X 取消'
 }
 function finishCall(reason){
   const pad=arrival.site
   arrival=null
   id('airIncoming').hidden=true
   if(!reason){parked=pad;cooldown=7}
   if(reason&&!walking&&parked){
     world.parkRig?.(null)
     if(distance()<1.38||!sites.valid(parked)){
       parked=null
       reason+=' · 原机位已占用，请重新召回'
     }
   }
   if(parked)rig.park(walking?root:scene,parked)
   else rig.node.removeFromParent()
   if(!walking)world.parkRig?.(parked||null)
   if(reason||!walking)hud.toast(reason||'海隼已抵达 · 靠近后上机')
   boardHint()
 }
 function onFoot(dt){
   const last=cooldown
   cooldown=Math.max(0,cooldown-dt)
   if(selecting){
     if(last>0)id('airDispatch').textContent=cooldown>0?'召回冷却 · '+Math.ceil(cooldown)+' 秒':'海隼就绪 · 可召回'
     return
   }
   if(!arrival)return
   const {site}=arrival,p=state.player
   const d=Math.hypot(p.x-site.x,p.z-site.z)
   if(busy()||d<1.64||d>16){finishCall('召回取消 · 请留在落点附近并让出空间');return}
   arrival.time+=dt
   if(!walking)probe.sync()
   // Remove only the temporary traffic reservation while checking the
   // actual bodies. Restore it before the street takes its next step.
   if(!walking)world.parkRig?.(null)
   if(!sites.valid(site)){finishCall('落点被占用 · 召回已取消');return}
   if(arrival.time>=arrival.duration){finishCall();return}
   if(!walking)world.parkRig?.(site)
   rig.update(arrival.pose())
 }
 function walkPortal(){
   if(walking&&!paused&&!arrival&&!selecting&&parked.kind==='santorini')
     return district.nearestPortal(state.player)
 }
 function boardHint(grounded=true){
   const button=id('airBoard')
   const ready=grounded&&!f&&!paused&&near()
   const portal=walkPortal()
   button.hidden=!ready&&!portal
   const key=portal?'KeyE':'KeyF'
   if(button.dataset.key!==key)button.dataset.key=key
   if(portal){
     const route=portal.id==='mainland'?'前往丰城港':portal.id==='ridge'?'前往西礁岛':'返回出发处'
     button.textContent=(hud.touch?'':'E · ')+route
   }else if(ready)button.textContent=hud.touch?'上机':'F · 上机'
   if(walking&&parked)id('airWalkLabel').textContent=label[parked.kind]+(ready?' · 步行探索':' · 海隼 '+Math.ceil(distance())+' m')
   return ready
 }
 const dock={x:144,z:102,y:height(144,102),a:0}
 function freePier(guided=false){
   for(const z of [102,99,96,93,90,87,81]){
     if(world.blocked(144,z)||!contacts.free(144,z))continue
     const p={...dock,z,y:height(144,z)}
     if(!guided)return p
     const site=sites.guided(p)
     if(site)return site
   }
 }
 function init(){
   root=new T.Scene()
   root.name='海隼 · 海峡航线'
   pipeline=createPipeline({city,root})
   ocean=createOcean(root,pipeline.env)
   rig=createRig(root,pipeline.env)
   terrain=createTerrain(root,pipeline.env,height,city.compact)
   exteriors=createExteriors(root,city,pipeline.env)
   // Open water east of the bridge, north of the second service float.
   district=createSantoriniDistrict(root,{
     origin:{x:420,y:0,z:400},bounds:{minX:-144,maxX:144,minZ:-188,maxZ:152},chunkSize:36,
     mainlandTarget:'approach',ridgeTarget:'arrival',harborTarget:'return',
     onExit(event){
       returnGround()
       enterMap?.(event)
     },
     onEnter:returnGround
   })
   probe=survey(terrain,exteriors,height,offshore.root,district)
   sites=landingSites(probe,world,contacts)
   walker=explorer({hero,state,sound,camera,root,scene,look,probe,joy,held})
   targets=flightTargets(root,world,state,height,city.compact,popBalloon)
   cannon=pulseCannon(root,rig,probe.trace,targets,sound)
 }
 function board(){
   if(f||paused||!near())return false
   if(walking)walker.leave()
   else{
     projection=[camera.near,camera.far,camera.fov]
     const {x,z,a}=state.player
     groundStart={x,z,a}
   }
   walking=false
   world.parkRig?.(null)
   root.add(rig.node)
   const inbound=state.player.z>=bridgeEnd
   const island=spawn('arrival')
   const pier=freePier()||dock
   f=createFlight({start:parked,goal:inbound?pier:island,floor:probe.floor,probe,afloat:sites.afloat})
   // The ground clock pauses here. Cancel an uncommitted reload and
   // retire the ground burst before borrowing the wrist attachments.
   stow?.()
   embarking=hero?.skin?.pilot?.embark(root)
   f.yaw=parked.yaw
   f.inbound=inbound
   targets.collect()
   boardHint()
   resetInput()
   state.dialogue.stop()
   state.clearUse()
   state.dancing=state.portrait=false
   if(document.pointerLockElement)document.exitPointerLock()
   sound.reset()
   root.add(offshore.root)
   document.body.classList.add('inAir')
   document.body.classList.remove('airWalk')
   id('airWalk').hidden=true
   id('airExit').textContent='中止航程，返回原处'
   id('airHud').hidden=false
   instruments(f,false)
   return true
 }
 function restore(){
   walker?.leave()
   if(district.streamer.loaded.size)district.update(groundStart,0)
   scene.add(offshore.root)
   ;[camera.near,camera.far,camera.fov]=projection
   camera.up.set(0,1,0);camera.rotation.z=0
   camera.updateProjectionMatrix()
   document.body.classList.remove('inAir','airWalk')
   id('airWalk').hidden=true
   walking=false
 }
 function exit(result){
   if(!f)return
   embarking?.release()
   embarking=null
   targets.clear()
   cannon.clear()
   f=null
   id('airHud').hidden=id('airPause').hidden=true
   paused=false
   resetInput()
   sound.reset();sound.mute(muted())
   if(result){
     hero?.skin?.pilot?.land()
     parked=result
     const p=parked.exit
     move(p.x,p.z,p.a)
     state.player.y=p.y
     state.view=0
   }
   if(parked&&elevated(parked.kind)){
     walking=true
     rig.park(root,parked)
     walker.enter()
     document.body.classList.add('airWalk')
     id('airWalk').hidden=false
     id('airWalkLabel').textContent=label[parked.kind]+' · 步行探索'
     id('airExit').textContent='结束探索，返回上次地面'
   }else{
     restore()
     if(parked){
       rig.park(scene,parked)
       world.parkRig?.(parked)
     }
     if(!result)holdGround()
     hud.toast(result?label[parked.kind]+'已降落 · 靠近后按 F 或点「上机」':'航程已中止 · 返回出发处')
   }
   boardHint()
   offshore.show(state.player)
 }
 function clear(){
   if(selecting)closePicker()
   arrival=null
   cooldown=0
   id('airIncoming').hidden=true
   if(f)exit()
   if(walking)restore()
   paused=false
   id('airPause').hidden=true
   parked=null
   world.parkRig?.(null)
   rig?.node.removeFromParent()
   boardHint()
 }
 function returnGround(){
   clear()
   resetInput()
   move(groundStart.x,groundStart.z,groundStart.a)
   sound.mute(muted())
   holdGround()
   offshore.show(state.player)
 }
 function notice(text){
   id('airHud').hidden=false
   f.notice=text
   f.noticeUntil=f.time+1.45
 }
 function aim(x,y){
   if(!f||paused)return
   f.aim.x=T.MathUtils.clamp(x,-.98,.98)
   f.aim.y=T.MathUtils.clamp(y,-.96,.96)
 }
 function press(code){
   if(selecting){
     if(['Escape','KeyM','KeyX'].includes(code))closePicker()
     else if(code==='Enter'||code==='Space')confirm()
     else if(['Digit1','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(code))id('airUnit07').focus?.()
     return
   }
   if(arrival){
     if(code==='KeyX'||code==='Escape'){finishCall('已取消召回');return}
     if(code==='KeyI'||code==='KeyF')return
   }
   if(!f&&!paused&&code==='KeyI'){choose();return}
   if(!f&&code==='KeyF'){board();return}
   if(!f&&!walking)return
   if(code==='Escape'||code==='KeyM'){
     paused=!paused
     id('airPause').hidden=!paused
     resetInput();sound.mute(paused||muted())
   }else if(walking){
     if(paused)return
     if(code==='KeyE'){
       const portal=walkPortal()
       if(portal){
         const {x,y,z}=state.player
         district.connectivity.transfer(portal.id,{player:{x,y,z},groundStart})
       }
       return
     }
     if(keys.has(code))down.add(code)
     if(code==='KeyV')state.view=(state.view+1)%3
     if(code==='KeyX')returnGround()
   }else if(code==='KeyX')exit()
   else if(!paused){
     if((code==='Fire'||code==='KeyJ')&&(f.phase==='cruise'||f.phase==='water')){
       down.add(code)
       down.add('AirTap')
     }
     if(code==='KeyF'){
       f.dive=!f.dive
       aim(0,f.dive?0:-.27)
     }
     if(code==='Space'&&f.phase==='water')goAround(f)
     if(keys.has(code)){
       if(['KeyA','KeyD','KeyW','KeyS','Space','KeyC'].includes(code))f.guide=false
       down.add(code)
     }
     if(code==='KeyE'){
       if(f.phase==='water'){notice('已涉水 · 空格上升起飞');return}
       if(f.local){goAround(f);return}
       const pad=sites.request(f)
       if(pad.reason){notice(pad.reason);return}
       resetInput()
       f.noticeUntil=0
       landHere(f,pad)
     }
     if(code==='KeyQ'){
       if(f.local){goAround(f);return}
       f.guide=!f.guide
       if(f.guide)for(const k of ['KeyA','KeyD','KeyW','KeyS','Space','KeyC'])down.delete(k)
     }
     if(code==='KeyR'){
       f.inbound=!f.inbound
       retarget(f,f.inbound?freePier()||dock:spawn('arrival'))
     }
     if(code==='KeyV'){f.dive=false;f.view=(f.view+1)%3}
     if(code==='KeyH')id('airHud').hidden=!id('airHud').hidden
   }
 }
 function paint(seconds,focus=f,dt=seconds){
   const u=city.uniforms
   u.time.value=state.time+focus.time
   // Scale the existing wake and spray for the lower top speed afloat.
   pipeline.update(focus.phase==='water'?{...focus,speed:focus.speed*3.25}:focus,state.climate.sky)
   terrain.update(focus)
   exteriors.update(focus,offshore.root)
   ocean.update(focus)
   const {chunkSize,prefetchRadius}=district.config
   if(district.streamer.loaded.size||probe.inDistrict(focus.x,focus.z,chunkSize*prefetchRadius))
     district.update(focus,dt)
   if(f){
     rig.update(f)
     if(embarking&&!embarking.advance(dt,rig.node))embarking=null
     follow(camera,f,camera.aspect)
   }
   camera.updateMatrixWorld()
   if(f){
     f.hit=cannon.update(f,camera,!embarking&&(down.has('Fire')||down.has('KeyJ')||down.has('AirTap')))
     down.delete('AirTap')
   }
   offshore.prepare(camera)
   pipeline.draw(seconds)
 }
 function tileReady(point){
   const {x,z}=district.connectivity.toLocal(point)
   const tile=district.terrain.chunkAt(x,z)
   return !!tile&&district.streamer.loaded.has(tile.id)
 }
 function frame(dt,seconds){
   if(paused)return
   if(selecting){onFoot(dt);return}
   if(walking){
     const focus=walker.frame(parked,dt)
     offshore.update(focus,null,city.performanceStats.budget.streamMs,false)
     probe.sync()
     onFoot(dt)
     boardHint()
     paint(seconds,focus,dt)
     return
   }
   cooldown=Math.max(0,cooldown-dt)
   const local=f.local
   let destination=local
   if(!local&&f.guide&&f.distance<37){
     destination=f.inbound?freePier(true):sites.guided(landing(world,contacts,'arrival'))
     if(destination)Object.assign(f.goal,{x:destination.x,y:destination.y,z:destination.z})
   }
   // Keep both the visible cells and the exit alive. A parked vehicle can
   // change the destination right up until the final ground handover.
   const synced=offshore.update(f,destination?.exit||local||f.goal,city.performanceStats.budget.streamMs,false)&&
     (local?.kind!=='santorini'||tileReady(local)&&tileReady(local.exit))
   probe.sync()
   const ready=!!destination&&synced&&(!local||sites.valid(local))
   if(Math.abs(joy.x)+Math.abs(joy.y)>.1)f.guide=false
   const input={throttle:held('KeyW')-held('KeyS')+(Math.abs(joy.y)>.05?joy.y:0),
     turn:held('KeyD')-held('KeyA')+(Math.abs(joy.x)>.05?joy.x:0),
     lift:held('Space')-held('KeyC'),boost:down.has('ShiftLeft')||down.has('ShiftRight'),guide:f.guide}
   const n=Math.max(1,Math.ceil(dt*90))
   f.wait=f.phase==='approach'&&!ready?(f.wait||0)+dt:0
   if(f.wait>8){
     goAround(f)
     notice('落点持续占用或未就绪 · 已复飞')
   }else if(local&&!synced&&!f.progress&&!input.throttle&&!input.turn&&!input.lift&&!input.boost){
     f.time+=dt
     notice('正在准备落点')
   }else{
     for(let i=0;i<n;i++)stepFlight(f,input,dt/n,ready)
     if(local&&!f.local&&f.phase!=='water')notice(ready?'手动复飞':'落点失效 · 自动复飞')
   }
   if(f.phase==='cruise'&&!(f.nextSample>f.time)){
     f.preview=sites.request(f)
     f.nextSample=f.time+.18
   }
   aim(f.aim.x+dt*(held('ArrowRight')-held('ArrowLeft')),f.aim.y+dt*(held('ArrowUp')-held('ArrowDown')))
   paint(seconds,f,dt)
   instruments(f,ready,probe.inDistrict(f.x,f.z))
   sound.thrust(f.speed/78,f.boost)
   if(f.phase==='landed')exit(destination)
 }
 id('airClose').onclick=closePicker
 id('airUnit07').onclick=()=>id('airCall').focus?.()
 id('airCall').onclick=confirm
 id('airContinue').onclick=()=>press('KeyM')
 id('airExit').onclick=()=>walking?returnGround():exit()
 const route={board,press,aim,exit,clear,boardHint,choose,onFoot,
   get selecting(){return selecting},get arriving(){return !!arrival},get walking(){return walking},get parked(){return parked},
   get current(){return f},get backend(){return pipeline?.backend},
   frame(dt,seconds){
     try{frame(dt,seconds)}catch(error){if(walking)returnGround();else exit();console.error(error)}
   }}
 if(CHECK_GAME){
   route.paint=paint
   Object.defineProperty(route,'root',{get:()=>root})
 }
 return route
}
