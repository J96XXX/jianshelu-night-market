import {decodeBytes} from './bytes.js'
// File stems from audio-prompt-pack.md. ACE 05-wok is music, never a wok effect.
const variants={sneaker:5,passerby:4,wet_step:4,cleaver:2,vendor:3,cast:3,float_in:3,bite:3,land_fish:3,
 barrier:3,bump:4,onlookers:2,whistle:2,shot:4,deck:2,ui_press:2,drum:3,flip:2,stone:2,dig:2}
export function sampleBank(ctx,low,pinned,request=globalThis.fetch,embedded){
 const limit=(low?24:32)*1048576,cache=new Map(),failed=new Set(),pending=new Set(),next=new Map()
 const queues=[[],[]],busy=[0,0],deferred=new Map()
 const lines=new Map()
 // The witness clip lives outside voices/ but shares foreground priority.
 const report='report_zh_01'
 const foreground=file=>file===report||file.startsWith('voices/')
 let bytes=0
 function complete(file){
   pending.delete(file)
   lines.get(file)?.resolve(cache.get(file)?.buffer)
   lines.delete(file)
 }
 function pump(i){
   if(!queues[i].length||busy[i]>=(i?1:2))return
   const file=queues[i].shift()
   busy[i]++
   load(file).finally(()=>{complete(file);busy[i]--;pump(i)})
 }
 async function load(file){
   let timeout
   try{
     const abort=new AbortController()
     const expiry=new Promise((_,reject)=>{timeout=setTimeout(()=>{abort.abort();reject(Error())},6000)})
     const key=file.slice(7)
     let data
     if(file.startsWith('voices/')&&key.includes('/')){
       if(!embedded?.[key])throw Error('missing cast take')
       data=decodeBytes(embedded[key]).buffer
     }else{
     const res=await Promise.race([request('audio/'+file+'.mp3',{signal:abort.signal}),expiry])
     if(!res.ok||res.headers?.get('content-type')?.includes('text/html'))throw Error()
     if(Number(res.headers?.get('content-length'))>1500000)throw Error()
     data=await Promise.race([res.arrayBuffer(),expiry])
     }
     if(!data.byteLength||data.byteLength>1500000)throw Error()
     const buffer=await Promise.race([ctx.decodeAudioData(data),expiry])
     const size=buffer.length*buffer.numberOfChannels*4
     if(!(size>0&&size<=limit))throw Error()
     for(const [id,entry] of cache){
       if(bytes+size<=limit)break
       if(pinned(entry.buffer))continue
       bytes-=entry.size
       cache.delete(id)
     }
     if(bytes+size>limit){
       // Capacity pressure is transient. Reconsider only when a playing
       // buffer is released, without retaining the discarded PCM.
       deferred.set(file,size)
       return
     }
     bytes+=size
     cache.set(file,{size,buffer})
   }catch{
     failed.add(file)
     // Prepare one sibling after the first miss. Never replay the missed event.
     if(file.endsWith('_01')&&variants[file.slice(0,-3)]>1)take(file.slice(0,-1)+'2')
   }finally{clearTimeout(timeout)}
 }
 function take(file,long=false){
   const entry=cache.get(file)
   if(entry){
     cache.delete(file)
     cache.set(file,entry)
     return entry.buffer
   }
   if(!request&&!embedded||failed.has(file)||pending.has(file))return
   if(deferred.has(file)){
     let need=deferred.get(file)
     for(const entry of cache.values())if(pinned(entry.buffer))need+=entry.size
     if(need>limit)return
     deferred.delete(file)
   }
   const q=queues[+long]
   if(q.length>=10)complete(foreground(q[0])?q.pop():q.shift())
   pending.add(file)
   if(foreground(file))q.unshift(file)
   else q.push(file)
   pump(+long)
 }
 // A first encounter may wait briefly for its own clip. Share the short
 // effects queue, failure cache and PCM budget, including on low-end phones.
 function dialogue(id){
   const file=id==='report-01'?report:'voices/'+id,buffer=take(file)
   if(buffer||!pending.has(file))return buffer
   if(!lines.has(file)){
     let resolve
     const promise=new Promise(done=>{resolve=done})
     lines.set(file,{promise,resolve})
   }
   return lines.get(file).promise
 }
 function variant(id,play=false){
   const count=variants[id]||1,n=next.get(id)||1
   let buffer=take(id+'_0'+n)
   if(play&&count>1){
     for(let i=1;!buffer&&i<count;i++)buffer=cache.get(id+'_0'+((n-1+i)%count+1))?.buffer
     const k=n%count+1
     next.set(id,k)
     take(id+'_0'+k)
   }
   return buffer
 }
 return {dialogue,prime(...ids){for(const id of ids)variant(id)},hit:id=>variant(id,true),
   loop:(id,n=1)=>take(id+'_0'+n,true)||(id==='market_peak'?cache.get(id+'_0'+(3-n))?.buffer:undefined),get bytes(){return bytes},get missing(){return failed.size}}
}

// Stream at most two songs. Approximate K-weighted programme loudness from
// short windows, gate silence and trim to -16 LUFS BEFORE the quiet music bus.
// Local media with no Web Audio access uses the nominal -16 master level.
function meterFor(ctx,source){
 if(!ctx.createAnalyser)return
 const shelf=ctx.createBiquadFilter(),hp=ctx.createBiquadFilter(),meter=ctx.createAnalyser()
 if(!meter.getFloatTimeDomainData)return
 shelf.type='highshelf';shelf.frequency.value=1682;shelf.gain.value=4
 hp.type='highpass';hp.frequency.value=38;hp.Q.value=.5
 meter.fftSize=2048
 source.connect(shelf).connect(hp).connect(meter)
 const window=new Float32Array(2048)
 let energy=0,n=0
 return ()=>{
   meter.getFloatTimeDomainData(window)
   let e=0
   for(let i=0;i<window.length;i++)e+=window[i]*window[i]
   e*=2/window.length
   if(e>Math.max(1e-7,energy*.1))energy+=(e-energy)/Math.min(++n,80)
   return energy?Math.max(.18,Math.min(2,Math.sqrt(10**((-16+.691)/10)/energy))):1
 }
}
const songs={
 '01-nightmarket':'audio/ace-sample-01-nightmarket.mp3',
 '02-harbor':'audio/ace-sample-02-harbor.mp3',
 '03-fishing':'audio/ace-sample-03-fishing.mp3',
 '04-home':'audio/ace-sample-04-home.mp3'
}
export function musicDeck(ctx,output,create=()=>new Audio()){
 const tracks=new Map(),failed=new Set()
 let enabled=true,selected=null,directGain=1,blocked=null
 function dispose(t){
   if(tracks.get(t.id)!==t)return
   tracks.delete(t.id)
   t.el.onerror=null
   try{t.el.pause?.()}catch{}
   t.source?.disconnect()
   t.gain?.disconnect()
   try{t.el.removeAttribute?.('src');t.el.load?.()}catch{}
 }
 function load(id){
   let t
   const fail=error=>{
     if(tracks.get(id)!==t)return
     if(error?.name==='NotAllowedError')blocked=id
     else failed.add(id)
     if(t)dispose(t)
   }
   try{
     const el=create()
     t={el,id,level:0,age:0,trim:1,measure:0}
     tracks.set(id,t)
     el.onerror=fail
     el.loop=true
     el.preload='auto'
     el.volume=0
     el.src=songs[id]
     // file: media is playable locally but can be opaque to Web Audio.
     if((globalThis.location?.protocol!=='file:'||el.volume!==0)&&ctx.createMediaElementSource){
       t.source=ctx.createMediaElementSource(el)
       t.gain=ctx.createGain()
       t.gain.gain.value=0
       t.source.connect(t.gain).connect(output)
       t.read=meterFor(ctx,t.source)
       el.volume=1
     }
     Promise.resolve(el.play()).then(()=>{t.ready=true},fail)
   }catch(error){fail(error)}
 }
 function update(wanted,dt,room=2){
   selected=enabled?wanted:null
   if(selected!==blocked)blocked=null
   if(selected&&!blocked&&!failed.has(selected)&&!tracks.has(selected)&&tracks.size<Math.min(room,2))load(selected)
   for(const t of tracks.values()){
     t.age+=dt
     if(!t.ready&&t.age>8){failed.add(t.id);dispose(t);continue}
     const audible=t.id===selected
     t.level=Math.max(0,Math.min(1,t.level+(audible?+!!t.ready:-1)*dt/2))
     if(!audible&&!t.level){dispose(t);continue}
     if(t.read&&t.ready&&(t.measure-=dt)<=0){
       t.measure=.1
       t.trim=t.read()
     }
     const level=.18*t.trim*Math.sin(t.level*Math.PI/2)
     if(t.gain){
       if(t.last!==level)t.gain.gain.setTargetAtTime(level,ctx.currentTime,.08)
       t.last=level
     }else t.el.volume=level*.43*directGain
   }
 }
 function unlock(){
   if(blocked&&blocked===selected&&enabled&&tracks.size<2){
     blocked=null
     load(selected)
   }
 }
 function clear(){selected=blocked=null;for(const t of tracks.values())dispose(t)}
 function duck(value){
   directGain=value
   for(const t of tracks.values())if(!t.gain)t.el.volume=.18*Math.sin(t.level*Math.PI/2)*.43*value
 }
 return {update,clear,duck,unlock,set(value){enabled=value;if(!value)clear()},
   get size(){return tracks.size},get playing(){return [...tracks.keys()]}}
}
