import {speechMotion} from './speechMotion.js'
import {Vector3} from 'three'
import {height} from './world.js'

// Project the speaker once per rendered frame. A patrol call or a voice
// behind the camera uses a stationary subtitle without a pointing tail.
export function speechView(state,camera){
 const get=id=>document.getElementById(id)
 const box=get('speech'),name=get('speechName'),words=get('words'),reply=get('reply')
 const score=get('rapport'),responses=get('responses'),push=get('pushBack')
 const animate=speechMotion()
 const head=new Vector3(),body=new Vector3()
 const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
 let last,stage,script
 return ()=>{
   const talk=state.social?.bubble
   if(state.modal){
     box.hidden=true
     last=null
     return animate(talk,state.time)
   }
   const clip=talk||state.dialogue?.bubble
   const waiting=!clip&&state.dialogue?.waitingFor
   const s=clip||(waiting&&waiting===state.speech?.p?null:state.speech)
   animate(s?.ended?null:s,state.time)
   const reaction=clip?.kind==='surrender'||clip?.kind==='report'
   const d=reaction||waiting&&waiting===state.dispute?.p?null:state.dispute
   box.hidden=!(d||s)||!!state.fishing&&clip?.kind!=='fishing'
   if(box.hidden){last=null;return}
   const p=s?s.p:d.p,t=state.time
   const target=d?.p||p
   if(last!==(s||d)||stage!==d?.stage||script!==s?.text){
     script=s?.text
     box.dataset.clip=s?.clip||''
     last=s||d
     stage=d?.stage
     name.textContent=s?.name||p?.name?.split(' · ')[0]||'巡逻值班室'
     words.textContent=s?.text||(d.stage==='shove'?'等巡逻员过来。':'你说怎么办？')
     reply.textContent=!reaction&&state.reply?'你　'+state.reply.text:''
     const change=s?.delta??(state.speech?.p===p?state.speech?.delta||0:0)
     score.style.color=change>0?'#a6eee0':''
     score.textContent=!reaction&&target===p&&p?.favor!=null?'好感 '+p.favor+(change?' ('+(change>0?'+':'')+change+')':''):''
     responses.hidden=!d
     push.hidden=d?.stage!=='warn'
   }
   if(!state.reply&&reply.textContent)reply.textContent=''
   const fade=s?.clock?1:s?Math.min((t-s.start)*9,d?1:(s.end-t)*5):1
   box.style.opacity=clamp(fade,0,1)
   if(p){
     const y=p.groundY??height(p.x,p.z),scale=p.actor.root.scale.y
     if(p.actor.head?.getWorldPosition){
       p.actor.head.getWorldPosition(head)
       head.y+=.34*scale
     }else head.set(p.x,y+1.94*scale,p.z)
     head.project(camera)
     // Near a stall the head alone can be cropped while the torso is in view.
     if(head.y>1.05)body.set(p.x,y+(p.sit?.82:1.22)*scale,p.z).project(camera)
   }
   const radio=!p||!!state.fishing||head.z>1||head.z< -1||Math.abs(head.x)>1.05||
     head.y< -1.05||head.y>1.05&&body.y>1.05
   box.classList.toggle('radio',radio)
   const edge=Math.min(innerWidth*.46,158)
   const x=radio?innerWidth/2:(head.x+1)*innerWidth*.5
   const left=clamp(x,edge,innerWidth-edge)
   box.style.left=left+'px'
   box.style.setProperty('--tip','calc(50% + '+clamp(x-left-7,-53,39)+'px)')
   // The CSS shift is capped by the available space above the anchor,
   // including long bilingual lines in landscape, without a layout read.
   const anchor=radio?.4:clamp((1-head.y)/2,Math.min(.45,126/innerHeight),.54)
   box.style.setProperty('--anchor',anchor*innerHeight+'px')
 }
}
