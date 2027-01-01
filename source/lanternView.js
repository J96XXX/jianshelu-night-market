import {lights,prizes,perks} from './lanterns.js'
import {tableStop,views} from './journal.js'
import {menuFor} from './goods.js'
import {available} from './streetGames.js'

const id=k=>document.getElementById(k)
function row(parent,tag,text,cls='',click){
 const el=document.createElement(tag)
 el.className=cls
 el.textContent=text
 if(click)el.onclick=click
 parent.append(el)
 return el
}
const hints=['跟金线走近拱门','任意摊位均可，回头客也算','入座后打开背包吃喝',
 '沿街走到银行门口','到广场踩上滑板再跳','找青色菱形，互动开局',
 '沿海滨路到港口','水边装备钓竿，蓄力抛竿','在群岛大桥桥头可快速通行',
 '空格隔位传一次','带着金币冲过终点','选安全车道，冲刺上坡']
const chapters=['街口','街坊','海风','对局']
export function festivalView(world,state,hud,matches,sound){
 const f=state.festival,book=id('festival'),box=id('lanternList')
 let panel=0,chapter=0
 function resume(){id('resume').click()}
 function nearest(list,q=x=>x){
   const dist=o=>Math.hypot(o.x-state.player.x,o.z-state.player.z)
   return list.sort((a,b)=>dist(q(a))-dist(q(b)))[0]
 }
 function route(i){
   if(i>=9){resume();matches.open(['bomb','bridge','cars'][i-9]);return}
   let target,stall
   if(i===1){
     stall=nearest(world.stalls.filter(s=>!s.closed&&menuFor(s).some(g=>g.cost<=state.money&&state.pack.canTakeFood(g))))
     if(!stall)return show('先检查背包余量、营业时间与余额。可从背包吃喝腾位。')
     target=[stall.name,stall.z,stall.x]
   }else if(i===2)target=tableStop(world,state.player)
   else if(i===5){
     const host=nearest(state.hosts.filter(p=>available(p.game,state.climate.sky.hour)),p=>p.storyDef)
     if(!host)return show('街坊正在休息，换个时间再来。')
     const p=host.storyDef
     target=[host.game.title+' · '+p.name,p.z,p.x]
   }else if(i===8)target=['白塔观景台',f.tower.z,f.tower.x]
   else{
     const [,name,x,z]=views[({0:0,3:1,4:2,6:6,7:6})[i]]
     target=[name,z,x]
   }
   hud.navigate(target,stall,i===2)
   f.track(i)
   resume()
 }
 function drawLights(){
   const progress=row(box,'div','','flPath')
   const earned=f.count()
   for(let i=0;i<4;i++){
     const el=row(progress,'span',(i+1)*3+' 灯',earned>=(i+1)*3?'lit':'')
     row(el,'b',i<f.data.claimed?'已领':'+¥'+prizes[i])
   }
   if(earned<12&&!f.due())row(box,'small','再点 '+(3-earned%3)+' 灯领 ¥'+prizes[f.data.claimed]+' · 可跨页混搭')
   if(earned===12&&!f.due())row(box,'div','十二灯齐 · 全部 ¥56 已领取','flCaption')
   const nav=row(box,'div','','flTabs')
   chapters.forEach((name,k)=>{
     const n=[0,1,2].filter(i=>f.done(k*3+i)).length
     const el=row(nav,'button',name+' '+n+'/3','',()=>{chapter=k;show()})
     el.setAttribute('aria-pressed',String(chapter===k))
   })
   for(let i=chapter*3;i<chapter*3+3;i++){
     const done=f.done(i),active=i===f.tracking
     const el=row(box,'button',(done?'✓　':active?'◆　':'○　')+lights[i],done?'flDone':'flTask',()=>route(i))
     row(el,'small',hints[i]+(i>=9?'　开局 ›':active?'　追踪中':'　导航 ↗'))
   }
   row(box,'small','任选顺序，每三灯领奖。点亮和升级随背包保存。')
   if(f.tracking>=0)row(box,'button','取消目标追踪','',()=>{f.cancelTrack();show()})
 }
 function reward(){
   if(f.due()){
     const expected=f.data.claimed
     row(box,'button','领取灯会奖　+¥'+f.due(),'flClaim',()=>{
       const value=f.claim(expected)
       if(value){sound.click();show('灯会奖 +¥'+value+' · 余额 ¥'+state.money)}
     })
   }
 }
 function drawJobs(){
   const job=f.job
   row(box,'div','趁热送达 · 连单加成 +¥'+2*f.chain,'flCaption')
   if(job){
     row(box,'div',f.objective()+'　/　'+job.distance+' 米')
     row(box,'button','继续导航 · '+(job.until==null?job.s.name:job.drop.name),'flClaim',()=>{f.pin();resume()})
     row(box,'button','取消本单'+(job.until!=null?' · 中断连单':''),'',()=>{f.cancel();show('已取消，不扣钱。')})
   }else{
     const bill=f.receipt
     if(bill)row(box,'small','上单 · '+bill.name+'　到账 ¥'+bill.amount+'（小费 ¥'+bill.tip+'）− 餐费 ¥'+bill.cost+'，净额 '+(bill.net>=0?'+':'−')+'¥'+Math.abs(bill.net)+'，另计摊位返现')
     let offered=false
     for(const long of [false,true]){
       const order=f.offer(long)
       if(!order)continue
       offered=true
       const {s,cost,drop,distance,seconds,base,tip}=order
       const btn=row(box,'button',(long?'长途':'短途')+' · '+s.name+' → '+drop.name,'flTask',()=>{
         if(f.start(long,order))resume()
         else show('摊位或余额有变，请重新选单。')
       })
       row(btn,'small',order.goods.name+' ¥'+cost+' 起 · '+distance+' 米 · 底薪 ¥'+base+' · '+seconds+' 秒内 +¥'+tip)
     }
     if(!offered)row(box,'div','暂无可接单。检查营业时间和背包，吃喝腾位或卖鱼补足余额。')
   }
   row(box,'small','买任意一份后开始计时。小吃归你，摊主另备外送。靠近终点自动交单，可骑车。超时拿底薪，连单小费重算，上限加 ¥4。订单和连单仅限本次。')
 }
 function drawShop(){
   row(box,'div','余额 ¥'+state.money+'　·　一次买入，永久生效','flCaption')
   perks.forEach(([title,cost,detail],i)=>{
     const owned=f.data.gear&(1<<i)
     const b=row(box,'button',title+'　'+(owned?'已装备':'¥'+cost),'flTask',()=>{
       if(f.buy(i)){sound.click();show(title+' 已装备 · 余额 ¥'+state.money)}
     })
     b.disabled=!!owned||state.money<cost
     row(b,'small',detail+(state.money<cost&&!owned?' · 差 ¥'+(cost-state.money):''))
   })
   row(box,'small','拾到的金币会自动计入余额。收入和开销见漫游册账本。')
 }
 function show(message=''){
   if(message)state.refreshJournal?.()
   const label=f.due()?'可领 ¥'+f.due():f.job?'跑腿中':'跑腿 · 升级'
   id('lanternStatus').textContent=f.count()+'/12　'+label
   if(!book.open)return
   box.replaceChildren()
   const nav=row(box,'div','','flTabs')
   ;['点灯','接单','小铺'].forEach((label,i)=>{
     const b=row(nav,'button',label,'',()=>{panel=i;show()})
     b.setAttribute('aria-pressed',String(i===panel))
   })
   if(!state.pack.available||message)row(box,'div',message+(state.pack.available?'':' · 未存盘，仅本次有效'),'flInfo')
   reward()
   ;[drawLights,drawJobs,drawShop][panel]()
 }
 book.ontoggle=()=>show()
 return show
}
