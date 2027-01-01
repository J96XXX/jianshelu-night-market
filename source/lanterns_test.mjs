import test from 'node:test'
import assert from 'node:assert/strict'
import {cityMeta} from './cityMeta.mjs'
import {readLanterns,festival,prizes,lights} from './lanterns.js'
import {createJournal,views,budget} from './journal.js'
import {inventory,packKey,limits} from './inventory.js'
import {weapons} from './equipment.js'
import {purchase,eat} from './checkout.js'
import {buffFor,menuFor} from './goods.js'
import {games,island} from './island.js'
import {settle} from './streetGames.js'
import {setupTrading} from './trading.js'
import {createGame,advance,substitute} from './minigames.js'
import {Match,project,award} from './match.js'
import {encode,decode} from './protocol.js'
import {matchLoop} from './matchLoop.mjs'

const meta=cityMeta()
const tower=games.find(v=>v.id==='photo')
function setup(store=new Map()){
 const w={stalls:meta.stalls.map(([x,z,name],id)=>({id,x,z,name})),people:[],doors:[],vehicles:[]}
 const trade=setupTrading(w)
 trade(20)
 const storage={getItem:key=>store.get(key),setItem:(k,v)=>store.set(k,v)}
 const s={money:108,coinsCollected:0,player:{x:0,z:46},time:1,tasted:new Set(),ammo:weapons.map(w=>w.capacity),hp:80,stamina:50}
 s.pack=inventory(s,weapons,()=>storage)
 const j=s.journal=createJournal(w,s),f=s.festival=festival(w,s,tower)
 const go=i=>{const [,,x,z]=views[i];Object.assign(s.player,{x,z});s.time++;j.scan();f.tick()}
 const pick=site=>purchase(s,site,menuFor(site).reduce((a,b)=>a.cost<=b.cost?a:b))
 return {w,s,f,j,go,pick,trade,store}
}
test('three actual street actions, claim once and resume the same wallet',()=>{
 const {w,s,f,go,pick,store}=setup()
 go(0);go(0)
 assert.equal(f.count(),1)
 assert.equal(f.claim(0),0)
 pick(w.stalls[0])
 assert.equal(f.count(),2)
 s.seat={table:{}}
 eat(s,s.pack.bag.find(g=>g.hp))
 assert.equal(f.due(),6)
 const pre=s.money
 assert.equal(f.claim(0),6)
 assert.equal(f.claim(0),0)
 assert.equal(s.money,pre+6)
 const copy=setup(store)
 copy.go(0)
 assert.equal(copy.f.count(),3)
 assert.equal(copy.f.claim(0),0)
 assert.equal(copy.s.money,s.money)
 assert.equal(copy.s.tasted.size,1)
 assert.equal(copy.j.cash.start,s.money)
})
test('twelve lights in any order, no bot result or wrong event earns a lamp, prizes cannot be skipped',()=>{
 const {w,f,j,s,go,pick}=setup()
 for(const [k,result] of [['bomb',['exploded',4]],['bridge',['water',0]],['cars',['crash',0]]])f.match(k,result)
 assert.equal(f.count(),0)
 f.match('bridge',['crossed',4]);f.match('bomb',['exploded',3]);f.match('cars',['summit',1])
 go(6);j.land({id:'fish'},'中央栈桥')
 Object.assign(s.player,tower)
 s.down=1;f.tick();assert.ok(!f.done(8))
 s.down=0;s.time++;f.tick()
 assert.ok(!island.wall(tower.x,tower.z,.26))
 go(2);j.jump()
 settle(s,{id:'zhou',level:0,hits:10},'win')
 go(1);go(0);pick(w.stalls[2]);s.seat={};eat(s,s.pack.bag.find(g=>g.hp))
 assert.deepEqual(lights.map((_,i)=>f.done(i)),Array(12).fill(true))
 const start=s.money
 assert.equal(f.claim(1),0)
 for(const [i,prize] of prizes.entries()){
   assert.equal(f.claim(i),prize)
   assert.equal(f.claim(i),0)
 }
 assert.equal(f.due(),0)
 assert.equal(s.money-start,56)
 assert.equal(j.cash.festival,56)
})
test('legacy v2 backpacks migrate without resetting stock, cash or stamps, invalid fields fenced',()=>{
 const {store,s}=setup()
 s.tasted.add(34);s.money=51;s.pack.save()
 const raw=JSON.parse(store.get(packKey))
 assert.ok(raw.lanterns)
 delete raw.lanterns
 store.set(packKey,JSON.stringify(raw))
 const {s:restored,f}=setup(store)
 assert.equal(restored.money,51)
 assert.ok(restored.tasted.has(34))
 assert.equal(f.count(),0)
 for(const v of [null,{},'broken',{mask:4096,claimed:12,gear:8},{mask:-1,claimed:-1,gear:1.1}]){
   assert.deepEqual(readLanterns(v),{mask:0,claimed:0,gear:0})
 }
})
test('perks deduct only once and stack with the existing table multiplier, never inflate HP',()=>{
 const {s,f,j,w,store,pick}=setup()
 assert.equal(f.buy(2),false)
 for(const i of [0,1]){assert.ok(f.buy(i));assert.equal(f.buy(i),false)}
 assert.equal(j.cash.shopping,44)
 assert.equal(s.money,64)
 const copy=setup(store)
 assert.equal(copy.f.data.gear,3)
 assert.equal(copy.s.money,64)
 pick(w.stalls[0])
 const g=s.pack.bag.find(g=>g.hp),original=buffFor(g)
 s.seat={}
 const meal=eat(s,g)
 assert.equal(s.buffs[original.key],Math.round(original.dur*2.25))
 assert.equal(meal.hp,Math.min(20,Math.round(g.hp*1.5)))
 assert.equal(buffFor(g).dur,original.dur)
 const poor=setup()
 poor.s.money=17
 assert.ok(!poor.f.buy(0)&&!poor.f.buy(1))
 assert.equal(poor.s.money,17)
})
test('short and long choices use real affordable stalls, 24 hours, all starting ends',()=>{
 const {s,f,trade,w}=setup()
 for(const z of [61,0,-100,-190])for(let h=0;h<24;h++){
   s.player.z=z
   trade(h)
   for(const long of [true,false]){
     const job=f.offer(long)
     if(!job){assert.ok(w.stalls.every(s=>s.closed));continue}
     assert.ok(!job.s.closed&&menuFor(job.s).some(g=>g.cost===job.cost))
     assert.ok(long?job.distance>=105:job.distance>=22&&job.distance<=90)
   }
 }
 trade(20);s.money=0
 assert.equal(f.start(true),false)
 assert.equal(f.job,null)
})
test('pickup needs successful purchase at exact counter, clock starts once, no extra inventory item',()=>{
 const {s,w,f,pick}=setup()
 const pins=[]
 f.connect((stop,stall)=>pins.push([stop,stall]))
 assert.ok(f.start(false))
 const job=f.job
 assert.equal(f.start(true),false)
 pick(w.stalls.find(x=>x!==job.s))
 assert.equal(job.until,undefined)
 s.money=0
 assert.equal(pick(job.s).error,'poor')
 assert.equal(job.until,undefined)
 s.time+=60;s.money=108
 const old=s.pack.bag.reduce((n,g)=>n+g.qty,0)
 pick(job.s)
 assert.equal(s.pack.bag.reduce((n,g)=>n+g.qty,0),old+1)
 const until=job.until
 assert.equal(until,s.time+job.seconds)
 s.time++;pick(job.s)
 assert.equal(until,job.until)
 assert.equal(pins.length,2)
 assert.equal(pins[0][1],job.s)
 assert.equal(pins[1][0][0],job.drop.name)
})
test('closed stalls release reservations and full bags never begin a delivery',()=>{
 const {f,s,pick,trade}=setup()
 f.start(false)
 s.pack.bag.length=0
 for(let i=0;i<limits.bag;i++)s.pack.bag.push({name:'别的物品',qty:1})
 assert.equal(pick(f.job.s).error,'full')
 assert.equal(f.job.until,undefined)
 trade(4);f.tick();assert.equal(f.job,null)
 assert.equal(s.money,108)
})
test('four prompt trips then a late one: bounded tips, stale orders excluded, ledger and save balance',()=>{
 const {f,s,j,w,pick,store}=setup()
 let income=0,last
 for(let i=0;i<5;i++){
   assert.ok(f.start(i%2===1))
   const job=f.job
   assert.notEqual(job.s,last)
   last=job.s
   assert.equal(job.tip,(job.long?8:4)+2*Math.min(2,i))
   pick(job.s)
   const pre=s.money
   Object.assign(s.player,job.drop)
   s.time=job.until+(i===4?.01:0)
   s.down=1;f.tick()
   assert.equal(s.money,pre)
   s.down=0;f.tick();f.tick()
   const paid=job.base+(i===4?0:job.tip)
   assert.equal(s.money,pre+paid)
   assert.equal(f.job,null)
   income+=paid
 }
 assert.equal(f.chain,0)
 assert.equal(j.cash.courier,income)
 assert.equal(j.cash.rebates,30)
 assert.equal(budget(w,s).other,income)
 assert.equal(setup(store).s.money,s.money)
})
test('delivery is session-only and cancelled orders cannot be cashed',()=>{
 const {f,s,pick,store}=setup()
 f.start(true);pick(f.job.s)
 const old=s.money
 Object.assign(s.player,f.job.drop)
 assert.equal(setup(store).f.job,null)
 f.cancel();f.tick()
 assert.equal(s.money,old)
})
const play=(kind,humans=2)=>{
 const sim=createGame(kind,{humans,seed:3})
 advance(sim,[],3000)
 return sim
}
function snapshot(s){
 const seats=Array.from({length:s.humans},(_,i)=>String(i).repeat(16))
 const v=project(s)
 const msg=encode({type:'state',seats,n:1,match:1,kind:s.kind,view:v})
 assert.ok(msg&&msg.length<1024)
 assert.deepEqual(decode(msg,'client').view,v)
 return v
}
test('bomb high throw buffers until 300 ms, skips eliminated players and can only fire once',()=>{
 const s=play('bomb')
 Object.assign(s,{holder:0,fuse:2500})
 s.actors[1].out=true
 advance(s,[{push:true}],2)
 advance(s,[],278)
 assert.equal(s.holder,0)
 advance(s)
 assert.equal(s.holder,3)
 assert.equal(snapshot(s).actors[0][8],1)
 assert.equal(s.fuse,2200)
 Object.assign(s,{holder:0,held:400})
 advance(s,[{push:true}])
 assert.equal(s.holder,0)
 advance(s,[{pass:1}])
 assert.equal(s.holder,2)
})
test('bomb buffered throw cleared on substitution, two survivors cannot skip back to self',()=>{
 const s=play('bomb')
 s.holder=1
 advance(s,[{},{push:true,x:-1}])
 substitute(s,1,true);substitute(s,1,false)
 assert.equal(s.skip,false)
 for(const a of s.actors.slice(2))a.out=true
 advance(s,[{},{push:true}],400)
 assert.equal(s.holder,1)
 advance(s,[{},{pass:-1}])
 assert.equal(s.holder,0)
})
test('bridge parry works on the same step from either seat, expires at 400 ms, shares cooldown',()=>{
 for(const defender of [0,1]){
   const s=play('bridge')
   s.actors[2].out=s.actors[3].out=true
   advance(s,[],800)
   const cmds=[{push:true},{push:true}]
   cmds[defender].z=-1
   advance(s,cmds)
   const d=s.actors[defender],a=s.actors[1-defender]
   assert.equal(d.vx,0)
   assert.equal(d.cooldown,1200)
   assert.ok(Math.abs(a.vx)>4)
   assert.equal(snapshot(s).actors[defender][9],'wave')
 }
 const s=play('bridge')
 s.actors[2].out=s.actors[3].out=true
 advance(s,[],800)
 advance(s,[{z:-1,push:true}],20)
 advance(s,[],380)
 advance(s,[{push:true},{push:true}])
 assert.ok(s.actors[0].vx<0)
 assert.equal(s.actors[0].cooldown,800)
})
test('uphill draft requires a close same-lane target, respects invulnerability and charge',()=>{
 const s=play('cars',4),[a,b]=s.actors
 b.z=2
 advance(s,[{push:true}])
 assert.equal(a.cooldown,0)
 b.lane=b.x=0;b.shield=100
 advance(s,[{push:true}]);assert.equal(a.cooldown,0)
 b.shield=0
 const hp=b.hearts,lead=b.z-a.z
 advance(s,[{push:true}])
 const v=snapshot(s)
 assert.deepEqual([v.actors[0][9],v.actors[1][9]],['push','wave'])
 assert.equal(a.cooldown,1400)
 assert.ok(b.z-a.z<lead)
 advance(s,[{push:true}],600)
 assert.equal(a.cooldown,800)
 assert.equal(b.hearts,hp)
 b.z=a.z+5.1;a.cooldown=0
 advance(s,[{push:true}]);assert.equal(a.cooldown,0)
})
test('actual local relay forwards all three moves from guest, terminal reward issued once',t=>{
 t.mock.timers.enable({apis:['Date','setTimeout'],now:100000})
 const {WS,flush}=matchLoop()
 for(const kind of ['bomb','bridge','cars']){
   const {s:wallet,f}=setup()
   let payouts=0
   const opts={kind,endpoint:'ws://localhost:8787',WebSocketImpl:WS,now:()=>Date.now()}
   const host=new Match(opts),peer=new Match({...opts,onResult:r=>{payouts++;f.match(kind,r);award(wallet,r)}})
   const run=ms=>{for(let i=0;i<ms;i+=20){t.mock.timers.tick(20);flush();peer.tick(20);flush();host.tick(20);flush()}}
   host.net.host();run(100);peer.net.join(host.net.room);run(100)
   assert.ok(host.start(3))
   run(kind==='bridge'?3800:3000)
   const sim=host.sim
   if(kind==='bomb')Object.assign(sim,{holder:1,held:400})
   if(kind==='bridge'){peer.local.z=-1;host.local.push=true}
   if(kind==='cars'){sim.actors[1].lane=sim.actors[1].x=0;sim.actors[0].z=2}
   peer.local.push=true
   run(160)
   assert.equal(peer.view.actors[1][8]>0,true,kind)
   if(kind==='bomb')assert.equal(peer.view.holder,4)
   else assert.equal(peer.view.actors[1][9],kind==='bridge'?'wave':'push')
   run(38000)
   assert.equal(peer.view.phase,'finished')
   peer.checkResult();peer.checkResult()
   assert.equal(payouts,1)
   assert.deepEqual(host.view,peer.view)
   peer.close();host.close();flush()
 }
})

test('nearby bot still intercepts a push when a farther human is guarding',()=>{
 const s=play('bridge')
 advance(s,[],800)
 advance(s,[{push:true},{push:true,z:-1}])
 assert.ok(s.events.some(e=>e.type==='push'&&e.from===0&&e.to===2))
 assert.ok(s.actors[2].vx>0)
 assert.equal(s.actors[0].vx,0)
})
test('after all tasting stamps, both delivery distances still work',()=>{
 const {s,f,w}=setup()
 s.tasted=new Set(w.stalls.map(site=>site.id))
 assert.ok(f.offer(true)&&f.offer(false))
})

test('courier: only offer food the current bag can take, even at capacity',()=>{
 const {s,w,f}=setup()
 s.pack.bag.length=0
 for(let i=0;i<limits.bag;i++)s.pack.bag.push({name:'已占'+i,kind:'tea',qty:1})
 assert.equal(f.offer(),undefined)
 const sku=menuFor(w.stalls[0])[0]
 s.pack.bag[0]={...sku,qty:19}
 const order=f.offer()
 assert.ok(order)
 assert.equal(order.cost,sku.cost)
 assert.ok(menuFor(order.s).some(g=>g.name===sku.name))
 s.pack.bag[0].qty=20
 assert.equal(f.start(false),false)
})
test('confirming an obsolete quote must not accept a different stall silently',()=>{
 const {f}=setup()
 const quoted=f.offer()
 quoted.s.closed=true
 assert.equal(f.start(false,quoted),false)
 assert.equal(f.job,null)
 assert.ok(f.start(false))
})
test('a pending tip stays visible when browsing another lantern, delivery receipt survives other notices',()=>{
 const {f,s,pick,j}=setup()
 f.start(true);const order=f.job;pick(order.s)
 f.track(5)
 assert.match(f.objective(),/秒/)
 s.time=order.until-.2
 Object.assign(s.player,order.drop)
 f.tick();f.light(0)
 assert.equal(f.receipt.amount,order.base+order.tip)
 assert.equal(f.receipt.amount,j.cash.courier)
 assert.equal(f.receipt.quick,true)
 assert.equal(f.receipt.cost,j.cash.shopping)
 assert.equal(f.receipt.net,j.cash.courier-j.cash.shopping)
})
test('guard intent remains on the push edge after both keys lift in a short frame',()=>{
 const s=play('bridge')
 s.actors[2].out=s.actors[3].out=true
 advance(s,[],800)
 advance(s,[{z:-1,push:true},{push:true}],5)
 advance(s,[{z:0},{}],15)
 assert.equal(s.actors[0].action,'wave')
 assert.ok(s.events.some(e=>e.type==='counter'))
 assert.equal(s.actors[0].z,0)
})
test('draft contest goes to closest pair, independent of actor array order',()=>{
 for(const reverse of [false,true]){
   const s=play('cars',4)
   for(const [i,a] of s.actors.entries()){
     a.x=a.lane=0
     a.z=[0,2,2.5,10][i]
   }
   if(reverse)s.actors.reverse()
   advance(s,[{push:true},{push:true},{},{}])
   assert.deepEqual(s.events.filter(e=>e.type==='draft'),[{type:'draft',from:1,to:2}])
 }
})
test('local relay: a release arriving behind guard may not convert it into a shove',()=>{
 const m=new Match({kind:'bridge'})
 m.net.id='a'.repeat(16);m.net.owner=m.net.id
 const guest='b'.repeat(16)
 m.net.peers.add(guest)
 m.net.status='online';m.sync()
 assert.ok(m.start(2))
 const s=m.sim
 s.actors[2].out=s.actors[3].out=true
 advance(s,[],3800)
 for(const [n,push,z] of [[1,true,-1],[2,false,0]])m.receive({type:'input',id:guest,match:m.match,n,x:0,z,edge:0,push})
 m.local.push=true;m.tick(20)
 assert.equal(s.actors[1].action,'wave')
 assert.ok(s.events.some(e=>e.type==='counter'))
})

test('host replay requires acknowledged settlement, all original seats, and live peers, then resets actions',()=>{
 const m=new Match({kind:'bridge'})
 const host='a'.repeat(16),guest='b'.repeat(16)
 m.net.id=host;m.net.owner=host;m.net.peers.add(guest)
 m.net.status='online';m.sync()
 const votes=new Set([host,guest])
 assert.ok(m.start(3))
 assert.equal(m.replay(votes),false)
 advance(m.sim,[],33200)
 assert.ok(m.sim.result)
 assert.equal(m.replay(votes),false)
 m.receive({type:'settled',match:1})
 assert.equal(m.replay(new Set([guest])),false)
 m.net.peers.delete(guest)
 assert.equal(m.replay(votes),false)
 m.net.peers.add(guest)
 m.push()
 assert.ok(m.replay(votes))
 assert.equal(m.match,2)
 assert.deepEqual(m.seats,[host,guest])
 assert.equal(m.sim.elapsed,0)
 assert.equal(m.local.push,false)
 assert.equal(m.replay(votes),false)
})
test('short guest guard survives the actual 84ms send throttle, without new fields on the wire',t=>{
 t.mock.timers.enable({apis:['Date','setTimeout'],now:100000})
 const {WS,flush}=matchLoop()
 const opts={kind:'bridge',endpoint:'ws://localhost:8787',WebSocketImpl:WS,now:()=>Date.now()}
 const host=new Match(opts),guest=new Match(opts)
 const run=ms=>{for(let i=0;i<ms;i+=20){t.mock.timers.tick(20);flush();guest.tick(20);flush();host.tick(20);flush()}}
 host.net.host();run(100);guest.net.join(host.net.room);run(100)
 assert.ok(host.start(1))
 run(3900)
 guest.local.z=-1;guest.push();guest.local.z=0
 run(180)
 assert.ok(host.sim.actors[1].cooldown>0)
 assert.equal(guest.view.actors[1][9],'wave')
 run(100)
 assert.equal(host.controls[1].z,0)
 assert.equal(guest.net.status,'online')
 guest.close();host.close();flush()
})
test('left high throw survives release on a partial tick and skips a fallen neighbor',()=>{
 const s=play('bomb')
 Object.assign(s,{holder:0,held:300,fuse:880})
 s.actors[5].out=true
 advance(s,[{push:true,pass:-1}],4)
 advance(s,[],16)
 assert.equal(s.holder,3)
 assert.equal(s.fuse,860)
 assert.equal(s.actors[0].cooldown,1)
 assert.deepEqual(s.events.find(e=>e.type==='skip'),{type:'skip',from:0,over:4,to:3})
})
test('all four milestone claims are atomic in the stored wallet, including old button callbacks',()=>{
 const {f,s,store}=setup()
 for(let i=11;i>=0;i--)f.light(i)
 for(const [i,v] of prizes.entries()){
   assert.equal(f.claim(i),v)
   assert.equal(f.claim(i),0)
   const checkpoint=setup(store)
   assert.equal(checkpoint.f.data.claimed,i+1)
   assert.equal(checkpoint.f.count(),12)
   assert.equal(checkpoint.s.money,s.money)
   assert.equal(checkpoint.f.claim(i),0)
 }
 assert.equal(s.money,164)
})
