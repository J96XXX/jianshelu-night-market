import assert from 'node:assert/strict'
import {catalogFor,menuFor,wearable} from './goods.js'
import {stores} from './island.js'

// Exercise the actual bundle's panel events and wallet, independently of
// the unit tests. The source copy of the catalog is the expected receipt.
export function checkCatalog({sim,get,tap,frame}){
 const {state,world,social,move}=sim
 const {pack}=state
 state.money=10000
 let count=0
 for(const s of [...world.doors,...world.stalls,...stores]){
   if(s.side){
     move(s.side*s.depth,s.z,s.side*Math.PI/2)
     frame()
     assert.equal(state.inside?.name,s.name)
     tap('KeyE')
   }else social.store(s)
   assert.ok(state.modal,s.name)
   const {goods,offer}=catalogFor(s)
   assert.equal(get('shopTitle').textContent,s.name)
   assert.equal(get('lead').textContent,offer)
   const rows=get('options').children
   for(const [i,g] of goods.entries()){
     assert.equal(rows[i].children[1].textContent,g.name)
     assert.ok(rows[i].children[2].textContent.endsWith('¥'+g.cost))
     count++
   }
   const i=menuFor(s).findIndex(g=>!pack.closet.some(v=>v.name===g.name))
   const g=goods[i],balance=state.money,spent=state.journal.cash.shopping
   rows[i].click()
   assert.ok(!state.modal,g.name)
   assert.equal(state.journal.cash.shopping-spent,g.cost)
   assert.equal(state.money,balance-g.cost+(s.id%5===4?30:0))
   const item=(wearable(g)?pack.closet:pack.bag).find(v=>v.name===g.name)
   assert.equal(item?.cost,g.cost,g.name)
   if(g.hp){
     state.hp=state.stamina=10
     social.use(item)
     assert.ok(state.hp===10+g.hp&&state.stamina>10&&!pack.bag.includes(item))
   }else if(!wearable(g))assert.ok(pack.transfer('bag',item))
 }
 assert.deepEqual([count,state.journal.shops.size,state.tasted.size,state.journal.cash.rebates],[912,61,75,450])
 console.log('61 real door interactions, 75 stalls, 58 island stores, 912 prices, 194 receipts and destinations OK')
}
