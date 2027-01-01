import assert from 'node:assert/strict'
import {Raycaster} from 'three'
import {menuFor} from './goods.js'
import {packKey} from './inventory.js'

export function checkFurniture({sim,frame,tap,get,pick,store,boxes}){
 const {hero,camera,state:s,world,move,fishing,sound,press,release}=sim
 const {pack,player:p}=s
 const X=166+boxes[9][0],Z=83+boxes[9][2]
 const house=hero.root.parent.getObjectByName('恶搞之家')
 const notes=[]
 sound.note=(...args)=>notes.push(args)
 const step=n=>{for(let i=0;i<n;i++)frame(50)}
 const bone=name=>hero.skin.model.getObjectByName('Bip01_'+name).getWorldPosition(p.clone())
 const at=(x,z)=>{move(X+x,Z+z,0);step(2);assert.ok(!world.blocked(p.x,p.z))}
 const errors=[]
 function checkView(name){
   const log=msg=>errors.push(name+' '+msg)
   if(!hero.root.visible||world.wall(camera.position.x,camera.position.z,.09,camera.position.y))log('camera')
   assert.ok(Math.abs(camera.rotation.z)<1e-4)
   const robe=s.watching.activity==='robe'
   for(const b of robe?['Head','L_Hand','R_Hand','L_Toe0','R_Toe0']:['Head','L_Hand','R_Hand']){
     const pt=bone(b),ray=pt.clone().sub(camera.position)
     if(new Raycaster(camera.position,ray.clone().normalize(),0,ray.length()-.09).intersectObject(house.children[1]).length)log('occluded '+b)
     const ndc=pt.project(camera)
     if(Math.abs(ndc.x)>.97||Math.abs(ndc.y)>.97||ndc.z>=1)log('clipped '+b+' '+ndc.toArray().map(n=>n.toFixed(2)))
     if(s.watching.place.panel&&(camera.aspect<.96?ndc.y<-.05:ndc.x>.05))log('panel overlaps '+b+' '+ndc.toArray().map(n=>n.toFixed(2)))
   }
 }
 function enter(x,z,name){
   at(x,z)
   tap('KeyE')
   for(let i=0;i<110&&s.watching?.phase!=='seated';i++){
     step(1)
     if(world.wall(camera.position.x,camera.position.z,.07,camera.position.y))errors.push('approach '+name+' '+i)
     assert.ok(Math.abs(camera.rotation.z)<1e-4)
   }
   assert.equal(s.watching?.phase,'seated',name+' '+get('prompt').innerHTML)
   assert.equal(s.gun,0)
   step(11)
   const w=s.watching,a=w.leisure
   assert.equal(a.kind,name)
   const hips=bone('Pelvis').y-p.y
   if(w.place.top){
     for(const side of ['L','R']){
       const sole=bone(side+'_Foot').y-p.y
       assert.ok(sole>.046&&sole<.174,'foot '+name+' '+sole)
     }
     assert.ok(Math.abs(hips-w.place.top-.123)<.025)
     assert.ok(Math.abs(bone('R_Calf').y-p.y-hips)<.23)
   }else assert.ok(hips>.77)
   checkView(name)
   const aspect=camera.aspect
   for(const ratio of [390/844,844/390,1,16/9]){
     camera.aspect=ratio
     frame(1)
     checkView(name+' '+ratio.toFixed(2))
   }
   camera.aspect=aspect;frame(1)
   return a
 }
 function leave(){
   const name=s.watching.activity
   tap('KeyE')
   for(let j=0;j<20;j++){
     step(1)
     if(world.wall(camera.position.x,camera.position.z,.07,camera.position.y))errors.push('exit '+name+' '+j)
     assert.ok(Math.abs(camera.rotation.z)<1e-4)
   }
   assert.ok(!s.watching&&get('tvHud').hidden&&get('homePanel').hidden)
   assert.equal(s.gun,1)
   assert.ok(!world.blocked(p.x,p.z)&&house.children.slice(6).every(o=>!o.visible))
 }
 const shop=world.doors.find(d=>!d.closed&&menuFor(d).some(g=>g.name==='松绿夹克'))
 assert.ok(shop)
 const cash=s.money
 move(shop.side*6.17,shop.z,shop.side*Math.PI/2);step(2)
 tap('KeyE');step(2);tap('KeyE')
 pick('送到卧室衣柜') // Switch this order to immediate wear out of the backpack.
 pick('松绿夹克')
 assert.equal(s.money,cash-32)
 assert.ok(pack.bag.some(g=>g.name==='松绿夹克'))
 tap('KeyB');pick('松绿夹克')
 assert.equal(s.armor,.85)
 assert.equal(hero.skin.meshes.m024_body.material.color.getHex(),0x22725c)
 tap('Digit2');step(2)
 const list=get('homeList')
 enter(5.44,-1.23,'robe')
 assert.ok(!get('homePanel').hidden)
 const jacket=()=>list.children.find(row=>row.children[1]?.textContent==='松绿夹克')
 jacket().children.at(-1).click()
 assert.ok(pack.closet.some(g=>g.name==='松绿夹克'))
 list.children[0].children.at(-1).click()
 assert.equal(s.armor,1)
 const oldWear=jacket().children[2]
 oldWear.click()
 assert.equal(s.wornCoat,'松绿夹克')
 oldWear.click()
 assert.equal(s.wornCoat,'松绿夹克','stale wardrobe action')
 const saved=JSON.parse(store.get(packKey))
 assert.equal(saved.wornCoat,'松绿夹克')
 assert.ok(saved.closet.includes(saved.wornCoat))
 jacket().children.at(-1).click()
 assert.ok(pack.bag.some(g=>g.name===s.wornCoat))
 leave()
 assert.equal(fishing.records.sea_bass,1.21)
 assert.equal(fishing.records.hairtail,undefined)
 assert.equal(fishing.bag.seen,2)
 for(const [id,x,z] of [['catch',-5.86,1.35],['trophy',3.28,1.18]]){
   enter(x,z,id)
   assert.equal(list.children.length,6)
   assert.equal(get('panelTotal').textContent,'2 / 6 种')
   assert.equal(list.children[1].children[2].textContent,'重量待记录')
   const fish=list.children[3].children
   assert.equal(fish[1].textContent,'海鲈鱼')
   assert.match(fish[2].textContent,/1.21 kg/)
   assert.match(fish[3].children[2].textContent,/金星.*30/)
   assert.match(list.children[0].children[1].textContent,/未捕获/)
   leave()
 }
 s.hp=35
 const tea=enter(2.22,2.65,'tea')
 step(36);checkView('pour')
 assert.ok(tea.tilt>.7)
 step(54);checkView('sip')
 assert.ok(tea.sip>.95&&bone('L_Hand').y>p.y+1.13)
 step(25)
 assert.equal(s.hp,47)
 tap('KeyF');step(38);assert.equal(s.watching.leisure.kind,'fruit');assert.ok(s.hp>=55)
 leave()
 const book=enter(-2.67,-3.2,'book')
 step(10)
 const hand=bone('R_Hand')
 tap('Space');step(9);checkView('turn')
 assert.ok(book.flip>.35&&hand.distanceTo(bone('R_Hand'))>.11)
 step(12);assert.equal(book.page,1)
 leave()
 const bath=enter(-6.06,-3.12,'shower')
 step(22);checkView('rub')
 const spray=house.getObjectByName('花洒水流')
 assert.ok(spray.visible&&spray.count===(sim.uniforms.surfaceDetail.value<.5?32:64)&&spray.instanceMatrix.array.every(Number.isFinite))
 assert.ok(bath.scrub>.98&&bone('R_Hand').y>p.y+1.55)
 step(51);checkView('wipe')
 assert.ok(bath.wipe>.98&&house.getObjectByName('shower').visible)
 assert.ok(bone('R_Hand').y<p.y+1.52)
 step(26);assert.ok(s.buffs.clean>88&&!spray.visible)
 leave()
 const toilet=enter(-5.05,-3.24,'wc')
 step(8);checkView('flush')
 assert.ok(toilet.press>.9&&notes.some(n=>n[0]===1850&&n[6].family==='leisure'))
 step(30);leave()
 const before=notes.filter(n=>n[0]===1850).length
 enter(-5.05,-3.24,'wc')
 leave()
 assert.equal(notes.filter(n=>n[0]===1850).length,before+1,'early exit must flush once')
 for(const [name,x,z] of [['stove',5.3,1.94],['fridge',5.27,3.95]]){
   const a=enter(x,z,name)
   if(name==='fridge'){
     const cup=house.getObjectByName(name),jet=house.getObjectByName('冰箱出水')
     const water=cup.getObjectByName('杯中水面')
     assert.ok(water.visible&&a.water>.9)
     const dock=cup.position.clone(),hand=bone('L_Hand')
     step(24)
     assert.ok(!jet.visible&&cup.position.y>dock.y+.31&&hand.distanceTo(bone('L_Hand'))>.3)
     assert.ok(cup.position.x<dock.x-.13)
     checkView(name+' eat')
     assert.ok(a.lift>.97&&cup.visible)
     step(32)
     assert.ok(!water.visible&&cup.position.distanceTo(dock)<.001)
     tap('Space');step(5)
     assert.ok(jet.visible&&jet.position.x===cup.position.x&&jet.position.z===cup.position.z)
     assert.ok(Math.abs(jet.position.y+jet.scale.y-1.277)<.001)
     leave()
     assert.ok(!jet.visible&&!cup.visible)
     continue
   }
   step(24);checkView(name+' eat')
   assert.ok(a.lift>.97&&house.getObjectByName(name).visible)
   leave()
 }
 const nodes=house.children.length
 s.buffs.warmth=0;s.hp=62
 const washHP=s.hp
 enter(-6.06,-3.12,'shower')
 leave()
 assert.equal(s.hp,washHP,'unfinished wash')
 assert.equal(house.children.length,nodes,'reuse existing water particles')
 assert.ok(s.buffs.clean>0)
 // Compare the same five frames of actual sprint movement with and
 // without the shower effect. Verify it expires in the world loop.
 const cost=()=>{
   // Use the same empty bridge span for both trials. Pedestrians at the
   // market spawn can obstruct a few substeps and correctly stop charging.
   move(176.5,450,0);step(1)
   const startZ=p.z
   assert.ok(!world.wall(p.x,p.z,.3))
   s.stamina=100
   press('KeyW');press('ShiftLeft')
   for(let j=0;j<5;j++){
     step(1)
     assert.ok(s.sprinting&&s.footSpeed>.1,'uninterrupted sprint '+j)
   }
   assert.ok(startZ-p.z>.96,'actual bridge travel '+(startZ-p.z))
   release('ShiftLeft');release('KeyW')
   return 100-s.stamina
 }
 const reduced=cost()
 s.buffs.clean=.05;step(2)
 assert.equal(s.buffs.clean,0)
 const full=cost()
 console.log('stamina charged over 250 ms',reduced,full)
 assert.ok(Math.abs(reduced-3.5)<.01&&Math.abs(full-4.5)<.01,'clean sprint cost '+[reduced,full])

 assert.deepEqual(errors,[])
 console.log('Nine furnishing paths, bones, unobstructed views, props, sound, meals, fish records, store purchase, dressing, save and exit OK')
}

// Includes player, NPC, audio simulation and scene traversal. The test
// renderer doesn't submit work to the graphics driver.
export function profileHome({sim,frame,tap,get,boxes}){
 const {hero,state,move,uniforms}=sim
 const house=hero.root.parent.getObjectByName('恶搞之家')
 const X=166+boxes[9][0],Z=83+boxes[9][2]
 const wait=n=>{for(let i=0;i<n;i++)frame(50)}
 get('quality').click()
 get('quality').click()
 assert.ok(uniforms.surfaceDetail.value<.5)
 for(const [name,x,z] of [['idle',-1.69,1.45],['tea',2.81,3.63],['book',-1.39,-3.35],['shower',-6.08,-3.14],['robe',5.44,-1.23]]){
   move(X+x,Z+z,0)
   wait(3)
   if(name!=='idle'){
     tap('KeyE')
     for(let i=0;i<95&&state.watching?.phase!=='seated';i++)wait(1)
     assert.equal(state.watching?.activity,name)
   }
   const cpu=[]
   let peak=0,tris=0,instances=0
   for(let i=0;i<240;i++){
     const t=process.threadCpuUsage()
     frame(1000/30)
     const elapsed=process.threadCpuUsage(t)
     if(i>=24)cpu.push((elapsed.user+elapsed.system)/1000)
     let meshes=0,tri=0
     for(let k=6;k<house.children.length;k++)house.children[k].traverseVisible(o=>{
       if(!o.isMesh)return
       meshes++
       const n=o.isInstancedMesh?o.count:1
       instances=Math.max(instances,n)
       tri+=o.geometry.index.count*n/3
     })
     peak=Math.max(peak,meshes);tris=Math.max(tris,tri)
   }
   cpu.sort((a,b)=>a-b)
   console.log(name,'CPU ms p50/p95',cpu[108].toFixed(2),cpu[205].toFixed(2),'prop meshes/triangles/instances',peak,tris,instances)
   assert.ok(peak<=6&&instances<=64)
   if(name!=='idle'){tap('KeyE');wait(20)}
   assert.ok(!state.watching&&house.children.slice(6).every(node=>!node.visible))
 }
}
