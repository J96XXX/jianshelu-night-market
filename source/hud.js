import {nightTrip,travelPrompt,bridgeDistance,tripHint} from './nightTrip.js'
import {spread,conePixels} from './fireControl.js'
import {islandName,data as islandData,bridgeEnd} from './island.js'
import {advancePlan,crossingTurn,drawIsland,drawBridge,stops,toIsland,toPort} from './islandRadar.js'
import {inWoods} from './wildlife.js'
import {promptText,touchAction} from './hints.js'
import {point,firstSteps,gamePin,refresh,nextTurn,walkGuide,arrivedAt} from './guidance.js'
import {STORY_DEFS} from './stories.js'
import {available,schedule} from './streetGames.js'
import {clockText,skies} from './climate.js'
import {inPort,harbor,gateX,gateZ,offsetX,offsetZ,streetGate,roadZ,approachX,onCoast,road,roadEnd,trail} from './portGround.js'
import {homeGuide,homeX,homeZ,back,front} from './residence.js'
import {drawHarborMap} from './harborRadar.js'
import {weapons,keys,codeFor,BOW,CLUB,ROD,LIGHT,MACHETE,bowPower,allowed} from './equipment.js'
import {sin,cos,abs,PI,wrap} from './world.js'
export const id=s=>document.getElementById(s)
const icons=[
 'M23 6h6v12h-6zm7-2h7v14h-7zm8 2h6v12h-6zm7 2h6v11h-6zM19 18l3-5v7h15v4H26l3 5h10v-9h12v6l-7 8H29L19 24z',
 'M10 9h48v9H34l-4 8h-8l-2 7H10l6-14h-6zm14 10-2 5h6l3-5z',
 'M2 15l15-2V9h31v3h12v3h6v3H46l2 14h-7l-3-13H27l-4 11h-7l2-12H9l-7 7zm23-9h9v3h-9z',
 'M1 14h33V11h29v2h6v3H46v4H32l-1-2h-8l-4 5H13l2-5-13 8z',
 'M2 15h14l4-5h22l4 3h22v4H49l-3 5h-5l-2-5H27l-4 11h-6l3-11H11l-9 7zM26 7h12v3H26z',
 'M4 16h12l4-6h26l6 2h14v7H50l-4 4H30l-3 8h-7l2-8H10l-6 4zm18-3h18v3H22z',
 'M2 12h16l4-5h28l8 4h10v11H58l-8 5H24l-3 7h-7l2-8H6l-4 4zm30 2a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
 'M9 2Q44 18 9 36L14 30Q33 19 14 8ZM11 5L2 19l9 14L5 19zM2 18h51v-4l11 5-11 5v-4H2z',
 'M7 31L52 4q8-4 10 2t-3 8L10 35zm6-6 6-3 5 8-6 3z',
 'M4 31Q40 4 62 5v17l-3 6-3-6 4-1V7Q42 8 7 35zM24 21a6 6 0 1 0 .1 0m0 3a3 3 0 1 1-.1 0',
 'M5 17h29l10-6h6v23h-6l-10-6H5zm48-1 13-6v4l-13 4zm0 5h13v3H53zm0 6 13 3v4l-13-5z',
 'M9 31 28 4l5 3-8 12 27 4-2 7-29-4-7 8z'
]
export function icon(k){
 return '<svg viewBox="0 0 70 38"><path fill-rule="evenodd" d="'+icons[k]+'"/></svg>'
}
function guide(parts){
 return parts.map(([k,name])=>'<kbd>'+k+'</kbd>'+name).join('')
}
function write(key,value){
 const el=id(key)
 if(el.textContent!==value)el.textContent=value
}
function hide(key,value){
 const el=id(key)
 if(el.hidden!==value)el.hidden=value
}
export function createHUD(world,state){
 const ctx=id('map').getContext('2d')
 const download=id('osmData')
 download.href='#'
 download.onclick=()=>{
   const url=URL.createObjectURL(new Blob([JSON.stringify(islandData)],{type:'application/json'}))
   download.href=url
   setTimeout(()=>URL.revokeObjectURL(url),2000)
 }
 const dial=id('dial')
 const coarse=matchMedia('(pointer:coarse)')
 const extra=id('extraTouch')
 let prevTouch,prevExtra
 id('keyHelp').open=!coarse.matches&&matchMedia('(min-width: 721px)').matches
 const destinations=[['街口花拱门',42],['煎饼摊',25.65],['铁板鱿鱼',-17.95],['中国银行',-48.45],['自选糖水铺',-117.04],['步行广场',-177],
   ...STORY_DEFS.map(d=>[d.name+' · '+d.role,d.z,d.x])].sort((a,b)=>b[1]-a[1])
 for(const stop of destinations){
   if(stop.length>2)continue
   const stall=world.stalls.find(s=>abs(s.z-stop[1])<.02)
   const door=world.doors.find(d=>abs(d.z-stop[1])<.02)
   stop.push(stall?.x??(door?door.side*6.17:0))
 }
 const trip=nightTrip(['回家 · 恶搞之家',front,homeX,true])
 function continueTrip(){
   if(!trip.next)return
   navigate(trip.next)
   destination.tour=trip.number
 }
 id('tourRoute').onclick=()=>{continueTrip();id('resume').click()}
 let counter='',turn
 function navigate(stop,stall,precise){
   state.festival?.track(-1)
   destination=point(stop)
   if(stall)destination.openStall=stall
   const v=stop.vehicle
   if(v)Object.assign(destination,{vehicle:v,vx:v.x,vz:v.z,va:v.a})
   if(precise)destination.precise=true
   if(destination.home)destination.guide=homeGuide(world)
 }
 state.festival?.connect((stop,stall,job)=>{
   navigate(stop,stall)
   destination.job=job
 },job=>{if(job===null||destination?.job===job)destination=null})
 function follow(goal){state.festival?.track(-1);destination=refresh({follow:goal},world,state)}
 const slots=weapons.map((w,i)=>{
   const slot=document.createElement('div')
   slot.className='slot'
   const a=i*PI*2/weapons.length
   slot.style.left=(50+sin(a)*36)+'%'
   slot.style.top=(50-cos(a)*36)+'%'
   slot.innerHTML=icon(i)+'<b>'+keys[i]+' '+w.name+'</b>'
   dial.appendChild(slot)
   return slot
 })
 const belt=id('belt')
 const buttons=weapons.map((w,i)=>{
   const b=document.createElement('button')
   b.type='button'
   b.setAttribute('aria-label',w.name)
   b.title=keys[i]+' · '+w.name
   b.innerHTML=icon(i)+'<span>'+keys[i]+'</span><small>'+['徒手','手枪','冲锋','霰弹','步枪','脉冲','冲击','弓箭','短棍','钓竿','手电','砍刀'][i]+'</small>'
   belt.appendChild(b)
   return b
 })
 function bindSlots(run){
   buttons.forEach((b,i)=>b.onclick=()=>run(codeFor(i)))
 }
 let beltState=-1,beltUntil=0
 function updateBelt(touch,gun){
   const revision=state.pack.revision*64+gun*4+(state.ride?2:0)+(touch?1:0)
   if(revision!==beltState){
     if(beltState>=0)beltUntil=state.time+1.55
     beltState=revision
     buttons.forEach((b,i)=>{
       b.hidden=!state.pack.has(i)||!allowed(i,state.ride)
       b.setAttribute('aria-pressed',i===gun?'true':'false')
     })
     if(touch&&buttons[gun]){
       belt.hidden=false
       const active=buttons[gun]
       belt.scrollLeft=active.offsetLeft-(belt.clientWidth-active.offsetWidth)/2
     }
   }
   const hideBar=!!(state.boarding||state.seat||state.down||!touch&&(state.time>=beltUntil&&!state.showBelt||state.fishing||id('hud').hidden))
   if(belt.hidden!==hideBar)belt.hidden=hideBar
 }
 const label=document.createElement('em')
 label.innerHTML='松开 Tab<br>装备'
 dial.appendChild(label)
 function select(k){
   slots.forEach((s,i)=>{
     s.classList.toggle('active',i===k)
     s.classList.toggle('absent',!state.pack.has(i)||!allowed(i,state.ride))
   })
   label.innerHTML=!state.pack.has(k)?'未携带<br>二楼取用':!allowed(k,state.ride)?'请先下车<br>或收板':weapons[k].name+'<br>松开 Tab 装备'
 }
 let toastUntil=0,prevWeapon='',prevMode='',prevPrompt='',destination=null,prevBuffs=''
 function toast(msg){id('toast').textContent=msg;toastUntil=state.time+2.7}
 function menu(on){
  id('overlay').hidden=!on
  if(!on)return
  const preview=id('mapPreview').getContext('2d')
  preview.clearRect(0,0,440,440)
  preview.drawImage(id('map'),0,0)
  id('places').replaceChildren()
  id('hits').textContent=state.hits+' / '+state.targets.length
  id('eaten').textContent=state.tasted.size+' / '+world.stalls.length
  const doneStories=Object.values(state.stories||{}).filter(v=>v==='done').length
  if(id('stories'))id('stories').textContent=doneStories+' / 4'
  if(id('coins'))id('coins').textContent='¥ '+(state.coinsCollected||0)
  const {stop:next,title,tip,free}=firstSteps(world,state,coarse.matches)
  const tour=id('tourRoute')
  tour.hidden=!trip.next
  if(trip.next)tour.textContent=(destination?.tour?'继续':trip.number===1?'开始':'接着走')+'夜游　'+trip.number+'/5　'+trip.next[0]+'　↗'
  id('tourTicket').classList.toggle('complete',!trip.next)
  id('tourTicket').textContent=trip.number===1?'花拱门 → 丰城港 → 大桥 → 西礁岛 → 回家':(trip.next?'已到过　':'夜游票根　')+trip.ticket
  id('tripTitle').textContent=title
  id('tripTip').textContent=tip
  const quick=id('freeRoute')
  quick.hidden=true
  quick.onclick=null
  const taste=id('tasteRoute')
  taste.hidden=!next||!!free
  if(next){
    taste.textContent='去买　'+next[0]
    taste.onclick=()=>{follow('food');id('resume').click()}
  }
  const track=id('wishRoute')
  track.hidden=!state.tracked
  if(state.tracked){
    track.textContent='心愿导航　'+state.social.wishLabel()
    track.onclick=()=>{follow(state.tracked);id('resume').click()}
  }
  const list=id('playList')
  list.replaceChildren()
  const distanceTo=p=>Math.hypot(p.x-state.player.x,p.z-state.player.z)
  let stamps=0
  for(const p of [...state.hosts].sort((a,b)=>distanceTo(a.storyDef)-distanceTo(b.storyDef))){
    const {game,storyDef:d}=p
    const wins=state.gameWins?.[d.id]?.reduce((a,b)=>a+b,0)||0
    if(wins)stamps++
    const open=available(game,state.climate.sky.hour)
    const b=document.createElement('button')
    if(!open)b.className='rest'
    b.innerHTML='<div>'+game.title+' · '+d.name+(wins?' ✓ '+wins+'胜':'')+'<small>'+game.place+'　'+schedule(game)+'</small></div><b>'+(open?Math.round(distanceTo(d))+' m':'休息中')+'</b>'
    const play=quick=>{
      state.festival?.track(-1)
      destination=gamePin(p,state.climate.sky.hour,quick)
      id('resume').click()
    }
    b.onclick=()=>play(false)
    if(free&&open&&quick.hidden){
      quick.hidden=false
      quick.textContent='免费挑战　'+game.title+' · '+d.name
      quick.onclick=()=>play(true)
    }
    list.append(b)
  }
  id('panel').scrollTop=0
  id('resume').focus({preventScroll:true})
  id('playSummary').textContent='夜市小游戏 · 集章 '+stamps+'/4　导航'
  const remote=state.player.z>=bridgeEnd
  const dock=inPort(state.player.x)
  const route=id('islandRoute')
  route.textContent=remote?'群岛大桥 · 返回丰城港':'群岛大桥 · 前往西礁岛'
  route.onclick=()=>{navigate(remote?toPort:toIsland);id('resume').click()}
  id('portDrive').textContent=(islandName(state.player)?'返港导航':dock?'返街导航':'港口导航')+(coarse.matches?'':'　P')
  const places=dock?[['建设路夜市 · 出口',gateZ,gateX],['中央栈桥 · 海钓',24.6,2],['西栈桥 · 海钓',24.6,-22],['东栈桥 · 海钓',24.6,28],['汽车停放区',-30,12],['仓库环路',-24,5],['望江巷 · 坡屋',-32,-41],['灯塔防波堤',44,62],['防波堤入口',-.5,62]]:[['丰城港 · 入口',roadZ,approachX],['海滨沙滩',89,45],['林间小径',trail(48),48],...destinations]
  places.push(['海滨弯道',roadZ-(dock?offsetZ:0),dock?-offsetX:0])
  if(remote)places.length=0
  for(const [name,q] of stops)places.push([name,q.z-(dock?offsetZ:0),q.x-(dock?offsetX:0)])
  for(const [name,z,x] of places){
    const btn=document.createElement('button')
    const stop=point([name,z+(dock?offsetZ:0),dock?x+offsetX:x])
    btn.innerHTML=name+'<span>'+Math.round(distanceTo(stop))+' m</span>'
    btn.onclick=()=>{state.festival?.track(-1);destination=stop;id('resume').click()}
    id('places').appendChild(btn)
  }
  if(destination){
   const btn=document.createElement('button')
   btn.textContent='取消导航'
   btn.onclick=()=>{state.festival?.track(-1);destination=null;id('resume').click()}
   id('places').appendChild(btn)
  }
 }
 function map(p,yaw){
   ctx.clearRect(0,0,440,440)
   ctx.save()
   ctx.translate(220,192)
   ctx.beginPath();ctx.arc(0,0,177,0,PI*2)
   ctx.strokeStyle='#fffb';ctx.lineWidth=5;ctx.stroke();ctx.clip()
   ctx.fillStyle='#10121cdf';ctx.fillRect(-184,-184,368,368)
   ctx.save()
   ctx.rotate(-yaw)
   if(p.z>142)drawIsland(ctx,p,turn,world,state.ride)
   else if(p.x>approachX-14){
     ctx.scale(3.5,3.5)
     const local={x:p.x-offsetX,z:p.z-offsetZ}
     ctx.translate(-local.x,-local.z)
     const home=destination?.home
     drawHarborMap(ctx,destination?null:local,harbor,world.vehicles,state.ride)
     ctx.save();ctx.translate(-offsetX,-offsetZ);drawBridge(ctx);ctx.restore()
     const x=homeX-offsetX,z=homeZ-offsetZ
     if(destination&&turn){
       ctx.strokeStyle='#ffdd7b';ctx.lineWidth=.62
       ctx.beginPath();ctx.moveTo(local.x,local.z);ctx.lineTo(turn.x-offsetX,turn.z-offsetZ)
       if(home&&turn.x===homeX&&Math.abs(turn.z-homeZ)<11)ctx.lineTo(x,z)
       ctx.stroke()
     }
     ctx.fillStyle='#ffdc88';ctx.strokeStyle='#402812';ctx.lineWidth=.46
     ctx.beginPath();ctx.moveTo(x-2.52,z);ctx.lineTo(x,z-2.25);ctx.lineTo(x+2.52,z)
     ctx.lineTo(x+1.8,z);ctx.lineTo(x+1.8,z+1.96);ctx.lineTo(x-1.8,z+1.96)
     ctx.lineTo(x-1.8,z);ctx.closePath();ctx.fill();ctx.stroke()
     ctx.fillStyle='#774426';ctx.fillRect(x-.55,z+.31,1.1,1.48)
   }else drawStreet(p)
   ctx.restore()
   drawPlayer(p,yaw)
   ctx.restore()
 }
 function drawStreet(p){
   ctx.scale(6,6)
   ctx.translate(-p.x,-p.z)
   if(p.z>32||p.x>18){
     ctx.fillStyle='#30634c';ctx.fillRect(9,46,132,33)
     ctx.fillStyle='#cda870';ctx.fillRect(-8,77,134,20)
     ctx.fillStyle='#246686';ctx.fillRect(-9,97,150,44)
     ctx.beginPath()
     for(let x=19;x<97;x++)ctx.lineTo(x,trail(x))
     ctx.strokeStyle='#a99875';ctx.lineWidth=1.6;ctx.stroke()
     ctx.beginPath()
     for(let s=-2;s<roadEnd+140;s++){const q=road(s);ctx.lineTo(q.x,q.z)}
     ctx.strokeStyle='#393e49';ctx.lineWidth=7.4;ctx.stroke()
     ctx.strokeStyle='#ffde79';ctx.lineWidth=.24;ctx.stroke()
   }
   ctx.fillStyle='#625e63'
   ctx.fillRect(-7.41,-195,14.82,261)
   ctx.fillRect(-17.85,-204.9,35.7,36.9)
   ctx.fillRect(-11.18,-168,3.8,4)
   ctx.fillStyle='#343746'
   ctx.fillRect(-4.26,-168,8.52,234)
   ctx.fillRect(-6.38,-204.9,12.76,36.9)
   ctx.fillStyle='#86898c'
   for(let i=-201;i<66;i+=4)ctx.fillRect(-.1,i,.2,2.4)
   ctx.fillStyle='#76ffef'
   ctx.fillRect(-3.7,streetGate-.4,7.4,.8)
   ctx.fillStyle='#ffdc88'
   ctx.fillRect(-4.4,41.8,8.8,.45)
   for(const [x,z] of world.shops){
    if(abs(z-p.z)>36)continue
    ctx.fillStyle='#484758'
    ctx.fillRect(x<0?-15:7.5,z-1.85,7.5,3.65)
   }
   for(const d of world.doors)if(abs(d.z-p.z)<33){
     ctx.fillStyle=d.closed?'#888696':'#77ffcd'
     ctx.fillRect(d.side*7.25-.42,d.z-.84,.84,1.68)
   }
   for(const s of world.stalls){
     if(abs(s.z-p.z)>32)continue
     ctx.fillStyle=s.closed?'#888696':state.tasted.has(s.id)?'#8effc2':'#ffbb53'
     ctx.fillRect(s.x-.61,s.z-1.02,1.22,2.04)
   }
   // Folding tables & stools (sit to eat)
   if(world.tables)for(const tb of world.tables){
     if(abs(tb.z-p.z)>32)continue
     ctx.fillStyle='#d99f62'
     ctx.fillRect(tb.x-.45,tb.z-.85,.9,1.7)
   }
   for(const v of world.vehicles){
     if(v===state.ride||abs(v.z-p.z)>32)continue
     ctx.fillStyle=v.series?'#67ffe2':v.label?'#ff9fd2':v.model?'#77edff':'#86b6c6'
     ctx.fillRect(v.x-.53,v.z-.73,1.06,v.car?3.1:1.46)
   }
   // Story NPCs (distinct purple-gold diamond/circle)
   for(const q of world.people){
     if(!q.storyId||abs(q.z-p.z)>40)continue
     ctx.fillStyle=state.stories?.[q.storyId]==='done'?'#8effc2':'#d79bff'
     ctx.beginPath();ctx.arc(q.x,q.z,.95,0,PI*2);ctx.fill()
     ctx.strokeStyle='#ffd365';ctx.lineWidth=.25;ctx.stroke()
   }
   for(const q of state.hosts){
     if(q.offDuty||abs(q.z-p.z)>32)continue
     ctx.save()
     ctx.translate(q.x+(q.storyId?1.65:0),q.z)
     ctx.rotate(PI/4)
     ctx.fillStyle='#64ffe2';ctx.strokeStyle='#153b41';ctx.lineWidth=.25
     ctx.fillRect(-.72,-.72,1.44,1.44);ctx.strokeRect(-.72,-.72,1.44,1.44)
     ctx.restore()
   }
   // Foot patrol and on-site first aid
   if(state.patrol){
     for(const c of state.patrol.officers){
       if(!state.heat||abs(c.z-p.z)>42)continue
       ctx.fillStyle=Math.sin(state.time*12)>0?'#ff4a4a':'#4da6ff'
       ctx.beginPath();ctx.arc(c.x,c.z,1.0,0,PI*2);ctx.fill()
     }
     const amb=state.patrol.rescue
     if(amb?.active&&abs(amb.z-p.z)<42){
       ctx.fillStyle=Math.sin(state.time*10)>0?'#ff4a4a':'#ffffff'
       ctx.beginPath();ctx.arc(amb.x,amb.z,1.05,0,PI*2);ctx.fill()
     }
   }
   // Seated dining citizens (amber dot)
   for(const q of world.people){
     if(!q.sit||q.storyId||abs(q.z-p.z)>32)continue
     ctx.fillStyle='#ffbc6b'
     ctx.beginPath();ctx.arc(q.x,q.z,.42,0,PI*2);ctx.fill()
   }
   // Dropped gold coins
   if(state.coins)for(const c of state.coins){
     if(abs(c.z-p.z)>30)continue
     ctx.fillStyle='#ffe44d'
     ctx.beginPath();ctx.arc(c.x,c.z,.48,0,PI*2);ctx.fill()
   }
   for(const target of state.targets){
     if(target.done)continue
     ctx.fillStyle='#ff6655'
     ctx.beginPath();ctx.arc(target.x,target.z,.78,0,PI*2);ctx.fill()
   }
   if(destination){
    ctx.strokeStyle='#ffe169';ctx.lineWidth=.65
    ctx.beginPath();ctx.moveTo(p.x,p.z)
     if(turn)ctx.lineTo(turn.x,turn.z)
     ctx.stroke()
   }
 }
 function drawPlayer(p,yaw){
   ctx.fillStyle='#ffffff34'
   ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-67,-100);ctx.lineTo(67,-100);ctx.fill()
   ctx.rotate(p.a-yaw)
   ctx.beginPath();ctx.moveTo(0,-23);ctx.lineTo(16,16);ctx.lineTo(0,10);ctx.lineTo(-16,16);ctx.closePath()
   ctx.fillStyle='#f8ffff';ctx.strokeStyle='#23222a';ctx.lineWidth=5;ctx.stroke();ctx.fill()
 }
 let lastHP,lastShock,lastHit,lastRadius
 function update(suggestion,nearStall,canBoard=false){
   if(canBoard&&(!suggestion||suggestion.startsWith('F')))suggestion='F上机 · 海隼 07'
   const {time,player:p,ride,yaw,gun,ammo,hits,tasted}=state
   state.journal.scan()
   state.festival?.tick()
   const dock=inPort(p.x)
   const touch=coarse.matches
   const coastal=onCoast(p.x,p.z)
   const atHome=abs(p.x-homeX)<6.72&&abs(p.z-homeZ)<4.8
   if(p.z>142||suggestion==='E取消快速通行')advancePlan()
   const region=islandName(p),stamp=clockText(state.climate.seconds)
   destination=refresh(destination,world,state)
   if(destination?.tour&&!state.down&&!state.boarding){
     const note=trip.step(destination,p,ride,stamp,atHome)
     if(note){
       destination=null
       continueTrip()
       toast(note)
     }
   }
   if(coastal||destination)suggestion=travelPrompt(suggestion,p,destination,ride,touch)
   const location=region||(atHome?'恶搞之家':dock?'丰城港':inWoods(p.x,p.z)?'海滨林地':coastal?'海滨路':'建设路夜市')
   if(id('locationName').textContent!==location)id('locationName').textContent=location
   const clock=stamp+'　'+skies[state.weather].name+(state.climate.locked?' · 锁定':'')
   if(id('clock').textContent!==clock)id('clock').textContent=clock
   const heatEl=id('heat')
   if(heatEl){
     hide('heat',!state.heat)
     if(state.heat)write('heat','治安热度　'+'★'.repeat(state.heat)+'☆'.repeat(3-state.heat))
   }
   write('district',region?(p.z<bridgeEnd?bridgeDistance(p,destination):p.x<16?'杜瓦尔街':p.z<868?'西礁北岸':'西礁老城'):dock?(p.z>offsetZ?(p.x>offsetX+55?'灯塔防波堤':p.x<offsetX-36?'西沙滩':'木栈桥'):p.z<offsetZ-34?'望江巷':p.z<offsetZ-10?'仓库环路':'滨水码头'):coastal?(p.z>81?'海滨沙滩':p.z<71&&p.x>18?'林间小径':'海滨公路'):state.inside?.name||(state.seat?'桌边小憩':p.z>39?'夜市街口':p.z>9?'服饰街':p.z> -44?'小吃街':p.z> -105?'银行路段':p.z> -168?'茶饮街':'步行广场'))
   if(lastHP!==state.hp){
     lastHP=state.hp
     id('life').style.width=lastHP+'%'
     id('life').style.background=lastHP<=33?'#ffb765':'#92efc0'
   }
   write('hp',state.down?'倒地 · '+Math.ceil(state.down)+' 秒':'生命 '+state.hp)
   if(lastShock!==state.shock){
     lastShock=state.shock
     id('hurt').style.opacity=String(lastShock*1.8)
   }
   const b=state.buffs||{}
   const tags=[]
   if(b.refresh>0)tags.push('清爽 '+Math.ceil(b.refresh)+'s')
   if(b.focus>0)tags.push('提神 '+Math.ceil(b.focus)+'s')
   if(b.clean>0)tags.push('清洁 '+Math.ceil(b.clean)+'s')
   if(b.warmth>0)tags.push('回元 '+Math.ceil(b.warmth)+'s')
   if((state.armor||1)<1)tags.push('外套护体')
   const bText=tags.join('|')
   if(bText!==prevBuffs){
     prevBuffs=bText
     id('buffs').innerHTML=tags.map(t=>'<span>'+t+'</span>').join('')
   }
   const skate=ride?.skate===true
   updateBelt(touch,gun)
   const gear=weapons[gun]
   const mode=(state.seat?'seat':skate?'skate':ride?.car?'car':ride?'ride':state.inside?'store':'walk')+gun+!!state.fishing+!!state.lit+canBoard
   if(mode!==prevMode){
     const usage=gun===ROD?'按住蓄力 · 松开抛竿':gun===BOW?'按住拉弓 · 松开发射':gun===CLUB||gun===MACHETE?'三段连招 · 击退':gun===LIGHT?'开关手电':'射击'
     const onboard=gun?(gear.melee?[]:[['左/右键','开火/瞄准'],['R','换弹']]):[]
     const combat=[['右键','瞄准'],['左键',usage],...(gear.capacity?[['R','换弹']]:[]),['E','互动'],['Tab','装备'],['M','地图']]
     id('guide').innerHTML=guide(state.seat?[['E','起身'],['B','背包用餐'],['WASD','离开']]:
       skate?[['W','蹬地'],['S','刹车'],['A/D','转向'],['空格','跳跃'],...(gear.melee?[['左键',gear.use]]:onboard),['Tab','装备'],['F','收板']]:
       ride?[['WASD','驾驶'],['空格',ride.car?'手刹入弯 · 松开反打':'手刹'],['F','下车'],...onboard,['G','鸣笛'],['M','菜单']]:gun?combat:
       [['WASD','移动'],['E','互动'],['I','召唤机甲'],['F',canBoard?'上机':'上下车'],['B','背包'],['K','滑板'],['Tab','装备'],['M','地图']])
     id('secondary').textContent=state.fishing?'收线':state.inside?'出门':skate?'收板':ride?'下车':canBoard?'上机':'上车'
     id('secondary').hidden=!!state.seat
     document.querySelector('[data-key="KeyK"]').textContent=skate?'收板':'滑板'
     document.querySelector('#touch [data-key="Space"]').textContent=ride&&!skate?'手刹':'跳跃'
     id('aimTouch').hidden=!gun||!!state.seat
     id('reloadTouch').hidden=!gear.capacity
     if(!state.fishing)id('reelTouch').textContent=ride&&!skate&&!gun?'鸣笛':gun===LIGHT&&state.lit?'关灯':gear.use||'攻击'
     prevMode=mode
   }
   const item=skate?(gun?weapons[gun].name+' · 滑板':'街头滑板'):ride?(ride.label||(ride.car?'城市电动汽车':'电动踏板车')):weapons[gun].name
   if(item!==prevWeapon){
     id('weapon').innerHTML=(ride&&!skate?'':icon(gun))+item
     prevWeapon=item
   }
   const kmh=ride?Math.round(abs(ride.speed)*3.6):0
   const reload=state.reload?(state.reloadPhase==='seat'?'锁定 ':'换弹 ')+Math.ceil(state.reload*10)/10+'s':''
   const bullets=gear.capacity?ammo[gun]+' <small>/ '+state.reserve[gun]+' 备</small>':''
   const gearState=ride?.shifting?'切入倒挡':ride?.speed<0?'倒车':''
   const condition=ride?.car&&ride.driftDistance?'漂移 '+Math.floor(ride.driftDistance)+' · 松刹反打':
     ride?.car&&ride.damage>.01?'车损 '+Math.round(ride.damage*100)+'%':''
   const status=gearState&&condition?gearState+' · '+condition:gearState||condition
   const count=gun===BOW?((state.drawAt==null?'拉弓':Math.round(100*bowPower(state))+'%')+' <small>· 箭 '+(state.arrows??0)+'</small>'):
     gun===LIGHT?(state.lit?'已开启':'已关闭'):ride&&!(skate&&gun)?kmh+' <small>KM/H '+status+'</small>':
     (reload?'<small>'+reload+'</small> ': '')+bullets+(skate?' <small>'+kmh+' KM/H</small>':'')
   if(count!==counter){counter=count;id('counter').innerHTML=count}
   write('money',(ride&&!skate&&gun?weapons[gun].name+'　'+(reload||ammo[gun]+'/'+state.reserve[gun])+'　':'')+'¥ '+state.money)
   const sight=id('reticle')
   hide('reticle',!!state.seat||(!state.aim&&(!!ride||!gun||gear.tool||gun===CLUB||gun===MACHETE)))
   const radius=gear.capacity?conePixels(spread(state),state.viewFov||62,innerHeight):11
   if(lastRadius!==radius){
     lastRadius=radius
     sight.style.setProperty('--gap',(3-radius)+'px')
   }
   sight.classList.toggle('ads',!!state.ads)
   const danger=state.damageUntil>time
   hide('incoming',!danger)
   if(danger){
     const indicator=id('incoming')
     indicator.style.transform='translate(-50%,-50%) rotate('+(state.damageFrom-yaw)+'rad)'
     indicator.style.opacity=Math.min(1,(state.damageUntil-time)*3.5)
   }
   const hit=state.hitUntil>time
   if(hit!==lastHit){
     lastHit=hit
     id('reticle').classList.toggle('hit',hit)
   }
   id('reticle').classList.toggle('fire',state.kick>.08||state.meleeSwing>.08)
   if(prevPrompt!==suggestion||prevTouch!==touch){
     id('prompt').hidden=!suggestion
     id('prompt').innerHTML=promptText(suggestion,touch)
     prevPrompt=suggestion
     prevTouch=touch
   }
   const alt=touch&&touchAction(suggestion||'',coastal,state.inside)
   if(alt!==prevExtra){
     extra.hidden=!alt
     if(alt){
       extra.dataset.key=alt
       extra.textContent=alt==='KeyX'?'出门':alt==='KeyT'?'挑衅':'导航'
     }
     prevExtra=alt
   }
   const total=world.stalls.length,n=tasted.size
   write('score',n===total?'全部完成':n+' / '+Math.min(total,5+5*Math.floor(n/5)))
   hide('streetGoal',coastal||destination?.follow!=='food'||n===total)
   hide('portGoal',!coastal)
   write('portName',location)
   const errand=state.festival?.objective()
   // Keep optional collections in the menu until the player opts in.
   const wish=state.social.wishLabel()
   const due=state.festival?.due()
   const objective=destination?.tour?'夜游 '+destination.tour+'/5 · '+tripHint(destination.tour,p,ride,touch):errand||wish||(destination?.follow==='food'&&n<total?
     '再购 '+(5-n%5)+' 家新摊返 ¥30':
     p.deck?(touch?'枪墙旁点互动存取装备':'靠近枪墙按 E 存取装备'):
     atHome&&!destination&&trip.number===1&&time>3&&time<18?tripHint(0,p,ride,touch):
     atHome?(touch?'木梯上二楼 · 枪墙旁点互动':'木梯上二楼 · 枪墙旁按 E'):
     inWoods(p.x,p.z)?(touch?'按住拉弓 · 松开发射 · 靠近拾取':'8 弓 · 9 短棍 · B 背包食用或出售'):
     gun&&!gear.tool&&hits<state.targets.length?'金星气球　'+hits+' / '+state.targets.length:
     due?(touch?'菜单':'M')+' · 全城点灯可领 ¥'+due:'')
   write('objective',objective)
   let label=''
   turn=null
   if(destination){
     const d=destination
     const dz=(d.home&&p.z<homeZ?back:d.z)-p.z,dx=d.x-p.x
     const distance=Math.hypot(dx,dz)
     const insideHome=d.home&&abs(dx)<6.9&&p.z<=front&&p.z>=back
     // A second, nearer stall can own the E prompt inside this radius.
     const arrived=insideHome||((ride||!d.openStall||d.openStall===nearStall)&&arrivedAt(d,p,ride,distance))
     if(d.tour&&d.home&&!atHome&&distance<2.8){
       turn={x:homeX,z:homeZ}
       label=ride?(ride.skate?'收板后进屋':'下车后进屋'):'穿过门厅进屋'
     }else if(arrived&&!d.tour&&!d.follow&&!(ride&&(d.host||d.precise||d.openStall))){
       toast('已到达 · '+d.name)
       destination=null
     }else{
       if(!d.home&&!ride&&!d.guide)d.guide=walkGuide(world,d)
       if(ride&&!d.home)d.guide=null
       // undefined belongs to the mainland. null is an island search
       // still running and must never start a second route across water.
       turn=arrived?d:crossingTurn(p,d,ride)
       if(turn===undefined)turn=d.home?d.guide(p,ride,time):ride?nextTurn(p,d):d.guide(p,time)
       if(p.deck&&!d.home){turn=null;label='沿木梯下楼 · '+d.name}
       else if(arrived)label=d.name+' · '+(ride?skate?'先收板':'先下车':'就在附近')
       else if(turn?.walk&&Math.hypot(turn.x-p.x,turn.z-p.z)<4)label=d.name+' · 请下车步行'
       else if(turn===false)label=d.name+' · 前方受阻，请稍等或绕行'
       else if(!turn)label=(d.home?'回家':d.name)+(ride?' · 正在查找行车路线':' · 正在查找步行路线')
       else{
         const a=wrap(Math.atan2(turn.x-p.x,p.z-turn.z)-yaw)
         label=['↑','↗','→','↘','↓','↙','←','↖'][(Math.round(4*a/PI)+8)%8]+'　'+d.name+'　'+Math.round(distance)+' m'
       }
     }
   }
   if(time>toastUntil){
     const flash=!state.fishing&&!state.down&&!state.sleep&&state.festival?.takeNotice()
     const news=!flash&&!state.fishing&&!state.down&&!state.sleep&&state.journal.takeNotice()
     if(flash)toast(flash)
     else if(news)toast(news+(coarse.matches?' · 菜单看漫游册':' · M 看漫游册'))
     else write('toast','')
   }
   write('waypoint',label)
   map(p,yaw)
 }
 return {menu,toast,update,select,bindSlots,navigate,follow,get touch(){return coarse.matches}}
}
