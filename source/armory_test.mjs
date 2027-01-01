import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {makeWalker} from './groundMotion.js'
import {leftAt,rails,homeWalk,loftBlocked,deckHeight,treadHeight,onFlight,armorySite,stair,rise,tread,step,fittings} from './armory.js'
const {terrain,boxes,cylinders}=JSON.parse(fs.readFileSync('../resources/port/collision.json'))
const samples=[]
for(let i=0;i<terrain.length;i+=3)
 samples[Math.round((terrain[i]+70)/2.5)+57*Math.round((terrain[i+2]+70)/2.5)]=Math.round(terrain[i+1]*1000)
globalThis.document={getElementById:()=>({textContent:JSON.stringify({boxes,cylinders,samples}),remove(){}})}
const {portWall,homeBay}=await import('./portGround.js')
const {homeX:X,homeZ:Z,residence,jumpLimit}=await import('./residence.js')
const {makeHome}=await import('./homeMesh.js')
const walk=homeWalk(makeWalker(portWall,portWall).walk,X,Z)
const {x,start,end}=stair
const player=(u,v,deck=false)=>({x:X+u,z:Z+v,deck})
test('same coordinates serve both the desk passage and stair surface, including both walking directions',()=>{
 for(const offset of [0,-.35,.35])for(const ds of [.025,.054,.085]){
   const p=player(x+offset,1.57)
   for(const dir of [-1,1]){
     let before=p.deck?rise:0
     for(let j=0;j<300;j++){
       walk(p,0,dir*ds)
       const u=p.x-X,v=p.z-Z
       const h=p.deck?deckHeight(u,v):0
       assert.ok(Math.abs(h-before)<.09)
       assert.ok(dir*(h-before)<.0001)
       before=h
       if(dir===-1?v< -3.96:v>1.35)break
     }
     assert.equal(p.deck,dir===-1)
     assert.equal(before,p.deck?rise:0)
   }
 }
 const p=player(0,-2.74)
 for(let j=0;j<64;j++)walk(p,-.052,0)
 assert.ok(!p.deck&&p.x-X< -3.17)
 assert.ok(jumpLimit(player(x,-2.58))<.5)
})
test('stair flanks, end guard, cabinets and harbour windows are solid and accessible from the landing',()=>{
 for(const s of [-1,1]){
   const p=player(x,-1.3,true)
   for(let i=0;i<35;i++)walk(p,s*.055,0)
   assert.ok(p.x-X>leftAt(-1.3)+.28&&p.x-X<rails[1]-.28&&p.deck)
   const below=player(x+s*1.17,-.32)
   for(let i=0;i<27;i++)walk(below,-s*.055,0)
   assert.ok(!below.deck&&Math.abs(below.x-X-x)>.87)
   assert.ok(loftBlocked(s*5.65,4.46))
 }
 assert.ok(loftBlocked(x,start+.09))
 for(const [u,v] of fittings)assert.ok(loftBlocked(u,v))
 const seen=new Set(),q=[[-20,-40]],sites=new Set()
 for(let i=0;i<q.length;i++){
   const [a,b]=q[i],u=a/10,v=b/10,k=a*200+b
   if(seen.has(k)||loftBlocked(u,v)||onFlight(u,v))continue
   seen.add(k)
   if(armorySite(u,v))sites.add(armorySite(u,v))
   q.push([a+1,b],[a-1,b],[a,b+1],[a,b-1])
 }
 for(const [a,b] of [[55,40],[-55,40],[0,0]])assert.ok(seen.has(a*200+b))
 for(const name of ['bench','safe','rack','drawers','cases'])assert.ok(sites.has(name))
})
test('loft interaction never triggers a downstairs action and cannot be used under the staircase',()=>{
 let opened=0
 const p=player(5.62,-2.82,true),state={player:p,social:{openVault(){opened++}}}
 const house=residence({state,hud:{toast(){}},watch:(_,instant,kind,site)=>assert.deepEqual([kind,site],['book','desk'])})
 assert.match(house.prompt(),/武器库/)
 house.use()
 Object.assign(p,player(-4.45,2.6,true))
 assert.doesNotMatch(house.prompt(),/电视/)
 Object.assign(p,player(x,-2.8,true))
 house.use()
 Object.assign(p,player(x,-2.8))
 assert.match(house.prompt(),/航海手记/)
 house.use()
 assert.equal(opened,1)
})
test('actual port shell and merged interior leave both views and all 20 treads clear',async()=>{
 const {mergeHarbor}=await import('./harbor.js')
 const {packPort,removeOldHouses}=await import('./hillHouses.js')
 const {openDoors,clearApproach}=await import('./warehouses.js')
 const {scene}=await new GLTFLoader().parseAsync(fs.readFileSync('../resources/port/harbor.glb').buffer,'')
 clearApproach(scene)
 const outer=new T.Mesh(openDoors(packPort(removeOldHouses(mergeHarbor(scene)))),new T.MeshBasicMaterial({side:T.DoubleSide}))
 const g=new T.Group()
 g.add(outer)
 const show=makeHome(g,homeBay)
 homeBay.window=1
 g.position.set(-homeBay.x,-homeBay.y,-homeBay.z)
 show({x:X,z:Z},1,0,{x:X,y:homeBay.y+rise+1.55,z:Z})
 g.updateMatrixWorld(true)
 const room=g.getObjectByName('二楼 · 港景武器库')
 const hit=(x,y,z,dx,dy,dz,len)=>new T.Raycaster(new T.Vector3(x,y,z),new T.Vector3(dx,dy,dz),0,len).intersectObject(g)[0]
 // Three's raycaster includes invisible objects. Test the retracted
 // pane separately and trace only the remaining physical geometry.
 const pane=g.getObjectByName('海景升降窗')
 assert.ok(!pane.visible&&pane.scale.y===0)
 pane.layers.disableAll()
 for(const u of [-5.59,0,5.59])for(const h of [1.14,1.56,1.84]){
   const obstruction=hit(u,rise+h,3.55,0,0,1,3.3)
   assert.ok(!obstruction,'window blocked at '+[u,h,obstruction?.point.z])
 }
 for(let j=0;j<stair.n;j++){
   const z=start-tread*(j+.5),h=treadHeight(z)
   assert.ok(Math.abs(h-(j+1)*step)<1e-4)
   for(const u of [x-.31,x,x+.31]){
     const foot=hit(u,h+.15,z,0,-1,0,.3)
     assert.ok(foot&&Math.abs(foot.point.y-h)<.002,'tread '+j)
     assert.ok(!hit(u,h+.025,z,0,1,0,1.96),'headroom '+j)
   }
 }
 homeBay.window=0
 assert.ok(room.visible&&room.geometry.drawRange.count>=room.geometry.index.count)
 show({x:X+21,z:Z},1,0)
 assert.ok(room.geometry.drawRange.count<room.geometry.index.count*.32)
 show({x:X+33,z:Z},1,0)
 assert.ok(!room.visible)
 assert.ok(!hit(x,1.88,-2.63,0,1,0,.27))
 assert.ok(!hit(x,rise+1.44,end-.52,0,1,0,.51))
})

test('cleared lower post releases strafing even with floating-point drift, and wall slides never swap floors',()=>{
 for(const sign of [-1,1])for(const dz of [-1e-17,0,1e-17]){
   const p=player(x,start+.253)
   for(let i=0;i<28;i++)walk(p,sign*.028,dz)
   assert.ok(Math.abs(p.x-X-x)>.68&&!p.deck)
 }
 for(const sign of [-1,1]){
   const p=player(x,start+.32)
   for(const dir of [-1,1]){
     let h=dir<0?0:rise
     for(let i=0;i<95;i++){
       walk(p,sign*.013,dir*.053)
       const v=p.z-Z,u=p.x-X,after=p.deck?deckHeight(u,v):0
       assert.ok(Math.abs(after-h)<.053)
       if(v>=end&&v<start)assert.ok(p.deck&&u>=leftAt(v)+.28&&u<=rails[1]-.28)
       h=after
       if(dir===-1?v<end-.035:v>start+.28)break
     }
     assert.equal(p.deck,dir===-1)
   }
 }
})
test('live collision batches stop shots through the floor, wall, safe and stairs including the movable glass until fully lowered',async()=>{
 const {streetRay}=await import('./streetRay.js')
 const group=new T.Group(),home=[]
 group.position.set(X-homeBay.x,0,Z-homeBay.z)
 const show=makeHome(group,homeBay,home)
 assert.equal(home.length,2)
 show({x:X,z:Z},1,0,{x:X,y:homeBay.y+rise+1.6,z:Z})
 const ray=streetRay([],{group,home,meshes:[]})
 function distance(x,y,z,a,b,c){
   return ray(new T.Ray(new T.Vector3(X+x,homeBay.y+y,Z+z),new T.Vector3(a,b,c)),8)
 }
 assert.ok(distance(0,rise+1.6,0,0,-1,0)<1.62)
 assert.ok(distance(0,1.7,0,0,1,0)<2)
 assert.ok(distance(x,rise+1.4,-1,0,-1,0)<rise)
 assert.ok(distance(5.71,rise+1.4,-2,0,0,-1)<1.6)
 assert.ok(distance(1.6,rise+1.4,2,0,0,1)<3)
 for(const sign of [-1,0,1])assert.ok(distance(sign*5.66,rise+1.48,3.9,0,0,1)<1)
 homeBay.window=1
 for(const sign of [-1,0,1])assert.equal(distance(sign*5.66,rise+1.48,3.9,0,0,1),8)
 homeBay.window=0
 group.visible=false
 assert.equal(distance(0,rise+1.6,0,0,-1,0),8)
})
test('the loft near batch uses one draw, retains its shell at mid range and hides beyond 30 m',()=>{
 const g=new T.Group(),rootPos={x:X,z:Z},eye={x:X,y:homeBay.y+rise+1.6,z:Z}
 const draw=makeHome(g,homeBay)
 const room=g.getObjectByName('二楼 · 港景武器库')
 const geometry=room.geometry
 const size=[geometry.index,...Object.values(geometry.attributes)].reduce((a,b)=>a+b.array.byteLength,0)
 draw(rootPos,1,0,eye)
 assert.ok(room.visible&&room.isMesh&&!Array.isArray(room.material))
 const full=geometry.index.count/3
 draw(rootPos,1,1,{...eye,y:homeBay.y+1.6})
 const hidden=geometry.drawRange.count/3
 assert.ok(hidden<full*.3)
 draw({x:X+31,z:Z},1,2,eye)
 assert.ok(!room.visible)
 console.log('Armory near / shell triangles, vertex and index bytes',full,hidden,size)
})
