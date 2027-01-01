import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {skies} from './climate.js'
import {geography,bgmFor,period,transition,climateMix,stallKind,groundKind,localActors} from './audioScene.js'
import {offsetX,offsetZ} from './crossing.js'
import {voicePool} from './audioMixer.js'
import {musicDeck,sampleBank} from './audioAssets.js'

const {boxes}=JSON.parse(readFileSync('../resources/port/collision.json','utf8'))
const sheds=boxes.slice(5,10).map(([x,,z,w,,d])=>({x,z,w,d}))
const where=geography(sheds,[{at:()=>[6,-34]}])
const point=(x,z)=>where({x,z},false)
const home=where({x:offsetX+sheds[4].x,z:offsetZ+sheds[4].z},true)
const flush=()=>new Promise(resolve=>setImmediate(resolve))
test('player position distinguishes the street, tree line, beach, three moorings, courts and all five rooms',()=>{
 assert.equal(point(0,50).zone,'market')
 assert.equal(point(0,-153).shore,0)
 assert.equal(point(36,62).zone,'grove')
 assert.equal(point(34,90).zone,'coast')
 assert.equal(point(34,90).pier,undefined)
 for(const x of [144,168,194])assert.equal(point(x,100).pier.x,x)
 assert.equal(point(181,110).pier,undefined)
 assert.equal(point(172,49).zone,'hill')
 assert.equal(point(172,49).shore,0)
 assert.equal(point(166,78).zone,'coast')
 assert.equal(home.room,'home')
 for(const [i,b] of sheds.entries()){
   const x=b.x+offsetX,z=b.z+offsetZ
   assert.equal(where({x,z},true).room,i===4?'home':'warehouse')
   assert.equal(where({x,z},false).room,null)
   assert.equal(where({x,z:z+b.d/2+.3},false,i).bay,i)
   assert.equal(where({x,z:z+b.d/2+.5},false,i).bay,-1)
 }
 assert.equal(groundKind({x:30,z:89}),'sand')
 assert.equal(groundKind({x:42,z:62}),'soil')
 assert.equal(groundKind({x:0,z:0}),'road')
 assert.equal(groundKind({x:210,z:68},'home'),'wood')
})
test('two-way equal-power fades reverse without a jump and do not stack four beds after travel and a clock change',()=>{
 const f=transition()
 assert.deepEqual(f('market',2,2),[['market',1]])
 const a=f('sea',.5,2),b=f('market',0,2)
 assert.equal(a.length,2)
 assert.ok(Math.abs(a[0][1]-b[1][1])<1e-10)
 for(const [,dt] of a){
   const pair=f('home',dt*.2,.6)
   assert.ok(pair.length<=2)
   assert.ok(Math.abs(pair.reduce((n,[,k])=>n+k*k,0)-1)<1e-8)
 }
 assert.deepEqual(f('home',.6,.6),[['home',1]])
 assert.deepEqual(f('dawn',6,6),[['dawn',1]])
})
test('hour windows, trading, head count and the five interpolated skies have independent effects',()=>{
 assert.deepEqual([0,5.99,6,9,16,19,23].map(period),['late','late','dawn','day','peak','peak','late'])
 const mix=(mode,hour=8,n=10,open=1)=>climateMix({...skies[mode],hour,night:+(hour>=19)},n,open)
 const clear=mix('clear'),drizzle=mix('drizzle'),heavy=mix('rain'),fog=mix('fog')
 assert.equal(heavy.rainHz,7200)
 assert.equal(drizzle.rain,.36**.8)
 assert.ok(drizzle.wet>0&&drizzle.wet<heavy.wet)
 assert.ok(mix('cloudy').wind>clear.wind&&clear.birds>heavy.birds)
 assert.equal(fog.rain+fog.wet,0)
 assert.equal(fog.horizon,2400)
 assert.equal(mix('clear',20,0).crowd,0)
 assert.equal(mix('clear',20,4,0).crowd,Math.sqrt(.4)*.5)
 assert.ok(mix('clear',19).crowd>mix('clear',17).crowd)
 assert.ok(mix('clear',2).insects>0)
 assert.equal(mix('clear',2).crowd,0)
 assert.equal(mix('clear',20).birds,0)
 assert.equal(climateMix({rain:.02,wet:.46},0,0).rain,0)
})
test('only open hot stalls, present people and moving unborrowed bikes contribute',()=>{
 const p={x:0,z:0},q={x:1,z:0,phase:2},bike={x:3,z:0},c={bike},prev=new WeakMap()
 const world={people:[q,{...q,offDuty:true},{...q,down:true},{...q,courier:{}},{...q,x:-2}],
   extras:[q],clear:(p,q)=>q.x>=0,couriers:[c],stalls:['铁板豆腐','烤串','烤鸭','冰粉','烤面包'].map((name,i)=>({name,x:i,z:1,closed:i===1}))}
 const read=ride=>localActors(world,p,ride,prev,.2)
 const first=read()
 assert.equal(first.people,1);assert.equal(first.open,.8)
 assert.deepEqual(first.hot.map(s=>s.kind),['wok'])
 assert.equal(stallKind('天天卤味'),'cleaver')
 assert.equal(first.riders.length,0)
 bike.x+=.8;assert.ok(Math.abs(read().riders[0].speed-4)<1e-6)
 assert.equal(read().riders.length,0)
 c.borrowed=true;bike.x+=.8;assert.equal(read().riders.length,0)
 c.borrowed=false;bike.x+=.8;assert.equal(read(bike).riders.length,0)
})
test('16/24 voices reserve four slots, bound spatial sources, steal quiet distant tails and protect foreground',()=>{
 for(const low of [true,false]){
   const pool=voicePool(low),{live,cap,spatial}=pool
   assert.equal(cap,low?16:24);assert.equal(spatial,low?5:8)
   const put=(rank,position=false,d=0)=>{
     const v={rank,position,d,loop:true,family:'test',start:0,level:.3,end:100,retire(){live.delete(v);return .008}}
     const at=pool.admit(v,0,0)
     if(at!==undefined)live.add(v)
     return at
   }
   for(let i=0;i<spatial;i++)put(0,true,i)
   assert.equal(put(0,true),undefined)
   for(let i=spatial;i<cap-4;i++)put(0)
   assert.equal(put(0),undefined)
   for(let i=0;i<4;i++)assert.equal(put(2),0)
   assert.equal(put(3),.008)
   assert.equal(live.size,cap)
   assert.ok(![...live].some(v=>v.d===spatial-1))
   for(let i=0;i<cap*2;i++)put(3)
   assert.equal(put(1),undefined)
   assert.equal(live.size,cap)
 }
})
test('missing, bad and pending samples do not block the trigger or retry a failed file',async()=>{
 const urls=[]
 const bank=sampleBank({decodeAudioData:async()=>{throw Error('bad mp3')}},true,()=>false,async url=>{
   urls.push(url)
   if(url.includes('wok'))throw Error('offline')
   return {ok:url.includes('cast'),arrayBuffer:async()=>new ArrayBuffer(4)}
 })
 for(let i=0;i<100;i++){assert.equal(bank.loop('wok'),undefined);bank.prime('cast','bite')}
 await flush()
 assert.equal(bank.loop('wok'),undefined)
 bank.prime('cast','bite')
 assert.deepEqual(urls.sort(),['audio/bite_01.mp3','audio/bite_02.mp3','audio/cast_01.mp3','audio/cast_02.mp3','audio/wok_01.mp3'])
 assert.equal(bank.missing,5)
 assert.equal(bank.bytes,0)
})
test('long decode queue is serial and LRU evicts unpinned PCM within the low-end cap',async()=>{
 let active=0,peak=0
 const keep=new Set()
 const bank=sampleBank({async decodeAudioData(){peak=Math.max(peak,++active);await flush();active--;return {length:1048576,numberOfChannels:2}}},
   true,b=>keep.has(b),async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(4)}))
 for(const k of ['a','b','c'])bank.loop(k)
 for(let i=0;i<5;i++)await flush()
 keep.add(bank.loop('a'))
 bank.loop('d');await flush();await flush()
 assert.ok(keep.has(bank.loop('a'))&&bank.loop('d'))
 assert.equal(bank.loop('b'),undefined)
 assert.equal(bank.bytes,24*1048576)
 assert.equal(peak,1)
})
test('four exact ACE paths switch by scene, crossfade, respect the switch and skip broken music',async()=>{
 const street=point(0,5),pier=point(168,93)
 const a=bgmFor(street,20),b=bgmFor(pier,6),c=bgmFor(home,20,true),d=bgmFor(home,2)
 assert.deepEqual([a,b,c,d],['01-nightmarket','02-harbor','03-fishing','04-home'])
 assert.equal(bgmFor(pier,11),null)
 assert.equal(bgmFor(street,12),null)
 assert.equal(bgmFor(home,7),null)
 const media=[]
 const deck=musicDeck({}, {gain:{value:1}},()=>{
   const el={play:async()=>{if(el.src.includes('04-home'))throw Error('missing')},pause(){this.paused=true}}
   media.push(el);return el
 })
 assert.equal(media.length,0)
 deck.update(a,0);await flush();deck.update(a,2)
 const peak=media[0].volume
 deck.update(b,0);await flush();deck.update(b,1)
 assert.equal(deck.size,2)
 assert.ok(Math.abs(media[0].volume**2+media[1].volume**2-peak**2)<1e-8)
 deck.update(b,1);assert.ok(media[0].paused)
 deck.set(false);deck.update(c,2);assert.equal(deck.size,0)
 deck.set(true);deck.update(c,.1);await flush();deck.update(c,2)
 deck.update(d,.1);await flush();deck.update(d,2)
 assert.equal(deck.size,0)
 assert.deepEqual(media.map(e=>e.src),[a,b,c,d].map(k=>'audio/ace-sample-'+k+'.mp3'))
})
test('stream meter trims loud inputs toward -16 LUFS before the low background gain',async()=>{
 const node=()=>({frequency:{},gain:{setTargetAtTime(v){this.value=v}},Q:{},connect(n){return n},disconnect(){}})
 let gain
 const ctx={currentTime:0,createBiquadFilter:node,createMediaElementSource:node,createGain:()=>gain=node(),
   createAnalyser:()=>({...node(),getFloatTimeDomainData:a=>a.fill(.25)})}
 const deck=musicDeck(ctx,node(),()=>({play:async()=>{}}))
 deck.update('01-nightmarket',0)
 await flush()
 deck.update('01-nightmarket',2)
 const measured=-.691+10*Math.log10(2*(.25*gain.gain.value/.18)**2)
 assert.ok(Math.abs(measured+16)<.01)
 deck.clear()
})

test('line of sight ends at the serving edge, and idle staff never crowd moving walkers out of both slots',()=>{
 const hot={x:-3.2,z:0,name:'手抓饼'},player={x:0,z:0}
 const people=['idle','idle','wander','flee'].map((mode,i)=>({mode,phase:1,x:1+i,z:0}))
 const world={stalls:[hot],people,clear:(p,q)=>q.x>-2.63}
 const read=()=>localActors(world,player,null,new WeakMap(),.1)
 const mix=read()
 assert.equal(mix.hot[0].blocked,false)
 assert.equal(mix.hot[0].s,hot)
 assert.deepEqual(mix.walkers.map(w=>w.q),people.slice(2))
 assert.equal(mix.people,4)
 world.clear=()=>false
 assert.equal(read().hot[0].blocked,true)
 assert.equal(read().people,0)
})
test('blocked autoplay waits for an explicit gesture and never retries an abandoned scene',async()=>{
 const calls=[]
 const deck=musicDeck({}, {gain:{value:1}},()=>({
   play(){calls.push(this.src);if(calls.length!==2)return Promise.reject(new DOMException('gesture','NotAllowedError'))}
 }))
 const id='01-nightmarket'
 deck.update(id,0);await flush()
 for(let i=0;i<60;i++)deck.update(id,.1)
 assert.equal(calls.length,1)
 deck.unlock();await flush()
 assert.equal(calls.length,2)
 deck.update(id,2)
 assert.equal(deck.size,1)
 deck.update('02-harbor',2);await flush()
 deck.update(null,2);deck.unlock()
 assert.equal(calls.length,3)
 assert.equal(deck.size,0)
})
test('eviction pressure defers a sample rather than blacklisting it for the session',async()=>{
 let busy=true,n=0
 const bank=sampleBank({currentTime:0,decodeAudioData:async()=>({length:2097152,numberOfChannels:2})},
   true,()=>busy,async()=>{n++;return {ok:true,arrayBuffer:async()=>new ArrayBuffer(8)}})
 bank.loop('first');await flush()
 bank.loop('second');await flush()
 assert.equal(bank.missing,0)
 for(let i=0;i<60;i++)bank.loop('second')
 assert.equal(n,2)
 busy=false
 bank.loop('second');await flush()
 assert.ok(bank.loop('second'))
 assert.equal(bank.bytes,16*1048576)
})
test('short variants borrow a loaded alternative after a miss, and warm a replacement',async()=>{
 const bank=sampleBank({decodeAudioData:async()=>({length:123,numberOfChannels:1})},true,()=>false,
   async url=>({ok:!url.endsWith('01.mp3'),arrayBuffer:async()=>new ArrayBuffer(10)}))
 bank.prime('vendor')
 await flush()
 assert.ok(bank.hit('vendor'))
})

test('voice MP3 and effects share two short decoders, one request per path and the 24 MiB cache',async()=>{
 const urls=[]
 let peak=0,active=0
 const bank=sampleBank({decodeAudioData:async()=>{
   peak=Math.max(peak,++active)
   await flush();active--
   return {duration:2,length:2097152,numberOfChannels:1}
 }},true,()=>false,async url=>{urls.push(url);return {ok:true,arrayBuffer:async()=>new ArrayBuffer(32)}})
 bank.prime('bump','whistle')
 const home=bank.dialogue('home-01')
 assert.equal(home,bank.dialogue('home-01'))
 const fishing=bank.dialogue('fishing-01')
 assert.ok(await home&&await fishing)
 assert.equal(urls.filter(f=>f==='audio/voices/home-01.mp3').length,1)
 assert.equal(peak,2)
 assert.equal(bank.bytes,24*1048576)
})

test('the actual witness call takes the next short decoder ahead of effects and an earlier pending plea',async()=>{
 const urls=[],releases=[]
 const bank=sampleBank({decodeAudioData:async()=>({length:16,numberOfChannels:1})},true,()=>false,
   async url=>{
     urls.push(url)
     if(urls.length<=2)await new Promise(resolve=>releases.push(resolve))
     return {ok:true,arrayBuffer:async()=>new ArrayBuffer(4)}
   })
 bank.prime('ui_press','sneaker','drum','bite')
 const first=bank.dialogue('voice-surrender-01')
 const report=bank.dialogue('report-01')
 assert.equal(urls.length,2)
 for(const release of releases)release()
 await Promise.all([first,report])
 assert.deepEqual(urls.slice(2,4),['audio/report_zh_01.mp3','audio/voices/voice-surrender-01.mp3'])
})

test('tea and page cues share a three-source limit in both quality tiers',()=>{
 for(const low of [true,false]){
   const pool=voicePool(low)
   for(let i=0;i<30;i++){
     const voice={rank:2,family:'leisure',start:0,level:.05,end:1,retire(){return .008}}
     assert.notEqual(pool.admit(voice,0,0),undefined)
     pool.live.add(voice)
     assert.ok(pool.live.size<=3)
   }
   assert.equal(pool.live.size,3)
 }
})
