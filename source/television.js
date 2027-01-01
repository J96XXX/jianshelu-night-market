import * as T from 'three'
import {teaPose} from './leisure.js'
import {stations,advanceHome,beginHome,nextHome,flush} from './homeActivities.js'
import {homePanel} from './homePanel.js'
import {sofaSeat,sofaCamera} from './tvSeat.js'
import {channels,tuner} from './tvMedia.js'
import {screen} from './homeLayout.js'

export function television({state,world,camera,sound,bay,X,Z,stage,move,resetInput,stride,hud,fishing}){
 const id=name=>document.getElementById(name)
 const ui=id('tvHud'),info=id('tvInfo'),unlock=id('tvUnlock')
 const caption=id('homeCaption'),title=id('homeTitle'),action=id('homeAction')
 const panel=homePanel(id,state,fishing,cue)
 const buttons=ui.querySelectorAll('.tvGroup button')
 const toTV=new T.Vector3(),forward=new T.Vector3()
 const lens=sofaCamera(camera,X,Z,bay.y,world.wall)
 let infoTimer,report,first,previous,lastIndex,restoreLock=false
 function notice(text){
   if(ui.hidden){hud.toast(text);return}
   info.textContent=text
   info.hidden=false
   clearTimeout(infoTimer)
   infoTimer=setTimeout(()=>info.hidden=true,3900)
 }
 const tv=tuner({
   audio:video=>sound.television(video),
   picture:(...args)=>bay.television.picture(...args),
   changed({seated,index,volume,power,signal,locked}){
     bay.tv=power&&signal!=='off'
     if(state.watching){
       state.watching.power=power
       if(!power||signal!=='playing')state.watching.audible=false
     }
     if(!seated){previous='off';return}
     const ch=channels[index]
     id('tvName').textContent=power?ch.name:'待机'
     id('tvNumber').textContent=power?'CH 0'+(index+1):'OFF'
     id('tvPower').setAttribute('aria-pressed',String(power))
     id('tvValue').textContent=power?volume:'—'
     id('tvWaves').style.display=volume&&power&&!state.muted?'':'none'
     id('tvSound').classList.toggle('silent',!volume||state.muted)
     id('tvSound').title=state.muted?'游戏已静音':'电视音量 '+volume
     id('tvMeter').style.setProperty('--level',(power?volume:0)+'%')
     for(const b of buttons)b.disabled=!power
     if(previous==='playing'&&signal==='snow'&&volume&&!locked&&!state.muted&&lastIndex!==index)
       sound.note(3700,960,.21,.062*volume/100,'noise')
     if(signal==='snow'&&(previous!=='snow'||lastIndex!==index))notice(ch.name+'　《'+ch.title+'》')
     if(!power&&previous!=='off')notice(hud.touch?'轻触电源开机':'空格 开机　·　E 起身')
     previous=signal
     lastIndex=index
     unlock.hidden=!power||!locked||signal==='missing'||state.muted||!volume
   }
 })
 function close(){
   if(state.watching?.activity){
     sound.stopLeisure()
     panel.close()
     ui.dataset.panel=ui.dataset.table=''
     const w=state.watching
     if(w.activity==='wc'&&w.phase==='rising'&&w.leisure&&!w.leisure.paid){
       flush(w.leisure,cue)
     }
     bay.relax()
     ui.dataset.activity=''
   }else tv.leave()
   info.hidden=ui.hidden=true
   clearTimeout(infoTimer)
   if(!state.watching||state.watching.phase!=='rising')document.body.classList.remove('watching')
 }
 const seat=sofaSeat({state,world,X,Z,floor:bay.y+.012,move,resetInput,stride,close,notice,
   depart(){
     // Includes a queued exit after a blocked mid-sit cancellation.
     lens.capture()
     stage.focus()
     if(restoreLock&&stage.requestPointerLock){
       try{stage.requestPointerLock()?.catch(()=>{})}catch{}
     }
   },
   ready(){
     ui.hidden=false
     ui.dataset.phase='seated'
     id('tvStand').textContent='起身'
     const w=state.watching
     if(w.activity){
       if(!w.leisure)beginHome(w)
       if(w.place&&!w.place.top)id('tvStand').textContent='离开'
       if(w.place?.panel){
         ui.dataset.panel='open'
         panel.open(w)
       }
       if(w.leisure.table)ui.dataset.table='true'
       ui.dataset.activity=w.activity
       id('tvKeys').textContent=(w.leisure.action?'空格 '+w.leisure.action:'')+
         (w.leisure.table?'　 F 吃鲜橘':'')+'　 拖动环视　 Z 回正'
       if(w.retry)notice('落脚处被挡住了，请重新起身')
       updateLeisure(w,0)
       return
     }
     id('tvKeys').textContent=tvKeys
     tv.enter(first,!w.retry||w.wasOn!==false)
     const ch=channels[tv.status.index]
     notice(w.retry?'落脚处被挡住了，请重新起身':'《'+ch.title+'》　·　'+report)
     first=undefined
   }
 })
 const tvKeys=id('tvKeys').textContent
 const leisureSound={family:'leisure'}
 function cue(freq,end,seconds,level,type,delay){
   sound.note(freq,end,seconds,level,type,delay,leisureSound)
 }
 function updateLeisure(w,dt){
   const a=w.leisure
   advanceHome(a,dt,state,cue)
   if(w.place?.panel)return
   if(w.caption!==a.caption){
     w.caption=a.caption
     caption.textContent=a.caption
     title.textContent=a.title
     action.textContent=a.kind==='fruit'?'喝茶':a.action
   }
   if(w.locked!==a.locked||w.lastKind!==a.kind){
     w.lastKind=a.kind
     action.disabled=w.locked=a.locked
     id('homeFruit').disabled=a.locked&&a.kind==='fruit'
   }
 }
 function watch(text,instant=false,activity,site){
   const place=stations[site]
   report=text
   first=instant?1:undefined
   if(!instant){lens.capture(state.player,activity,place);activate()}
   if(!seat.start(instant,activity,place))return
   document.body.classList.add('watching')
   restoreLock=!!document.pointerLockElement
   if(restoreLock)document.exitPointerLock()
   if(!instant){
     ui.hidden=false
     ui.dataset.phase='approach'
     id('tvStand').textContent='取消'
   }
 }
 function activate(){
   sound.wake()
   tv.visibility(!document.hidden)
   tv.unlock()
 }
 function command(code){
   if(code==='KeyE'||code==='Escape'){
     if(state.watching?.phase==='rising'||state.watching?.retry)return
     seat.leave()
   }else if(code==='KeyZ'&&state.watching){
     state.watching.eyeX=state.watching.eyeY=0
   }else if(state.watching?.activity){
     const w=state.watching
     if(w.phase==='seated'&&!w.place?.panel){
       if(code==='Space'||code==='ArrowRight')nextHome(w)
       if(code==='KeyF'&&w.leisure.table)nextHome(w,true)
     }
   }else tv.command(code)
 }
 stage.addEventListener('dblclick',()=>{if(state.watching)command('KeyZ')})
 ui.onclick=e=>{
   const b=e.target.closest('button')
   if(!b||b.disabled||!state.watching)return
   activate()
   if(b.dataset.tv)command(b.dataset.tv)
 }
 function pan(dx,dy){
   const w=state.watching
   if(w?.phase!=='seated'||!innerHeight)return
   const clamp=T.MathUtils.clamp
   w.eyeX=clamp(w.eyeX-dx*state.sensitivity/innerHeight,-.19,.19)
   w.eyeY=clamp(w.eyeY+dy*state.sensitivity/innerHeight,-.095,innerHeight<700?.035:.065)
 }
 function view(dt,hero){
   const w=state.watching
   if(w?.leisure?.kind==='tea'&&w.phase==='seated')teaPose(w.leisure)
   lens.view(w,hero)
   if(!bay.tv)return
   bay.television.tick(dt)
   toTV.set(X+screen.x,bay.y+screen.y,Z+screen.z).sub(camera.position)
   const d=toTV.length()
   camera.getWorldDirection(forward)
   w.audible=tv.mix(d,forward.dot(toTV.normalize()),state.muted)
 }
 return {watch,activate,command,pan,view,visibility:tv.visibility,
   tick(dt){
     const rising=state.watching.phase==='rising'
     seat.tick(dt)
     const w=state.watching
     if(w?.activity&&w.phase==='seated')updateLeisure(w,dt)
     if(rising&&w?.retry){
       lens.capture(state.player,w.activity,w.place)
       if(document.pointerLockElement)document.exitPointerLock()
     }
     if(!state.watching)document.body.classList.remove('watching')
   }
 }
}
