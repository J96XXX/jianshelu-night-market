// Simulation time for movement is capped separately. One active real hour is a day.
export const SPEED=24
const DAY=86400
const key='jl.weather.v1'
export const skies={
 clear:  {name:'晴',   clouds:.12,rain:0,  fog:0,  wet:0},
 cloudy: {name:'多云', clouds:.68,rain:0,  fog:.06,wet:0},
 drizzle:{name:'微雨', clouds:.77,rain:.36,fog:.15,wet:.62},
 rain:   {name:'大雨', clouds:1,  rain:1,  fog:.32,wet:1},
 fog:    {name:'雾',   clouds:.56,rain:0,  fog:1,  wet:.18}
}
export const weatherIds=Object.keys(skies)
const fields=['clouds','rain','fog','wet']
const mix=(a,b,t)=>a+(b-a)*t
function smooth(a,b,x){
 const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
 return t*t*(3-2*t)
}

export function daylight(hour,out={}){
 // Equinox path tilted south. The moon rises opposite the setting sun.
 const angle=(hour-6)*Math.PI/12
 const h=Math.sin(angle),x=Math.cos(angle)
 const day=smooth(-.23,.29,h)
 const swap=2*smooth(-.085,.085,h)-1
 out.hour=hour
 out.sunX=x
 out.sunY=.88*h
 out.sunZ=Math.sqrt(1-.88*.88)*h
 out.night=1-day
 out.warm=1-smooth(.02,.38,Math.abs(h-.035))
 out.lamps=1-smooth(-.15,.13,h)
 // Cross the horizon with a weak key and no directional shadow at handover.
 out.keyX=x*swap
 out.keyY=.06+.88*h*swap
 out.keyZ=.035+out.sunZ*swap
 out.direct=smooth(.018,.24,Math.abs(h))
 return out
}

export function clockText(seconds){
 const minutes=Math.floor((seconds+1e-7)/60)%1440
 return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0')
}

export function createClimate({storage,random=Math.random,startHour=20,previewWeather}={}){
 let mode='clear',locked=false
 const preview=weatherIds.includes(previewWeather)
 if(preview)mode=previewWeather
 else try{
   storage??=globalThis.localStorage
   const saved=JSON.parse(storage?.getItem(key)??'null')
   if(weatherIds.includes(saved?.mode)&&typeof saved.locked==='boolean'){
     mode=saved.mode
     locked=saved.locked
   }
 }catch{} // file: origins and private storage may deny access.
 let seconds=startHour*3600%DAY,carry=0
 const sky=daylight(seconds/3600)
 for(const k of fields)sky[k]=skies[mode][k]
 let from,age=0,duration=0,remaining=interval()
 function interval(){return 105+random()*135}
 function save(){
   if(preview)return
   try{storage?.setItem(key,JSON.stringify({mode,locked}))}catch{}
 }
 function change(next,span){
   if(next!==mode){
     from={...sky}
     mode=next
     age=0
     duration=span
   }
   remaining=interval()
   save()
 }
 function roll(){
   // Weight clear and broken cloud more heavily, never roll the same target.
   const options=['clear','clear','clear','cloudy','cloudy','drizzle','drizzle','rain','fog'].filter(x=>x!==mode)
   change(options[Math.floor(random()*options.length)],12)
 }
 function select(next){
   if(!weatherIds.includes(next))return false
   change(next,4)
   return true
 }
 function lock(value){
   locked=!!value
   remaining=interval()
   save()
 }
 function resume(){
   locked=false
   roll()
 }
 function advance(dt){
   if(!Number.isFinite(dt)||dt<=0)return
   // Compensate the sum so fractional frame steps reach midnight on the
   // same frame as an equivalent long step, including at 60/90/120 Hz.
   const delta=dt*SPEED-carry
   const next=seconds+delta
   carry=(next-seconds)-delta
   seconds=next%DAY
   daylight(seconds/3600,sky)
   // Subdivide only at random events, including when frames are far apart.
   while(dt>0){
     const step=locked?dt:Math.min(remaining,dt)
     if(from){
       age+=step
       const target=skies[mode]
       const drying=target.wet<from.wet?32:0
       for(const k of fields){
         const span=duration+(k==='wet'?drying:0)
         sky[k]=age>=span?target[k]:mix(from[k],target[k],smooth(0,span,age))
       }
       if(age>=duration+drying)from=null
     }
     dt-=step
     if(!locked&&(remaining-=step)<=0)roll()
   }
 }
 return {sky,advance,select,lock,resume,get seconds(){return seconds},
   get locked(){return locked},get mode(){return mode}}
}

// Keep the original rain and crepuscular tables. The catch is fixed at cast time.
export function fishingPeriod(sky){
 if(sky.rain>.16)return 'rain'
 if(sky.warm>.38)return 'dusk'
 return sky.night>.5?'night':'day'
}
