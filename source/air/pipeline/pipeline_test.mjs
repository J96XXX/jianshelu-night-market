import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {daylight,skies} from '../../climate.js'
import {createFilmGrade,createPipeline,createMapPipeline,profiles} from './index.js'
import {qualityControl,defaultQuality,flightDetail} from './quality.js'
import {substitute} from './surfaces.js'

function fixture(compact=false){
 const uniform=value=>({value})
 return {compact,quality:0,setQuality(q){this.quality=q},
   uniforms:{mist:uniform(new T.Color(.3,.4,.6)),night:uniform(0),rain:uniform(0),surfaceDetail:uniform(1)}}
}

test('mobile including desktop-UA iPad defaults to smooth, adaptive city maps to balanced',()=>{
 const c=fixture()
 assert.equal(defaultQuality(c,{}).id,'balanced')
 for(const nav of [{userAgent:'Android'},{platform:'MacIntel',maxTouchPoints:5},{userAgentData:{mobile:true}}])
   assert.equal(defaultQuality(c,nav).id,'smooth')
 const compact=fixture(true)
 const q=qualityControl(compact,{})
 assert.equal(compact.quality,2)
 assert.deepEqual(profiles.map(p=>p.label),['流畅','均衡','精细','电影'])
 assert.equal(q.profile,profiles[0])
 for(const [id,legacy,detail] of [['balanced',0,0],['fine',1,1],['cinema',1,1],['smooth',2,0]]){
   assert.equal(q.cycle().id,id)
   assert.equal(compact.quality,legacy)
   assert.equal(flightDetail(compact),detail)
 }
 assert.throws(()=>q.select('unknown'),RangeError)
 c.uniforms.surfaceDetail.value=0
 assert.equal(flightDetail(c),0)
})

test('ground keeps the original draw arguments including focus and streaming flags',async()=>{
 const city=fixture(),calls=[]
 city.film={grade:createFilmGrade()}
 city.render=(...args)=>{calls.push(args);return 42}
 const map=createMapPipeline(city,{nav:{}})
 assert.equal(await map.ready,false)
 assert.throws(()=>createMapPipeline(city))
 assert.equal(map.backend,'webgl2')
 map.setQuality('cinema')
 assert.equal(map.render(12,.016,false,true,true),42)
 assert.deepEqual(calls,[[12,.016,false,true,true]])
 const grade=city.film.grade.uniforms.laneGrade.value
 assert.equal(grade.y,0)
 assert.equal(grade.z,1)
 map.render(12.1,.01)
 assert.ok(grade.y>0)
 map.setQuality('fine')
 map.render(12.2,.01)
 assert.equal(grade.z,0)
 assert.equal(calls.length,3)
 map.dispose()
})

test('unchanged env references, day/night key handover, weather and fog-free flight',()=>{
 const city=fixture(),u=city.uniforms,root=new T.Scene(),seen=[]
 const map=createMapPipeline(city,{nav:{}})
 const pipe=createPipeline({city,root})
 city.renderFlight=(...args)=>seen.push(args)
 const {env}=pipe,refs={...env}
 assert.equal(env.night,u.night)
 assert.equal(env.rain,u.rain)
 const key=root.children.find(o=>o.isDirectionalLight)
 let noon,storm
 for(const hour of [0,5.99,6,6.01,12,18,23.99]){
   for(const weather of Object.values(skies)){
     const s={...daylight(hour),...weather}
     u.night.value=s.night
     u.rain.value=s.rain
     pipe.update({time:26,x:4,y:31,z:54,speed:39},s)
     for(const k in refs)assert.equal(refs[k],env[k])
     assert.ok(Math.abs(env.sun.value.length()-1)<1e-6)
     assert.ok(env.sun.value.distanceTo(new T.Vector3(s.keyX,s.keyY,s.keyZ).normalize())<1e-6)
     assert.ok(env.haze.value.equals(u.mist.value))
     assert.equal(env.power.value,.5)
     assert.equal(env.time.value,26)
     assert.deepEqual(env.pilot.value.toArray(),[4,31,54])
     assert.equal(root.fog,null)
     if(hour===6 || hour===18)assert.equal(key.intensity,0)
     if(hour===12 && weather===skies.clear)noon=key.intensity
     if(hour===12 && weather===skies.rain)storm=key.intensity
   }
 }
 assert.ok(noon>storm && storm>0)
 pipe.draw(.014)
 assert.deepEqual(seen,[[root,.014]])
 pipe.dispose()
 pipe.dispose()
 assert.equal(root.children.length,0)
 map.dispose()
})

test('temporary surface materials are restored on a shared renderer exception',()=>{
 const mesh={material:{name:'original'}},original=mesh.material,proxy={}
 assert.throws(()=>substitute([{mesh,original,proxy}],()=>{
   assert.equal(mesh.material,proxy)
   throw new Error('renderer exception')
 }),/renderer exception/)
 assert.equal(mesh.material,original)
})
