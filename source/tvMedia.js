import * as T from 'three'

export const channels=[
 {name:'综艺台',title:'舞台综艺',src:'tv/tv-01-stage.mp4'},
 {name:'市井剧台',title:'菜市场市井剧',src:'tv/tv-02-market.mp4'},
 {name:'电影台',title:'怪兽电影',src:'tv/tv-03-kaiju.mp4'}
]
export function fitVideo(w,h,ratio){
 return ratio>w/h?[w,w/ratio]:[h*ratio,h]
}
export function tvMix(volume,distance,facing){
 const front=Math.max(0,Math.min(1,facing))
 return {gain:(volume/100)**1.5*(.28+.72*front**5)*3/(3+.84*Math.max(0,distance-3)),
   cutoff:2200+6800*front**6}
}

// One request and one decoder at most. The ticket is also checked after
// awaits: aborting a fetch cannot retract an already queued media event.
export function tuner({picture,changed,audio,request=globalThis.fetch,makeVideo=()=>document.createElement('video')}){
 const status={seated:false,power:false,index:0,volume:55,signal:'off',locked:false}
 let ticket=null,visible=true,unlocked=false
 function signal(value){
   status.signal=value
   picture(value,status.index,ticket?.texture)
   changed(status)
 }
 function stop(){
   const old=ticket
   ticket=null
   if(!old)return
   old.abort.abort()
   clearTimeout(old.timeout)
   clearTimeout(old.snow)
   const v=old.video
   if(v){
     v.onloadedmetadata=v.onerror=v.onplaying=v.onwaiting=v.onpause=v.onstalled=null
     v.pause()
     old.sound?.disconnect()
     if(old.frame!=null)v.cancelVideoFrameCallback(old.frame)
     old.texture?.dispose()
     v.removeAttribute('src')
     v.load()
   }
   if(old.url)URL.revokeObjectURL(old.url)
 }
 function fail(t){
   if(ticket!==t)return
   t.failed=true
   if(!t.tuned)return
   stop()
   signal('missing')
 }
 function reveal(t){
   if(ticket!==t||!t.tuned)return
   if(t.failed){fail(t);return}
   if(!t.playing||status.signal==='playing')return
   clearTimeout(t.timeout)
   if(!t.texture){
     const v=t.video
     // Three r171 recursively schedules frame callbacks but does not retain
     // their handles. Own the subscription so disposal also cancels the next
     // frame; browsers without rVFC use VideoTexture's regular update().
     if(v.requestVideoFrameCallback&&v.cancelVideoFrameCallback){
       t.texture=new T.VideoTexture({})
       t.texture.image=v
       const refresh=()=>{
         if(ticket!==t)return
         t.texture.needsUpdate=true
         t.frame=v.requestVideoFrameCallback(refresh)
       }
       refresh()
     }else t.texture=new T.VideoTexture(v)
     t.texture.colorSpace=T.SRGBColorSpace
     t.texture.needsUpdate=true
   }
   signal('playing')
   output(t)
 }
 function output(t){
   if(!t.video)return
   if(unlocked&&t.sound===undefined){
     try{t.sound=audio(t.video)||null}catch{t.sound=null}
   }
   const {gain=0,cutoff=8000}=t.mix||{}
   const on=unlocked&&status.signal==='playing'&&gain>0
   if(t.sound)t.sound.set(on?gain:0,cutoff)
   // A muted preview can be connected to Web Audio on the first tap.
   // Preserve unity at the element when the graph takes over.
   else if(on)t.video.volume=gain
   const mute=t.sound?!unlocked:!on
   if(t.video.muted!==mute)t.video.muted=mute
   t.audible=on
 }
 async function play(t){
   try{
     await t.video.play()
   }catch(e){
     if(ticket!==t)return
     if(e.name!=='NotAllowedError'){fail(t);return}
     unlocked=false
     status.locked=true
     changed(status)
     t.video.muted=true
     try{await t.video.play()}catch(err){
       // A browser can require a real tap even for the muted preview.
       if(t!==ticket)return
       if(err.name==='NotAllowedError')t.needsTap=true
       else fail(t)
     }
   }
 }
 function buffering(t){
   if(t!==ticket)return
   // waiting can arrive *during* the 600 ms snow. Never reveal that stale
   // playing event, and never extend a timeout for repeated waiting events.
   t.playing=false
   if(status.signal==='playing'){
     signal('snow')
     output(t)
     watchdog(t)
   }
 }
 function watchdog(t){
   clearTimeout(t.timeout)
   t.timeout=setTimeout(()=>fail(t),12000)
 }
 async function load(t){
   try{
     const r=await request(channels[status.index].src,{signal:t.abort.signal})
     if(ticket!==t)return
     if(!r.ok||r.headers?.get('content-type')?.startsWith('text/'))throw Error()
     const blob=await r.blob()
     if(ticket!==t)return
     const v=t.video=makeVideo()
     v.muted=v.playsInline=v.loop=true
     v.disablePictureInPicture=true
     v.preload='auto'
     v.onerror=()=>fail(t)
     v.onpause=()=>{
       if(t!==ticket||!visible||v.ended)return
       buffering(t)
       if(!unlocked)return
       // Some mobile browsers pause on an unmute outside a gesture.
       unlocked=false
       status.locked=true
       changed(status)
       v.muted=true
       play(t)
     }
     v.onwaiting=()=>buffering(t)
     v.onstalled=()=>{if(v.readyState<3)buffering(t)}
     v.onplaying=()=>{
       if(t!==ticket)return
       t.playing=true
       reveal(t)
     }
     v.onloadedmetadata=()=>{
       if(ticket!==t)return
       if(!v.videoWidth||!v.videoHeight||!Number.isFinite(v.duration)||v.duration<=0){fail(t);return}
       try{
         output(t)
         v.currentTime=Math.random()*Math.max(0,v.duration-.1)
         play(t)
       }catch{fail(t)}
     }
     t.url=URL.createObjectURL(blob)
     v.src=t.url
   }catch{fail(t)}
 }
 function tune(ms){
   stop()
   status.locked=!unlocked
   if(!visible||!status.power){signal('off');return}
   const t=ticket={abort:new AbortController()}
   signal('snow')
   t.snow=setTimeout(()=>{t.tuned=true;reveal(t)},ms)
   watchdog(t)
   load(t)
 }
 function power(value){
   status.power=!!(status.seated&&value)
   tune(600)
 }
 function command(code){
   if(!status.seated)return
   if(code==='Space'||code==='Power'){power(!status.power);return}
   if(!status.power)return
   if(code==='ArrowUp'||code==='ArrowDown'){
     status.volume=T.MathUtils.clamp(status.volume+(code==='ArrowUp'?5:-5),0,100)
     changed(status)
     return
   }
   const direct=/^(Digit|Numpad)[123]$/.test(code)
   const step=code==='ArrowLeft'?-1:code==='ArrowRight'?1:0
   if(!step&&!direct)return
   const index=direct?Number(code.slice(-1))-1:(status.index+step+channels.length)%channels.length
   if(index===status.index&&status.signal!=='missing')return
   status.index=index
   tune(310)
 }
 return {status,command,
   enter(index=status.index,on=true){
     if(status.seated)return
     status.seated=true;status.index=index
     power(on)
   },
   leave(){
     if(!status.seated)return
     status.seated=false
     power(false)
   },
   visibility(value){
     if(visible===value)return
     visible=value
     if(status.power)tune(600)
   },
   unlock(){
     unlocked=true
     if(status.locked){
       status.locked=false
       changed(status)
     }
     if(ticket?.video){
       output(ticket)
       if(ticket.needsTap){ticket.needsTap=false;play(ticket)}
     }
   },
   mix(distance,facing,muted){
     if(!ticket?.video)return false
     const volume=muted?0:status.volume
     if(ticket.volume===volume&&ticket.distance===distance&&ticket.facing===facing)return ticket.audible
     ticket.volume=volume;ticket.distance=distance;ticket.facing=facing
     ticket.mix=tvMix(volume,distance,facing)
     output(ticket)
     return ticket.audible
   }
 }
}
