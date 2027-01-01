import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {cityMeta} from './cityMeta.mjs'
import * as T from 'three'
import {clockText,createClimate,daylight,fishingPeriod,skies,weatherIds} from './climate.js'
import {weatherControls} from './weatherControls.js'
import {hours,trading,setupTrading} from './trading.js'
import {createWeather} from './weather.js'
import {castLine} from './anglingRules.js'
import {bystanders} from './reactions.js'

const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
function memory(){
 const data=new Map()
 return {getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}
}
function seeded(){
 let x=17
 return ()=>((x=Math.imul(x,1664525)+1013904223>>>0)/4294967296)
}
const create=(opts={})=>createClimate({random:seeded(),storage:memory(),...opts})

test('24x clock advances by 24 minutes in a minute, crosses midnight and completes a day in 3600 seconds',()=>{
 const c=create()
 assert.equal(clockText(c.seconds),'20:00')
 c.advance(60)
 assert.equal(clockText(c.seconds),'20:24')
 c.advance(537.5)
 assert.equal(clockText(c.seconds),'23:59')
 c.advance(2.5)
 assert.equal(clockText(c.seconds),'00:00')
 c.advance(3000)
 assert.equal(c.seconds,72000)
 for(const v of [0,-.1,Infinity,NaN])c.advance(v)
 assert.equal(c.seconds,72000)
})

test('common refresh rates show 00:00 on the exact midnight frame and agree on the next day',()=>{
 for(const fps of [30,60,90,120,144]){
   const c=create()
   c.lock(true)
   for(let i=1;i<600*fps;i++)c.advance(1/fps)
   assert.equal(clockText(c.seconds),'23:59')
   c.advance(1/fps)
   assert.equal(clockText(c.seconds),'00:00')
   near(c.sky.hour,0)
   c.advance(3000)
   assert.equal(clockText(c.seconds),'20:00')
 }
})

test('slow and irregular frames use elapsed time independent of the .095 movement cap',()=>{
 const a=create(),b=create()
 for(let n=0;n<3600;n++)for(const dt of [.02,.457,.023,.5])a.advance(dt)
 b.advance(3600)
 near(a.seconds,b.seconds,1e-5)
 assert.equal(clockText(a.seconds),clockText(b.seconds))
 assert.equal(a.mode,b.mode)
 for(const k of ['clouds','rain','fog','wet'])near(a.sky[k],b.sky[k])
})

test('sun travels east to west, moon takes over, both twilight windows warm the horizon',()=>{
 const midnight=daylight(0),dawn=daylight(6),noon=daylight(12),dusk=daylight(18)
 assert.equal(midnight.night,1)
 assert.equal(noon.night,0)
 assert.equal(midnight.lamps,1)
 assert.equal(noon.lamps,0)
 assert.ok(noon.sunY>.8&&midnight.sunY<-.8)
 assert.ok(dawn.sunX>.99&&dusk.sunX<-.99)
 for(const turn of [dawn,dusk]){
   assert.ok(turn.warm>.95&&turn.lamps>0&&turn.lamps<1)
   assert.ok(turn.night>0&&turn.night<1)
   assert.equal(turn.direct,0)
 }
 assert.equal(noon.warm+midnight.warm,0)
})

test('solar, lamp and shadow blends are continuous across both horizons and the date boundary',()=>{
 let prev=daylight(0)
 for(let n=1;n<=36000;n++){
   const sky=daylight(n%36000/1500)
   for(const k of ['sunX','sunY','sunZ','keyX','keyY','keyZ','direct','warm','night','lamps'])
     assert.ok(Math.abs(sky[k]-prev[k])<.004,k)
   near(Math.hypot(sky.sunX,sky.sunY,sky.sunZ),1)
   assert.ok(sky.keyY>0)
   prev=sky
 }
})

test('seeded random rotation reaches all five presets with no repeated targets and a smooth hand-off',()=>{
 const c=create(),seen=new Set([c.mode])
 let changes=0,last=0
 for(let t=1;t<=7200;t++){
   const prev=c.mode,before={...c.sky}
   c.advance(1)
   if(prev!==c.mode){
     assert.ok(t-last>=105&&t-last<=241)
     changes++
     last=t
     seen.add(c.mode)
   }
   for(const k of ['clouds','rain','fog','wet'])assert.ok(Math.abs(c.sky[k]-before[k])<.13)
 }
 assert.ok(changes>=30)
 assert.deepEqual(seen,new Set(weatherIds))
})

test('manual changes interpolate from the current weather and wet roads dry after the rain',()=>{
 const c=create()
 c.select('drizzle')
 c.advance(4)
 near(c.sky.rain,skies.drizzle.rain)
 c.select('rain')
 c.advance(2)
 const mid=c.sky.rain
 assert.ok(mid>.36&&mid<1)
 c.select('cloudy')
 assert.equal(c.sky.rain,mid)
 c.select('rain')
 c.advance(4)
 assert.equal(c.sky.rain,1)
 assert.equal(c.sky.wet,1)
 c.select('clear')
 c.advance(4)
 assert.equal(c.sky.rain,0)
 assert.ok(c.sky.wet>.8)
 c.advance(32)
 assert.equal(c.sky.wet,0)
 c.select('fog')
 c.advance(4)
 assert.equal(c.sky.fog,1)
 assert.equal(c.sky.rain,0)
})

test('weather lock persists on reload while the clock keeps running, resume returns to random',()=>{
 const storage=memory()
 const first=create({storage})
 first.select('fog')
 first.lock(true)
 const reload=create({storage})
 assert.equal(reload.locked,true)
 assert.equal(reload.sky.fog,1)
 reload.advance(2400)
 assert.equal(reload.mode,'fog')
 assert.equal(clockText(reload.seconds),'12:00')
 reload.select('rain')
 reload.advance(300)
 assert.equal(reload.mode,'rain')
 assert.equal(create({storage}).mode,'rain')
 reload.resume()
 assert.notEqual(reload.mode,'rain')
 const after=create({storage})
 assert.equal(after.locked,false)
 assert.equal(after.mode,reload.mode)
 after.advance(245)
 assert.notEqual(after.mode,reload.mode)
})

test('unavailable storage, invalid JSON and unknown modes fall back to a usable session',()=>{
 for(const entry of [null,'junk','{"mode":"bad","locked":true}','{"mode":"rain","locked":1}']){
   const c=create({storage:{getItem(){if(entry===null)throw Error('denied');return entry},setItem(){throw Error('denied')}}})
   assert.equal(c.mode,'clear')
   assert.equal(c.locked,false)
   assert.equal(c.select('unknown'),false)
   c.select('rain')
   c.lock(true)
   c.advance(250)
   assert.equal(c.sky.rain,1)
 }
})

test('settings buttons and N shortcut share the selection, lock state, labels and persistence',()=>{
 const state={climate:create()},buttons=[],items={},messages=[]
 const element=()=>({setAttribute(k,v){this[k]=v},append(b){buttons.push(b)}})
 const id=k=>items[k]??=element()
 const original=globalThis.document
 globalThis.document={createElement:element}
 try{
   const controls=weatherControls(state,id,{toast:t=>messages.push(t)})
   assert.deepEqual(buttons.map(b=>b.textContent),['晴','多云','微雨','大雨','雾'])
   buttons[2].onclick()
   assert.equal(state.weather,'drizzle')
   id('lockWeather').onclick()
   controls.cycleWeather()
   assert.equal(state.weather,'rain')
   assert.equal(state.climate.locked,true)
   assert.equal(buttons[3]['aria-pressed'],'true')
   assert.equal(buttons.filter(b=>b['aria-pressed']==='true').length,1)
   assert.ok(messages[0].includes('大雨'))
   id('autoWeather').onclick()
   assert.equal(state.climate.locked,false)
   assert.match(id('skyMode').textContent,/随机/)
 }finally{globalThis.document=original}
})

test('actual 61 shops, 75 stalls and 58 cooks retain night service and split into daytime shifts',()=>{
 const meta=cityMeta()
 const world={stalls:meta.stalls.map(([x,z,name],id)=>({x,z,name,id})),doors:meta.doors.map(r=>({name:r[3]})),
   people:meta.staff.map(([x,z,,job])=>({x,z,job})).filter(p=>p.job==='cook')}
 const change=setupTrading(world)
 assert.deepEqual([world.doors.length,world.stalls.length,world.people.length],[61,75,58])
 change(20)
 assert.ok([...world.doors,...world.stalls].every(s=>!s.closed))
 assert.ok(world.people.every(p=>p.stall))
 change(12)
 assert.ok(world.doors.every(s=>!s.closed))
 assert.ok(world.stalls.some(s=>s.closed)&&world.stalls.some(s=>!s.closed))
 change(3)
 assert.ok(world.stalls.every(s=>s.closed))
 assert.ok(world.doors.some(s=>s.closed))
 for(const p of world.people)p.offDuty=p.stall.closed
 assert.equal([...bystanders(world)].length,0)
 assert.equal(trading(hours('香辣烧烤',true),1.99),true)
 assert.equal(trading(hours('香辣烧烤',true),2),false)
 assert.equal(trading(hours('煎饼',true),6),true)
})

test('fish selection follows day, dusk, night and actual precipitation while retaining all six species',()=>{
 const c=create()
 c.lock(true)
 const period=hour=>fishingPeriod({...daylight(hour),rain:0})
 assert.deepEqual([6,12,18,23].map(period),['dusk','day','dusk','night'])
 c.select('drizzle')
 c.advance(4)
 assert.equal(fishingPeriod(c.sky),'rain')
 const rolls=mode=>Array.from({length:200},(_,i)=>castLine('中央栈桥',mode,()=>i/200).fish.id)
 for(const mode of ['day','night','dusk','rain'])assert.equal(new Set(rolls(mode)).size,6)
 assert.notDeepEqual(rolls('day'),rolls('night'))
})

globalThis.document={getElementById:()=>({textContent:fs.readFileSync('../resources/port/collision.json','utf8'),remove(){}})}
const {makeSky,setSkyUniforms,cityMaterial,wetRoad}=await import('./city.js')
const {makeLighting}=await import('./lighting.js')
const {portMaterial}=await import('./harbor.js')
const {harborWater}=await import('./sea.js')
const {sheds,offsetX,offsetZ}=await import('./portGround.js')
const scene=new T.Scene(),camera=new T.PerspectiveCamera()
const u=makeSky(scene).material.uniforms
const renderer={shadowMap:{}}
const lamps=makeLighting(scene,renderer,u,{chunks:[],stalls:[[0,0]],shops:[]},false)
const keyLight=scene.children.find(o=>o.isDirectionalLight)
function light(hour,mode='clear'){
 const sky={...daylight(hour),...skies[mode]}
 setSkyUniforms(sky)
 lamps.update(camera,false,.016,sky)
 return {color:keyLight.color.clone(),lamp:u.lampRGB.value[0].length(),tone:u.mist.value.clone(),
   contrast:u.sunFilter.value.w,key:u.keyDirection.value.clone()}
}

test('real scene uniforms carry sunrise, noon, sunset, midnight and storm lighting',()=>{
 lamps.quality(1,3)
 const night=light(0),morning=light(6),noon=light(12),evening=light(18),rain=light(12,'rain')
 assert.ok(night.color.b>night.color.r)
 assert.ok(noon.color.g>night.color.g)
 assert.ok(morning.tone.r>morning.tone.b&&evening.tone.r>evening.tone.b)
 assert.ok(noon.tone.b>noon.tone.r)
 assert.ok(night.lamp>0&&noon.lamp===0&&morning.lamp<night.lamp)
 assert.ok(noon.contrast>rain.contrast&&morning.contrast===0)
 assert.ok(light(8).key.x>0&&light(16).key.x<0)
})

test('street, harbor, sea and reflection use the same weather without allocating another sky pass',()=>{
 const tex=new T.Texture()
 const road=wetRoad(scene,T.UnsignedByteType)
 const street=cityMaterial(tex,'road',false,true).uniforms
 const port=portMaterial(u,tex).uniforms
 const sea=harborWater(u).material.uniforms
 for(const v of [street,port,sea]){
   assert.equal(v.mist,u.mist)
   assert.equal(v.fogLevel,u.fogLevel)
   assert.equal(v.lampLevel,u.lampLevel)
 }
 assert.equal(road.material.uniforms.wetness,u.wetness)
 light(12,'fog')
 assert.equal(street.fogLevel.value,1)
 light(20,'rain')
 assert.equal(sea.uRain.value,1)
 assert.equal(port.wetness.value,1)
 road.dispose()
})

test('one instanced rain pass scales with tier and precipitation and keeps warehouse roofs in world coordinates',()=>{
 const root=new T.Scene(),detail={value:1}
 const w=createWeather(root,{...u,surfaceDetail:detail},sheds,offsetX,offsetZ)
 assert.equal(root.children.length,1)
 const {geometry,material}=w.mesh
 assert.equal(material.forceSinglePass,true)
 const roofs=material.uniforms.roofs.value
 assert.equal(roofs.length,5)
 roofs.forEach((r,i)=>assert.deepEqual(r.toArray(),[sheds[i].x+offsetX,sheds[i].z+offsetZ,sheds[i].w/2,sheds[i].d/2]))
 w.update(0,0,camera)
 assert.equal(w.mesh.visible,false)
 w.update(1,.36,camera)
 const lightCount=geometry.instanceCount
 assert.equal(w.mesh.visible,true)
 w.update(2,1,camera)
 assert.ok(geometry.instanceCount>lightCount&&geometry.instanceCount===1350)
 detail.value=0
 w.update(3,1,camera)
 assert.equal(geometry.instanceCount,720)
})

test('audit9 | preview weather starts immediately and never overwrites the player weather lock',()=>{
 const storage=memory(),normal=create({storage})
 normal.select('fog');normal.lock(true)
 const preview=create({storage,startHour:19,previewWeather:'rain'})
 assert.equal(preview.sky.rain,1)
 assert.equal(preview.sky.hour,19)
 assert.equal(preview.locked,false)
 preview.select('drizzle');preview.lock(true);preview.advance(50)
 const again=create({storage})
 assert.equal(again.mode,'fog')
 assert.equal(again.locked,true)
})
