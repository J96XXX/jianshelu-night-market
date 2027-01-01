import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {cityMeta} from './cityMeta.mjs'
import * as T from 'three'

const {terrain,boxes,cylinders}=JSON.parse(readFileSync('../resources/port/collision.json','utf8'))
const samples=[]
for(let i=0;i<terrain.length;i+=3){
 const x=Math.round((terrain[i]+70)/2.5),z=Math.round((terrain[i+2]+70)/2.5)
 samples[x+57*z]=Math.round(terrain[i+1]*1000)
}
globalThis.self=globalThis
globalThis.document={
 getElementById:id=>({textContent:JSON.stringify({boxes,cylinders,samples}),remove(){}}),
 createElement:()=>({getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})})
}
T.TextureLoader.prototype.load=function(url,ready){
 assert.ok(url.startsWith('data:image/'))
 const tex=new T.Texture()
 if(ready)queueMicrotask(()=>ready(tex))
 return tex
}
const {initWorld,height}=await import('./world.js')
const {offsetX:X,offsetZ:Z,road,roadEnd,castSite,openWater,guide,sheds,streetGate,hillside}=await import('./portGround.js')
const meta=cityMeta()
const world=initWorld({...meta,removed:new Set(),scene:new T.Scene()})

const {walkGuide,arrivedAt,refresh}=await import('./guidance.js')
const {nearestStall}=await import('./wish.js')
const distance=(p,d)=>Math.hypot(p.x-d.x,p.z-d.z)
const locate=([x,z])=>({x,z})
function followPath(p,d,stride=.16){
 let checked=0,peak=0,pending=0
 const next=walkGuide({doors:world.doors,blocked(...args){checked++;return world.blocked(...args)}},d)
 assert.ok(!world.blocked(p.x,p.z),'blocked origin '+JSON.stringify(p))
 for(let i=0;i<8500;i++){
   if(arrivedAt(d,p))return peak
   checked=0
   const q=next(p,i/60)
   peak=Math.max(peak,checked)
   assert.ok(checked<=575,'unbounded navigation work '+checked)
   assert.notEqual(q,false,'no route to '+d.name+' from '+JSON.stringify(p))
   if(!q){assert.ok(++pending<=30,'search stalled');continue}
   pending=0
   const oldY=height(p.x,p.z),len=distance(p,q)
   assert.ok(len>0)
   const step=Math.min(1,stride/len)
   const moved=world.walk(p,(q.x-p.x)*step,(q.z-p.z)*step)
   assert.ok(moved>.0001&&!world.blocked(p.x,p.z),'blocked at '+JSON.stringify(p))
   assert.ok(Math.abs(height(p.x,p.z)-oldY)<.23,'floor discontinuity')
 }
 assert.fail('route loop at '+JSON.stringify(p))
}
test('follow the walking guide from spawn to each of the 75 actual stall interaction zones',()=>{
 let peak=0
 for(const s of world.stalls){
   const p=locate([-.43,50])
   peak=Math.max(peak,followPath(p,s))
   assert.equal(world.stalls.reduce((a,b)=>distance(a,p)<distance(b,p)?a:b),s)
   assert.ok(Math.abs(p.x)<4.75&&distance(p,s)<2.34)
 }
 console.log('75 directions from arch, peak collision queries',peak)
})
test('one continuous guided tour reaches the right stall 75 times without moving the player by hand',()=>{
 const state={tasted:new Set(),player:locate([-.43,50]),climate:{sky:{hour:20}}}
 let pin={follow:'food'}
 for(let i=0;i<75;i++){
   const expected=nearestStall(world,state)
   pin=refresh(pin,world,state)
   followPath(state.player,pin,.08)
   const nearest=world.stalls.reduce((a,b)=>distance(a,state.player)<distance(b,state.player)?a:b)
   assert.equal(nearest,expected)
   assert.ok(distance(nearest,state.player)<2.34&&Math.abs(state.player.x)<4.75)
   state.tasted.add(nearest.id)
 }
 assert.equal(refresh(pin,world,state),null)
})
test('walk pier transfers, the breakwater, the bend and return to the market using real collision data',()=>{
 const piers=[[144,107.6],[168,107.6],[194,107.6]]
 const coast=[[228,82.5],[228,127]]
 const market=[[125,76],[0,42],[0,76]]
 let paths=0,peak=0
 for(const start of [...piers,...coast])for(const goal of [...piers,...market]){
   if(goal===start)continue
   peak=Math.max(peak,followPath(locate(start),locate(goal),.12))
   paths++
 }
 assert.equal(paths,27)
 console.log('pier routes',paths,'peak collision queries',peak)
})
test('reach the tea shop E prompt and bring the drink back from inside the real door',()=>{
 const tea=world.doors.find(d=>d.name==='茶百道')
 const p={x:-1,z:37.5}
 const first={x:tea.side*6.17,z:tea.z}
 followPath(p,first)
 assert.ok(Math.abs(p.z-tea.z)<1.52&&p.x*tea.side>=4.75)
 const inside={x:tea.side*tea.depth,z:tea.z}
 followPath(inside,{x:-2.45,z:37.5})
 assert.ok(distance(inside,{x:-2.45,z:37.5})<2.3)
})

const near=(a,b)=>Math.abs(a-b)<.001
function line(p,x,z){
 const steps=Math.max(1,Math.ceil(Math.hypot(x-p.x,z-p.z)/.04))
 const dx=(x-p.x)/steps,dz=(z-p.z)/steps
 for(let step=0;step<steps;step++){
   const ox=p.x,oz=p.z,y=height(ox,oz)
   world.walk(p,dx,dz)
   assert.ok(near(p.x,ox+dx)&&near(p.z,oz+dz),
     'stalled near '+ox.toFixed(2)+','+oz.toFixed(2)+' approaching '+x+','+z)
   assert.ok(!world.blocked(p.x,p.z))
   assert.ok(Math.abs(height(p.x,p.z)-y)<.19,'step too high at '+p.x+','+p.z)
 }
 assert.ok(near(x,p.x)&&near(z,p.z))
}
test('continuous walk from the street around stalls and into a shop, both gates and all three fishing spots',()=>{
 const player={x:-.43,z:50},state={player,time:0}
 const go=(x,z)=>line(player,x,z)
 go(0,50);go(0,35.9)
 // Pavement alley between the parked bikes and shopfronts.
 go(-6.3,35.9);go(-6.3,19)
 assert.ok(world.stalls[2].z<player.z&&player.z<world.stalls[1].z)
 go(0,19);go(0,35.9)
 // Cross the threshold in both directions without the E or X shortcut.
 const door=world.doors[0]
 go(door.side*door.depth,door.z)
 assert.ok(height(player.x,player.z)>.2)
 go(0,door.z);go(0,62.08)
 const curve=Array.from({length:81},(_,i)=>road(roadEnd*i/80))
 for(const q of curve)go(q.x,q.z)
 go(X-37.4,Z-7);go(X-37.4,Z-1)
 for(const x of [-22,2,28]){
   go(X+x,Z-1);go(X+x,Z+25.2)
   assert.ok(!world.blocked(player.x,player.z,.32))
   assert.ok(height(player.x,player.z)>1.64)
   go(X+x,Z-1)
 }
 go(X+62,Z-1);go(X+62,Z+44);go(X+62,Z-1)
 go(X-37.4,Z-1);go(X-37.4,Z-7)
 for(const q of curve.reverse())go(q.x,q.z)
 go(0,50);go(-.43,50)
})

// Four-neighbour flood on the real collision function. A route is only
// accepted if every endpoint belongs to the component of the spawn point.
function component(port=false){
 const left=port?X-70:-18,top=port?Z-70:-205,width=port?1401:361,rows=port?1221:2711
 const index=(x,z)=>Math.round((z-top)*10)*width+Math.round((x-left)*10)
 const seen=new Uint8Array(width*rows),queue=new Uint32Array(seen.length)
 let next=0,count=0
 function visit(i){
   if(i<0||i>=seen.length||seen[i])return
   const x=left+(i%width)*.1,z=top+Math.floor(i/width)*.1
   if(world.blocked(x,z)){seen[i]=1;return}
   seen[i]=2
   queue[count++]=i
 }
 visit(port?index(X-37.4,Z-7):index(-.4,50))
 while(next<count){
   const i=queue[next++]
   if(i%width)visit(i-1)
   if(i%width<width-1)visit(i+1)
   visit(i-width);visit(i+width)
 }
 console.log(port?'Port':'Street','connected area at 10cm spacing',count/100,'m²')
 return (x,z)=>seen[index(x,z)]===2
}
test('all 61 shop interiors and 75 stall fronts are reached from the street',()=>{
 const reaches=component()
 assert.equal(world.doors.length,61)
 assert.equal(world.stalls.length,75)
 assert.equal(world.people.filter(p=>p.job==='cook').length,58)
 for(const d of world.doors){
   const p={x:d.side*6.2,z:d.z}
   assert.ok(reaches(p.x,p.z),d.name)
   line(p,d.side*d.depth,d.z)
   line(p,d.side*6.2,d.z)
 }
 for(const {x,z,name} of world.stalls){
   const sign=Math.sign(x)
   const options=[1.1,1.2,1.3,1.4,1.5,1.6]
   assert.ok(options.some(offset=>reaches(x-sign*offset,z)),name)
 }
 for(const [x,z] of [[0,65],[0,-198],[-16,-198],[16,-173],[-6.3,19]])
   assert.ok(reaches(x,z),x+','+z)
 const pass={x:-6.3,z:-165}
 line(pass,-9,-165)
 // Follow the visible curved facade. A straight shortcut would cut
 // through the building just behind the new pavement.
 assert.ok(world.wall(-9,-165.8,.04))
 line(pass,-8.2,-165.4)
 line(pass,-7.6,-166.2)
 line(pass,-7.1,-167.1)
 line(pass,-6.7,-168.8)
 line(pass,-6.7,-170)
 assert.ok(reaches(-9,-165))
 assert.ok(!reaches(0,-205)&&reaches(0,66))
})
test('dry western beach, rear roads, hills and light apron connect without crossing water or buildings',()=>{
 const reaches=component(true)
 assert.ok(reaches(X-41,Z-32),'menu destination')
 for(const b of hillside){
   const [x,z]=b.at(b.half-.82,.84)
   assert.ok(reaches(X+x,Z+z),'isolated balcony '+b.id)
 }
 for(const [x,z] of [[-60,8],[67,-8],[0,-68],[-67,-12],[-22,25],[2,25],[28,25],[62,43],[59,48],[10,-24]])
   assert.ok(reaches(X+x,Z+z),x+','+z)
 for(const [x,z] of [[7,8],[2,28],[-18,3],[-22,26.2],[-60,18],[62,48],[43,-15],[24,-15],[70,-10],[0,-70]])
   assert.ok(world.wall(X+x,Z+z),x+','+z)
 assert.ok(world.vehicles.filter(v=>v.car).every(v=>v.x>=X-70))
})
test('sliding preserves a clear path along the waterfront, and recovery pushes out of a parked bike',()=>{
 // The last part of the old sweep now reaches the widened bridge.
 // Verify the full slide on the neighbouring stretch, then walk onto it.
 const p={x:X+4.25,z:Z-.32}
 for(let i=0;i<70;i++)world.walk(p,.03,.025)
 assert.ok(p.x>X+6.25&&p.z<Z&&!world.blocked(p.x,p.z))
 for(let i=0;i<90;i++)world.walk(p,.03,.025)
 assert.ok(p.x>X+8.75&&p.z>Z&&!world.blocked(p.x,p.z))
 const v=world.vehicles.find(v=>v.id<0&&!v.car)
 const overlap={x:v.x,z:v.z}
 assert.ok(world.blocked(v.x,v.z))
 world.walk(overlap,.02,0)
 assert.ok(!world.blocked(overlap.x,overlap.z))
 assert.ok(Math.hypot(overlap.x-v.x,overlap.z-v.z)<.8)
 const wall={x:0,z:-196}
 world.walk(wall,0,-20)
 assert.ok(wall.z> -205&&!world.blocked(wall.x,wall.z))
})
test('free pavement is available to scooters and a car can reach the quay edge',()=>{
 const scooter=world.vehicles.find(v=>!v.car),car=world.vehicles.find(v=>v.car)
 assert.ok(world.fits(scooter,-6.3,27,0))
 // The centreline clips a real mooring bollard at x=1. Approach slightly
 // to the right of centre, then drive straight down the full ramp.
 for(let i=-40;i<=50;i++)assert.ok(world.fits(car,X+2.25,Z+i/10,0))
 assert.ok(world.fits(car,0,50,0))
 assert.ok(world.blocked(3.95,62)&&world.blocked(X-48,Z-3.05)&&!world.blocked(X-41,Z-3.05))
})

test('five loading bays have two walk-through doors, solid stock and an open centre aisle',()=>{
 for(const b of sheds){
   const x=X+b.x,p={x,z:Z-7}
   line(p,x,Z+b.z);line(p,x,Z-24);line(p,x,Z-7)
   for(const [a,z] of b.fittings)assert.ok(world.wall(x+a,Z+b.z+z))
   assert.ok(world.wall(x+2.44,Z+b.front))
   assert.ok(!world.wall(x,Z+b.front,.15,3.55)&&world.wall(x,Z+b.front,.15,4.9))
 }
})
test('inland P and Y cannot move players and gate crossings have no transport code',()=>{
 const main=readFileSync('main.js','utf8'),fishing=readFileSync('fishing.js','utf8')
 assert.doesNotMatch(main+fishing+readFileSync('crossing.js','utf8'),/route\.(cross|approach|update)|transfer\(|nearGate\(|crossfade|parkCar\(/)
 assert.match(main,/code==='KeyP'\)\{guide\(player,hud\)/)
 assert.doesNotMatch(fishing,/\bmove\(|\bp\.[xz]\s*=[^=]/)
 for(const x of [0,40,125,150]){
   const p=Object.freeze({x,z:x===0?streetGate:76})
   let waypoint
   guide(p,{toast(){},navigate(d){waypoint=d}})
   assert.ok(waypoint)
   assert.equal(castSite(p),null)
 }
})
test('cast in place along sand, quay, western shore, three piers and lighthouse, from any heading',()=>{
 const areas=[[24,95],[86,95],[-56+X,Z+12],[X-33,Z-.7],[X+9,Z-.5],[X+63,Z+36],[X+62,Z+51]]
 for(const x of [-22,2,28])for(const z of [2,7,15,25])areas.push([x+X,Z+z])
 for(const [x,z] of areas){
   assert.ok(!world.wall(x,z),'blocked site '+x+','+z)
   const p=Object.freeze({x,z})
   for(let i=0;i<12;i++){
     const ray=castSite(p,Math.PI*i/6)
     assert.ok(ray,'missing '+x+','+z)
     for(let t=Math.max(1.8,ray.edge+.65);t<=6.51;t+=.1)
       assert.ok(openWater(x+t*ray.dx,z+t*ray.dz))
   }
 }
})
test('loaded GLB has open front/rear apertures, continuous geometry and instanced forest',async()=>{
 const {makeCoast}=await import('./coast.js')
 const {furnish,openDoors,clearApproach}=await import('./warehouses.js')
 const {GLTFLoader}=await import('three/examples/jsm/loaders/GLTFLoader.js')
 const {mergeHarbor}=await import('./harbor.js')
 const port=await new GLTFLoader().parseAsync(readFileSync('../resources/port/harbor.glb').buffer,'')
 clearApproach(port.scene)
 const g=openDoors(mergeHarbor(port.scene))
 const group=new T.Group()
 group.add(new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide})))
 const show=furnish(group)
 group.updateMatrixWorld(true)
 for(const b of sheds){
   show({x:X+b.x,z:Z+b.z})
   for(const dx of [-1,0,1])for(const y of [2.3,3.61]){
     const ray=new T.Raycaster(new T.Vector3(b.x+dx,y,b.front+.55),new T.Vector3(0,0,-1),0,b.d+1.1)
     const hits=ray.intersectObject(group)
     assert.equal(hits.length,0,'obstruction '+hits[0]?.object.name+' '+hits[0]?.point.toArray())
   }
 }
 const scene=new T.Scene()
 const lod=makeCoast(scene)
 lod({x:45,z:74})
 let instances=0
 scene.traverseVisible(o=>{
   if(!o.isMesh)return
   assert.ok(o.geometry.attributes.position.array.every(Number.isFinite))
   if(o.isInstancedMesh)instances+=o.count
 })
 assert.ok(instances>=200)
 const high=[]
 lod({x:0,z:2})
 scene.traverseVisible(o=>{if(o.isInstancedMesh)high.push(o)})
 assert.equal(high.length,1)
})
test('bobber stays over water through the reel on both sides of each pier and the beach',async()=>{
 const {createAnglingRig}=await import('./anglingRig.js')
 const {waveHeight}=await import('./harborWaves.js')
 const rig=createAnglingRig(new T.Scene(),Z,X)
 for(const [x,z] of [[40,95],[X-22,Z+7],[X+2,Z+12],[X+28,Z+16],[X+62,Z+36]]){
   const p={x,z}
   for(const a of [-1.57,1.57,3.14]){
     const aim=castSite(p,a)
     for(let step=0;step<=20;step++){
       const t=step*.11
       rig.update({phase:'reel',progress:step/20,elapsed:t,tension:.3},new T.Vector3(x,3,z),p,t,.2,true,aim)
       const v=rig.bobber.position
       assert.ok(openWater(v.x,v.z))
       assert.ok(near(v.y,waveHeight(v.x-X,v.z-Z,t,.2)+.109))
     }
   }
 }
})
test('continuous excursions from the centreline through the grove and out to wet sand',()=>{
 const p={x:48,z:76}
 line(p,48,61)
 line(p,48,76)
 line(p,48,95)
 assert.ok(castSite(p))
 line(p,48,76)
})

test('removed fences and exit planters are clear for feet, scooter and full car footprints',async()=>{
 const {makeCoast}=await import('./coast.js')
 const scene=new T.Scene()
 makeCoast(scene)({x:44,z:68})
 scene.updateMatrixWorld(true)
 const props=scene.children[0].children[1]
 const car=world.vehicles.find(v=>v.car),scooter=world.couriers[0].bike
 // Sweep the full length, including the old posts. Sample the fittings at
 // rail height separately, since a render-only fence can pass nav tests.
 for(const [x,z,dx,dz,count] of [[-8,65,0,.25,120],[18,46,.25,0,312],[-6,65.32,.25,0,48]]){
   for(let i=0;i<=count;i++){
     const a=x+dx*i,b=z+dz*i
     assert.ok(!world.wall(a,b,.24),a+','+b)
     for(const v of [scooter,car])assert.ok(world.fits(v,a,b,dz?Math.PI/2:0),'vehicle '+a+','+b)
     const ray=new T.Raycaster(new T.Vector3(a,height(a,b)+1.5,b),new T.Vector3(0,-1,0),0,1.38)
     assert.equal(ray.intersectObject(props).length,0)
   }
 }
 assert.doesNotMatch(readFileSync('atmosphere.js','utf8'),/65\.32/)
 for(const [x,z,tx,tz] of [[0,63,0,69],[-6,80,-16,80],[48,49,48,42],[83,43,83,50]]){
   line({x,z},tx,tz)
   for(const vehicle of [scooter,car]){
     const v={...vehicle}
     Object.assign(v,{x,z,a:Math.atan2(tx-x,z-tz),speed:3,steer:0})
     const n=Math.round(Math.hypot(tx-x,tz-z)*40)
     for(let i=0;i<n;i++){
       v.speed=3
       assert.equal(world.drive(v,0,0,false,1/120),0)
     }
     assert.ok(Math.hypot(v.x-tx,v.z-tz)<.12)
   }
 }
})
test('dune underfoot follows rendered mesh, rock face, trunks, lampposts and water still stop travel',async()=>{
 const {trees}=await import('./portGround.js')
 const {makeCoast}=await import('./coast.js')
 const scene=new T.Scene()
 makeCoast(scene)
 const ground=scene.children[0].children[0]
 for(const [x,z] of [[-14,81],[-10,92],[67,44],[35,41]]){
   const ray=new T.Raycaster(new T.Vector3(x,20,z),new T.Vector3(0,-1,0))
   assert.ok(near(ray.intersectObject(ground)[0].point.y,height(x,z)))
 }
 assert.ok(height(-15,81)>height(-9,81)+1)
 assert.ok(world.wall(-22,80)&&world.wall(58,36)&&world.wall(58,71.45))
 assert.ok(world.wall(trees[0][0],trees[0][1]))
 for(const x of [-12,12,46,78]){
   assert.ok(!world.wall(x,95)&&world.wall(x,99)&&openWater(x,99))
   assert.ok(castSite({x,z:95,a:Math.PI}))
 }
})

test('dismount destinations avoid active people and ignore off-duty staff',async()=>{
 const {createContacts}=await import('./contacts.js')
 const v={x:30,z:76,a:Math.PI/2,car:true}
 const landing=world.exit(v)
 const p={...landing,fixed:true}
 const contacts=createContacts({people:[p],extras:[]},{player:{...v}})
 const open=world.exit(v,contacts.free)
 assert.ok(Math.hypot(open.x-p.x,open.z-p.z)>.56)
 assert.equal(contacts.free(p.x,p.z),false)
 p.offDuty=true
 assert.deepEqual(world.exit(v,contacts.free),landing)
})

test('pier pedestrians respect a stationary driven car and resume walking when it leaves',async()=>{
 const {addPierFolk}=await import('./pierFolk.js')
 const {vehicleGap}=await import('./contacts.js')
 const w={extras:[]}
 const update=addPierFolk(new T.Group(),{trackPier(){}},w,Z,X)
 const person=w.extras.find(p=>p.name==='游客')
 const first=person.x
 const v={car:true,x:first+1.5,z:person.z,a:0,speed:0}
 const state={player:{x:v.x,z:v.z},ride:v}
 for(let i=1;i<=120;i++){
   update(i*.025,v.x-X,v.z-Z,state)
   assert.ok(vehicleGap(v,person.x,person.z)>=1.06**2,'promenade overlap')
   assert.ok(near(person.actor.root.position.x,person.x-X))
 }
 assert.ok(person.x>first+.25)
 v.z+=4;state.player.z=v.z
 for(let i=121;i<=200;i++)update(i*.025,v.x-X,v.z-Z,state)
 assert.ok(person.x>v.x)
})

test('all 61 E and X door transitions find a free landing with staff and story actors present',async()=>{
 const {spawnStories}=await import('./stories.js')
 const {socialLife}=await import('./social.js')
 const {createContacts}=await import('./contacts.js')
 const state={player:{x:0,z:50},time:0},player=state.player
 const w={...world,people:[...world.people]},scene=new T.Scene()
 spawnStories(scene,w.people,state)
 state.contacts=createContacts(w,state)
 let moved=false
 const move=(x,z)=>{moved=true;Object.assign(player,{x,z})}
 const social=socialLife(w,state,{}, {toast(){}},{},()=>{},move,{},null,scene,null)
 const issues=[]
 for(const d of w.doors){
   for(const out of [false,true]){
     Object.assign(player,{x:d.side*(out?d.depth:6.95),z:d.z})
     moved=false
     social.key(out?'KeyX':'KeyE')
     const {x,z}=player
     if(!moved||!state.contacts.free(x,z)||w.blocked(x,z)||out!==(Math.abs(x)<7.34)||Math.abs(z-d.z)>1.1)
       issues.push([d.name,d.z,out?'exit':'entry',x,z])
     if(out&&moved)for(let j=0;j<=50;j++)
       assert.ok(state.contacts.free(x+(d.side*d.depth-x)*j/50,z),d.name+' exit lane')
   }
 }
 assert.deepEqual(issues,[])
})

test('all seven tables allow standing up and a blocked stool offers the other seat',async()=>{
 const {socialLife}=await import('./social.js')
 const {createContacts}=await import('./contacts.js')
 const state={player:{x:0,z:50},time:0},player=state.player
 const w={...world,people:[...world.people]}
 const blockedSeat=world.tables[0].stools[0],guest={...blockedSeat,sit:true}
 w.people.push(guest)
 state.contacts=createContacts(w,state)
 const move=(x,z)=>Object.assign(player,{x,z})
 const social=socialLife(w,state,{}, {toast(){}},{},()=>{},move,{},null,new T.Scene(),null)
 for(const tb of w.tables){
   move(tb.x-Math.sign(tb.x),tb.stools[0].z)
   social.sitDown(tb)
   assert.ok(state.seat&&state.contacts.free(player.x,player.z),'occupied seat at table '+tb.id)
   social.standUp()
   assert.ok(!state.seat&&state.contacts.free(player.x,player.z)&&!w.blocked(player.x,player.z),'blocked table '+tb.id)
 }
})


test('real walker climbs and leaves all 16 houses along the inside, centre and outside of each flight',()=>{
 for(const b of hillside){
   const wp=(u,v)=>{const [x,z]=b.at(u,v);return [X+x,Z+z]}
   const foot=b.start-.55
   for(const v of [.46,.84,1.17]){
     const [x,z]=wp(foot,3.12),p={x,z}
     assert.ok(!world.blocked(x,z))
     const go=(u,v)=>line(p,...wp(u,v))
     go(foot,v)
     go(b.end+.21,v)
     go(b.end+.21,.84)
     go(b.half-.82,.84)
     assert.ok(near(height(p.x,p.z),b.y+.012))
     go(b.end+.21,.84)
     go(b.end+.21,v)
     go(foot,v)
     go(foot,3.12)
   }
   const car=world.vehicles.find(v=>v.car)
   for(const u of [b.start,b.end]){
     const [x,z]=wp(u,.84)
     assert.equal(world.fits(car,x,z,Math.PI/2-b.a),false)
   }
 }
})

test('charged near, silver and perfect casts land and reel in open water on the beach, docks and lighthouse',async()=>{
 const {createAnglingRig}=await import('./anglingRig.js')
 const {castStats}=await import('./anglingRules.js')
 const rig=createAnglingRig(new T.Scene(),Z,X,openWater)
 for(const [x,z] of [[24,95],[86,95],[X-56,Z+12],[X-33,Z-.7],[X+9,Z-.5],[X+62,Z+51],
   [X-22,Z+15],[X+2,Z+12],[X+28,Z+16]]){
   const p={x,z},hand=new T.Vector3(x,2,z)
   for(let k=0;k<8;k++){
     const aim=castSite(p,k*Math.PI/4)
     for(const power of [0,.32,.65,.9,1]){
       const f=castStats(power)
       for(let j=0;j<12;j++){
         rig.update({...f,phase:j?'reel':'wait',progress:j/11,elapsed:.5,tension:.33},hand,p,1.4+j*.38,.6,true,aim)
         const v=rig.bobber.position
         assert.ok(openWater(v.x,v.z),'dry bobber at '+v.x+','+v.z)
         if(!j)assert.ok(Math.abs(Math.hypot(x-v.x,z-v.z)-f.distance)<.13)
       }
     }
   }
 }
})

test('casting sweep retains every available heading, consistent species region and a wet retrieve path',()=>{
 let total=0
 const positions=[]
 for(let x=-12;x<235;x+=1.5)for(let z=79;z<=97;z+=.75)positions.push([x,z])
 for(const cx of [-22,2,28,62]){
   for(let dz=1;dz<=(cx===62?52:26);dz+=1.2)
     for(const dx of [-1.4,0,1.4])positions.push([X+cx+dx,Z+dz])
 }
 for(const [x,z] of positions){
   if(world.wall(x,z))continue
   const p={x,z,y:height(x,z)}
   for(const heading of [0,Math.PI/2,Math.PI,4.23]){
     const base=castSite(p,heading)
     const active=castSite(p,heading,true)
     assert.equal(!!active,!!base)
     if(!active)continue
     total++
     assert.equal(active.spot,base.spot)
     // The new high bridge now crosses the original mainland sample grid.
     // Its retrieve ends beyond the rail and the sloping approach.
     if(active.bridge){
       assert.equal(active.name,'群岛大桥')
       assert.ok(active.stop>=active.edge+Math.max(7.5,p.y+4))
       assert.equal(active.min,active.stop+1)
       for(let i=0;i<=16;i++){
         const distance=active.stop+i*.25
         assert.ok(openWater(x+distance*active.dx,z+distance*active.dz))
       }
       continue
     }
     assert.ok(active.min>=3.5&&active.min<6.5&&active.stop<active.min)
     for(let i=0;i<=8;i++){
       const distance=active.stop+(6.5-active.stop)*i/8
       assert.ok(openWater(x+distance*active.dx,z+distance*active.dz),[x,z,heading,distance].join(','))
     }
   }
 }
 assert.ok(total>3000,'insufficient rays '+total)
})

test('M home route can be walked from the arch, the quay, another shed and the rear road to the bedside',async()=>{
 const {homeTurn,homeX,homeZ}=await import('./residence.js')
 const {wake,siteAt}=await import('./homeLayout.js')
 for(const [x,z] of [[-.43,50],[X+24,Z-7],[X+sheds[1].x,Z+sheds[1].z],[X-24,Z-24]]){
   const p={x,z}
   for(let i=0;i<3600&&Math.abs(p.z-homeZ)+Math.abs(p.x-homeX)>.14;i++){
     const target=homeTurn(p)
     const a=Math.atan2(target.x-p.x,p.z-target.z)
     world.walk(p,Math.sin(a)*.08,-Math.cos(a)*.08)
   }
   assert.ok(Math.hypot(homeX-p.x,homeZ-p.z)<.15,'stopped at '+p.x+','+p.z)
   line(p,homeX,homeZ-1.22)
   line(p,homeX+wake.x,homeZ-1.22)
   line(p,homeX+wake.x,homeZ+wake.z)
   assert.equal(siteAt(p.x-homeX,p.z-homeZ),'bed')
 }
})

test('home guide clears every hillside stairway, the three piers, lighthouse, beach and forest with bounded work',async()=>{
 const {homeGuide,homeX,homeZ}=await import('./residence.js')
 const starts=hillside.map(b=>{
   const [x,z]=b.at(b.half-.82,.84)
   return [X+x,Z+z]
 })
 for(const x of [-22,2,28])starts.push([X+x,Z+25])
 starts.push([X+62,Z+44],[20,60],[50,84],[167,84],[150,54])
 let peak=0
 for(const [x,z] of starts){
   const p={x,z}
   let checks=0,waiting=0
   const next=homeGuide({blocked(...args){checks++;return world.blocked(...args)}})
   for(let i=0;i<2100&&Math.hypot(p.x-homeX,p.z-homeZ)>.18;i++){
     checks=0
     const target=next(p)
     peak=Math.max(peak,checks)
     if(!target){assert.ok(++waiting<64);continue}
     const dx=target.x-p.x,dz=target.z-p.z,k=Math.min(1,.24/Math.hypot(dx,dz))
     world.walk(p,dx*k,dz*k)
   }
   assert.ok(Math.hypot(p.x-homeX,p.z-homeZ)<.2,'start '+x+','+z+' stalled at '+p.x+','+p.z)
 }
 assert.ok(peak<900,'collision checks per navigation update '+peak)
 console.log('Home approaches',starts.length,'peak queries per frame',peak)
})

async function walkHomeFrom(points){
 const {homeX,homeZ,homeGuide}=await import('./residence.js')
 let peak=0
 for(const start of points){
   const p={x:start.x,z:start.z}
   assert.ok(!world.blocked(p.x,p.z),start.name)
   let count=0,wait=0
   const guide=homeGuide({doors:world.doors,blocked(...args){count++;return world.blocked(...args)}})
   for(let j=0;j<4500&&Math.hypot(p.x-homeX,p.z-homeZ)>.2;j++){
     count=0
     const q=guide(p,null,j/25)
     peak=Math.max(peak,count)
     assert.ok(count<=575,start.name+' budget '+count)
     assert.notEqual(q,false,start.name+' blocked')
     if(!q){assert.ok(++wait<=32,start.name+' search stalled');continue}
     wait=0
     const dx=q.x-p.x,dz=q.z-p.z,k=Math.min(1,.16/Math.hypot(dx,dz))
     assert.ok(world.walk(p,dx*k,dz*k)>.0001,start.name+' wall at '+p.x+','+p.z)
     assert.ok(!world.blocked(p.x,p.z),start.name+' penetration')
   }
   assert.ok(Math.hypot(p.x-homeX,p.z-homeZ)<=.2,start.name+' never arrived')
 }
 console.log('Home from street',points.length,'peak queries',peak)
}
test('M home guide exits all 61 stores through their own doorway without X or teleport',async()=>{
 await walkHomeFrom(world.doors.map(d=>({name:d.name,x:d.side*d.depth,z:d.z})))
})
test('M home guide walks from all 75 stall fronts without moving through solids',async()=>{
 await walkHomeFrom(world.stalls.map(s=>({name:s.name,x:Math.sign(s.x)*1.75,z:s.z})))
})

import {pierX} from './anglingRules.js'
import {createJournal,views,vehicleStop,tableStop,pierStop} from './journal.js'
import {point} from './guidance.js'
import {accessRoute} from './boarding.js'

test('album route through all eight sights from spawn earns each print on foot',()=>{
 const player={x:-.43,z:50},s={player,time:0}
 const j=createJournal(world,s)
 j.scan()
 assert.equal(j.prints.size,0)
 for(const [i,[,name,x,z]] of views.entries()){
   followPath(player,{name,x,z})
   s.time++
   j.scan()
   assert.ok(j.prints.has(i),name)
 }
 assert.equal(j.prints.size,8)
})
test('vehicle ticket pins end on foot beside an accessible door of each original model',()=>{
 const origin={x:-.43,z:50}
 const j=createJournal(world,{})
 assert.equal(j.models.length,13)
 for(const name of j.models.slice(1)){
   const target=vehicleStop(world,origin,name)
   assert.ok(target,name)
   const pin={...point(target),precise:true}
   const player={...origin}
   followPath(player,pin)
   const ranked=world.vehicles.map(v=>[v,distance(v,player)-(v.car?.76:!v.model?.62:0)])
     .filter(([v,d])=>d<2.59&&(!v.model||world.clear(player,v))).sort((a,b)=>a[1]-b[1])
   const v=ranked[0]?.[0]
   assert.ok(v,name)
   assert.equal(v.label||'电动车',name)
   if(v.car)assert.ok(accessRoute(v,player,world.blocked),name)
 }
})

test('hidden meal guidance ends in seating range without a competing stall or shop',()=>{
 for(const t of world.tables){
   for(const side of [-1,1]){
     const player={x:0,z:t.z+side*3}
     const stop=tableStop(world,player)
     assert.equal(stop[1],t.z)
     followPath(player,{...point(stop),precise:true})
     assert.ok(distance(player,t)<2.15,'outside the E range at '+t.z)
     assert.ok(Math.abs(player.x)<4.75)
     assert.ok(world.stalls.every(s=>distance(player,s)>=2.34),'stall at '+t.z)
   }
 }
})
test('all three collection pins lead to full casts on the correct pier, including returns',()=>{
 for(const [spot,x] of Object.entries(pierX)){
   for(const start of [0,...Object.values(pierX).filter(n=>n!==x)]){
     const p=start?{x:X+start,z:Z+24.6}:{x:-.43,z:50}
     followPath(p,{...point(pierStop(spot)),precise:true})
     for(let i=0;i<8;i++)assert.equal(castSite(p,i*Math.PI/4,true)?.name,spot)
   }
 }
})

test('bike ticket routes approach a usable scooter from both sides of the street and the plaza',()=>{
 for(const z of [-186.5,-179,-125,-122,-47,55])for(const x of [-1.5,0,1.5]){
   const p={x,z}
   if(world.blocked(x,z))continue
   const d={...point(vehicleStop(world,p,'电动车')),precise:true}
   assert.ok(!world.blocked(d.x,d.z,.26))
   followPath(p,d)
   const scooter=world.vehicles.find(v=>!v.car&&distance(v,p)<2.59+(v.model?0:.62))
   assert.ok(scooter,'out of F range from '+x+' '+z)
 }
})

test('precision targets in the street retain their real endpoint instead of a stall approach',()=>{
 const w={blocked:()=>false}
 const d={x:2.37,z:49.8,precise:true}
 const p={x:0,z:49.8}
 assert.deepEqual(walkGuide(w,d)(p),d)
 assert.equal(walkGuide(w,{x:d.x,z:d.z})(p).x,1.55)
})

test('scooter dismounts have a body-wide path, including tight pitches on both sides',()=>{
 const v=world.vehicles.find(q=>!q.car&&q.model)
 const save={...v}
 try{
  for(const [x,z,a] of [[5,-6,0],[-5,-53.5,Math.PI],[3,-153.5,-Math.PI/2],[4,22,0],[-3.25,19,Math.PI/2]]){
   Object.assign(v,{x,z,a})
   assert.ok(world.fits(v,x,z,a))
   const p=world.exit(v)
   assert.ok(p&&!world.blocked(p.x,p.z),'must still be able to dismount')
   for(let i=1;i<32;i++)assert.ok(!world.blocked(x+(p.x-x)*i/32,z+(p.z-z)*i/32,.24,v),'crossed obstacle at '+[x,z,a])
   assert.ok(world.mount(v,null,p),'re-enter from safe landing')
  }
 }finally{Object.assign(v,save)}
})

test('a rider cannot mount a loose scooter through a solid obstacle',()=>{
 const v=world.vehicles.find(q=>!q.car&&q.model)
 const save={...v}
 try{
  Object.assign(v,{x:5,z:-6,a:0})
  const outside={x:4.17,z:-6}
  assert.ok(world.fits(v,v.x,v.z,v.a)&&!world.blocked(outside.x,outside.z))
  assert.ok(!world.clear(v,outside))
  assert.equal(world.mount(v,null,outside),false)
  assert.equal(v.x,5)
  assert.equal(v.z,-6)
 }finally{Object.assign(v,save)}
})

test('both dialogue visitors keep body clearance, ground contact and a reachable speaking position on the quay',async()=>{
 const {addPierFolk}=await import('./pierFolk.js')
 const w={extras:[]}
 const update=addPierFolk(new T.Group(),{trackPier(){}},w,Z,X,height)
 const visitors=w.extras.filter(p=>p.name==='游客'&&(p.i===6||p.i===4))
 assert.equal(visitors.length,2)
 const ranges=new Map([[6,[-14,-5]],[4,[20,26]]])
 for(const p of visitors){
   const [lo,hi]=ranges.get(p.i)
   for(let i=0;i<=(hi-lo)*20;i++){
     const x=X+lo+i/20
     assert.ok(!world.blocked(x,p.z,.295),'visitor '+p.i+' blocked at '+x)
   }
 }
 for(let i=0;i<=360;i++){
   update(i*.09,5,-7)
   for(const p of visitors){
     const pos=p.actor.root.position
     assert.ok(Math.abs(pos.x+X-p.x)<.001&&Math.abs(pos.z+Z-p.z)<.001)
     assert.ok(Math.abs(p.groundY-height(p.x,p.z))<.001&&pos.y===p.groundY)
     // A walkable listener position 1.2 m along the path toward its midpoint.
     const [lo,hi]=ranges.get(p.i)
     const listener={x:p.x+(p.x<X+(lo+hi)/2?1.2:-1.2),z:p.z}
     assert.ok(!world.blocked(listener.x,listener.z)&&world.clear(listener,p))
   }
 }
})

test('audit9 review | an occupied stool is only vacated if no free seat remains',async()=>{
 const {socialLife}=await import('./social.js')
 const {createContacts}=await import('./contacts.js')
 const tb=world.tables[0],[near,far]=tb.stools
 const guest={...near,sit:true}
 const state={player:{x:near.x+1,z:near.z},time:0}
 const w={...world,people:[guest],extras:[]}
 state.contacts=createContacts(w,state)
 let asked=0
 state.ecology={vacateStool(q){
   if(q===near){asked++;guest.x-=2;guest.sit=false}
   return true
 }}
 const move=(x,z)=>Object.assign(state.player,{x,z})
 const social=socialLife(w,state,{}, {toast(){}},{},()=>{},move,{},null,new T.Scene(),null)
 social.sitDown(tb)
 assert.equal(asked,0)
 assert.ok(guest.sit&&state.seat.z===far.z)
 social.standUp()
 assert.ok(!state.seat&&!w.blocked(state.player.x,state.player.z))
})

test('lantern tour walks all 75 pickup and delivery pairs against real colliders and exact interaction ownership',async()=>{
 const {festival}=await import('./lanterns.js')
 const {inventory}=await import('./inventory.js')
 const {weapons}=await import('./equipment.js')
 const {purchase,eat}=await import('./checkout.js')
 const city=initWorld({...meta,removed:new Set(),scene:new T.Scene()})
 const p={x:-.43,z:50},state={time:0,money:108,hp:100,stamina:100,tasted:new Set(),player:p,
   journal:{cash:{},purchase(){},meal(){}},ammo:weapons.map(w=>w.capacity)}
 const store={getItem(){},setItem(){}}
 state.pack=inventory(state,weapons,()=>store)
 const f=state.festival=festival(city,state,null)
 const progress={checks:0,moves:0,meters:0,quick:0,peak:0,shortWorst:0,longWorst:0}
 let target
 f.connect(([name,z,x],stall)=>{target={name,z,x,openStall:stall}})
 function walk(speed){
   const d=target
   const guide=walkGuide({doors:city.doors,blocked(...args){progress.checks++;return city.blocked(...args)}},d)
   let pending=0
   for(let i=0;i<5000;i++){
     if(!d.openStall&&!f.job)return
     if(d.openStall&&arrivedAt(d,p)){
       const nearest=city.stalls.reduce((a,b)=>distance(a,p)<distance(b,p)?a:b)
       if(nearest===d.openStall&&distance(nearest,p)<2.34)return
     }
     const old=progress.checks,q=guide(p,state.time)
     progress.peak=Math.max(progress.peak,progress.checks-old)
     assert.ok(progress.peak<=575)
     assert.notEqual(q,false,'closed route '+JSON.stringify(d))
     state.time+=.16/speed
     if(!q){assert.ok(++pending<40);continue}
     pending=0
     const len=distance(p,q)
     assert.ok(len>0,'stalled '+d.name)
     const step=Math.min(1,.16/len),oldY=height(p.x,p.z)
     const moved=city.walk(p,(q.x-p.x)*step,(q.z-p.z)*step)
     assert.ok(moved>.0001&&!city.blocked(p.x,p.z),'walk blocked at '+JSON.stringify(p))
     assert.ok(Math.abs(height(p.x,p.z)-oldY)<.23)
     progress.moves++
     progress.meters+=moved
     f.tick()
   }
   assert.fail('stalled near '+d.name)
 }
 for(let i=0;i<75;i++){
   const long=!!(i%2)
   assert.ok(f.start(long))
   const job=f.job
   walk(3.2)
   const result=purchase(state,job.s,job.goods)
   assert.ok(!result.error)
   const start=state.time,pre=state.money
   walk(long?4.8:3.2)
   const k=long?'longWorst':'shortWorst'
   progress[k]=Math.max(progress[k],(state.time-start)/job.seconds)
   assert.ok(f.receipt)
   assert.equal(state.money,pre+f.receipt.amount)
   progress.quick+=Number(f.receipt.quick)
   eat(state,state.pack.bag.find(g=>g.hp))
 }
 assert.equal(state.tasted.size,75)
 assert.equal(progress.quick,75)
 console.log('walked deliveries',JSON.stringify(progress))
})

test('clasp cannot draw through a solid shop wall, or between floors, and respects compact batches',async()=>{
 const {createLoot}=await import('./loot.js')
 const scene=new T.Scene(),p={x:0,z:20},state={player:p,time:5,money:0,lanterns:{gear:1}}
 const loot=createLoot(scene,state,{toast(){}},{coin(){}},world)
 // Find opposite free points across an actual partition in the baked street.
 let pair
 for(let z=-160;z<30&&!pair;z+=.25)for(const x of [5.9,6.3,6.6]){
   const a={x,z},b={x:x+2.4,z}
   if(!world.wall(a.x,z)&&!world.wall(b.x,z)&&!world.clear(a,b)){pair=[a,b];break}
 }
 assert.ok(pair)
 Object.assign(p,pair[0])
 loot.drop(pair[1].x,pair[1].z,1,7)
 const c=state.coins[0]
 Object.assign(c,{vx:0,vz:0,age:1})
 for(let i=0;i<60;i++)loot.update(1/90,state)
 assert.equal(state.money,0)
 assert.equal(c.x,pair[1].x)
 Object.assign(p,pair[1],{deck:true})
 loot.update(1/90,state)
 assert.equal(state.money,0)
 p.deck=false
 loot.update(1/90,state)
 assert.equal(state.money,7)
 assert.equal(state.coins.length,0)
 Object.assign(p,{x:0,z:20})
 for(let i=0;i<80;i++)loot.drop(0,35-i*.15,1,1)
 for(const [compact,cap] of [[true,24],[false,48],[true,24]]){
   loot.draw(compact)
   for(const b of [loot.coinBatch,loot.glowBatch]){
     assert.ok(b.isInstancedMesh&&b.visible&&b.count===cap&&b.userData.skipReflection)
     assert.equal(b.instanceMatrix.updateRanges[0].count,cap*16)
     assert.ok([...b.instanceMatrix.array].every(Number.isFinite))
   }
 }
 assert.equal(state.coins.length,80)
 assert.equal(scene.children.length,2)
 p.z=-180;loot.draw(false)
 assert.ok(scene.children.every(o=>!o.visible))
 for(const coin of state.coins)coin.age=45
 loot.update(.01,state)
 assert.equal(state.coins.length,0)
 loot.clear()
 assert.equal(state.money,7)
})
