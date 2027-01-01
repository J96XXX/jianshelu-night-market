import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {meta,doors,stalls,sites,report} from './catalogReport.mjs'
import {catalogFor,menuFor,wearable,coats,shoes,wardrobeSize,staminaFor,buffFor} from './goods.js'
import {inventory,limits} from './inventory.js'
import {setupTrading} from './trading.js'
import {offerClip,createDialogue} from './dialogue.js'
import {purchase,eat} from './checkout.js'
import {createJournal} from './journal.js'
import {stores} from './island.js'

// Expected trades keyed independently by one-based map index. Check every
// product, including the tail of each menu, not just the highlighted row.
const doorRules=[
 [[1,4,5,7,8,10,11,12,15,16,17,18,19,21,24,27,29,50,52,53,54,58,60],'coat',/衣|服|衫|夹克|短袖|马甲|背心|外套|西装|睡袍/],
 [[2,3,9,26,28,56,61],'shoe',/鞋|靴/],
 [[6,55],'bag',/影|集|志|册|史|选|本/],
 [[13,31,45,51],'wrap',/酥|饼|糖|蛋糕|面包|肉松卷/],
 [[14],'bag',/本|明信片|笔|书签|贴纸/],
 [[20],'bowl',/麻辣烫/],[[22],'wrap',/堡|鸡|薯条/],
 [[23,34,35,36,37,38,41],'tea',/茶|奶|甘露|柠檬水|冰沙|仙草|奶青/],
 [[25,39,43],'wrap',/鸡排/],[[30],'bag',/镜/],[[32],'wrap',/栗|瓜子|花生|松子|腰果/],
 [[33],'wrap',/鸡锁骨/],[[40],'tea',/拿铁|美式|玛奇朵|咖啡/],[[42],'bag',/袋|急救包|扇|零钱包|雨披/],
 [[44],'wrap',/鸡/],[[46],'wrap',/鸭/],[[47],'wrap',/卤/],[[48],'material',/扳手|螺丝刀|钳|零件|油壶/],
 [[49],'bag',/挂|包|发夹|胸针|袋/],[[57],'bag',/银/],[[59],'bag',/手串|耳夹|吊坠|胸针|钥匙环/]
]
test('all 61 doors match facade lettering, address and independently specified wares',()=>{
 assert.deepEqual([meta.shops.length,doors.length,stalls.length,stores.length],[69,61,75,58])
 const seen=new Set()
 for(const [ids,form,match] of doorRules)for(const id of ids){
   const s=doors[id-1],entry=catalogFor(s)
   assert.ok(!seen.has(id));seen.add(id)
   assert.ok(meta.shops.some(([x,z,name,w])=>Math.sign(x)===s.side&&z===s.centre&&name===s.name&&w===s.width),s.name)
   assert.equal(entry.sign,s.name)
   assert.equal(entry.form,form,s.name)
   for(const g of menuFor(s)){
     assert.match(g.name,match,s.name+' '+g.name)
     assert.equal(!!coats[g.name],form==='coat')
     assert.equal(!!shoes[g.name],form==='shoe')
   }
 }
 assert.equal(seen.size,61)
 assert.equal(menuFor(doors[34]).find(g=>g.name==='茉莉奶茶').cost,9)
})
const stallRules=[
 [[1,16,61,74],/饼/],[[2,12,29,33,36,39,40,47,50,51,55],/串/],[[3,22],/臭豆腐/],
 [[4],/栗|花生|菱角/],[[5,34,35],/牛杂/],[[6,13,28],/面包|吐司/],[[7,30,57],/鸭/],
 [[8,25,49,68,73],/冰粉|凉虾|绿豆汤/],[[9],/蚝|茄子/],[[10],/锡纸/],[[11,27],/蚝/],
 [[14,45,56,69],/枇杷|梨|橙|杨梅|李子|桃|葡萄|苹果|柚|果|菠萝|木瓜|台芒|石榴|莲雾/],
 [[15,42,72],/面筋/],[[17,62,70],/章鱼/],[[18,63],/鱿鱼/],[[19,60],/青芒/],
 [[20],/炒|水粉|米糕/],[[21],/糖水/],[[23],/汁/],[[24],/栗/],[[26],/麻糍/],[[31,58],/烤冷面/],
 [[32],/卤/],[[37],/豆腐/],[[38],/堡/],[[41],/土豆粉/],[[43],/香蕉|鲜奶/],[[44],/钵钵鸡/],
 [[46],/榴莲/],[[48],/冰|西米露|糖水/],[[52,67],/饼/],[[53],/鸡排/],[[54,71],/凉皮|凉面/],
 [[59],/瓜/],[[64],/水果捞/],[[65],/饼/],[[66],/翅/],[[75],/薯/]
]
test('75 street signs, set prices, named servings, all dishes and cheapest route',()=>{
 const seen=new Set()
 for(const [ids,pattern] of stallRules)for(const id of ids){
   assert.ok(!seen.has(id));seen.add(id)
   const s=stalls[id-1]
   assert.equal(catalogFor(s).sign,s.name.replace(/\s/g,''))
   for(const g of menuFor(s)){
     assert.match(g.name,pattern,s.name+' '+g.name)
     assert.ok(g.hp>0)
     if([18,33,36,39,50].includes(id))assert.equal(g.cost,1)
     if([21,48].includes(id))assert.equal(g.cost,8)
     if(id===11){assert.match(g.name,/五只/);assert.equal(g.cost,10)}
   }
 }
 assert.equal(seen.size,75)
 assert.equal(stalls.reduce((sum,s)=>sum+Math.min(...menuFor(s).map(g=>g.cost)),0),317)
})
test('all 194 counters have unique names for all 912 articles, priced specials, up-to-date ledger',()=>{
 const names=new Set(),offers=new Set()
 for(const s of sites){
   const menu=menuFor(s),entry=catalogFor(s)
   assert.equal(menu.length,s.building==null?5:4,s.name)
   if(s.building!=null)assert.equal(entry.sign,s.type)
   assert.ok(entry.offer.startsWith(menu[0].name+' ¥'+menu[0].cost+'，'))
   offers.add(entry.offer)
   for(const g of menu){
     assert.ok(Object.isFrozen(g)&&Number.isInteger(g.cost)&&g.cost>0&&g.cost<=48)
     assert.ok(!names.has(g.name),g.name)
     names.add(g.name)
   }
 }
 assert.deepEqual([names.size,offers.size],[912,194])
 assert.equal(readFileSync(new URL('SHOP-CATALOG.md',import.meta.url),'utf8'),report())
})
const weapons=[{capacity:0},{capacity:12,name:'手枪'}]
function game(saved={}){
 const state={money:20000,gun:1,ammo:[0,0],coinsCollected:0,hp:5,stamina:3,tasted:new Set()}
 state.pack=inventory(state,weapons,()=>({getItem:()=>saved.data,setItem:(_,data)=>saved.data=data}))
 state.journal=createJournal({vehicles:[],doors,stalls},state)
 return state
}
test('912 real orders, destinations, money and receipt, reload, eating, storage, service, wear',()=>{
 for(const s of sites)for(const g of menuFor(s)){
   const saved={data:JSON.stringify({version:2,bag:[],vault:[],closet:[]})}
   const state=game(saved),res=purchase(state,s,g)
   assert.equal(res.error,undefined,s.name+' '+g.name)
   assert.equal(state.journal.cash.shopping,g.cost)
   assert.equal(state.tasted.size,Number(s.id!=null))
   const next=game(saved),{pack}=next
   assert.equal(next.money,20000-g.cost)
   const item=(wearable(g)?pack.closet:pack.bag)[0]
   assert.deepEqual(item,{...g,qty:1})
   if(wearable(g)){
     assert.ok(pack.wear(item))
     if(coats[item.name])assert.equal(next.armor,.85)
     else assert.equal(next.sprint,shoes[item.name])
   }else if(g.hp){
     const meal=eat(next,item)
     assert.equal(next.hp,5+g.hp)
     assert.equal(next.stamina,3+staminaFor(g))
     assert.equal(next.buffs[meal.buff.key],buffFor(g).dur)
     assert.equal(pack.bag.length,0)
     assert.equal(eat(next,item),undefined)
   }else{
     assert.ok(pack.transfer('bag',item))
     const again=game(saved),stored=again.pack.vault[0]
     assert.equal(stored.name,g.name)
     assert.ok(again.pack.transfer('vault',stored))
     if(g.kind==='material'){
       // Restore a real owned gun into this deliberately empty test pack.
       again.pack.bag.push({kind:'gun',gun:1,name:'手枪',qty:1})
       assert.ok(again.pack.select(1))
       assert.ok(again.pack.service(again.pack.bag[0]))
       assert.equal(again.ammo[1],12)
     }
   }
 }
})
test('closet beyond 12 items, optional backpack, unaffordable/closed/full/duplicate/unlisted orders and five-site reward',()=>{
 const saved={},state=game(saved),pack=state.pack
 const order=(s,home)=>purchase(state,s,menuFor(s)[0],home)
 assert.equal(order(doors[0],false).closet,false)
 assert.equal(order(doors[0]).error,'bag')
 const coat=pack.bag.at(-1)
 assert.ok(pack.shelve('bag',coat))
 for(const s of sites)for(const item of menuFor(s)){
   if(wearable(item)&&!pack.closet.some(g=>g.name===item.name))assert.ok(purchase(state,s,item).closet)
 }
 assert.equal(game(saved).pack.closet.length,wardrobeSize)
 const cash=state.money
 assert.equal(order(doors[0]).error,'closet')
 assert.equal(order({...doors[0],closed:true}).error,'closed')
 assert.equal(purchase(state,doors[0],{...coat,cost:0}).error,'unlisted')
 assert.equal(state.money,cash)
 state.money=0
 assert.equal(order(stalls[0]).error,'poor')
 state.money=100
 for(const s of stalls.slice(0,5))order(s)
 const before=state.money
 assert.equal(order(stalls[4]).reward,0)
 assert.equal(state.money,before-menuFor(stalls[4])[0].cost)
 assert.equal(state.journal.cash.rebates,30)
 while(pack.bag.length<limits.bag)pack.add({kind:'bag',name:'留念'})
 const balance=state.money
 assert.equal(order(stalls[7]).error,'full')
 assert.equal(state.money,balance)
 assert.equal(state.tasted.size,5)
})
test('58 cooks call out their actual offers, recorded prices are backed by stock, silent offers use the same cooldown',()=>{
 const world={doors,stalls,people:meta.staff.map(([x,z,,job])=>({x,z,job})),extras:[],clear:()=>true}
 setupTrading(world)(19)
 assert.equal(world.vendors.size,58)
 for(const [s,p] of world.vendors){
   const clip=offerClip(s),items=menuFor(s)
   if(clip==='hawking-01')assert.ok(items.some(g=>g.cost===10&&/三串/.test(g.name)))
   else if(clip==='hawking-02')assert.equal(s.name,'丰城小吃')
   else if(clip==='hawking-03')assert.ok(items.some(g=>g.cost===1&&g.name==='冰镇绿豆汤'))
   else{
     assert.equal(clip,'hawking-menu')
     const state={player:{x:s.x,z:s.z,y:1},time:0}
     const d=createDialogue(state,{...world,people:[p]},{line:()=>assert.fail('wrong clip')},{x:99,z:99},()=>0)
     d.update()
     assert.equal(d.bubble?.text,catalogFor(s).offer)
     assert.equal(d.canCall(p),false)
   }
 }
})
