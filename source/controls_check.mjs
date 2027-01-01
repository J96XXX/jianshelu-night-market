import assert from 'node:assert/strict'
import {BOW,CLUB,ROD,LIGHT,weapons,codeFor} from './equipment.js'

export function checkControls({sim,frame,tap,get,touchPress,clickListeners,pick}){
 const {state:s,world,press,release,hero,move,fishing,uniforms}=sim
 const {pack,player}=s
 const belt=get('belt'),bar=belt.children,use=get('reelTouch')
 const cycle=dir=>{wait(3);clickListeners.wheel({deltaY:dir})}
 const wait=n=>{for(let i=0;i<n;i++)frame(65)}
 const pointer=pointerId=>({pointerId,pointerType:'touch',preventDefault(){}})
 assert.equal(s.gun,ROD)
 assert.equal(player.x,42)
 assert.ok(!s.fishing&&fishing.near())
 assert.match(get('weapon').innerHTML,/海钓竿/)
 assert.equal(bar.length,weapons.length)
 assert.equal(hero.guns.length,weapons.length-1)
 let faces=0,bytes=0
 for(const holder of hero.guns.slice(6,10)){
   assert.equal(holder.children.length,1)
   const geometry=holder.children[0].geometry
   faces+=geometry.attributes.position.count/3
   for(const attribute of Object.values(geometry.attributes))bytes+=attribute.array.byteLength
 }
 assert.ok(faces<2000&&bytes<400000)
 console.log('Four single-mesh props',faces,'triangles',bytes,'bytes')
 assert.ok(bar[2].hidden&&!bar[ROD].hidden)
 tap('Digit3');assert.equal(s.gun,ROD)
 for(const g of [...pack.vault])if(g.gun)assert.ok(pack.transfer('vault',g))
 tap('Digit1');frame()
 for(const dir of [1,-1]){
   for(let j=1;j<=weapons.length;j++){
     cycle(dir);frame()
     const k=(j*dir+weapons.length)%weapons.length
     assert.equal(s.gun,k)
     assert.equal(bar[k]['aria-pressed'],'true')
     assert.ok(!bar[k].hidden)
     assert.equal(hero.guns.filter(g=>g.visible).length,k?1:0)
     assert.ok(get('weapon').innerHTML.includes(weapons[k].name))
   }
 }
 for(let i=0;i<weapons.length;i++){
   wait(3);tap(codeFor(i));frame();assert.equal(s.gun,i)
   wait(3);touchPress('Next');assert.equal(s.gun,(i+1)%weapons.length)
   wait(3);bar[i].click();frame();assert.equal(s.gun,i)
 }
 wait(3);press('Tab');tap('Digit8');tap('Escape');release('Tab')
 assert.equal(s.gun,weapons.length-1);assert.ok(get('wheel').hidden)
 press('Tab');tap('Digit2');release('Tab');assert.equal(s.gun,1)
 const ammo=s.ammo[1]
 press('Fire');frame()
 assert.equal(s.ammo[1],ammo-1)
 tap('KeyR');assert.ok(s.reload)
 cycle(1);frame();release('Fire')
 assert.equal(s.reload,0);assert.equal(s.ammo[2],32)
 console.log('12 slots, stored filter, model, HUD, direct selection, wheel both ways, Tab confirm/cancel, touch cycle and direct belt OK')
 const stash=s.ammo.slice()
 wait(3);tap('Digit8');press('Fire');wait(16)
 assert.match(get('counter').innerHTML,/^100% .*箭 12/)
 release('Fire');frame();assert.ok(s.kick)
 press('Fire');frame();bar[CLUB].click();release('Fire');frame()
 assert.equal(s.drawAt,null);assert.equal(s.kick,0)
 wait(10);tap('Fire');frame();assert.ok(s.kick)
 tap('Minus');tap('Fire');frame()
 assert.ok(s.lit&&uniforms.beam.value.z**2+uniforms.beam.value.w**2>.99)
 wait(3);tap('Digit0');wait(3);assert.equal(s.lit,false)
 assert.equal(uniforms.beam.value.length(),0)
 assert.deepEqual(s.ammo,stash)
 console.log('Bow charge/release/cancel, club, torch on/off, ammunition and beam reset OK')
 const p=player.clone()
 press('KeyA');wait(2);release('KeyA');wait(4)
 assert.ok(player.distanceTo(p)>.05&&!s.fishing)
 move(42,95,Math.PI);frame()
 const stage=get('stage')
 stage.mousedown({button:2});frame();assert.ok(s.aim)
 stage.mousedown({button:0});wait(6)
 assert.equal(s.fishing.phase,'charge')
 clickListeners.mouseup({button:0});frame()
 assert.equal(s.fishing.phase,'cast')
 assert.ok(fishing.rig.root.visible&&!hero.guns[ROD-1].visible)
 cycle(1);clickListeners.mouseup({button:2});frame()
 assert.equal(s.gun,LIGHT)
 assert.ok(!s.fishing&&!s.aim&&!fishing.rig.root.visible)
 assert.equal(s.yaw,Math.PI)
 wait(3);tap('Digit0');wait(3)
 const finger=pointer(11)
 use.onpointerdown(finger);frame();use.onpointercancel(finger);use.onpointerup(finger)
 assert.ok(!s.fishing)
 use.onpointerdown(finger);frame();bar[1].click()
 use.onpointerup(finger);frame()
 assert.ok(!s.fishing&&!s.aim&&s.gun===1)
 wait(3);tap('Digit0');wait(3)
 touchPress('KeyE');frame()
 assert.equal(s.fishing.phase,'cast')
 touchPress('KeyF');wait(3);tap('Digit2');wait(3)
 assert.deepEqual(s.ammo,stash)
 tap('KeyE');frame();assert.equal(s.gun,ROD)
 touchPress('Fire');frame();assert.equal(s.fishing.phase,'cast')
 touchPress('KeyF');frame();assert.ok(!s.fishing)
 for(const phase of ['charge','cast','wait','nibble','bite','reel','miss']){
   press('Fire')
   if(phase!=='charge')release('Fire')
   const until=phase==='reel'?'bite':phase==='miss'?'wait':phase
   for(let n=0;n<220&&s.fishing.phase!==until;n++)fishing.advance(.05,new Set())
   if(phase==='reel'||phase==='miss')tap('KeyE')
   assert.equal(s.fishing.phase,phase)
   wait(3);tap('Digit2');release('Fire');frame()
   assert.equal(s.gun,1)
   assert.ok(!s.fishing&&!s.aim&&!fishing.rig.root.visible)
   assert.deepEqual(s.ammo,stash)
   wait(3);bar[ROD].click();wait(3)
 }
 assert.ok(pack.land({id:'hairtail',name:'带鱼',grade:0,price:27,kg:.6}))
 tap('Fire');tap('KeyB')
 assert.ok(s.modal&&!s.fishing&&pack.fish.count===1)
 pick('手电筒');frame();assert.equal(s.gun,LIGHT)
 wait(3);tap('Digit0');tap('Fire');tap('KeyM')
 assert.ok(!get('overlay').hidden&&!s.fishing)
 tap('Digit2');cycle(1);assert.equal(s.gun,ROD);tap('Escape')
 console.log('Rod free movement, aim, cast, seven interrupts, pointer loss, F, B, M, no sale and no leaked attack OK')
 const tea=world.doors.find(d=>d.name==='茶百道')
 move(-6.17,tea.z,-Math.PI/2);frame()
 tap('KeyE');frame();assert.ok(s.inside)
 assert.match(get('prompt').innerHTML,/出门/)
 assert.equal(get('secondary').textContent,'出门')
 touchPress('KeyF');frame();assert.ok(!s.inside&&!s.ride)
 tap('KeyE');frame();tap('KeyF');frame();assert.ok(!s.inside&&!s.ride)
 console.log('E enter, F exit keyboard and touch OK')
}
