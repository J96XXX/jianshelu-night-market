import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import * as T from 'three'
import {bed,wake,siteAt,rooms,yard} from './homeLayout.js'
import {createClimate,SPEED} from './climate.js'

const {terrain,boxes,cylinders}=JSON.parse(fs.readFileSync('../resources/port/collision.json'))
const samples=[]
for(let i=0;i<terrain.length;i+=3)
 samples[Math.round((terrain[i]+70)/2.5)+57*Math.round((terrain[i+2]+70)/2.5)]=Math.round(terrain[i+1]*1000)
globalThis.document={getElementById:()=>({textContent:JSON.stringify({boxes,cylinders,samples}),remove(){}}),
 body:{classList:{add(){},remove(){}}}}
const {portWall,portHeight,homeBay,sheds}=await import('./portGround.js')
const {homeX:X,homeZ:Z,front,back,untilMorning,nightFrame,homeTurn,homeSaved,residence}=await import('./residence.js')
const wall=(x,z,h)=>portWall(X+x,Z+z,.24,h)
test('last shed converted, four other bays intact, both ramp and road lines remain open',()=>{
 assert.equal(sheds.length,5)
 assert.equal(Math.max(...sheds.map(b=>b.x)),homeBay.x)
 assert.ok(sheds.slice(0,4).every(b=>b.fittings.some(q=>q.at(-1)==='lift')))
 for(let i=-7;i<=7;i+=.1)for(const x of [-1,0,1])assert.ok(!wall(x,i))
 for(let x=-7;x<7;x+=.1)assert.ok(!wall(x,76-Z))
 for(const [x,z,,,h] of [...rooms,...yard]){
   assert.ok(wall(x,z))
   assert.ok(wall(x,z,homeBay.y+h*.7))
 }
 assert.ok(!wall(bed.x,bed.z,homeBay.y+1.5))
 assert.ok(!wall(wake.x,wake.z))
 assert.equal(portHeight(X+wake.x,Z+wake.z),homeBay.y+.012)
})
test('walkable path from the road to each furniture action including bed and switch',()=>{
 const seen=new Set(),ids=new Set(),queue=[[0,60]]
 for(let k=0;k<queue.length;k++){
   const [a,b]=queue[k],x=a/10,z=b/10
   if(seen.has(a+','+b)||Math.abs(a)>67||b>62||b< -47||wall(x,z))continue
   seen.add(a+','+b)
   const id=siteAt(x,z)
   if(id)ids.add(id)
   queue.push([a+1,b],[a-1,b],[a,b+1],[a,b-1])
 }
 assert.deepEqual(ids,new Set('switch shower wc sofa tv tea book table stove fridge catch desk trophy robe bed'.split(' ')))
 assert.ok(seen.has('28,-29'))
 assert.equal(siteAt(4.33,.61),'trophy')
 assert.equal(siteAt(4.33,-1.72),'bed')
 assert.equal(siteAt(4.33,-5.48),undefined)
 assert.equal(siteAt(-5.37,-1.68),undefined)
})
test('home routing follows the bend, port gate, waterfront and northern lane',()=>{
 for(const [x,z,u,v] of [[0,50,0,66],[3,69,10,76],[50,76,125,76],[156,76,X,76],[145,59,X,59],[X,59,X,back],[X,76,X,front]]){
   assert.deepEqual(homeTurn({x,z}),{x:u,z:v})
 }
})
test('sleep advances to the following calendar morning even before dawn or at 06:00',()=>{
 for(const startHour of [0,3,6,7.01,12,20,23.999]){
   const c=createClimate({startHour,random:()=>.4})
   c.select('rain');c.lock(true)
   const dt=untilMorning(c.seconds)
   assert.equal(SPEED,24)
   assert.ok(Math.abs(c.seconds+dt*SPEED-108000)<1e-6)
   c.advance(dt)
   assert.ok(Math.abs(c.sky.hour-6)<1e-7)
   assert.equal(c.mode,'rain')
   assert.equal(c.sky.rain,1)
   c.advance(60)
   assert.ok(Math.abs(c.sky.hour-6.4)<1e-7)
 }
})
test('sit, recline, full blackout, wake and fade are ordered',()=>{
 assert.ok(nightFrame(.65).sit>0&&nightFrame(.65).lie===0)
 assert.equal(nightFrame(2.25).lie,1)
 assert.equal(nightFrame(2.25).fade,0)
 assert.equal(nightFrame(3).fade,1)
 assert.ok(!nightFrame(3).morning)
 assert.equal(nightFrame(3.14).fade,1)
 assert.ok(nightFrame(3.14).morning)
 assert.ok(nightFrame(4.2).done&&!nightFrame(4.2).fade)
})
test('checkpoint restore, once-only wake, blocked storage fallback and input gates',()=>{
 for(const blocked of [false,true]){
   let saved,advances=0
   globalThis.localStorage={getItem(){if(blocked)throw Error();return saved},setItem(k,v){if(blocked)throw Error();saved=v}}
   assert.equal(homeSaved(),false)
   const player=new T.Vector3(X+4.3,1.87,Z-1.8)
   player.a=0
   const state={player,climate:createClimate(),hp:6,gun:3,stamina:7,sprinting:true}
   const move=(x,z,a)=>{player.set(x,portHeight(x,z),z);player.a=a}
   const home=residence({state,move,hud:{toast(){}},resetInput(){},shade:{style:{}},advanceSky(dt){advances++;state.climate.advance(dt)}})
   for(const k of ['ride','down','seat','fishing','boarding']){
     state[k]=true;assert.equal(home.use(),false);state[k]=false
   }
   assert.ok(home.use())
   assert.equal(home.use(),false)
   for(let i=0;i<42;i++)home.tick(.1)
   assert.equal(advances,1)
   assert.equal(homeSaved(),!blocked)
   assert.equal(state.checkpoint,'home')
   assert.equal(state.sleep,null)
   assert.equal(state.hp,100)
   assert.equal(state.stamina,100)
   assert.equal(state.sprinting,false)
   assert.equal(state.gun,3)
   assert.equal(player.x,X+wake.x)
   assert.equal(player.z,Z+wake.z)
 }
})
test('merged home geometry, household light and television switches, distance culling',async()=>{
 const {makeHome}=await import('./homeMesh.js')
 const root=new T.Group(),draw=makeHome(root,homeBay),p={x:X,z:Z}
 const [house]=root.children
 draw(p,1,0)
 let triangles=0
 house.traverse(m=>{
   if(!m.isMesh)return
   for(const a of Object.values(m.geometry.attributes))assert.ok(a.array.every(Number.isFinite))
   const n=m.geometry.attributes.position.count
   assert.ok(m.geometry.index.array.every(i=>i<n))
   triangles+=m.geometry.index.count/3
 })
 console.log('Home triangles',triangles)
 assert.ok(triangles<50000)
 const [tv,shell,bulbs]=house.children
 const on=bulbs.material.color.r
 assert.ok(!tv.visible&&shell.castShadow)
 homeBay.lit=false;homeBay.tv=true;draw(p,1,1)
 assert.ok(tv.visible&&bulbs.material.color.r<on*.2)
 draw({x:0,z:50},1,1)
 assert.equal(house.visible,false)
})

test('packed port plinth and terrain stay below the boards in every room and the sleep camera clears the walls',async()=>{
 const {GLTFLoader}=await import('three/examples/jsm/loaders/GLTFLoader.js')
 const {mergeHarbor}=await import('./harbor.js')
 const {packPort,removeOldHouses}=await import('./hillHouses.js')
 const {openDoors,clearApproach}=await import('./warehouses.js')
 const {makeHome}=await import('./homeMesh.js')
 const {scene}=await new GLTFLoader().parseAsync(fs.readFileSync('../resources/port/harbor.glb').buffer,'')
 clearApproach(scene)
 const outer=new T.Mesh(openDoors(packPort(removeOldHouses(mergeHarbor(scene)))),new T.MeshBasicMaterial({side:T.DoubleSide}))
 const g=new T.Group()
 g.add(outer)
 makeHome(g,homeBay)({x:X,z:Z},1,1)
 g.position.set(-homeBay.x,-homeBay.y,-homeBay.z)
 g.updateMatrixWorld(true)
 const cast=(a,b,target=g)=>{
   const start=new T.Vector3(...a),ray=new T.Vector3(...b).sub(start)
   return new T.Raycaster(start,ray.clone().normalize(),0,ray.length()).intersectObject(target)
 }
 for(let x=-6.4;x<6.6;x+=.8)for(let z=-4.4;z<4.6;z+=.8)
   assert.equal(cast([x,1,z],[x,0,z],outer).length,0,'raised surface '+x+','+z)
 for(const z of [bed.z-.69,bed.z,bed.z+.79])
   assert.equal(cast([1.7,2.802,-.24],[bed.x,.74,z]).length,0)
 assert.equal(cast([-4.49,1.6,2.65],[-4.63,1.27,-.69]).length,0)
})

test('furniture actions open the matching station and keep benefits gated by animation',()=>{
 const player=new T.Vector3(),state={player,hp:21,buffs:{warmth:0}}
 let action
 const home=residence({state,watch:(_,instant,kind,site)=>action=[kind,site]})
 for(const [x,z,id,kind=id] of [[5.29,1.96,'stove'],[-5.98,-3.11,'shower'],[-5.05,-3.24,'wc'],
   [5.27,3.95,'fridge'],[2.2,2.7,'table','tea'],[-5.89,1.54,'catch'],[3.22,1.17,'trophy'],
   [5.44,-.78,'robe'],[-2.67,-3.2,'desk','book']]){
   assert.ok(!wall(x,z),'blocked '+id)
   assert.equal(siteAt(x,z),id)
   player.set(X+x,homeBay.y+.012,Z+z)
   assert.match(home.prompt(),/^E/)
   assert.ok(home.use())
   assert.deepEqual(action,[kind,id])
   assert.equal(state.hp,21)
 }
 for(const z of [-.51,.48])assert.notEqual(siteAt(4.29,z),'bed')
 assert.notEqual(siteAt(-5.5,-.67),'shower')
})

test('every free five-centimetre floor sample connects to the aisle, including the wardrobe side',()=>{
 const visited=new Set(),queue=[[0,0]],key=(i,j)=>i*1000+j
 const free=(i,j)=>Math.abs(i)<=135&&Math.abs(j)<=94&&!wall(i/20,j/20)
 for(let k=0;k<queue.length;k++){
   const [i,j]=queue[k]
   if(visited.has(key(i,j))||!free(i,j))continue
   visited.add(key(i,j))
   queue.push([i+1,j],[i-1,j],[i,j+1],[i,j-1])
 }
 for(let i=-135;i<=135;i++)for(let j=-94;j<=94;j++)
   if(free(i,j))assert.ok(visited.has(key(i,j)),'stranded at '+i/20+','+j/20)
 assert.equal(siteAt(3.11,-4.38),undefined)
 assert.ok(visited.has(key(117,-64)))
 assert.equal(siteAt(5.85,-3.2),'bed')
 assert.ok(wall(1.6,5.02)&&wall(-1.6,-5.02))
 for(const [x,z] of [[-2.7,-4.46],[6.4,2.5],[-4.55,-1.47],[4.1,4.53]])
   assert.ok(wall(x,z,homeBay.y+1.6),'camera passed through overhead fitting')
})

test('wake avoids a parked bike and a person, and the sleep animation puts carried food away',()=>{
 const player=new T.Vector3(X+3.02,homeBay.y+.012,Z-3.23)
 player.a=0
 const state={player,gun:0,climate:createClimate(),inHand:{name:'snack'},
   social:{putAway(){state.inHand=null}},contacts:{free:(x,z)=>Math.abs(x-X-bed.x)>.4}}
 const world={blocked:(x,z)=>Math.hypot(x-X-wake.x,z-Z-wake.z)<.6||wall(x-X,z-Z)}
 const move=(x,z)=>player.set(x,portHeight(x,z),z)
 const home=residence({state,world,move,resetInput(){},hud:{toast(){}},advanceSky(){},shade:{style:{}}})
 state.ride={}
 assert.equal(home.prompt(),undefined)
 state.ride=null
 assert.ok(home.use())
 assert.equal(state.inHand,null)
 home.tick(4.3)
 assert.ok(!world.blocked(player.x,player.z)&&state.contacts.free(player.x,player.z))
 assert.ok(Math.hypot(player.x-X-bed.x,player.z-Z-bed.z)<2.6)
})

test('side wall culls only unseen furnishings, portal and shadow views restore the full mesh',async()=>{
 const {makeHome}=await import('./homeMesh.js')
 const group=new T.Group(),draw=makeHome(group,homeBay)
 const [tv,shell]=group.children[0].children
 const full=shell.geometry.index.count
 homeBay.tv=true
 draw({x:X-28,z:Z},1,1)
 const outer=shell.geometry.drawRange.count
 assert.ok(outer>0&&outer<full*.65&&!tv.visible)
 draw({x:X-28,z:Z},1,1,{x:X-24,z:Z+13})
 assert.ok(shell.geometry.drawRange.count>=full&&tv.visible)
 draw({x:X-10,z:Z},1,1)
 assert.ok(shell.castShadow&&shell.geometry.drawRange.count>=full)
 homeBay.tv=false
 console.log('House shell triangles, side / full',outer/3,full/3)
})

test('real skinned vertices clear floor, mattress, pillows and headboard on both sides and at foot of bed',async()=>{
 const {gzipSync}=await import('node:zlib')
 const {makeActor}=await import('./actors.js')
 const {loadHeroSkin}=await import('./heroSkin.js')
 globalThis.self=globalThis
 globalThis.Image=class{set src(v){this.height=1;queueMicrotask(()=>this.onload?.())}}
 globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
 const tag=data=>({textContent:data.toString('base64'),remove(){}})
 const hero=makeActor(),player=hero.root.position
 const oldLoad=T.TextureLoader.prototype.load
 T.TextureLoader.prototype.load=()=>new T.Texture()
 try{
   hero.skin=await loadHeroSkin(hero,tag(gzipSync(fs.readFileSync('../resources/rocketbox/Male_Adult_10.low.glb'))),
     tag(fs.readFileSync('rocketbox-anims.json.gz')))
 }finally{T.TextureLoader.prototype.load=oldLoad}
 const v=new T.Vector3()
 const meshes=Object.values(hero.skin.meshes)
 assert.equal(meshes.length,3)
 let worst=0
 for(const [x,z] of [[4.37,-1.7],[2.79,-2.86],[5.86,-3.2],[2.97,-2.21],[5.64,-2.22],[5.66,-2.42]]){
   const state={player,gun:0,time:x*1.23}
   player.set(X+x,homeBay.y+.012,Z+z);player.a=x*3
   const home=residence({state,resetInput(){},shade:{style:{}}})
   assert.ok(!wall(x,z)&&home.use()&&state.sleep)
   for(let i=1;i<=46;i++){
     home.tick(.05)
     hero.root.rotation.set(0,-player.a,0)
     hero.skin.update(.05,0,0,0,0,state)
     hero.root.updateMatrixWorld(true)
     for(const m of meshes)for(let k=0;k<m.geometry.attributes.position.count;k++){
       m.getVertexPosition(k,v).applyMatrix4(m.matrixWorld)
       const u=v.x-X,y=v.y-homeBay.y,w=v.z-Z
       const inner=bed.w/2-Math.abs(u-bed.x)
       const mattress=Math.min(inner,bed.d/2-Math.abs(w-bed.z),(w< -3.98?.56:.6)-y)
       const pillow=Math.min(inner,.19-Math.abs(w+4.17),.64-y)
       const backboard=Math.min(inner,-4.39-w,1.28-y)
       worst=Math.max(worst,-y,mattress,pillow,backboard)
     }
     assert.ok(worst<.012,'penetration '+worst+' from '+x+','+z+' at '+i*.05+'s')
   }
 }
 console.log('Peak animated contact depth (mm)',(1000*worst).toFixed(1))
})

test('home guide reports a blocked quay, retries and recovers without player movement',async()=>{
 const {homeGuide}=await import('./residence.js')
 let closed=false,calls=0
 const guide=homeGuide({blocked(){calls++;return closed}})
 const p={x:168,z:108}
 assert.equal(guide(p,null,0).z,76)
 assert.equal(calls,Math.ceil(32/.18),'direct route checked once')
 closed=true
 assert.equal(guide(p,null,.61),false)
 const paused=calls
 closed=false
 assert.equal(guide(p,null,1.4),false)
 assert.equal(calls,paused)
 assert.equal(guide(p,null,1.7).z,76)
})
test('home route discards a pending search after relocation or mounting',async()=>{
 const {homeGuide}=await import('./residence.js')
 let blocked=true
 const guide=homeGuide({blocked(x,z){return blocked&&z<95}})
 assert.equal(guide({x:168,z:108},null,0),null)
 blocked=false
 const newTurn=guide({x:144,z:87},null,.1)
 assert.deepEqual(newTurn,{x:144,z:76})
 assert.deepEqual(guide({x:0,z:50},{car:true},.2),{x:0,z:66})
 assert.deepEqual(guide({x:130,z:89},null,.3),{x:130,z:76})
})

test('each launch enters a clear living-room floor with a level view even after sleep or a denied store',async()=>{
 const {entry,porchPosts,porchRails}=await import('./homeLayout.js')
 for(const storage of [null,'05','error']){
   globalThis.localStorage={getItem(){if(storage==='error')throw Error();return storage}}
   const player=new T.Vector3(),state={player,gun:0,hp:100}
   const home=residence({state,move(x,z,yaw){
     player.set(x,portHeight(x,z),z);player.a=state.yaw=yaw
   }})
   assert.equal(homeSaved(),storage==='05')
   home.arrive()
   assert.equal(player.y,homeBay.y+.012)
   assert.ok(!portWall(player.x,player.z,.28))
   assert.ok(Math.abs(player.x-X-entry.x)<1e-5&&Math.abs(player.z-Z-entry.z)<1e-5)
   assert.ok(Math.sin(player.a)<-.95&&Math.abs(state.pitch)<.2)
   assert.equal(siteAt(entry.x,entry.z),undefined)
   assert.equal(siteAt(-3.08,1.62),'tea')
   assert.equal(siteAt(-5.98,-.072),'book')
   assert.ok(!wall(-5.98,-.072))
 }
 for(const [x,z,,,h] of [...porchPosts,...porchRails]){
   assert.ok(wall(x,z))
   assert.ok(wall(x,z,homeBay.y+h-.3))
 }
})

test('porch roof, threshold lamp and lanterns block the camera without narrowing the entry',()=>{
 for(const s of [-1,1]){
   assert.ok(wall(s*3.6,5.58,homeBay.y+2.96))
   assert.ok(wall(s*2.55,5.48,homeBay.y+2.15))
   assert.ok(!wall(s*2.25,5.53))
   assert.ok(!wall(s*1.32,5.34))
 }
 assert.ok(wall(0,5.22,homeBay.y+2.62))
 assert.ok(!wall(0,5.22,homeBay.y+1.62))
})
