import test from 'node:test'
import assert from 'node:assert/strict'
import {Group} from 'three'
import {carryRod,tuckWeapon} from './gearClearance.js'
import {wheelStep,weapons,allowed,keys,slotFor,codeFor,drawDrop,bowPower,BOW,CLUB,ROD,LIGHT} from './equipment.js'
import {inventory} from './inventory.js'
import {promptText} from './hints.js'
const boot=storage=>{
 const state={gun:0,money:108,coinsCollected:0,ammo:weapons.map(w=>w.capacity)}
 return {state,p:inventory(state,weapons,()=>storage)}
}
test('old IDs are stable and every belt slot has an unambiguous keyboard action',()=>{
 assert.equal(keys.length,weapons.length)
 for(let k=0;k<weapons.length;k++)assert.equal(slotFor(codeFor(k)),k)
 assert.deepEqual(['Digit8','Digit9','Digit0','Minus','KeyE'].map(slotFor),[BOW,CLUB,ROD,LIGHT,-1])
})
test('fixed gear never consumes a slot or duplicates through an old save or replacement',()=>{
 let data=JSON.stringify({version:2,equipped:1,bag:[{kind:'gun',gun:1,qty:1}],vault:[{kind:'gun',gun:ROD,qty:1}]})
 const storage={getItem:()=>data,setItem:(k,v)=>{data=v}}
 const {p,state}=boot(storage)
 assert.equal(p.bag.length,1);assert.equal(p.vault.length,0)
 assert.equal(p.next(1),BOW)
 assert.equal(p.next(1,k=>allowed(k,{})),0)
 for(const k of [ROD,BOW,CLUB,LIGHT]){
   assert.ok(p.select(k));assert.equal(state.gun,k)
   assert.ok(!p.replace(k));assert.equal(p.bag.length,1)
   assert.equal(boot(storage).state.gun,k)
 }
 assert.equal(p.next(1),0)
 assert.equal(state.money,108)
})
test('equip and draw animations are bounded and finish at rest',()=>{
 assert.equal(drawDrop({equipAt:5,time:5}),1)
 assert.ok(drawDrop({equipAt:5,time:5.1})<1)
 assert.equal(drawDrop({equipAt:5,time:6}),0)
 assert.equal(bowPower({drawAt:0,time:1}),1)
 assert.equal(bowPower({drawAt:null,time:1}),0)
})
test('desktop secondary keys and touch labels name the same actions',()=>{
 assert.equal(promptText('E选购　F 出门',false),'<kbd>E</kbd>选购　<kbd>F</kbd>出门')
 assert.match(promptText('E选购　F 出门',true),/互动.*出门/)
 assert.match(promptText('E起身　·　B 背包用餐',true),/互动.*起身.*背包/)
})
test('trackpad swipe has finite cadence, reverses instantly and ignores horizontal swipes and zoom',()=>{
 const step=wheelStep()
 const pixel=(timeStamp,deltaY=1,other)=>step({deltaY,timeStamp,deltaMode:0,...other})
 assert.equal(pixel(1,8,{ctrlKey:true}),0)
 assert.equal(pixel(2,3,{deltaX:6}),0)
 let count=0
 for(let t=20;t<140;t++)count+=pixel(t)
 assert.equal(count,2)
 assert.equal(pixel(140,-1),-1)
 assert.equal(pixel(150,-80),0)
 assert.equal(pixel(350,-12),-1)
 assert.equal(pixel(351,-1,{deltaMode:1}),-1)
 assert.equal(pixel(352,1,{deltaMode:2}),1)
})
test('cycle cannot hang if a transient policy rejects every slot',()=>{
 const {state,p}=boot({getItem(){},setItem(){}})
 assert.ok(p.select(ROD))
 let calls=0
 assert.equal(p.next(-1,()=>{assert.ok(++calls<=weapons.length);return false}),state.gun)
})
test('rod avoids the floor, raises for a wall and returns gradually without changing grip or scale',()=>{
 const grip=new Group(),rod=new Group()
 grip.add(rod);grip.position.y=1
 grip.rotation.x=-1.22
 let calls=0
 const wall=(x,z,r,y)=>{calls++;return y<.12||z<-.72+r}
 const open=()=>false
 const player={y:0}
 carryRod(rod,player,open,.016)
 assert.ok(rod.userData.elevation>-.49)
 carryRod(rod,player,wall,.016)
 const raised=rod.userData.elevation
 assert.ok(raised>1.2&&calls<=120)
 carryRod(rod,player,open,.016)
 assert.ok(rod.userData.elevation<raised&&rod.userData.elevation>raised-.35)
 assert.deepEqual(grip.position.toArray(),[0,1,0])
 assert.deepEqual(rod.scale.toArray(),[1,1,1])
})
test('bow stays parallel to a close wall until clear and returns to its aim without jitter',()=>{
 const parent=new Group(),bow=new Group()
 parent.add(bow)
 const wall=(x,z,r)=>z-r<-.43
 for(let i=0;i<30;i++){
   tuckWeapon(bow,BOW,wall,1/60)
   assert.equal(bow.userData.turn,1)
 }
 parent.position.z=1
 tuckWeapon(bow,BOW,wall,1/60)
 assert.ok(bow.userData.turn>0&&bow.userData.turn<1)
 for(let i=0;i<20;i++)tuckWeapon(bow,BOW,wall,1/60)
 assert.equal(bow.userData.turn,0)
})
