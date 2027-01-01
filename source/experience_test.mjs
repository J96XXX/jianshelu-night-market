import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {promptText,touchAction} from './hints.js'
import {createWeather} from './weather.js'

test('only actual shortcuts become keycaps and desktop actions remain available',()=>{
 for(const line of ['','左转前往丰城港','出街口左转','⌂五号仓'])for(const touch of [true,false])
  assert.equal(promptText(line,touch),line)
 assert.equal(promptText('E商店　X 出门',false),'<kbd>E</kbd>商店　X 出门')
 assert.equal(promptText('F上车',false),'<kbd>F</kbd>上车')
})
test('coarse prompts match the action row including stores, dual offers, seating and navigation',()=>{
 for(const [line,expect] of [
  ['E茶百道　X 出门',/互动.*茶百道.*点出门/],['E老陈 · 交谈　T 挑衅',/互动.*可挑衅/],
  ['F借骑　·　E 煎饼摊',/上车.*互动 煎饼摊/],['B开吃 / 背包　E 或 WASD 起身',/背包.*互动起身/],
  ['Y 临水抛竿　·　P 返街导航',/导航.*返回建设路/],['P 港口导航　·　Y 临水抛竿',/导航.*前往丰城港/],
  ['E中央桥 · 抛竿海钓',/互动.*海钓/]
 ]){
   const text=promptText(line,true)
   assert.match(text,expect)
   assert.doesNotMatch(text,/[A-Z]/)
 }
 assert.equal(promptText('F上车　·　巡逻车',true),'<kbd>上车</kbd>巡逻车')
 assert.equal(touchAction('E茶百道　X 出门',false,true),'KeyX')
 assert.equal(touchAction('E交谈　T 挑衅',false,false),'KeyT')
 assert.equal(touchAction('E中央桥',true,false),'KeyP')
 assert.equal(touchAction('E交谈',false,false),'')
})

const {boxes}=JSON.parse(readFileSync('../resources/port/collision.json','utf8'))
const sheds=boxes.slice(5,10).map(([x,,z,w,,d])=>({x,z,w,d}))
const {offsetX,offsetZ}=await import('./crossing.js')
const weather=createWeather(new T.Scene(),{surfaceDetail:{value:1}},sheds,offsetX,offsetZ)
test('rain sound uses the shader footprints for both arcades and all five warehouse interiors',()=>{
 for(const side of [-1,1]){
  for(const [x,y,z,covered] of [[0,0,0,false],[7,0,0,true],[17,0,-167,true],[12,0,57,false],[7,3,3,false]])
   assert.equal(weather.sheltered({x:side*x,y,z}),covered)
 }
 assert.equal(sheds.length,5)
 for(const b of sheds){
  const x=offsetX+b.x,z=offsetZ+b.z
  assert.equal(weather.sheltered({x,y:1.9,z}),true)
  // Only bay 05 now has an occupied floor above the old rain cutoff.
  assert.equal(weather.sheltered({x,y:6,z}),b===sheds[4])
  assert.equal(weather.sheltered({x,y:7.2,z}),false)
  assert.equal(weather.sheltered({x,y:6,z:z+b.d/2+.01}),false)
  assert.equal(weather.sheltered({x,y:1.9,z:z+b.d/2+.01}),false)
 }
})

const noop=()=>{}
const param=()=>({value:0,setValueAtTime:noop,linearRampToValueAtTime:noop,exponentialRampToValueAtTime:noop,
 setTargetAtTime(value,time,tau){assert.ok(Number.isFinite(value)&&tau>0);this.value=value;this.tau=tau;this.writes=(this.writes||0)+1}})
const node=()=>({gain:param(),frequency:param(),Q:param(),positionX:param(),positionY:param(),positionZ:param(),
 connect(to){this.out=to;return to},start:noop,stop:noop})
async function graph(t,{rate=100,low=false,clips={}}={}){
 const gains=[],filters=[],sources=[]
 const listener=node()
 for(const a of ['forward','up'])for(const k of 'XYZ')listener[a+k]=param()
 const ctx={state:'running',sampleRate:rate,currentTime:0,listener,createBuffer:(ch,n,hz)=>({duration:n/hz,getChannelData:()=>new Float32Array(n)}),
  createBufferSource(){const s=node();sources.push(s);return s},
  createGain(){const g=node();gains.push(g);return g},
  createBiquadFilter(){const f=node();filters.push(f);return f},
  createPanner:node,createOscillator:node,decodeAudioData:async()=>({})}
 for(const [k,v] of Object.entries({
  window:globalThis,AudioContext:class{constructor(){return ctx}},
  document:{getElementById:id=>({textContent:id==='portTerrain'?readFileSync('../resources/port/collision.json','utf8'):JSON.stringify(clips),remove:noop}),createElement:()=>({getContext:()=>({
    createRadialGradient:()=>({addColorStop:noop}),fillRect:noop
  })})}
 })){
  const saved=Object.getOwnPropertyDescriptor(globalThis,k)
  globalThis[k]=v
  t.after(()=>saved?Object.defineProperty(globalThis,k,saved):delete globalThis[k])
 }
 const {makeSound}=await import('./atmosphere.js')
 t.mock.method(globalThis,'atob',()=>'')
 const sound=makeSound({low})
 sound.mute(true);sound.wake()
 assert.equal(gains[0].gain.value,0)
 sound.mute(false)
 assert.equal(gains[0].gain.value,.43)
 const camera=new T.PerspectiveCamera()
 const frame=(x,z,rain=1,covered=false,stalls=[],dt=.1)=>{
   camera.position.set(x,3,z)
   ctx.currentTime+=dt
   sound.updateSpatial(camera,{player:{x,z}},{stalls,people:[{x,z}]},{},rain,dt,covered)
   return sound.getSpatialStats()
 }
 return {ctx,frame,camera,sources,sound,gains,filters}
}
const loop=(stats,key)=>stats.loops.find(v=>v.key===key&&!v.retiring)

test('market, surf and rain stay local, change texture under cover and release after leaving',async t=>{
 const {frame}=await graph(t)
 const play=(...args)=>{
   let stats
   for(let i=0;i<26;i++)stats=frame(...args)
   return stats
 }
 const street=play(1,-50)
 assert.ok(loop(street,'market_peak').level>0)
 assert.ok(!loop(street,'coast'))
 assert.equal(loop(street,'rain').hz,7200)
 assert.ok(frame(40,76).area.street>0&&frame(40,76).area.street<1)
 const harbor=play(166,93)
 assert.ok(!loop(harbor,'market_peak'))
 assert.ok(loop(harbor,'coast').level>0&&loop(harbor,'mooring').level>0)
 const roof=play(166,93,1,true)
 assert.ok(!loop(roof,'rain')&&loop(roof,'roof').level>0)
 const dry=play(166,93,0)
 assert.notEqual(loop(dry,'coast').level,loop(harbor,'coast').level)
 assert.ok(!dry.loops.some(v=>['rain','roof'].includes(v.key)))
 const away=play(0,0,0)
 assert.deepEqual(away.loops.map(v=>v.key),['market_peak'])
})

test('spatial audio follows portrait and tilted camera rather than movement heading',async t=>{
 const {ctx,frame,camera}=await graph(t)
 for(const yaw of [0,Math.PI,1.2]){
  camera.rotation.set(-.42,yaw,.03,'YXZ')
  frame(0,0)
  for(const [name,v] of [['forward',camera.getWorldDirection(new T.Vector3())],['up',camera.up.clone().applyQuaternion(camera.quaternion)]]){
   const actual=new T.Vector3(...[...'XYZ'].map(k=>ctx.listener[name+k].value))
   assert.ok(v.distanceTo(actual)<1e-6)
  }
 }
})


test('repeated static views schedule no duplicate gain, filter or listener automation',async t=>{
 const {frame,ctx,gains,filters}=await graph(t)
 for(let n=0;n<24;n++)frame(0,0)
 const tracked=[...gains.map(g=>g.gain),...filters.map(f=>f.frequency),ctx.listener.positionX,ctx.listener.upY,ctx.listener.forwardZ]
 const before=tracked.map(p=>p.writes)
 for(let n=0;n<120;n++)frame(0,0)
 assert.deepEqual(tracked.map(p=>p.writes),before)
 frame(2,0,.5)
 assert.equal(ctx.listener.positionX.writes,2)
 assert.equal(filters.filter(f=>f.frequency.value===4700).length,1)
})

test('nearest three hot stalls keep their own panners and retire on closure or travel',async t=>{
 const {frame}=await graph(t)
 const stalls=[8,-2,2,1,4,-5,20].map(x=>({x,z:0,name:'烤串'}))
 for(const name of ['奶茶','冰粉','烤面包'])stalls.push({x:.1,z:0,name})
 const play=(x=0)=>{
   let stats
   for(let i=0;i<10;i++)stats=frame(x,0,1,false,stalls)
   return stats.loops.filter(v=>v.family==='heat').map(v=>v.x).sort((a,b)=>Math.abs(a-x)-Math.abs(b-x)||a-b)
 }
 assert.deepEqual(play(),[1,-2,2])
 stalls[3].closed=true
 assert.deepEqual(play(),[-2,2,4])
 assert.deepEqual(play(22),[20,8,4])
 assert.deepEqual(play(40),[])
 for(const s of stalls)s.closed=false
 assert.deepEqual(play(),[1,-2,2])
})

test('rain, bite, gunfire, television and dialogue share a bounded mixer with independent ducking',async t=>{
 const {frame,sound,ctx}=await graph(t)
 frame(0,0)
 const stats=()=>sound.getSpatialStats()
 for(let i=0;i<40;i++)sound.shot(2)
 assert.ok(stats().groups.outside<1)
 sound.fish('bite',{x:0,z:0},{dx:0,dz:1},{distance:5})
 assert.ok(Math.abs(stats().groups.outside-10**(-5/20))<1e-6)
 for(let i=0;i<50;i++)sound.noteAt(1,1,1,500,90,.14,.2)
 assert.ok(stats().active<=stats().cap&&stats().located<=stats().spatial)
 ctx.currentTime+=.5;frame(0,0)
 assert.equal(stats().groups.outside,1)
 sound.panel(true,true)
 assert.equal(stats().groups.music,0)
 sound.panel(false)
 assert.equal(stats().groups.music,1)
 sound.visibility(false)
 assert.equal(stats().active,0)
})

test('unavailable audio leaves controls, motor and sound toggles usable, next gesture can retry',async t=>{
 await graph(t)
 const {makeSound}=await import('./atmosphere.js')
 const sound=makeSound(),Context=globalThis.AudioContext
 globalThis.AudioContext=class{constructor(){throw Error('audio busy')}}
 assert.doesNotThrow(()=>{sound.wake();sound.motor(3,true);sound.shot(1);sound.mute(true)})
 assert.equal(sound.getSpatialStats().ready,false)
 globalThis.AudioContext=Context
 sound.wake()
 assert.ok(sound.getSpatialStats().ready)
})

test('partial audio initialization releases the device and leaves no live motor on a broken context',async t=>{
 await graph(t)
 const {makeSound}=await import('./atmosphere.js')
 const sound=makeSound()
 let closed=0
 globalThis.AudioContext=class{createGain(){throw Error('unavailable')} close(){closed++}}
 sound.wake()
 assert.equal(closed,1)
 assert.doesNotThrow(()=>{sound.motor(1,true);sound.mute(false);sound.note(200,80,.1,.04)})
})

test('a denied audio resume leaves input available and can retry without creating more emitters',async t=>{
 const {ctx,sound,sources}=await graph(t)
 const count=sources.length
 let attempts=0
 ctx.state='suspended'
 ctx.resume=()=>{attempts++;throw Error('suspended')}
 assert.doesNotThrow(()=>sound.wake())
 ctx.state='interrupted'
 ctx.resume=()=>{attempts++;return Promise.reject(Error('interrupted'))}
 sound.wake()
 await Promise.resolve()
 ctx.resume=()=>{attempts++;ctx.state='running'}
 sound.wake()
 assert.equal(attempts,3)
 assert.equal(sources.length,count)
})

test('vehicle speed, reverse, skateboard lift and real line tension control distinct sources',async t=>{
 const {sound,ctx,camera}=await graph(t)
 const ride={speed:0,car:true,model:{profile:{kind:'sports'}}}
 const state={player:{x:0,z:0},ride,climate:{sky:{hour:12}}}
 const view=(dt=.1)=>{
   ctx.currentTime+=dt
   sound.updateSpatial(camera,state,{stalls:[]},null,0,dt)
   return sound.getSpatialStats()
 }
 const idle=view()
 assert.ok(!loop(idle,'car'))
 ride.speed=-15
 const fast=view()
 assert.ok(loop(fast,'motor').freq>loop(idle,'motor').freq)
 assert.equal(loop(fast,'car').hz,6000)
 state.ride={skate:true,speed:5,lift:0}
 assert.ok(loop(view(),'skate_roll'))
 state.ride.lift=.8
 assert.ok(!loop(view(),'skate_roll'))
 state.ride=null
 const f=state.fishing={phase:'reel',holding:true,tension:0,strain:0}
 const loose=loop(view(),'line')
 assert.equal(loose.hz,550)
 f.tension=1;f.strain=1.55
 const taut=loop(view(),'line')
 assert.equal(taut.hz,2100)
 assert.ok(taut.level>loose.level)
 state.fishing=null
 sound.stopLine()
 assert.ok(!loop(view(),'line'))
})

test('sustained heavy rain gates thunder and returning to fog leaves only the wet shoe layer',async t=>{
 const {sound,ctx,camera,sources}=await graph(t)
 // Use the fake audio graph's clock for the procedural buffer deadline.
 // A scheduling pause must not defer a newly prepared rain loop until the
 // thunder cue. Each mixer frame still has its normal chunk count limit.
 t.mock.method(performance,'now',()=>ctx.currentTime*1000)
 const state={player:{x:0,z:0},climate:{mode:'rain',sky:{rain:1,wet:1,hour:19,clouds:1}}}
 const view=dt=>{
   ctx.currentTime+=dt
   sound.updateSpatial(camera,state,{stalls:[]},null,0,dt)
   return sound.getSpatialStats()
 }
 view(11.95)
 const before=sources.length
 view(.1)
 assert.equal(sources.length,before+1)
 view(4)
 assert.equal(sources.length,before+1)
 state.climate={mode:'fog',sky:{rain:0,wet:.63,fog:1,hour:20}}
 const fog=view(.3)
 assert.ok(!loop(fog,'rain')&&fog.sky.wet>0)
 const n=sources.length
 sound.foot(state.player,state.climate.sky)
 assert.equal(sources.length,n+2)
 sound.foot({x:35,z:90},state.climate.sky)
 assert.equal(sources.length,n+3)
})

test('nearby stall sound is filtered once through a wall, then follows store occlusion and closing time',async t=>{
 const {sound,ctx,camera}=await graph(t)
 const state={player:{x:0,z:0}},s={name:'铁板豆腐',x:2,z:0},world={stalls:[s],clear:()=>true}
 const view=()=>{
   ctx.currentTime+=.21
   sound.updateSpatial(camera,state,world,null,0,.21)
   return sound.getSpatialStats().loops.find(v=>v.family==='heat'&&!v.retiring)
 }
 const open=view()
 assert.equal(open.hz,3100)
 world.clear=()=>false
 const wall=view()
 assert.equal(wall.hz,2200)
 assert.equal(wall.level,open.level*.5)
 state.inside=true
 const store=view()
 assert.equal(store.hz,2100)
 assert.equal(store.level,wall.level)
 s.closed=true
 assert.equal(view(),undefined)
})

test('decoded area samples fade over the synthetic fallback only while the region is active',async t=>{
 const urls=[]
 t.mock.method(globalThis,'fetch',async url=>{
   urls.push(url)
   return {ok:url.includes('market_peak')||url.includes('road_rain'),arrayBuffer:async()=>new ArrayBuffer(16)}
 })
 const {ctx,frame,sources}=await graph(t)
 ctx.decodeAudioData=async()=>({duration:1,length:1000,numberOfChannels:2})
 assert.ok(!urls.some(u=>u.includes('market_peak')))
 frame(0,0)
 await new Promise(r=>setImmediate(r))
 const ready=()=>sources.filter(s=>s.loop&&s.buffer?.length===1000)
 for(let i=0;i<6;i++)frame(0,0)
 assert.equal(ready().length,2)
 assert.ok(frame(0,0).loops.some(v=>v.key==='rain-detail'))
 let stats
 for(let i=0;i<30;i++)stats=frame(166,93,0)
 assert.ok(stats.loops.every(v=>!v.key.startsWith('market')&&!v.key.startsWith('rain')))
 assert.ok(!urls.some(u=>u.includes('ace-sample-05')))
})

test('unavailable audio does not keep resetting the frame when the first panner is refused',async t=>{
 const {sound,frame,ctx}=await graph(t)
 const fn=ctx.createPanner
 ctx.createPanner=()=>{throw Error('device limit')}
 const stalls=[{name:'铁板豆腐',x:2,z:0}]
 assert.doesNotThrow(()=>frame(0,0,0,false,stalls))
 assert.doesNotThrow(()=>sound.alert({x:0,z:0}))
 ctx.createPanner=fn
 sound.wake()
 assert.ok(frame(0,0,0,false,stalls).ready)
})
test('a motionless cook is silent and an NPC under the arcade does not generate an extra wet shoe',async t=>{
 const {ctx,camera,sound,sources}=await graph(t)
 const {makeSound}=await import('./sound.js')
 sound.mute(true)
 const fresh=makeSound({sheltered:p=>weather.sheltered(p)})
 fresh.wake()
 const q={x:7,z:0,mode:'wander',phase:2,actor:{root:{position:{y:0}}}}
 const view=()=>{
   ctx.currentTime+=.21
   camera.position.set(6,2,0)
   fresh.updateSpatial(camera,{player:{x:6,z:0},climate:{sky:{wet:1,hour:19}}},{people:[q]},null,0,.21)
 }
 view()
 const n=sources.length
 q.phase=4;view()
 assert.equal(sources.length,n+1)
 q.mode='idle';q.phase=7;view()
 assert.equal(sources.length,n+1)
})
test('stable loaded reel, release, and a second cast free the mechanical loop and the line promptly',async t=>{
 t.mock.method(globalThis,'fetch',async url=>({ok:url.includes('reel_'),arrayBuffer:async()=>new ArrayBuffer(20)}))
 const {sound,ctx,camera}=await graph(t)
 ctx.decodeAudioData=async()=>({length:1000,duration:4,numberOfChannels:1})
 const f={phase:'reel',tension:.8,strain:.9,holding:true}
 const state={player:{x:0,z:0},fishing:f}
 const run=()=>{
   ctx.currentTime+=.02
   sound.updateSpatial(camera,state,{stalls:[]},null,0,.02)
   return sound.getSpatialStats()
 }
 run();await new Promise(r=>setImmediate(r))
 assert.ok(loop(run(),'ratchet'))
 f.holding=false
 assert.ok(!loop(run(),'ratchet'))
 assert.ok(loop(run(),'line'))
 f.phase='caught';run();run();run();run()
 assert.ok(!run().loops.some(v=>v.key==='line'||v.key==='ratchet'))
})

test('48 kHz cold start splits long grains across frames, preserves the first shot and cancels pending work on mute',async t=>{
 const {frame,sound,sources}=await graph(t,{rate:48000,low:true})
 const stalls=[{name:'铁板鱿鱼',x:2,z:1},{name:'烤串',x:-3,z:2}]
 const first=frame(0,0,1,false,stalls)
 assert.equal(first.cap,16)
 assert.ok(first.preparing>0&&!loop(first,'rain'))
 const n=sources.length
 sound.shot(1)
 assert.equal(sources.length,n+1)
 let stable
 for(let i=0;i<200;i++)stable=frame(0,0,1,false,stalls)
 assert.ok(loop(stable,'rain')&&loop(stable,'market_peak'))
 assert.equal(stable.loops.filter(v=>v.family==='heat').length,2)
 assert.equal(stable.preparing,0)
 assert.ok(frame(166,93,1,true).preparing>0)
 sound.mute(true)
 assert.equal(sound.getSpatialStats().preparing,0)
 assert.equal(sound.getSpatialStats().active,0)
})

test('counter service gates the Chinese vendor cue, cleaver cooldown and cancellation',async t=>{
 t.mock.method(globalThis,'fetch',async url=>({ok:/vendor|cleaver/.test(url),arrayBuffer:async()=>new ArrayBuffer(16)}))
 const {ctx,sound,camera,sources}=await graph(t)
 ctx.decodeAudioData=async()=>({duration:1,length:340,numberOfChannels:1})
 const s={x:1,z:0,name:'铁板鱿鱼'},p={}
 const state={player:{x:0,z:0}},world={stalls:[s],vendors:new Map([[s,p]])}
 const view=dt=>{
   ctx.currentTime+=dt
   sound.updateSpatial(camera,state,world,null,0,dt)
 }
 view(.2)
 await new Promise(r=>setImmediate(r))
 const count=()=>sources.filter(v=>!v.loop&&v.buffer?.length===340).length
 t.mock.method(Math,'random',()=>.1)
 sound.serve(s,p,false)
 assert.equal(count(),0)
 sound.serve(s,p,true)
 assert.equal(count(),1)
 sound.serve(s,p,true)
 assert.equal(count(),1)
 let stopped=false
 sources.at(-1).stop=()=>stopped=true
 p.fear=1;view(.1)
 assert.ok(stopped)
 p.fear=0
 s.name='丰城烤鸭';sound.serve(s,p,false);sound.serve(s,p,false)
 assert.equal(count(),2)
 view(6.1);sound.serve(s,p,false)
 assert.equal(count(),3)
 s.closed=true;view(12.1);sound.serve(s,p,true)
 assert.equal(count(),3)
})

const flushSpeech=()=>new Promise(resolve=>setImmediate(resolve))
test('new dialogue shares one foreground slot and cache, tracks speech moving indoors, ducks/release and obeys volume',async t=>{
 const files=[]
 t.mock.method(globalThis,'fetch',async url=>{
   if(!url.includes('/voices/'))return {ok:false}
   files.push(url)
   return {ok:true,arrayBuffer:async()=>new ArrayBuffer(15)}
 })
 const {frame,sound,ctx,sources}=await graph(t,{low:true})
 ctx.decodeAudioData=async()=>({duration:4,length:192000,numberOfChannels:1})
 const events=[],p={x:215,z:68,groundY:1.8}
 const play=id=>sound.line(id,p,n=>events.push(n),end=>events.push(end))
 frame(214,67,0,false)
 assert.equal(files.length,0)
 sound.speechVolume(.42)
 const cancel=play('hawking-01')
 for(let i=0;i<12;i++)assert.equal(play('fishing-01'),undefined)
 await flushSpeech()
 assert.deepEqual(files,['audio/voices/hawking-01.mp3'])
 assert.deepEqual(events,[4])
 const source=sources.find(v=>v.buffer?.length===192000),filter=source.out,pan=filter.out.out
 assert.equal(pan.distanceModel,'inverse')
 assert.equal(pan.panningModel,'equalpower')
 assert.equal(pan.positionX.value,215)
 assert.equal(filter.frequency.value,16000)
 p.x+=1;p.groundY=1.9
 const {groups}=frame(215,68,0,true)
 assert.equal(pan.positionX.value,216)
 assert.ok(Math.abs(pan.positionY.value-3.45)<1e-6)
 assert.equal(filter.frequency.value,1800)
 assert.equal(groups.speech,.42)
 for(const bus of ['outside','room','music','stalls','rain','tv'])assert.ok(groups[bus]<1,bus)
 cancel()
 assert.equal(sound.getSpatialStats().groups.music,1)
 play('hawking-01');await flushSpeech()
 assert.equal(files.length,1)
 source.onended()
 assert.ok(sound.getSpatialStats().groups.music<1)
 sources.at(-1).onended()
 assert.equal(sound.getSpatialStats().groups.music,1)
 assert.deepEqual(events,[4,'cancel',4,'ended'])
 sound.speechVolume(0);play('home-01')
 assert.equal(files.length,1)
})

test('missing, HTML, broken MP3, late decode and mute never replay or hold ducking',async t=>{
 const files=[],results=[]
 let deliver
 t.mock.method(globalThis,'fetch',async url=>{
   if(!url.includes('/voices/'))return {ok:false}
   files.push(url)
   if(url.includes('home'))throw Error('offline')
   if(url.includes('dispute'))return {ok:false}
   if(url.includes('patrol'))return {ok:true,headers:{get:()=>'text/html'}}
   return {ok:true,arrayBuffer:async()=>new ArrayBuffer(4)}
 })
 const {frame,sound,ctx}=await graph(t,{clips:{original:'YQ=='}})
 frame(0,0,0)
 const play=id=>sound.line(id,null,seconds=>results.push(seconds),reason=>results.push(reason))
 ctx.decodeAudioData=async()=>{throw Error('decode failure')}
 for(const id of ['home-01','dispute-01','patrol-01','fishing-01','home-01']){
   play(id);await flushSpeech()
 }
 assert.deepEqual(results,Array(5).fill('missing'))
 assert.equal(files.length,4)
 ctx.decodeAudioData=()=>new Promise(resolve=>{deliver=resolve})
 play('greeting-01');await flushSpeech()
 sound.mute(true);sound.mute(false)
 deliver({duration:2,length:96000,numberOfChannels:1});await flushSpeech()
 assert.equal(results.at(-1),'cancel')
 assert.equal(sound.getSpatialStats().groups.music,1)
 play('greeting-01');await flushSpeech()
 assert.equal(results.at(-1),2)
 ctx.decodeAudioData=async()=>({duration:2,length:550,numberOfChannels:1})
 await sound.voice('original','你好',1,false)
 assert.equal(play('greeting-01'),undefined)
 assert.equal(results.at(-1),'cancel')
 sound.reset()
})

test('a refused buffer start cannot leave a live or un-stoppable voice slot',async t=>{
 t.mock.method(globalThis,'fetch',async url=>({ok:url.includes('/voices/'),arrayBuffer:async()=>new ArrayBuffer(15)}))
 const {ctx,sound}=await graph(t)
 ctx.decodeAudioData=async()=>({duration:4,length:192000,numberOfChannels:1})
 const source=ctx.createBufferSource
 ctx.createBufferSource=()=>{
   const s=source()
   s.start=s.stop=()=>{throw Error('audio suspended')}
   return s
 }
 const count=sound.getSpatialStats().active
 const results=[]
 sound.line('home-01',null,noop,result=>results.push(result))
 await flushSpeech()
 assert.deepEqual(results,['missing'])
 assert.equal(sound.getSpatialStats().active,count)
 assert.doesNotThrow(()=>sound.mute(true))
})

test('a silent speech engine with no end or error callback releases ducking and the speech slot',async t=>{
 t.mock.timers.enable({apis:['setTimeout']})
 const {sound}=await graph(t)
 const saved=Object.getOwnPropertyDescriptor(globalThis,'speechSynthesis')
 const old=Object.getOwnPropertyDescriptor(globalThis,'SpeechSynthesisUtterance')
 t.after(()=>{
   if(saved)Object.defineProperty(globalThis,'speechSynthesis',saved)
   else delete globalThis.speechSynthesis
   if(old)Object.defineProperty(globalThis,'SpeechSynthesisUtterance',old)
   else delete globalThis.SpeechSynthesisUtterance
 })
 let queued
 globalThis.SpeechSynthesisUtterance=class{}
 globalThis.speechSynthesis={getVoices:()=>[{lang:'zh-CN',localService:true}],speak:u=>queued=u,
   cancel:()=>queued=null,speaking:false}
 await sound.voice('broken','你好',1,false)
 assert.equal(queued.lang,'zh-CN')
 assert.ok(sound.getSpatialStats().groups.music<1)
 t.mock.timers.tick(16000)
 assert.equal(sound.getSpatialStats().groups.music,1)
 assert.equal(sound.conversing,false)
 assert.equal(queued,null)
})

test('counter service and player approaches respect one shared vendor cooldown, voice off skips vendor prefetch',async t=>{
 const {createDialogue}=await import('./dialogue.js')
 const files=[]
 t.mock.method(globalThis,'fetch',async url=>{
   files.push(url)
   return {ok:url.includes('vendor')||url.includes('voices/'),arrayBuffer:async()=>new ArrayBuffer(15)}
 })
 const {ctx,camera,sound,sources}=await graph(t)
 ctx.decodeAudioData=async()=>({duration:3,length:72000,numberOfChannels:1})
 const state={time:0,player:{x:0,y:0,z:0}},s={x:2,z:0,name:'丰城烧烤'}
 const p={x:2,z:0,job:'cook',stall:s,site:s}
 const world={people:[p],extras:[],stalls:[s],vendors:new Map([[s,p]]),clear:()=>true}
 const d=state.dialogue=createDialogue(state,world,sound,{x:215,z:68},()=>0)
 const view=dt=>{
   state.time=ctx.currentTime+=dt
   sound.updateSpatial(camera,state,world,null,0,dt)
 }
 sound.speechVolume(0);view(.2);await flushSpeech()
 assert.ok(!files.some(url=>/vendor|onlookers|voices/.test(url)))
 sound.speechVolume(1);view(.2);await flushSpeech()
 t.mock.method(Math,'random',()=>.1)
 const started=()=>sources.filter(v=>v.buffer?.length===72000).length
 sound.serve(s,p,true)
 assert.equal(started(),1)
 assert.equal(d.canCall(p),false)
 view(13)
 d.update()
 assert.equal(d.bubble,null)
 assert.ok(!files.some(url=>url.includes('/voices/')))
 state.player.x=15;view(20);d.update()
 state.player.x=0;view(.4);d.update()
 await flushSpeech()
 assert.equal(d.bubble.kind,'hawking')
 assert.equal(started(),2)
 view(14);d.update()
 sound.serve(s,p,true)
 assert.equal(started(),2)
 sound.reset()
})

test('stale clip rejected between frames and slow requests time out without replay or retry',async t=>{
 t.mock.timers.enable({apis:['setTimeout']})
 const urls=[]
 let respond
 t.mock.method(globalThis,'fetch',async url=>{
   if(!url.includes('/voices/'))return {ok:false}
   urls.push(url)
   if(url.includes('greeting'))await new Promise(resolve=>{respond=resolve})
   return {ok:true,arrayBuffer:async()=>new ArrayBuffer(15)}
 })
 const {ctx,sound}=await graph(t)
 ctx.decodeAudioData=async()=>({duration:2,length:40000,numberOfChannels:1})
 const events=[],mark=e=>events.push(e)
 sound.line('english-01',null,mark,mark,()=>false)
 await flushSpeech()
 assert.deepEqual(events,['cancel'])
 sound.line('greeting-01',null,mark,mark)
 await flushSpeech()
 t.mock.timers.tick(1201)
 assert.deepEqual(events,['cancel','missing'])
 respond();await flushSpeech()
 assert.equal(events.length,2)
 assert.equal(sound.getSpatialStats().groups.music,1)
 sound.line('greeting-01',null,mark,mark);await flushSpeech()
 assert.equal(events.at(-1),2)
 assert.equal(urls.length,2)
 sound.reset()
})

test('surrender loads a single lazy clip, mono panner, linear 10–16 m tail and cutoff follow the camera',async t=>{
 const {createDialogue}=await import('./dialogue.js')
 const {threaten}=await import('./reactions.js')
 const files=[]
 t.mock.method(globalThis,'fetch',async url=>{
   if(!url.includes('/voices/'))return {ok:false}
   files.push(url)
   return {ok:true,arrayBuffer:async()=>new ArrayBuffer(16)}
 })
 const {ctx,frame,sources,sound}=await graph(t,{low:true})
 ctx.decodeAudioData=async()=>({duration:3.2,length:70001,numberOfChannels:2})
 const state={time:0,gun:1,aim:true,player:{x:0,y:0,z:0}}
 const p={x:0,z:-3,groundY:1.45,storyId:'linwan'}
 const d=state.dialogue=createDialogue(state,{people:[p],extras:[]},sound,{x:200,z:50})
 frame(0,0,0)
 d.aimed(threaten(p))
 assert.deepEqual(files,[])
 state.time=.2;d.aimed(threaten(p))
 assert.equal(d.bubble,null)
 await flushSpeech()
 assert.deepEqual(files,['audio/voices/voice-surrender-15.mp3'])
 assert.equal(d.bubble.text,'别对着我！我就拍了个饼！')
 const src=sources.find(s=>s.buffer?.length===70001)
 const amp=src.out.out,pan=amp.out
 assert.equal(pan.channelCount,1)
 assert.equal(pan.channelCountMode,'explicit')
 assert.equal(pan.distanceModel,'inverse')
 assert.equal(pan.refDistance,2.4)
 assert.equal(pan.rolloffFactor,1.1)
 assert.equal(pan.maxDistance,16)
 assert.equal(pan.positionZ.value,-3)
 assert.equal(sound.line('patrol-01',p,noop,noop),undefined)
 let stopTime
 src.stop=t=>{stopTime=t}
 frame(0,7,0)
 const level=amp.gain.value
 assert.ok(level>0)
 p.x=2
 frame(2,8,0)
 assert.equal(pan.positionX.value,2)
 assert.ok(Math.abs(amp.gain.value/level-5/6)<1e-6)
 frame(2,10,0)
 assert.ok(Math.abs(amp.gain.value/level-.5)<1e-6)
 assert.equal(stopTime,undefined)
 // Raise the mouth so 3D distance exceeds 16 m even at 13 m horizontally.
 p.groundY+=10
 frame(2,10,0)
 assert.equal(stopTime,ctx.currentTime+.008)
 src.onended()
 assert.equal(sound.getSpatialStats().groups.music,1)
})

test('missing English and broken Chinese surrender MP3 fall back once without synthesis or delayed playback',async t=>{
 const {createDialogue}=await import('./dialogue.js')
 const {threaten,clearReaction}=await import('./reactions.js')
 const files=[]
 t.mock.method(globalThis,'fetch',async url=>{
   if(!url.startsWith('audio/voices/'))return {ok:false}
   files.push(url)
   return {ok:!url.endsWith('-20.mp3'),arrayBuffer:async()=>new ArrayBuffer(16)}
 })
 const {ctx,frame,sound}=await graph(t)
 ctx.decodeAudioData=async()=>{throw Error('invalid MP3')}
 const state={time:0,gun:2,aim:true,player:{x:0,y:1,z:0},climate:{sky:{hour:12}}}
 const p={x:2,z:0,job:'pier',post:true,name:'游客',i:6}
 const d=state.dialogue=createDialogue(state,{people:[],extras:[p]},sound,{x:200,z:50},()=>0)
 frame(0,0,0)
 for(let i=0;i<3;i++){
   clearReaction(p)
   state.time=i*21;d.update();d.aimed(threaten(p))
   state.time+=.21;d.aimed(threaten(p))
   await flushSpeech()
   assert.equal(d.bubble.text,i%2?'我不慌，是腿自己抖！':'我不动！眨个眼行吧？')
   assert.equal(d.bubble.end,state.time+2.4)
 }
 assert.deepEqual(files.map(s=>s.slice(-6)),['20.mp3','07.mp3','10.mp3'])
 assert.equal(sound.getSpatialStats().groups.music,1)
})

for(const present of [true,false])test('all 20 mapped identities use exact MP3 paths and design captions with '+(present?'decoded clips':'missing files'),async t=>{
 const {createDialogue}=await import('./dialogue.js')
 const {threaten}=await import('./reactions.js')
 const rows=readFileSync('SURRENDER-LINES.md','utf8').split('\n')
   .filter(row=>/^\| \d\d \|/.test(row)).map(row=>row.split('|').map(x=>x.trim()))
 assert.equal(rows.length,20)
 const requested=[]
 t.mock.method(globalThis,'fetch',async url=>{
   if(!url.startsWith('audio/voices/'))return {ok:false}
   requested.push(url)
   return {ok:present,arrayBuffer:async()=>new ArrayBuffer(8)}
 })
 const {ctx,frame,sound,sources}=await graph(t,{low:true})
 ctx.decodeAudioData=async()=>({duration:2.25,length:54000,numberOfChannels:1})
 t.mock.method(sound,'voice',()=>assert.fail('a surrender clip cannot use speech synthesis'))
 frame(0,0,0)
 const walk={job:'local'},cook={job:'cook'},elder={ageGroup:'elder'},young={ageGroup:'young'}
 const patrol={job:'patrol',post:true}
 const cast=[
   [cook,0],[cook,.5],[cook,.99],[{...cook,stall:{name:'双蛋煎饼'}}],[{...cook,stall:{name:'红糖冰粉'}}],
   [walk,.1],[walk,.3],[walk,.5],[walk,.7],[walk,.9],
   [elder,0],[{storyId:'chen'}],[elder,.99],[{storyId:'ajie'}],[{storyId:'linwan'}],
   [young,0],[young,.99],[patrol,0],[patrol,.99],[{job:'pier',post:true,name:'游客',i:6},0]
 ]
 assert.deepEqual(requested,[])
 for(const [i,[role,roll=0]] of cast.entries()){
   const p={...walk,...role,x:0,z:-3,groundY:1.45}
   const state={time:0,gun:1,aim:true,player:{x:0,y:0,z:0},climate:{sky:{hour:12}}}
   const other={...walk,x:2,z:-3,actor:{root:{visible:true}}}
   const world={people:[p,other],extras:[],clear:()=>true}
   const d=state.dialogue=createDialogue(state,world,sound,{x:215,z:68},()=>roll)
   d.aimed(threaten(p))
   assert.equal(requested.length,i)
   state.time=.2;d.aimed(threaten(p))
   assert.equal(d.bubble,null)
   await flushSpeech()
   const row=rows[i],expected=present||i!==19?row:rows[6]
   assert.equal(requested[i],'audio/voices/'+row[6].slice(1,-1))
   assert.equal(d.bubble.p,p)
   assert.equal(d.bubble.text,expected[7])
   assert.equal(d.bubble.start,.2)
   assert.equal(d.bubble.end,.2+(present?2.25+.2:2.4))
   if(present){
     const src=sources.at(-1)
     assert.equal(src.buffer.length,54000)
     assert.ok(sound.getSpatialStats().groups.outside<1)
     state.time+=2.25
     src.onended()
   }
   assert.equal(sound.getSpatialStats().groups.outside,1)
   state.time=d.bubble.end;d.update()
   assert.equal(d.bubble,null)
 }
 assert.equal(requested.length,20,'missing 20 reuses the failed-07 cache')
})

test('night market | pot and coal use distinct grains and follow the game clock while cold desserts remain silent',async t=>{
 const {ctx,camera,sound}=await graph(t,{rate:48000,low:true})
 const state={time:0,player:{x:0,z:0},climate:{sky:{hour:20,night:1,rain:0}}}
 const stalls=['牛杂粉','烧烤','冰粉'].map((name,i)=>({name,x:1+i,z:0}))
 const frame=time=>{
   state.time=time
   ctx.currentTime+=1/30
   sound.updateSpatial(camera,state,{stalls},null,0,1/30)
   return sound.getSpatialStats().loops.filter(v=>v.family==='heat'&&!v.retiring).sort((a,b)=>a.x-b.x)
 }
 for(let n=0;n<240;n++)frame(0)
 const base=frame(0),burst=frame(1/3),coast=frame(2.1)
 assert.deepEqual(base.map(q=>q.x),[1,2])
 assert.deepEqual(base.map(q=>q.hz),[580,1280])
 for(let i=0;i<2;i++){
   assert.equal(base[i].key,burst[i].key)
   assert.ok(burst[i].level>base[i].level*1.5&&burst[i].hz>base[i].hz)
   assert.equal(base[i].hz,coast[i].hz)
 }
 stalls[0].closed=true
 assert.deepEqual(frame(2.2).map(q=>q.x),[2])
})

test('review | nearby voices fade with walkers, a long move and a mute reset cannot carry the old crowd',async t=>{
 const {ctx,camera,sound}=await graph(t)
 const state={player:{x:0,z:0},time:0,climate:{sky:{hour:20,night:1,rain:0}}}
 const world={stalls:[],people:Array.from({length:10},(_,i)=>({x:.8,z:i*.42,phase:1}))}
 const frame=()=>{
   state.time+=.11;ctx.currentTime+=.11
   camera.position.set(state.player.x,1.8,state.player.z)
   sound.updateSpatial(camera,state,world,null,0,.11)
   return sound.getSpatialStats().sky.crowd
 }
 const high=frame()
 world.people=[]
 frame()
 const lower=frame()
 assert.ok(lower>0&&lower<high)
 state.player.z=-37
 assert.equal(frame(),0)
 world.people=[{x:.5,z:-36}]
 for(let i=0;i<5;i++)frame()
 assert.ok(frame()>0)
 sound.reset()
 world.people=[]
 assert.equal(frame(),0)
})
