import {refillQuote,reserveLimit} from './fireControl.js'
import {wearable} from './goods.js'
import {limits,category,huntPrice} from './inventory.js'
import {grades} from './anglingRules.js'
import {id,icon} from './hud.js'

const tabs=['全部','武器','食物','材料','鱼获','用品']
const pictograms={
 食物:'M7 15h22a11 11 0 0 1-22 0M12 28h12M13 11l2-5m3 5 2-5m3 5 2-5',
 材料:'M7 29l11-12a8 8 0 0 1 9-11l-5 6 3 3 6-5a8 8 0 0 1-10 12L10 32Z',
 鱼获:'M5 11l7 5q10-11 20 2-10 13-20 2l-7 5Zm19 4v6m3-4v1',
 用品:'M6 12h24v17H6zM13 12V7h10v5M6 19h24m-13-2h2v4h-2z'
}
const node=(tag,t,cl)=>{
 const e=document.createElement(tag)
 if(t)e.textContent=t
 if(cl)e.className=cl
 return e
}
export function packView({state,action,sound,show,close,detail,use,putAway,weapons,resetOutfit}){
 const pack=state.pack
 let revision=0
 // A tap queued before a redraw belongs to the old item, mode and confirmation.
 function button(text,fn,cl){
   const b=node('button',text,cl),version=revision
   b.onclick=()=>{if(active&&version===revision)fn()}
   return b
 }
 let active=false,dual=false,filter=0,mode='',pending=null
 const worn=g=>state.wornCoat===g.name||state.wornShoe===g.name
 const select=(m,t=0)=>{
   mode=m;filter=t;pending=null
   id('options').scrollTop=id('locker').scrollTop=0
   draw()
 }
 function open(vault){
   show('','','',[])
   active=true;dual=vault
   id('sheet').classList.add('packing')
   id('sheet').classList.toggle('storing',dual)
   select(dual?'存取':'使用')
 }
 function hide(){
   if(!active)return
   active=false;pending=null
   id('sheet').classList.remove('packing','storing')
 }
 function describe(g){
   if(weapons[g.gun]?.fixed)return '常备 · 不占格'
   if(g.gun)return '弹匣 '+state.ammo[g.gun]+' / '+weapons[g.gun].capacity+' · 备弹 '+state.reserve[g.gun]+' / '+reserveLimit(g.gun)
   if(g.kind==='ammo')return '弓箭消耗品 · 可堆叠 24'
   if(g.kind==='fish')return grades[g.grade]+' '+g.kg.toFixed(2)+' kg'+(g.extra?' · '+g.extra:'')+' · ¥'+g.value
   if(huntPrice(g))return (g.hp?'生命 +'+g.hp+' · 提神 · ':'')+'每份 ¥'+huntPrice(g)
   return detail(g)
 }
 function move(key,g){
   if(!pack.transfer(key,g)){
     draw(key==='bag'?'武器库已满，先取出物品':'背包已满，先存入物品')
     return false
   }
   if(key==='bag'&&g.name===state.inHand?.name)putAway()
   return true
 }
 function choose(key,g){
   if(!active||pending||!(pack[key].includes(g)||g.fixed&&mode==='使用'))return
   if(worn(g)&&mode!=='使用'){draw('请先点击「还原穿搭」');return}
   if(mode==='存取'){
     if(move(key,g)){sound.click();draw((key==='bag'?'已存入 ':'已取出 ')+g.name)}
   }else if(mode==='丢弃'){
     pending=g
     draw()
   }else if(g.gun){
     if(state.seat){draw('请先起身再切换装备');return}
     if(key==='vault'&&!move(key,g))return
     putAway()
     action.equip(state.gun===g.gun?0:g.gun)
     if(dual)draw('当前装备 · '+weapons[state.gun].name)
     else close()
   }else if(g.kind==='fish'||g.kind==='pelt'||mode==='出售'){
     const value=pack.sell(g)
     sound.click();draw('已售出 '+g.name+'　+¥'+value)
   }else use(g)
 }
 function list(key){
   const left=key==='bag',box=id(left?'options':'locker'),items=pack[key]
   const title=id(left?'bagTitle':'vaultTitle')
   title.textContent=(left?'随身背包':'二楼武器库')+'　'+items.length+' / '+limits[key]
   title.classList.toggle('full',items.length===limits[key])
   const old=box.scrollTop
   const rows=[]
   const rowsToShow=left&&mode==='使用'?items.concat(weapons.flatMap((w,gun)=>w.fixed?[{...w,gun}]:[])):items
   for(const g of rowsToShow){
     if(mode==='出售'&&!huntPrice(g)&&g.kind!=='fish')continue
     const type=g.tool?'用品':category(g)
     if(filter&&type!==tabs[filter])continue
     const ready=g.gun===state.gun
     const verb=mode==='存取'?(left?'存入 →':'← 取出'):mode==='丢弃'?'丢弃':g.gun?(ready?'收起':left?'装备':'取出装备'):g.kind==='fish'||g.kind==='pelt'||mode==='出售'?'出售':huntPrice(g)?'食用':wearable(g)?worn(g)?'脱下':'穿戴':'使用'
     const row=button('',()=>choose(key,g),ready?'ready':'')
     const mark=node('i')
     mark.innerHTML=g.gun?icon(g.gun):'<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="'+pictograms[type]+'"/></svg>'
     const name=node('span',(ready?'◆ ':'')+g.name+(g.qty>1?' ×'+g.qty:''))
     name.append(node('small',describe(g)))
     row.append(mark,name,node('b',verb))
     rows.push(row)
   }
   if(!rows.length)rows.push(node('p',filter?'此分类暂无物品':left?'背包空空，去逛逛夜市吧':'暂无存放物品','emptyBin'))
   box.replaceChildren(...rows)
   box.scrollTop=old
 }
 function draw(message){
   revision++
   id('tag').textContent=dual?'恶搞之家  /  02':'随身物品'
   id('balance').textContent='金币 '+(state.coinsCollected||0)+'　·　余额 ¥'+state.money
   id('shopTitle').textContent=dual?'港湾武器库':'我的背包'
   id('handSlot').textContent='当前装备　'+weapons[state.gun].name
   const lead=message||(dual?mode==='装备'?'选择任一栏武器，库内武器将先取出':'点左栏存入，点右栏取出，每次一件':
      mode==='出售'?'选择肉、兽皮或鱼获，每次出售一件':mode==='丢弃'?'选择一件要丢弃的物品':'生命 '+state.hp+'　体力 '+Math.floor(state.stamina??100)+'　·　'+(state.seat?'桌边用餐 ×1.5':'每尾鱼占一格，背包满时新鱼自动出售'))
   id('lead').textContent=pack.available?lead:lead+'　·　仅本次有效，存档不可写'
   id('packTabs').replaceChildren(...tabs.map((t,i)=>button(t,()=>select(dual?'存取':mode,i),i===filter?'chosen':'')))
   list('bag')
   if(dual)list('vault')
   const actions=id('packActions')
   const switches=dual?['存取','装备']:['使用','丢弃']
   if(!dual&&(mode==='出售'||pack.bag.some(huntPrice)))switches.splice(1,0,'出售')
   const controls=switches.map(t=>button(t,()=>select(t,t==='装备'?1:0),mode===t?'chosen':''))
   const k=state.gun,quote=refillQuote(state)
   if(!pending&&quote){
     const {n,cost:price}=quote
     controls.push(button('备弹 +'+n+' ¥'+price,()=>{
       draw(pack.restock()?'已补充'+weapons[k].name+'备弹 · 现有 '+state.reserve[k]:'余额不足 · 拾取金币可同时补弹')
     }))
   }
   if(dual&&Number.isSafeInteger(state.arrows)&&state.arrows<24){
     const qty=Math.min(12,24-state.arrows)
     controls.push(button('补充箭矢 ×'+qty,()=>{
       if(!pack.add({kind:'ammo',ammo:'arrow',name:'箭矢',qty})){draw('背包已满，请先存入物品');return}
       pack.save();draw('补充箭矢 +'+qty+'　·　现有 '+state.arrows+' 支')
     }))
   }
   if(state.wornCoat||state.wornShoe)controls.push(button('还原穿搭',()=>{resetOutfit();draw('已换回原来的一身')}))
   if(dual){
     const missing=weapons.findIndex((_,i)=>!pack.has(i)&&!pack.vault.some(g=>g.gun===i))
     if(missing>0)controls.push(button('补领'+weapons[missing].name+' ¥30',()=>{
       draw(pack.replace(missing)?'已补领至武器库':state.money<30?'余额不足':'武器库已满')
     }))
   }
   if(pending){
     id('lead').textContent='确定丢弃 '+pending.name+' ×1？'+(pending.gun?'二楼补领需 ¥30':'')
     actions.replaceChildren(button('取消',()=>{pending=null;draw()}),button('确认丢弃',()=>{
       const g=pending
       pending=null
       if(pack.discard(g)){
         if(state.inHand?.name===g.name)putAway()
         sound.click();draw('已丢弃 '+g.name)
       }
     },'danger'))
   }else actions.replaceChildren(...controls)
 }
 function hotkey(code){
   if(!active)return false
   if(pending&&code==='Escape'){pending=null;draw()}
   else if(['KeyE','Escape','KeyB','KeyM','KeyQ'].includes(code))close()
   else if(/^Digit[1-9]$/.test(code))id('options').children[+code.at(-1)-1]?.click()
   return true
 }
 return {open,hotkey,hide}
}
