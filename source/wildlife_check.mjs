import assert from 'node:assert/strict'
import {Raycaster} from 'three'
import {gameMeat,pelt,packKey,limits} from './inventory.js'
import {BOW,CLUB,MACHETE} from './equipment.js'

// Exercise the actual bundled player, projectile, damage, UI and save paths.
export function checkWildlife({sim,frame,tap,get,pick}){
 const {state:s,hero,world,press,release,camera,move,action}=sim
 const {wildlife:w,player:p,pack}=s
 const wait=n=>{for(let i=0;i<n;i++)frame(50)}
 move(48,66.5,0)
 w.poseForPhoto()
 s.pitch=.176
 action.equip(BOW,true)
 wait(2)
 const mesh=hero.root.parent.getObjectByName('海滨林地 · 野兽与猎获')
 assert.ok(mesh?.visible&&mesh.geometry.drawRange.count>0)
 for(const a of w.animals.slice(0,3)){
   assert.ok(!world.blocked(a.x,a.z,a.breed.r)&&world.clear(p,a),'blocked photo '+a.type)
   const center=p.clone().set(a.x,a.y+a.breed.h,a.z)
   const projected=center.clone().project(camera)
   assert.ok(Math.abs(projected.x)<.92&&Math.abs(projected.y)<.86)
   const r=new Raycaster(camera.position,center.clone().sub(camera.position).normalize())
   assert.ok(r.intersectObject(mesh).some(h=>Math.abs(h.distance-camera.position.distanceTo(center))<1.3),'in frame '+a.type)
   console.log(a.type,'NDC',projected.x.toFixed(3),projected.y.toFixed(3))
 }
 assert.match(get('prompt').innerHTML,/警觉/)
 assert.equal(world.stalls.length,75)
 assert.equal(world.doors.length,61)
 assert.equal(world.people.filter(q=>q.job==='cook').length,58)
 // Use the on-screen camera ray through the boar for a charged third-person shot.
 const [boar,wolf,hare]=w.animals
 press('Fire');wait(19);release('Fire');frame();wait(4)
 assert.equal(s.arrows,11)
 assert.equal(boar.hp,16,'fully drawn arrow')
 assert.ok(boar.hurt>s.time-.16)
 console.log('charged bow on first camera, damage, flinch and ammo OK')
 for(const a of w.animals)if(a!==boar)Object.assign(a,{hp:0,mode:'gone',retry:Infinity})
 s.view=1
 move(boar.x,boar.z+4,0)
 s.pitch=Math.atan2(p.y+1.587-boar.y-boar.breed.h,4)+.015
 action.equip(1,true);wait(2)
 tap('Fire');frame()
 assert.equal(boar.hp,0)
 assert.equal(s.ammo[1],11)
 assert.equal(boar.mode,'dead')
 // Drive the real drop table until we have two portions and a pelt.
 // Verify every transfer, including a kill which rolled no items.
 const count=g=>pack.bag.find(q=>q.name===g.name)?.qty||0
 const expected=[0,0]
 move(boar.x,boar.z+1,0)
 for(let i=0;i<40;i++){
   if(i){
     const a=i%2?wolf:boar
     Object.assign(a,{mode:'wander',x:p.x,z:p.z-1,y:p.y,hp:a.breed.hp})
     w.damage(a,110)
   }
   const fallen=i%2?wolf:boar
   for(const item of fallen.items)expected[Number(item.kind==='pelt')]++
   wait(15)
   assert.deepEqual([count(gameMeat),count(pelt)],expected)
   assert.equal(fallen.items.length,0)
   if(expected[0]>=2&&expected[1])break
 }
 assert.ok(expected[0]>=2&&expected[1])
 assert.equal(s.arrows,12,'recover arrow at actual impact')
 const meat=pack.bag.find(g=>g.name===gameMeat.name)
 s.hp=44
 tap('KeyB');pick(gameMeat.name);frame()
 assert.equal(s.hp,66)
 assert.equal(meat.qty,expected[0]-1)
 const money=s.money
 tap('KeyB')
 get('packActions').children.find(o=>o.textContent==='出售').click()
 pick(gameMeat.name);pick(pelt.name)
 assert.equal(s.money,money+25)
 assert.deepEqual([count(gameMeat),count(pelt)],[expected[0]-2,expected[1]-1])
 assert.equal(s.journal.cash.hunting,25)
 assert.equal(s.journal.cash.fish,0)
 tap('KeyB')
 console.log('pistol kill, ground loot, bag meal and sales OK')
 assert.ok(pack.transfer('vault',pack.vault.find(g=>g.gun===MACHETE)))
 for(const gun of [CLUB,MACHETE]){
   wait(13)
   move(48,65,0)
   Object.assign(hare,{hp:18,mode:'wander',x:48,z:63,items:[],pace:0,until:s.time+2})
   action.equip(gun,true);frame();tap('Fire');frame()
   assert.equal(hare.hp,0,'melee kill '+gun)
   hare.items=[]
 }
 wait(13)
 move(48,65,0)
 Object.assign(wolf,{hp:68,mode:'windup',x:48,z:63.8,until:0})
 s.armor=.85;s.immune=0;s.hp=50
 frame(50)
 assert.equal(s.hp,30)
 assert.ok(s.shock&&s.immune)
 wait(5)
 assert.ok(p.z>65.3)
 Object.assign(wolf,{mode:'windup',z:p.z-1,until:0})
 s.hp=8;s.immune=0
 frame(50)
 assert.ok(s.down>3.7&&!s.hp)
 move(48,72,0)
 wait(81)
 assert.equal(s.hp,60)
 assert.ok(s.immune>2)
 console.log('club, machete, armor, bite, recoil, down and automatic recovery OK')
 // A missed arrow must rest on the raised trail and survive a full quiver.
 for(const a of w.animals)Object.assign(a,{hp:0,mode:'gone',retry:Infinity,items:[]})
 move(48,65,0)
 s.view=1;s.pitch=.55
 action.equip(BOW,true)
 press('Fire');wait(10);release('Fire');wait(7)
 assert.equal(action.activeArrows,1)
 const arrow=hero.root.parent.children.find(o=>o.isGroup&&o.children.length===2&&o.children[0].geometry?.type==='CylinderGeometry'&&o.children[0].geometry.parameters.radiusTop===.009)
 assert.ok(arrow)
 const {x,z,y}=arrow.position
 move(x,z,0)
 assert.ok(Math.abs(p.y-y)<.03,'arrow ended below forest floor')
 assert.ok(pack.recoverArrow(24-s.arrows))
 wait(10)
 assert.equal(action.activeArrows,1)
 assert.ok(pack.consumeArrow())
 wait(2)
 assert.equal(action.activeArrows,0);assert.equal(s.arrows,24)
 assert.equal(pack.bag.filter(g=>g.kind==='ammo').length,1)
 wait(13)
 press('Fire');wait(4);release('Fire');frame()
 assert.equal(action.activeArrows,1)
 get('reset').click();frame()
 assert.equal(action.activeArrows,0)
 assert.equal(w.animals.filter(a=>a.hp).length,8)
 console.log('ground arrow, full quiver retry and reset OK')
 const restock=()=>get('packActions').children.find(b=>b.textContent.startsWith('补充箭矢'))
 assert.ok(pack.consumeArrow(s.arrows-21))
 sim.social.openVault()
 assert.equal(restock().textContent,'补充箭矢 ×3')
 restock().click()
 assert.equal(s.arrows,24)
 assert.ok(!restock())
 const save=JSON.parse(localStorage.getItem(packKey))
 assert.equal(save.bag.find(g=>g.kind==='ammo').qty,24)
 tap('Escape')
 assert.ok(pack.consumeArrow(24))
 while(pack.bag.length<limits.bag)assert.ok(pack.add({kind:'bag',name:'占位'+pack.bag.length}))
 sim.social.openVault()
 restock().click()
 assert.equal(s.arrows,0)
 assert.match(get('lead').textContent,/背包已满/)
 tap('Escape')
 console.log('armory partial refill, immediate save and full-bag notice OK')
}
