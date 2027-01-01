import {firstGrip} from './assets/vehicles-weapons/weapons.js'
import {airRoute} from './air/index.js'
import {createMapPipeline} from './air/pipeline/index.js'
import {clearRecoil} from './fireControl.js'
import {resetDrive} from './streetDrive.js'
import {portalDwell} from './frameBudget.js'
import {festival} from './lanterns.js'
import {festivalView} from './lanternView.js'
import {nightGames} from './matchUI.js'
import {islandFauna} from './islandFauna.js'
import {islandDemoKey,islandCamera} from './islandCameras.js'
import {createIslandView} from './islandView.js'
import {island,bridgeEnd,spawn,portalAt,landing,shopNear,games,islandName} from './island.js'
import {carryRod,tuckWeapon} from './gearClearance.js'
import {BOW,ROD,LIGHT,CLUB,MACHETE,wheelStep,allowed,slotFor,drawDrop,bowPower} from './equipment.js'
import {createJournal} from './journal.js'
import {createDialogue} from './dialogue.js'
import {journalView} from './journalView.js'
import {stickInput,captureTouch} from './pad.js'
import {accessRoute,startBoarding,advanceBoarding,finishBoarding} from './boarding.js'
import {inventory} from './inventory.js'
import {advanceGlass,atWindow,jumpOut,fallStep} from './seaWindow.js'
import {homeWalk,onFlight,stairPose,deckHeight,treadHeight,stair} from './armory.js'
import {entry} from './homeLayout.js'
import {homeX,homeZ,front,homeSaved,residence,dawn,jumpLimit} from './residence.js'
import {createClimate} from './climate.js'
import {weatherControls} from './weatherControls.js'
import {setupTrading} from './trading.js'
import {faceTravel} from './gait.js'
import * as T from 'three'
import {buildCity} from './city.js'
import {makeActor,weapons,setCrowdSkinPool} from './actors.js'
import {loadHeroSkin,firstPersonArm} from './heroSkin.js'
import {loadCrowdSkinPool} from './crowdSkin.js'
import {makeSound,makeShadow,decorate} from './atmosphere.js'
import {initWorld,clamp,damp,distance,cos,sin,abs,hypot,PI,height} from './world.js'
import {createHUD,id} from './hud.js'
import {tumble} from './crowd.js'
import {createContacts} from './contacts.js'
import {speechView} from './speech.js'
import {socialLife} from './social.js'
import {initAction} from './action.js'
import {skateboard} from './skate.js'
import {createLook} from './mouse.js'
import {spawnStories} from './stories.js'
import {createWildlife} from './wildlife.js'
import {wildlifeView} from './wildMesh.js'
import {warmBatches,entranceWarmup} from './frameWork.js'
import {createLoot} from './loot.js'
import {onKenneyWeaponsReady} from './weapons_kit.js'
import {createEcology} from './ecology.js'
import {createPatrol} from './patrol.js'
import {createWeather} from './weather.js'
import {createHarbor} from './harbor.js'
import {television} from './television.js'
import {inPort,onCoast,offsetX,offsetZ,sheds,homeBay} from './portGround.js'
import {createFishing} from './fishing.js'
import {guide,road} from './crossing.js'
import {sprintIntent,clearFurnitureView,clipCameraArm,response,stepJump,cameraJolt,joltRotation} from './handFeel.js'
async function start(){
 const stage=id('stage')
 const city=await buildCity(stage)
 const graphics=createMapPipeline(city)
 addEventListener('pagehide',event=>{
   if(!event.persisted)graphics.dispose()
 })
 const {camera,scene,uniforms}=city
 camera.rotation.order='YXZ'
 const hero=makeActor()
 hero.skin=await loadHeroSkin(hero,id('heroModel'),id('heroAnimations'),null,id('crowdModels'))
 // Decode the shared low-model pool once before any crowd, story or patrol
 // actor is created. An empty tag keeps the legacy export fully compatible.
 const crowdSkin=await loadCrowdSkinPool(id('crowdModels'),hero.skin.animationClips)
 setCrowdSkinPool(crowdSkin)
 const world=initWorld(city,city.compact?6:9)
 const drawIslandLife=islandFauna(city.scene,world.people,world.blocked,city.compact,makeShadow)
 const offshore=createIslandView(city)
 city.batchCrowd(world.people)
 const approach=[]
 const showHarbor=await createHarbor(city,world,approach)
 const effects=decorate(city)
 const shadow=makeShadow(scene,1.21,1.46)
 const player=hero.root.position
 player.deck=false
 world.walk=homeWalk(world.walk,homeX,homeZ)
 scene.add(hero.root,camera)
 city.lighting.track(hero.root,world,hero.skin)
 const softbox=new T.PointLight(0xffe4c7,0,3.6,2)
 softbox.position.set(-.84,.64,-.71)
 camera.add(softbox)
 const hands=new T.Group()
 let lateGun
 const fpGuns=hero.guns.map(gun=>gun.clone())
 onKenneyWeaponsReady((idx,holder)=>{
   if(!fpGuns[idx])return
   fpGuns[idx].clear()
   for(const ch of holder.children)fpGuns[idx].add(ch.clone())
   lateGun?.(holder)
 })
 const firstArm=firstPersonArm(hero)
 const supportArm=firstArm.clone()
 supportArm.scale.x=-1
 supportArm.visible=false
 hands.add(...fpGuns,firstArm,supportArm)
 camera.add(hands)
 player.set(homeX+entry.x,homeBay.y+.012,homeZ+entry.z)
 player.a=entry.yaw
 const sound=makeSound({sheltered:p=>weather.sheltered(p)})
 const atHome=homeSaved()
 const query=new URLSearchParams(location.search)
 const shopDemo=Number(query.get('shoptest')),stallDemo=Number(query.get('stalltest'))
 const voiceDemo=query.get('voicetest')
 const detailDemo=query.get('detailtest')
 const finalDemo=query.get('finaltest')==='1'&&query.get('tvtest')!=='1'
 const rainDemo=query.get('audit9')==='1'
 const catalogDemo=query.get('catalogtest')==='1'
 // Stage-6 screenshot hook. It uses the real first storefront and the same
 // prompt path as ?shoptest, so the catalog can be inspected without a mock.
 let counter=world.doors[shopDemo-1]||world.stalls[stallDemo-1]||(catalogDemo?world.doors[0]:null)
 const islandDemo=islandDemoKey(query)
 const woodsDemo=query.get('wildtest')
 const climate=createClimate(finalDemo?{startHour:20,previewWeather:'clear'}:rainDemo?{startHour:19,previewWeather:'rain'}:counter||voiceDemo||detailDemo?{startHour:19}:islandDemo?{startHour:islandDemo==='night'?21:10}:woodsDemo==='1'?{startHour:9}:woodsDemo==='night'?{startHour:21}:atHome?{startHour:dawn}:{})
 const trade=setupTrading(world)
 const state={
  sensitivity:1,time:0,yaw:0,pitch:.045,view:0,ride:null,player,aim:false,gun:0,
  ammo:weapons.map(w=>w.capacity),arrows:12,arrowCapacity:24,kick:0,reload:0,hitUntil:0,hits:0,targets:[],
  stamina:100,meleeCombo:0,meleeLastAt:-Infinity,meleeSwing:0,equipLockUntil:0,switchCooldown:true,
  cameraKick:0,cameraKickSide:0,
  tasted:new Set(),money:108,night:true,hp:100,down:0,shock:0,immune:0,sprint:1,
  modal:false,muted:false,seat:null,buffs:{refresh:0,focus:0,warmth:0},
  armor:1,skateJumps:0,skateBoost:1,coinsCollected:0,stories:{},coins:[],
  climate,weather:climate.mode,heat:0,heatScore:0
 }
 state.pack=inventory(state,weapons)
 addEventListener('pagehide',state.pack.save)
 state.journal=createJournal(world,state)
 state.festival=festival(world,state,games.find(q=>q.id==="photo"))
 spawnStories(scene,world.people,state)
 const weather=createWeather(scene,uniforms,sheds,offsetX,offsetZ)
 const ecology=createEcology(scene,world,state,sound,city.compact)
 state.ecology=ecology
 const hud=createHUD(world,state)
 const loot=createLoot(scene,state,hud,sound,world)
 const wildlife=state.wildlife=createWildlife(world,state,hud,sound,height)
 const drawWildlife=wildlifeView(scene,state,wildlife.animals,height,city.compact)
 const board=skateboard(scene,world,sound)
 const look=createLook(state)
 const slider=id('lookSpeed')
 function setSensitivity(){
   state.sensitivity=slider.valueAsNumber
   id('lookValue').textContent=state.sensitivity.toFixed(2)+'×'
   try{localStorage.setItem('jl.look',slider.value)}catch{}
 }
 try{slider.value=localStorage.getItem('jl.look')||'1'}catch{}
 slider.oninput=setSensitivity
 setSensitivity()
 const action=initAction(city,world,state,hero,hud,sound,firstArm,fpGuns)
 // The offscreen pass also prepares materials. If it is unavailable, include
 // the hidden batches in the ordinary compile-only pass.
 const ready=warmBatches(city,[...drawWildlife.batches,...approach,...drawIslandLife.batches,...world.walkers.meshes,world.commuters.cars[0].driver.body])
 approach.length=0
 const primeStreet=entranceWarmup(city)
 state.shotPrewarm=ready?action.prewarm():action.prewarm(...drawWildlife.batches)
 lateGun=action.warmGear
 const patrol=createPatrol(scene,world,state,hud,sound,action)
 state.patrol=patrol
 const contacts=state.contacts=createContacts(world,state,sound)
 state.dialogue=createDialogue(state,world,sound,{x:homeX,z:homeZ})
 const showSpeech=speechView(state,camera)
 let arrowPower=0
 const down=new Set(),joy={x:0,y:0}
 const held=k=>down.has(k)?1:0
 let paused=false,wheel=false,muted=false,aim=false,fire=false,selected=0,lockBack=false
 let vx=0,vz=0,jump=0,vy=0,phase=0,step=0,menuLock=false,prevTime=null
 const jumpState={buffer:0,coyote:0}
 let landingSoundAt=-Infinity,cameraDistance=0
 let nearestVehicle,nearestStall,drag=null,shotQueued=false
 let gaitCapture=null,transfer=null,firstIslandFrame=false
 let cameraBlend=0
 const transitionOrigin=new T.Vector3()
 const anchor=new T.Vector3(),arm=new T.Vector3(),trial=new T.Vector3()
 function clipArm(v,radius){
   return clipCameraArm(anchor,v,(x,z,r,y)=>world.wall(x,z,r,y),radius,.33)
 }
 let portraitReturn
 function clearLook(){
   look.clear()
   mouse=drag=null
 }
 function exitPortrait(){
   if(!state.portrait)return
   clearLook()
   state.portrait=false
   if(portraitReturn)Object.assign(state,portraitReturn)
   portraitReturn=null
 }
 function travelView(){
   clearLook()
   state.clearUse()
   action.stow()
   state.aim=false
   state.kick=state.footSpeed=0
   state.yaw=player.a
   state.pitch=state.ride?(state.ride.skate?.12:.13):.045
   if(state.view===1)state.view=0
 }
 function softenTransition(){
   transitionOrigin.copy(camera.position)
   cameraBlend=1
   cameraDistance=0
 }
 let padPointer=null
 const heldButtons=new Map(),owners=new Map()
 const owned=code=>code==='Fire'||code==='Aim'||code==='KeyE'||code==='Space'
 // Holstering can also come from dancing, eating, mounting or a takedown.
 state.clearUse=()=>{
   state.ads=false
   clearRecoil(state)
   aim=fire=shotQueued=false
   state.drawAt=null
   down.delete('Fire');down.delete('Aim')
   owners.delete('Fire');owners.delete('Aim')
 }
 const movement=new Set(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight'])
 function resetInput(keepMovement=false){
   owners.clear()
   heldButtons.clear()
   padPointer=null
   clearLook()
   joy.x=joy.y=0
   state.drawAt=null
   state.sprinting=false
   jumpState.buffer=0
   if(keepMovement){
     for(const key of down)if(!movement.has(key))down.delete(key)
   }else down.clear()
   state.ads=state.aim=false
   state.dialogue.aimed(null)
   aim=fire=shotQueued=false
   id('stick').style.transform=''
 }
 function menu(on){
   if(wheel)toggleWheel(false,false,false)
   mouse=null
   paused=on
   resetInput()
   if(on){
     menuLock=!!document.pointerLockElement
     if(menuLock)document.exitPointerLock()
   }else if(menuLock){menuLock=false;lock()}
   hud.menu(on)
   if(on){fishing.inventory();showJournal();showFestival()}
   sound.mute(on||muted)
 }
 function reset(){
   air.clear()
   transfer=null
   state.dialogue.reset()
   sound.reset()
   fishing.stop()
   cameraBlend=0
   board.hide()
   loot.clear()
   state.damageUntil=state.hitUntil=0
   action.stow()
   action.clearArrows()
   wildlife.reset()
   patrol.reset()
   finishBoarding(state)
   world.resetVehicles()
   social.reset()
   contacts.reset()
   ecology.reset()
   state.ride=null
   state.kick=state.reload=state.footSpeed=state.meleeSwing=0
   state.sprinting=state.exhausted=false
   state.stamina=100
   state.yaw=0;state.pitch=.045;state.view=0;state.portrait=false;state.dancing=false
   jumpState.buffer=jumpState.coyote=0
   cameraDistance=0
   state.leap=null
   player.deck=false
   player.set(-.43,.02,50)
   player.a=0
   vx=vz=jump=vy=0
   hud.toast('')
   menu(false)
 }
 id('resume').onclick=()=>menu(false)
 id('reset').onclick=reset
 const qualityButton=id('quality')
 function showQuality(profile){
   qualityButton.textContent='画质 · '+profile.label
 }
 showQuality(graphics.profile)
 qualityButton.onclick=()=>showQuality(graphics.cycle())
 const {setWeather,cycleWeather,showWeather}=weatherControls(state,id,hud)
 function advanceSky(seconds){
   climate.advance(seconds)
   if(state.weather!==climate.mode)showWeather()
   const sky=climate.sky
   state.night=sky.night>=.5
   state.raining=sky.rain>.14
   trade(sky.hour)
   city.applySky(sky)
 }
 advanceSky(0)
 let bgm=true
 try{bgm=localStorage.getItem('jl.bgm')!=='off'}catch{}
 function musicSetting(){
   sound.music(bgm)
   id('bgm').textContent='氛围音乐 · '+(bgm?'开':'关')
   id('bgm').setAttribute('aria-pressed',String(bgm))
 }
 musicSetting()
 id('bgm').onclick=()=>{
   bgm=!bgm
   musicSetting()
   try{localStorage.setItem('jl.bgm',bgm?'on':'off')}catch{}
 }
 const speechButton=id('voiceToggle'),level=id('voiceLevel')
 let voices=true
 try{
   voices=localStorage.getItem('jl.voice')!=='off'
   level.value=localStorage.getItem('jl.voiceLevel')??'85'
 }catch{level.value='85'}
 function setVoice(){
   sound.speechVolume(voices?level.valueAsNumber/100:0)
   speechButton.textContent='对白语音 · '+(voices?'开':'关')
   speechButton.setAttribute('aria-pressed',String(voices))
   id('voiceValue').textContent=level.value+'%'
   try{
     localStorage.setItem('jl.voice',voices?'on':'off')
     localStorage.setItem('jl.voiceLevel',level.value)
   }catch{}
 }
 setVoice()
 speechButton.onclick=()=>{voices=!voices;setVoice()}
 level.oninput=setVoice
 id('audio').onclick=()=>{
   state.muted=muted=!muted
   id('audio').textContent=muted?'声音 · 关':'声音 · 开'
 }
 id('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
 let shoreAction=false
 function nearby(){
   shoreAction=false
   nearestVehicle=null
   nearestStall=null
   if(player.deck)return home.prompt()||''
   let best=2.59
   for(const v of world.vehicles){
     const d=distance(player,v)-(v.car?.76:!v.model?.62:0)
     if(d<best&&(!v.model||world.clear(player,v))){
       nearestVehicle=v
       best=d
     }
   }
   const commuter=!state.ride&&!state.inside&&world.commuters.closest(player)
   if(commuter&&distance(player,commuter)-.76<best&&world.clear(player,commuter))nearestVehicle=commuter
   const parkedRange=best
   best=2.34
   for(const s of world.stalls){
     const d=distance(player,s)
     if(d<best){nearestStall=s;best=d}
   }
   if(!state.ride&&player.z>=bridgeEnd)nearestStall=shopNear(player,state.yaw,world.clear)
   const offer=social.nearby(nearestStall)
   if(state.down||state.boarding||jump||vy)return ''
   if(state.seat)return offer
   if(state.fishing)return ''
   const portal=portalAt(player)
   if(commuter&&nearestVehicle===commuter){
     // Keep the independent E action at the fishing rail or bridge gate.
     shoreAction=!portal&&!offer&&!!fishing.near()
     const extra=portal?'快速通行':shoreAction?'海钓':null
     return 'F接手驾驶 · '+commuter.label+(extra?'　E '+extra:'')
   }
   if(portal&&!state.ride?.skate)return 'E快速通行 · '+(portal.id==='island'?'前往西礁岛':'返回丰城港')
   const furnishing=home.prompt()
   if(furnishing)return furnishing
   const site=!offer&&fishing.near()
   shoreAction=!!site
   if(site)return 'E'+site.name+(state.gun===ROD?' · 海钓 · 按住蓄力，松开抛竿':' · 装备钓竿海钓')
   const coastal=onCoast(player.x,player.z)
   if(offer&&coastal)return offer
   const loan=!state.ride&&!state.inside&&world.borrowable(player,3.3)
   if(coastal&&!loan){
     if(!state.ride&&nearestVehicle)return 'F上车　·　'+(nearestVehicle.label||'骑电动车')
     if(state.ride)return ''
     const sight=wildlife.prompt()
     if(sight)return sight
     if(islandName(player))return player.z>=bridgeEnd?'西礁岛 · 靠近店门选购，海边可钓鱼':(hud.touch?'靠护栏候车 · 车停后点上车':'靠护栏候车 · 车停后按 F 接手')
     if(inPort(player.x))return 'P返街导航　·　0 装备钓竿'
     return player.x<10?'左转前往丰城港　·　沿海滨路直行':'P港口导航　·　0 装备钓竿'
   }
   if(loan&&(parkedRange>1.35||distance(player,loan)<parkedRange)){
     nearestVehicle=loan
     return 'F借骑路人的电动车'+(offer?'　·　'+offer[0]+' '+offer.slice(1):'')
   }
   if(offer)return offer
   if(player.z< -191)return 'M前方为街区边界 · 选择返程路线'
   if(player.z>56&&!nearestVehicle)return '出街口左转，沿海滨路前往丰城港'
   if(state.ride)return ''
   if(nearestStall)return 'E'+nearestStall.name+' · 选购'
   if(nearestVehicle)return 'F'+(nearestVehicle.label?('驾驶'+nearestVehicle.label):nearestVehicle.car?'驾驶电动汽车':nearestVehicle.model?'骑上电动车':'推出并骑上电动车')
   return ''
 }
 function toggleBoard(){
   if(state.seat){social.standUp();if(state.seat)return}
   const riding=state.ride
   if(riding&&!riding.skate){hud.toast(hud.touch?'请先点下车':'请先按 F 下车');return}
   if(riding){
     if(riding.lift>0||riding.vy){hud.toast(hud.touch?'落地后点收板':'落地后按 K 收板');return}
     board.hide()
     state.ride=null
     player.y=height(player.x,player.z)
     hud.toast('已收好滑板')
   }else{
     if(jump||vy||state.inside||!board.place(player,state.yaw)){hud.toast(hud.touch?'到街边空地站稳，再点滑板':'到街边空地站稳，再按 K 取板');return}
     if(weapons[state.gun].fixed)action.equip(0)
     state.ride=board.v
     state.journal.ride(board.v)
     player.a=board.v.a
     state.view=state.reload=0
     hud.toast(hud.touch?'摇杆蹬地和转向 · 向下刹车 · 点跳跃腾空':'W 蹬地　S 刹车　A/D 转向　空格 跳跃　Tab 装备　K 收板')
   }
   state.portrait=state.dancing=false
   travelView()
   vx=vz=jump=vy=0
   sound.note(310,95,.12,.15,'noise')
   softenTransition()
 }
 function changeRide(){
   if(state.boarding)return
   if(state.seat){social.standUp();if(state.seat)return}
   if(state.ride?.skate){toggleBoard();return}
   const v=state.ride
   if(v){
     const pos=world.exit(v,contacts.free)
     if(!pos){hud.toast('两侧空间不足，挪动车辆后再试');return}
     v.speed=0
     state.ride=null
     const route=v.car&&accessRoute(v,pos,world.blocked)
     // A wedged car can still be left at a verified safe point without
     // swinging a door through a wall.
     if(route||!v.car)startBoarding(state,v,pos,false,route,world.blocked)
     player.set(pos.x,height(pos.x,pos.z),pos.z)
     player.a=v.a
     hud.toast('已下车')
   }else{
     nearby()
     if(state.inside){social.key('KeyF',nearestStall);return}
     if(!nearestVehicle&&islandName(player)&&player.z<bridgeEnd){
       hud.toast(hud.touch?'靠近护栏，等同侧车减速后点上车':'靠近护栏，等同侧车减速后按 F')
       return
     }
     if(!nearestVehicle){hud.toast(hud.touch?'靠近车辆后点上车':inPort(player.x)?'靠近车辆后按 F':'靠近电动车按 F　·　P 港口导航');return}
     const loan=world.couriers.some(c=>c.bike===nearestVehicle&&!c.borrowed)
     const route=nearestVehicle.car&&accessRoute(nearestVehicle,player,world.blocked)
     if(nearestVehicle.car&&!route){hud.toast(nearestVehicle.commuter?'通往驾驶门的路被挡住了，等车流通过':'这侧车门被挡住了，请换一侧上车');return}
     const transferSeat=nearestVehicle.commuter&&!nearestVehicle.borrowed
     if(!world.mount(nearestVehicle,contacts.free,player)){hud.toast('车辆前方被挡住了');return}
     if(!allowed(state.gun,nearestVehicle))action.equip(0)
     const r=state.ride=nearestVehicle
     state.journal.ride(r)
     startBoarding(state,r,player,true,route,world.blocked)
     player.set(r.x,height(r.x,r.z),r.z)
     player.a=state.yaw=r.a
     state.reload=0
     hud.toast(transferSeat?'司机让到副驾 · '+(hud.touch?'摇杆驾驶，点下车离开':'W 加速 · S 刹车 · F 下车'):hud.touch?(loan?'已借到电动车':r.label||'已上车')+' · 摇杆驾驶 · 向下刹车或倒车':loan?'已借到电动车　·　W 加速　A / D 转向　F 下车':(r.label?('已进入'+r.label+'　·　'):'')+'W 加速 · S 刹车或倒车 · A / D 转向')
   }
   softenTransition()
   travelView()
   vx=vz=jump=vy=0
   sound.note(690,940,.17,.17)
 }
 let returning=false,mouse=null,lockFailed=false
 document.addEventListener('pointerlockerror',()=>{lockFailed=true;hud.toast('直接移动鼠标转向，左键攻击')})
 function lock(){
   if(document.pointerLockElement||!stage.requestPointerLock)return
   try{stage.requestPointerLock()?.catch(()=>{lockFailed=true})}catch{lockFailed=true}
 }
 function modal(open){
   if(state.modal===open)return
   if(open)state.dialogue.stop()
   state.modal=open
   sound.panel(open)
   document.body.classList.toggle('interacting',open)
   resetInput();mouse=null
   if(open){
     returning=!!document.pointerLockElement
     if(returning)document.exitPointerLock()
   }else if(returning)lock()
 }
 function move(x,z,a){
   clearLook()
   action.stow()
   state.leap=null
   player.deck=false
   player.set(x,height(x,z),z)
   player.a=state.yaw=a
   state.pitch=.045
   vx=vz=jump=vy=cameraBlend=0
 }
 // Both ends use the same clearance and streaming contract, even if the
 // player parks on a spawn and then comes back with a different car.
 function requestTransfer(portal){
   const v=state.ride
   if(v?.skate||state.seat||state.down||state.boarding||jump||vy)return
   transfer=spawn(portal.to)
   resetInput()
   if(v){v.speed=v.steer=0;resetDrive(v)}
   hud.toast(hud.touch?'正在准备落点 · 点互动取消':'正在准备落点 · E 或 Esc 取消')
 }
 const linger=portalDwell()
 let crossingHold=0
 function stream(seconds){
   const preview=linger(player,portalAt(player),seconds)
   const target=transfer||(firstIslandFrame?player:preview?spawn(preview):null)
   const budget=city.performanceStats.budget
   const committing=!!(transfer||firstIslandFrame)
   const ready=offshore.update(player,target,committing?3.5:budget.streamMs,committing)
   const s=offshore.stats
   if(s.held||s.built||s.retired||s.work||s.swaps||committing)crossingHold=3
   else if(crossingHold)crossingHold--
   if(firstIslandFrame&&ready)firstIslandFrame=false
   if(!transfer||!ready)return
   const id=transfer.id,v=state.ride
   transfer=null
   const dest=landing(world,contacts,id,v)
   if(!dest){hud.toast('落点被占用，请稍后再试');return}
   if(v){
     Object.assign(v,dest,{speed:0,steer:0})
     v.model.turn?.(0)
     if(v.model.steering)v.model.steering.rotation.y=0
   }
   move(dest.x,dest.z,dest.a)
   if(v)state.pitch=.13
   state.portrait=state.dancing=false
   offshore.show(player)
   hud.toast(id==='arrival'?'西礁岛 · 前方路口右转去杜瓦尔街':'丰城港 · 沿桥头直行下桥')
 }
 const fishing=await createFishing({scene,camera,hero,state,world,sound,hud,resetInput})
 const showJournal=state.refreshJournal=journalView(world,state,fishing.bag,hud)
 function cast(code){
   if(jump||vy||state.boarding){hud.toast('站稳后再抛竿');return}
   fishing.start(code)
   if(!state.fishing)return
   // Preserve the initiating pointer until release, even when the HUD changes.
   vx=vz=cameraBlend=0
   clearLook()
   aim=fire=shotQueued=false
   down.clear();down.add(code)
 }
 id('fishTrip').onclick=()=>{menu(false);press('KeyY');release('KeyY')}
 const tv=television({state,world,camera,sound,bay:homeBay,X:homeX,Z:homeZ,stage,move,hud,fishing,
   resetInput(){resetInput();vx=vz=jump=vy=cameraBlend=0},
   stride(dt,travel){
     phase+=hero.skin.stride(dt,travel)
     if(Math.floor(phase/PI)!==step){
       step=Math.floor(phase/PI)
       sound.foot(player,climate.sky)
     }
   }
 })
 tv.visibility(!document.hidden)
 const home=residence({state,world,watch:tv.watch,sound,move,hud,resetInput,advanceSky,shade:id('sleepShade')})
 home.arrive()
 id('toHome').onclick=()=>{menu(false);hud.navigate(['回家 · 恶搞之家',front,homeX,true])}
 id('portDrive').onclick=()=>{menu(false);guide(player,hud)}
 const social=state.social=socialLife(world,state,hero,hud,sound,modal,move,action,camera,scene,loot,()=>{press('KeyJ');release('KeyJ')})
 const air=airRoute({city,world,offshore,contacts,state,sound,height,resetInput,move,hud,down,joy,hero,look,stow:action.stow,
   popBalloon:action.popBalloon,muted:()=>muted,holdGround(){firstIslandFrame=true},
   enterMap:({target})=>requestTransfer({to:target})})
 function summonMecha(){
   if(state.ride||state.seat||state.down||state.leap||state.inside||state.fishing||state.boarding||jump||vy||transfer||firstIslandFrame){
     hud.toast('请先在室外站稳，结束当前互动')
     return
   }
   air.choose()
 }
 id('flightTrip').onclick=()=>{menuLock=false;menu(false);sound.wake();summonMecha()}
 const matches=nightGames({city,modal,state,sound,hud,query,move,menu,
   canPlay:()=>!air.current&&!air.walking&&!air.selecting&&!air.arriving&&!state.modal&&!paused&&!wheel&&!state.sleep&&!state.fishing&&!state.watching&&
     !state.ride&&!state.boarding&&!state.down&&!state.seat&&!transfer&&!jump&&!vy})
 const showFestival=festivalView(world,state,hud,matches,sound)
 document.addEventListener('pointerlockchange',()=>{
   look.clear();mouse=null
   if(document.pointerLockElement&&(paused||state.modal||state.watching&&state.watching.phase!=='rising'))document.exitPointerLock()
   else if(document.pointerLockElement)lockFailed=false
   else if(state.fishing&&!wheel&&owners.get('Fire')==='mouse'){
     release('Fire',true,'mouse')
   }
   if(!state.fishing&&owners.get('Fire')==='mouse')release('Fire',true,'mouse')
   if(owners.get('Aim')==='mouse')release('Aim',true,'mouse')
   state.dialogue.aimed(null)
 })
 function horn(){
   if(!state.ride||state.ride.skate)return
   if(state.ride.special){
     state.ride.siren=!state.ride.siren
     hud.toast(state.ride.siren?'已开启警笛爆闪':'已关闭警笛爆闪')
     sound.note(state.ride.siren?780:520,state.ride.siren?1040:380,.24,.2,'triangle')
     return
   }
   const f=state.ride.hornFreq||405
   sound.note(f,f-7,.31,.21,'square')
   sound.note(f*1.165,f*1.145,.35,.18,'triangle')
   for(const p of world.people)if(!p.offDuty&&distance(p,player)<8&&!p.storyId)p.fear=1.6
 }
 // All slot input, including touch and fishing, commits through this guard.
 function chooseSlot(k){
   if(state.down||state.seat||state.boarding)return
   if(!state.pack.has(k)){
     const notify=state.fishing?fishing.announce:hud.toast
     notify(weapons[k].name+'未携带　·　请到家中二楼武器库取用')
     return
   }
   if(!allowed(k,state.ride)){hud.toast('请先下车或收板');return}
   if(k===state.gun)return
   if(state.fishing)fishing.stop()
   state.showBelt=false
   exitPortrait()
   state.dancing=false
   action.equip(k)
 }
 hud.bindSlots(code=>{sound.wake();press(code);release(code)})
 function toggleWheel(open,relock=true,commit=true){
   if(paused)return
   wheel=open
   sound.panel(open)
   id('wheel').hidden=!open
   if(open){
    selected=state.gun
    hud.select(selected)
    lockBack=!!document.pointerLockElement
    if(lockBack)document.exitPointerLock()
    // Preview is reversible. Keep the physical hold if no selection is made.
    if(!state.fishing)resetInput(true)
   }else{
    if(commit)chooseSlot(selected)
    if(lockBack&&relock)lock()
    if(!relock)lockBack=false
   }
 }
 function press(code,source='keys'){
   if(air.selecting||air.arriving&&!paused&&!state.modal&&!wheel&&!state.fishing&&['KeyI','KeyX','Escape'].includes(code)){air.press(code);return}
   if(air.current||air.walking){air.press(code);return}
   if(transfer){
     if(code==='Escape'||code==='KeyM'||code==='KeyE'){
       transfer=null
       hud.toast('已取消快速通行')
     }
     return
   }
   if(state.watching){tv.command(code);return}
   if(state.sleep)return
   if(state.modal){social.hotkey(code);return}
   const slot=slotFor(code)
   if(wheel){
     if(code==='Escape'||code==='KeyM')toggleWheel(false,true,false)
     else if(slot>=0)hud.select(selected=slot)
     else if(movement.has(code)&&!state.fishing)down.add(code)
     return
   }
   if(state.fishing&&(code==='KeyB'||code==='KeyM'))fishing.stop()
   if(code==='KeyM'||code==='Escape'&&!state.fishing){menu(!paused);return}
   if(paused||state.down||state.leap)return
   if(code==='KeyI'){summonMecha();return}
   if(code==='KeyU'){matches.open();return}
   if(state.boarding&&['Fire','Aim','KeyB','KeyR','KeyQ','KeyT'].includes(code))return
   if(code==='Tab'){if(!state.seat&&!state.boarding)toggleWheel(true);return}
   if(slot>=0||code==='Next'||code==='Prev'){
     chooseSlot(slot>=0?slot:state.pack.next(code==='Prev'?-1:1,k=>allowed(k,state.ride)))
     return
   }
   if(owned(code)){
     if(owners.has(code))return
     owners.set(code,source)
   }
   if(state.fishing){down.add(code);fishing.press(code);return}
   down.add(code)
   if(code==='Aim'){if(!state.seat){exitPortrait();aim=true}return}
   if(player.deck&&['KeyK','KeyF','KeyT','KeyQ','KeyX'].includes(code)){hud.toast('请先沿楼梯回到一楼');return}
   if(state.boarding&&['Space','KeyF','KeyE','KeyK','KeyY','KeyJ','KeyX'].includes(code))return
   if((jump>0||vy!==0)&&['KeyF','KeyE','KeyQ','KeyT','KeyX','KeyK','KeyY','KeyP','KeyJ'].includes(code))return
   if((code==='KeyQ'||code==='KeyT')&&contacts.answer(code))return
   if(code==='KeyY'){
     if(!state.seat){
       chooseSlot(ROD)
       if(state.gun===ROD)hud.toast(player.deck?'超长海钓竿 · 降窗后按住开火蓄力':hud.touch?'临水按住蓄力，松开抛竿':'临水右键瞄准　·　按住左键，松开抛竿')
     }
     return
   }
   if(code==='KeyP'){guide(player,hud);return}
   if(code==='KeyK'){toggleBoard();return}
   if(code==='KeyN'){cycleWeather();return}
   if(code==='KeyZ'){
     clearLook()
     cameraBlend=0
     state.yaw=player.a
     state.pitch=state.view===1?0:state.portrait?.097:state.ride?.12:.045
     return
   }
   if(state.ride?.skate&&code==='Space'){
       if(board.v.lift===0&&!board.v.vy){
         board.pop()
         state.journal.jump()
         state.skateJumps=(state.skateJumps||0)+1
       }
       return
   }
   if(state.seat){
     if(['KeyW','KeyA','KeyS','KeyD','Space'].includes(code)){social.standUp();return}
     if(['KeyE','KeyX'].includes(code)){social.key(code,nearestStall);return}
     if(code==='KeyB'){social.key('KeyB',nearestStall);return}
     return
   }
   if(code==='KeyC'||code==='KeyJ'){
     if(state.ride||state.inside){hud.toast('请到街边空地再试');return}
     if(code==='KeyC'){
       if(state.portrait)exitPortrait()
       else{
         clearLook()
         portraitReturn={view:state.view,pitch:state.pitch,yaw:state.yaw}
         state.portrait=true
         state.view=0;state.pitch=.097;state.yaw=player.a
       }
       hud.toast(state.portrait?'人物近景　·　移动鼠标环看　·　C 返回':'')
     }else{
       if(state.inHand){hud.toast('等手里的物品收好再跳吧');return}
       if(state.gun)action.equip(0)
       state.dancing=!state.dancing
       if(state.dancing){
         state.view=0;state.portrait=false;state.pitch=.085;state.danceStart=state.time
         const zhou=world.people.find(q=>q.storyId==='zhou')
         if(zhou&&distance(player,zhou)<6.5){state.dancedAtZhou=true;hud.toast('周叔笑着打起了节拍！快去找他聊聊吧')}
         else hud.toast(hud.touch?'街头舞步 · 移动停止':'街头舞步　·　移动或按 J 停止')
       }else hud.toast('')
     }
     return
   }
   if(['KeyF','KeyV','KeyE','KeyQ','KeyT','Space','Fire','KeyB','KeyR','Next'].includes(code)||code.startsWith('Digit')){
     exitPortrait()
     state.dancing=false
   }
   if(code==='KeyE'&&!state.ride?.skate&&portalAt(player)){
     requestTransfer(portalAt(player));return
   }
   if(code==='KeyF'){
     if(firstIslandFrame||air.board())return
     changeRide()
     return
   }
   if(code==='KeyG')horn()
   if(['KeyE','KeyQ','KeyT','KeyB','KeyX'].includes(code)){
     if(state.ride){hud.toast('请先下车');return}
     nearby()
     if(code!=='KeyB'&&(fire||shotQueued||state.drawAt!=null))return
     if(code==='KeyE'){
       if(home.use())return
       if(shoreAction){
         if(state.gun===ROD)cast(code)
         else chooseSlot(ROD)
         return
       }
     }
     social.key(code,nearestStall)
   }
   // Only an actual magazine change supersedes an outstanding tap.
   if(code==='KeyR'&&action.reload())shotQueued=false
   if(code==='KeyH')id('hud').hidden=!id('hud').hidden
   if(code==='KeyV'){
     clearLook()
     state.view=state.ride&&!state.ride.skate?state.view===0?2:0:(state.view+1)%3
     state.pitch=state.view===1?0:state.ride?.13:.045
   }
   if(code==='KeyL'){
     if(document.pointerLockElement)document.exitPointerLock()
     else {lockFailed=false;lock()}
   }
   if(code==='Fire'){
     if(state.gun===ROD){cast(code);return}
     if(state.gun===LIGHT){state.lit=!state.lit;sound.click();return}
     if(state.gun===BOW){
       if(!state.arrows){hud.toast('箭矢用尽　·　请到背包补充箭矢');return}
       state.drawAt??=state.time
       return
     }
     if(state.ride&&!state.ride.skate&&!state.gun)horn()
     else fire=shotQueued=true
   }
   if(code==='Space'&&!state.ride&&!state.down){
     // Keep a short input buffer. The jump is consumed in update() so a
     // button press on the last frame of a step still produces a clean hop.
     jumpState.buffer=Math.max(jumpState.buffer,.14)
   }
 }
 function release(code,cancel=false,source='keys'){
   if(air.current||air.walking){
     if(cancel&&code==='Fire')down.delete('AirTap')
     down.delete(code);return
   }
   if(owned(code)){
     if(owners.get(code)!==source)return
     owners.delete(code)
   }
   if(wheel&&state.fishing?.source===code)cancel=true
   if(code==='Aim')aim=false
   if(cancel){
     fishing.cancelCharge(code)
     if(code==='Fire'){shotQueued=false;state.drawAt=null}
   }
   if(code==='Fire'&&state.drawAt!=null){
     if(state.gun===BOW&&!state.down&&!state.fishing){
       arrowPower=bowPower(state)
       shotQueued=true
     }
     state.drawAt=null
   }
   if(code==='Tab'&&wheel)toggleWheel(false,!cancel,!cancel)
   if(code==='Fire')fire=false
   down.delete(code)
   if(state.fishing)fishing.release(code)
 }
 addEventListener('keydown',e=>{
   if(matches.key(e,true))return
   if(e.metaKey||e.altKey||e.ctrlKey)return
   if(air.selecting){
     e.preventDefault()
     if(!e.repeat)air.press(e.code)
     return
   }
   if(state.watching){
     if(e.code==='Tab')return
     if(e.code==='Enter'&&e.target?.closest?.('#tvRemote,#tvUnlock,#homePanel'))return
     e.preventDefault()
     if(e.repeat&&e.code!=='ArrowUp'&&e.code!=='ArrowDown')return
     tv.activate()
     tv.command(e.code)
     return
   }
   // In the pause menu the browser owns focus, sliders and button activation.
   if(paused&&e.code!=='KeyM'&&e.code!=='Escape')return
   if(['Space','Tab','ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(e.code))e.preventDefault()
   if(state.modal&&social.playing&&e.code==='Enter')e.preventDefault()
   if(e.repeat)return
   sound.wake()
   press(e.code)
 })
 addEventListener('keyup',e=>{if(!matches.key(e,false))release(e.code)})
 function loseControls(){
   if(wheel)toggleWheel(false,false,false)
   if(state.fishing)fishing.cancelCharge()
   resetInput()
   sound.motor(0,false)
 }
 addEventListener('blur',()=>{loseControls();sound.visibility(false);tv.visibility(false)})
 addEventListener('focus',()=>{sound.visibility(!document.hidden);tv.visibility(!document.hidden)})
 addEventListener('contextmenu',e=>e.preventDefault())
 // Suppress compatibility mouse events, including browsers without
 // sourceCapabilities that turn a look tap into a mouse shot.
 function touchDown(e){
   if(e.pointerType==='touch')e.preventDefault?.()
 }
 function airAim(e){
   air.aim(e.clientX*2/innerWidth-1,1-e.clientY*2/innerHeight)
 }
 stage.addEventListener('pointerdown',e=>{
   touchDown(e)
   if(air.current){
     sound.wake()
     if(e.pointerType==='touch'){
       if(!drag&&captureTouch(stage,e.pointerId)){
         drag={id:e.pointerId}
         airAim(e)
       }
     }else if(e.button===0){
       airAim(e)
       press('Fire','mouse')
     }else if(e.button===2)press('KeyF')
     return
   }
   if(state.sleep||paused||wheel||state.modal)return
   if(state.watching){
     tv.activate()
     if(!drag&&captureTouch(stage,e.pointerId))drag={id:e.pointerId,x:e.clientX,y:e.clientY}
     return
   }
   sound.wake();stage.focus()
   if(e.pointerType==='touch'){
     if(drag)return
     if(!captureTouch(stage,e.pointerId))return
     clearLook()
     drag={id:e.pointerId,x:e.clientX,y:e.clientY}
   }
 })
 stage.addEventListener('mousedown',e=>{
   if(air.current||air.walking||state.watching||state.sleep||paused||wheel||state.modal||e.sourceCapabilities?.firesTouchEvents)return
   if(e.button===2)press('Aim','mouse')
   if(e.button===0){
     if(!document.pointerLockElement&&!aim&&!weapons[state.gun].fixed&&stage.requestPointerLock&&!lockFailed){lock();return}
     press('Fire','mouse')
   }
 })
 addEventListener('mouseup',e=>{
   if(e.sourceCapabilities?.firesTouchEvents)return
   if(e.button===0)release('Fire',false,'mouse')
   if(e.button===2){
     release('Aim',false,'mouse')
     // A decode may finish before the next animation frame samples input.
     if(!fire&&!shotQueued)state.dialogue.aimed(null)
   }
 })
 addEventListener('pointermove',e=>{
   if(air.current){
     if(e.pointerType==='touch'?drag?.id===e.pointerId:e.target===stage)airAim(e)
     return
   }
   if(state.watching){
     if(drag?.id===e.pointerId){
       tv.pan(e.clientX-drag.x,e.clientY-drag.y)
       drag.x=e.clientX;drag.y=e.clientY
     }
     return
   }
   if(wheel){
     const x=e.clientX-innerWidth/2,y=e.clientY-innerHeight/2
     if(hypot(x,y)>33){
       const n=weapons.length
       const sector=(Math.round(Math.atan2(x,-y)*n/(2*PI))+n)%n
       if(selected!==sector)hud.select(selected=sector)
     }
     return
   }
   if(state.sleep||paused||state.modal||state.fishing)return
   if(document.pointerLockElement)return
   let dx=0,dy=0
   if(e.pointerType==='touch'){
     if(!drag||drag.id!==e.pointerId)return
     dx=e.clientX-drag.x;dy=e.clientY-drag.y
     drag.x=e.clientX;drag.y=e.clientY
   }else{
     if(drag)return
     look.edge(e.clientX,e.clientY,innerWidth,innerHeight)
     const last=mouse
     mouse={x:e.clientX,y:e.clientY}
     if(!last)return
     dx=e.clientX-last.x;dy=e.clientY-last.y
   }
   if(e.pointerType==='touch'){
     const speed=state.sensitivity*(aim?.0025:.006)
     state.yaw+=dx*speed
     state.pitch=clamp(state.pitch+dy*speed,-1.35,1.35)
   }else look.move(dx,dy,aim)
 })
 document.addEventListener('mousemove',e=>{
   if(!state.watching&&!state.sleep&&document.pointerLockElement===stage&&!paused&&!wheel&&!state.modal&&!state.fishing)
     look.move(e.movementX,e.movementY,aim)
 })
 function endDrag(e){
   if(air.current&&e.pointerType!=='touch'&&e.type!=='lostpointercapture')
     release('Fire',e.type==='pointercancel','mouse')
   if(drag?.id===e.pointerId)drag=null
 }
 addEventListener('pointerup',endDrag)
 addEventListener('pointercancel',endDrag)
 stage.addEventListener('lostpointercapture',endDrag)
 stage.addEventListener('pointerleave',()=>{mouse=null;look.clear()})
 const scrollStep=wheelStep()
 addEventListener('wheel',e=>{
   if(state.watching||state.sleep||paused||wheel||state.modal||state.seat||state.boarding||state.down)return
   const step=scrollStep(e)
   if(step)press(step>0?'Next':'Prev')
 },{passive:true})
 for(const button of document.querySelectorAll('[data-key]')){
   // The context action can change under a held finger. Release the
   // original command only once, and only for the pointer that pressed it.
   button.onpointerdown=e=>{
     touchDown(e)
     if(heldButtons.has(button))return
     sound.wake()
     if(!captureTouch(button,e.pointerId))return
     const key=button.dataset.key
     heldButtons.set(button,{id:e.pointerId,key})
     press(key,button)
   }
   const end=(e,cancel)=>{
     const held=heldButtons.get(button)
     if(!held||held.id!==e.pointerId)return
     heldButtons.delete(button)
     release(held.key,cancel,button)
   }
   button.onpointerup=e=>end(e,false)
   button.onpointercancel=button.onlostpointercapture=e=>end(e,true)
 }
 const pad=id('pad'),stick=stickInput(pad,id('stick'),joy)
 addEventListener('resize',stick.invalidate)
 function rotateControls(){
   // The previous client coordinates are in another coordinate system.
   stick.invalidate()
   if(matches.opened)matches.clearInput()
   loseControls()
 }
 addEventListener('orientationchange',rotateControls)
 window.screen?.orientation?.addEventListener?.('change',rotateControls)
 window.visualViewport?.addEventListener('resize',stick.invalidate)
 function movePad(e){
   if(e.pointerId!==padPointer||state.sleep||paused||state.modal||wheel)return
   stick.move(e.clientX,e.clientY)
 }
 pad.onpointerdown=e=>{
   touchDown(e)
   if(padPointer!==null||state.sleep||paused||state.modal||wheel||state.fishing)return
   sound.wake()
   stick.invalidate()
   if(!captureTouch(pad,e.pointerId))return
   padPointer=e.pointerId
   movePad(e)
 }
 pad.onpointermove=movePad
 pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>{
   if(e.pointerId!==padPointer)return
   padPointer=null
   joy.x=joy.y=0
   id('stick').style.transform=''
 }
 function streetStep(dt,time){
   ecology.update(dt,time)
   world.pedestrians(dt,time,state)
   patrol.update(dt,time)
   contacts.space(dt)
   if(!state.watching&&(!state.ride||state.ride.skate)){
     const hit=contacts.solve(0,0,dt,true)
     if(hit&&state.ride){
       const v=state.ride
       v.x=player.x;v.z=player.z
       player.y=height(v.x,v.z)+.113+v.lift
       board.drive(0,0,0)
     }
   }
   wildlife.update(dt)
   action.animate(dt)
 }
 function footLevel(){
   if(!player.deck)return height(player.x,player.z)
   const x=player.x-homeX,z=player.z-homeZ
   return homeBay.y+.012+(onFlight(x,z)?treadHeight(z):deckHeight(x,z))
 }
 function update(dt){
   state.time+=dt
   advanceGlass(homeBay,dt)
   const running=state.sprinting
   state.sprinting=false
   advanceBoarding(state,dt)
   social.advance(dt)
   let fromX=player.x,fromZ=player.z
   contacts.advance(dt)
   loot.update(dt,state)
   if(state.down){vx=vz=jump=vy=0;resetInput()}
   const {ride:v,time}=state
   if(state.leap){
     const path=state.leap
     if(fallStep(player,path,dt)){
       state.leap=null
       jump=vy=0
       sound.foot(player,climate.sky)
       cameraJolt(state,.055,0)
     }else{
       jump=player.y-path.floor
       vy=path.launch-11.8*path.time
     }
     streetStep(dt,time)
     return
   }
   if(state.watching){
     uniforms.beam.value.set(0,0,0,0)
     tv.tick(dt)
     streetStep(dt,time)
     return
   }
   if(state.fishing){
     uniforms.beam.value.set(0,0,0,0)
     fishing.advance(dt,down)
     streetStep(dt,time)
     return
   }
   const lookX=held('ArrowRight')-held('ArrowLeft'),lookY=held('ArrowDown')-held('ArrowUp')
   if(!document.pointerLockElement)look.tick(dt,aim)
   state.yaw+=lookX*dt*1.95
   state.pitch=clamp(state.pitch+lookY*dt*1.31,-1.35,1.35)
   const f=state.boarding?0:clamp(held('KeyW')-held('KeyS')+joy.y,-1,1)
   const r=state.boarding?0:clamp(held('KeyD')-held('KeyA')+joy.x,-1,1)
   if(state.seat&&(f||r)){social.standUp(true);fromX=player.x;fromZ=player.z}
   if(state.seat){
     state.aim=false
     vx=vz=jump=vy=0
     player.set(state.seat.x,height(state.seat.x,state.seat.z),state.seat.z)
     player.a=state.seat.yaw
     uniforms.beam.value.set(0,0,0,0)
     streetStep(dt,time)
     return
   }
   const grounded=jump===0&&Math.abs(vy)<.16
   if(!v&&!state.boarding&&!state.down&&stepJump(jumpState,dt,grounded)){
     if(player.deck&&homeBay.window===1&&atWindow(player.x-homeX,player.z-homeZ)&&
       (f>0?-Math.cos(state.yaw)>.36:!f&&-Math.cos(state.yaw)>.8)){
       const path=jumpOut(player,homeX,homeZ,world,height)
       if(path){
         state.leap=path
         player.a=Math.PI
         vx=vz=state.footSpeed=0
         vy=path.launch
         sound.note(210,92,.1,.08,'triangle')
         streetStep(dt,time)
         return
       }
       hud.toast('落点被占，沿窗换个位置再跳')
     }
     const shoeJump=state.sprint>1?1.09:1
     vy=4.55*shoeJump
     cameraJolt(state,.035,Math.sin(state.time*2.7))
     sound.note(210,92,.1,.08,'triangle')
   }
   if(f||r||aim||state.down||state.shock||v||state.gun&&state.dancing||state.inside){
     exitPortrait()
     state.dancing=false
   }
   state.aim=!state.down&&!state.boarding&&(!v||!!state.gun)&&(aim||state.drawAt!=null||fire||shotQueued||state.kick>.15)
   state.ads=!!(aim&&state.aim&&weapons[state.gun].capacity)
   state.sprinting=!v&&!state.aim&&!state.down&&sprintIntent(f,held('ShiftLeft')||held('ShiftRight'),joy,running)
   const oldX=player.x,oldZ=player.z
   if(v){
     const before=v.a
     const skateMult=v.skate?(state.skateBoost||1)*(state.buffs?.refresh>0?1.12:1)*(state.sprint>1?1.08:1):1
     const impact=v.skate?board.drive(f*skateMult,r,dt):world.drive(v,f,r,!!state.boarding||held('Space'),dt)
     if(impact>2.3){
       sound.collision(impact)
       cameraJolt(state,Math.min(.7,.038*impact),v.steer)
     }
     if(v.car){
       if(v.driftPoints){
         state.money+=v.driftPoints
         hud.toast('漂移收稳　+ ¥'+v.driftPoints)
         v.driftPoints=0
         sound.coin()
       }
       if(v.breakaway&&Math.abs(v.slip)>.18&&time>=(v.skidAt||0)){
         sound.note(1350,550,.18,.065,'noise')
         v.skidAt=time+.16
       }
     }
     player.x=v.x;player.z=v.z
     if(contacts.drive(v,oldX,oldZ,dt,before))board.drive(0,0,0)
     if(!state.aim)state.yaw+=v.a-before
     player.a=v.a
     player.y=height(v.x,v.z)+(v.skate?.113+v.lift:0)
     if(v.skate)uniforms.beam.value.set(0,0,0,0)
     else uniforms.beam.value.set(v.x,v.z,sin(v.a),-cos(v.a))
   }else{
     if(state.gun===LIGHT&&state.lit&&!state.down)uniforms.beam.value.set(player.x,player.z,sin(state.yaw),-cos(state.yaw))
     else uniforms.beam.value.set(0,0,0,0)
     const refreshMult=state.buffs?.refresh>0?1.12:1
     const steps=stairPose(player.x-homeX,player.z-homeZ,player.deck)!==undefined
     const stride=steps?(state.sprinting?2.1:1.45):(state.sprinting?5.6*state.sprint:2.57)*refreshMult
     const weaponPenalty=state.drawAt!=null?.58:state.meleeSwing>0?.5:1
     const speed=contacts.control*(state.aim?Math.min(stride,1.85):stride)*weaponPenalty/Math.max(1,hypot(f,r))
     const turn=state.yaw
     const responseRate=state.aim?19:(state.sprinting?18:23)
     vx=damp(vx,(f*sin(turn)+r*cos(turn))*speed,responseRate,dt)
     vz=damp(vz,(-f*cos(turn)+r*sin(turn))*speed,responseRate,dt)
     if(!contacts.control)vx=vz=0
     const moved=contacts.walk(vx*dt,vz*dt,dt)
     const pace=dt?moved/dt:0
     // Actual displacement drives gait. A wall can't cancel the held input.
     if(pace<=.1)state.sprinting=false
     if(moved&&hypot(player.x-oldX,player.z-oldZ)<=moved+.0001){
       vx=(player.x-oldX)/dt;vz=(player.z-oldZ)/dt
     }else vx=vz=0
     if(!state.down&&(state.aim||state.view===1||state.inside)){player.a=turn;hero.turnRate=0}
     else if(pace>.1)player.a=faceTravel(hero,player.a,Math.atan2(vx,-vz),dt)
     else hero.turnRate=0
     const strafe=pace>.1&&(state.aim||state.view===1||state.inside)
     const heading=strafe?Math.atan2(vx,-vz)-player.a:0
     const recoil=fromX!==oldX||fromZ!==oldZ
     const travel=recoil?hypot(player.x-fromX,player.z-fromZ):moved
     const direction=recoil?Math.atan2(player.x-fromX,fromZ-player.z)-player.a:heading
     state.stepSide=sin(direction)
     state.stepForward=cos(direction)
     state.footSpeed=travel/dt
     const wasAirborne=jump>0||vy>0
     vy-=11.8*dt
     jump=Math.max(0,jump+vy*dt)
     const floor=footLevel()
     const limit=jump?jumpLimit(player):Infinity
     if(jump>limit){jump=limit;vy=Math.min(0,vy)}
     if(!jump)vy=0
     if(wasAirborne&&!jump&&state.time>landingSoundAt+.16){
       landingSoundAt=state.time
       sound.note(118,58,.08,.055,'noise')
       cameraJolt(state,.025,Math.sin(state.time*4.1))
     }
     const smooth=damp(player.y,floor+jump,39,dt)
     player.y=player.deck?(onFlight(player.x-homeX,player.z-homeZ)?floor:
       Math.max(floor,Math.min(floor+limit,smooth))):Math.min(floor+limit,smooth)
     phase+=hero.skin.stride(dt,travel)
     if(!jump&&Math.floor(phase/PI)!==step){
       step=Math.floor(phase/PI)
       sound.foot(player,climate.sky)
     }
   }
   streetStep(dt,time)
 }
 function view(dt){
   const {ride:v,time,pitch}=state
   // lookAt (sleep/fishing) and manual views share a world-level horizon.
   camera.up.set(0,1,0)
   world.displayVehicles(player.z,v,time,player.x)
   if(v?.car)player.y=v.model.root.position.y
   const portrait=state.portrait&&!state.down&&!v&&!state.seat
   document.body.classList.toggle('closeup',!!portrait)
   document.body.classList.toggle('gateApproach',inPort(player.x)?player.x<offsetX-30:player.z>53)
   const capture=CHECK_GAME&&gaitCapture
   const yaw=capture?2.38:state.yaw+(portrait?PI:0)
   const speed=v?abs(v.speed):state.seat||state.fishing?0:state.footSpeed||0
   const fall=tumble(state.down)
   const skate=v?.skate===true
   const fps=!state.down&&(state.view===1||!!(v&&!skate&&state.aim)||(!v&&!state.seat&&!onCoast(player.x,player.z)&&abs(player.x)>6.92&&player.z>=-168))
   const gunReady=!!weapons[state.gun].capacity
   const aiming=state.aim&&state.gun&&(!gunReady||state.ads)
   // Reuse the portrait light on shaded meshes and the vehicle beam on streets.
   const torch=state.gun===LIGHT&&state.lit&&!state.down&&!v
   const posing=state.watching?.place?.panel
   softbox.intensity=posing?1.45:torch?3.2:portrait?.87:0
   if(torch)softbox.position.set(.16,-.11,fps?-1.3:aiming?-2.9:state.view===2?-6.17:-4.36)
   else if(portrait||posing)softbox.position.set(-.84,.64,-.71)
   const inBed=state.sleep&&!state.sleep.woke
   if(state.watching&&state.watching.phase!=='rising'){
     hero.root.visible=!!state.watching.activity||state.watching.phase!=='seated'
     hands.visible=false
   }else if(inBed){
     hero.root.visible=true
     hands.visible=false
     camera.position.set(homeX+1.7,player.y+2.79,homeZ-.24)
     camera.lookAt(homeX+4.32,player.y+.86,homeZ-3.04)
     camera.fov=innerWidth<innerHeight?78:53
     camera.updateProjectionMatrix()
     camera.updateMatrixWorld()
   }else if(state.fishing){
     hands.visible=false
   }else{
     const tall=capture?1.01:state.seat?1.16:portrait?1.445:v?.car?2.05:skate?1.23-v.lift*.57:v?1.86:1.51-.64*fall
     const boom=capture?2.96:fps?0:portrait?1.64:skate&&aiming?2.15:aiming?1.66:((v?.car?5.18:skate?2.96:v?4.28:state.seat?2.75:3.31)+(state.view===2?1.81:0))
     const offset=capture||fps||(v&&!skate)||portrait?0:skate&&aiming?.42:aiming?.544:.355
     anchor.set(player.x,player.y+tall,player.z)
     // Use the slope for the camera and the tread itself for the feet.
     if(player.deck&&onFlight(player.x-homeX,player.z-homeZ))
       anchor.y=homeBay.y+.012+deckHeight(player.x-homeX,player.z-homeZ)+tall
     if(state.watching){
       const q=state.watching.exit
       anchor.set(homeX+q.x,homeBay.y+.012+tall,homeZ+q.z)
     }
     if(v?.car&&fps){
       // Keep the aim ray under the roof, in front of the driver's headrest.
       anchor.set(-.33,1.227+v.model.profile.lift,-.093)
         .applyQuaternion(v.model.root.quaternion).add(v.model.root.position)
     }else if(v&&fps)anchor.y=player.y+(skate?1.32:1.59)
     arm.set(-sin(yaw)*cos(pitch)*boom+cos(yaw)*offset,
        sin(pitch)*boom+(fps?(v?.car?0:.077):aiming||portrait?.044:.29)+.82*fall,cos(yaw)*cos(pitch)*boom+sin(yaw)*offset)
     clipArm(arm,.115)
     if(!fps&&arm.length()<1.16){
       let best=arm.length()
       for(const shoulder of [-.6,.6,-1.25,1.25]){
         trial.set(-sin(yaw)*cos(pitch)*boom+cos(yaw)*shoulder,
            sin(pitch)*boom+.33,cos(yaw)*cos(pitch)*boom+sin(yaw)*shoulder)
         clipArm(trial,.09)
         if(trial.length()>best){
           arm.copy(trial);best=trial.length()
         }
         if(best>boom*.87)break
       }
     }
     if(cameraBlend>0){
       cameraBlend=Math.max(0,cameraBlend-dt*2.9)
       const k=cameraBlend*cameraBlend*(3-2*cameraBlend)
       // The old viewpoint may be behind a wall from the new seat.
       arm.lerp(trial.subVectors(transitionOrigin,anchor),k)
       clipArm(arm,.09)
     }
     // Hold a clipped boom briefly while the player clears the corner. This
     // prevents the classic wall-pop and keeps the horizon stable at 30 fps.
     const safeLength=arm.length()
     if(!cameraDistance)cameraDistance=safeLength
     cameraDistance=response(cameraDistance,safeLength,dt,safeLength<cameraDistance?32:10)
     if(cameraDistance>safeLength)cameraDistance=safeLength
     if(arm.length()>1e-5){
       arm.setLength(cameraDistance)
     }
     camera.position.copy(anchor).add(arm)
     const jolt=joltRotation(state.time,state.cameraKick,state.cameraKickSide)
     const tilt=-pitch+(aiming?.015:fps||portrait?0:v?-.068:-.056)+(gunReady?0:state.kick*.028)-.14*fall+.046*sin(state.shock*31)*state.shock+jolt.pitch
     camera.rotation.set(clamp(tilt,-1.56,1.56),-yaw+jolt.yaw,0,'YXZ')
     const fov=(capture?49:portrait?33:aiming?47:v?65+speed*.43:62)+(innerWidth<innerHeight?18:0)
     camera.fov=state.watching?fov:damp(camera.fov,fov,12,dt)
     state.viewFov=camera.fov
     camera.updateProjectionMatrix()
     camera.updateMatrixWorld()
     hero.root.visible=!fps&&arm.length()>.76&&camera.position.distanceTo(anchor)>.76
     hands.visible=!state.boarding&&!!state.gun&&(fps||(!v&&!hero.root.visible))
     if(hands.visible){
       fpGuns.forEach((g,i)=>g.visible=i+1===state.gun)
       firstGrip(hands,supportArm,state,phase)
       if(!gunReady){
         const long=state.gun>1,drop=drawDrop(state)
         const swing=(state.gun===CLUB||state.gun===MACHETE)?sin(PI*state.kick):0
         const reloadDrop=state.reload&&state.reloadDuration?Math.sin(PI*state.reload/state.reloadDuration):0
         hands.position.set(aiming?.083:.185,(aiming?long?-.182:-.134:-.197)+sin(phase)*.006-.26*reloadDrop-.25*drop,(long?-.489:-.38)+state.kick*.037)
         hands.rotation.set((aiming?.025:-.045)+state.kick*.095-.58*drop-.75*swing,aiming?.121:.155,-.46*swing-.31*reloadDrop)
       }
     }
   }
   if(state.watching){
     tv.view(dt,hero.root)
     // Check the final interpolated eye, after the furniture camera takes
     // over from the normal third-person boom. Keep its level orientation.
     if(state.watching?.phase!=='seated'&&clearFurnitureView(camera.position,player,world.wall)){
       camera.updateMatrixWorld()
     }
   }
   if(v&&!v.skate)hero.root.quaternion.copy(v.model.root.quaternion)
   else hero.root.rotation.set(0,-player.a,0)
   state.stairZ=v?undefined:stairPose(player.x-homeX,player.z-homeZ,player.deck)
   hero.skin.update(dt,phase,speed,jump,vy,state)
   if(!state.fishing&&!state.down){
     const held=hands.visible?fpGuns:hero.guns
     if(state.gun===ROD)carryRod(held[ROD-1],player,world.wall,dt)
     if(state.gun===BOW||state.gun===CLUB||state.gun===MACHETE)tuckWeapon(held[state.gun-1],state.gun,world.wall,dt)
   }
   if(state.watching?.activity)homeBay.relax(state.watching,hero,uniforms.surfaceDetail.value<.5)
   if(state.fishing)fishing.view(dt,uniforms.rain.value)
   social.display(fps||!hero.root.visible)
   shadow.visible=!v&&!inBed&&!state.watching?.sit
   shadow.position.set(player.x,footLevel()+(player.deck?0:.012),player.z)
   shadow.scale.setScalar(1+jump*.3)
   const deck=board.v.model
   if(deck.root.visible)deck.setDistance(camera.position.distanceTo(deck.root.position),uniforms.surfaceDetail.value<.5)
   showHarbor(inPort(player.x),time,player,state)
   weather.update(time,uniforms.rain.value,camera)
   sound.updateSpatial(camera,state,world,patrol,uniforms.rain.value,dt,weather.sheltered(player))
   sampleVoice?.()
   state.dialogue.update()
   effects(time,player.z,climate.sky.hour)
 }
 // Ignore time spent in a suspended tab or loading the standalone assets.
 document.addEventListener('visibilitychange',()=>{
   prevTime=null
   sound.visibility(!document.hidden)
   tv.visibility(!document.hidden)
   if(document.hidden){state.pack.save();loseControls()}
 })
 let modalFrame=0
 function frame(now){
   const frameSeconds=prevTime===null?0:Math.max(0,(now-prevTime)/1000)
   prevTime=now
   if(matches.opened){
     if(!document.hidden)matches.frame(now)
     requestAnimationFrame(frame)
     return
   }
   if(air.current||air.walking){
     if(!document.hidden){
       air.frame(Math.min(.095,frameSeconds||1/60),frameSeconds)
       id('load').hidden=true
     }
     requestAnimationFrame(frame)
     return
   }
   if(air.selecting){
     if(!document.hidden)air.onFoot(Math.min(.095,frameSeconds))
     requestAnimationFrame(frame)
     return
   }
   const capture=CHECK_GAME&&gaitCapture
   if(state.modal&&social.playing&&!document.hidden)social.gameFrame(now)
   // Keep the simulation paused, updating only a speaking portrait under
   // the menu. One final frame resets the jaw after interruption.
   if(state.modal&&!document.hidden&&!paused&&now>=modalFrame){
     modalFrame=now+(city.compact?83:50)
     if(showSpeech())graphics.render(state.time,0,false,state.inside)
   }
   if(!document.hidden&&!paused&&!wheel&&!state.modal&&!capture?.frozen){
     const dt=capture?1/30:Math.min(.095,frameSeconds||1/60)
     const start=performance.now()
     stream(dt)
     if(transfer||firstIslandFrame){
       // Keep the last rendered view. HUD feedback is DOM-only and the
       // simulation stays stationary until the landing is checked again.
       if(transfer)hud.update('E取消快速通行',null)
       requestAnimationFrame(frame)
       return
     }
     if(state.sleep){uniforms.beam.value.set(0,0,0,0);home.tick(dt)}
     else{
       advanceSky(capture?1/30:frameSeconds)
       const steps=Math.max(1,Math.ceil(dt*90))
       for(let j=0;j<steps;j++)update(dt/steps)
     }
     air.onFoot(dt)
     view(dt)
     offshore.prepare(camera)
     city.prepareStreet()
     if(!state.sleep&&!state.watching)action.observe()
     if(shotQueued||fire)shotQueued=action.attack(arrowPower,shotQueued)===true
     loot.draw(city.compact)
     drawWildlife()
     drawIslandLife(state)
     world.commuters.draw(player)
     world.walkers.display(player,state.time)
     showSpeech()
     const canBoard=air.boardHint(!jump&&!vy)
     if(!state.watching)hud.update(nearby(),nearestStall,canBoard)
     graphics.render(state.time,frameSeconds,!state.fishing&&!state.aim&&!state.modal,state.inside,crossingHold>0)
     primeStreet(player,frameSeconds,crossingHold>0||state.sleep||state.watching||offshore.stats.warmed,start)
     id('load').hidden=true
     matches.entry()
     // Opening a modal freezes the renderer. Draw the location first.
     if(counter){social.store(counter);counter=null}
     if(capture&&phase>=capture.target){
       capture.ready=true
       capture.frozen=capture.hold
     }
   }
   state.pack.settle()
   requestAnimationFrame(frame)
 }
 if(typeof CHECK_GAME!=='undefined'&&CHECK_GAME){
   // Check build only. Follow actual W / Shift+W input with a front-quarter
   // camera. Optionally freeze on a repeatable stride after the blend settles.
   function gaitShot(mode='stop',hold=false){
     if(!['walk','run','stop'].includes(mode))throw Error('walk / run / stop')
     if(gaitCapture){
       resetInput()
       id('hud').hidden=gaitCapture.hidden
       gaitCapture=null
       state.pitch=.045
     }
     if(mode==='stop')return
     if(paused||wheel||state.modal||state.ride||state.fishing||state.down||state.seat||state.gun||state.inHand)
       throw Error('请在街上空手站立时启动步态机位')
     resetInput()
     move(-.43,50,0)
     phase=step=hero.turnRate=state.view=0
     state.portrait=state.dancing=false
     state.pitch=.055
     const run=mode==='run'
     gaitCapture={hidden:id('hud').hidden,hold,target:2*PI*(run?1.33:1.43)}
     id('hud').hidden=true
     press('KeyW')
     if(run)press('ShiftLeft')
   }
   window.sim={air,state,world,offshore,drawIslandLife,island,fishing,move,press,release,camera,hero,social,action,loot,ecology,patrol,sound,setWeather,uniforms,advanceSky,performanceStats:city.performanceStats,
     gaitShot,get gaitReady(){return !!gaitCapture?.ready}}
 }
 let sampleVoice
 const demo=query.get('hometest')
 if(query.get('flight')==='1')summonMecha()
 else if(query.get('tvtest')==='1'){
   move(homeX-4.63,homeZ+2.59,0)
   home.use(true)
 }else if(query.get('bendtest')==='1'){
   const p=road(8)
   move(p.x,p.z,p.a-.22)
   state.view=2;state.pitch=.105
 }else if(finalDemo){
   // Use the long follow camera to keep the full sign in portrait framing.
   move(homeX-.355,homeZ+14.25,0)
   state.view=2;state.pitch=-.425
 }else if(rainDemo){
   // Looking up the street toward the occupied outdoor table and its arcade.
   move(.2,25.6,.55)
   state.pitch=.105
 }else if(['1','stall','pair'].includes(detailDemo)){
   // Use a real fleet car and the unmodified street for reproducible scrapes.
   const car=world.vehicles.find(v=>v.car&&!v.special)
   const x=detailDemo==='stall'?1.75:1.49,z=detailDemo==='stall'?33:55
   if(detailDemo==='pair'){
     const spare=world.vehicles.find(v=>!v.car&&v.model&&v.x<0)
     Object.assign(spare,{x:2.09,z:47.9,a:0,speed:0,steer:0})
   }
   move(x,z,0)
   Object.assign(car,{x,z,a:0,speed:0,steer:0})
   state.ride=car
   state.pitch=.21
   hud.toast(detailDemo==='pair'?'双车让行验收 · 直行':detailDemo==='1'?'电动车让行验收 · 直行':'摊边擦碰验收 · 直行')
 }else if(voiceDemo){
   const p=voiceDemo==='milk'?world.people.find(q=>q.cast.role==='tea'):
     voiceDemo==='kid'||voiceDemo==='elder'?world.people.find(q=>q.storyDef?.id===(voiceDemo==='kid'?'dou':'chen')):
     voiceDemo==='patrol'?world.extras.find(q=>q.job==='patrol'):world.vendors.get(world.stalls[1])
   const side=Math.sign(p.x),range=voiceDemo==='kid'?1.65:2.25
   move(p.x-side*range,p.z,side*PI/2)
   state.view=1;state.pitch=voiceDemo==='kid'?.29:.13
   let next=0,started=false
   const replay=()=>{if(!started){started=true;state.dialogue.stop();next=state.time+.08}}
   addEventListener('keydown',replay,{once:true})
   addEventListener('pointerdown',replay,{once:true})
   sampleVoice=()=>{
     if(distance(player,p)>3.9||state.ride||state.down||state.gun){sampleVoice=null;return}
     if(state.time>=next){
       next=state.time+7
       state.dialogue.sample(p)
     }
   }
 }else if(counter){
   const side=counter.side||Math.sign(counter.x)
   move(side*(counter.depth||1.72),counter.z,side*PI/2)
   social.nearby(counter.id!=null?counter:null)
   if(catalogDemo)hud.toast('店铺商品对齐验收　·　按 E 查看招牌商品与售价')
 }else if(islandDemo){
   const q=islandCamera(islandDemo)
   move(q.x,q.z,q.a)
   if(q.pitch!=null){state.view=1;state.pitch=q.pitch}
   firstIslandFrame=true
   if(islandDemo==='drive'){
     const car=world.vehicles.find(v=>v.car&&!v.special)
     Object.assign(car,q,{speed:0,steer:0})
     state.ride=car
     state.pitch=.13
   }
   hud.toast(islandDemo==='drive'?'沿桥直行 · E 快速通行':'群岛大桥 · 西礁岛')
 }else if(query.get('controltest')==='1'){
   move(42,95,Math.PI)
   state.showBelt=true
   action.equip(ROD,true)
   hud.toast('海滨沙滩　·　'+(hud.touch?'按住蓄力，松开抛竿':'右键瞄准　·　按住左键，松开抛竿'))
 }else if(query.get('controltest')==='wall'){
   move(homeX+1.21,homeZ+3.77,Math.PI)
   player.deck=true;player.y+=deckHeight(1.21,3.77)
   state.yaw=player.a=Math.PI
   action.equip(ROD,true)
   state.showBelt=true
 }else if(woodsDemo==='1'||woodsDemo==='night'){
   move(48,66.5,0)
   state.pitch=.176
   action.equip(BOW,true)
   wildlife.poseForPhoto()
   hud.toast('海滨林地　·　移动或命中后开始狩猎')
 }else if(query.get('weaponstest')==='1'){
   // Stage-3 capture point. Start in the upstairs armory with the bow ready.
   const x=1.32,z=-2.38
   move(homeX+x,homeZ+z,Math.PI)
   player.deck=true;player.y+=deckHeight(x,z);state.pitch=.066
   action.equip(BOW,true)
   state.showBelt=true
   hud.toast('武器验收　·　弓箭、连招、箭矢回收')
 }else if(demo==='front'){
   move(homeX,homeZ+11.6,0)
   state.pitch=-.425
 }else if(demo==='tea'||demo==='book'){
   move(homeX+(demo==='tea'?-3.08:-5.98),homeZ+(demo==='tea'?1.62:-.072),0)
   home.use(true)
 }else if(['table','desk','shower','wc','robe','catch','trophy','fridge','stove'].includes(demo)){
   const [x,z]=({table:[2.81,3.63],desk:[-1.39,-3.35],shower:[-6.08,-3.14],wc:[-5.05,-3.2],
     robe:[5.44,-1.23],catch:[-5.86,1.35],trophy:[3.28,1.18],fridge:[5.19,3.93],stove:[5.32,1.53]})[demo]
   move(homeX+x,homeZ+z,0)
   home.use(true)
 }else if(demo==='stairs'){
   move(homeX+stair.x,homeZ+2.21,0);state.pitch=-.24
 }else if(demo==='armory'||demo==='vault'||demo==='port'){
   const x=demo==='port'?5.59:1.32,z=demo==='port'?3.46:demo==='vault'?-2.38:.22
   move(homeX+x,homeZ+z,demo==='port'?Math.PI:.16)
   player.deck=true;player.y+=deckHeight(x,z);state.pitch=.066
   if(demo==='port'){state.view=1;state.pitch=.154}
 }else if(demo==='1')home.arrive()
 else hud.toast(hud.touch?'左摇杆移动 · 菜单召唤机甲，靠近点上机':'WASD 移动 · I 召唤机甲 · F 上机')
 requestAnimationFrame(frame)
}
start().catch(err=>{
 id('loading').textContent='加载失败，请使用支持 WebGL 2 的 Chrome 或 Edge 打开。'
 console.error(err)
})
