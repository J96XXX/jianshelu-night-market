import {offsetX,offsetZ,trail,onCoast} from './crossing.js'
import {menuFor} from './goods.js'
import {accessRoute,doorGap,standZ} from './boarding.js'
import {grades,pierX} from './anglingRules.js'
import {games} from './streetGames.js'

// Positions use the same coordinates as the street map and harbour navigation.
export const views=[
 ['花','街口花拱门',0,42,'摊灯亮起时，花影先落在了车铃上。'],
 ['银','银行路段',0,-48.45,'林晚的底片里，最后一格留给了过街的人。'],
 ['鼓','步行广场',0,-177,'周叔停了手，鞋底还在接着打拍子。'],
 ['杉','林间小径',48,trail(48),'树缝把海切成了窄窄的蓝纸条。'],
 ['贝','海滨沙滩',45,89,'海姨说，大潮过后要沿着湿沙找彩贝。'],
 ['巷','望江巷',offsetX-41,offsetZ-32,'坡上的屋檐，一层层把风领回了港。'],
 ['潮','中央栈桥',offsetX+2,offsetZ+24.6,'浪在桥下翻身，浮漂轻轻点了一下头。'],
 ['灯','灯塔防波堤',offsetX+62,offsetZ+44,'回望来路，整座港口像一艘亮灯的船。']
]
export const secrets=[
 ['轮','腾空一瞬','到步行广场，踩着滑板跳一次','轮子离地的那半拍，刚好够听见风。'],
 ['雨','林间听雨','下雨时再走林间小径','雨从叶尖滴下来，慢了天上一拍。'],
 ['筷','同桌加菜','在街边坐下，从背包吃喝','红凳往里挪一挪，又能添一双筷子。'],
 ['宝','沉箱旧事','钓起附带宝箱的鱼，金星抛竿更容易遇见','箱盖内侧刻着一行小字，顺潮去，满载归。']
]
const board='滑板',bike='电动车'
const model=v=>v.skate?board:v.car?v.label:bike
const near=(p,i)=>(p.x-views[i][2])**2+(p.z-views[i][3])**2<=3.5**2
const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z)

// Only successful actions enter the journal. It never pays out, reserves
// items or writes to the persistent record keys used by fishing and home.
export function createJournal(world,state){
 const models=[board,bike,...new Set(world.vehicles.filter(v=>v.car).map(model))]
 const shops=new Set(),rides=new Set(),prints=new Set(),hidden=new Set(),catches=new Map()
 const cash={start:state.money,initialCoins:state.coinsCollected||0,shopping:0,rebates:0,fish:0,fines:0}
 const notices=[],piers=new Set()
 let next=0,afterSale=false
 function collect(set,key,name){
   if(set.has(key))return
   set.add(key)
   if(set===prints){
     if(key===0)state.festival?.light(0)
     if(key===1)state.festival?.light(3)
     if(key===6)state.festival?.light(6)
   }else if(set===hidden){
     if(key===0)state.festival?.light(4)
     if(key===2)state.festival?.light(2)
   }
   notices.push(name)
 }
 function secret(i){collect(hidden,i,'隐藏印 · '+secrets[i][1])}
 function scan(){
   if(state.down||state.sleep)return
   if(state.inside&&shops.size<world.doors.length)shops.add(state.inside)
   if(state.time<next)return
   next=state.time+.1
   if(prints.size<views.length)
     for(let i=0;i<views.length;i++)if(!prints.has(i)&&near(state.player,i))collect(prints,i,'风物印 · '+views[i][1])
   if(state.raining&&!hidden.has(1)&&near(state.player,3))secret(1)
 }
 function purchase(s,cost,reward){
   cash.shopping+=cost
   cash.rebates+=reward
   if(s.id===undefined&&s.building==null){
     shops.add(s)
     if(cash.fish)afterSale=true
   }
 }
 function land(fish,site){
   // The beach and the west pier share odds. Only the actual pier earns a mark.
   if(pierX[site]!=null)collect(piers,site,'起鱼留印 · '+site)
   state.festival?.light(7,false)
   catches.set(fish.id,(catches.get(fish.id)||0)+1)
   if(fish.bonus?.name==='宝箱')secret(3)
 }
 function titles(bag){
   const wins=Object.keys(games).filter(k=>state.gameWins?.[k]?.some(n=>n>0)).length
   const stories=Object.values(state.stories).filter(s=>s==='done').length
   return [
    ['初游剑邑','收集风物印',prints.size,3],
    ['八景留痕','走完八景',prints.size,views.length],
    ['巷里探秘','找齐隐藏印',hidden.size,secrets.length],
    ['烟火食客','在五个摊位消费并赢一场小游戏',+(state.tasted.size>=5)+ +(wins>0),2],
    ['鱼市常客',cash.fish?'卖鱼后再进店消费':'卖鱼，再到店内消费',+!!cash.fish+ +afterSale,2],
    ['沿街熟客','走进不同店面',shops.size,world.doors.length],
    ['夜市老饕','在不同摊位消费',state.tasted.size,world.stalls.length],
    ['全能玩家','赢遍小游戏',wins,Object.keys(games).length],
    ['街坊知己','完成故事',stories,4],
    ['追星手','击破金星气球',state.hits,state.targets.length],
    ['港城车迷','收集乘车票',rides.size,models.length],
    ['六鳞入册','图鉴鱼种',bag.seen,bag.total],
    ['金竿名手','图鉴金星鱼种',bag.gold,bag.total],
    ['三桥钓客','本次在三座栈桥各钓上鱼',piers.size,Object.keys(pierX).length],
    ['十八珍藏','收齐每种鱼的三档品质',bag.filled||0,bag.total*grades.length]
   ].map(([name,goal,n,total])=>({name,goal,n:Math.min(n,total),total,done:total>0&&n>=total}))
 }
 return {models,shops,rides,prints,hidden,catches,piers,cash,scan,purchase,land,titles,
   ride(v){const name=model(v);collect(rides,name,'乘车票 · '+name)},
   jump(){if(near(state.player,2))secret(0)},
   meal(){if(state.seat)secret(2)},
   takeNotice(){return notices.length?notices.shift():''}
 }
}

// Find the cheapest distinct open stops for the next five-stall rebate.
// Equal prices are ordered by walking distance from the player.
export function budget(world,state){
 const {cash,shops}=state.journal
 const byDistance=(a,b)=>distance(state.player,a)-distance(state.player,b)
 const need=Math.min(world.stalls.length-state.tasted.size,5-state.tasted.size%5)
 const picks=world.stalls.filter(s=>!s.closed&&!state.tasted.has(s.id))
   .map(s=>({s,g:menuFor(s).reduce((a,b)=>a.cost<=b.cost?a:b)}))
   .sort((a,b)=>a.g.cost-b.g.cost||byDistance(a.s,b.s)).slice(0,need)
 const door=world.doors.filter(d=>!d.closed&&!shops.has(d)).sort(byDistance)[0]
 const total=picks.reduce((sum,{g})=>sum+g.cost,0)
 const earned=state.money-cash.start+cash.shopping+cash.fines
 const coins=(state.coinsCollected||0)-(cash.initialCoins||0)
 const complete=need>0&&picks.length===need
 return {need,picks,door,total,earned,shortfall:complete?Math.max(0,total-state.money):0,
   net:complete?30-total:0,coins,other:earned-cash.fish-cash.rebates-coins}
}

export function pierStop(name){
 return [name+' · 海钓',offsetZ+24.6,offsetX+pierX[name]]
}

export function tableStop(world,p){
 // Stand in the aisle, outside both stool colliders and stall prompts.
 const t=world.tables.reduce((a,b)=>distance(p,a)<=distance(p,b)?a:b)
 return ['街边餐桌',t.z,t.x-Math.sign(t.x)*1.55]
}

export function vehicleStop(world,p,name){
 let best,range=Infinity
 // Bound the expensive clearance checks by visiting nearby candidates first.
 const options=world.vehicles.filter(v=>model(v)===name)
 if(options.length>1)options.sort((a,b)=>distance(a,p)-distance(b,p))
 for(const v of options){
   if(distance(v,p)>range+3)break
   const c=Math.cos(v.a),s=Math.sin(v.a)
   function consider(q){
     const d=distance(q,p)
     if(d>=range||world.blocked(q.x,q.z,.26))return
     if(v.car){
       if(!accessRoute(v,q,world.blocked))return
     }else if(v.model&&!world.bikePath(v,q.x,q.z))return
     else if(!onCoast(q.x,q.z)){
       // A clear patch behind a stall can be cut off from the roadway.
       for(let x=Math.abs(q.x)-.17;x>0;x-=.17)
         if(world.blocked(Math.sign(q.x)*x,q.z,.26))return
     }
     best=[name,q.z,q.x]
     best.vehicle=v
     range=d
   }
   if(!v.car&&!v.model&&Math.abs(v.x)>3){
     // Parked street scooters can be taken from 3.21 m. Leave room for
     // the 0.5 m arrival radius without aiming through the baked rack.
     consider({x:v.x-Math.sign(v.x)*2.6,z:v.z})
   }
   for(const side of [-1,1]){
     const u=side*(v.car?doorGap:.88),w=v.car?standZ:0
     consider({x:v.x+c*u-s*w,z:v.z+s*u+c*w})
   }
 }
 return best
}
