import {playbackClock} from './speechMotion.js'
import * as T from 'three'
import {decodeBytes} from './bytes.js'
import {mixer,target} from './audioMixer.js'
import {smooth,unit,groundKind} from './audioScene.js'
import {soundscape} from './soundscape.js'

export function makeSound({sheltered=()=>false,low=(globalThis.navigator?.hardwareConcurrency||8)<=4||
 (globalThis.navigator?.deviceMemory||8)<=4}={}){
 const forward=new T.Vector3(),up=new T.Vector3()
 const voiceTag=document.getElementById('voices')
 const clips=JSON.parse(voiceTag.textContent),decoded=new Map()
 voiceTag.remove?.()
 let ctx,master,m,scene,muted=false,hidden=false,music=true,serial=0,warmed=false
 let coinAt=-1,collisionAt=-1,onlookers
 let volume=1,decoding=false,spoken,utterance,watchdog
 const active=()=>ctx&&!muted&&!hidden&&ctx.state==='running'
 function wake(){
   if(ctx){
     if(!muted&&!hidden)m.unlock()
     if(ctx.state==='suspended'||ctx.state==='interrupted')try{ctx.resume()?.catch(()=>{})}catch{}
     return
   }
   const Context=window.AudioContext||window.webkitAudioContext
   if(!Context)return
   try{
     ctx=new Context()
     master=ctx.createGain()
     master.gain.value=muted||hidden?0:.43
     if(ctx.createDynamicsCompressor){
       const limiter=ctx.createDynamicsCompressor()
       limiter.threshold.value=-4;limiter.knee.value=3;limiter.ratio.value=16
       limiter.attack.value=.003;limiter.release.value=.15
       master.connect(limiter).connect(ctx.destination)
     }else master.connect(ctx.destination)
     m=mixer(ctx,low,master,clips)
     m.speechVolume=volume
     m.music.set(music)
     scene=soundscape(m,step,hit)
     prewarm()
   }catch{
     try{ctx?.close?.()?.catch(()=>{})}catch{}
     ctx=m=scene=null;warmed=false
   }
 }
 function prewarm(){
   if(ctx&&!warmed){
     warmed=true
     m.bank.prime('sneaker','ui_press')
     if(active()){
       note(750,220,.008,0,'noise')
       note(97,39,.008,0,'triangle')
     }
   }
   return {ready:warmed}
 }
 function updateSpatial(camera,state,world,patrol,rain,dt,covered=false){
   if(!active())return
   const L=ctx.listener,t=ctx.currentTime,p=camera.position
   forward.set(0,0,-1).applyQuaternion(camera.quaternion)
   up.set(0,1,0).applyQuaternion(camera.quaternion)
   if(L.positionX){
     target(L.positionX,p.x,t);target(L.positionY,p.y,t);target(L.positionZ,p.z,t)
     target(L.forwardX,forward.x,t);target(L.forwardY,forward.y,t);target(L.forwardZ,forward.z,t)
     target(L.upX,up.x,t);target(L.upY,up.y,t);target(L.upZ,up.z,t)
   }else{
     L.setPosition?.(p.x,p.y,p.z)
     L.setOrientation?.(forward.x,forward.y,forward.z,up.x,up.y,up.z)
   }
   scene.update(camera,state,world,dt,rain,covered)
 }
 function note(freq,end,seconds,level,type='sine',delay=0,extra){
   if(active())return m.source({freq,end,seconds,level,type,delay,...extra})
 }
 function noteAt(x,y,z,...args){
   const [freq,end,seconds,level,type,delay]=args
   note(freq,end,seconds,level,type,delay,{position:{x,z},y,bus:'outside'})
 }
 function hit(name,o){
   if(!active())return
   if(o.family==='shout'){
     if(!volume||spoken||decoding)return
     o={...o,level:o.level*volume}
   }
   const buffer=m.bank.hit(name)
   if(buffer)return m.source({...o,buffer})
 }
 function step(p,wet,other=false,blocked=false){
   if(!active())return
   const room=other?null:scene.area?.room,kind=groundKind(p,room)
   const y=p.y??p.actor?.root?.position.y??0
   const rate=.97+Math.random()*.06
   const o=other?{position:p,y:y+.1,bus:'outside',family:'passerby',rank:0,level:.175,blocked}:
     {rank:1,level:.29,family:'foot'}
   const freq=({soil:260,sand:710,wood:338,road:445})[kind]*rate
   if(kind!=='road'||!hit(other?'passerby':'sneaker',{...o,rate}))
     note(freq,kind==='sand'?235:102,kind==='sand'?.175:.127,o.level,kind==='wood'?'triangle':'noise',0,o)
   if(kind==='road'&&wet>.01&&!room&&!sheltered(other?{x:p.x,y,z:p.z}:p)){
     const level=o.level*wet*.64
     if(!hit('wet_step',{...o,rate,level}))note(2400*rate,460,.114,level,'noise',.012,{...o,level})
   }
 }
 function shot(k){
   if(!active())return
   m.duck('impact')
   const rate=[1,1,1.32,.79,1.09][k]||1
   if(!k||!hit('shot',{family:'shot',level:.72,rate,hz:k===3?4200:13000}))
     note([750,5600,6800,3700,8700][k]||5600,220,k===3?.55:k===2?.14:.26,k?.82:.38,'noise',0,{family:'shot'})
   note(k===3?131:k?171:97,39,k===2?.128:.24,k===3?.65:k?.48:.35,'triangle',0,{family:'thump'})
 }
 function collision(impact){
   if(!active()||ctx.currentTime<collisionAt)return
   collisionAt=ctx.currentTime+.18
   m.duck('impact')
   const level=.53*10**((-9+9*unit((impact-2.3)/7.7))/20)
   if(!hit('barrier',{level}))note(338,60,.3,level,'noise')
 }
 function dispute(p,strong,watch,traffic){
   if(!active())return
   if(!traffic){
     const o={position:p,bus:'outside',family:'bump',level:strong?.43:.34,rate:strong?.95:1}
     if(!hit('bump',o))note(strong?390:510,84,.21,o.level,'noise',0,o)
   }
   if(watch&&!m.talking)onlookers=hit('onlookers',{position:watch,bus:'stalls',rank:0,family:'shout',level:.26})
 }
 function alert(p){
   if(!active())return
   m.duck()
   const o={position:p,y:1.5,rank:3,level:.29}
   const whistle=hit('whistle',o)
   if(!whistle)note(2200,1450,.28,.22,'triangle',0,{...o,level:.22})
   note(1950,2450,.18,whistle?.07:.18,'sine',.05,{rank:3})
 }
 function fish(id,p,aim,f){
   if(!active())return
   const position={x:p.x+aim.dx*f.distance,z:p.z+aim.dz*f.distance}
   const o={position,y:.1,family:'water',level:.32,rank:id==='bite'?3:2}
   if(id==='bite')m.duck()
   if(id==='cast'){
     const rate=.94+.12*f.power
     if(!hit('cast',{level:.24,rate}))note(220*rate,790*rate,.23,.075,'noise')
   }else if(!hit(id,o)&&id!=='land_fish'){
     if(id==='bite')note(620,95,.26,.24,'noise',0,{...o,level:.24})
     else note(780,100,.21,.28,'noise',0,{...o,level:.28})
   }
 }
 function click(id='ui_press'){
   if(!active())return
   if(!hit(id,{level:.19}))note(id==='dig'?760:id==='stone'?1360:1980,330,.046,.081,'noise')
 }
 function silence(){
   serial++
   decoding=false
   clearTimeout(watchdog)
   spoken?.finish('cancel')
   m?.stop('voice')
   m?.speech(false)
   if(utterance){
     utterance=null
     try{window.speechSynthesis?.cancel()}catch{}
   }
 }
 // All foreground speech, including the original interactive lines, owns
 // one slot. Cancellation invalidates even a still-pending decode.
 function line(id,p,start,end,valid,field=false,interactive=false){
   if(!active()||!volume||decoding||m.talking||spoken)return
   if(p?.cast&&(!id.startsWith(p.cast.code+'/')||!clips[id]))return
   const cue=spoken={finish,interactive}
   // A stopped mobile context can swallow onended even though decoding
   // completed. Retire the source and release ducking in that case too.
   let timeout=setTimeout(()=>finish('missing'),1200)
   function finish(reason){
     if(spoken!==cue)return
     spoken=null
     clearTimeout(timeout)
     if(cue.playing)m.speech(false)
     end(reason)
   }
   async function play(){
     try{
       const buffer=await m.bank.dialogue(id)
       if(spoken!==cue)return
       clearTimeout(timeout)
       if(valid&&!valid())return finish('cancel')
       if(!buffer||!(buffer.duration>0)||!active())return finish('missing')
       const rate=p?.cast?.pitch||1
       const v=m.source({family:'voice',bus:'speech',rank:3,level:interactive?1.88:1.25,buffer,rate,position:p,field,
         get y(){return (p?.groundY??p?.actor?.root?.position?.y??0)+(p?.ageGroup==='child'?1.23:1.55)},ended:()=>finish('ended')})
       if(!v)return finish('missing')
       cue.playing=true
       m.speech(true)
       const clock=playbackClock(ctx,buffer,v.start,rate)
       timeout=setTimeout(()=>{
         if(spoken!==cue)return
         m.stop('voice')
         finish('ended')
       },Math.ceil(1000*clock.duration)+1200)
       timeout.unref?.()
       start(clock.duration,clock)
     }catch{
       if(spoken===cue&&cue.playing)m.stop('voice')
       finish('missing')
     }
   }
   play()
   return ()=>{if(spoken===cue)silence()}
 }
 function speechVolume(value){
   volume=unit(value)
   if(m)m.speechVolume=volume
   if(!volume){silence();m?.stop('shout')}
 }
 async function voice(id,text,pitch,shout){
   silence()
   const token=serial
   if(!active()||!volume)return
   decoding=true
   // Some mobile engines neither resolve a suspended decode nor report
   // cancellation of a queued system utterance. Never strand the speech bus.
   function guard(ms){
     clearTimeout(watchdog)
     watchdog=setTimeout(()=>{if(token===serial)silence()},ms)
   }
   function done(){
     if(token!==serial)return
     clearTimeout(watchdog)
     utterance=null
     m.speech(false)
   }
   guard(2000)
   try{
     if(!decoded.has(id))decoded.set(id,ctx.decodeAudioData(decodeBytes(clips[id]).buffer))
     const buffer=await decoded.get(id)
     if(token!==serial||!active())return
     const v=m.source({family:'voice',bus:'speech',rank:3,rate:pitch,level:shout?2.13:1.88,buffer,ended:done})
     if(!v)return done()
     guard(1200+1000*(buffer.duration||8)/(pitch||1))
     m.speech(true)
     if(shout){
       v.src.playbackRate.setValueAtTime(pitch*1.16,v.start)
       v.src.playbackRate.exponentialRampToValueAtTime(pitch,v.start+.35)
     }
   }catch{
     if(token!==serial||!active())return
     try{
       const zh=window.speechSynthesis?.getVoices().find(v=>/^zh[-_]CN$/i.test(v.lang)&&v.localService!==false)
       if(!zh)return done()
       const u=utterance=new SpeechSynthesisUtterance(text)
       u.voice=zh;u.lang='zh-CN';u.pitch=pitch;u.volume=volume;u.onend=u.onerror=done
       guard(15000)
       m.speech(true)
       window.speechSynthesis.speak(u)
     }catch{done()}
   }finally{if(token===serial)decoding=false}
 }
 function television(video){
   if(!ctx?.createMediaElementSource)return
   const gain=ctx.createGain(),filter=ctx.createBiquadFilter()
   gain.gain.value=0;filter.type='lowpass';filter.Q.value=.45
   const source=ctx.createMediaElementSource(video)
   source.connect(filter).connect(gain).connect(m.buses.tv)
   return {
     set(volume,hz){
       m.television=volume>0
       target(gain.gain,volume,ctx.currentTime)
       target(filter.frequency,hz,ctx.currentTime,.06)
     },
     disconnect(){m.television=false;source.disconnect();filter.disconnect();gain.disconnect()}
   }
 }
 function reset(){
   silence();scene?.reset();m?.reset()
   coinAt=collisionAt=-1
 }
 function output(){
   if(muted||hidden)reset()
   if(ctx)target(master.gain,muted||hidden?0:.43,ctx.currentTime,.006)
 }
 return {wake,prewarm,updateSpatial,note,noteAt,voice,line,speechVolume,silence,shot,television,collision,dispute,alert,fish,click,reset,
   get conversing(){return decoding||!!spoken?.interactive||!!m?.talking&&!spoken},
   foot(p,sky){step(p,smooth(sky.wet,.2,.9))},
   serve(s,p,browse){if(active())scene.serve(s,p,browse)},
   stopDispute(){if(onlookers&&!onlookers.released)onlookers.retire();onlookers=null},
   stopLeisure(){m?.stop('leisure')},
   stopLine(){m?.stop('line');m?.stop('ratchet')},
   thrust(power,boost){
     if(!active())return
     m.loop('jet',{family:'motor',bus:'motor',type:'triangle',freq:61+power*102+boost*15,
       level:.052+.084*power,hz:470+power*520,rank:1})
     m.loop('slipstream',{family:'wind',bus:'outside',texture:'wind',level:.08+.29*power,hz:580+power*1960})
   },
   motor(speed,riding){if(!riding){m?.stop('motor');m?.stop('wheel')}},
   coin(){if(active()&&ctx.currentTime>=coinAt){coinAt=ctx.currentTime+.08;note(1320,1980,.14,.16)}},
   deck(up){
     if(!hit('deck',{level:.26,rate:up?1.08:.92}))note(up?270:216,up?83:69,up?.075:.117,up?.18:.22,'noise')
   },
   drum(){
     const skin=hit('drum',{rank:3,family:'skin',level:.42})
     note(164,52,.14,skin?.128:.36,'triangle',0,{rank:3,family:'drum'})
   },
   panel(open,drum=false){if(open&&spoken&&!spoken.interactive)silence();m?.panel(open,drum);if(open&&drum)m?.bank.prime('drum')},
   music(on){music=on;m?.music.set(on)},
   mute(value){muted=value;output()},
   visibility(value){hidden=!value;output()},
   getSpatialStats(){return {ready:!!ctx,area:scene?.area,sky:scene?.sky,...m?.stats()}}
 }
}
