import * as T from 'three'
import {createSky} from './sky.js'
import {flightDetail,qualityControl} from './quality.js'
import {createBackend} from './backend.js'
import {substitute} from './surfaces.js'

export {createFilmGrade} from './film.js'
export {profiles,compactDisplay} from './quality.js'

const maps=new WeakMap(),rigs=new WeakMap()

// One owner per city, created by the host after buildCity. Never install a
// render loop, change the stage context, or advance simulation during fallback.
export function createMapPipeline(city,{nav=globalThis.navigator}={}){
 if(maps.has(city))throw new Error('Map pipeline already installed')
 const quality=qualityControl(city,nav)
 const gpu=createBackend(city,nav?.gpu)
 const grade=city.film?.grade
 function draw(root,inside,render,native=true){
   const profile=quality.profile
   grade?.update(profile,!!root,inside)
   const pairs=gpu.prepare(native?root:null)
   return pairs?substitute(pairs,render):render()
 }
 const map={
   get ready(){return gpu.ready},
   get backend(){return gpu.backend},
   get fallbackReason(){return gpu.reason},
   get profile(){return quality.profile},
   setQuality:quality.select,
   cycle:quality.cycle,
   render(time,seconds,allowDof=true,inside=false,busy=false){
     // Recalled and parked armor shares ground lighting even before
     // takeoff and after the flight sky stops updating.
     const env=rigs.get(city)
     if(env){
       env.time.value=time
       env.power.value=0
       env.detail.value=flightDetail(city)
       if(city.uniforms.keyDirection)env.sun.value.copy(city.uniforms.keyDirection.value)
     }
     return draw(null,inside,()=>city.render(time,seconds,allowDof,inside,busy))
   },
   renderFlight(root,seconds,native){
     return draw(root,false,()=>city.renderFlight(root,seconds),native)
   },
   releaseFlight:gpu.releaseFlight,
   dispose(){
     if(maps.get(city)!==map)return
     maps.delete(city)
     gpu.dispose()
   }
 }
 maps.set(city,map)
 return map
}

// Existing v1-v3 entry. Flight-only hosts keep the original WebGL2 path.
export function createPipeline({city,root}){
 const u=city.uniforms
 const env={time:{value:0},night:u.night,rain:u.rain,detail:{value:0},
   sun:{value:new T.Vector3(0,1,0)},haze:{value:new T.Color()},pilot:{value:new T.Vector3()},power:{value:0}}
 const sky=createSky(root,u,env)
 rigs.set(city,env)
 let disposed=false,native=true
 return {
   get backend(){return maps.get(city)?.backend??'webgl2'},
   env,
   update(f,state){
     // Rooftop walks reuse this scene with a pedestrian focus (no fold).
     native=f.fold!=null
     env.time.value=f.time
     env.pilot.value.set(f.x,f.y,f.z)
     env.power.value=f.speed/78
     env.detail.value=flightDetail(city)
     sky.update(state)
   },
   draw(seconds){
     const map=maps.get(city)
     return map?map.renderFlight(root,seconds,native):city.renderFlight(root,seconds)
   },
   dispose(){
     if(disposed)return
     disposed=true
     if(rigs.get(city)===env)rigs.delete(city)
     sky.dispose()
     maps.get(city)?.releaseFlight()
   }
 }
}
