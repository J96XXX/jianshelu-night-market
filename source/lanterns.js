import {menuFor} from './goods.js'
import {views} from './journal.js'

// Only earned lights, claimed milestones and purchases live in the wallet.
// Active courier bags and consecutive tips belong to this outing.
export const lights=[
 '穿过街口花拱门','在摊位买一份小吃','坐街边餐桌吃喝',
 '逛银行路段','在广场跳一次滑板','赢一场街坊小游戏',
 '走上中央栈桥','钓上一条鱼','到西礁岛白塔观景台',
 '传炸弹进前三','独木桥成功过桥','躲车登顶'
]
export const prizes=[6,10,16,24]
export const perks=[
 ['拾金扣',18,'金币吸附距离 1.85 → 3 米'],
 ['保温袋',26,'吃喝增益延长 50%']
]
const bits=n=>{let count=0;for(;n;n&=n-1)count++;return count}
export function readLanterns(raw){
 const valid=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max?n:0
 const mask=valid(raw?.mask,4095)
 return {mask,claimed:valid(raw?.claimed,Math.floor(bits(mask)/3)),gear:valid(raw?.gear,3)}
}
const gap=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z)
const stop=s=>[s.name,s.z,s.x]
export function festival(world,state,tower){
 const data=state.lanterns??=readLanterns()
 const done=i=>!!(data.mask&(1<<i))
 const count=()=>bits(data.mask)
 const due=()=>Math.floor(count()/3)>data.claimed?prizes[data.claimed]:0
 let next=0,job=null,chain=0,last=-1,tracked=-1,notice='',guide,clear,receipt=null
 let routes
 // The two distances and the stock list are static. Player position,
 // opening hours, prices within reach and remaining bag space are live.
 function prepare(){
   const drops=views.slice(0,3).map(([,name,x,z])=>({name,x,z}))
   routes=world.stalls.map(s=>{
     const pair=[null,null]
     for(const drop of drops){
       const distance=Math.round(gap(s,drop))
       const k=distance>=105?1:0
       if(!k&&(distance<22||distance>90)||pair[k]&&pair[k].distance<=distance)continue
       pair[k]={drop,distance}
     }
     return {s,pair,stock:menuFor(s).slice().sort((a,b)=>a.cost-b.cost)}
   })
 }
 function cancelTrack(){
   if(tracked>=0)clear?.(null)
   tracked=-1
 }
 const note=t=>{notice=t}
 const record=(amount,kind)=>{
   state.money+=amount
   const ledger=state.journal.cash
   ledger[kind]=(ledger[kind]||0)+Math.abs(amount)
   state.pack.save()
 }
 function light(i,save=true){
   if(!Number.isInteger(i)||i<0||i>=lights.length||done(i))return
   data.mask|=1<<i
   if(i===tracked)cancelTrack()
   note('点灯 '+count()+'/12 · '+lights[i]+(due()?' · 菜单领奖':''))
   // Passive sightings can share the inventory's one-second flush,
   // avoiding a synchronous storage write on the landmark frame.
   if(save){
     if(i===0||i===3||i===6||i===8)state.pack.scheduleSave()
     else state.pack.save()
   }
   return true
 }
 function claim(expected){
   const value=due()
   if(!value||data.claimed!==expected)return 0
   data.claimed++
   record(value,'festival')
   return value
 }
 function buy(i){
   if((i!==0&&i!==1)||(data.gear&(1<<i))||state.money<perks[i][1])return false
   data.gear|=1<<i
   record(-perks[i][1],'shopping')
   return true
 }
 function offer(long=false){
   if(!routes)prepare()
   let best,score=Infinity,goods
   for(const candidate of routes){
     const {s,stock,pair}=candidate
     const route=pair[+long]
     if(!route||s.closed||s.id===last)continue
     let item
     for(const g of stock){
       if(g.cost>state.money)break
       if(state.pack.canTakeFood?.(g)!==false){item=g;break}
     }
     if(!item)continue
     const rank=gap(state.player,s)+item.cost*.6+route.distance*.04+(state.tasted.has(s.id)?300:0)
     if(rank>=score)continue
     score=rank
     goods=item
     best=candidate
   }
   if(!best)return
   const {drop,distance}=best.pair[+long]
   return {s:best.s,cost:goods.cost,goods,long,distance,drop,
     seconds:Math.ceil(distance/(long?4.8:3.2)+6),base:long?9:5,tip:(long?8:4)+2*chain}
 }
 function pin(){
   if(!job)return
   tracked=-1
   if(job.until!=null)guide?.(stop(job.drop),null,job)
   else guide?.(stop(job.s),job.s,job)
 }
 function start(long,quote){
   if(job)return false
   const next=offer(long)
   if(!next||quote&&(next.s!==quote.s||next.goods!==quote.goods||next.drop!==quote.drop||next.tip!==quote.tip))return false
   job=next
   pin()
   return true
 }
 function cancel(){
   if(!job)return
   clear?.(job)
   if(job.until!=null)chain=0
   job=null
 }
 function purchase(site,cost){
   if(site.id==null)return
   // Checkout saves stamps, goods and balance in the same write.
   light(1,false)
   if(!job||job.until!=null||job.s!==site)return
   job.cost=cost??job.cost
   job.until=state.time+job.seconds
   pin()
   note('外送已取 · '+job.drop.name+' · '+job.seconds+' 秒内送达加 ¥'+job.tip)
 }
 function tick(){
   const p=state.player
   if(state.down||state.sleep)return
   if(job){
     if(job.until==null){
       if(job.s.closed){cancel();note('摊位收市 · 可重新接单')}
     }else if(!p.deck&&!state.inside&&gap(p,job.drop)<=3.5){
       const quick=state.time<=job.until
       const amount=job.base+(quick?job.tip:0)
       receipt={name:job.drop.name,quick,amount,cost:job.cost,net:amount-job.cost,tip:quick?job.tip:0}
       last=job.s.id
       clear?.(job)
       job=null
       chain=quick?Math.min(chain+1,2):0
       record(amount,'courier')
       note((quick?'趁热送达':'送达 · 底薪')+' +¥'+amount+(chain?' · 下单小费加 ¥'+chain*2:''))
     }
   }
   if(!done(8)&&tower&&state.time>=next){
     next=state.time+.1
     if(gap(p,tower)<=4)light(8)
   }
 }
 function match(kind,[reason,rank]){
   if(kind==='bomb'&&rank>0&&rank<=3)return light(9)
   if(kind==='bridge'&&reason==='crossed')return light(10)
   if(kind==='cars'&&reason==='summit')return light(11)
 }
 function objective(){
   if(!job)return tracked>=0?'点灯 · '+lights[tracked]:''
   if(job.until==null)return '取餐 · '+job.s.name+'任选一份'
   const left=Math.ceil(job.until-state.time)
   return '送到'+job.drop.name+' · '+(left>0?left+'秒 +¥'+job.tip:'底薪 ¥'+job.base)
 }
 return {data,done,count,due,light,claim,buy,offer,start,cancel,pin,purchase,tick,match,objective,
   cancelTrack,get tracking(){return tracked},get receipt(){return receipt},
   connect(go,reset){guide=go;clear=reset},track(i){tracked=i>=0&&i<lights.length&&!done(i)?i:-1},
   takeNotice(){const t=notice;notice='';return t},
   get job(){return job},get chain(){return chain},get tower(){return tower}}
}
