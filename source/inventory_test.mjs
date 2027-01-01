import test from 'node:test'
import assert from 'node:assert/strict'
import {inventory,packKey,limits,category,parts} from './inventory.js'
const weapons=[0,12,32,6,24,16,4].map((capacity,i)=>({capacity,name:'枪'+i}))
function store(){
 const items=new Map()
 return {setItem:(k,v)=>items.set(k,v),getItem:k=>items.get(k)}
}
function boot(storage){
 const state={money:108,gun:0,ammo:weapons.map(w=>w.capacity),coinsCollected:0,journal:{cash:{fish:0}}}
 const pack=inventory(state,weapons,()=>storage)
 return {state,pack}
}
const food={name:'茉莉奶茶',kind:'tea',cost:9,hp:24}
const catchOfDay={id:'hairtail',name:'带鱼',grade:2,kg:1.04,price:28,bonus:{name:'海草',price:3}}

test('existing checkpoint and angling keys survive first launch, one carried weapon and five stored',()=>{
 const s=store()
 s.setItem('jl.harbor.home.v1','05')
 s.setItem('jl.angler.records.v1','{"hairtail":1.15}')
 const {pack:p}=boot(s)
 assert.deepEqual(p.bag.map(g=>g.gun),[1])
 assert.deepEqual(p.vault.map(g=>g.gun).filter(Boolean),[2,3,4,5,6])
 assert.ok(p.save())
 assert.equal(s.getItem('jl.harbor.home.v1'),'05')
 assert.equal(s.getItem('jl.angler.records.v1'),'{"hairtail":1.15}')
 assert.equal(JSON.parse(s.getItem(packKey)).version,2)
})
test('full pack rejects transfers atomically, existing stacks accept one at a time, stale rows cannot duplicate',()=>{
 const {pack:p}=boot(store())
 for(let i=0;i<limits.bag-1;i++)assert.ok(p.add({...food,name:food.name+i}))
 const g=p.vault[0],old=JSON.stringify([p.bag,p.vault])
 assert.ok(!p.transfer('vault',g)&&!p.add(food))
 assert.equal(JSON.stringify([p.bag,p.vault]),old)
 for(let i=1;i<20;i++)assert.ok(p.add({...food,name:food.name+0}))
 assert.ok(!p.add({...food,name:food.name+0}))
 const stack=p.bag[1]
 assert.ok(p.transfer('bag',stack))
 assert.equal(stack.qty,19)
 assert.equal(p.bag.length,limits.bag)
 assert.ok(p.discard(p.bag[2])&&p.transfer('vault',g))
 assert.ok(!p.transfer('vault',g))
 assert.ok(!p.discard(g))
 assert.equal(p.bag.length,limits.bag)
})
test('vault capacity rejects a new item without removing the original',()=>{
 const {pack:p}=boot(store())
 while(p.vault.length<limits.vault){
   assert.ok(p.add({...food,name:'商品'+p.vault.length}))
   assert.ok(p.transfer('bag',p.bag.at(-1)))
 }
 assert.ok(!p.transfer('bag',p.bag[0]))
 assert.equal(p.vault.length,limits.vault)
 assert.equal(p.bag[0].gun,1)
})
test('equip, stow, cycle, replace, and restore an intentionally empty bag',()=>{
 const s=store(),{state,pack:p}=boot(s)
 assert.ok(!p.select(2)&&p.select(1))
 assert.equal(p.next(1),0)
 assert.ok(p.transfer('vault',p.vault[0]))
 assert.equal(p.next(1),2)
 assert.ok(p.select(2))
 assert.equal(boot(s).state.gun,2)
 assert.equal(p.next(-1),1)
 state.reload=1;state.aim=true
 assert.ok(p.transfer('bag',p.bag[1]))
 assert.deepEqual([state.gun,state.reload,state.aim],[0,0,false])
 assert.ok(!p.select(2))
 assert.ok(p.select(1)&&p.discard(p.bag[0]))
 const again=boot(s)
 assert.equal(again.state.gun,0)
 assert.equal(again.pack.bag.length,0)
 assert.equal(again.pack.next(-1),0)
 assert.ok(again.pack.replace(1)&&!again.pack.replace(1))
 assert.equal(again.state.money,78)
 assert.equal(boot(s).pack.vault.filter(g=>g.gun===1).length,1)
})
test('fish price, bonus and weight survive storage, and bulk sale only includes carried fish',()=>{
 const s=store(),{state,pack:p}=boot(s)
 assert.ok(p.land(catchOfDay)&&p.land({...catchOfDay,bonus:null}))
 assert.deepEqual(p.fish,{count:2,value:59})
 assert.ok(p.transfer('bag',p.bag[1]))
 assert.equal(p.sell(),28)
 assert.equal(state.journal.cash.fish,28)
 const {pack:q,state:t}=boot(s)
 assert.equal(t.money,136)
 const stored=q.vault.at(-1)
 assert.equal(stored.extra,'海草')
 assert.equal(stored.kg,1.04)
 assert.equal(q.sell(stored),0)
 assert.ok(q.transfer('vault',stored))
 assert.equal(q.fish.value,31)
 assert.equal(q.sell(q.bag.at(-1)),31)
 assert.equal(q.sell(),0)
 assert.equal(boot(s).state.money,167)
})
test('full pack converts only the new catch to cash once, and preserves existing fish',()=>{
 const s=store(),{pack:p,state}=boot(s)
 for(let i=1;i<limits.bag;i++)assert.ok(p.land(catchOfDay))
 assert.equal(p.land(catchOfDay),false)
 assert.equal(p.fish.count,limits.bag-1)
 assert.equal(state.money,139)
 assert.equal(boot(s).pack.fish.value,31*(limits.bag-1))
})
test('materials service a depleted magazine once, temporary holstering never erases the saved slot',()=>{
 const s=store(),{pack:p,state}=boot(s)
 assert.ok(p.add(parts)&&p.add(parts)&&p.add(food)&&p.land(catchOfDay))
 assert.deepEqual(p.bag.map(category),['武器','材料','食物','鱼获'])
 assert.ok(!p.service(p.bag[1]))
 p.select(1)
 assert.ok(!p.service(p.bag[1]))
 state.ammo[1]=2
 assert.ok(p.service(p.bag[1]))
 assert.equal(p.bag[1].qty,1)
 assert.equal(state.ammo[1],12)
 p.select(0,true);state.money+=12;state.coinsCollected+=12;p.settle()
 const {state:next}=boot(s)
 assert.deepEqual([next.gun,next.money,next.coinsCollected],[1,120,12])
})
test('legacy inventory migration, invalid entries, unknown versions, rejected writes and malformed JSON',()=>{
 const s=store()
 s.setItem(packKey,JSON.stringify({version:1,bag:[{...food,qty:2},null,{kind:'gun',gun:-7,qty:1}],vault:[],equipped:6,money:-8}))
 const {state,pack}=boot(s)
 assert.equal(state.money,108);assert.equal(state.gun,0)
 assert.equal(pack.bag.length,1);assert.equal(pack.bag[0].qty,2)
 pack.save();assert.equal(JSON.parse(s.getItem(packKey)).version,2)
 s.setItem(packKey,'{')
 assert.ok(boot(s).pack.has(1))
 s.setItem(packKey,'{"version":3}')
 assert.ok(!boot(s).pack.save())
 assert.equal(s.getItem(packKey),'{"version":3}')
 const denied=boot({getItem(){throw Error()},setItem(){throw Error()}}).pack
 assert.ok(!denied.available&&!denied.save()&&denied.transfer('vault',denied.vault[0]))
})

test('rapid shots coalesce into a bounded save and replacing a gun is charged as shopping',()=>{
 const storage=store(),write=storage.setItem
 let count=0
 storage.setItem=(key,value)=>{count++;write(key,value)}
 const {state,pack}=boot(storage)
 state.time=0
 pack.select(1)
 for(let i=0;i<10;i++){
   state.time=.065*i
   state.ammo[1]--
   pack.ammoChanged()
   pack.settle()
 }
 assert.equal(count,1)
 state.time=1.1
 for(let j=0;j<240;j++)pack.settle()
 assert.equal(count,2)
 assert.equal(boot(storage).state.ammo[1],2)
 pack.discard(pack.bag[0])
 assert.ok(pack.replace(1))
 assert.equal(state.journal.cash.shopping,30)
 assert.equal(boot(storage).state.money,78)
})
test('unreadable saves and unavailable storage preserve the previous record',()=>{
 const storage=store()
 const {pack}=boot(storage)
 pack.select(1)
 const raw=storage.getItem(packKey)
 const denied=boot({getItem(){throw Error('temporary refusal')},setItem:storage.setItem}).pack
 assert.equal(denied.available,false)
 denied.discard(denied.bag[0])
 assert.equal(storage.getItem(packKey),raw)
 assert.equal(boot(storage).state.gun,1)
})
test('a full bag cannot equip a stored gun, and removal of an inactive item leaves current equipment intact',()=>{
 const s=store(),{pack:p,state}=boot(s)
 p.select(1)
 const gun=p.vault[0]
 while(p.bag.length<limits.bag)assert.ok(p.land(catchOfDay))
 assert.ok(!p.transfer('vault',gun)&&!p.select(gun.gun)&&!p.select(NaN))
 assert.equal(state.gun,1)
 assert.equal(boot(s).state.gun,1)
 assert.ok(p.transfer('bag',p.bag.at(-1))&&p.transfer('vault',gun))
 assert.equal(state.gun,1)
 assert.ok(p.select(2))
 assert.ok(p.transfer('bag',p.bag[0]))
 assert.equal(boot(s).state.gun,2)
})

test('detail | restore four stalls, pay the fifth rebate exactly once, reject invalid or repeated stamps',async()=>{
 const {stalls}=await import('./catalogReport.mjs'),{menuFor}=await import('./goods.js')
 const {purchase}=await import('./checkout.js')
 const s=store()
 function start(){
  const state={money:500,tasted:new Set(),coinsCollected:0,ammo:weapons.map(w=>w.capacity)}
  state.pack=inventory(state,weapons,()=>s)
  return state
 }
 const buy=(state,i)=>purchase(state,stalls[i],menuFor(stalls[i])[0])
 const a=start()
 for(let i=0;i<4;i++)assert.equal(buy(a,i).reward,0)
 const b=start()
 assert.equal(b.money,a.money);assert.equal(b.tasted.size,4)
 assert.equal(buy(b,4).reward,30)
 const c=start()
 assert.equal(c.money,b.money);assert.equal(c.tasted.size,5)
 for(let i=0;i<5;i++)assert.equal(buy(c,i).reward,0)
 const file=JSON.parse(s.getItem(packKey))
 file.tasted.push(-1,'6',.2,1,75,74,null)
 s.setItem(packKey,JSON.stringify(file))
 assert.deepEqual([...start().tasted],[0,1,2,3,4,74])
})

test('review | transient write failure retries the complete receipt after a delay, without re-awarding it',async()=>{
 const {stalls}=await import('./catalogReport.mjs'),{menuFor}=await import('./goods.js')
 const {purchase}=await import('./checkout.js')
 const s=store(),write=s.setItem
 let attempts=0
 s.setItem=(key,value)=>{
   if(++attempts===1)throw Error('store busy')
   write(key,value)
 }
 const {state,pack}=boot(s)
 state.time=4;state.pack=pack;state.tasted=new Set([0,1,2,3])
 let receipts=0
 state.journal.purchase=()=>{receipts++}
 const item=menuFor(stalls[4])[0]
 assert.equal(purchase(state,stalls[4],item).reward,30)
 assert.ok(!pack.available)
 for(let i=0;i<300;i++){state.time+=.01;pack.settle()}
 assert.equal(attempts,1)
 state.time=10;pack.settle()
 assert.equal(attempts,2);assert.ok(pack.available)
 const saved=JSON.parse(s.getItem(packKey))
 assert.equal(saved.money,108-item.cost+30)
 assert.deepEqual(saved.tasted,[0,1,2,3,4])
 assert.equal(saved.bag.find(g=>g.name===item.name).qty,1)
 state.time=20;pack.settle();assert.equal(attempts,2);assert.equal(receipts,1)
})

test('audit9 | stowing a temporary weapon cannot leave it equipped or erase a different saved slot',()=>{
 for(const slot of [1,2]){
   const s=store(),{state,pack}=boot(s)
   assert.ok(pack.transfer('vault',pack.vault[0]))
   pack.select(1);pack.select(2,true)
   state.reload=.3;state.kick=.1;state.aim=true
   assert.ok(pack.transfer('bag',pack.bag.find(g=>g.gun===slot)))
   assert.equal(state.gun,slot===1?2:0)
   assert.ok(pack.has(state.gun))
   assert.equal(state.reload,slot===1?.3:0)
   assert.equal(state.aim,slot===1)
   assert.equal(boot(s).state.gun,slot===1?0:1)
 }
})
