import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createClimate,daylight,skies} from '../../climate.js'
import {createPipeline} from './index.js'

function fixture(t,clock=true){
 const root=new T.Scene(),u={night:{value:0},rain:{value:0},mist:{value:new T.Color(.3,.4,.6)},
   surfaceDetail:{value:1}}
 if(clock)u.time={value:210}
 const city={quality:1,uniforms:u},pipe=createPipeline({city,root})
 t.after(()=>pipe.dispose())
 const dome=root.children.find(o=>o.isMesh),sky=dome.material.uniforms
 function update(s,time=10){
   u.night.value=s.night
   u.rain.value=s.rain
   pipe.update({x:25,y:30,z:120,speed:0,time},s)
 }
 return {root,city,u,pipe,dome,sky,update}
}

test('the dome borrows host time without changing flight time, sky phase or lighting references',t=>{
 const {root,city,u,pipe,dome,sky,update}=fixture(t)
 const range=sky.cloudRange.value
 assert.equal(sky.time,u.time)
 assert.notEqual(sky.time,pipe.env.time)
 assert.equal(sky.detail,pipe.env.detail)
 assert.equal(sky.rain,u.rain)
 assert.equal(sky.night,u.night)
 assert.equal(dome.material.depthWrite,false)
 assert.equal(dome.frustumCulled,false)
 for(const [hour,quality,detail] of [[0,2,0],[6,0,1],[12,1,1],[18,2,0],[23.99,1,1]]){
   const s={...daylight(hour),...skies.cloudy}
   city.quality=quality
   u.time.value=200+hour
   update(s,hour)
   assert.equal(pipe.env.time.value,hour)
   assert.equal(sky.time.value,200+hour)
   assert.equal(sky.detail.value,detail)
   assert.equal(sky.cloudRange.value,range)
   assert.ok(sky.solar.value.distanceTo(new T.Vector3(s.sunX,s.sunY,s.sunZ))<1e-6)
   assert.ok(sky.haze.value.equals(u.mist.value))
   assert.equal(root.fog,null)
   assert.deepEqual(root.children.filter(o=>o.isMesh),[dome])
 }
 let released=0
 for(const resource of [dome.material,dome.geometry])resource.addEventListener('dispose',()=>released++)
 pipe.dispose()
 assert.equal(released,2)
 assert.equal(root.children.length,0)
})

test('flight-only hosts retain the original clock and legacy hour fallback',t=>{
 const {pipe,sky,update}=fixture(t,false)
 update({hour:12,night:0,rain:0},92)
 assert.equal(sky.time,pipe.env.time)
 assert.equal(sky.time.value,92)
 assert.ok(sky.solar.value.y>.87)
 assert.equal(sky.clouds.value,0)
 assert.equal(sky.fog.value,0)
})

test('cloud thresholds close continuously in rain and reopen when clearing',t=>{
 const {sky,update}=fixture(t)
 const climate=createClimate({previewWeather:'clear',random:()=>.5})
 update(climate.sky)
 const range=sky.cloudRange.value
 for(const [mode,sign] of [['rain',-1],['clear',1]]){
   climate.select(mode)
   for(let i=0;i<80;i++){
     const {x,y}=range
     climate.advance(.05)
     update(climate.sky)
     assert.ok(range.x>0 && range.y<1 && range.y-range.x>.17)
     for(const delta of [range.x-x,range.y-y])assert.ok(delta*sign>=0 && Math.abs(delta)<.013)
     assert.equal(sky.fog.value,climate.sky.fog)
   }
 }
})

// CPU reference for the street sky's three shared bands. This measures
// cloud threshold coverage, excluding edge erosion, cirrus, haze and shading.
const fract=x=>x-Math.floor(x)
const {smoothstep,lerp}=T.MathUtils
function cell(x,y){
 x=fract(x*.1031);y=fract(y*.1031)
 const d=x*(y+33.33)+y*(x+33.33)+x*(x+33.33)
 return fract((x+y+2*d)*(x+d))
}
function noise(x,y){
 const i=Math.floor(x),j=Math.floor(y),s=smoothstep(x-i,0,1)
 const row=k=>lerp(cell(i,k),cell(i+1,k),s)
 return lerp(row(j),row(j+1),smoothstep(y-j,0,1))
}
test('the same 3072 sky directions retain scattered clear banks and close storm gaps across tiers',t=>{
 const {update,sky}=fixture(t)
 const samples=[]
 for(let i=0;i<128;i++)for(let j=0;j<24;j++){
   const angle=Math.PI*i/64,h=.03+.015*j,r=Math.sqrt(1-h*h)/(h+.12)
   const x=r*Math.cos(angle),y=r*Math.sin(angle)
   const base=.55*noise(2*x,2*y)+.30*noise(5*x,5*y)
   samples.push([base+.075,base+.15*noise(13*x,13*y)])
 }
 for(const [id,lo,hi] of [['clear',.06,.19],['cloudy',.48,.77],['drizzle',.73,.91],['rain',.94,1],['fog',.38,.65]]){
   update({...daylight(20),...skies[id]},0)
   const {x,y}=sky.cloudRange.value
   const [smooth,fine]=[0,1].map(k=>samples.reduce((a,p)=>a+smoothstep(p[k],x,y),0)/samples.length)
   t.diagnostic(`${id} mean cover, base bands only: ${smooth.toFixed(4)} / ${fine.toFixed(4)}`)
   assert.ok(Math.min(smooth,fine)>lo && Math.max(smooth,fine)<hi,id)
   assert.ok(Math.abs(fine-smooth)<.025,id)
 }
})

test('filter before branching, mask celestial lights locally and leave fog last on the dome',t=>{
 const {dome}=fixture(t)
 const fs=dome.material.fragmentShader
 assert.doesNotMatch(fs,/sampler|texture\s*\(|\bdiscard\b|gl_FragDepth/)
 assert.match(fs,/smoothstep\(cloudRange\.x,cloudRange\.y,mass\)/)
 assert.match(fs,/if\(detail>\.5 && footprint<\.10\)[\s\S]*cloudNoise\(uv\*13\.\)[\s\S]*cloudNoise\(streak\)/)
 const main=fs.slice(fs.indexOf('void main()'))
 assert.match(main,/fwidth\(plane\).*fwidth\(d\)[\s\S]*if\(detail/)
 assert.match(main,/star\*[\s\S]*day\*sunlight[\s\S]*moon\*vec3[\s\S]*c=cloudSky\([\s\S]*mix\(c,haze,\.91\*fog\)/)
})
