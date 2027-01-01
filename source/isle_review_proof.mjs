import {comparisonModels,verifyHero} from './assets/people/qa/compare.mjs'
import {gl,stats} from '../../checks/overnight1/gles.mjs'
import {islandCamera} from './islandCameras.js'
import {spawnSync} from 'node:child_process'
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
for(const [,id] of html.matchAll(/\bid="([^"]+)"/g)){
 const el=new Element()
 el.hidden=html.includes('id="'+id+'" hidden')
 if(['heroModel','heroAnimations','crowdModels','fishModels','portData','portTerrain','streetScans','asset','voices'].includes(id))el.textContent=tag(html,id)
 ids.set(id,el);if(id==='ambience'||id==='sound'||id==='ambient'){el.play=()=>Promise.resolve();el.pause=noop}
}
const get=id=>ids.get(id)
const matchReview=process.argv.includes('--matches')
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
       if(!obj.getObjectByName('海滨林地 · 野兽与猎获')){
         assert.ok(obj.children.some(o=>o.parent?.name.startsWith('bridge-')))
         return
       }
       assert.ok(obj.getObjectByName('SphereX Harbor')&&obj.getObjectByName('望江巷 · 坡屋'))
       assert.ok(!obj.getObjectByName('恶搞之家')&&!obj.getObjectByName('pierFolk'))
       obj.traverseVisible(o=>{
         if(o.geometry)assert.ok(!o.frustumCulled&&o.geometry.drawRange.count<=3)
       })
       const batch=obj.children.filter(o=>o.isMesh&&o.parent?.isScene)
       assert.equal(batch.length,6)
       assert.deepEqual(batch.slice(3).map(o=>o.name),['西礁 · 伴行犬、蜥蜴与细部','杜瓦尔 · 载货单车','单车轮组'])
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

const rawGet=ctx.getImageData
let atlas
ctx.drawImage=(bitmap,x,y,w,h)=>{
 if(!bitmap?.decoded||w*5!==h*3)return
 const resized=spawnSync('python3',['-c',`import sys
from PIL import Image
sw,sh,w,h=map(int,sys.argv[1:])
sys.stdout.buffer.write(Image.frombytes('RGBA',(sw,sh),sys.stdin.buffer.read()).resize((w,h),Image.Resampling.LANCZOS).tobytes())`,bitmap.width+'',bitmap.height+'',w+'',h+''],{input:bitmap.decoded,maxBuffer:33554432})
 if(resized.status||resized.stdout.length!==4*w*h)throw Error('scans')
 atlas=new Uint8ClampedArray(resized.stdout)
 console.log('street scan atlas',w,h,atlas[0])
}
ctx.getImageData=(x,y,w,h)=>atlas&&w*5===h*3&&atlas.length===w*h*4?{data:atlas}:rawGet(x,y,w,h)
// Exercise the built-in synchronous fallback for a deterministic still.
globalThis.Worker=undefined
const stage=get('stage')
gl.canvas=stage
stage.getContext=k=>k==='webgl2'?gl:null
globalThis.innerWidth=640
globalThis.innerHeight=360
globalThis.createImageBitmap=async (blob,options)=>{
 const file=Buffer.from(await blob.arrayBuffer())
 const result=spawnSync('python3',['-c',`import io,sys,struct
from PIL import Image
im=Image.open(io.BytesIO(sys.stdin.buffer.read())).convert('RGBA')
if sys.argv[1]=='flipY':im=im.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
sys.stdout.buffer.write(struct.pack('<II',*im.size)+im.tobytes())`,options?.imageOrientation||''],{input:file,maxBuffer:33554432})
 if(result.status!==0)throw Error(String(result.stderr).slice(-220))
 const b=result.stdout
 return {width:b.readUInt32LE(0),height:b.readUInt32LE(4),decoded:new Uint8Array(b.buffer,b.byteOffset+8,b.byteLength-8),close(){},isImageBitmap:true}
}
let caught
console.error=(...args)=>{console.log('ERROR',String(args[0]).slice(0,700),args[0]?.stack?.slice(0,400));caught=args[0]}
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

const {state,move,world,offshore,drawIslandLife}=window.sim
for(let j=0;j<120;j++){
 step(25)
 if(drawIslandLife.batches[0].count!==128&&get('load').hidden)break
 if(j%8===0)await new Promise(r=>setTimeout(r,20))
}
for(const key of process.env.VIEWS.split(',')){
 const q=islandCamera(key)
 if(key==='shade'){
   window.sim.setWeather('rain')
   window.sim.advanceSky(12)
 }
 if(key==='night'){
   window.sim.setWeather('clear')
   window.sim.advanceSky(11*150-12)
 }
 move(q.x,q.z,q.a)
 state.view=1
 state.pitch=q.pitch||0
 for(let i=0;i<85;i++)offshore.update(state.player,state.player)
 for(let i=0;i<100;i++){
   step(key==='shade'?94:62)
   if(get('load').hidden&&drawIslandLife.batches[0].count!==128&&(key!=='shade'||i>=24))break
 }
 gl.finish()
 const {camera}=window.sim
 const active=world.people.filter(a=>a.islander&&!a.offDuty&&a.actor.root.visible)
 const screen=v=>{const a=v.project(camera);return [Math.round(320+320*a.x),Math.round(180-180*a.y)]}
 const error=gl.getError()
 const sky=state.climate.sky
 console.log('frame',JSON.stringify({key,hour:sky.hour,rain:sky.rain,sheltered:active.filter(a=>a.point.shelter&&Math.hypot(a.x-a.point.shelter.x,a.z-a.point.shelter.z)<.1).length,active:active.map(a=>[a.activity,a.point.activity||a.point.role,screen(a.actor.head.getWorldPosition(a.actor.root.position.clone())),screen(a.actor.root.position.clone())]),batches:drawIslandLife.batches.map(x=>x.visible?x.count||1:0),stats,error}))
 if(error||!atlas||!active.length&&key!=='birds')throw Error('unready camera '+key)
 const pixels=new Uint8Array(640*360*4)
 gl.readPixels(0,0,640,360,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
 fs.writeFileSync('../../checks/overnight3-review/lit-'+key+'.rgba',pixels)
 console.log('readPixels',gl.getError())
}
process.exit(caught?1:0)
