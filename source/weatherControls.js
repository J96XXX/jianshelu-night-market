import {skies,weatherIds} from './climate.js'

export function weatherControls(state,id,hud){
 const {climate}=state
 const choices=weatherIds.map(mode=>{
   const button=document.createElement('button')
   button.textContent=skies[mode].name
   button.onclick=()=>setWeather(mode)
   id('skyChoices').append(button)
   return button
 })
 function showWeather(){
   state.weather=climate.mode
   choices.forEach((b,i)=>b.setAttribute('aria-pressed',String(weatherIds[i]===climate.mode)))
   id('lockWeather').setAttribute('aria-pressed',String(climate.locked))
   id('lockWeather').textContent=climate.locked?'已锁定':'锁定天气'
   id('skyMode').textContent=climate.locked?'已锁定 · '+skies[climate.mode].name:'随机轮替 · '+skies[climate.mode].name
 }
 function setWeather(mode){
   if(climate.select(mode))showWeather()
   return climate.mode
 }
 function cycleWeather(){
   setWeather(weatherIds[(weatherIds.indexOf(climate.mode)+1)%weatherIds.length])
   hud.toast('天气 · '+skies[climate.mode].name+(climate.locked?'　已锁定':'　稍后随机轮替'))
 }
 id('lockWeather').onclick=()=>{climate.lock(!climate.locked);showWeather()}
 id('autoWeather').onclick=()=>{climate.resume();showWeather()}
 showWeather()
 return {setWeather,cycleWeather,showWeather}
}
