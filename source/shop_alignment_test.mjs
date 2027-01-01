import test from 'node:test'
import assert from 'node:assert/strict'
import {doors,stalls,sites,meta} from './catalogReport.mjs'
import {catalogFor,menuFor,wearable,coats,shoes,buffFor,staminaFor} from './goods.js'
import {inventory} from './inventory.js'
import {purchase,eat} from './checkout.js'
import {createJournal} from './journal.js'
import {offerClip} from './dialogue.js'

const weapons=[{capacity:0},{capacity:12,name:'手枪'}]
function game(saved={}){
  const state={money:20000,gun:1,ammo:[0,0],coinsCollected:0,hp:5,stamina:3,tasted:new Set()}
  state.pack=inventory(state,weapons,()=>({
    getItem:()=>saved.data,
    setItem:(_,data)=>{saved.data=data}
  }))
  state.journal=createJournal({vehicles:[],doors,stalls},state)
  return state
}

test('61 shops have exact facade addresses, five unique products and a matching trade form',()=>{
  assert.equal(meta.shops.length,69)
  assert.equal(doors.length,61)
  const names=new Set()
  for(const [index,site] of doors.entries()){
    const entry=catalogFor(site)
    assert.ok(entry,`missing catalog row ${index+1}`)
    assert.equal(entry.sign,site.name,`sign ${index+1}`)
    assert.equal(menuFor(site).length,5,site.name)
    assert.ok(meta.shops.some(([x,z,name,width])=>Math.sign(x)===site.side&&z===site.centre&&name===site.name&&width===site.width),site.name)
    for(const item of menuFor(site)){
      assert.ok(!names.has(item.name),`duplicate ${item.name}`)
      names.add(item.name)
      if(entry.form==='coat')assert.ok(coats[item.name],`${site.name} sells non-clothing ${item.name}`)
      if(entry.form==='shoe')assert.ok(shoes[item.name],`${site.name} sells non-shoe ${item.name}`)
      if(entry.form==='material')assert.equal(item.kind,'material',`${site.name} sells non-material ${item.name}`)
      if(entry.form==='bag')assert.equal(item.kind,'bag',`${site.name} sells wrong collectible ${item.name}`)
      if(['coat','shoe','bag','material'].includes(entry.form))assert.equal(item.hp,0,item.name)
      else assert.ok(item.hp>0,`${site.name} has inedible food ${item.name}`)
    }
    const first=menuFor(site)[0]
    assert.ok(entry.offer.startsWith(`${first.name} ¥${first.cost}，`),site.name)
    assert.equal(offerClip(site),'hawking-menu')
  }
  assert.equal(names.size,305)
})

test('named food families stay edible and distinct from tools, apparel and collectibles',()=>{
  const grilled=stalls.filter(s=>s.name.includes('烧烤'))
  assert.equal(grilled.length,3)
  for(const site of grilled){
    assert.ok(menuFor(site).every(item=>/串/.test(item.name)),site.name)
    assert.ok(menuFor(site).every(item=>item.hp>0),site.name)
  }
  const fruit=stalls.find(s=>s.name==='时令水果')
  assert.ok(menuFor(fruit).every(item=>/枇杷|梨|橙|杨梅|李子/.test(item.name)))
  const tea=doors.find(s=>s.name==='茶百道')
  assert.ok(menuFor(tea).every(item=>/茶|奶|甘露/.test(item.name)))
  const hardware=doors.find(s=>s.name==='天翼百货')
  assert.ok(menuFor(hardware).every(item=>item.kind==='material'&&/扳手|螺丝刀|钳|零件|油壶/.test(item.name)))
})

test('every listed price is the purchase price, and the result reaches the right inventory destination',()=>{
  for(const site of doors){
    const item=menuFor(site)[0],saved={data:JSON.stringify({version:2,bag:[],vault:[],closet:[]})}
    const state=game(saved)
    assert.equal(purchase(state,site,{...item,cost:item.cost+1}).error,'unlisted')
    assert.equal(state.money,20000)
    const result=purchase(state,site,item)
    assert.equal(result.error,undefined,site.name)
    assert.equal(state.money,20000-item.cost,site.name)
    const bin=wearable(item)?state.pack.closet:state.pack.bag
    const owned=bin.find(g=>g.name===item.name)
    assert.deepEqual(owned,{...item,qty:1},site.name)
    if(item.hp){
      const before={hp:state.hp,stamina:state.stamina}
      const meal=eat(state,owned)
      assert.ok(meal)
      assert.equal(state.hp,before.hp+item.hp)
      assert.equal(state.stamina,before.stamina+staminaFor(item))
      assert.equal(state.buffs[meal.buff.key],buffFor(item).dur)
      assert.equal(state.pack.bag.some(g=>g.name===item.name),false)
    }
  }
})

test('hardware is storable and all 75 stalls keep their own prices and effects',()=>{
  const hardware=doors.find(s=>s.name==='天翼百货'),tool=menuFor(hardware)[0],state=game()
  assert.equal(tool.kind,'material')
  assert.equal(purchase(state,hardware,tool).error,undefined)
  const owned=state.pack.bag.find(g=>g.name===tool.name)
  assert.ok(state.pack.transfer('bag',owned))
  assert.equal(state.pack.vault.find(g=>g.name===tool.name).cost,tool.cost)
  const stallNames=new Set()
  for(const site of stalls){
    const entry=catalogFor(site),items=menuFor(site)
    assert.ok(entry,site.name)
    assert.equal(items.length,5,site.name)
    for(const item of items){
      assert.ok(item.hp>0,`${site.name} ${item.name}`)
      assert.ok(item.cost>0&&Number.isInteger(item.cost),`${site.name} ${item.name}`)
      assert.ok(!stallNames.has(item.name),`duplicate ${item.name}`)
      stallNames.add(item.name)
    }
  }
  assert.equal(stallNames.size,375)
})

