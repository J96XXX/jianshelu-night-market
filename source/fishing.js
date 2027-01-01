import {ROD} from './equipment.js'
import {fishingPeriod} from './climate.js'
import * as T from 'three'
import {castLine,tickLine,strikeLine,species,prepareLine,chargeLine,grades,saleValue,pierTips,pierX} from './anglingRules.js'
import {createAnglingRig} from './anglingRig.js'
import {createAnglingHud} from './anglingHud.js'
import {loadCatches} from './fishModels.js'
import {pierStop} from './journal.js'
import {offsetZ,offsetX,castSite,openWater} from './portGround.js'
import {cameraJolt,joltRotation} from './handFeel.js'

const id=s=>document.getElementById(s)
const ended=f=>f.phase==='caught'||f.phase==='miss'
const strikeKeys=['KeyE','Space','Fire']
const logKey='jl.angler.records.v1'
const priceKey='jl.angler.prices.v1'

export async function createFishing({scene,camera,hero,state,world,sound,hud,resetInput}){
 const panel=createAnglingHud()
 const rig=createAnglingRig(scene,offsetZ,offsetX,openWater)
 const catches=await loadCatches(scene)
 const p=state.player,hand=new T.Vector3()
 const records={},prices={}
 // Keep historical weight records. Quality prices are per species, excluding extras.
 try{
   const saved=JSON.parse(localStorage.getItem(priceKey))
   for(const sp of species){
     prices[sp.id]=grades.map((_,i)=>{
       const v=saved?.[sp.id]?.[i]
       return Number.isInteger(v)&&v>0&&v<=87?v:0
     })
   }
 }catch{}
 try{
   const saved=JSON.parse(localStorage.getItem(logKey))
   for(const fish of species){
     const kg=saved?.[fish.id]
     if(Number.isFinite(kg)&&kg>0&&kg<=4)records[fish.id]=kg
   }
 }catch{}
 const bag=Object.assign(state.pack.fish,{total:species.length,best:0,seen:0})
 let shownPeriod
 function inventory(){
   // A price can survive when the separate weight record is unavailable.
   // Never infer a weight, and keep the menu buttons stable on repeated pauses.
   id('fishSale').textContent=bag.count?'出售 '+bag.count+' 尾　¥'+bag.value:'鱼篓为空'
   id('fishSale').disabled=!bag.count
   const period=fishingPeriod(state.climate.sky)
   if(period===shownPeriod)return
   shownPeriod=period
   const tips=pierTips(period)
   const known=sp=>records[sp.id]||prices[sp.id]?.some(Boolean)
   bag.seen=species.filter(known).length
   bag.best=Math.max(0,...Object.values(records))
   bag.gold=species.filter(sp=>prices[sp.id]?.[2]).length
   const filled=bag.filled=species.reduce((n,sp)=>n+(prices[sp.id]?.filter(Boolean).length||0),0)
   id('fishBook').textContent='海钓图鉴 '+bag.seen+'/'+bag.total+' · 品质 '+filled+'/'+(bag.total*grades.length)
   id('fishHint').textContent=({rain:'雨中',dusk:'晨昏',day:'白天',night:'夜间'})[period]+' · 按当前天色推荐三桥中占比最高的钓点，抵达时可能变化。蓄力 65% 银星，90% 金星。本次在桥上起鱼打勾，点桥名导航。'
   function pin(spot,text){
     const b=document.createElement('button')
     b.textContent=text
     b.onclick=()=>{
       hud.navigate(pierStop(spot),null,true)
       id('resume').click()
     }
     return b
   }
   id('piers').replaceChildren(...Object.keys(pierX).map(name=>
     pin(name,(state.journal?.piers.has(name)?'✓ ':'○ ')+name)))
   id('species').replaceChildren(...species.map((sp,i)=>{
     const line=document.createElement('div'),kg=records[sp.id]
     const num=state.journal?.catches.get(sp.id)||0
     const found=known(sp)
     line.textContent=(sp.rare?'稀有 · ':'')+(found?sp.name+(kg?'　最重 '+kg.toFixed(2)+' kg':' · 重量待收录'):'未发现 · '+(i+1))+(num?' · 本次 '+num+' 尾':'')
     if(found){
       const detail=document.createElement('small')
       const best=grades.map((label,i)=>prices[sp.id]?.[i]?label+' ¥'+prices[sp.id][i]:'').filter(Boolean)
       detail.textContent=best.length?'最高售价　'+best.join(' · '):'旧纪录 · 品质待收录'
       line.append(detail)
     }
     const {spot,percent}=tips[i]
     line.append(pin(spot,'导航 · '+spot+' 约 '+percent+'%'))
     line.className=found?'known':''
     return line
   }))
 }
 inventory()
 let f=null,noticeEnd=0,phase='',oldView=0,oldHud=false
 let aim,oldYaw,oldPitch,oldAngle,oldPortrait
 function near(){
   if(state.ride||state.seat||state.down||state.inside||state.inHand)return null
   return castSite(p,state.yaw)
 }
 function announce(text){
   id('fishNotice').textContent=text
   noticeEnd=state.time+2.7
 }
 function sell(){
   const value=state.pack.sell()
   if(!value){announce('鱼篓是空的');return}
   if(f?.phase==='caught')f.sold=true
   id('sellTouch').hidden=true
   inventory()
   sound.click();sound.note(750,1190,.17,.12)
   const msg='鱼获已售　+¥'+value+'　·　余额 ¥'+state.money
   if(f)announce(msg)
   else {state.refreshJournal?.();hud.toast(msg);id('fishSale').textContent='已售出　+¥'+value}
 }
 id('fishSale').onclick=sell
 function onPhase(){
   if(!f||phase===f.phase)return
   phase=f.phase
   id('sellTouch').hidden=!ended(f)||bag.count===0
   id('reelTouch').textContent=ended(f)?'再抛':phase==='ready'?'蓄力':phase==='charge'?'松开抛':
     phase==='reel'?'上提':phase==='bite'?'提竿！':'等咬钩'
   if(phase==='wait')sound.fish('float_in',p,aim,f)
   if(phase==='nibble')sound.note(460,275,.09,.045)
   if(phase==='bite'){
     cameraJolt(state,.105,Math.sin(state.time*4.7))
     sound.note(680,1350,.21,.14,'sine',0,{rank:3})
     sound.fish('bite',p,aim,f)
   }
   if(phase==='miss')sound.note(285,116,.17,.09)
   if(phase==='caught'){
     cameraJolt(state,.06,Math.sin(state.time*3.2))
     state.journal?.land(f.fish,f.site)
     if(!state.pack.land(f.fish)){
       f.sold=true
       announce('背包已满　·　本尾已自动售出 +¥'+saleValue(f.fish))
     }
     records[f.fish.id]=Math.max(records[f.fish.id]||0,f.fish.kg)
     const {id:kind,grade,price}=f.fish
     const best=prices[kind]||(prices[kind]=[0,0,0])
     best[grade]=Math.max(best[grade],price)
     try{
       localStorage.setItem(logKey,JSON.stringify(records))
       localStorage.setItem(priceKey,JSON.stringify(prices))
     }catch{}
     shownPeriod=undefined
     inventory()
     id('sellTouch').hidden=!bag.count
     sound.fish('land_fish',p,aim,f)
     state.dialogue?.caught(f.fish)
     sound.note(450,1320,.32,.12)
   }
 }
 function ready(){
   id('fishNotice').textContent=''
   state.fishing=f=prepareLine(aim.spot,aim.min)
   f.site=aim.name
   onPhase()
 }
 function cancelCharge(source){
   if(f?.phase==='charge'&&(!source||f.source===source))stop()
 }
 function release(code){
   if(f?.phase!=='charge'||f.source!==code)return
   document.body.classList.remove('chargingE')
   const period=state.climate?fishingPeriod(state.climate.sky):state.weather
   state.fishing=f=castLine(aim.spot,period,Math.random,f.power,aim.min)
   f.site=aim.name
   sound.fish('cast',p,aim,f)
   cameraJolt(state,.045,Math.sin(state.time*5.9))
   if(f.grade===2)sound.note(890,1660,.22,.1)
   onPhase()
 }
 function start(code){
   if(f||state.gun!==ROD||!strikeKeys.includes(code))return
   if(state.ride||state.seat||state.down||state.inside||state.inHand||state.boarding){
     hud.toast('在室外水边站稳后再抛竿')
     return
   }
   aim=castSite(p,state.yaw,true)
   if(!aim){hud.toast(p.deck?'靠近二楼海景窗，按 E 降到底再抛竿':'靠近沙滩、岸边或栈桥，面向水面再抛竿');return}
   oldYaw=state.yaw;oldAngle=p.a;oldPitch=state.pitch
   oldPortrait=state.portrait
   oldView=state.view
   oldHud=id('hud').hidden
   state.reload=state.view=state.kick=0
   state.aim=state.dancing=state.portrait=false
   state.yaw=p.a=aim.a
   document.body.classList.add('fishing')
   document.body.classList.toggle('chargingE',code==='KeyE')
   hud.toast('')
   ready()
   press(code)
 }
 function stop(){
   if(!f)return
   sound.stopLine()
   state.fishing=f=null
   phase=''
   resetInput()
   state.view=oldView
   state.portrait=oldPortrait&&!state.down&&!state.ride
   id('hud').hidden=oldHud
   aim=null
   id('fishNotice').textContent=''
   state.pitch=oldPitch
   state.yaw=oldYaw;p.a=oldAngle
   document.body.classList.remove('fishing','chargingE')
   id('reelTouch').textContent='蓄力'
   panel.update(null,bag)
   rig.root.visible=false
   catches(null,0)
   hud.toast(bag.count?'已收线　·　鱼篓 '+bag.count+' 尾':'已收线')
 }
 function press(code){
   if(['Escape','KeyQ','KeyF','KeyY'].includes(code)){stop();return}
   if(code==='KeyR'&&ended(f)){sell();return}
   if(!strikeKeys.includes(code))return
   if(ended(f))ready()
   if(f.phase==='ready'){
     chargeLine(f)
     f.source=code
   }else strikeLine(f)
   onPhase()
 }
 function advance(dt,down){
   if(!f)return
   if(state.down||state.ride||state.gun!==ROD){stop();return}
   tickLine(f,dt,f.phase==='reel'&&strikeKeys.some(k=>down.has(k)))
   onPhase()
 }
 function view(dt,rain){
   if(!f)return
   const t=state.time
   // Move the boom upward as the nearest point retreats behind a high deck.
   // At 2.15 m before the float, the sight line must clear the 1.9 m quay.
   const wide=innerWidth>innerHeight
   const {dx,dz,edge}=aim
   // On sloping island beaches the last dry sample can be 15 m away.
   // A quay boom would go negative and look back at the player's feet.
   const longCast=aim.bridge||aim.min>6.5
   if(wide!==aim.wide){
     aim.wide=wide
     const lipHeight=2.18,clearance=2.15
     // On a high span look down across the top rail at the shortest
     // retrieve. Keep both the rod grip and the float in the frame.
     const lift=longCast?(p.y+1.8)*(3.6+edge)/(aim.stop-edge):p.y>1?Math.max(0,(lipHeight*(aim.stop+3.12)-clearance*(p.y+2.4))/(clearance+.45*lipHeight)):0
     const boom=longCast?3.12:3.12-.45*lift,side=longCast?.85:wide?1.47:1.06
     let best=-1
     for(const shift of [side,-side,0]){
       const bx=dx*boom+dz*shift,bz=dz*boom-dx*shift
       let d=1
       for(let i=1;i<=28;i++){
         const s=i/28
         if(world.wall(p.x-s*bx,p.z-s*bz,.12,p.y+1.55+s*(.85+lift))){
           d=(i-1)/28;break
         }
       }
       if(d>best){
         aim.eye=new T.Vector3(p.x-d*bx,p.y+1.55+d*(.85+lift),p.z-d*bz)
         aim.showHero=d*Math.hypot(bx,bz,.85+lift)>.76
         best=d
       }
       if(d===1)break
     }
   }
   if(aim.loft){
     // The regular high bridge boom would pierce the ceiling. Look out
     // from the open reveal above the grip, clear of the porch and lamps.
     aim.eye.set(p.x,p.y+1.72,p.z+.32)
     aim.showHero=false
   }
   hero.root.visible=aim.showHero
   camera.position.copy(aim.eye)
   if(aim.loft)camera.lookAt(p.x,p.y-2.1,p.z+aim.stop)
   else if(longCast){
     const target=aim.stop+.8
     camera.lookAt(p.x+dx*target,1.25,p.z+dz*target)
   }else camera.lookAt(p.x+dx*2.9-dz*.23,p.y+.23,p.z+dz*2.9+dx*.23)
   const jolt=joltRotation(state.time,state.cameraKick,state.cameraKickSide)
   camera.rotation.x+=jolt.pitch
   camera.rotation.y+=jolt.yaw
   camera.rotation.z=jolt.roll
   camera.fov=wide?55:70
   camera.updateProjectionMatrix()
   camera.updateMatrixWorld()
   hero.grip.getWorldPosition(hand)
   rig.update(f,hand,p,t,rain,state.night,aim)
   catches(f,dt,t,rig.bobber,camera)
   panel.update(f,bag)
   if(noticeEnd<t&&id('fishNotice').textContent)id('fishNotice').textContent=''
 }
 return {near,start,stop,announce,press,release,cancelCharge,advance,view,inventory,bag,records,prices,rig}
}
