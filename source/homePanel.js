import {species,grades} from './anglingRules.js'
import {coats,shoeColors,wearable} from './goods.js'
import {limits} from './inventory.js'

export function catalog({records,prices}){
 return species.map((s,i)=>{
   const kg=records[s.id]||0
   const best=grades.map((_,j)=>prices[s.id]?.[j]||0)
   return {i,kg,best,known:!!kg||best.some(Boolean),...s}
 })
}
const color=hex=>'#'+hex.toString(16).padStart(6,'0')
const profiles=[
 'M3 13L18 19Q26 7 49 10Q65 11 72 21Q58 35 29 29L18 24L4 30L8 21Z',
 'M4 10L19 19L27 9L42 3L53 6L50 9Q66 10 72 22Q59 36 38 35L21 26L4 33L9 21Z',
 'M1 33Q14 29 25 20Q48 3 74 16L71 20Q46 17 27 26Q10 35 1 33',
 'M2 12L16 18L28 14L32 6L42 12L47 6L56 11L73 19L68 24Q50 33 27 27L16 23L3 30L6 21Z',
 'M3 13L16 17L32 6L36 9L41 5L45 9L51 5L57 11Q70 13 74 25L67 25L71 29Q49 39 23 26L14 25L3 29Z',
 'M2 8L19 18L31 9L48 4L58 8L57 11Q68 14 72 23Q51 40 30 31L19 25L1 35L8 21Z'
]
const node=(tag,text,cls)=>{
 const el=document.createElement(tag)
 if(text)el.textContent=text
 if(cls)el.className=cls
 return el
}
function fishCard(s){
 const row=node('div','','fishEntry'+(s.known?' logged':''))
 const art=node('i')
 art.style.color=s.known?color(s.color):'#061922'
 art.innerHTML='<svg viewBox="0 0 76 42"><path fill="currentColor" d="'+profiles[s.i]+'"/>'+
   (s.known?'<path d="M21 21Q36 14 55 16M54 15Q51 22 55 26" fill="none" stroke="#fff8"/><circle cx="62" cy="18" r="2" fill="#142633"/>':'')+'</svg>'
 const name=node('b',s.known?s.name:'未捕获 · 0'+(s.i+1))
 const stat=node('span',s.known?s.kg?'最重 '+s.kg.toFixed(2)+' kg':'重量待记录':'？')
 const stars=node('small')
 if(s.known){
   if(!s.best.some(Boolean))stars.textContent='旧纪录 · 品质待记录'
   else s.best.forEach((v,i)=>stars.append(node('span',grades[i]+(v?' ¥'+v:' —'),v?'grade'+i:'')))
 }else stars.textContent='等待首次上钩'
 row.append(art,name,stat,stars)
 return row
}
export function homePanel(id,state,fishing,cue){
 const panel=id('homePanel'),list=id('homeList'),hint=id('homeHint')
 function open(w){
   panel.hidden=false
   list.scrollTop=0
   const closet=w.activity==='robe'
   id('panelName').textContent=closet?'我的衣柜':'钓鱼图鉴'
   id('panelTag').textContent=closet?'卧室　/　穿搭':'丰城港　/　个人鱼获'
   if(closet){draw(w);return}
   const fish=catalog(fishing)
   list.replaceChildren(...fish.map(fishCard))
   const caught=fish.filter(s=>s.known).length
   id('panelTotal').textContent=caught+' / '+fish.length+' 种'
   const kg=Math.max(...fish.map(s=>s.kg))
   hint.textContent=kg?'最重 '+kg.toFixed(2)+' kg　·　各品质显示最高售价':
     caught?'重量待记录　·　各品质显示最高售价':'还没有鱼获，带上钓竿去水边试试吧'
 }
 let revision=0
 function draw(w,message){
   const version=++revision
   const pack=state.pack
   id('panelTotal').textContent='背包 '+pack.bag.length+' / '+limits.bag
   hint.textContent=(message||'衣鞋默认送到衣柜，也可在店内改放背包')+(pack.available?'':' · 存档不可写')
   const rows=[]
   function button(text,fn){
     const b=node('button',text)
     b.onclick=()=>{
       if(version!==revision||panel.hidden||state.watching!==w||w.phase!=='seated')return
       const msg=fn()
       w.leisure.change=w.leisure.time
       cue(2360,530,.26,.087,'noise')
       draw(w,msg)
     }
     return b
   }
   const reset=button('还原穿搭',()=>{pack.wear(null);return '已换回原来的衣服和鞋'})
   const base=node('div','','wearEntry base')
   base.append(node('b','日常原装'),reset)
   rows.push(base)
   for(const key of ['closet','bag','vault']){
     for(const g of pack[key].filter(wearable)){
       const row=node('div','','wearEntry'+(pack.worn(g)?' dressed':''))
       const icon=node('i')
       const coat=coats[g.name]
       icon.style.color=color(coat||shoeColors[g.name])
       icon.innerHTML='<svg viewBox="0 0 40 40"><path fill="currentColor" stroke="#ffffff88" d="'+
         (coat?'M12 5L5 10L1 24L7 26L11 17V35H29V17L33 26L39 24L35 10L27 5Q20 15 12 5ZM20 11V35':
         'M3 12L15 16L20 11L28 21L37 25V31H3ZM3 27H37')+'"/></svg>'
       const desc=node('b',g.name)
       desc.append(node('small',({bag:'背包',closet:'衣柜',vault:'二楼'})[key]+(pack.worn(g)?' · 已穿':coat?' · 护体':' · 加速')))
       row.append(icon,desc)
       if(key!=='vault')row.append(button(pack.worn(g)?'脱下':'穿上',()=>{
         pack.wear(g)
         return (pack.worn(g)?'已穿上':'已脱下')+g.name
       }))
       row.append(button(key==='closet'?'取出':'存入',()=>pack.shelve(key,g)?
         g.name+(key==='closet'?'已放入背包':'已挂进衣柜'):'背包已满，请先腾出空格'))
       rows.push(row)
     }
   }
   const pos=list.scrollTop
   list.replaceChildren(...rows)
   list.scrollTop=pos
 }
 return {open,close(){panel.hidden=true;list.replaceChildren()}}
}
