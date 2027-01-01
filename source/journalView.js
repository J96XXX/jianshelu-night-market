import {views,secrets,budget,vehicleStop,tableStop} from './journal.js'

const id=k=>document.getElementById(k)
function row(parent,tag,text,click,style){
 const el=document.createElement(tag)
 el.textContent=text
 if(click)el.onclick=click
 if(style)el.className=style
 parent.append(el)
 return el
}

export function journalView(world,state,bag,hud){
 const j=state.journal,box=id('entries'),book=id('journal')
 let page=0,index=0,title=''
 const line=(text,style)=>row(box,'div',text,null,style)
 const button=(text,click,style)=>row(box,'button',text,click,style)
 function guide(stop,stall,precise){
   hud.navigate(stop,stall,precise)
   id('resume').click()
 }
 function header(){
   id('ticketTitle').textContent=title||'漫游纪念票'
   id('journalName').textContent='剑邑漫游册 · '+(title||'集印 '+(j.prints.size+j.hidden.size)+'/'+(views.length+secrets.length))
 }
 function prints(){
   const tiles=line('','tiles'),all=[...views,...secrets]
   const found=i=>i<views.length?j.prints.has(i):j.hidden.has(i-views.length)
   all.forEach(([stamp,name],i)=>{
     const done=found(i),label=i<views.length||done?name:'隐藏 '+(i-views.length+1)
     const tile=row(tiles,'button','',()=>{
       index=i
       for(const t of tiles.children)t.setAttribute('aria-pressed',String(t===tile))
       describe()
     },done?'ink':'')
     row(tile,'b',done?stamp:'·')
     row(tile,'span',label)
     tile.setAttribute('aria-pressed',String(i===index))
   })
   const info=line('','note')
   function describe(){
     const entry=all[index],i=index-views.length
     info.replaceChildren()
     row(info,'div',found(index)?entry.at(-1):(i<0?'靠近景点收下风物印，解锁一行街景小记。':entry[2]))
     const [,name,x,z]=views[i<0?index:[2,3,0,6][i]]
     const stop=i===2?tableStop(world,state.player):[name,z,x]
     row(info,'button','导航 · '+stop[0],()=>guide(stop,null,i===2))
   }
   describe()
 }
 function vehicles(){
   line('乘车票 '+j.rides.size+'/'+j.models.length+' · 上车即收录，同款合票。点车型导航到车旁。')
   for(const name of j.models){
     const owned=j.rides.has(name)
     const prefix=owned?'✓　':'○　'
     if(name==='滑板'){
       line(prefix+name+' · 在空地点滑板或按 K',owned?'ink':'')
       continue
     }
     const stop=vehicleStop(world,state.player,name)
     if(stop)button(prefix+name+'　↗',()=>guide(stop,null,true),owned?'ink':'')
     else line(prefix+name+' · 暂无空位',owned?'ink':'')
   }
 }
 function medals(){
   const list=j.titles(bag)
   line('成就 '+list.filter(a=>a.done).length+'/'+list.length+' · 点击已达成的称号换票面，再点卸下。')
   for(const a of list){
     const el=button((title===a.name?'佩戴中 · ':a.done?'✓　':'')+a.name,()=>{
       if(!a.done)return
       title=title===a.name?'':a.name
       header()
       render()
     },a.done?'ink':'')
     el.disabled=!a.done
     row(el,'small',a.goal+'　'+a.n+'/'+a.total)
   }
 }
 function ledger(){
   const c=j.cash,{door,need,picks,total,earned,coins,other,shortfall,net}=budget(world,state)
   line('开局 ¥'+c.start+'　收入 ¥'+earned+'　余额 ¥'+state.money,'ink')
   line('摊位返现 +'+c.rebates+' · 卖鱼 +'+c.fish+' · 金币 +'+coins)
   if(c.hunting)line('林地猎获 +'+c.hunting)
   if(c.festival||c.courier)line('点灯 +'+(c.festival||0)+' · 跑腿 +'+(c.courier||0))
   line('故事、气球与对局 +'+(other-(c.hunting||0)-(c.festival||0)-(c.courier||0))+' · 消费 −'+c.shopping+' · 罚单 −'+c.fines)
   if(bag.count)line('鱼篓另有 ¥'+bag.value+' 未入账，可在图鉴旁出售。')
   line('进店 '+j.shops.size+'/'+world.doors.length+' · 摊位首购 '+state.tasted.size+'/'+world.stalls.length,'ink')
   if(door)button('未访店铺 · '+door.name+'　↗',()=>guide([door.name,door.z,door.side*6.17]))
   if(!need){line('已尝遍整条街，十五轮返现全部到账。');return}
   line('再尝 '+need+' 摊返 ¥30 · 现营业低价组合','ink')
   if(picks.length===need){
     line('合计 ¥'+total+' · 返现后净变动 '+(net>=0?'+':'−')+'¥'+Math.abs(net))
     if(shortfall)line('下单前还差 ¥'+shortfall+(bag.value>=shortfall?'，卖出鱼篓即可凑齐。':'，可先卖鱼或参加免费小游戏。'))
     else line('当前余额够用，按此组合结算后余 ¥'+(state.money+net)+'。')
   }else line('当前只开 '+picks.length+' 家未尝摊，稍后再来。')
   for(const {s,g} of picks)
     button(s.name+' · '+g.name+' ¥'+g.cost+'　↗',()=>guide([s.name,s.z,s.x],s))
 }
 const tabs=['风物','载具','成就','账本'].map((name,i)=>
   row(id('pages'),'button',name,()=>{page=i;render()}))
 function render(){
   header()
   if(!book.open)return
   tabs.forEach((el,i)=>el.setAttribute('aria-pressed',String(i===page)))
   box.replaceChildren()
   ;[prints,vehicles,medals,ledger][page]()
   line('漫游册仅限本次，鱼种与品质纪录沿用本机图鉴。','scope')
 }
 book.ontoggle=()=>{if(book.open)render()}
 return render
}
