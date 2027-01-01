import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gzipSync} from 'node:zlib'
import * as T from 'three'
import {screen,sofa,siteAt,rooms} from './homeLayout.js'
import {sofaSeat,sofaCamera} from './tvSeat.js'
import {tuner,tvMix,channels,fitVideo} from './tvMedia.js'

const noop=()=>{}
const {terrain,boxes,cylinders}=JSON.parse(fs.readFileSync('../resources/port/collision.json'))
const samples=[]
for(let i=0;i<terrain.length;i+=3)
 samples[Math.round((terrain[i]+70)/2.5)+57*Math.round((terrain[i+2]+70)/2.5)]=Math.round(terrain[i+1]*1000)
globalThis.document={getElementById:()=>({textContent:JSON.stringify({boxes,cylinders,samples}),remove(){}})}
const {portWall,homeBay,offsetX,offsetZ}=await import('./portGround.js')
const X=homeBay.x+offsetX,Z=homeBay.z+offsetZ,floor=homeBay.y+.012
const world={blocked:(x,z)=>portWall(x,z,.24)}
function fixture(x,z,p=new T.Vector3()){
 p.set(X+x,floor,Z+z);p.a=0
 const state={player:p,yaw:.7,pitch:.21,gun:4}
 let playing=false
 const seat=sofaSeat({world,state,X,Z,floor,resetInput:noop,stride:noop,notice:noop,
   move(x,z,a){p.set(x,floor,z);state.yaw=a;state.pitch=0},
   ready(){playing=true},close(){playing=false}})
 return {seat,state,p,get playing(){return playing}}
}

test('from the TV or sofa, follow a clear route around the tea table, sit, stand and restore controls',()=>{
 for(const [x,z] of [[-4.45,2.6],[-2.59,2.75],[-4.21,.05],[-5.33,.4],[-5.54,.04],[-3.16,0]]){
   assert.ok(['sofa','tv'].includes(siteAt(x,z)),[x,z,siteAt(x,z)].join(','))
   const f=fixture(x,z),{seat,p,state}=f
   assert.ok(seat.start(),[x,z].join(','))
   assert.ok(!seat.start())
   for(let i=0;i<280&&!f.playing;i++){
     assert.ok(!f.playing)
     if(state.watching.phase==='approach')assert.ok(!world.blocked(p.x,p.z))
     seat.tick(1/60)
   }
   assert.ok(f.playing,[x,z].join(','))
   assert.equal(state.watching.sit,1)
   assert.equal(state.gun,0)
   assert.equal(p.x,X+sofa.x);assert.equal(p.z,Z+sofa.z)
   state.contacts={free:(x,z)=>Math.abs(x-X-sofa.x)>.58}
   seat.leave();seat.leave()
   assert.ok(!f.playing)
   for(let i=0;i<60;i++)seat.tick(1/60)
   assert.ok(!state.watching&&!world.blocked(p.x,p.z)&&state.contacts.free(p.x,p.z))
   assert.equal(state.gun,4);assert.equal(state.yaw,.7);assert.equal(state.pitch,.21)
 }
})
test('blocked approach, cancellation, external move and unavailable input states',()=>{
 const f=fixture(-4.6,.04)
 for(const key of ['ride','seat','down','fishing','boarding','sleep']){
   f.state[key]=true;assert.equal(f.seat.start(),false);f.state[key]=null
 }
 f.state.contacts={free:()=>false}
 assert.ok(!f.seat.start())
 f.state.contacts=null
 f.seat.start();f.seat.tick(.02);f.seat.leave()
 const cancelled=f.p.clone()
 assert.ok(f.state.watching.cancel&&!f.playing)
 for(let i=0;i<12;i++)f.seat.tick(.04)
 assert.ok(!f.state.watching)
 assert.ok(f.p.equals(cancelled))
 f.seat.start(true);assert.ok(f.playing)
 f.p.z+=12;f.seat.tick(.01)
 assert.ok(!f.state.watching&&!f.playing)
 assert.equal(f.p.z,Z+sofa.z+12)
})
test('both drag limits keep the whole screen clear of the remote on portrait, landscape and desktop',()=>{
 const cam=new T.PerspectiveCamera(62,1,.038,220)
 const lens=sofaCamera(cam,X,Z,homeBay.y)
 lens.capture()
 for(const [w,h,remote] of [[1366,768,125],[800,600,116],[844,390,76],[667,320,76],
   [360,740,174],[320,568,157],[320,480,153],[720,540,68],[1080,720,120],[915,412,81],
   [568,320,63],[1024,579,119],[1024,768,124],[390,844,177]]){
   globalThis.innerHeight=h
   cam.aspect=w/h
   for(const eyeX of [-.19,0,.19])for(const eyeY of [-.095,0,h<700?.035:.065]){
     lens.view({age:2,phase:'seated',elapsed:2,eyeX,eyeY},{position:new T.Vector3()})
     assert.ok(!portWall(cam.position.x,cam.position.z,.1,cam.position.y))
     for(const s of [-1,1])for(const t of [-1,1]){
       const point=new T.Vector3(X+screen.x+s*screen.w/2,homeBay.y+screen.y+t*screen.h/2,Z+screen.z)
       const node=point.clone().project(cam)
       const bottom=(node.y+1)*h/2,side=(1-Math.abs(node.x))*w/2,top=h-bottom
       assert.ok(side>=4&&top>=.08*h&&bottom>=remote,[w,h,eyeX,eyeY,side,top,bottom].join(' / '))
       if(!eyeX&&!eyeY)assert.ok(Math.abs(node.x)>.4&&Math.abs(node.y)>.07)
       for(let j=0;j<40;j++){
         const v=cam.position.clone().lerp(point,j/48)
         assert.ok(!portWall(v.x,v.z,.01,v.y))
       }
     }
   }
 }
})
function media(t,request){
 t.mock.timers.enable({apis:['setTimeout']})
 const videos=[],frames=[],loads=[]
 let active=0,gain,lastTexture
 const tv=tuner({
   request:(url,opt)=>{loads.push({url,opt});return request?request(url,opt):{ok:true,blob:async()=>new Blob(['fixture'])}},
   makeVideo(){
     active++
     assert.equal(active,1)
     const v={volume:1,videoWidth:854,videoHeight:480,duration:3.75,play(){v.onplaying()},pause(){v.paused=true},
       removeAttribute(name){assert.equal(name,'src');delete v.src},load(){active--}}
     videos.push(v)
     return v
   },
   picture:(mode,index,texture)=>{frames.push(mode);if(texture)lastTexture=texture},
   changed:noop,audio:()=>({set(v){gain=v},disconnect:noop})})
 async function flush(){await new Promise(resolve=>setImmediate(resolve))}
 return {tv,videos,loads,frames,flush,get active(){return active},get gain(){return gain},get texture(){return lastTexture}}
}
test('lazy single decoder, 600 ms snow, random seek, loop, real VideoTexture and release',async t=>{
 const m=media(t),{tv}=m
 tv.command('Power')
 assert.equal(m.loads.length,0)
 tv.unlock();tv.enter(1);await m.flush()
 assert.equal(m.loads[0].url,'tv/tv-02-market.mp4')
 const v=m.videos[0]
 v.onloadedmetadata()
 assert.ok(v.loop&&v.playsInline&&v.currentTime>=0&&v.currentTime<v.duration)
 t.mock.timers.tick(599)
 assert.equal(tv.status.signal,'snow')
 t.mock.timers.tick(1)
 assert.equal(tv.status.signal,'playing');assert.ok(m.texture.isVideoTexture)
 let disposed=false
 m.texture.addEventListener('dispose',()=>disposed=true)
 tv.mix(4,1,false)
 const old=m.gain
 tv.command('ArrowDown');tv.mix(4,1,false)
 assert.ok(m.gain<old&&m.gain>0)
 tv.mix(4,1,true);assert.equal(m.gain,0)
 tv.command('Power')
 assert.ok(v.paused&&!v.src&&disposed&&!tv.status.power&&m.active===0)
 tv.command('Power');await m.flush();assert.equal(m.active,1)
 tv.visibility(false);assert.equal(m.active,0)
 tv.visibility(true);await m.flush();assert.equal(m.active,1)
 tv.leave();assert.equal(m.active,0)
 tv.command('Digit1');assert.ok(!tv.status.power)
})
test('channel wrap, number shortcuts, rapid retune aborts earlier fetches, volume limits',async t=>{
 const m=media(t),{tv}=m
 tv.enter()
 for(const [key,index] of [['ArrowLeft',2],['ArrowRight',0],['Digit2',1],['Numpad3',2],['Digit1',0]]){
   tv.command(key)
   assert.equal(tv.status.index,index)
   assert.equal(m.loads.at(-1).url,channels[index].src)
   assert.ok(m.loads.at(-2).opt.signal.aborted)
 }
 await m.flush()
 assert.equal(m.videos.length,1)
 for(let i=0;i<35;i++)tv.command('ArrowUp')
 assert.equal(tv.status.volume,100)
 for(let i=0;i<35;i++)tv.command('ArrowDown')
 assert.equal(tv.status.volume,0)
 tv.leave();assert.equal(m.active,0)
})
test('404, network rejection, decoder error and timeout give a usable fallback without retry loops',async t=>{
 let tries=0
 const m=media(t,async()=>{
   if(++tries===1)return {ok:false}
   if(tries===2)throw Error('network')
   if(tries===4)return new Promise(noop)
   return {ok:true,blob:async()=>new Blob(['fixture'])}
 })
 m.tv.enter()
 for(let i=0;i<4;i++){
   await m.flush()
   if(i===2)m.videos[0].onerror()
   t.mock.timers.tick(12500)
   assert.equal(m.tv.status.signal,'missing')
   assert.equal(m.active,0)
   assert.equal(m.loads.length,i+1)
   m.tv.command('ArrowRight')
 }
 await m.flush()
 m.videos.at(-1).onloadedmetadata();t.mock.timers.tick(320)
 assert.equal(m.tv.status.signal,'playing')
 m.tv.leave()
})
test('letterbox and pillarbox preserve source aspect, acoustic falloff responds to view, distance and volume',()=>{
 for(const ratio of [640/480,854/480,2.4]){
   const [w,h]=fitVideo(screen.w,screen.h,ratio)
   assert.ok(w<=screen.w&&h<=screen.h)
   assert.ok(Math.abs(w/h-ratio)<1e-6)
 }
 const near=tvMix(55,4,1)
 assert.ok(near.gain>tvMix(55,5,1).gain&&near.gain>tvMix(55,4,.8).gain)
 assert.ok(near.cutoff>tvMix(55,4,.8).cutoff)
 assert.equal(tvMix(0,4,1).gain,0)
})

async function sofaActor(){
 const {makeActor}=await import('./actors.js')
 const {loadHeroSkin}=await import('./heroSkin.js')
 globalThis.self=globalThis
 globalThis.Image=class{set src(v){this.height=1;queueMicrotask(()=>this.onload?.())}}
 globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
 const tag=data=>({textContent:data.toString('base64'),remove(){}})
 const hero=makeActor(),player=hero.root.position
 const oldLoad=T.TextureLoader.prototype.load
 T.TextureLoader.prototype.load=()=>new T.Texture()
 try{
   hero.skin=await loadHeroSkin(hero,tag(gzipSync(fs.readFileSync('../resources/rocketbox/Male_Adult_10.low.glb'))),
     tag(fs.readFileSync('rocketbox-anims.json.gz')))
 }finally{T.TextureLoader.prototype.load=oldLoad}
 const v=new T.Vector3()
 const meshes=Object.values(hero.skin.meshes)
 assert.equal(meshes.length,3)

 return {hero,player,meshes,v}
}

test('Rocketbox sofa entry and rise keep the body clear of the floor, table, seat and backrest',async()=>{
 const {hero,player,meshes,v}=await sofaActor()
 const f=fixture(-4.63,2.59,player)
 f.seat.start()
 let worst=[0,0,0,0],underside=1
 const soles=[1,1]
 for(let i=0;i<50;i++){
   if(i===25)f.seat.leave()
   f.seat.tick(.04)
   hero.root.rotation.set(0,-player.a,0)
   hero.skin.update(.04,0,0,0,0,f.state)
   hero.root.updateMatrixWorld(true)
   for(const m of meshes)for(let k=0;k<m.geometry.attributes.position.count;k++){
     m.getVertexPosition(k,v).applyMatrix4(m.matrixWorld)
     const x=v.x-X,y=v.y-homeBay.y,z=v.z-Z
     const depths=[-y,Math.min(.46-y,z-1.27,2.09-z),Math.min(sofa.top-y,z-3.007),Math.min(1.09-y,z-3.69)]
     for(let j=0;j<4;j++)worst[j]=Math.max(worst[j],depths[j])
     if(i===24){
       if(z>3.08)underside=Math.min(y,underside)
       const foot=Number(x>sofa.x)
       soles[foot]=Math.min(soles[foot],y)
     }
   }
 }
 console.log('Maximum contact depths and seated height, soles',worst,underside,soles)
 assert.ok(worst.every(n=>n<.005)&&Math.abs(underside-sofa.top)<.01)
 assert.ok(soles.every(y=>Math.abs(y-.022)<.009),'both shoes must rest on the rug')
})

test('the TV mesh switches between standby LED, static, aspect-fitted film, test card and black',async()=>{
 const {mountTelevision}=await import('./tvScreen.js')
 const g=new T.Group(),bay={tv:false}
 const {glass,led,show}=mountTelevision(g,bay)
 show(false)
 assert.ok(glass.visible&&led.visible&&!g.children[0].visible)
 const ctx=new Proxy({createLinearGradient:()=>({addColorStop:noop})},{get:(o,k)=>o[k]??noop})
 document.createElement=()=>({getContext:()=>ctx})
 bay.tv=true;show(false)
 const {picture,tick}=bay.television
 const [view,osd]=g.children[0].children
 picture('snow',0)
 const n=view.material.map,version=n.version
 tick(1/60);assert.equal(n.version,version)
 tick(.07);assert.ok(n.version>version&&osd.visible&&!led.visible)
 const texture=new T.VideoTexture({videoWidth:640,videoHeight:480})
 picture('playing',0,texture)
 assert.ok(view.scale.x<screen.w&&view.scale.y===screen.h)
 assert.equal(view.material.map,texture)
 tick(3);assert.ok(!osd.visible)
 picture('missing',1)
 assert.ok(view.material.map.isCanvasTexture&&osd.visible)
 bay.tv=false;picture('off');show(false)
 assert.ok(!g.children[0].visible&&glass.visible&&led.visible&&!view.material.map)
 texture.dispose()
})

test('all accessible approach samples can reach the seat without hitting the table',()=>{
 let n=0
 const count={tea:0,book:0,sofa:0,tv:0}
 for(let z=-.4;z<3.21;z+=.1)for(let x=-6.4;x<-2.52;x+=.1){
   const id=siteAt(x,z)
   if(!Object.hasOwn(count,id)||world.blocked(X+x,Z+z))continue
   count[id]++
   const f=fixture(x,z)
   assert.ok(f.seat.start(false,['tea','book'].includes(id)?id:undefined),'no route from '+x+','+z)
   n++
 }
 console.log('Reachable sofa approach points',n,count)
 assert.ok(n>=560)
 assert.ok(count.sofa>90&&count.tv>90&&count.tea>50&&count.book>20)
})
test('muted tvtest preview unlocks the media element and Web Audio gain on the first gesture',async t=>{
 const m=media(t)
 m.tv.enter(1)
 await m.flush()
 const v=m.videos[0]
 v.onloadedmetadata()
 t.mock.timers.tick(610)
 m.tv.mix(4,1,false)
 assert.ok(v.muted&&m.tv.status.locked)
 m.tv.unlock()
 assert.ok(!v.muted&&!m.tv.status.locked&&m.gain>0)
 assert.equal(v.volume,1)
 m.tv.leave()
})

test('a mid-rise obstruction reverses smoothly and the next exit retains the safe landing',()=>{
 const f=fixture(sofa.x,2.59),{seat,state,p}=f
 let blocked=false,front=true
 state.contacts={free:x=>!blocked&&(front||x-X-sofa.x>.5)}
 seat.start(true)
 state.watching.power=false
 seat.leave()
 for(let i=0;i<10;i++)seat.tick(.04)
 blocked=true
 const old=p.clone()
 seat.tick(.04)
 assert.equal(state.watching.phase,'sitting')
 assert.equal(state.watching.wasOn,false)
 assert.ok(old.distanceTo(p)<1e-6)
 for(let i=0;i<24;i++)seat.tick(.04)
 assert.equal(state.watching.phase,'seated')
 seat.leave()
 assert.equal(state.watching.phase,'seated')
 blocked=front=false
 seat.leave()
 const exit=state.watching.exit
 assert.ok(exit.x>sofa.x+.5)
 front=true
 for(let i=0;i<25;i++)seat.tick(.04)
 assert.ok(!state.watching)
 assert.equal(p.x,X+exit.x)
 assert.equal(p.z,Z+exit.z)
})

test('a stall during the first snow cannot expose an old frame or disable the watchdog',async t=>{
 const m=media(t)
 m.tv.unlock();m.tv.enter(1)
 await m.flush()
 const v=m.videos[0]
 v.onloadedmetadata();v.onwaiting()
 t.mock.timers.tick(640)
 assert.equal(m.tv.status.signal,'snow')
 assert.ok(!m.texture&&!m.tv.mix(4,1,false))
 v.onplaying()
 assert.equal(m.tv.status.signal,'playing')
 assert.ok(m.tv.mix(4,1,false))
 v.readyState=1;v.onstalled()
 assert.ok(!m.tv.mix(4,1,false))
 t.mock.timers.tick(11999)
 v.onwaiting()
 t.mock.timers.tick(1)
 assert.equal(m.tv.status.signal,'missing')
 assert.equal(m.active,0)
})

test('retuning cancels pending frame callbacks, ignores stale completions and restores silence',async t=>{
 const m=media(t)
 m.tv.enter()
 await m.flush()
 let cb,frame=0,cancelled=0
 const v=m.videos[0],stale=v.onplaying
 v.requestVideoFrameCallback=fn=>{cb=fn;return ++frame}
 v.cancelVideoFrameCallback=id=>{cancelled=id}
 v.onloadedmetadata();t.mock.timers.tick(601)
 const tex=m.texture
 assert.ok(tex.isVideoTexture&&tex.image===v)
 const n=tex.version
 cb()
 assert.ok(tex.version>n&&frame===2)
 m.tv.command('Digit2')
 assert.equal(cancelled,2);assert.ok(!v.src)
 cb();stale()
 assert.equal(frame,2);assert.equal(m.tv.status.signal,'snow')
 await m.flush();m.videos[1].onloadedmetadata()
 t.mock.timers.tick(315)
 m.tv.leave();assert.equal(m.active,0)
 m.tv.enter(undefined,false)
 assert.equal(m.loads.length,2)
 assert.ok(!m.tv.status.power)
})

test('late blob, rejected autoplay and a bad seek can never strand the remote',async t=>{
 let finish,i=0
 const m=media(t,async()=>({ok:true,blob:()=>++i===1?new Promise(resolve=>finish=resolve):new Blob(['stub'])}))
 m.tv.enter()
 await m.flush()
 m.tv.command('Digit2')
 finish(new Blob())
 await m.flush()
 assert.equal(m.videos.length,1)
 const v=m.videos[0]
 let attempts=0
 v.play=async()=>{
   if(++attempts===1)throw new DOMException('gesture','NotAllowedError')
   v.onplaying()
 }
 m.tv.unlock();v.onloadedmetadata()
 await m.flush();t.mock.timers.tick(600)
 assert.equal(attempts,2)
 assert.ok(m.tv.status.locked&&v.muted)
 m.tv.unlock();assert.ok(m.tv.mix(4,1,false))
 m.tv.command('Digit3');await m.flush()
 const other=m.videos[1]
 Object.defineProperty(other,'currentTime',{set(){throw Error('bad seek')}})
 other.onloadedmetadata()
 t.mock.timers.tick(311)
 assert.ok(m.tv.status.signal==='missing'&&!m.active)
 m.tv.leave()
})

test('hidden tabs, rapid channel presses and power cycles have at most one live decoder',async t=>{
 const m=media(t)
 m.tv.visibility(false);m.tv.enter(1)
 assert.equal(m.loads.length,0)
 m.tv.visibility(true)
 for(let i=0;i<60;i++){
   await m.flush()
   const v=m.videos.at(-1)
   v.onloadedmetadata()
   t.mock.timers.tick(i%2?610:20)
   if(i%3===0){m.tv.command('Power');m.tv.command('Power')}
   else if(i%3===1){m.tv.visibility(false);m.tv.visibility(true)}
   else m.tv.command('ArrowRight')
   assert.equal(m.active,0);assert.ok(v.paused&&!v.src)
 }
 m.tv.leave()
 await m.flush()
 assert.equal(m.active,0)
 assert.ok(m.loads.every(e=>e.opt.signal.aborted))
})
test('both camera transitions avoid the tea table even when looking down at the floor',()=>{
 globalThis.innerHeight=720
 const camera=new T.PerspectiveCamera(62,16/9,.038,220)
 const lens=sofaCamera(camera,X,Z,homeBay.y,portWall)
 const hit=p=>portWall(p.x,p.z,.08,p.y)
 const start=new T.Vector3(),ray=new T.Vector3(),trial=new T.Vector3()
 let n=0
 // Use the same shoulder, boom and wall step as the walking camera.
 function walkView(x,z,pitch,yaw){
   start.set(X+x,floor+1.51,Z+z)
   const s=Math.sin(yaw),c=Math.cos(yaw),r=Math.cos(pitch)*3.31
   ray.set(-s*r+c*.355,Math.sin(pitch)*3.31+.29,c*r+s*.355)
   const steps=Math.ceil(ray.length()/.12)
   camera.position.copy(start)
   for(let t=1;t<=steps;t++){
     trial.copy(start).addScaledVector(ray,t/steps)
     if(portWall(trial.x,trial.z,.115,trial.y))break
     camera.position.copy(trial)
   }
 }
 for(const [x,z] of [[-4.63,0],[-5.8,.01],[-3,.01],[-4.63,2.6],[-5.98,2.6],[-3,2.45]])
 for(const pitch of [-1,-.7,-.25,.045,.6,1.22])for(let j=0;j<32;j++){
   const yaw=j*2*Math.PI/32
   const f=fixture(x,z),hero={position:f.p}
   walkView(x,z,pitch,yaw)
   lens.capture(f.p)
   assert.ok(f.seat.start())
   for(let i=0;i<22;i++){
     f.seat.tick(.035)
     lens.view(f.state.watching,hero)
     assert.ok(!hit(camera.position),'entry '+[x,z,pitch,j,i])
   }
   lens.view({phase:'seated',age:2,elapsed:2,eyeX:0,eyeY:0},hero)
   lens.capture()
   walkView(sofa.x,2.59,pitch,yaw)
   const end=camera.position.clone()
   for(let i=0;i<=25;i++){
     camera.position.copy(end)
     lens.view({phase:'rising',exit:{x:sofa.x,z:2.59},age:.88*i/25},hero)
     assert.ok(!hit(camera.position),'exit '+[x,z,pitch,j,i])
   }
   n++
 }
 assert.equal(n,1152)
})

test('real sound graph routes the TV through lowpass and master, and restores indoor ambience without restarting it',async t=>{
 const gradient=()=>({addColorStop:noop})
 const original=document.createElement
 document.createElement=()=>({getContext:()=>({createRadialGradient:gradient,createLinearGradient:gradient,fillRect:noop})})
 t.after(()=>{document.createElement=original})
 const {makeSound}=await import('./atmosphere.js')
 const gains=[],filters=[],sources=[]
 const param=()=>({value:0,setTargetAtTime(v){this.value=v},
   setValueAtTime:noop,linearRampToValueAtTime:noop,exponentialRampToValueAtTime:noop})
 const node=()=>({connect(x){this.next=x;return x},disconnect(){this.next=null},start:noop,stop:noop})
 const remember=(list,n)=>{list.push(n);return n}
 class AudioContext{
   state='running';sampleRate=1000;currentTime=0;listener={}
   createBuffer(){return {getChannelData:()=>new Float32Array(3000)}}
   createBufferSource(){return node()}
   createOscillator(){return {...node(),frequency:param()}}
   createGain(){return remember(gains,{...node(),gain:param()})}
   createBiquadFilter(){return remember(filters,{...node(),frequency:param(),Q:param()})}
   createPanner(){return {...node(),positionX:param(),positionY:param(),positionZ:param()}}
   createMediaElementSource(v){return remember(sources,{...node(),video:v})}
   async decodeAudioData(){return {}}
 }
 const win=globalThis.window
 globalThis.window={AudioContext}
 t.after(()=>{if(win===undefined)delete globalThis.window;else globalThis.window=win})
 // The bundled market track is a build placeholder in the unbundled module.
 if(Uint8Array.fromBase64)t.mock.method(Uint8Array,'fromBase64',()=>new Uint8Array(1))
 else t.mock.method(globalThis,'atob',()=>'')
 const sound=makeSound()
 sound.wake()
 assert.ok(sound.getSpatialStats().ready)
 const other=sound.note(350,385,.19,.025)
 const delayed=sound.note(310,520,.15,.03,'sine',.48,{family:'leisure'})
 assert.ok(delayed&&!delayed.fading)
 sound.stopLeisure()
 assert.ok(delayed.fading&&delayed.end<=.01&&!other.fading)
 const v={},speaker=sound.television(v)
 assert.equal(sources.length,1)
 const source=sources[0],filter=source.next,volume=filter.next
 assert.ok(filter.type==='lowpass'&&filter.next.next.next===gains[0])
 const {gain,cutoff}=tvMix(55,4,.98)
 speaker.set(gain,cutoff)
 assert.equal(volume.gain.value,gain)
 assert.equal(filter.frequency.value,cutoff)
 sound.mute(true);assert.equal(gains[0].gain.value,0)
 sound.mute(false);assert.ok(gains[0].gain.value>0)
 const state={player:new T.Vector3(X+sofa.x,floor,Z+sofa.z),watching:{power:true}}
 const camera=new T.PerspectiveCamera()
 // Allow the initial indoor and roof grains to finish their bounded work.
 for(let i=0;i<12;i++)sound.updateSpatial(camera,state,{stalls:[]},null,1,.016,true)
 const update=()=>{
   sound.updateSpatial(camera,state,{stalls:[]},null,1,.016,true)
   const stats=sound.getSpatialStats()
   assert.equal(stats.area.room,'home')
   assert.ok(stats.loops.some(l=>l.key==='home'))
   const {outside,rain,room,music}=stats.groups
   return [outside,rain,room,music]
 }
 const initial=update()
 assert.ok(initial.every(n=>n>0))
 state.watching.audible=true
 const reduced=update()
 for(const [j,n] of reduced.entries())assert.ok(Math.abs(n/initial[j]-10**(-[4,4,6,8][j]/20))<1e-6)
 state.watching.audible=false
 assert.deepEqual(update(),initial)
 state.watching=null;assert.deepEqual(update(),initial)
 speaker.disconnect()
 assert.ok(!source.next&&!filter.next&&!volume.next)
})

test('a browser blocking the muted preview can still start playback on a tap',async t=>{
 const m=media(t)
 m.tv.enter(1)
 await m.flush()
 const v=m.videos[0]
 let blocked=true
 v.play=async()=>{
   if(blocked)throw new DOMException('gesture','NotAllowedError')
   v.onplaying()
 }
 v.onloadedmetadata()
 await m.flush();t.mock.timers.tick(605)
 assert.ok(m.tv.status.locked&&m.tv.status.signal==='snow')
 blocked=false
 m.tv.unlock()
 assert.equal(m.tv.status.signal,'playing')
 assert.ok(m.tv.mix(4,1,false))
 assert.equal(m.loads.length,1)
 m.tv.leave()
})

test('walking shoe vertices clear the sofa base and tea table through both corners and six stride phases',async()=>{
 const {hero,player,meshes,v}=await sofaActor()
 const targets=rooms.filter(r=>['tea','tv','side','catch','sofa'].includes(r[5]))
 const starts=[[-4.63,0,0],[-5.4,.23,1],[-3,.45,-2],[-4.53,2.56,2.3],[-3.51,2.66,1.3],[-5.69,2.68,-2.1]]
 let worst=0,solid=0
 for(const [x,z,a] of starts)for(let i=0;i<6;i++){
   let phase=i
   player.set(X+x,floor,Z+z);player.a=a
   const state={player,yaw:0,pitch:0,gun:0}
   const seat=sofaSeat({world,state,X,Z,floor,resetInput:noop,notice:noop,ready:noop,
     stride(dt,d){phase+=hero.skin.stride(dt,d)}})
   hero.root.rotation.y=-a
   hero.skin.stride(1,0)
   hero.skin.update(1,0,0,0,0,state)
   hero.root.updateMatrixWorld(true)
   assert.ok(seat.start())
   for(let k=0;k<140&&state.watching.phase==='approach';k++){
     state.time=k/30
     for(let j=0;j<3;j++)seat.tick(1/90)
     hero.root.rotation.y=-player.a
     hero.skin.update(1/30,phase,state.footSpeed,0,0,state)
     hero.root.updateMatrixWorld(true)
     for(const m of meshes)for(let j=0;j<m.geometry.attributes.position.count;j++){
       m.getVertexPosition(j,v).applyMatrix4(m.matrixWorld)
       const u=v.x-X,w=v.z-Z,y=v.y-homeBay.y
       if(y>.49)continue
       for(const [cx,cz,width,depth,h,id] of targets){
         const contact=Math.min(width/2-Math.abs(u-cx),depth/2-Math.abs(w-cz),(id==='sofa'?sofa.top:h)-y)
         worst=Math.max(worst,contact)
         // homeMesh: underside y=.24-.20/2, front feet z=cz-.31-.066/2.
         // Keep the gameplay footprint test and separately check solid contact.
         if(id==='sofa'&&y<.14&&w<cz-.343)continue
         solid=Math.max(solid,contact)
       }
     }
   }
   assert.notEqual(state.watching.phase,'approach')
 }
 console.log('36 approaches, footprint / solid contact (mm)',worst*1000,solid*1000)
 assert.equal(solid,0)
 assert.ok(worst<.005)
})

test('direct sofa entry has a finite projection on its very first frame without a captured view',()=>{
 globalThis.innerHeight=720
 const camera=new T.PerspectiveCamera(61,16/9,.038,220)
 const f=fixture(sofa.x,2.59)
 const lens=sofaCamera(camera,X,Z,homeBay.y,portWall)
 assert.ok(f.seat.start(true))
 lens.view(f.state.watching,{position:f.p})
 assert.ok(camera.fov>20&&camera.fov<70)
 assert.ok(camera.projectionMatrix.elements.every(Number.isFinite))
 const centre=new T.Vector3(X+screen.x,homeBay.y+screen.y,Z+screen.z).project(camera)
 assert.ok(Math.abs(centre.x)<.01&&Math.abs(centre.y)<.2&&Math.abs(centre.z)<1)
})

test('level horizon throughout approach, interrupted turn, seating, dragged look and rise across the yaw seam',()=>{
 globalThis.innerHeight=640
 for(const heading of [-3.14,2.88,1.2,-1.7])for(const cancel of [true,false]){
   const f=fixture(-4.63,0)
   const camera=new T.PerspectiveCamera(62,1.5,.038,220)
   camera.position.copy(f.p).y+=1.51
   camera.rotation.set(-1.22,heading,0,'YXZ')
   const hero={position:f.p}
   const lens=sofaCamera(camera,X,Z,homeBay.y,portWall)
   lens.capture(f.p)
   assert.ok(f.seat.start())
   let rising=false
   for(let i=0;i<420;i++){
     f.seat.tick(1/60)
     const w=f.state.watching
     if(!w)break
     if(w.phase==='seated'){w.eyeX=.19;w.eyeY=-.095}
     if(rising)camera.rotation.set(-1.22,heading,0,'YXZ')
     lens.view(w,hero)
     assert.ok(Math.abs(camera.matrixWorld.elements[1])<1e-7&&camera.matrixWorld.elements[5]>0)
     assert.ok(Math.abs(camera.rotation.z)<1e-7)
     if(!rising&&(cancel?i===18:w.phase==='seated'&&w.age>=1.1)){
       rising=true
       lens.capture()
       f.seat.leave()
     }
   }
   assert.ok(rising&&!f.state.watching)
 }
})

test('sitting directly beside the cushion never reverses the turning arc mid-blend',()=>{
 globalThis.innerHeight=720
 let peak=0
 for(let j=0;j<72;j++){
   const f=fixture(sofa.x,2.59),camera=new T.PerspectiveCamera(62,16/9,.038,220)
   camera.position.copy(f.p).y+=1.51
   camera.rotation.set(-.08,-Math.PI*j/72,0,'YXZ')
   const prev=camera.quaternion.clone(),lens=sofaCamera(camera,X,Z,homeBay.y,portWall)
   lens.capture(f.p)
   assert.ok(f.seat.start())
   for(let i=0;i<75;i++){
     f.seat.tick(1/60)
     lens.view(f.state.watching,{position:f.p})
     peak=Math.max(peak,camera.quaternion.angleTo(prev))
     assert.ok(Math.abs(camera.matrixWorld.elements[1])<1e-7)
     prev.copy(camera.quaternion)
   }
   assert.equal(f.state.watching.phase,'seated')
 }
 console.log('Seat turn maximum degrees per frame at 60 Hz',peak*180/Math.PI)
 assert.ok(peak<.14)
})

test('tea and reading frame the head and tray on phones, and never move the TV eye',()=>{
 const camera=new T.PerspectiveCamera(62,1,.038,220)
 const lens=sofaCamera(camera,X,Z,homeBay.y,portWall)
 const actor={position:new T.Vector3(X+sofa.x,floor,Z+sofa.z)}
 for(const [w,h] of [[390,844],[844,390],[320,640],[1440,810]]){
   globalThis.innerHeight=h
   camera.aspect=w/h
   for(const activity of ['book','tea',undefined]){
     lens.capture(actor.position,activity)
     for(const eyeX of [-.19,0,.19])for(const eyeY of [-.095,0,.035]){
       lens.view({phase:'seated',age:2,elapsed:2,activity,eyeX,eyeY},actor)
       const p=camera.position
       assert.equal(camera.rotation.z,0)
       assert.ok(!portWall(p.x,p.z,.09,p.y))
       if(!activity){
         assert.ok(Math.abs(p.x-X-screen.x)<1e-4&&Math.abs(p.z-Z-sofa.z+.11)<1e-4)
         continue
       }
       for(const target of [[0,1.49,-.125],[.207,.83,-.525],[-.22,.88,-.425],[-.06,1.24,-.29]]){
         const q=new T.Vector3(...target).add(actor.position)
         for(let j=0;j<24;j++){
           const a=p.clone().lerp(q,j/24)
           assert.ok(!portWall(a.x,a.z,.036,a.y),'obstructed side view')
         }
         q.project(camera)
         assert.ok(Math.abs(q.x)<.93&&q.y<.93&&q.y>-.75,[w,h,activity,eyeX,eyeY,q.x,q.y].join())
       }
     }
   }
 }
})

test('cancel a book pickup, block the tea landing, then stand with the original camera and weapon',()=>{
 for(const [kind,x,z] of [['book',-5.98,-.072],['tea',-3.08,1.62]]){
   const f=fixture(x,z)
   assert.ok(f.seat.start(false,kind))
   for(let i=0;i<150&&f.state.watching.phase!=='seated'&&(kind!=='book'||!(f.state.watching.take>.4));i++)f.seat.tick(.04)
   if(kind==='tea'){
     assert.equal(f.state.watching.phase,'seated')
     f.state.contacts={free:()=>false}
     f.seat.leave()
     assert.equal(f.state.watching.phase,'seated')
     f.state.contacts=null
   }else assert.ok(f.state.watching.take>.4)
   f.seat.leave()
   for(let i=0;i<28;i++)f.seat.tick(.04)
   assert.ok(!f.state.watching&&!world.blocked(f.p.x,f.p.z))
   assert.equal(f.state.gun,4)
   assert.equal(f.state.pitch,.21)
   assert.equal(f.state.yaw,.7)
 }
})

test('the entire book pickup leg is checked and an interrupted walk cannot snap to the sofa',()=>{
 const f=fixture(-5.81,.38)
 const {seat,state,p}=f
 state.contacts={free:(x,z)=>Math.abs(z-Z-.17)>.052}
 assert.equal(seat.start(false,'book'),false)
 assert.ok(!state.watching&&state.gun===4)
 state.contacts=null
 assert.ok(seat.start(false,'book'))
 for(let i=0;i<14;i++)seat.tick(1/30)
 const old=p.clone()
 state.down=1
 seat.tick(.03)
 assert.equal(old.distanceTo(p),0)
 assert.ok(!state.watching&&state.gun===4)
})

test('Rocketbox fingers clear the tea tray throughout lifting, pouring, sipping and resting',async()=>{
 const {makeHome}=await import('./homeMesh.js')
 const {beginLeisure,advanceLeisure,teaPose}=await import('./leisure.js')
 const {hero,player,meshes,v}=await sofaActor()
 const room=new T.Group(),draw=makeHome(room,homeBay)
 room.position.set(offsetX,0,offsetZ)
 const [house]=room.children
 const f=fixture(-3.13,1.6,player)
 f.seat.start(true,'tea')
 const state=f.state,w=state.watching,a=w.leisure=beginLeisure('tea')
 state.buffs={warmth:0};state.hp=56
 const wrist=hero.skin.model.getObjectByName('Bip01_R_Hand')
 const inv=new T.Matrix4(),pt=new T.Vector3(),contact=new T.Vector3()
 let depth=0,gap=0,flows=0
 for(let i=0;i<=210;i++){
   state.time=i/30
   advanceLeisure(a,1/30,state,noop);teaPose(a)
   hero.skin.update(1/30,0,0,0,0,state)
   hero.root.updateMatrixWorld(true)
   homeBay.relax(w,hero);draw(player,1,1);room.updateMatrixWorld(true)
   const [tray,pot,cup,,stream,mist]=house.children[6].children
   assert.equal(mist.count,12)
   assert.ok(mist.instanceMatrix.array.every(Number.isFinite))
   if(stream.visible){
     flows++
     assert.ok(stream.scale.y>.01)
     const spout=pot.localToWorld(pt.set(-.194,.075,0))
     const top=stream.localToWorld(contact.set(0,1,0))
     assert.ok(spout.distanceTo(top)<.002)
     assert.ok(Math.abs(stream.position.x-cup.position.x)<.05)
     pot.localToWorld(pt.set(.159,0,0))
     wrist.localToWorld(contact.set(.072,0,0))
     gap=Math.max(gap,pt.distanceTo(contact))
   }
   inv.copy(tray.matrixWorld).invert()
   for(const m of meshes)for(let j=0;j<m.geometry.attributes.position.count;j++){
     m.getVertexPosition(j,v).applyMatrix4(m.matrixWorld).applyMatrix4(inv)
     const d=Math.min(.387-Math.abs(v.x),.1935-Math.abs(v.z),.0265-v.y,v.y+.0165)
     depth=Math.max(depth,d)
   }
 }
 console.log('Tea tray maximum penetration / grip gap in mm, pouring frames',depth*1000,gap*1000,flows)
 assert.ok(flows>30&&gap<.018&&depth<.001)
 assert.equal(state.hp,68)
 homeBay.relax()
})

test('the shelf, static tea set and lazy props stay independent across repeated seat changes',async()=>{
 const {makeHome}=await import('./homeMesh.js')
 const {beginLeisure,advanceLeisure,teaPose}=await import('./leisure.js')
 const {hero,player}=await sofaActor()
 const root=new T.Group(),draw=makeHome(root,homeBay)
 root.position.set(offsetX,0,offsetZ)
 const [house]=root.children,shell=house.children[1].geometry
 const f=fixture(-5.98,-.072,player)
 const {seat,state}=f
 const render=()=>{
   hero.root.rotation.y=-player.a
   hero.skin.update(.04,0,0,0,0,state)
   hero.root.updateMatrixWorld(true)
   homeBay.relax(state.watching,hero)
   draw(player,1,1);root.updateMatrixWorld(true)
 }
 assert.equal(house.children.length,6)
 seat.start(false,'book')
 for(let i=0;i<17;i++){seat.tick(1/30);render()}
 assert.ok(state.watching.take>.48)
 const book=house.children[6],closed=book.children[0]
 const wrist=hero.skin.model.getObjectByName('Bip01_L_Hand')
 const hand=wrist.localToWorld(new T.Vector3(.074,0,0))
 assert.ok(closed.getWorldPosition(new T.Vector3()).distanceTo(hand)<.036)
 assert.ok(hand.z-Z>-.49)
 assert.ok(shell.drawRange.start>0&&shell.drawRange.count===Infinity)
 seat.leave()
 for(let i=0;i<15;i++)seat.tick(.04)
 const st={hp:100,buffs:{warmth:0}}
 for(let j=0;j<10;j++){
   const kind=j%2?'book':'tea'
   assert.ok(seat.start(true,kind))
   const a=state.watching.leisure=beginLeisure(kind)
   advanceLeisure(a,1,st,noop)
   if(kind==='tea')teaPose(a)
   render()
   assert.equal(house.children.length,8)
   assert.equal(book.visible,kind==='book')
   assert.equal(house.children[7].visible,kind==='tea')
   assert.equal(shell.drawRange.start===0,kind==='tea')
   assert.equal(shell.drawRange.count<shell.index.count,kind==='tea')
   if(kind==='book'){
     advanceLeisure(a,6,st,noop);advanceLeisure(a,.45,st,noop);render()
     const page=book.children[1].children[0]
     assert.ok(page.visible)
     const corner=page.localToWorld(new T.Vector3(.176,0,0))
     const palm=hero.skin.model.getObjectByName('Bip01_R_Hand').localToWorld(new T.Vector3(.075,0,0))
     assert.ok(corner.distanceTo(palm)<.055,'page grip '+corner.distanceTo(palm))
   }
   seat.leave()
   for(let i=0;i<25;i++)seat.tick(.04)
   render()
   assert.ok(!state.watching&&!book.visible&&!house.children[7].visible)
   assert.deepEqual(shell.drawRange,{start:0,count:Infinity})
 }
})

test('home rig clears seats, desks, taps, doors and displays throughout each motion',async()=>{
 const {makeHome}=await import('./homeMesh.js')
 const {stations,beginHome,advanceHome}=await import('./homeActivities.js')
 const {teaPose}=await import('./leisure.js')
 const {hero,player,meshes,v}=await sofaActor()
 const body=meshes.find(m=>m.material.name==='m024_body')
 const room=new T.Group(),draw=makeHome(room,homeBay)
 room.position.set(offsetX,0,offsetZ)
 const [house]=room.children
 const wrist=hero.skin.model.getObjectByName('Bip01_R_Hand')
 const pos=new T.Vector3(),contact=new T.Vector3()
 // Solid bounds in bay coordinates, including the rounded corners.
 const dims={
   table:[['top',3.63,.782,2.65,1.91,.097,1.08],['seat',3.63,.461,3.615,.69,.118,.43]],
   desk:[['top',-2.31,.787,-4.31,1.99,.101,.74],['seat',-2.06,.461,-3.412,.62,.118,.39],['back',-2.06,.683,-3.273,.62,.434,.077]],
   wc:[['tank',-5.05,.658,-4.546,.619,.683,.237],['seat',-5.05,.534,-4.24,.552,.056,.448]],
   shower:[['bar',-6.516,1.17,-4.02,.097,2.12,.076],['valve',-6.438,1.214,-4.34,.19,.15,.15]],
   stove:[['top',6.25,.911,1.86,.89,.071,3.09]],
   fridge:[['door',5.691,1.04,3.98,.164,1.98,.95]],
   catch:[['fish',-6.337,1.665,1.19,.149,.41,1.39]],
   trophy:[['shelf',3.41,1.39,.39,2.94,.074,.566]],
   robe:[['door',6.02,1.28,-1.32,.055,2,2.01]]
 }
 const dt=1/30
 let peak=0,grip=0,button=1,frames=0
 for(const [id,place] of Object.entries(stations)){
   const kind=({table:'tea',desk:'book'})[id]||id
   for(const l of place.landings){
     const {state,seat}=fixture(l.x,l.z,player)
     state.buffs={warmth:0};state.hp=60
     assert.ok(seat.start(false,kind,place))
     const w=state.watching
     let post=0,depth=0,part='',limb='',stride=0
     const duration=l!==place.landings[0]?4:({tea:202,book:248,shower:191})[kind]||75
     for(let i=0;i<370&&state.watching;i++){
       seat.tick(dt)
       if(!state.watching)break
       state.time=i*dt
       if(w.phase==='seated'){
         if(!w.leisure)beginHome(w)
         advanceHome(w.leisure,dt,state,noop)
         if(kind==='tea')teaPose(w.leisure)
         if(++post>duration)seat.leave()
       }
       stride+=hero.skin.stride(dt,state.footSpeed*dt)
       hero.root.rotation.set(0,-player.a,0)
       hero.skin.update(dt,stride,state.footSpeed,0,0,state)
       hero.root.updateMatrixWorld(true)
       const compact=i%2===0
       homeBay.relax(w,hero,compact);draw(player,1,1);room.updateMatrixWorld(true)
       const a=w.leisure,active=w.phase==='seated',solids=dims[id].slice()
       if(active&&kind==='tea'){
         solids.push(['tray',place.x,a.trayY+.005,place.z+a.z,.774,.043,.387])
         const [,pot,,,,mist]=house.children[6].children
         if(mist.visible)assert.equal(mist.count,compact?6:12)
         if(a.tilt>.67){
           pot.localToWorld(pos.set(.159,0,0))
           wrist.localToWorld(contact.set(.072,0,0))
           grip=Math.max(grip,pos.distanceTo(contact))
         }
       }
       if(active&&id==='shower'){
         const spray=house.getObjectByName('花洒水流')
         assert.equal(spray.count,compact?32:64)
         assert.ok(spray.instanceMatrix.array.every(Number.isFinite))
       }
       let sole=Infinity
       for(let k=0;k<body.geometry.attributes.position.count;k++){
         body.getVertexPosition(k,v).applyMatrix4(body.matrixWorld)
         const x=v.x-X,y=v.y-homeBay.y,z=v.z-Z
         sole=Math.min(sole,y)
         if(id==='wc'&&a?.press>.995){
           const r=Math.hypot(x+5.21,z+4.476)
           button=Math.min(button,Math.hypot(Math.max(0,r-.045),y-1.016))
         }
         for(const [label,u,h,c,dx,dy,dz] of solids){
           const d=Math.min(dx/2-Math.abs(x-u),dy/2-Math.abs(y-h),dz/2-Math.abs(z-c))
           if(d>depth){
             depth=d;part=label
             limb=body.skeleton.bones[body.geometry.attributes.skinIndex.getX(k)].name
           }
         }
       }
       frames++
       assert.ok(sole>=.007,id+' floor '+sole)
       if(active&&post>12)assert.ok(Math.abs(sole-(id==='shower'?.05:id==='wc'?.019:.012))<.013,id+' sole '+sole)
     }
     assert.ok(post>duration&&!state.watching,id+' did not finish')
     assert.ok(depth<.005,id+' '+limb+' in '+part+' '+depth)
     peak=Math.max(peak,depth)
     homeBay.relax()
     assert.ok(house.children.slice(6).every(o=>!o.visible))
   }
 }
 assert.ok(grip>0&&grip<.018&&button<.008)
 console.log('Home pose samples, max overlap, kettle grip gap and flush button gap (mm)',frames,...[peak,grip,button].map(v=>Math.round(v*1000)))
})
