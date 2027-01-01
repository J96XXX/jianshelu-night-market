import {comparisonModels,verifyHero} from './assets/people/qa/compare.mjs'
import fs from 'node:fs'
import {road} from './crossing.js'
import {Raycaster} from 'three'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
// Execute the actual bundle with simulated browser APIs. --check uses the
// diagnostic build for position and input control, never the release.
const check=process.argv.includes('--check')
const detailDemo=process.env.DETAIL_TEST
const finalDemo=process.argv.includes('--final-preview')
const rainDemo=process.env.AUDIT9_TEST==='1'
const woodsDemo=process.env.WILD_TEST
const isleDemo=process.env.ISLAND_TEST
const profiling=process.argv.includes('--profile')
if(profiling||process.argv.includes('--home-profile')||process.argv.includes('--transition')){
 let seed=604
 Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}
let hillScene
const prior=process.argv.includes('--transition')&&process.argv.includes('--before')
const file=fs.readFileSync(check?(process.argv.includes('--prior-review')?'../../checks/ultimate8-review/before.html':process.argv.includes('--baseline8')?'../../checks/ultimate8/before.html':prior?'../../checks/ultimate7-audit/before.html':profiling&&process.argv[4]||(process.env.CONTROL_CHECK||'../hero-v2-check.html')):process.argv.includes('--ultimate12')?(process.argv[3]||'../ultimate12.html'):process.argv.includes('--ultimate11')?(process.argv[3]||'../ultimate11.html'):process.argv.includes('--ultimate9')?(process.argv[3]||'../ultimate9.html'):process.argv.includes('--ultimate8')?(process.argv[3]||'../ultimate8.html'):process.argv.includes('--ultimate7')?(process.argv[3]||'../ultimate7.html'):process.argv.includes('--ultimate6')?(process.argv[3]||'../ultimate6.html'):process.argv.includes('--ultimate5')?(process.argv[3]||'../ultimate5.html'):process.argv.includes('--ultimate4')?(process.argv[3]||'../ultimate4.html'):process.argv.includes('--ultimate3')?(process.argv[3]||'../ultimate3.html'):process.argv.includes('--ultimate2')?(process.argv[3]||'../ultimate2.html'):process.argv.includes('--ultimate1')?(process.argv[3]||'../ultimate1.html'):'../../outputs/丰城建设路夜市-小游戏版.html','utf8')
const base=fs.readFileSync('../../outputs/丰城建设路夜市-GTA全面优化版.html','utf8')
const tag=(f,id)=>f.split('id="'+id+'">')[1]?.split('</script>')[0]
const voiceStage=tag(file,'voices').includes('M/voice-patrol-01')
for(const key of ['heroModel','heroAnimations','crowdModels','fishModels','portData','portTerrain','streetScans','voices']){
 const item=tag(file,key)
 if(key==='heroModel'){
   verifyHero(item,tag(base,key))
 }else if(voiceStage&&key==='voices'){
   assert.deepEqual(JSON.parse(item),JSON.parse(fs.readFileSync('../cast-voices.json')))
 }else if(voiceStage&&key==='crowdModels'){
   const models=comparisonModels(item)
   assert.deepEqual(models.slice(0,7),JSON.parse(tag(base,key)))
   assert.deepEqual(models.slice(7).map(m=>m.id),['Police_Male_05','Female_Child_02'])
   for(const m of models.slice(7))assert.ok(gunzipSync(Buffer.from(m.data,'base64')).equals(fs.readFileSync('../resources/rocketbox/low/'+m.id+'.low.glb')))
 }else if(!item||item!==tag(base,key))throw Error(key+' changed')
}
assert.equal(JSON.parse(tag(file,'crowdModels')).length,voiceStage?9:7)
assert.ok(gunzipSync(Buffer.from(tag(file,'asset'),'base64')).equals(gunzipSync(Buffer.from(tag(base,'asset'),'base64'))))
const html=file.slice(0,file.lastIndexOf('<script>'))
let code=file.slice(file.lastIndexOf('<script>')+8,file.lastIndexOf('</script>'))
if(profiling&&process.argv.includes('--bend-trace'))code=await (await import('../../checks/bend/trace.mjs')).instrument()
new Function(code)
assert.equal(code.includes('window.sim='),check)
assert.ok(!html.includes('ARCADE_CSS'))
assert.ok(html.includes('#playBoard.dou'))
const ids=new Map(),clickListeners={},draws=[]
const noop=()=>{}
const gradient=()=>({addColorStop:noop})
const ctx=new Proxy({createPattern:gradient,createRadialGradient:gradient,createLinearGradient:gradient,measureText:t=>({width:String(t).length*11}),getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(4*w*h)}),createImageData:(w,h)=>({data:new Uint8ClampedArray(4*w*h)})},{get:(t,k)=>k in t?t[k]:noop})
class Element{
 constructor(){
   this.classList={toggle:noop,add:noop,remove:noop,contains:()=>false}
   this.style={setProperty:noop,removeProperty:noop}
   this.children=[];this.dataset={};this.width=320;this.height=240;this.clientWidth=960;this.clientHeight=640;this.textContent='';this.value='1'
 }
 get valueAsNumber(){return +this.value}
 get firstChild(){return this.children[0]}
 set src(url){queueMicrotask(()=>{this.onload?.();this.load?.()})}
 getContext(){ctx.canvas=this;return ctx}
 focus(){}
 blur(){}
 setPointerCapture(){}
 click(){if(!this.disabled)this.onclick?.({target:this,detail:0})}
 addEventListener(k,fn){this[k]=fn}
 removeEventListener(){}
 setAttribute(k,v){this[k]=v}
 getAttribute(k){return this[k]}
 append(...els){this.children.push(...els)}
 appendChild(el){this.append(el);return el}
 replaceChildren(...els){this.children=els}
 removeAttribute(k){delete this[k]}
 remove(){}
 querySelector(){return new Element()}
 querySelectorAll(){return []}
 getBoundingClientRect(){return {left:0,top:0,width:320,height:240}}
}
// Index hidden flags once instead of scanning the embedded model data
// once per DOM node on every isolated replay.
const initiallyHidden=new Set(Array.from(html.matchAll(/\bid="([^"]+)" hidden/g),m=>m[1]))
for(const [,id] of html.matchAll(/\bid="([^"]+)"/g)){
 const el=new Element()
 el.hidden=initiallyHidden.has(id)
 if(['heroModel','heroAnimations','crowdModels','fishModels','portData','portTerrain','streetScans','asset','voices'].includes(id))el.textContent=tag(html,id)
 ids.set(id,el);if(id==='ambience'||id==='sound'||id==='ambient'){el.play=()=>Promise.resolve();el.pause=noop}
}
const get=id=>ids.get(id)
const lampReplay=process.argv.includes('--replay')
const lampReview=process.argv.includes('--lanterns')
const matchReview=lampReview||process.argv.includes('--matches')
if(matchReview){
 get('nmTags').children=Array.from({length:6},()=>new Element())
 for(const [key,root] of [['kind','nmGames'],['move','nmPads'],['face','nmTalk']]){
   const nodes=Array.from(html.matchAll(new RegExp('data-'+key+'="([^"]+)"','g')),m=>
     Object.assign(new Element(),{dataset:{[key]:m[1]}}))
   get(root).querySelectorAll=()=>nodes
 }
 get('nmEndpoint').value=''
}
const touch=Array.from(html.matchAll(/<button[^>]*data-key="([^"]+)"[^>]*>/g),m=>{
 const id=m[0].match(/\bid="([^"]+)"/)?.[1]
 return Object.assign(get(id)||new Element(),{id,dataset:{key:m[1]}})
})
const touchPress=code=>{
 const b=touch.findLast(b=>b.dataset.key===code)
 b.onpointerdown({pointerId:1,pointerType:'touch',preventDefault:noop})
 b.onpointerup({pointerId:1})
 b.onlostpointercapture({pointerId:1})
}
const store=new Map()
const returning=process.argv.includes('--home-restore')
const savedWeather='{"mode":"rain","locked":true}'
if(finalDemo)store.set('jl.weather.v1',savedWeather)
if(returning||finalDemo)store.set('jl.harbor.home.v1','05')
if(process.argv.includes('--furniture')){
 store.set('jl.angler.records.v1','{"sea_bass":1.21,"hairtail":99}')
 store.set('jl.angler.prices.v1','{"sea_bass":[12,0,30],"sea_bream":[0,0,36]}')
}
if(process.argv.includes('--wardrobe-restore')){
 store.set('jl.harbor.inventory',JSON.stringify({version:2,money:84,bag:[{kind:'bag',name:'轻便跑鞋',qty:1}],
   vault:[],closet:['赤陶夹克'],wornCoat:'赤陶夹克',wornShoe:'轻便跑鞋'}))
}
if(process.argv.includes('--pack-restore')){
 store.set('jl.harbor.inventory',JSON.stringify({version:2,coins:14,money:156,equipped:4,
   bag:[{kind:'gun',gun:4,qty:1},{kind:'fish',id:'hairtail',grade:1,kg:1.12,value:23,qty:1}],
   vault:[{kind:'gun',gun:1,qty:1},{kind:'fish',id:'grouper',grade:2,kg:1.46,value:61,qty:1}]}))
}
if(process.argv.includes('--price-only')){
 store.set('jl.angler.prices.v1','{"sea_bream":[0,0,36],"hairtail":[0,-1,900]}')
}
if(process.argv.includes('--angling')){
 store.set('jl.angler.records.v1','{"hairtail":1.15,"sea_bream":99}')
 store.set('jl.angler.prices.v1','{"hairtail":[0,-2,"invalid"]}')
}
let next,now=0
const audioNode=()=>new Proxy({sampleRate:1000,currentTime:0,connect:()=>audioNode(),getChannelData:()=>new Float32Array(3000),resume:()=>Promise.resolve(),decodeAudioData:async()=>audioNode(),state:'running'},
 {get:(t,k)=>typeof k==='string'&&k.startsWith('create')?audioNode:k in t?t[k]:t[k]=Object.assign(()=>{},{setValueAtTime:noop,setTargetAtTime:noop,linearRampToValueAtTime:noop,exponentialRampToValueAtTime:noop})})
Object.assign(globalThis,{
 AudioContext:class{constructor(){return audioNode()}},
 Path2D:class{constructor(){return ctx}},DOMMatrix:class{translate(){return this}scale(){return this}},window:globalThis,self:globalThis,innerWidth:960,innerHeight:640,devicePixelRatio:1,
 localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},
 location:{href:'file:///game.html',search:process.argv.includes('--bend-preview')?'?bendtest=1':finalDemo?'?finaltest=1':rainDemo?'?audit9=1':detailDemo?'?detailtest='+detailDemo:process.env.VOICE_TEST?'?voicetest='+process.env.VOICE_TEST:isleDemo?'?islandtest='+isleDemo:woodsDemo?'?wildtest='+woodsDemo:process.env.CONTROL_TEST?'?controltest='+process.env.CONTROL_TEST:process.argv.includes('--controls')?'?controltest=1':process.argv.includes('--tv')?'?tvtest=1':process.env.HOME_TEST?'?hometest='+process.env.HOME_TEST:''},screen:{orientation:{addEventListener:(type,fn)=>{clickListeners['screen-'+type]=fn}}},matchMedia:q=>({matches:q.includes("coarse")?!process.argv.includes("--desktop"):q==="(min-width: 721px)"}),addEventListener:(k,fn)=>{
   const previous=clickListeners[k]
   clickListeners[k]=e=>{previous?.(e);fn(e)}
 },
 requestAnimationFrame:fn=>{next=fn},createImageBitmap:async()=>({width:1,height:1,close(){}}),
 Image:class extends Element{constructor(){super();this.width=this.height=1}},HTMLImageElement:Element,HTMLCanvasElement:Element,Audio:Element,
 document:{documentElement:new Element(),head:new Element(),body:new Element(),getElementById:get,
   createElement:()=>new Element(),createElementNS:()=>new Element(),querySelector:q=>touch.find(b=>q==='[data-key="'+b.dataset.key+'"]')||new Element(),querySelectorAll:q=>q==='[data-key]'?touch:[],addEventListener(k,fn){this[k]=fn}},
 Renderer:class{
   constructor({canvas,powerPreference}){
     if(powerPreference==='high-performance')throw Error('simulated low power device')
     this.domElement=canvas
     this.extensions={has:()=>false};this.shadowMap={};this.info={render:{}}
   }
   setSize(w,h){this.domElement.width=w;this.domElement.height=h}
   setRenderTarget(){}
   compile(){}
   render(obj,camera){
     if(!obj.isScene)return
     if(obj.name==='bend-warmup'){
       const street=obj.children.filter(o=>o.isMesh&&o.parent?.isScene&&o.geometry.attributes.pigment)
       if(street.length){
         assert.equal(street.length,1)
         const [tile]=street
         assert.ok(!tile.frustumCulled&&tile.geometry.drawRange.count<=3)
         tile.geometry.attributes.position.onUploadCallback()
         return
       }
       if(!obj.getObjectByName('海滨林地 · 野兽与猎获')){
         const tiles=obj.children.filter(o=>o.isMesh)
         assert.ok(tiles.length&&tiles.every(o=>o.parent===tiles[0].parent&&o.parent.parent?.name==='西礁岛'))
         assert.ok(tiles.every(o=>!o.frustumCulled&&o.geometry.drawRange.count<=3&&(!o.isInstancedMesh||o.count<=1)))
         return
       }
       assert.ok(obj.getObjectByName('SphereX Harbor')&&obj.getObjectByName('望江巷 · 坡屋'))
       assert.ok(!obj.getObjectByName('恶搞之家')&&!obj.getObjectByName('pierFolk'))
       obj.traverseVisible(o=>{
         if(o.geometry)assert.ok(!o.frustumCulled&&o.geometry.drawRange.count<=3)
       })
       const batch=obj.children.filter(o=>o.isMesh&&o.parent?.isScene)
       assert.equal(batch.length,9)
       assert.ok(obj.children.some(o=>o.name==='跨海司机'))
       assert.deepEqual(batch.slice(6).map(o=>o.name),['沿街行人','摆臂','步态'])
       assert.deepEqual(batch.slice(3,6).map(o=>o.name),['西礁 · 伴行犬、蜥蜴与细部','杜瓦尔 · 载货单车','单车轮组'])
       assert.equal(batch[3].instanceMatrix.count,128)
       assert.ok(batch[4].geometry.index&&batch[5].instanceMatrix.count===2)
       assert.ok(batch.every(o=>o.parent!==obj&&o.visible&&o.geometry.drawRange.count===3))
       assert.ok(batch[0].geometry.index&&batch[1].instanceMatrix&&batch[2].instanceMatrix)
       assert.ok(obj.children.some(o=>o.isLight))
       assert.equal(this.bendUploaded,undefined)
       this.bendUploaded=true
       return
     }
     if(process.argv.includes('--bend-preview')){
       assert.ok(this.bendUploaded)
       const port=obj.getObjectByName('SphereX Harbor')
       assert.ok(port.frustumCulled&&port.geometry.drawRange.count>3)
     }
     if(process.argv.includes('--hills')&&obj.getObjectByName('望江巷 · 坡屋'))hillScene=obj
     obj.updateMatrixWorld()
     if(camera?.isPerspectiveCamera){
       const m=camera.matrixWorld.elements
       assert.ok(Math.abs(m[1])<1e-7&&m[5]>0&&Math.abs(camera.rotation.z)<1e-7,'banked horizon '+m[1])
       assert.deepEqual(camera.up.toArray(),[0,1,0])
       assert.ok(Number.isFinite(camera.fov)&&camera.projectionMatrix.elements.every(Number.isFinite),'invalid projection '+camera.fov)
       lastView={scene:obj,camera}
     }
     let calls=0,precip=0
     obj.traverseVisible(o=>{if(o.isMesh||o.isPoints||o.isSprite||o.isLine)calls++;if(o.name==='neon_rain')precip=o.geometry.instanceCount})
     draws.push({calls,precip})
   }
 }
})
let swapped=0
code=code.replace(/new [A-Za-z0-9_$]+\(\{canvas:([A-Za-z0-9_$]+),powerPreference:/g,(_,varName)=>{swapped++;return 'new Renderer({canvas:'+varName+',powerPreference:'})
assert.equal(swapped,2)
let caught
console.error=(...args)=>{console.log('ERROR',String(args[0]).slice(0,130),args[0]?.stack?.slice(0,390));caught=args[0]}
// Keep the offline missing-media test, and exercise the full release path
// with browser media events in a second run. No actual network access.
const tvMedia=process.argv.includes('--tv-media')
const requests=[]
let activeVideo
if(tvMedia){
 const localFetch=globalThis.fetch
 globalThis.fetch=async(url,options)=>{
   if(!String(url).startsWith('tv/'))return localFetch(url,options)
   assert.ok(!activeVideo,'old decoder still attached')
   requests.push({url,signal:options.signal})
   return {ok:true,blob:async()=>new Blob(['fixture'])}
 }
 const create=document.createElement
 document.createElement=name=>{
   if(name!=='video')return create(name)
   assert.ok(!activeVideo)
   return activeVideo={
     volume:1,duration:30,videoWidth:854,videoHeight:480,
     set src(value){queueMicrotask(()=>this.onloadedmetadata?.())},
     play(){this.onplaying();return Promise.resolve()},
     pause(){this.paused=true},removeAttribute:noop,
     load(){assert.ok(this.paused);activeVideo=null}
   }
 }
}
new Function(code)()
for(let i=0;i<150&&!next&&!caught;i++)await new Promise(r=>setTimeout(r,80))
if(!next)throw Error('boot failed: '+get('loading')?.textContent)
let lastView
const disturb=check&&['--detail','--tv','--vehicles','--angling','--home','--leisure','--furniture','--horizon'].some(arg=>process.argv.includes(arg))
const step=ms=>{
 // A previous view must not be able to leave a banked frame behind.
 if(disturb){
   const {camera}=window.sim
   camera.rotation.z=.21
   camera.up.set(.17,.88,.12)
 }
 now+=ms;next(now);return get('clock').textContent
}
if(lampReview){
 const {lanternCheck}=await import('./lantern_check.mjs')
 lanternCheck({get,step,sim:window.sim,store})
 assert.ok(!caught)
 process.exit(0)
}
function checkLounge(){
 const {scene,camera}=lastView
 const house=scene.getObjectByName('恶搞之家')
 const [panel,shell]=house.children
 const screen=panel.children[0],visible=[],ray=new Raycaster()
 let light=0
 scene.traverseVisible(o=>{
   if(o.isPointLight&&o.position.distanceTo(camera.position)<o.distance)light+=o.intensity
   if(o===screen||o===shell||o===house.children[4])visible.push(o)
 })
 assert.ok(visible.includes(screen)&&visible.includes(shell)&&light>0)
 assert.ok(screen.material.map&&screen.material.isMeshBasicMaterial)
 const first=(x,y)=>{
   ray.setFromCamera({x,y},camera)
   return ray.intersectObjects(visible,false)[0]?.object
 }
 for(const x of [-.35,0,.35])for(const y of [-.25,.1,.46])assert.ok(first(x,y)===screen,'screen obstruction '+[x,y])
 for(const x of [-.91,.91])assert.ok(first(x,.1)===shell,'room side '+x)
 console.log('TV and lit living room visible, FOV',camera.fov.toFixed(2),'light',light.toFixed(2))
}
// Seated previews intentionally suppress the regular HUD clock.
if(isleDemo){
 for(let n=0;n<100;n++){
   step(17)
   if(!get('load').hidden)continue
   break
 }
 assert.ok(get('load').hidden)
 assert.match(get('locationName').textContent,/西礁岛|群岛大桥|丰城港/)
 assert.ok(lastView.scene.getObjectByName('西礁岛').children.length)
 console.log('islandtest',isleDemo,get('locationName').textContent,get('clock').textContent)
}else if(rainDemo||detailDemo||process.env.VOICE_TEST){assert.match(step(1),/^19:00/)}else if(woodsDemo||process.argv.includes('--tv')||['tea','book','table','desk','wc','shower','robe','catch','trophy','fridge','stove'].includes(process.env.HOME_TEST))step(1)
else assert.match(step(1),returning?/^06:00/:/^20:00/)
if(matchReview){
 if(check){
   const {move,world}=window.sim
   for(const [x,z,title] of [[0,-177,'击鼓传炸弹'],[168,102,'贪婪独木桥'],[125,51,'躲避滚落汽车']]){
     move(x,z,0);step(40)
     assert.ok(!world.blocked(x,z),title+' blocked')
     console.log('site',x,z,get('nmOpen').textContent)
     assert.ok(get('nmOpen').textContent.includes(title))
   }
 }
 const key=(code,up=false)=>clickListeners[up?'keyup':'keydown']({code,preventDefault:noop})
 key('KeyU')
 assert.equal(get('nightMatch').hidden,false)
 // Validate the real default without opening a network connection. Clear
 // it explicitly for the unconfigured branch, then use the loopback relay.
 assert.equal(get('nmEndpoint').value,'wss://minigames-relay.prong-jackrabbit.workers.dev')
 get('nmEndpoint').value=''
 get('nmCreate').click()
 assert.match(get('nmNotice').textContent,/中继/)
 const picks=get('nmGames').querySelectorAll('button')
 assert.equal(picks.length,3)
 for(const pick of picks){
   const kind=pick.dataset.kind
   pick.click()
   get('nmSolo').click()
   step(20);step(40)
   const {scene}=lastView
   for(const [w,h] of [[0,0],[390,844],[844,390],[960,640]]){
     globalThis.innerWidth=w
     globalThis.innerHeight=h
     clickListeners.resize()
     const count=draws.length
     step(40)
     const camera=lastView.camera
     if(w===0){assert.equal(draws.length,count);continue}
     assert.equal(camera.aspect,w/h)
     assert.ok(camera.projectionMatrix.elements.every(Number.isFinite))
     const label=get('nmTags').children[0]
     assert.ok(!label.hidden&&label.textContent==='我1')
     for(const prop of ['left','top']){
       const v=parseFloat(label.style[prop])
       assert.ok(v>0&&v<100,kind+' '+prop+' '+v)
     }
   }
   let objects=0,triangles=0,rigs=0,batches=0
   scene.traverseVisible(o=>{
     if(o.userData.rocketbox)rigs++
     if(o.isInstancedMesh)batches++
     if(!o.isMesh)return
     objects+=Array.isArray(o.material)?o.geometry.groups.length:1
     triangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3*(o.isInstancedMesh?o.count:1)
   })
   assert.equal(rigs,kind==='bomb'?6:4)
   assert.ok(objects<125&&batches===3)
   assert.ok(!get('nmLayer').hidden)
   assert.ok(get('nmTags').children.some(l=>l.textContent==='我1'))
   for(let t=0;t<30;t++)step(100)
   key('KeyW')
   const left=get('nmPads').querySelectorAll().find(e=>e.dataset.move==='left')
   const right=get('nmPads').querySelectorAll().find(e=>e.dataset.move==='right')
   const pressed=new Set()
   for(const b of [left,right]){
     b.classList.toggle=(key,on)=>{if(key==='pressed')on?pressed.add(b):pressed.delete(b)}
     b.classList.remove=key=>{if(key==='pressed')pressed.delete(b)}
   }
   const capture=left.setPointerCapture
   left.setPointerCapture=()=>{throw Error('cancelled before capture')}
   const pointer=id=>({pointerId:id,preventDefault:noop})
   left.onpointerdown(pointer(47))
   assert.equal(pressed.size,0)
   left.setPointerCapture=capture
   left.onpointerdown(pointer(47));right.onpointerdown(pointer(48))
   assert.equal(pressed.size,2)
   right.onpointercancel(pointer(48))
   assert.ok(pressed.has(left)&&!pressed.has(right))
   left.onpointerup(pointer(47))
   right.onpointerdown(pointer(47));left.onlostpointercapture(pointer(47))
   assert.ok(pressed.has(right))
   clickListeners.orientationchange()
   assert.equal(pressed.size,0)
   left.onpointerdown(pointer(47))
   clickListeners['screen-change']()
   assert.equal(pressed.size,0)
   left.onpointerdown(pointer(47))
   step(100)
   left.onpointerup({pointerId:47})
   if(kind==='bridge')key('Space')
   for(let t=0;t<390&&get('nmResult').hidden;t++)step(100)
   key('KeyW',true)
   assert.equal(get('nmResult').hidden,false)
   assert.equal(get('nmBoard').children.length,rigs)
   assert.ok(get('nmPrize').textContent)
   console.log(kind,{rigs,batches,objects,triangles:Math.round(triangles)},get('nmRank').textContent)
   get('nmReturn').click()
   assert.equal(get('nmLobby').hidden,false)
 }
 // Use the HTML bundle for one seat and the source client for the other.
 // Synthetic frames also advance the DO clock, preserving the real rate cap.
 const {matchLoop}=await import('./matchLoop.mjs')
 const {Match}=await import('./match.js')
 const {WS,flush}=matchLoop(),nowFn=Date.now
 const priorWS=globalThis.WebSocket
 let stamp=100000
 const spin=ms=>{
   for(let i=0;i<ms;i+=50){
     stamp+=50;flush();peer.tick(50);step(50);flush()
   }
 }
 const events=[]
 const peer=new Match({endpoint:'ws://localhost:8787',WebSocketImpl:WS,now:()=>stamp,
   onSocial:e=>events.push(e)})
 try{
   globalThis.WebSocket=WS
   Date.now=()=>stamp
   get('nmEndpoint').value='ws://localhost:8787'
   picks[1].click()
   get('nmCreate').click();spin(100)
   const code=get('nmRoomNo').textContent
   assert.match(code,/^[A-HJ-NP-Z2-9]{6}$/)
   peer.net.join(code);spin(250)
   assert.equal(get('nmGo').disabled,false)
   get('nmText').value='桥上见'
   get('nmSend').click();flush()
   assert.equal(events[0].text,'桥上见')
   assert.ok(peer.net.emote('hi'));flush()
   assert.match(get('nmLog').textContent,/👋/)
   get('nmGo').click()
   spin(3200)
   assert.equal(peer.me,1)
   assert.equal(peer.view.phase,'playing')
   key('KeyA')
   peer.local.x=1
   spin(800)
   key('KeyA',true)
   assert.equal(get('nmResult').hidden,false)
   assert.equal(peer.view.phase,'finished')
   assert.equal(get('nmRank').textContent,'落水')
   if(lampReplay)assert.ok(get('nmRematch'))
   if(get('nmRematch')){
     assert.ok(!get('nmSeries').hidden)
     assert.match(get('nmSeries').textContent,/本房 1 局/)
     // The simulated RAF clock runs faster than the native social timer.
     // Let the 900 ms chat limiter refill, then check the peer's actual event.
     await new Promise(resolve=>setTimeout(resolve,1000))
     spin(100)
     get('nmRematch').click();flush()
     assert.match(events.at(-1).text,/再战.*独木桥/)
     assert.ok(get('nmRematch').disabled)
     get('nmRematch').click();flush()
     assert.equal(events.filter(e=>e.text?.includes('再战')).length,1)
     console.log('One-tap rematch through existing chat, no invite duplication OK')
     if(lampReplay){
       assert.ok(get('nmAgain').hidden)
       assert.ok(peer.net.chat(events.at(-1).text));flush()
       assert.equal(get('nmAgain').hidden,false)
       assert.match(get('nmRematch').textContent,/2\/2/)
       const place=peer.me,prevMatch=peer.match
       get('nmAgain').click();spin(3200)
       assert.equal(peer.match,prevMatch+1)
       assert.equal(peer.me,place)
       assert.equal(peer.view.phase,'playing')
       key('KeyA');peer.local.x=1;spin(900);key('KeyA',true)
       assert.ok(!get('nmResult').hidden)
       assert.match(get('nmSeries').textContent,/本房 2 局/)
       assert.match(get('nmRematch').textContent,/0\/2/)
       console.log('Same seats, host-confirmed second game without returning to lobby OK')
     }
   }
   get('nmReturn').click();spin(250)
   assert.equal(peer.view,null)
   get('nmLeave').click();flush()
   assert.ok(peer.net.status==='offline')
   // Reverse ownership. The HTML client must send controls, never simulate.
   peer.net.host('BCD567');spin(200)
   get('nmCode').value='bcd567'
   get('nmJoin').click();spin(250)
   assert.ok(get('nmGo').hidden)
   peer.choose('cars')
   assert.ok(peer.start(613));spin(3300)
   key('KeyD');key('KeyD',true)
   key('KeyW');spin(700)
   key('KeyW',true)
   assert.equal(peer.sim.actors[1].lane,0)
   assert.ok(peer.sim.actors[1].z>peer.sim.actors[0].z)
   assert.ok(get('nmTags').children.some(l=>l.textContent==='我2'))
   assert.ok(get('nmTitle').textContent.includes('滚落汽车'))
   peer.close();flush()
   assert.match(get('nmNotice').textContent,/解散/)
   assert.equal(get('nmOffline').hidden,false)
   console.log('HTML as host and guest, relay, chat, emote, controls, scoring, dissolve and fallback OK')
 }finally{
   peer.close()
   Date.now=nowFn
   globalThis.WebSocket=priorWS
 }
 get('nmExit').click()
 step(40)
 assert.ok(get('nightMatch').hidden&&!get('nmOpen').hidden)
 assert.ok(lastView.scene.getObjectByName('恶搞之家'))
 assert.ok(!caught)
 console.log('Match venue, controls, results and return to world OK')
}else if(isleDemo){
 assert.ok(!window.sim)
}else if(rainDemo){
 assert.equal(!!window.sim,check)
 assert.match(get('clock').textContent,/19:00.*大雨/)
 assert.ok(draws.at(-1).precip>0)
 assert.equal(Math.abs(lastView.camera.rotation.z),0)
 if(check){
   const {state,world,ecology}=window.sim
   assert.equal(state.player.z,25.6)
   assert.ok(!world.blocked(state.player.x,state.player.z))
   for(let j=0;j<55;j++)step(85)
   const count=ecology.countByState()
   assert.ok(count.shelter>0)
   console.log('Rain crowd',count)
 }
 console.log('audit9 street rain',draws.at(-1).precip)
}else if(detailDemo==='pair'&&check){
 const {world,state,press,release,camera}=window.sim
 const car=state.ride
 const bikes=world.vehicles.filter(v=>!v.car&&v.model&&v.x>1.4&&v.x<2.2&&v.z>47&&v.z<50)
 assert.equal(bikes.length,2)
 assert.equal(car.z,55)
 press('KeyW')
 for(let i=0;i<35;i++){
   step(75)
   for(const v of [car,...bikes])assert.ok(world.fits(v,v.x,v.z,v.a))
   assert.equal(Math.abs(camera.rotation.z),0)
 }
 release('KeyW')
 assert.ok(car.z<44&&bikes.every(v=>v.z>car.z+1),'did not clear pair '+car.z)
 press('KeyM');get('reset').click();step(32)
 assert.ok(!state.ride&&bikes.some(b=>b.z===-56))
 console.log('Pair real throttle, clearance, level camera and vehicle reset OK')
}else if(detailDemo){
 assert.ok(!window.sim)
 assert.ok(['1','stall','pair'].includes(detailDemo))
 assert.ok(lastView.camera.position.z>(detailDemo==='stall'?33:55))
 assert.equal(Math.abs(lastView.camera.rotation.z),0)
 console.log('detailtest',detailDemo,'OK')
}else if(woodsDemo){
 assert.ok(!window.sim)
 step(50)
 assert.match(get('clock').textContent,woodsDemo==='1'?/^09:00/:/^21:00/)
 assert.match(get('locationName').textContent,/海滨林地/)
 assert.match(get('weapon').innerHTML,/反曲弓/)
 assert.match(get('prompt').innerHTML,/警觉/)
 const group=lastView.scene.getObjectByName('海滨林地 · 野兽与猎获')
 assert.ok(group.visible&&group.geometry.drawRange.count>0)
 assert.ok(group.geometry.attributes.position.array.every(Number.isFinite))
 console.log('Release wildtest',woodsDemo,get('clock').textContent,group.geometry.drawRange.count/3,'triangles')
}else if(process.env.CONTROL_TEST){
 assert.ok(['wall','1'].includes(process.env.CONTROL_TEST))
 assert.match(get('weapon').innerHTML,/海钓竿/)
 assert.equal(get('belt').hidden,false)
 assert.equal(get('belt').children[9]['aria-pressed'],'true')
 assert.match(get('locationName').textContent,process.env.CONTROL_TEST==='wall'?/恶搞之家/:/海滨路/)
 assert.ok(!window.sim)
 console.log('Release preview',process.env.CONTROL_TEST,'rod and belt OK')
}else if(finalDemo||process.env.HOME_TEST){
 const demo=finalDemo?'front':process.env.HOME_TEST
 if(finalDemo){
   assert.match(get('clock').textContent,/^20:00.*晴/)
   assert.equal(!!window.sim,check)
   if(check){
     const {world,state}=window.sim
     assert.ok(!world.blocked(state.player.x,state.player.z),'front path blocked')
     assert.equal(state.checkpoint,'home')
   }
 }
 const {scene,camera}=lastView
 const house=scene.getObjectByName('恶搞之家')
 const origin=house.getWorldPosition(camera.position.clone())
 assert.ok(house.visible&&Math.abs(camera.rotation.z)<.001)
 if(demo==='front'){
   const sign=scene.getObjectByName('quaySignFaces')
   const samples=[-4,-2.68,-1.7,0,1.7,2.68,4]
   if(finalDemo)samples.push(-4.56,4.56)
   for(const [w,h] of (finalDemo?[[960,640],[360,840],[844,390]]:[[960,640]])){
     if(finalDemo){
       globalThis.innerWidth=w;globalThis.innerHeight=h
       clickListeners.resize()
       for(let i=0;i<24;i++)step(25)
     }
     const ray=new Raycaster()
     for(const x of samples)for(const h of [9.06,9.74,10.45]){
       const pt=origin.clone();pt.x+=x;pt.y=h;pt.z+=5.1407
       const ndc=pt.project(camera)
       assert.ok(Math.abs(ndc.x)<.99&&Math.abs(ndc.y)<.99,`sign outside camera ${[x,h,innerWidth,innerHeight,ndc.x,ndc.y]}`)
       ray.setFromCamera(ndc,camera)
       const hit=ray.intersectObjects([sign,house.children[1]])[0]
       assert.ok(hit?.object===sign,'porch hides sign at '+[x,h])
     }
   }
   if(finalDemo){
     assert.equal(store.get('jl.weather.v1'),savedWeather)
     assert.equal(store.get('jl.harbor.home.v1'),'05')
     console.log('finaltest clear night, sign framing in three viewports and saved weather OK')
   }
   assert.ok(sign.material.emissiveIntensity>.4)
 }else if(['armory','vault','stairs','port'].includes(demo)){
   const room=house.getObjectByName('二楼 · 港景武器库')
   assert.ok(room.visible)
   if(demo==='stairs')assert.ok(camera.position.y<origin.y+3.66)
   else{
     assert.ok(camera.position.y>origin.y+3.66)
     assert.ok(room.geometry.drawRange.count>=room.geometry.index.count)
     if(demo==='port'){
       const ray=new Raycaster()
       ray.setFromCamera({x:0,y:0},camera)
       const hits=ray.intersectObject(house).filter(h=>h.distance<3.2)
       assert.ok(hits.length&&hits.every(({object:o})=>o.name==='海景升降窗'&&o.material.transparent&&o.material.opacity<.3),'obstructed harbour view')
     }
     if(demo==='armory'||demo==='vault'){
       const ray=new Raycaster()
       const point=origin.clone()
       point.x+=2.02;point.z-=4.25;point.y+=3.66+1.74
       point.project(camera)
       assert.ok(Math.abs(point.x)<.94&&Math.abs(point.y)<.94,'gun wall not on screen')
       ray.setFromCamera(point,camera)
       assert.equal(ray.intersectObject(house)[0]?.object?.name,room.name)
     }
     if(demo==='vault'){
       touchPress('KeyE')
       assert.ok(!get('sheet').hidden&&get('locker').children.length===7)
     }
   }
 }else if(demo==='1'){
   assert.ok(camera.position.distanceTo(origin)<5&&camera.getWorldDirection(origin.clone()).x<-.94)
   assert.match(get('objective').textContent,/木梯上二楼/)
   assert.equal(get('locationName').textContent,'恶搞之家')
 }else{
   assert.equal(get('tvHud').dataset.activity,({table:'tea',desk:'book'})[demo]||demo)
   for(let i=0;i<47;i++)step(50)
   assert.ok(!get('tvHud').hidden)
   if(['robe','catch','trophy'].includes(demo))assert.ok(!get('homePanel').hidden&&get('homeList').children.length>0)
   else{
     assert.ok(get('homeCaption').textContent)
     if(demo!=='wc')assert.ok(house.children.slice(6).some(m=>m.visible))
   }
   if(demo==='tea')assert.ok(house.children[6].children.some(n=>n.isInstancedMesh&&n.visible&&n.count<=12))
   clickListeners.keydown({code:'KeyE',preventDefault:noop})
   for(let i=0;i<23;i++)step(50)
   assert.ok(get('tvHud').hidden)
 }
 console.log('Release hometest',demo,'OK')
}else if(process.argv.includes('--tv')){
 assert.ok(!get('tvHud').hidden)
 assert.equal(get('tvName').textContent,'市井剧台')
 // Check the first rendered frame before any video load or simulated timer.
 checkLounge()
 const key=code=>clickListeners.keydown({code,preventDefault:noop})
 const ui=code=>get('tvHud').onclick({target:{closest:()=>({dataset:{tv:code}})}})
 await new Promise(r=>setTimeout(r,670))
 step(40)
 checkLounge()
 const display=lastView.scene.getObjectByName('恶搞之家').children[0].children[0]
 assert.ok(tvMedia?display.material.map.isVideoTexture:display.material.map.isCanvasTexture)
 // A hidden embed can transiently have no area during a device rotation.
 for(const [width,height] of [[0,0],[390,844],[844,390],[960,640]]){
   globalThis.innerWidth=width;globalThis.innerHeight=height
   clickListeners.resize()
   step(32)
   const {camera}=lastView
   assert.ok(camera.fov>0&&camera.fov<150&&Number.isFinite(camera.aspect))
   const centre=display.getWorldPosition(camera.position.clone()).project(camera)
   assert.ok(Math.abs(centre.x)<.01&&Math.abs(centre.y)<.25&&Math.abs(centre.z)<1)
 }
 checkLounge()
 if(tvMedia){
   assert.ok(!get('tvUnlock').hidden&&activeVideo?.muted)
   assert.deepEqual(requests.map(r=>r.url),['tv/tv-02-market.mp4'])
   assert.ok(activeVideo.loop&&activeVideo.playsInline)
   ui(undefined);step(35)
   assert.ok(!activeVideo.muted&&get('tvUnlock').hidden)
   if(check){
     const {state,hero}=window.sim
     assert.ok(state.watching.audible)
     const house=hero.root.parent.getObjectByName('恶搞之家')
     assert.equal(house.children[0].children[0].material.map.image,activeVideo)
     for(let j=0;j<11;j++)key('ArrowDown')
     step(20)
     assert.ok(!state.watching.audible)
     for(let j=0;j<11;j++)key('ArrowUp')
     step(20)
     assert.ok(state.watching.audible)
     activeVideo.onwaiting();step(20)
     assert.ok(!state.watching.audible)
     activeVideo.onplaying();step(20)
     assert.ok(state.watching.audible)
     clickListeners.blur()
     assert.ok(!activeVideo&&requests[0].signal.aborted)
     clickListeners.focus()
     await new Promise(resolve=>setImmediate(resolve))
     assert.equal(requests.length,2)
   }
 }else assert.ok(get('tvUnlock').hidden,'offline fallback does not prompt for sound')
 if(check){
   const {camera,state,world}=window.sim
   assert.ok(state.watching.power&&state.watching.sit===1)
   const origin=camera.position.clone()
   const stage=get('stage')
   stage.pointerdown({pointerType:'touch',pointerId:13,clientX:42,clientY:120})
   clickListeners.pointermove({pointerId:13,clientX:5500,clientY:-1800})
   clickListeners.pointerup({pointerId:13})
   step(30)
   assert.ok(state.watching.eyeX===-.19&&state.watching.eyeY===-.095)
   assert.ok(camera.position.distanceTo(origin)<.001)
   key('KeyZ');step(30)
   assert.equal(state.watching.eyeX,0);assert.equal(state.watching.eyeY,0)
   for(const code of ['KeyW','KeyF','KeyK','KeyY','KeyM','KeyB','KeyT','KeyJ'])key(code)
   step(60)
   assert.ok(!state.modal&&!state.ride&&!state.fishing&&!state.sleep&&!state.gun)
   assert.ok(!state.watching.eyeX&&!state.watching.eyeY)
   assert.ok(!state.watching.cancel&&!get('tvHud').hidden)
   assert.ok(world.wall(state.player.x,state.player.z))
 }
 ui('ArrowRight');assert.equal(get('tvName').textContent,'电影台')
 key('Digit1');assert.equal(get('tvName').textContent,'综艺台')
 ui('ArrowDown');assert.equal(+get('tvValue').textContent,50)
 ui('Power');assert.equal(get('tvName').textContent,'待机')
 if(tvMedia){
   await new Promise(resolve=>setImmediate(resolve))
   assert.ok(!activeVideo&&requests.every(r=>r.signal.aborted))
 }
 ui('KeyE')
 for(let i=0;i<14;i++)step(80)
 assert.ok(get('tvHud').hidden)
 if(check){
   const {world,state,move}=window.sim
   assert.ok(!state.watching&&!world.blocked(state.player.x,state.player.z))
   const p=state.player
   move(p.x,p.z-2.59,1.1);step(40)
   assert.match(get('prompt').innerHTML,/坐到沙发看电视/)
   key('KeyE')
   for(let i=0;i<52;i++)step(80)
   assert.ok(state.watching.power)
   checkLounge()
   key('KeyE')
   for(let i=0;i<14;i++)step(80)
   assert.ok(!state.watching&&!world.blocked(p.x,p.z))
 }
 console.log('tvtest channel 2, remote and exit OK',tvMedia?'simulated media':'missing media',check?'with touch, camera, both approaches':'release')
}else if(process.argv.includes('--bend-preview')){
 const {camera,scene}=lastView
 const p=road(8)
 assert.ok(Math.hypot(camera.position.x-p.x,camera.position.z-p.z)<6)
 assert.ok(camera.position.z>64&&camera.position.x<p.x)
 assert.ok(!scene.getObjectByName('丰城港').visible)
 if(check){
   const {state,world}=window.sim
   assert.ok(Math.hypot(state.player.x-p.x,state.player.z-p.z)<.01)
   assert.ok(!world.blocked(p.x,p.z))
   assert.equal(state.view,2)
   assert.ok(Math.abs(state.yaw-(p.a-.22))<.001)
 }
 console.log('bendtest preview and hidden batch prewarm OK',check?'check':'release')
}else if(check)await playThrough()
else{
assert.match(step(60000),/^20:24/)
const keys=code=>clickListeners.keydown({code,preventDefault:noop})
keys('KeyM')
get('skyChoices').children[3].click()
get('lockWeather').click()
assert.equal(get('lockWeather')['aria-pressed'],'true')
assert.match(step(30000),/^20:24/)
get('resume').click()
assert.match(step(5000),/^20:26.*大雨/)
assert.ok(draws.at(-1).precip>0)
assert.match(step(2335000),/^12:00.*大雨/)
keys('KeyM')
get('skyChoices').children[0].click()
get('resume').click()
assert.match(step(40000),/^12:16.*晴/)
assert.equal(draws.at(-1).precip,0)
console.log('release assets and syntax, fallback, boot, pause, weather, clock OK')
}
async function playThrough(){
 const {state,world,move,press,release,social,advanceSky}=window.sim
 const frame=(ms=17)=>step(ms)
 const tap=code=>{press(code);release(code)}
 const options=()=>get('options').children
 const pick=text=>{
  const b=options().find(o=>o.children[1].textContent.includes(text))
  assert.ok(b,'missing '+text+' in '+options().map(o=>o.children[1].textContent))
  b.click()
 }
 assert.equal(state.hosts.length,4)
 assert.equal(Object.keys(state.stories).length,4)
 const player=state.player
 if(process.env.VOICE_TEST){
   const opt=process.env.VOICE_TEST
   const ctx=audioNode(),requests=[]
   ctx.decodeAudioData=async bytes=>{
     requests.push(Buffer.from(bytes).toString('base64'))
     return {duration:2.7,sampleRate:24000,length:64800,numberOfChannels:1,getChannelData:()=>new Float32Array(64800).fill(.15)}
   }
   globalThis.AudioContext=class{constructor(){return ctx}}
   ctx.state='running'
   const expected=({1:'M/voice-hawking-01',milk:'G/voice-milktea-01',elder:'O/voice-elder-01',kid:'C/voice-kid-01',patrol:'M/voice-patrol-01'})[opt]
   window.sim.sound.wake()
   clickListeners.keydown({code:'Enter',preventDefault:noop})
   for(let i=0;i<6;i++)frame(40)
   await new Promise(resolve=>setImmediate(resolve))
   ctx.currentTime=.42
   frame(60)
   const s=state.dialogue.bubble
   assert.equal(s?.clip,expected)
   assert.ok(requests.includes(JSON.parse(tag(file,'voices'))[expected]),'embedded take not decoded')
   assert.ok(s?.clock&&s.clock.elapsed>0&&!get('speech').hidden)
   assert.equal(s.text,get('words').textContent)
   let jaw=0
   s.p.actor.model.traverse(o=>{if(o.morphTargetDictionary?.AK_25_JawOpen!=null)jaw=o.morphTargetInfluences[o.morphTargetDictionary.AK_25_JawOpen]})
   assert.ok(jaw>.1,'closed jaw '+jaw)
   state.dialogue.stop();frame(50)
   assert.ok(get('speech').hidden)
   console.log('Voice hook',expected,s.p.actor.model.name,s.text,jaw)
   return
 }
 if(process.argv.includes('--voice-roster'))return (await import('./voiceReport.mjs')).snapshot(window.sim)
 if(process.argv.includes('--shops'))return (await import('./catalog_check.mjs')).checkCatalog({sim:window.sim,frame,tap,get})
 if(process.argv.includes('--island-fishing'))return (await import('./island_fishing_check.mjs')).checkWater(window.sim,frame,tap)
 if(process.argv.includes('--island'))return (await import('./island_check.mjs')).checkIsland({sim:window.sim,frame,tap,get,pick})
 if(process.argv.includes('--home-profile'))return (await import('./furniture_check.mjs')).profileHome({sim:window.sim,frame,tap,get,boxes:JSON.parse(tag(file,'portTerrain')).boxes})
 if(process.argv.includes('--wardrobe-restore')){
   const {hero}=window.sim
   assert.deepEqual([state.armor,state.sprint,state.money],[.85,1.22,84])
   assert.equal(hero.skin.meshes.m024_body.material.color.getHex(),0x92291c)
   assert.equal(state.pack.closet[0].name,'赤陶夹克')
   tap('KeyB');pick('轻便跑鞋')
   assert.equal(state.sprint,1)
   const saved=JSON.parse(store.get('jl.harbor.inventory'))
   assert.equal(saved.wornShoe,null);assert.equal(saved.wornCoat,'赤陶夹克')
   console.log('Restored body tint, shoe bonus and armor from storage, single-slot removal OK')
   return
 }
 if(process.argv.includes('--furniture'))return (await import('./furniture_check.mjs')).checkFurniture({sim:window.sim,frame,tap,get,pick,store,boxes:JSON.parse(tag(file,'portTerrain')).boxes})
 if(process.argv.includes('--wildlife'))return (await import('./wildlife_check.mjs')).checkWildlife({sim:window.sim,frame,tap,get,pick})
 if(process.argv.includes('--audit-controls'))return (await import('./controls_review.mjs')).review({sim:window.sim,frame,tap,get,touchPress,clickListeners,pick,touch,boxes:JSON.parse(tag(file,'portTerrain')).boxes})
 if(process.argv.includes('--controls'))return (await import('./controls_check.mjs')).checkControls({sim:window.sim,frame,tap,get,touchPress,clickListeners,pick})
 if(process.argv.includes('--pack-restore')){
   const {pack}=state
   assert.equal(state.gun,4)
   assert.deepEqual([state.money,state.coinsCollected],[156,14])
   assert.equal(window.sim.fishing.bag.count,1)
   assert.match(get('weapon').innerHTML,/战术步枪/)
   tap('KeyB')
   get('packTabs').children[4].click()
   assert.equal(options().length,1)
   pick('带鱼')
   assert.equal(window.sim.fishing.bag.value,0)
   assert.equal(state.money,179)
   tap('KeyB');tap('KeyM')
   assert.ok(get('fishSale').disabled)
   tap('KeyM');tap('Digit2')
   assert.equal(state.gun,4)
   assert.ok(pack.vault.some(g=>g.value===61))
   const data=JSON.parse(store.get('jl.harbor.inventory'))
   assert.equal(data.money,179);assert.equal(data.bag.length,1);assert.equal(data.vault.length,2)
   const {budget}=await import('./journal.js')
   assert.equal(budget(world,state).other,0,'old coin total must not count as a loss')
   for(let n=0;n<17;n++)assert.ok(pack.land({name:'带鱼',id:'hairtail',price:20,grade:1,kg:.86}))
   const tea=world.doors.find(d=>d.name==='茶百道')
   move(-6.17,tea.z,-Math.PI/2);frame()
   tap('KeyE');frame()
   tap('KeyE');pick('茉莉奶茶')
   assert.match(get('lead').textContent,/背包已满/)
   assert.equal(state.money,179)
   assert.equal(state.journal.cash.shopping,0)
   assert.equal(pack.bag.length,18)
   tap('Escape');tap('KeyB');get('packActions').children[1].click()
   pick('战术步枪');tap('Escape')
   assert.equal(state.gun,4)
   assert.equal(pack.bag.length,18)
   tap('KeyB')
   assert.ok(!state.modal)
   console.log('Loaded inventory, equipment HUD, fish filter, storage isolation and wallet sync OK')
   return
 }
 if(process.argv.includes('--overnight11'))return (await import('./overnight11_check.mjs')).check({sim:window.sim,frame,tap,get,touchPress,clickListeners})
 if(process.argv.includes('--overnight10'))return (await import('./overnight10_check.mjs')).check({sim:window.sim,frame,tap,get,touchPress})
 if(process.argv.includes('--overnight9')){
   const {boxes}=JSON.parse(tag(file,'portTerrain'))
   return (await import('./overnight9_check.mjs')).overnight9({sim:window.sim,frame,tap,boxes})
 }
 if(process.argv.includes('--armory')){
   const {boxes}=JSON.parse(tag(file,'portTerrain'))
   const X=166+boxes[9][0],Z=83+boxes[9][2]
   const {pack}=state,{camera}=window.sim
   assert.ok(pack.has(1)&&!pack.has(2))
   tap('Digit3');assert.equal(state.gun,0)
   touchPress('Next');frame();assert.equal(state.gun,1)
   move(X-2.04,Z+1.62,0);frame()
   const y0=player.y
   const walk=(code,frames)=>{
     press(code)
     for(let i=0;i<frames;i++){
       frame(40)
       assert.ok(!world.wall(camera.position.x,camera.position.z,.05,camera.position.y),'camera in wall '+[i,code,player.x-X,player.z-Z])
       assert.equal(Math.abs(camera.rotation.z),0)
     }
     release(code)
     for(let i=0;i<8;i++)frame(40)
   }
   walk('KeyW',98)
   assert.ok(player.deck&&player.z-Z< -3.7&&Math.abs(player.y-y0-3.66)<.02,'at landing '+[player.x-X,player.y-y0,player.z-Z])
   tap('KeyK');tap('KeyF');assert.ok(!state.ride)
   walk('KeyD',39)
   walk('KeyS',15)
   assert.match(get('prompt').innerHTML,/武器库/)
   touchPress('KeyE')
   assert.ok(state.modal&&!get('sheet').hidden&&get('locker').children.length===7)
   get('options').firstChild.click()
   assert.equal(state.gun,0);assert.deepEqual(pack.bag.map(g=>g.kind),['ammo'])
   get('locker').firstChild.click();assert.ok(pack.has(2))
   get('packActions').children[1].click()
   get('locker').firstChild.click()
   assert.ok(pack.has(3)&&state.gun===3)
   tap('Escape');frame()
   assert.match(get('weapon').innerHTML,/霰弹枪/)
   tap('Digit2');assert.equal(state.gun,3)
   for(let i=0;i<4;i++)frame(50)
   touchPress('KeyB');pick('冲锋枪');frame();assert.equal(state.gun,2)
   tap('KeyB');get('packActions').children[1].click();pick('冲锋枪')
   assert.ok(pack.has(2))
   get('packActions').children[1].click()
   tap('KeyB');frame()
   assert.equal(state.gun,0);assert.ok(!pack.has(2))
   const saved=JSON.parse(store.get('jl.harbor.inventory'))
   assert.equal(saved.equipped,0);assert.deepEqual(saved.bag.map(g=>g.gun||g.ammo),['arrow',3])
   assert.ok(saved.vault.some(g=>g.gun===1))
   // Return from the actual interaction point without a developer warp.
   const sameSpot={x:player.x,z:player.z}
   assert.ok(!world.clear(player,sameSpot)&&!world.clear(sameSpot,player))
   walk('KeyW',17)
   assert.ok(player.z-Z< -3.87,'missed return landing '+[player.x-X,player.z-Z])
   walk('KeyA',Math.round((player.x-X+2.04)/(2.57*.04)))
   assert.ok(Math.abs(player.x-X+2.04)<.19,'off centre '+[player.x-X,player.z-Z])
   walk('KeyS',100)
   assert.ok(!player.deck&&player.z-Z>1.12&&Math.abs(player.y-y0)<.02)
   console.log('Round trip from living room, stair camera, mobile E and B, transfers, direct equip, discard confirmation, HUD and save OK')
   return
 }
 if(process.argv.includes('--audit9'))return (await import('./stage9_check.mjs')).checkRound2({sim:window.sim,frame,tap,get,events:clickListeners})
 if(process.argv.includes('--detail')){
   move(0,51,.16)
   const {camera}=window.sim
   for(const view of [0,1,2]){
     state.view=view;state.pitch=-.38;state.yaw=.62
     tap('KeyC');frame()
     assert.ok(state.portrait)
     state.pitch=1.32;state.yaw=-2.71
     tap('KeyC');frame()
     assert.deepEqual([state.view,state.pitch,state.yaw],[view,-.38,.62])
   }
   for(const code of ['KeyW','Aim','KeyV']){
     state.view=2;state.pitch=.21;state.yaw=.17
     tap('KeyC');frame()
     state.pitch=1.34;state.yaw=-2.6
     press(code);frame()
     assert.ok(!state.portrait,code)
     assert.deepEqual([state.view,state.pitch,state.yaw],code==='KeyV'?[0,.045,.17]:[2,.21,.17],code)
     release(code);frame()
   }
   state.gun=0
   press('Tab');tap('Digit2')
   assert.ok(!get('wheel').hidden)
   clickListeners.blur();release('Tab')
   assert.ok(get('wheel').hidden&&!state.gun)
   clickListeners.focus()
   const bike=world.vehicles.find(v=>!v.car&&v.model)
   move(bike.x-.88,bike.z,1.57)
   tap('KeyF');frame()
   assert.equal(state.ride,bike)
   for(let i=0;i<16;i++)frame(80)
   state.pitch=1.33;state.yaw=2.8;state.kick=.4;state.drawAt=state.time
   tap('KeyF');frame()
   assert.ok(!state.ride&&!state.aim&&!state.drawAt&&!state.kick)
   assert.equal(state.pitch,.045);assert.equal(state.yaw,bike.a)
   tap('KeyZ');frame()
   assert.ok(Math.abs(camera.rotation.z)<1e-7)
   state.meleeSwing=.3;state.reload=.4;state.inHand={kind:'tea'}
   tap('KeyM');get('reset').click();frame()
   assert.equal(state.pitch,.045);assert.equal(state.view,0)
   assert.ok(!state.inHand&&!state.reload&&!state.meleeSwing)
   const {sound}=window.sim
   const line=sound.line
   let pending
   sound.line=(id,p,start,end,valid)=>{pending={p,start,end,valid};return ()=>{}}
   const [site,seller]=[...world.vendors].find(([s,p])=>!s.closed&&!p.down&&!p.reaction&&!p.fear)
   social.store(site)
   assert.ok(pending.p===seller&&pending.valid())
   const cast=seller.cast
   seller.cast={...cast}
   assert.ok(!pending.valid())
   pending.end('missing')
   assert.ok(!social.speaking&&!social.bubble)
   seller.cast=cast
   social.store(site)
   assert.ok(pending.valid())
   seller.stun=.5
   assert.ok(!pending.valid())
   pending.start(2)
   assert.ok(!social.speaking&&!social.bubble)
   seller.stun=0
   social.store(site)
   site.closed=true
   assert.ok(!pending.valid())
   pending.end('missing')
   assert.ok(!social.speaking&&!social.bubble)
   site.closed=false
   const old=options()[0],initial=state.money
   social.store(site)
   old.click()
   assert.equal(state.money,initial)
   const fresh=options()[0]
   fresh.click()
   const paid=state.money
   assert.ok(paid<initial&&!state.modal)
   fresh.click()
   assert.equal(state.money,paid)
   assert.ok(!pending.valid(),'far-away seller after leaving the counter')
   pending.end('missing')
   assert.ok(!social.speaking&&!social.bubble)
   sound.line=line
   console.log('Portrait restore, focus loss, dismount, draw cancellation, recenter, reset and interrupted speech OK')
   return
 }
 if(process.argv.includes('--horizon')){
   const {camera,setWeather}=window.sim
   for(const mode of ['rain','fog','cloudy','drizzle','clear']){
     assert.equal(setWeather(mode),mode)
     frame(75)
   }
   state.pitch=1.35
   state.shock=.4
   state.down=3.9
   for(let i=0;i<54;i++)frame(80)
   assert.ok(!state.down&&!state.shock&&lastView.camera===camera)
   const bike=world.vehicles.find(v=>!v.car&&v.model)
   const [target,caller]=world.people
   // The default neighbour is just inside the 3 m panic radius.
   // Stand back in clear view, safely outside the scooter's path.
   caller.z=caller.home.z=target.z-3.65
   assert.ok(world.clear(caller,target)&&!world.blocked(caller.x,caller.z))
   move(0,50,0)
   Object.assign(bike,{x:player.x,z:player.z,a:0,steer:0,speed:9})
   state.ride=bike
   frame(80)
   assert.equal(target.mode,'fall')
   assert.ok(bike.speed>7&&state.heat>=1&&target.favor===-12)
   const witness=[...world.people,...world.extras].find(p=>p.mode==='call_police')
   assert.ok(witness)
   const reports=[],add=state.patrol.addHeat
   state.patrol.addHeat=(n,reason)=>{reports.push(reason);add(n,reason)}
   for(let i=0;i<18;i++)frame(80)
   assert.ok(player.z<target.z-2&&target.down&&Math.abs(target.reaction.impact.roll)>6)
   assert.ok(reports.includes('街坊目击报警'))
   tap('KeyF');frame()
   assert.ok(!state.ride)
   for(let i=0;i<40;i++)frame(80)
   assert.ok(!target.down&&!target.stun)
   const host=world.people.find(p=>p.gameOnly&&!p.offDuty)
   assert.ok(host)
   state.social.hit(host,true,8)
   assert.ok(host.down)
   tap('KeyM');get('reset').click();frame()
   assert.ok(!host.down&&!host.reaction&&!state.heat)
   console.log('Weather, shock, fall, recovery, scooter impact, witness call, dismount, host and camera reset OK')
   return
 }
 if(process.argv.includes('--surrender-interrupt')){
   // Release and press again before the next simulation frame. Test the
   // actual event handlers, real ray, sample bank and delayed decoder.
   const {sound}=window.sim,urls=[]
   const takes=voiceStage?new Map(Object.entries(JSON.parse(tag(file,'voices'))).map(([key,bytes])=>[bytes,key])):null
   let decode
   globalThis.fetch=async url=>{
     if(!url.includes('voice-surrender-'))return {ok:false}
     urls.push(url)
     return {ok:true,arrayBuffer:async()=>new ArrayBuffer(16)}
   }
   globalThis.AudioContext=class{constructor(){
     const ctx=audioNode()
     ctx.decodeAudioData=bytes=>new Promise(resolve=>{
       if(takes){
         const key=takes.get(Buffer.from(bytes).toString('base64'))
         if(!key?.includes('/voice-surrender-'))return resolve({duration:.1,length:2400,numberOfChannels:1})
         urls.push(key)
       }
       decode=resolve
     })
     return ctx
   }}
   const settle=()=>new Promise(done=>setImmediate(done))
   const aim=()=>get('stage').mousedown({button:2})
   const releaseAim=()=>clickListeners.mouseup({button:2})
   const advance=n=>{for(let i=0;i<n;i++)frame(70)}
   const target=world.people.find(p=>p.storyId==='chen')
   sound.wake()
   move(target.x+2.45,target.z,-Math.PI/2)
   tap('Digit2');tap('KeyV');state.pitch=.13
   advance(4)
   aim();advance(3);releaseAim()
   aim();advance(1);await settle()
   const prematurelyRequested=urls.length
   advance(3);await settle()
   assert.equal(target.mode,'cower')
   assert.deepEqual(urls,[voiceStage?target.cast.code+'/voice-surrender-12':'audio/voices/voice-surrender-12.mp3'])
   releaseAim()
   // Audio can resolve between input delivery and requestAnimationFrame.
   decode({duration:2.2,length:52800,numberOfChannels:1})
   await settle()
   const late=state.dialogue.bubble?.text
   console.log({prematurelyRequested,late})
   assert.equal(late,undefined)
   assert.equal(prematurelyRequested,0)
   advance(36)
   assert.ok(!target.reaction)
   aim();advance(5);await settle();frame(50)
   assert.equal(get('words').textContent,'我修表的，手可抖不得呀！')
   assert.ok(!get('speech').hidden)
   assert.equal(urls.length,1)
   console.log('Cancelled pending speech did not consume cooldown or first line. Cached next raise OK')
   return
 }
 const cast=process.argv.includes('--surrender-cast')
 if(cast||process.argv.includes('--surrender-audio')){
   const {sound}=window.sim,urls=[],decodedTakes=[]
   const takes=voiceStage?new Map(Object.entries(JSON.parse(tag(file,'voices'))).map(([key,bytes])=>[bytes,key])):null
   let playback
   function expectTake(p,id){
     if(!voiceStage)return assert.equal(urls.at(-1),'audio/voices/voice-surrender-'+id+'.mp3')
     const key=p.cast.code+'/voice-surrender-'+id
     assert.equal(decodedTakes.at(-1),key,'decoded '+decodedTakes.join(','))
     const s=state.dialogue.bubble
     assert.ok(s?.p===p&&s.clock&&s.clip===key)
     assert.equal(urls.length,0,'embedded voice should not fetch an MP3')
   }
   const {menuFor}=await import('./goods.js')
   globalThis.fetch=async url=>{
     if(!url.includes('voice-surrender-'))return {ok:false}
     urls.push(url)
     return {ok:true,arrayBuffer:async()=>new ArrayBuffer(16)}
   }
   globalThis.AudioContext=class{constructor(){
     const ctx=audioNode()
     playback=ctx
     ctx.decodeAudioData=async bytes=>{
       if(takes){
         const key=takes.get(Buffer.from(bytes).toString('base64'))
         if(key?.includes('/voice-surrender-'))decodedTakes.push(key)
       }
       return {duration:2.7,sampleRate:24000,length:64800,numberOfChannels:1,getChannelData:()=>new Float32Array(64800).fill(.15)}
     }
     return ctx
   }}
   sound.wake()
   tap('Digit2');tap('KeyV')
   const money=state.money
   if(cast){
     const {createDialogue}=await import('./dialogue.js')
     let roll=0
     state.dialogue.stop()
     state.dialogue=createDialogue(state,world,sound,{x:215,z:68},()=>roll)
     const aimAt=async(p,id,text)=>{
       // Stand in a clear lane, without moving the officer or the stroller.
       let point
       for(let j=0;j<16;j++){
         const yaw=(j+4)*Math.PI/8
         const x=p.x-1.8*Math.sin(yaw),z=p.z+1.8*Math.cos(yaw)
         if(world.blocked(x,z,.27)||!world.clear({x,z},p))continue
         if([...world.people,...world.extras].some(q=>q!==p&&!q.offDuty&&Math.hypot(x-q.x,z-q.z)<2.5))continue
         point=[x,z,yaw];break
       }
       assert.ok(point,'no aim position for '+p.name)
       move(...point)
       state.pitch=.21
       get('stage').mousedown({button:2})
       for(let i=0;i<5;i++)frame(70)
       await new Promise(resolve=>setImmediate(resolve))
       if(voiceStage)playback.currentTime+=.42
       frame(60)
       assert.equal(p.mode,'cower',p.name)
       expectTake(p,id)
       assert.equal(get('words').textContent,text)
       assert.ok(!get('speech').hidden&&get('responses').hidden)
       assert.equal(get('rapport').textContent,'')
       assert.equal(state.heatScore,0)
       assert.equal(state.money,money)
       clickListeners.mouseup({button:2})
       for(let i=0;i<40;i++){if(voiceStage)playback.currentTime+=.08;frame(80)}
       assert.ok(!p.reaction)
       console.log(p.name,p.i,id,text,'matched, no heat or payment, recovered')
     }
     advanceSky(13*3600/24)
     move(160,90,0);frame(70)
     const six=world.extras.find(p=>p.job==='pier'&&p.name==='游客'&&p.i===6)
     assert.ok(six.post&&state.climate.sky.hour>=6&&state.climate.sky.hour<19)
     await aimAt(six,'20','求你别开枪！我就是来吃小吃的！')
     roll=.99
     const officer=world.extras.find(p=>p.job==='patrol')
     await aimAt(officer,'19','大伙儿让一让！把枪收了。')
     assert.equal(voiceStage?decodedTakes.length:urls.length,2)
     return
   }
   let radio=false
   get('speech').classList.toggle=(key,on)=>{if(key==='radio')radio=on}
   for(const [match,id,text] of [[/煎饼|加蛋手抓饼/,'04','别吓我！加俩蛋算我的！'],[/冰粉/,'05','冰粉我请！碗要还啊……']]){
     // The counter itself blocks a shot from the aisle. Find an open
     // side with space to stand, using the same walls and actors as play.
     const cooks=world.people.filter(p=>p.job==='cook'&&p.stall&&!p.stall.closed&&
       menuFor(p.stall).some(g=>match.test(g.name)))
     let p
     approach:for(const q of cooks)for(const r of [1.35,1.05,.85,1.8,2.2]){
       for(let i=0;i<32;i++){
         const yaw=i*Math.PI/16,x=q.x-r*Math.sin(yaw),z=q.z+r*Math.cos(yaw)
         if(world.blocked(x,z,.3)||!world.clear({x,z},q))continue
         if(world.people.some(b=>b!==q&&!b.offDuty&&Math.hypot(b.x-x,b.z-z)<r+.75))continue
         p=q
         move(x,z,yaw)
         state.pitch=Math.atan2(.37,r)
         break approach
       }
     }
     assert.ok(p,'no open, visible seller for '+id+' among '+cooks.map(q=>q.stall.name))
     get('stage').mousedown({button:2})
     for(let i=0;i<5;i++)frame(70)
     assert.equal(p.mode,'cower',p.stall.name)
     assert.equal(state.dialogue.bubble,null)
     await new Promise(resolve=>setImmediate(resolve))
     if(voiceStage)playback.currentTime+=.42
     frame(70)
     expectTake(p,id)
     const s=state.dialogue.bubble
     const length=2.7/(voiceStage?p.cast.pitch:1)
     assert.ok(s&&s.p===p&&Math.abs(s.end-s.start-length-.2)<1e-6,'caption '+(s.end-s.start)+' expected '+(length+.2))
     assert.equal(get('words').textContent,text)
     assert.ok(!get('speech').hidden&&!radio)
     const pitch=state.pitch
     for(const tilt of [1.32,-1.32]){
       state.pitch=tilt
       frame(70)
       assert.ok(!get('speech').hidden&&radio,'vertical offscreen subtitle, pitch '+tilt)
     }
     state.pitch=pitch
     state.yaw+=Math.PI
     frame(70)
     assert.ok(!get('speech').hidden&&radio)
     assert.equal(get('words').textContent,text)
     clickListeners.mouseup({button:2})
     for(let i=0;i<40;i++){if(voiceStage)playback.currentTime+=.08;frame(80)}
     assert.ok(!p.reaction&&state.dialogue.bubble!==s)
     assert.equal(state.money,money)
     assert.equal(state.heatScore,0)
     console.log('Real stall',p.stall.name,id,'simulated '+length.toFixed(3)+' s clip, 0.2 s caption tail, offscreen and recovery OK')
   }
   assert.equal(voiceStage?decodedTakes.length:urls.length,2)
   return
 }
 if(process.argv.includes('--surrender')){
   const {sound}=window.sim,urls=[],decoded=[]
   if(voiceStage){
     // Keep the missing-audio scenario. Capture the actual cast recording
     // before simulating a decode failure instead of requiring a network URL.
     const clips=JSON.parse(tag(file,'voices'))
     globalThis.AudioContext=class{constructor(){
       const ctx=audioNode(),decode=ctx.decodeAudioData
       ctx.decodeAudioData=async bytes=>{
         const raw=Buffer.from(bytes).toString('base64')
         const id=Object.keys(clips).find(k=>k.endsWith('/voice-surrender-12')&&clips[k]===raw)
         if(id){decoded.push(id);throw Error('test: unavailable recording')}
         return decode(bytes)
       }
       return ctx
     }}
   }
   globalThis.fetch=async url=>{
     if(url.startsWith('audio/voices/'))urls.push(url)
     return {ok:false}
   }
   sound.wake()
   const target=world.people.find(p=>p.storyId==='chen')
   move(target.x+2.45,target.z,-Math.PI/2)
   tap('Digit2');tap('KeyV')
   state.pitch=.13
   for(let i=0;i<6;i++)frame(70)
   assert.ok(!target.reaction)
   get('stage').mousedown({button:2})
   frame(70);frame(70);frame(70)
   assert.equal(target.mode,'cower')
   assert.ok(!urls.some(url=>url.includes('surrender'))&&!decoded.length)
   frame(70)
   await new Promise(resolve=>setImmediate(resolve))
   frame(70)
   if(voiceStage){
     assert.deepEqual(decoded,[target.cast.code+'/voice-surrender-12'])
     assert.deepEqual(urls,[])
   }else assert.deepEqual(urls.filter(url=>url.includes('surrender')),['audio/voices/voice-surrender-12.mp3'])
   assert.equal(get('speech').hidden,false)
   assert.equal(get('speechName').textContent,'老陈')
   assert.equal(get('words').textContent,'我修表的，手可抖不得呀！')
   assert.equal(get('rapport').textContent,'')
   assert.ok(get('responses').hidden&&get('pushBack').hidden)
   assert.equal(state.heatScore,0)
   clickListeners.mouseup({button:2})
   for(let i=0;i<11;i++)frame(70)
   assert.equal(target.mode,'duck')
   assert.equal(get('speech').hidden,false)
   for(let i=0;i<26;i++)frame(70)
   assert.ok(!target.reaction&&!state.heatScore&&get('speech').hidden)
   console.log('Real aim on Chen, lazy 12 missing, synced clean bubble, cover and recovery without heat OK')
   return
 }
 if(process.argv.includes('--dialogue')){
   const {sound}=window.sim
   const {lines,createDialogue}=await import('./dialogue.js')
   const {startle}=await import('./reactions.js')
   const urls=[],decoded=[],clips=voiceStage?JSON.parse(tag(file,'voices')):null
   globalThis.fetch=async url=>{
     if(!url.startsWith('audio/voices/'))return {ok:false}
     urls.push(url)
     return {ok:true,arrayBuffer:async()=>new ArrayBuffer(16)}
   }
   let playback
   globalThis.AudioContext=class{constructor(){
     const ctx=playback=audioNode()
     ctx.decodeAudioData=async bytes=>{
       if(clips)decoded.push(Buffer.from(bytes).toString('base64'))
       return {duration:3,length:72000,numberOfChannels:1}
     }
     return ctx
   }}
   const voice=get('voiceToggle'),level=get('voiceLevel')
   level.value='37';level.oninput()
   assert.equal(get('voiceValue').textContent,'37%')
   assert.equal(store.get('jl.voiceLevel'),'37')
   move(202,76,0);for(let i=0;i<5;i++)frame(80)
   voice.click()
   assert.equal(store.get('jl.voice'),'off')
   assert.equal(voice['aria-pressed'],'false')
   sound.wake()
   move(215,68,0)
   for(let i=0;i<6;i++)frame(80)
   assert.equal(get('speech').hidden,false)
   assert.equal(get('speechName').textContent,'你')
   const homeText=get('words').textContent
   const {recordings}=await import('./voiceLibrary.js')
   const homeClip=state.dialogue.bubble?.clip
   assert.equal(homeText,homeClip==='M/voice-home-01'?recordings['home-01'][2]:lines['home-01'])
   assert.deepEqual(urls,[],'disabled speech loads no voice files')
   if(clips)assert.ok(!decoded.some(x=>Object.values(clips).includes(x)))
   voice.click()
   assert.equal(store.get('jl.voice'),'on')
   assert.equal(get('voiceValue').textContent,'37%')
   // Step outside the house without already triggering the grill or a
   // greeting and caching its file before the controlled encounter.
   move(202,76,0)
   for(let i=0;i<6;i++)frame(80)
   assert.notEqual(get('speech').hidden?null:get('words').textContent,homeText)
   console.log('Saved dialogue switch and level, actual home entry, text fallback and departure OK')
   // Forcing a zero draw also forces every passing customer to greet.
   // Limit this scripted voice check to the specified real speaker.
   // Keep the simulation, occlusion tests, audio graph and NPCs intact.
   const resetVoice=(people=[],extras=[])=>{
     state.dialogue.stop()
     const speakers=Object.create(world)
     speakers.people=people
     speakers.extras=extras
     state.dialogue=createDialogue(state,speakers,sound,{x:215,z:68},()=>0)
   }
   const checkLine=async (id,speaker,legacy=false)=>{
     await new Promise(resolve=>setImmediate(resolve))
     // Let a queued source reach its scheduled start on the simulated audio clock.
     playback.currentTime+=.42
     frame(60)
     if(clips){
       const key=state.dialogue.bubble?.clip
       assert.equal(key,speaker.cast.code+'/'+(legacy?'':'voice-')+id)
       assert.equal(state.dialogue.bubble.p,speaker)
       assert.ok(clips[key]&&decoded.includes(clips[key]),'missing embedded take '+key)
       assert.deepEqual(urls,[])
     }else assert.equal(urls.at(-1),'audio/voices/'+id+'.mp3')
     assert.equal(get('speech').hidden,false)
     const words=get('words').textContent
     if(clips&&!legacy)assert.equal(words,recordings[id][2])
     else assert.ok(words.includes(lines[id]),words)
   }
   const approach=(x,z)=>{move(x,z,0);for(let i=0;i<4;i++)frame(70)}
   const grill=[...world.vendors.keys()].find(s=>s.name.includes('香辣烧烤'))
   const cook=world.people.find(p=>p.job==='cook'&&p.stall===grill)
   assert.ok(cook&&!grill.closed&&!cook.offDuty)
   resetVoice([cook])
   approach(160,90)
   approach(Math.sign(grill.x)*1.25,grill.z)
   await checkLine('hawking-01',cook)
   resetVoice()
   advanceSky(13*3600/24)
   approach(160,90)
   const traveler=i=>world.extras.find(p=>p.job==='pier'&&p.name==='游客'&&p.i===i)
   const six=traveler(6),four=traveler(4)
   resetVoice([],[six])
   approach(180,91)
   approach(six.x-1.3,six.z)
   await checkLine('english-01',six)
   assert.match(get('words').textContent,/夜市在哪/)
   resetVoice([],[four])
   approach(four.x,four.z-1)
   // Test just the speakers selected by resetVoice, then the populated
   // quay. An actual police report deliberately suppresses tourist chatter.
   startle({people:[],extras:[four],clear:world.clear},state,player,null,true)
   await checkLine('english-03',four,true)
   assert.match(get('words').textContent,/没看路/)
   resetVoice(world.people,world.extras)
   startle(world,state,player,null,true)
   assert.ok(world.people.some(q=>q.trip&&q.reaction?.kind==='call_police'))
   assert.ok(state.nextReport>state.time)
   console.log('Staffed grill, two pier visitors, translated speech bubbles and lazy voice decoding OK')
   return
 }
 if(process.argv.includes('--audio-review')){
   const {sound}=window.sim
   const {stallBlocked,stallKind}=await import('./audioScene.js')
   assert.deepEqual([world.doors.length,world.stalls.length,world.vendors.size],[61,75,58])
   const counters=world.stalls.filter(s=>/炒|烤|煎|铁板|炭火|串|锅|炸|卤/.test(s.name))
   assert.equal(counters.length,34)
   for(const s of counters){
     const front={x:Math.sign(s.x)*1.25,z:s.z}
     assert.equal(stallBlocked(world,front,s),false,s.name)
   }
   assert.ok(counters.filter(s=>/面包/.test(s.name)).every(s=>!stallKind(s.name)))
   sound.wake()
   const stats=()=>sound.getSpatialStats()
   for(const [x,z,zone] of [[0,5,'market'],[34,62,'grove'],[40,90,'coast'],[168,93,'coast'],[170,41,'hill'],[141,68,'warehouse'],[215,68,'home']]){
     move(x,z,0)
     frame(65)
     assert.equal(stats().area.zone,zone)
   }
   assert.equal(get('bgm').textContent,'氛围音乐 · 开')
   tap('KeyM')
   get('bgm').click()
   assert.equal(store.get('jl.bgm'),'off')
   assert.equal(state.muted,false)
   get('resume').click()
   frame()
   assert.deepEqual(stats().bgm,[])
   tap('KeyM')
   get('bgm').click()
   assert.equal(store.get('jl.bgm'),'on')
   get('resume').click()
   frame()
   console.log('61 doors, 75 stalls, 58 vendors, 34 counter sight lines, geographic zones and saved BGM toggle OK')
   return
 }
 if(process.argv.includes('--price-only')){
   const {fishing}=window.sim
   const bag=fishing.bag
   assert.deepEqual([bag.seen,bag.filled,bag.gold,bag.best],[1,1,1,0])
   const rows=get('species').children
   assert.match(rows[1].textContent,/黑鲷.*重量待收录/)
   assert.match(rows[1].firstChild.textContent,/金星 ¥36/)
   assert.match(rows[2].textContent,/未发现/)
   tap('KeyM');tap('KeyM')
   assert.equal(get('species').children[1],rows[1])
   state.climate.select('rain');advanceSky(5)
   tap('KeyM');assert.match(get('fishHint').textContent,/雨中/)
   assert.notEqual(get('species').children[1],rows[1])
   assert.equal(store.has('jl.angler.records.v1'),false)
   console.log('Price-only old book, unchanged markup reuse, weather refresh without weight writes OK')
   return
 }
 if(process.argv.includes('--journal')){
   const j=state.journal,old=state.money
   const pages=get('pages').children,entries=get('entries')
   const page=i=>pages[i].click()
   assert.equal(j.models.length,13)
   tap('KeyF')
   if(state.ride){assert.ok(j.rides.has('电动车'));tap('KeyF')}
   for(const z of [42,-48.45,-177]){
     move(0,z,0);frame(80);frame(80)
   }
   assert.equal(j.prints.size,3)
   tap('KeyK');frame();assert.ok(state.ride?.skate)
   tap('Space');assert.ok(j.hidden.has(0)&&j.rides.has('滑板'))
   for(let i=0;i<17;i++)frame(75)
   tap('KeyK');assert.ok(!state.ride)
   tap('KeyM')
   assert.equal(pages.length,4)
   assert.match(get('journalName').textContent,/4\/12/)
   assert.equal(entries.children.length,0,'closed journal did unnecessary layout work')
   get('journal').open=true;get('journal').ontoggle()
   assert.equal(entries.firstChild.children.length,12)
   entries.firstChild.children[9].click()
   assert.match(entries.children[1].firstChild.textContent,/下雨/)
   page(2)
   assert.equal(entries.children.filter(x=>x.disabled===true).length,14)
   entries.children[1].click()
   assert.equal(get('ticketTitle').textContent,'初游剑邑')
   page(1)
   const car=entries.children.find(e=>e.textContent.includes('流火'))
   car.click();frame()
   assert.match(get('waypoint').textContent,/流火/)
   assert.equal(state.money,old)
   const tea=world.doors.find(d=>d.name==='茶百道')
   move(-6.17,tea.z,-Math.PI/2);frame()
   tap('KeyE');frame();assert.ok(j.shops.has(tea))
   tap('KeyE');pick('茉莉奶茶');frame()
   assert.equal(state.money,old-9)
   assert.equal(j.cash.shopping,9);assert.equal(state.tasted.size,0)
   tap('KeyX');frame();tap('KeyM');page(3)
   assert.match(entries.firstChild.textContent,/余额 ¥99/)
   assert.equal(entries.children.filter(e=>/¥.*↗/.test(e.textContent)).length,5)
   assert.equal(get('ticketTitle').textContent,'初游剑邑')
   get('reset').click();frame()
   assert.equal(j.prints.size,3)
   assert.equal(j.cash.shopping,9)
   tap('KeyM');page(2);entries.children[1].click()
   assert.equal(get('ticketTitle').textContent,'漫游纪念票')
   assert.equal(state.money,old-9)
   page(0);entries.firstChild.children[10].click()
   entries.children[1].children[1].click();frame()
   assert.match(get('waypoint').textContent,/街边餐桌/)
   const {tableStop}=await import('./journal.js')
   const [,z,x]=tableStop(world,player)
   move(x,z,Math.PI/2);frame()
   tap('KeyE');frame();assert.ok(state.seat)
   tap('KeyB');pick('茉莉奶茶');frame()
   assert.ok(j.hidden.has(2))
   assert.equal(state.money,old-9)
   tap('KeyE');frame()
   move(228,82.5,Math.PI);frame()
   tap('KeyM')
   const map=get('places').children
   assert.ok(map.some(b=>b.innerHTML?.includes('防波堤入口')))
   map.find(b=>b.innerHTML?.includes('灯塔防波堤')).click();frame()
   assert.match(get('waypoint').textContent,/灯塔防波堤.*4[45] m/)
   move(228,127,Math.PI);frame(80);frame(80)
   assert.ok(j.prints.has(7))
   assert.equal(get('waypoint').textContent,'')
   console.log('Journal stamps, plaza jump, title switch, vehicle pin, real door purchase, budget and reset OK')
   return
 }
 if(process.argv.includes('--shift')){
   const at=hour=>{advanceSky(((hour-state.climate.sky.hour+24)%24)*3600/24);frame()}
   for(const [name,open,close] of [['hai',7,23],['dou',16,22]]){
     const p=state.hosts.find(q=>q.storyDef.id===name)
     move(p.home.x+1.1,p.home.z,-Math.PI/2)
     at(close-.1)
     assert.ok(!p.offDuty&&p.storyRing.visible)
     state.contacts.traffic(p,1)
     frame()
     assert.ok(state.dispute?.p===p)
     at(close+.01)
     assert.ok(!p.offDuty&&!p.storyRing.visible&&state.dispute?.p===p)
     assert.ok(!get('prompt').innerHTML.includes(p.game.title))
     tap('KeyQ');frame()
     assert.ok(!state.dispute&&!p.offDuty&&p.talking>0)
     for(let j=0;j<35;j++)frame(90)
     assert.ok(p.offDuty&&!p.actor.root.visible)
     at(open+.01)
     assert.ok(!p.offDuty&&p.storyRing.visible)
     tap('KeyE')
     if(!social.playing)pick('小游戏')
     assert.ok(social.playing)
     tap('Escape');frame()
     console.log(p.storyDef.name,'closing incident, apology, departure, reopening and play OK')
   }
   const posts=world.people.filter(p=>p.site)
   assert.equal(posts.length,101)
   for(const hour of [3,6,12,20]){
     at(hour+.05)
     for(let i=0;i<50;i++)frame(90)
     assert.ok(posts.every(p=>!!p.offDuty===p.site.closed))
     assert.ok(posts.every(p=>!p.offDuty||!p.actor.root.visible&&!p.shadow.visible))
     console.log('on duty',hour,...['cook','buy','shop'].map(job=>posts.filter(p=>p.job===job&&!p.offDuty).length))
   }
   return
 }
 if(process.argv.includes('--review8'))return (await import('../../checks/ultimate8-review/play.mjs')).review({sim:window.sim,frame,get,tap,pick,options,touchPress})
 if(process.argv.includes('--welcome'))return (await import('../../checks/ultimate8/welcome.mjs')).review({sim:window.sim,frame,get,tap,pick,options,clickListeners,touchPress})
 if(process.argv.includes('--transition'))return (await import('../../checks/ultimate7-audit/probe-input.mjs')).review({sim:window.sim,frame,get,tap,clickListeners,touch,strict:!process.argv.includes('--before')})
 if(process.argv.includes('--experience')){
   const stage=get('stage'),pad=get('pad'),extra=get('extraTouch')
   const point=(pointerId,clientX,clientY=120)=>({pointerType:'touch',pointerId,clientX,clientY})
   const y=state.yaw
   stage.pointerdown(point(11,120))
   stage.pointerdown(point(12,210))
   clickListeners.pointermove(point(12,230))
   assert.equal(state.yaw,y)
   clickListeners.pointermove(point(11,140))
   assert.ok(Math.abs(state.yaw-y-.12)<1e-6)
   stage.lostpointercapture(point(11,140))
   clickListeners.pointermove(point(11,121))
   assert.ok(Math.abs(state.yaw-y-.12)<1e-6)
   pad.onpointerdown(point(3,160,8))
   pad.onpointercancel(point(4,160,8))
   assert.ok(get('stick').style.transform)
   pad.onlostpointercapture(point(3,160,8))
   assert.equal(get('stick').style.transform,'')
   tap('KeyY')
   assert.equal(state.gun,9);assert.ok(!state.fishing);assert.match(get('toast').textContent,/蓄力/)
   tap('KeyK');frame()
   assert.ok(state.ride?.skate)
   assert.match(get('toast').textContent,/摇杆蹬地/)
   tap('KeyK');frame()
   assert.ok(!state.ride)
   const tea=world.doors.find(d=>d.name==='茶百道')
   move(-6.17,tea.z,-Math.PI/2);frame()
   assert.match(get('prompt').innerHTML,/<kbd>互动<\/kbd>.*茶百道/)
   const interact=touch.findLast(b=>b.dataset.key==='KeyE')
   interact.onpointerdown(point(5,100))
   interact.onpointerup(point(5,100));frame()
   assert.equal(state.inside?.name,'茶百道')
   assert.equal(get('secondary').textContent,'出门')
   assert.match(get('prompt').innerHTML,/出门/)
   const leave=get('secondary')
   leave.onpointerdown(point(6,100));frame()
   assert.ok(!state.inside)
   move(40,76,0);frame()
   assert.equal(extra.dataset.key,'KeyP')
   // The held F button was relabelled from 出门 to 上车. Ignore a second finger.
   leave.onpointerdown(point(7,100));leave.onpointercancel(point(7,100));frame()
   assert.doesNotMatch(get('toast').textContent,/靠近车辆/)
   assert.doesNotMatch(get('waypoint').textContent,/丰城港/)
   leave.onlostpointercapture(point(6,100))
   extra.onpointerdown(point(8,100));extra.onpointerup(point(8,100));frame()
   assert.match(get('waypoint').textContent,/丰城港/)
   console.log('Touch drag ownership, lost capture, pad cancellation, enter/leave tea shop, held action remap and coast guide OK')
   return
 }
 if(process.argv.includes('--guidance'))return (await import('./guidance_check.mjs')).review({sim:window.sim,frame,get,tap,pick,options,clickListeners})
 if(profiling&&process.argv.includes('--sound'))window.sim.sound.wake()
 if(profiling&&process.argv.includes('--stream-route'))return (await import('./stream_route.mjs')).profile(window.sim,frame,lastView.scene)
 if(profiling&&process.argv.includes('--corner-drive'))return (await import('./corner_check.mjs')).verifyDrive(window.sim,frame,lastView.scene)
 if(profiling&&process.argv.includes("--bend"))return (await import("../../checks/bend/route.mjs")).profile(window.sim,frame,lastView.scene,draws)
 if(profiling)return (await import('../../checks/ultimate6/profile.mjs')).profile({sim:window.sim,frame,get,tap,draws})
 if(process.argv.includes('--leisure')){
   const {camera,hero,sound}=window.sim
   const {boxes}=JSON.parse(tag(file,'portTerrain'))
   const X=166+boxes[9][0],Z=83+boxes[9][2],p=player
   const house=hero.root.parent.getObjectByName('恶搞之家')
   const seat=(x,z)=>{move(X+x,Z+z,0);frame();assert.ok(!world.blocked(p.x,p.z))}
   const click=tv=>get('tvHud').onclick({target:{closest:()=>({dataset:{tv}})}})
   const tone=[]
   sound.note=(...args)=>tone.push(args)
   const step=n=>{for(let i=0;i<n;i++)frame(50)}
   const hand=side=>hero.skin.model.getObjectByName('Bip01_'+side+'_Hand').getWorldPosition(p.clone()).sub(p)
   function checkVisible(){
     assert.ok(hero.root.visible&&!state.watching.power)
     assert.ok(!world.wall(camera.position.x,camera.position.z,.09,camera.position.y))
     assert.ok(Math.abs(camera.rotation.z)<1e-4)
     for(const point of [hero.skin.model.getObjectByName('Bip01_Head').getWorldPosition(p.clone()),
         p.clone().add(hand('L')),p.clone().add(hand('R'))]){
       const ray=point.clone().sub(camera.position)
       assert.equal(new Raycaster(camera.position,ray.clone().normalize(),0,ray.length()-.05).intersectObject(house.children[1]).length,0)
       const ndc=point.project(camera)
       assert.ok(Math.abs(ndc.x)<.92&&Math.abs(ndc.y)<.94&&ndc.z<1,'framing '+ndc.toArray())
     }
   }
   function stood(){
     step(20)
     assert.ok(!state.watching&&get('tvHud').hidden&&state.gun===gun&&hero.root.visible)
     assert.ok(!world.blocked(p.x,p.z))
     assert.ok(house.children.slice(6).every(m=>!m.visible))
   }
   assert.equal(state.checkpoint,'home')
   assert.ok(!world.blocked(p.x,p.z))
   const dir=camera.getWorldDirection(p.clone())
   assert.ok(dir.x<-.94&&Math.abs(camera.rotation.z)<.001)
   seat(-3.08,1.62)
   assert.match(get('prompt').innerHTML,/坐下泡茶/)
   tap('Digit2');frame()
   assert.equal(state.gun,1)
   const gun=state.gun
   state.hp=65
   touchPress('KeyE');release('KeyE');step(2)
   assert.ok(state.watching.phase==='approach')
   click('KeyE');stood()
   assert.equal(state.hp,65)
   tap('KeyE')
   for(let i=0;i<130&&state.watching.phase!=='seated';i++)step(1)
   assert.equal(state.watching.activity,'tea')
   step(48)
   checkVisible()
   const a=state.watching.leisure
   assert.equal(a.stage,2)
   assert.match(get('homeCaption').textContent,/七分/)
   assert.ok(a.tilt>.7&&house.children[6].visible)
   assert.ok(hand('R').y>1&&hand('R').z<-.38)
   step(53)
   checkVisible()
   assert.ok(hand('L').y>1.14&&hand('L').z<-.15)
   step(32)
   assert.equal(state.hp,77)
   assert.ok(state.buffs.warmth>26&&tone.length>=9)
   const pours=tone.filter(a=>a[6]?.family==='leisure')
   assert.ok(pours.length>=9&&pours.some(a=>a[2]>1))
   assert.equal(get('homeAction').disabled,false)
   click('Space');step(44)
   assert.equal(get('homeAction').disabled,true)
   assert.equal(a.stage,2)
   tap('KeyE');stood()
   assert.equal(state.hp,79,'two warmth ticks, no reward for interrupted refill')
   seat(-5.98,-.072)
   assert.match(get('prompt').innerHTML,/书架取书/)
   tap('KeyE');step(13)
   assert.ok(state.watching.take>.4&&house.children[7].visible)
   const grab=hand('L')
   assert.ok(grab.y>1.27&&grab.z<-.25,'reach shelf '+grab.toArray())
   for(let i=0;i<139&&state.watching.phase!=='seated';i++)step(1)
   step(20)
   assert.equal(state.watching.activity,'book')
   checkVisible()
   const text=get('homeCaption').textContent
   assert.match(text,/码头的猫/)
   const count=tone.length
   click('Space');step(9)
   assert.equal(get('homeAction').disabled,true)
   assert.ok(state.watching.leisure.flip>.35&&hand('R').x<.05)
   step(13)
   assert.notEqual(get('homeCaption').textContent,text)
   assert.ok(tone.length>count)
   click('KeyE');stood()
   tap('KeyE');step(32)
   assert.ok(state.watching.power&&!state.watching.activity)
   checkLounge()
   assert.ok(Math.abs(camera.position.x-X+4.63)<.002)
   tap('KeyE');stood()
   const pos=p.clone()
   press('KeyW');step(6);release('KeyW')
   assert.ok(p.distanceTo(pos)>.06)
   console.log('Home start, touch/keyboard, shelf reach, pour, sip, steam, sound, page turn, camera, exit and weapon recovery OK')
   return
 }
 if(returning||process.argv.includes('--home')){
   const {hero,camera,setWeather}=window.sim
   const {boxes}=JSON.parse(tag(file,'portTerrain'))
   const X=166+boxes[9][0],Z=83+boxes[9][2]
   const at=(x,z)=>{move(X+x,Z+z,0);frame();assert.ok(!world.wall(player.x,player.z),'blocked '+x+','+z)}
   function bedside(){
     assert.equal(state.checkpoint,'home')
     assert.ok(Math.abs(player.x-X-2.79)<1e-4&&Math.abs(player.z-Z+2.86)<1e-4)
     assert.equal(state.hp,100)
     assert.ok(!world.wall(player.x,player.z))
   }
   assert.ok(Math.abs(player.x-X+1.69)<.01&&Math.abs(player.z-Z-1.45)<.01)
   assert.ok(Math.abs(state.yaw+1.48)<.01&&Math.abs(state.pitch-.138)<.01)
   if(returning){
     assert.equal(state.checkpoint,'home')
     assert.ok(!world.blocked(player.x,player.z))
     tap('KeyM');get('reset').click();frame()
     assert.equal(player.z,50)
     console.log('Saved morning boot, living room and original arch reset OK')
     return
   }
   const sprint=state.sprint
   for(const [x,z,ceiling] of [[0,4.86,4.2],[0,-4.93,4.2],[3.65,-1.90,4.695],[0,0,6]]){
     at(x,z)
     state.sprint=1.1
     let high=-10
     tap('Space')
     for(let i=0;i<25;i++){
       frame(40)
       const m=hero.skin.meshes.m024_head
       const q=player.clone()
       for(let k=0;k<m.geometry.attributes.position.count;k++)
          high=Math.max(high,m.getVertexPosition(k,q).applyMatrix4(m.matrixWorld).y)
     }
     assert.ok(high<ceiling-.04&&high>(z===0?4.65:3.95),'jump clearance '+x+','+z+' '+high)
   }
   state.sprint=sprint
   move(144,108,0);frame()
   tap('KeyM');get('toHome').click();frame()
   for(let j=0;j<40&&get('waypoint').textContent.includes('查找');j++)frame()
   assert.match(get('waypoint').textContent,/回家.*恶搞之家/)
   at(2.25,5.53)
   assert.match(get('waypoint').textContent,/回家/)
   move(-.43,50,0);frame()
   tap('KeyM');get('toHome').click();frame()
   assert.match(get('waypoint').textContent,/回家/)
   at(0,7);press('KeyW')
   for(let j=0;j<14;j++)frame(80)
   release('KeyW')
   assert.equal(get('waypoint').textContent,'')
   assert.match(get('prompt').innerHTML,/关闭室内灯/)
   touchPress('KeyE');release('KeyE');frame()
   assert.match(get('prompt').innerHTML,/打开室内灯/)
   tap('KeyE')
   at(-4.45,2.6)
   assert.match(get('prompt').innerHTML,/坐到沙发看电视/)
   touchPress('KeyE');release('KeyE')
   for(let j=0;j<16;j++)frame(80)
   assert.equal(state.watching.phase,'seated')
   checkLounge()
   assert.ok(state.watching.power&&!get('tvHud').hidden)
   assert.ok(Math.abs(player.z-Z-3.226)<.01)
   tap('ArrowLeft');assert.equal(get('tvName').textContent,'电影台')
   tap('Digit2');assert.equal(get('tvName').textContent,'市井剧台')
   tap('ArrowUp');assert.equal(get('tvValue').textContent,60)
   tap('Space');assert.ok(!state.watching.power)
   tap('Space');assert.ok(state.watching.power)
   tap('KeyE')
   for(let j=0;j<13;j++)frame(80)
   assert.ok(!state.watching&&get('tvHud').hidden&&!world.blocked(player.x,player.z))
   state.hp=33
   const useStation=(x,z,name,seconds)=>{
     at(x,z);tap('KeyE')
     for(let i=0;i<60&&state.watching?.phase!=='seated';i++)frame(50)
     assert.equal(state.watching?.phase,'seated',name)
     for(let i=0;i<seconds*20;i++)frame(50)
     assert.match(get('homeTitle').textContent,name)
     tap('KeyE')
     for(let i=0;i<20;i++)frame(50)
     assert.ok(!state.watching&&!world.blocked(player.x,player.z))
   }
   useStation(5.3,1.94,/海鲜面/,2);assert.equal(state.hp,58)
   useStation(-5.95,-2.94,/淋浴/,5.3);assert.equal(state.hp,73)
   useStation(-2.67,-3.2,/航海手记/,1)
   setWeather('rain');state.climate.lock(true)
   const mattressY=player.y-.012
   at(4.36,-1.69);tap('Digit2');frame();assert.equal(state.gun,1)
   assert.match(get('prompt').innerHTML,/睡到次日/)
   const gun=state.gun
   tap('KeyE')
   assert.ok(state.sleep)
   for(const key of ['KeyM','Fire','KeyK','KeyF','KeyY','Tab','Space','KeyE','KeyW'])tap(key)
   for(let j=0;j<28;j++)frame(80)
   assert.equal(state.sleep.lie,1)
   assert.ok(hero.root.visible&&!state.ride&&!state.fishing)
   const bone=name=>{
     const q=hero.skin.model.getObjectByName('Bip01_'+name).getWorldPosition(player.clone())
     return [q.x-X,q.y-mattressY,q.z-Z]
   }
   const points=['Head','Pelvis','L_Foot','R_Foot','R_Hand','L_Calf'].map(bone)
   console.log('Bed coordinates',points.map(a=>a.map(x=>x.toFixed(2)).join(',')).join(' / '))
   const [head,pelvis,heel]=points
   assert.ok(heel[2]-head[2]>1.25&&head[2]<pelvis[2])
   assert.ok(points.every(([x,y,z])=>x>3.39&&x<5.35&&y>.52&&y<1.08&&z>-4.54&&z<-2.2))
   assert.ok(camera.position.y>player.y+2.5)
   for(let j=0;j<10;j++)frame(80)
   assert.equal(+get('sleepShade').style.opacity,1)
   assert.equal(store.has('jl.harbor.home.v1'),false)
   for(let j=0;j<3;j++)frame(80)
   assert.equal(+get('sleepShade').style.opacity,1)
   bedside()
   assert.equal(store.get('jl.harbor.home.v1'),'05')
   for(let j=0;j<11;j++)frame(80)
   assert.ok(!state.sleep&&get('sleepShade').hidden)
   assert.match(get('clock').textContent,/^06:00.*大雨/)
   assert.equal(state.gun,gun)
   assert.ok(bone('Head')[1]>1.4,'returned to standing pose')
   assert.match(frame(60000),/^06:24/)
   console.log('M navigation, touch lights, TV, food, shower, reading, skeleton, sleep, rain lock, save and 24x clock OK')
   return
 }
 if(process.argv.includes('--angling')){
   const {fishing,sound}=window.sim
   const reel=get('reelTouch'),exit=get('secondary')
   const push=button=>button.onpointerdown({pointerId:4})
   const lift=button=>{
     button.onpointerup?.({pointerId:4})
     button.onlostpointercapture({pointerId:4})
   }
   const phase=()=>state.fishing?.phase||(state.gun===9?'equipped':null)
   const until=p=>{
     for(let i=0;i<160&&phase()!==p;i++)fishing.advance(.05,new Set())
     assert.equal(phase(),p)
     frame()
   }
   const note=sound.note,tones=[]
   sound.note=(...args)=>{tones.push(args);return note.apply(sound,args)}
   const oldMoney=state.money
   assert.equal(fishing.bag.best,1.15)
   assert.equal(fishing.bag.seen,1)
   move(42,95,Math.PI);frame()
   const {x,z}=player
   tap('Space');frame(50);tap('KeyM')
   get('fishTrip').click()
   assert.ok(!state.fishing,'jump must finish before entering via menu')
   for(let i=0;i<20;i++)frame(60)
   tap('KeyM');get('fishTrip').click()
   assert.equal(phase(),'equipped')
   assert.ok(!state.fishing,'equipping the rod must leave movement and aim free')
   for(let j=0;j<4;j++)frame(50)
   tap('Digit2')
   assert.equal(state.gun,1)
   for(let j=0;j<4;j++)frame(50)
   tap('Digit0')
   const {view,gun,yaw,pitch}=state
   assert.equal(gun,9)
   const checkExit=()=>{
     assert.equal(state.fishing,null)
     assert.equal(fishing.rig.root.visible,false)
     assert.deepEqual([state.view,state.gun,state.yaw,state.pitch,player.x,player.z],[view,gun,yaw,pitch,x,z])
   }
   for(const p of ['charge','cast','wait','nibble','bite','reel','miss']){
     tap('KeyY');frame()
     assert.equal(phase(),'equipped')
     {
       press('Fire');frame(80)
       if(p!=='charge'){
         release('Fire')
         if(p==='miss'){until('wait');tap('KeyE')}
         else if(p==='reel'){until('bite');tap('Space')}
         else until(p)
       }
     }
     assert.equal(phase(),p)
     frame()
     push(exit);lift(exit)
     release('Fire')
     checkExit()
   }
   assert.equal(fishing.bag.count,0)
   assert.equal(state.money,oldMoney)
   assert.ok(tones.some(t=>t[0]===680&&t[1]===1350))
   console.log('7 phases cancelled, rig and camera restored, legacy record, bite cue OK')
   push(reel);frame(65)
   reel.onpointerdown({pointerId:5})
   reel.onpointerup({pointerId:5})
   reel.onlostpointercapture({pointerId:5})
   assert.equal(phase(),'charge')
   tap('KeyE')
   assert.equal(phase(),'charge')
   reel.onlostpointercapture({pointerId:4})
   assert.equal(phase(),'equipped')
   press('Fire');frame(90)
   document.hidden=true;document.visibilitychange()
   document.hidden=false;document.visibilitychange()
   release('Fire')
   assert.equal(phase(),'equipped')
   press('KeyE')
   push(reel);reel.onpointercancel({pointerId:4})
   assert.equal(phase(),'charge','cancel on a different device must not interrupt keyboard')
   release('KeyE')
   assert.equal(phase(),'cast')
   tap('KeyQ');checkExit()
   push(reel);frame(65)
   reel.onpointercancel({pointerId:4});lift(reel)
   assert.equal(phase(),'equipped')
   press('KeyE');frame(50);clickListeners.blur()
   release('KeyE');assert.equal(phase(),'equipped')
   get('stage').mousedown({button:0});frame(65)
   tap('Space');assert.equal(phase(),'charge')
   clickListeners.mouseup({button:0})
   assert.equal(phase(),'cast')
   assert.equal(state.fishing.grade,0)
   until('wait');tap('KeyE');frame()
   assert.equal(phase(),'miss')
   const cast=(duration,roll)=>{
     const {x,z}=player
     push(reel)
     assert.equal(phase(),'charge')
     for(let j=0;j<duration;j++)frame(90)
     const rand=Math.random
     try{Math.random=()=>roll;lift(reel)}finally{Math.random=rand}
     assert.equal(phase(),'cast')
     until('wait')
     const bob=fishing.rig.bobber.position
     assert.ok(Math.abs(Math.hypot(bob.x-x,bob.z-z)-state.fishing.distance)<.04)
     until('bite')
     push(reel)
     assert.equal(phase(),'reel')
     let held=true
     for(let j=0;phase()==='reel'&&j<360;j++){
       const f=state.fishing
       const want=f.barY+.14*f.velocity<f.fishY
       if(held!==want){held=want;held?push(reel):lift(reel)}
       frame(66)
     }
     if(held)lift(reel)
     assert.equal(phase(),'caught')
     assert.equal(get('sellTouch').hidden,false)
     return state.fishing.fish
   }
   const gold=cast(14,.04)
   await new Promise(resolve=>setImmediate(resolve))
   frame()
   assert.equal(get('speech').hidden,false)
   assert.equal(get('speechName').textContent,'钓友')
   if(voiceStage){
     const {recordings}=await import('./voiceLibrary.js')
     const {lines}=await import('./dialogue.js')
     const bubble=state.dialogue.bubble
     assert.equal(bubble.kind,'fishing')
     assert.match(bubble.clip,/^M\/(?:voice-(?:fishing-0[1245]|reaction-03)|fishing-0[12])$/)
     const id=bubble.clip.slice(2)
     assert.equal(get('words').textContent,id.startsWith('voice-')?recordings[id.slice(6)][2]:lines[id])
   }else assert.match(get('words').textContent,/手气|码头那边/)
   assert.equal(gold.grade,2)
   assert.equal(gold.bonus.name,'宝箱')
   assert.equal(gold.price,Math.round(gold.basePrice*1.5))
   const silver=cast(11,.17)
   assert.equal(silver.grade,1)
   assert.equal(silver.bonus.name,'海草')
   const total=gold.price+silver.price+gold.bonus.price+silver.bonus.price
   assert.equal(fishing.bag.count,2)
   assert.ok(state.journal.hidden.has(3))
   assert.equal([...state.journal.catches.values()].reduce((a,b)=>a+b),2)
   assert.equal(fishing.bag.gold,1)
   assert.match(get('fishBook').textContent,/品质 2\/18/)
   assert.equal(get('species').children.filter(e=>e.children.at(-1).textContent.includes('导航')).length,6)
   assert.equal(fishing.bag.value,total)
   assert.equal(state.money,oldMoney)
   assert.equal(JSON.parse(store.get('jl.angler.prices.v1'))[gold.id][2],gold.price)
   assert.equal(JSON.parse(store.get('jl.angler.records.v1')).hairtail,1.15)
   const prices=get('species').children.flatMap(e=>e.children.map(c=>c.textContent)).join('')
   assert.ok(prices.includes('金星 ¥'+gold.price)&&prices.includes('银星 ¥'+silver.price))
   push(get('sellTouch'));lift(get('sellTouch'));tap('KeyR');frame()
   assert.equal(fishing.bag.count,0)
   assert.equal(state.money,oldMoney+total)
   assert.equal(state.journal.cash.fish,total)
   assert.equal(get('sellTouch').hidden,true)
   tap('Escape');checkExit()
   tap('KeyY');press('Fire');tap('KeyQ');release('Fire');checkExit()
   // The same roll at this beach targets different species as the sky changes.
   // Changing the conditions while charging must affect this cast only.
   const env=state.climate
   env.lock(true)
   env.select('clear')
   advanceSky(4)
   for(const [hour,mode,name] of [[12,'clear','黑鲷'],[23,'clear','带鱼'],[12,'rain','海鲈鱼']]){
     tap('KeyY');press('Fire')
     env.select(mode)
     advanceSky(((hour-env.sky.hour+24)%24)*150)
     const rand=Math.random
     try{Math.random=()=>.69;release('Fire')}finally{Math.random=rand}
     assert.equal(state.fishing.fish.name,name)
     tap('KeyQ');checkExit()
   }
   assert.equal(state.money,oldMoney+total)
   assert.equal(state.journal.cash.fish,total)
   assert.equal(state.journal.piers.size,0)
   assert.equal(fishing.bag.filled,2)
   const {pierStop}=await import('./journal.js')
   for(const [i,name] of ['西栈桥','中央栈桥','东栈桥'].entries()){
     tap('KeyM')
     const pin=get('piers').children[i]
     assert.equal(pin.textContent,'○ '+name)
     pin.click();frame()
     assert.ok(get('waypoint').textContent.includes(name))
     const [,z,x]=pierStop(name)
     move(x,z,Math.PI);frame()
     tap('KeyY');frame()
     cast(14,.04)
     assert.equal(state.journal.piers.size,i+1)
     assert.equal(get('piers').children[i].textContent,'✓ '+name)
     tap('KeyQ');frame()
   }
   assert.ok(state.journal.titles(fishing.bag).find(t=>t.name==='三桥钓客').done)
   assert.equal(state.money,oldMoney+total)
   console.log('Three navigable pier marks on landing only, no automatic sale OK')
   console.log('airborne menu, mixed input, multi-touch, capture loss, hidden tab and live cast weather OK')
   const {checkCastGeometry}=await import('./angling_scene_check.mjs')
   await checkCastGeometry(sim,frame,tap)
   console.log('mouse, blur, touch cancel, recast, green-bar landing, bonus, quality ledger, single payment, exit and re-entry OK')
   return
 }
 if(process.argv.includes('--hills')){
  const base=hillScene.getObjectByName('望江巷 · 坡屋')
  const visible=()=>base.parent.children.filter(m=>m.visible&&/^望江巷 [0-9]/.test(m.name))
  move(168,106,0);frame()
  assert.ok(base.parent.visible)
  assert.equal(visible().length,0)
  tap('KeyM')
  const place=get('places').children.find(el=>el.innerHTML.includes('望江巷'))
  assert.ok(place)
  place.click();frame()
  assert.match(get('waypoint').textContent,/望江巷/)
  move(125,48.7,0);frame()
  assert.equal(get('district').textContent,'望江巷')
  const near=visible()
  assert.ok(near.length>0&&near.length<16)
  assert.ok(near.some(m=>m.geometry.drawRange.count===m.geometry.index.count))
  // Drive real bundled walking, camera and collision code up the tall
  // eastern flight. Only the endpoints come from the layout calculator.
  const {boxes,samples}=JSON.parse(tag(file,'portTerrain'))
  const {terraces}=await import('./hillSteps.js')
  const {terrainSurface}=await import('./portSurface.js')
  const b=terraces(boxes,terrainSurface(samples))[15],origin=base.parent.position
  const [x,z]=b.at(b.start-.55,.84)
  const u=()=>b.side*((player.x-origin.x-b.x)*b.c-(player.z-origin.z-b.z)*b.s)
  move(x+origin.x,z+origin.z,Math.atan2(b.side*b.c,b.side*b.s));frame()
  const foot=player.y
  let worst=0
  function traverse(code,condition){
    press(code)
    let k=0
    for(;k<180&&condition();k++){
      const old=player.y
      frame(34)
      const camera=window.sim.camera.position
      assert.ok(Number.isFinite(camera.x+camera.y+camera.z))
      assert.ok(!world.blocked(player.x,player.z))
      worst=Math.max(worst,Math.abs(player.y-old))
    }
    release(code)
    assert.ok(k<180,'stuck '+code+' at '+u())
    for(let j=0;j<10;j++)frame(34)
  }
  traverse('KeyW',()=>u()<b.half-1.04)
  assert.ok(Math.abs(player.y-b.y-.012)<.025,'missed balcony '+player.y)
  assert.ok(player.y-foot>3)
  traverse('KeyS',()=>u()>b.start-.28)
  assert.ok(Math.abs(player.y-foot)<.14&&worst<.19,'stair transition '+worst)
  console.log('walked up and down 16 with W/S, largest frame height change',worst)
  const level=base.material.uniforms.lampLevel
  assert.equal(level,window.sim.uniforms.lampLevel)
  assert.ok(level.value>.5)
  advanceSky(2400);frame()
  assert.ok(level.value<.5)
  move(0,40,0);frame()
  assert.ok(!base.parent.visible)
  console.log('pier to hillside, menu route, district, distance bands and night/day lamps OK',near.length)
  return
 }
 if(process.argv.includes('--vehicles')){
  const fresh=world.vehicles.filter(v=>v.series)
  assert.equal(fresh.length,3)
  for(const v of fresh){
   const spot=world.exit(v)
   move(spot.x,spot.z,v.a)
   frame()
   assert.ok(get('prompt').innerHTML.includes(v.label),v.label+' prompt '+get('prompt').innerHTML)
   tap('KeyF')
   assert.ok(state.ride===v,v.label)
   assert.ok(state.journal.rides.has(v.label))
   assert.match(get('toast').textContent,/摇杆驾驶/)
   const model=v.model,rig=window.sim.hero.skin.model
   for(let j=0;j<8;j++)frame(34)
   assert.ok(state.boarding?.seated>.27&&state.boarding.seated<.8)
   if(v.series!=='tour')assert.ok(model.door.rotation.y<-.8)
   for(let j=0;j<13;j++)frame(34)
   assert.ok(!state.boarding&&model.door.rotation.y===0)
   assert.ok(get('weapon').innerHTML.includes(v.label))
   assert.ok(Math.abs(rig.position.x+.33)<.005)
   press('KeyW')
   for(let j=0;j<11;j++)frame(34)
   release('KeyW')
   assert.ok(v.speed>1.4&&model.wheels.every(w=>w.rotation.x<0))
   press('Space')
   for(let j=0;j<9;j++)frame(34)
   release('Space')
   assert.ok(!v.speed&&model.brake.value===1)
   tap('KeyF')
   assert.ok(!state.ride&&state.boarding&&!world.blocked(player.x,player.z))
   for(let j=0;j<20;j++)frame(34)
   assert.ok(!state.boarding&&model.door.rotation.y===0&&Math.abs(rig.position.x)<.005)
   assert.equal(model.brake.value,0)
   console.log('F / HUD / W / Space / F / pose OK',v.label)
  }
  world.resetVehicles()
  // Use the actual mobile F handler from the right side of a patrol car.
  const patrol=world.vehicles.find(v=>v.special==='police')
  const {x,z,a,model}=patrol
  move(x+1.24*Math.cos(a)-.49*Math.sin(a),z+1.24*Math.sin(a)+.49*Math.cos(a),a)
  frame()
  touchPress('KeyF');release('KeyF')
  assert.ok(state.ride===patrol)
  press('KeyW')
  for(let i=0;i<9;i++)frame(34)
  tap('KeyF')
  assert.ok(state.ride===patrol&&model.passenger.rotation.y>.83&&!model.door.rotation.y)
  assert.equal(patrol.speed,0)
  release('KeyW')
  for(let i=0;i<19;i++)frame(34)
  assert.ok(!state.boarding&&!model.passenger.rotation.y)
  tap('KeyG');frame()
  assert.ok(patrol.siren&&model.root.userData.beacons.slice(2).some(o=>o.visible))
  const fireLabel=()=>touch.find(b=>b.dataset.key==='Fire').textContent
  assert.equal(fireLabel(),'鸣笛')
  tap('Digit2');get('stage').mousedown({button:2});frame()
  assert.equal(fireLabel(),'攻击')
  assert.match(get('toast').textContent,/按住攻击/)
  const eye=model.root.worldToLocal(window.sim.camera.position.clone())
  assert.ok(state.aim&&state.gun&&Math.abs(eye.x+.33)<.01)
  assert.ok(eye.y<model.profile.H-.12&&eye.y>model.profile.B+.18)
  clickListeners.mouseup({button:2})
  tap('KeyF');press('KeyW')
  const exit=player.clone()
  for(let i=0;i<7;i++)frame(34)
  assert.ok(state.boarding&&!state.ride&&player.distanceTo(exit)<.01)
  release('KeyW')
  get('reset').click();frame()
  assert.ok(!patrol.siren&&!state.ride&&!state.boarding&&!model.door.rotation.y)
  assert.ok(!model.root.userData.beacons.slice(2).some(o=>o.visible))
  console.log('right-side touch / double F / siren / cockpit aim / exit while holding W / reset OK')
  // This street pitch has two clear positions separated by a fixed obstacle.
  const bike=world.vehicles.find(v=>!v.car&&v.model)
  Object.assign(bike,{x:5,z:-6,a:0})
  move(4.17,-6,0)
  assert.ok(!world.blocked(player.x,player.z)&&!world.clear(player,bike))
  tap('KeyF')
  assert.ok(state.ride!==bike,'F through obstacle')
  if(state.ride)tap('KeyF')
  const side=world.exit(bike)
  assert.ok(side&&world.bikePath(bike,side.x,side.z))
  move(side.x,side.z,0)
  touchPress('KeyF');release('KeyF')
  assert.ok(state.ride===bike,'clear side must still work')
  tap('KeyF')
  assert.ok(!state.ride&&!world.blocked(player.x,player.z))
  assert.ok(world.bikePath(bike,player.x,player.z))
  console.log('scooter obstacle, touchscreen remount and full exit path OK')
  return
 }
 const near=p=>{
  const {x,z}=p
  const xx=x>18?x-1.3:Math.sign(x)*.85
  move(xx,z,x>0?Math.PI/2:-Math.PI/2)
  frame()
  assert.equal(world.blocked(xx,z),false,'approach '+p.name)
  assert.ok(world.clear(player,p),'sightline '+p.name)
  assert.equal(p.actor.root.visible,true)
  assert.ok(get('prompt').innerHTML.includes(p.game.title),p.name+' '+get('prompt').innerHTML)
 }
 const enter=p=>{
  near(p)
  touchPress('KeyE')
  assert.ok(state.modal)
  if(!social.playing)pick('小游戏')
  assert.ok(social.playing&&get('playResume').hidden)
  assert.equal(get('playName').textContent,p.game.title)
  assert.ok(get('playRules').textContent.length>15)
 }
 tap('KeyM')
 assert.equal(get('playList').children.length,4)
 const dou=state.hosts.find(p=>p.storyDef.id==='dou')
 assert.ok(world.stalls.some(s=>s.name.includes('香辣烧烤')&&Math.hypot(s.x-dou.x,s.z-dou.z)<2.4))
 if(voiceStage){
   // The newer cast uses a dedicated child mesh with its own stride.
   assert.equal(dou.actor.model.name,'Rocketbox_Female_Child_02')
   assert.equal(dou.actor.root.scale.x,.94)
   assert.equal(dou.cast.code,'C')
   assert.equal(dou.ageGroup,'child')
 }else assert.ok(dou.actor.root.scale.x<.8)
 get('playList').children.find(b=>b.innerHTML.includes('五子棋')).click()
 frame()
 assert.match(get('waypoint').textContent,/五子棋/)
 const money=state.money
 for(const p of state.hosts){
  enter(p)
  const before=state.climate.seconds
  const start=state.time
  get('playActions').children[0].click()
  frame()
  if(p===dou){
   const cell=get('playBoard').children[60]
   cell.click();cell.click()
  }
  tap('KeyN');tap('KeyF');tap('KeyY');tap('Digit4')
  frame(200000)
  assert.equal(state.time,start)
  assert.equal(state.climate.seconds,before)
  assert.equal(state.gun,0)
  assert.ok(!state.fishing&&!state.ride)
  clickListeners.blur()
  assert.equal(get('playResume').hidden,false)
  get('playExit').click()
  assert.ok(!state.modal&&!social.playing)
  enter(p)
  get('playActions').children[0].click()
  frame()
  clickListeners.blur()
  frame(40000)
  get('playResume').click()
  assert.ok(get('playResume').hidden)
  frame()
  tap('Escape')
  for(let n=0;n<5;n++)frame(90)
  assert.ok(!state.modal&&!social.playing&&state.time>start)
  assert.equal(state.money,money)
  console.log('reach, touch, start, freeze, exit, re-enter OK',p.storyDef.name)
 }
 const lin=state.hosts.find(p=>p.storyId==='linwan')
 near(lin);tap('KeyE');pick('记下心愿')
 frame()
 assert.match(get('objective').textContent,/林晚.*0\/3/)
 tap('KeyM')
 assert.ok(!get('wishRoute').hidden)
 get('wishRoute').click()
 for(let i=0;i<3;i++){
  const [name,z,x]=social.wishRoute()
  assert.ok(get('waypoint').textContent.includes(name),'continued to '+name)
  move(Math.sign(x)*1.75,z,Math.sign(x)*Math.PI/2)
  frame()
  tap('KeyE')
  assert.ok(state.modal,'store '+name)
  if(get('shopTitle').textContent!==name)pick(name)
  options()[0].click()
  frame()
  assert.equal(state.tasted.size,i+1)
 }
 assert.match(get('objective').textContent,/可交付/)
 assert.match(get('waypoint').textContent,/林晚 · 可交付/)
 const funds=state.money
 near(lin);tap('KeyE');pick('交付心愿')
 assert.equal(state.stories.linwan,'done')
 assert.equal(state.money,funds+50)
 assert.ok(!state.tracked)
 frame();assert.equal(get('waypoint').textContent,'')
 enter(lin);tap('Escape')
 console.log('tracked three purchases, delivered once, retained game after story')
 const hai=state.hosts.find(p=>p.storyDef.id==='hai')
 advanceSky(3.1*3600/24)
 move(dou.x+1,dou.z,0);frame()
 assert.ok(dou.offDuty&&!dou.storyRing.visible&&!dou.actor.root.visible)
 assert.ok(!get('prompt').innerHTML.includes('五子棋'))
 move(hai.x,hai.z,0);frame()
 assert.ok(hai.offDuty&&!hai.actor.root.visible)
 tap('KeyM')
 assert.equal(get('playList').children.filter(b=>b.innerHTML.includes('休息中')).length,2)
 tap('KeyM')
 for(let i=0;i<65&&state.inHand;i++)frame(95)
 assert.ok(!state.inHand)
 move(42,95,0);frame()
 assert.match(get('prompt').innerHTML,/海钓/)
 tap('KeyE');assert.equal(state.gun,9);assert.ok(!state.fishing)
 tap('Fire');assert.ok(state.fishing);tap('KeyF');assert.ok(!state.fishing);tap('Digit1')
 advanceSky(18*3600/24)
 near(dou);near(hai)
 console.log('schedule, radar duty, shore fishing and next day OK')
 const saved=Math.random
 const initial=state.money
 for(const p of state.hosts){
  const id=p.storyDef.id
  enter(p)
  let seed=2
  Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32)
  get('playActions').children[0].click()
  const cells=get('playBoard').children
  frame()
  if(id==='dou'){
   for(let k=55;k<60;k++){
    cells[k].click();get('playActions').children[0].click()
    for(let t=0;t<4;t++)frame(100)
   }
  }else if(id==='linwan'){
   const {album}=await import('./streetGames.js')
   seed=2
   const {deck}=album()
   for(let k=0;k<6;k++){
    cells[deck.indexOf(k)].click()
    cells[deck.lastIndexOf(k)].click()
   }
  }else if(id==='zhou'){
   // Hit visible notes by their position, using touch input, not game state.
   for(let i=0;i<511&&get('playCard').className==='live';i++){
    frame(25)
    if(cells[0].children.some(b=>!b.hidden&&Math.abs(parseFloat(b.style.left)-20)<1.6))
      cells[1].onpointerdown({preventDefault:noop})
   }
  }else{
   for(let i=0;i<cells.length;i++)if(cells[i].className==='sand')cells[i].click()
  }
  Math.random=saved
  assert.ok(get('playCard').className.includes('win'),id+' '+get('playStatus').textContent)
  assert.equal(state.gameWins[id][0],1)
  assert.ok(Number.isInteger(state.gameBest[id][0]))
  assert.ok(get('playRules').textContent.includes('最佳'))
  get('playExit').click()
 }
 assert.equal(state.money,initial+31)
 tap('KeyM')
 assert.match(get('playSummary').textContent,/4\/4/)
 tap('KeyM')
 console.log('4 challenges won, 4 best records, 4 stamps, wallet +31 OK')
 const fundsAfterGames=state.money
 const zhou=state.hosts.find(p=>p.storyId==='zhou')
 enter(zhou);tap('Digit1');frame()
 for(let i=0;i<130;i++)frame(100)
 assert.ok(get('playCard').className.includes('loss'))
 assert.equal(state.money,fundsAfterGames)
 assert.equal(state.gameBest.zhou[0],0)
 tap('Enter');assert.equal(get('playCard').className,'live');tap('Escape')
 assert.ok(!state.modal)
 // While two actions share E, the shop must remain selectable.
 move(-1.6,20.9,-Math.PI/2);frame()
 tap('KeyE');pick('香辣烧烤')
 assert.match(get('shopTitle').textContent,/香辣烧烤/)
 tap('Escape')
 const cash=state.money
 for(let i=0;i<2;i++){
  const {nearestStall}=await import('./wish.js')
  const stall=nearestStall(world,state)
  move(Math.sign(stall.x)*1.75,stall.z,Math.sign(stall.x)*Math.PI/2)
  frame();tap('KeyE')
  if(get('shopTitle').textContent!==stall.name)pick(stall.name)
  options()[0].click();frame()
 }
 assert.equal(state.tasted.size,5)
 assert.equal(state.journal.cash.rebates,30)
 assert.ok(state.journal.titles(window.sim.fishing.bag).find(a=>a.name==='烟火食客').done)
 assert.match(get('score').textContent,/5 \/ 10/)
 assert.ok(state.money>cash&&state.money<cash+30)
 console.log('loss, replay, overlapping BBQ access, five-stall reward and next goal OK')
 if(process.argv.includes('--contacts')){
  // Drive the bundled game through its normal input/animation path.
  const rush=p=>{
   move(p.x,p.z+1.82,0)
   press('ShiftLeft');press('KeyW')
   for(let i=0;i<15&&!state.dispute;i++)frame(34)
   release('KeyW');release('ShiftLeft')
   assert.equal(state.dispute?.p.name,p.name)
   assert.ok(!get('speech').hidden&&!get('responses').hidden)
   assert.equal(state.social.speaking,false,'old conversation masked the contact')
   assert.equal(state.dialogue.bubble?.p??state.speech?.p,p)
   assert.match(get('rapport').textContent,/好感 -8/)
   const z=player.z
   frame(85);frame(85)
   assert.ok(player.z>z+.29,'retreat')
   assert.ok(!state.down&&!p.reaction)
  }
  rush(hai)
  tap('KeyE')
  if(!social.playing)pick('小游戏')
  assert.ok(social.playing)
  tap('Escape')
  // Q is also bound to the fishing controls. Use this bubble's own button.
  touch.find(b=>b.dataset.key==='KeyQ').onpointerdown({pointerId:1});frame()
  assert.ok(!state.dispute&&get('responses').hidden)
  assert.match(get('reply').textContent,/对不起/)
  assert.equal(hai.favor,-5)
  console.log('sprint, retreat, speech, uninterrupted shell game and touch apology OK')
  const local=world.people[0],o=state.patrol.officers[0]
  rush(local)
  const watch=state.dispute.watch.slice()
  assert.ok(watch.length>0&&watch.every(q=>q.focus===local))
  touchPress('KeyT');frame()
  assert.equal(state.dispute.stage,'shove')
  assert.doesNotMatch(get('words').textContent,/算了算了/)
  assert.ok(get('pushBack').hidden)
  assert.equal(local.favor,-18)
  // Bring a patrol route within call distance for an on-foot intervention.
  const route=process.argv.includes('--nearby')?4:6.4
  o.x=0;o.z=player.z+route
  const origin=o.z
  for(let i=0;i<39&&state.dispute;i++)frame(85)
  console.log('patrol approach (m)',(origin-o.z).toFixed(2),state.speech?.text)
  assert.ok(!state.dispute&&Math.hypot(player.x-o.x,player.z-o.z)<2.6)
  if(route>5)assert.ok(o.z<origin-1)
  assert.equal((state.dialogue.bubble?.p??state.speech?.p)?.job,'patrol')
  assert.equal(state.heat,0)
  assert.ok(!local.focus&&watch.every(q=>!q.focus))
  assert.equal(state.hp,100)
  console.log('touch shove, onlookers, patrol on foot, clean dispersal OK')
  // Approach a working cook from the open side. No fixture is disabled.
  let cook
  for(const p of world.people){
   if(p.job!=='cook'||p.offDuty||!p.stall||p.stall.closed)continue
   for(let k=0;k<16;k++){
    const a=k*Math.PI/8
    const x=p.x-1.8*Math.sin(a),z=p.z+1.8*Math.cos(a)
    if(Math.hypot(x-p.stall.x,z-p.stall.z)>2.2)continue
    if(Array.from({length:15},(_,j)=>j/10).some(t=>{
     const u=x+t*Math.sin(a),v=z-t*Math.cos(a)
     return world.blocked(u,v,.24)||world.people.some(q=>q!==p&&!q.offDuty&&Math.hypot(u-q.x,v-q.z)<.68)
    }))continue
    cook=p
    move(x,z,a)
    break
   }
   if(cook)break
  }
  assert.ok(cook)
  press('KeyW')
  for(let i=0;i<40&&!state.dispute;i++)frame(34)
  release('KeyW')
  console.log('cook',cook.stall.name,state.dispute?.p.name)
  assert.ok(state.dispute?.p===cook)
  tap('KeyE')
  assert.ok(state.modal)
  if(get('shopTitle').textContent!==cook.stall.name)pick(cook.stall.name)
  assert.equal(get('shopTitle').textContent,cook.stall.name)
  options()[0].click();frame()
  assert.ok(cook.served>0&&!state.modal)
  tap('KeyQ');frame()
  assert.ok(!state.dispute&&cook.favor===-2)
  console.log('sustained contact, vendor purchase and apology OK')
 }

}
