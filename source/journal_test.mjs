import assert from 'node:assert/strict'
import test from 'node:test'
import {cityMeta} from './cityMeta.mjs'
import {budget,createJournal,views,vehicleStop} from './journal.js'
import {species,pierTips,castLine} from './anglingRules.js'
import {games} from './streetGames.js'
import {menuFor} from './goods.js'
import {setupTrading} from './trading.js'

const meta=cityMeta()
function setup(){
 const world={vehicles:[{car:true,label:'轿车'},{car:true,label:'轿车'}],people:[],
   stalls:meta.stalls.map(([x,z,name],id)=>({id,x,z,name})),
   doors:meta.doors.map(([side,z,depth,name])=>({x:side*7.4,z,name}))}
 const trade=setupTrading(world)
 trade(20)
 const s={player:{x:0,z:50},time:0,money:108,coinsCollected:0,tasted:new Set(),stories:{},hits:0,targets:[{},{}]}
 const j=s.journal=createJournal(world,s)
 const go=i=>{s.time++;s.player.x=views[i][2];s.player.z=views[i][3];j.scan()}
 return {s,j,world,trade,go}
}
test('street prints require proximity, are unique and never trigger on load or a fall',()=>{
 const {j,s,go}=setup()
 j.scan()
 assert.equal(j.takeNotice(),'')
 s.down=1;go(0);assert.equal(j.prints.size,0)
 s.down=0;go(0);assert.match(j.takeNotice(),/花拱门/)
 go(0);assert.equal(j.takeNotice(),'')
 for(let i=0;i<8;i++)go(i)
 assert.equal(j.prints.size,8)
 assert.equal(s.money,108)
})
test('four secret prints require the actual trick, precipitation, seated meal or treasure',()=>{
 const {s,j,go}=setup()
 go(0);j.jump();go(3);j.meal();j.land({id:'hairtail',bonus:{name:'海草'}})
 assert.equal(j.hidden.size,0)
 s.raining=true;go(3);s.raining=false
 go(2);j.jump();j.jump()
 s.seat={};j.meal()
 j.land({id:'hairtail',bonus:{name:'宝箱'}})
 assert.deepEqual([...j.hidden].sort(),[0,1,2,3])
 assert.equal(j.catches.get('hairtail'),2)
 assert.equal(s.money,108)
})
test('one ticket per model across duplicates and borrowed bikes, with fresh positions on reopen',()=>{
 const {j,s,world}=setup()
 assert.equal(j.models.length,3)
 for(const v of [...world.vehicles,{car:false},{skate:true},{car:false}])j.ride(v)
 assert.deepEqual([...j.rides].sort(),j.models.slice().sort())
 const v={x:5,z:12,a:0,car:false}
 world.vehicles=[v];world.blocked=()=>false
 assert.equal(vehicleStop(world,s.player,'电动车')[1],12)
 v.z=20
 assert.equal(vehicleStop(world,s.player,'电动车')[1],20)
 world.blocked=()=>true
 assert.equal(vehicleStop(world,s.player,'电动车'),undefined)
})
test('all 75 cheapest actual orders cost 317, pay 15 existing rebates, leave 241',()=>{
 const {j,s,world}=setup()
 const order=world.stalls.slice()
 for(let i=0;i<75;i++){
   const {picks,total,need}=budget(world,s)
   assert.equal(need,5-i%5)
   assert.equal(new Set(picks.map(p=>p.s)).size,need)
   const cheapest=world.stalls.filter(k=>!s.tasted.has(k.id)).map(k=>Math.min(...menuFor(k).map(g=>g.cost))).sort((a,b)=>a-b)
   assert.equal(total,cheapest.slice(0,need).reduce((a,b)=>a+b))
   const {s:stall,g}=picks[0]
   const reward=need===1?30:0
   assert.ok(s.money>=g.cost)
   s.money+=reward-g.cost;s.tasted.add(stall.id)
   j.purchase(stall,g.cost,reward)
 }
 assert.equal(budget(world,s).need,0)
 assert.deepEqual(world.stalls,order)
 assert.equal(j.cash.shopping,317);assert.equal(j.cash.rebates,450)
 assert.equal(s.money,241)
})
test('closed sites and repeated purchases do not advance the route or fabricate income',()=>{
 const {s,j,trade,world}=setup()
 const first=budget(world,s).door
 s.inside=first;j.scan();j.scan()
 assert.equal(j.shops.size,1)
 assert.notEqual(budget(world,s).door,first)
 trade(3)
 assert.equal(budget(world,s).picks.length,0)
 s.money=0;j.cash.fines=108
 j.cash.fish=17;s.money+=17
 for(let n=0;n<2;n++){j.purchase(first,5,0);s.money-=5}
 s.money+=23;s.coinsCollected=3
 const {earned,other}=budget(world,s)
 assert.equal(earned,40);assert.equal(other,20)
 assert.equal(j.shops.size,1);assert.equal(s.tasted.size,0)
})
test('all titles can be earned, paired goals respect order and reset with the session',()=>{
 const {s,j,world,go}=setup()
 const bag={total:6,seen:0,gold:0}
 assert.equal(j.titles(bag).some(t=>t.done),false)
 for(let i=0;i<8;i++)go(i)
 s.raining=true;go(3);go(2);j.jump();s.seat={};j.meal();j.land({id:'hairtail',bonus:{name:'宝箱'}})
 const fish=()=>j.titles(bag).find(t=>t.name==='鱼市常客').done
 j.purchase(world.doors[0],4,0);j.cash.fish=10
 j.purchase(world.stalls[0],4,0);assert.equal(fish(),false)
 j.purchase(world.doors[0],4,0);assert.ok(fish())
 for(const d of world.doors){s.inside=d;j.scan()}
 for(const stall of world.stalls)s.tasted.add(stall.id)
 j.ride({skate:true});j.ride({});j.ride(world.vehicles[0])
 s.gameWins=Object.fromEntries(Object.keys(games).map(k=>[k,[0,1]]))
 s.stories={a:'done',b:'done',c:'done',d:'done'}
 for(const name of ['西栈桥','中央栈桥','东栈桥'])j.land({id:'hairtail'},name)
 s.hits=2;bag.seen=bag.gold=6;bag.filled=18
 assert.equal(j.titles(bag).length,15)
 assert.ok(j.titles(bag).every(t=>t.done))
 const fresh=setup().j
 assert.equal(fresh.titles(bag).filter(t=>t.done).length,3)
})
test('all 24 pier recommendations match independent samples of the existing cast distribution',()=>{
 const piers=['西栈桥','中央栈桥','东栈桥'],N=5000
 for(const sky of ['day','rain','night','dusk']){
   const samples=piers.map(pier=>{
     const counts=new Map()
     for(let i=0;i<N;i++){
       const {id}=castLine(pier,sky,()=>(i+.5)/N).fish
       counts.set(id,(counts.get(id)||0)+1)
     }
     return counts
   })
   const tips=pierTips(sky)
   for(const [i,sp] of species.entries()){
     const counts=samples.map(row=>row.get(sp.id))
     const hits=counts[piers.indexOf(tips[i].spot)]
     assert.equal(hits,Math.max(...counts))
     assert.ok(Math.abs(100*hits/N-tips[i].percent)<.53)
   }
 }
})

test('busy HUD preserves both first rain stamps and the next ticket in order, once each',()=>{
 const {j,s,go}=setup()
 s.raining=true;go(3);go(3)
 j.ride({skate:true});j.ride({skate:true})
 assert.deepEqual([j.takeNotice(),j.takeNotice(),j.takeNotice(),j.takeNotice()],
  ['风物印 · 林间小径','隐藏印 · 林间听雨','乘车票 · 滑板',''])
})
test('pier collection requires distinct actual pier landings, independent of catalog history',()=>{
 const {j,s}=setup()
 const bag={total:6,seen:6,gold:6,filled:17}
 const title=name=>j.titles(bag).find(t=>t.name===name)
 const fish={id:'hairtail'}
 for(const site of ['沙滩','灯塔岸边','滨水码头','西栈桥','西栈桥','中央栈桥'])j.land(fish,site)
 assert.equal(title('三桥钓客').n,2)
 assert.ok(!title('三桥钓客').done&&!title('十八珍藏').done)
 j.land(fish,'东栈桥')
 assert.ok(title('三桥钓客').done)
 bag.filled++
 assert.ok(title('十八珍藏').done)
 const fresh=setup().j.titles(bag)
 assert.equal(fresh.find(t=>t.name==='三桥钓客').n,0)
 assert.ok(fresh.find(t=>t.name==='十八珍藏').done)
 assert.equal(j.catches.get('hairtail'),7)
 assert.equal(s.money,108)
})
test('sale planner distinguishes realizable funds from catch value without cashing out',()=>{
 const {s,world,j}=setup()
 const full=budget(world,s).total
 s.money=full-7
 const snapshot=JSON.stringify(j.cash)
 assert.equal(budget(world,s).shortfall,7)
 assert.equal(budget(world,s).net,30-full)
 assert.equal(s.money,full-7)
 assert.equal(JSON.stringify(j.cash),snapshot)
})

test('a scooter ticket skips a clear landing behind a barrier and uses the opposite side',()=>{
 const v={x:42,z:78,a:0,model:{}},p={x:40,z:78}
 const world={vehicles:[v],blocked:()=>false,bikePath:(bike,x,z)=>bike===v&&x>v.x&&z===v.z}
 const q=vehicleStop(world,p,'电动车')
 assert.equal(q.vehicle,v)
 assert.equal(q[2],42.88)
 world.bikePath=()=>false
 assert.equal(vehicleStop(world,p,'电动车'),undefined)
})

test('restored cumulative coins are excluded from the current visit and new pickups balance the ledger',()=>{
 const {world,s}=setup()
 s.coinsCollected=74;s.money=156
 s.journal=createJournal(world,s)
 assert.equal(budget(world,s).other,0)
 s.money+=17;s.coinsCollected+=17
 s.money-=30;s.journal.cash.shopping+=30
 const {earned,coins,other}=budget(world,s)
 assert.deepEqual([earned,coins,other],[17,17,0])
})
