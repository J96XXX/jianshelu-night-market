import {sampleBank,musicDeck} from './audioAssets.js'
import {distance,unit,smooth} from './audioScene.js'

const params=new WeakMap()
export function target(p,value,t,tau=.04){
 if(!p||params.get(p)===value)return
 params.set(p,value)
 p.setTargetAtTime(value,t,tau)
}
const limits={wildlife:4,leisure:3,foot:2,passerby:2,heat:3,courier:2,voice:1,shout:1,wheel:1,ratchet:1,shot:3,thump:3,drum:2,skin:2,bed:2}
// Every oscillator and buffer takes its own slot. Retiring a slot schedules
// its replacement no earlier than the end of the 8 ms de-click envelope.
export function voicePool(low){
 const cap=low?16:24,spatial=low?5:8,live=new Set()
 function admit(v,now,external){
   const size=cap-external-(v.rank<2?4:0)
   let same=0,located=0
   for(const s of live){
     if(s.end<=now){s.release();continue}
     if(s.family===v.family)same++
     if(s.position)located++
   }
   const full=same>=limits[v.family],near=v.position&&located>=spatial
   if(!full&&!near&&live.size<size)return now
   let old
   for(const s of live){
     if(s.rank>v.rank||full&&s.family!==v.family||near&&!s.position)continue
     if(!full&&v.rank===s.rank&&v.loop&&s.loop)continue
     if(!old||s.rank<old.rank||s.rank===old.rank&&(s.d>old.d||s.d===old.d&&
       (s.level<old.level||s.level===old.level&&s.start<old.start)))old=s
   }
   if(!old)return
   const ready=old.retire()
   live.delete(old)
   return ready
 }
 return {admit,live,cap,spatial}
}

// Short, reusable grains. Each texture has a distinct spectrum and envelope.
// No source is started solely because a buffer exists.
function texture(ctx,kind){
 const rate=Math.min(ctx.sampleRate,20000)
 const buffer=ctx.createBuffer(1,Math.floor(rate*(kind==='raw'?.72:2.7)),rate)
 const a=buffer.getChannelData(0)
 let i=0,drift=0,slow=0,pulse=0,phase=0,seed=kind.charCodeAt(0)*374761393+kind.length
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 return count=>{
   const stop=Math.min(a.length,i+count)
   if(kind==='raw'){
     for(;i<stop;i++)a[i]=random()*2-1
   }else for(;i<stop;i++){
     const r=random()*2-1,t=i/rate
     drift+=.19*(r-drift)
     slow+=.024*(r-slow)
     pulse=random()<(kind==='roof'?.004:.001)?1:pulse*.977
     switch(kind){
       case 'thunder':
         a[i]=(slow*3.8+drift*.5)*(.3+Math.exp(-8*Math.abs(t-.13))+.72*Math.exp(-6*Math.abs(t-.62))+.6*Math.exp(-6*Math.abs(t-1.22)))
         break
       case 'surf':a[i]=(drift+slow)*(.8+.2*Math.sin(t*4.65));break
       case 'wind':a[i]=slow*(1.9+.7*Math.sin(2.327*t));break
       case 'roof':a[i]=(.13+pulse)*(r+.42*Math.sin(i*.72));break
       case 'rain':a[i]=(.36+.6*pulse)*(r-drift);break
       case 'broth':
         // Steam under the lid, with irregular decaying bubble resonances.
         phase+=(185+290*pulse+drift*62)/rate
         a[i]=.54*drift+slow+.29*pulse*Math.sin(phase*6.283185)
         break
       case 'oil':a[i]=(r-drift)*(.16+1.15*pulse);break
       case 'coal':a[i]=.4*drift+pulse*r;break
       case 'room':a[i]=slow*.65+.065*Math.sin(2*Math.PI*t*100);break
       case 'hollow':a[i]=drift*.3+slow*.45;break
       case 'wheel':a[i]=drift*(.62+.33*Math.cos(2*Math.PI*t*30))+.1*r;break
       case 'crowd':
         // Indistinct low formants and foot shuffles. No words or stock street loop.
         phase+=(141+28*Math.sin(t*11.64)+17*Math.sin(t*16.29))/rate
         a[i]=drift*.45+slow+.06*Math.sin(phase*12.57)*Math.sin(23.27*t)+pulse*r*.13
         break
       default:a[i]=r
     }
   }
   return i===a.length?buffer:null
 }
}
const space={
 wildlife:[2.8,1.18,16,24],
 voice:[3,1.2,12,18],field:[2.4,1.1,10,16],
 heat:[1.8,1.5,15,20],cleaver:[1.8,1.5,6,8],shout:[3,1.2,12,18],passerby:[1.2,1.6,5,7],
 bump:[1.2,1.6,5,7],courier:[2,1.4,8,16],pier:[2.5,1.25,8,12],
 guitar:[2.6,1.35,24,30],siren:[3,1.2,34,42],wind:[4,1,12,20],water:[2.4,1.35,24,36]
}
export function mixer(ctx,low,master,clips){
 const {live,cap,spatial,admit}=voicePool(low),loops=new Map(),buffers=new Map(),free=[]
 // Prepare only the short impact grain synchronously. Long textures use
 // one shared generation budget, including the first frame in a new area.
 const jobs=new Map()
 const raw=texture(ctx,'raw')(Infinity)
 let remaining=0,deadline
 function prepare(kind){
   if(buffers.has(kind))return true
   if(!remaining)return false
   deadline??=performance.now()+1.25
   while(remaining>0&&performance.now()<deadline){
     if(!jobs.has(kind))jobs.set(kind,texture(ctx,kind))
     const buffer=jobs.get(kind)(2048)
     remaining--
     if(buffer){jobs.delete(kind);buffers.set(kind,buffer);return true}
   }
   return false
 }
 const buses={},ear={x:0,y:0,z:0}
 for(const key of ['outside','stalls','rain','motor','room','music','fx','guitar','speech','tv']){
   const bus=buses[key]=ctx.createGain()
   bus.gain.value=1
   bus.connect(master)
 }
 const bank=sampleBank(ctx,low,b=>{for(const v of live)if(v.src.buffer===b)return true;return false},globalThis.fetch,clips)
 const music=musicDeck(ctx,buses.music)
 let modal=false,drumming=false,talking=false,watching=false,tv=false,blackout=false
 let warning=0,impact=0,duckUntil=0,cutoff=20000,occlusion=1,speechVolume=1
 function mix(){
   const t=ctx.currentTime,hit=t<impact,alert=t<warning
   duckUntil=Math.min(impact>t?impact:Infinity,warning>t?warning:Infinity)
   for(const [key,bus] of Object.entries(buses)){
     const world=key!=='fx'&&key!=='speech'&&key!=='tv'
     let db=world&&modal?8:0
     if(talking)db=Math.max(db,({tv:8,stalls:8,outside:5,room:5,rain:5,guitar:5,music:5,motor:3})[key]||0)
     if(alert&&['outside','rain','motor','music','stalls'].includes(key))db=Math.max(db,5)
     if(hit&&['outside','stalls'].includes(key))db=Math.max(db,3)
     if(watching)db=Math.max(db,({room:6,outside:4,rain:4,music:8})[key]||0)
     if(blackout&&world)db=Math.max(db,20)
     const volume=key==='speech'?speechVolume:drumming&&(key==='guitar'||key==='music')?0:10**(-db/20)
     if(key==='music')music.duck(volume)
     target(bus.gain,volume,t,volume<bus.gain.value?(alert||hit?.003:talking?.007:modal?.027:.04):.1)
   }
 }
 function duck(kind){
   if(kind==='impact')impact=ctx.currentTime+.1
   else warning=ctx.currentTime+.3
   mix()
 }
 function speech(on){talking=on;if(on)stop('shout');mix()}
 function panel(open,drum=false){modal=open;drumming=drum;mix()}
 function frame(camera,state,area){
   const t=ctx.currentTime
   remaining=low?10:16
   deadline=undefined
   ear.x=camera.position.x;ear.y=camera.position.y;ear.z=camera.position.z
   cutoff=area.room?1800:state.inside?2100:20000
   occlusion=area.room?.398:state.inside?.55:1
   const on=!!state.watching?.audible,dark=state.sleep?.age>=2.33&&state.sleep.age<3.14
   if(t>=duckUntil||on!==watching||dark!==blackout){watching=on;blackout=dark;mix()}
   for(const v of live)if(v.follow&&!v.fading)locate(v,v.follow)
   for(const v of loops.values())v.used=false
 }
 function finish(dt,id){
   for(const v of loops.values())if(!v.used){
     if(v.until===undefined){
       v.until=ctx.currentTime+v.fade
       target(v.amp.gain,0,ctx.currentTime,v.fade/4)
     }
     if(ctx.currentTime>=v.until)v.retire()
   }
   music.update(id,dt,cap-live.size-Number(tv)-4)
 }
 // The panner supplies inverse-distance gain once. For on-scene lines
 // measure the last six metres from the camera to the moving mouth in 3D.
 function range(o){
   const p=o.position
   return o.field?Math.hypot(p.x-ear.x,o.y-ear.y,p.z-ear.z):distance(p,ear)
 }
 function locate(v,o){
   const {position:p,blocked,bus='fx',level,hz=16000}=o
   const t=ctx.currentTime
   let volume=level
   if(p){
     const [,,from,to]=v.space
     v.d=range(o)
     if(o.field&&v.d>=to)return v.retire()
     volume*=o.field?unit((to-v.d)/(to-from)):1-smooth(v.d,from,to)
     const pan=v.pan
     target(pan.positionX,p.x,t);target(pan.positionY,o.y??(p.y||0)+1.05,t);target(pan.positionZ,p.z,t)
   }
   const outside=bus==='outside'||bus==='stalls'||bus==='guitar'||!!v.follow
   v.level=volume*(outside?Math.min(occlusion,blocked?.5:1):1)
   const mode=(blocked||outside&&cutoff<20000)?'lowpass':o.filter||'lowpass'
   if(v.filter.type!==mode)v.filter.type=mode
   const filterHz=Math.min(hz,outside?cutoff:20000,blocked?2200:20000)
   if(!v.sweep)target(v.filter.frequency,filterHz,t,.065)
   if(v.follow&&t>v.start+.01)target(v.amp.gain,v.level,t)
   if(o.rate)target(v.src.playbackRate,o.rate,t,.045)
   if(v.loop){
     if(o.freq)target(v.src.frequency,o.freq,t,.06)
     target(v.amp.gain,v.level,t,(o.rise||.15)/3)
   }
 }
 function source(o){
   const {key,position,rank=2,family='fx',type='noise',bus='fx',buffer}=o
   const now=ctx.currentTime,loop=key!=null
   const v={key,position,rank,family,loop,d:position?range(o):0,level:o.level,end:Infinity}
   if(position)v.space=o.field?space.field:space[family]||space.water
   if(family==='voice'&&position)v.follow=o
   if(position&&v.d>=v.space[3])return
   const slot=admit(v,now,music.size+Number(tv))
   if(slot==null)return
   const start=v.start=slot+(o.delay||0)
   const isBuffer=buffer||type==='noise'
   const src=v.src=isBuffer?ctx.createBufferSource():ctx.createOscillator()
   if(isBuffer){
     src.buffer=buffer||buffers.get(o.texture)||raw
     src.loop=loop
     if(src.playbackRate)src.playbackRate.value=o.rate||1
   }else src.type=type
   const nodes=free.pop()||{amp:ctx.createGain(),filter:ctx.createBiquadFilter()}
   if(position&&!nodes.pan){
     try{
       nodes.pan=ctx.createPanner()
       if(!nodes.pan.positionX)throw Error()
     }catch{
       nodes.pan=null
       // A refused spatial node must not break the render loop or UI cues.
       free.push(nodes)
       return
     }
   }
   const {amp,filter}=nodes
   Object.assign(v,{amp,filter})
   for(const param of [amp.gain,filter.frequency]){
     params.delete(param)
     param.cancelScheduledValues?.(now)
   }
   amp.gain.value=0
   filter.type=o.filter||'lowpass'
   filter.frequency.value=o.hz||16000
   filter.Q.value=o.q||.65
   const out=src.connect(filter).connect(amp)
   if(position){
     const pan=v.pan=nodes.pan
     const [ref,roll,,to]=v.space
     pan.channelCount=o.field?1:2
     pan.channelCountMode=o.field?'explicit':'clamped-max'
     pan.panningModel='equalpower';pan.distanceModel='inverse'
     pan.refDistance=ref;pan.rolloffFactor=roll;pan.maxDistance=to
     for(const [p,n] of [[pan.positionX,position.x],[pan.positionZ,position.z],[pan.positionY,o.y??(position.y||0)+1.05]]){
       p.cancelScheduledValues?.(now);p.value=n;params.delete(p)
     }
     out.connect(pan).connect(buses[bus])
   }else if(o.pan&&ctx.createStereoPanner){
     v.stereo=ctx.createStereoPanner()
     v.stereo.pan.value=o.pan
     out.connect(v.stereo).connect(buses[bus])
   }else out.connect(buses[bus])
   v.release=()=>{
     if(v.released)return
     v.released=true
     live.delete(v)
     if(loops.get(key)===v)loops.delete(key)
     src.disconnect?.();filter.disconnect?.();amp.disconnect?.();v.pan?.disconnect?.();v.stereo?.disconnect()
     if(free.length<cap)free.push(nodes)
     if(!v.failed)o.ended?.()
   }
   v.retire=()=>{
     if(v.fading)return v.end
     const t=ctx.currentTime,at=t+.008
     v.fading=true;v.rank=-1;v.end=at
     if(amp.gain.cancelAndHoldAtTime)amp.gain.cancelAndHoldAtTime(t)
     else{amp.gain.cancelScheduledValues?.(t);amp.gain.setValueAtTime(amp.gain.value,t)}
     amp.gain.linearRampToValueAtTime(0,at)
     src.stop(at)
     if(loops.get(key)===v)loops.delete(key)
     return at
   }
   live.add(v)
   src.onended=v.release
   v.sweep=!buffer&&!loop&&type==='noise'&&o.freq
   locate(v,o)
   if(loop){
     loops.set(key,v)
     v.fade=o.fade||.25
     if(!isBuffer)src.frequency.value=o.freq
   }else{
     if(!buffer&&o.freq){
       const pitch=isBuffer?filter.frequency:src.frequency
       pitch.setValueAtTime(o.freq,start)
       pitch.exponentialRampToValueAtTime(Math.max(20,o.end||o.freq),start+o.seconds)
     }
     amp.gain.setValueAtTime(.00001,start)
     amp.gain.linearRampToValueAtTime(v.level,start+(o.attack||.006))
     if(!buffer){
       amp.gain.exponentialRampToValueAtTime(.00001,start+o.seconds)
       v.end=start+o.seconds+.01
     }else if(buffer.duration)v.end=start+buffer.duration/(o.rate||1)+.03
   }
   try{
     if(loop&&isBuffer)src.start(start,Math.random()*(src.buffer.duration||0))
     else src.start(start)
   }catch{
     // An unstarted source cannot be stopped on reset.
     v.failed=true
     v.release()
     return
   }
   if(!loop&&!buffer)src.stop(v.end)
   return v
 }
 function loop(key,o){
   if(!(o.level>.00005))return
   if(o.position&&distance(o.position,ear)>=(space[o.family]||space.water)[3])return
   const buffer=o.sample&&bank.loop(o.sample,o.variant)
   if(!buffer&&o.texture&&!prepare(o.texture))return
   let v=loops.get(key)
   if(v&&buffer&&v.src.buffer!==buffer){
     // Cross to the real texture at a zero-gain boundary, even at the cap.
     if(!v.swap){v.swap=ctx.currentTime+.09;target(v.amp.gain,0,ctx.currentTime,.025)}
     if(ctx.currentTime<v.swap){v.used=true;return}
     v.retire();v=null
   }
   if(buffer&&o.detail){
     // Keep the moving grain underneath the recording. This decorative
     // layer is the first to go when action voices need a slot.
     loop(key+'-detail',{...o,sample:null,family:'grain',level:o.level*o.detail,rank:0})
   }
   if(buffer)o={...o,buffer,level:o.sampleLevel??o.level,filter:'lowpass',hz:o.sampleHz||o.hz,q:.65}
   if(v&&loops.get(key)!==v)v=null
   if(!v)v=source({...o,key,rank:o.rank??0,rise:buffer?.18:o.rise})
   else locate(v,o)
   if(v){v.used=true;v.until=undefined}
 }
 function stop(family){for(const v of live)if(!family||family===v.family)v.retire()}
 function reset(){
   for(const v of live){v.src.stop(ctx.currentTime);v.release()}
   jobs.clear();music.clear();warning=impact=0;watching=blackout=false;mix()
 }
 function stats(){
   return {cap,spatial,preparing:jobs.size,active:live.size+music.size+Number(tv),located:[...live].filter(v=>v.position).length,
     loops:[...loops.values()].map(v=>({key:v.key,family:v.family,level:v.level,hz:v.filter.frequency.value,freq:v.src.frequency?.value,x:v.pan?.positionX.value,retiring:v.until!=null})),
     groups:Object.fromEntries(Object.entries(buses).map(([k,v])=>[k,v.gain.value])),
     missing:bank.missing,bytes:bank.bytes,bgm:music.playing}
 }
 return {music,bank,buses,source,loop,prepare,unlock(){if(live.size+music.size+Number(tv)<cap)music.unlock()},frame,finish,duck,speech,panel,stop,reset,stats,
   get talking(){return talking},
   get voices(){return speechVolume>0},
   set speechVolume(value){speechVolume=value;mix()},
   set television(on){
     if(on&&!tv)admit({rank:3,family:'tv'},ctx.currentTime,music.size)
     tv=on
   }}
}
