import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {siteAt} from './homeLayout.js'
import {stations,approach,beginHome,advanceHome,nextHome} from './homeActivities.js'
import {catalog} from './homePanel.js'
import {sofaSeat} from './tvSeat.js'
import {inventory,limits,packKey} from './inventory.js'
import {menuFor} from './goods.js'
import {species} from './anglingRules.js'

const {boxes,cylinders,terrain}=JSON.parse(readFileSync('../resources/port/collision.json'))
const samples=[]
for(let i=0;i<terrain.length;i+=3)samples[Math.round((terrain[i]+70)/2.5)+57*Math.round((terrain[i+2]+70)/2.5)]=Math.round(terrain[i+1]*1000)
globalThis.document={getElementById:()=>({textContent:JSON.stringify({boxes,cylinders,samples}),remove(){}})}
const {portWall,homeBay,offsetX,offsetZ}=await import('./portGround.js')
const X=homeBay.x+offsetX,Z=homeBay.z+offsetZ,floor=homeBay.y+.012
const free=(x,z)=>!portWall(X+x,Z+z,.24)
const noop=()=>{}
for(const [name,place] of Object.entries(stations)){
 test(name+' | collision-free approaches, aligned pose, camera, input lock and safe exit',()=>{
   const [cx,cy,cz]=place.eye
   assert.ok(!portWall(X+cx,Z+cz,.09,homeBay.y+cy),'camera')
   for(const q of place.landings)assert.ok(free(q.x,q.z),'landing '+JSON.stringify(q))
   const player=new T.Vector3(),state={player,gun:1}
   let ok=true,closed=0
   const seat=sofaSeat({state,X,Z,floor,world:{blocked:(x,z)=>!free(x-X,z-Z)},resetInput:noop,stride:noop,notice:noop,
     ready(){beginHome(state.watching)},close(){closed++},move(x,z){player.set(x,floor,z)}})
   let n=0
   for(let i=-65;i<=65;i++)for(let j=-43;j<=44;j++){
     const x=i/10,z=j/10
     if(siteAt(x,z)!==name||!free(x,z))continue
     if(!approach({x,z},place,free)){
       if(ok)console.log(name,'unreachable',x,z)
       ok=false;continue
     }
     if(n++%23)continue
     player.set(X+x,floor,Z+z);player.a=1
     const kind=name==='table'?'tea':name==='desk'?'book':name
     assert.ok(seat.start(false,kind,place))
     assert.ok(!seat.start(true))
     for(let k=0;k<130;k++)seat.tick(1/30)
     const w=state.watching
     assert.equal(w.phase,'seated')
     assert.equal(w.leisure.kind,kind)
     assert.equal(player.x,X+place.x);assert.equal(player.z,Z+place.z)
     assert.ok(Math.abs(Math.cos(player.a-place.yaw)-1)<1e-6)
     assert.equal(state.gun,0)
     seat.leave()
     for(let k=0;k<36;k++)seat.tick(1/30)
     assert.ok(!state.watching&&free(player.x-X,player.z-Z)&&closed)
     assert.equal(state.gun,1)
   }
   assert.ok(n>0&&ok)
 })
}
test('shower boost only after wiping, flush once, food capped and turn/refill independent',()=>{
 const state={hp:21,stamina:64,buffs:{warmth:0}}
 const notes=[],note=(...args)=>notes.push(args)
 const step=(a,n)=>{for(let i=0;i<n;i++)advanceHome(a,.05,state,note)}
 const w={activity:'shower'},a=beginHome(w)
 step(a,31);assert.ok(a.scrub>.95&&a.spray===1);assert.equal(state.hp,21)
 step(a,52);assert.ok(a.wipe>.95&&a.scrub===0)
 step(a,35);assert.equal(a.spray,0)
 step(a,62);assert.equal(a.spray,1)
 assert.deepEqual([state.hp,state.buffs.clean,state.buffs.warmth,state.stamina],[36,90,45,94])
 assert.ok(notes.filter(n=>n[4]==='noise').length>15)
 const toilet=beginHome(w,'wc')
 step(toilet,19);assert.ok(toilet.press>.9)
 const count=notes.length
 step(toilet,65);assert.equal(notes.length,count)
 assert.ok(notes.some(n=>n[0]===1850))
 state.hp=98
 for(const k of ['stove','fridge','fruit']){
   const f=beginHome(w,k);step(f,75)
   assert.equal(state.hp,100);assert.ok(f.paid)
 }
 const desk={activity:'book',place:stations.desk}
 step(beginHome(desk),21);assert.match(desk.leisure.caption,/灯塔/)
 assert.ok(nextHome(desk));step(desk.leisure,22);assert.equal(desk.leisure.page,1)
 const table={activity:'tea',place:stations.table}
 step(beginHome(table),130);assert.ok(nextHome(table,true))
 assert.equal(table.leisure.kind,'fruit')
 step(table.leisure,71);assert.ok(nextHome(table));assert.equal(table.leisure.kind,'tea')
})
test('fish wall keeps weight-only and grade-only histories and masks unseen species',()=>{
 const [a,b,c]=species
 const result=catalog({records:{[a.id]:.52,[c.id]:1.24},prices:{[b.id]:[0,19,22],[c.id]:[18,0,34]}})
 assert.equal(result.length,6)
 assert.equal(result[0].kg,.52);assert.deepEqual(result[0].best,[0,0,0])
 assert.equal(result[1].kg,0);assert.deepEqual(result[1].best,[0,19,22])
 assert.equal(result[2].kg,1.24);assert.deepEqual(result[2].best,[18,0,34])
 assert.deepEqual(result.map(r=>r.known),[true,true,true,false,false,false])
})
test('retail to backpack, vault, closet, full bag, outfit restoration and v2 migration',()=>{
 const state={money:110,ammo:[]},weapons=[{}, {name:'手枪'}]
 let data=JSON.stringify({version:2,bag:[],vault:[]})
 const storage=()=>({getItem(k){assert.equal(k,packKey);return data},setItem(k,s){data=s}})
 let p=inventory(state,weapons,storage)
 const coat=menuFor({name:'服装店'})[2],shoe=menuFor({name:'鞋店'})[0]
 assert.ok(p.add(coat)&&p.add(shoe))
 assert.ok(p.transfer('bag',p.bag[0]))
 assert.ok(p.shelve('vault',p.vault[0]))
 assert.ok(!p.add(coat)&&!p.shelve('closet',{}))
 assert.ok(p.wear(p.closet.at(-1))&&p.wear(p.bag[0]))
 assert.equal(state.armor,.85);assert.equal(state.sprint,1.22)
 assert.ok(!p.discard(p.bag[0])&&!p.transfer('bag',p.bag[0]))
 const fresh={money:0,ammo:[]}
 p=inventory(fresh,weapons,storage)
 assert.deepEqual([fresh.wornCoat,fresh.wornShoe,fresh.armor,fresh.sprint],[coat.name,shoe.name,.85,1.22])
 const item=p.closet.at(-1)
 while(p.bag.length<limits.bag)p.add({kind:'bag',name:'物品'})
 assert.ok(!p.shelve('closet',item)&&p.closet.includes(item))
 assert.ok(p.discard(p.bag.at(-1))&&p.shelve('closet',item))
 assert.ok(p.worn(item)&&p.bag.includes(item))
 p.wear(null)
 assert.deepEqual([fresh.wornCoat,fresh.wornShoe,fresh.armor,fresh.sprint],[null,null,1,1])
 data=JSON.stringify({version:2,bag:[],vault:[],closet:['赤陶夹克','赤陶夹克','__proto__',null,'鱼获'],wornCoat:'靛蓝夹克'})
 p=inventory(fresh,weapons,storage)
 assert.equal(p.closet.length,1);assert.equal(fresh.wornCoat,null)
})
test('blocked exit reverses without paying twice, abort and relocation clean up',()=>{
 const place=stations.shower
 const player=Object.assign(new T.Vector3(X-6.08,floor,Z-3.2),{a:0})
 const state={player,hp:41,buffs:{},gun:3}
 let blocked=false
 const seat=sofaSeat({state,X,Z,floor,world:{blocked:()=>blocked},stride:noop,notice:noop,
   ready(){if(!state.watching.leisure)beginHome(state.watching)},close:noop,resetInput:noop,
   move(x,z){player.set(x,floor,z)}})
 const tick=n=>{for(let i=0;i<n;i++)seat.tick(1/30)}
 seat.start(false,'shower',place)
 seat.leave();tick(20)
 assert.equal(state.watching,null);assert.equal(state.gun,3)
 assert.ok(seat.start(true,'shower',place))
 const a=state.watching.leisure
 advanceHome(a,5.2,state,noop)
 seat.leave();blocked=true;tick(30)
 assert.equal(state.watching.phase,'seated')
 assert.equal(state.watching.leisure,a)
 advanceHome(a,.35,state,noop)
 assert.equal(state.hp,56)
 blocked=false
 player.set(12,1,22)
 tick(2)
 assert.equal(state.watching,null);assert.equal(state.gun,3)
 assert.equal(player.x,12)
})

test('an occupied entry during cancellation cannot snap the player across a chair',()=>{
 const place=stations.table,q=place.landings[0],alt=place.landings[1]
 const player=Object.assign(new T.Vector3(X+q.x,floor,Z+q.z),{a:0})
 const state={player,gun:2}
 let departed=0
 const seat=sofaSeat({state,X,Z,floor,world:{blocked:(x,z)=>!free(x-X,z-Z)},stride:noop,notice:noop,
   ready:noop,close:noop,resetInput:noop,depart(){departed++},move(x,z){player.set(x,floor,z)}})
 seat.start(false,'tea',place)
 for(let i=0;i<20;i++)seat.tick(1/60)
 assert.equal(state.watching.phase,'sitting')
 state.contacts={free:x=>x>X+place.x}
 seat.leave()
 for(let i=0;i<115;i++){
   const before=player.clone()
   seat.tick(1/60)
   assert.ok(player.distanceTo(before)<.066,'excessive slide '+player.distanceTo(before)+' at '+i)
 }
 assert.equal(state.watching,null)
 assert.equal(departed,1)
 assert.equal(player.x,X+alt.x)
 assert.equal(state.gun,2)
})

test('one visitor can occupy both normal bathroom exits without trapping the player',()=>{
 for(const name of ['shower','wc']){
   const place=stations[name],q=place.landings[0]
   const player=Object.assign(new T.Vector3(X+q.x,floor,Z+q.z),{a:0})
   const state={player,gun:3}
   const seat=sofaSeat({state,X,Z,floor,world:{blocked:(x,z)=>!free(x-X,z-Z)},stride:noop,notice:noop,
     ready:noop,close:noop,resetInput:noop,move(x,z){player.set(x,floor,z)}})
   seat.start(true,name,place)
   state.contacts={free:(x,z)=>Math.hypot(x-X-q.x-.14,z-Z-q.z)>.46}
   for(const v of place.landings)assert.ok(!state.contacts.free(X+v.x,Z+v.z))
   seat.leave()
   for(let i=0;i<65;i++)seat.tick(1/60)
   assert.ok(!state.watching&&free(player.x-X,player.z-Z)&&state.contacts.free(player.x,player.z),name)
 }
})
