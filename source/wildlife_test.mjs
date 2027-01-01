import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {trees} from './crossing.js'
import {createWildlife,inWoods,breeds,rollGame} from './wildlife.js'
import {wildlifeView,warmWildlife} from './wildMesh.js'
import {gameMeat,pelt,inventory,limits,category} from './inventory.js'
import {weapons} from './equipment.js'
import {createContacts} from './contacts.js'

function rng(seed){
 return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}
const ground=(x,z)=>1.74+.01*(x-48)
const blocked=(x,z,r)=>trees.some(([u,v,s])=>Math.hypot(u-x,v-z)<r+.19*s)
function setup(seed=718){
 const storage={setItem(k,v){this.v=v},getItem(){return this.v}}
 const player={x:48,y:1.74,z:66.5}
 const state={time:0,player,gun:0,ammo:weapons.map(w=>w.capacity),money:108,journal:{cash:{fish:0}}}
 const world={people:[],extras:[],blocked,clear:()=>true,walk(p,x,z){p.x+=x;p.z+=z}}
 const notes=[],messages=[],hits=[]
 const sound={note(...args){notes.push(args)},coin(){}}
 state.pack=inventory(state,weapons,()=>storage)
 state.social={struck(a,d){hits.push(d);state.immune=.72}}
 state.contacts=createContacts(world,state,sound)
 const wild=createWildlife(world,state,{toast:s=>messages.push(s)},sound,ground,rng(seed))
 function tick(n=1){
   for(let i=0;i<n;i++){
     state.time+=1/30
     state.immune=Math.max(0,(state.immune||0)-1/30)
     state.contacts.advance(1/30)
     wild.update(1/30)
   }
 }
 function isolate(i=0){
   wild.poseForPhoto()
   for(const a of wild.animals)if(a!==wild.animals[i])Object.assign(a,{hp:0,retry:Infinity,mode:'gone'})
   player.z=66
   return wild.animals[i]
 }
 return {state,wild,player,storage,notes,messages,hits,world,tick,isolate}
}

test('8 residents spawn between the gates, apart and clear of trunks for 100 seeds',()=>{
 const positions=new Set()
 for(let i=0;i<100;i++){
   const {wild}=setup(i)
   const list=wild.animals
   assert.equal(list.length,8)
   assert.equal(new Set(list.map(a=>a.type)).size,3)
   positions.add(list[0].x)
   for(const a of list){
     assert.ok(a.hp&&a.x>=21&&a.x<96&&a.z>=48&&a.z<70&&inWoods(a.x,a.z))
     assert.ok(!blocked(a.x,a.z,a.breed.r))
     assert.ok(list.every(b=>b===a||Math.hypot(a.x-b.x,a.z-b.z)>=3))
   }
 }
 assert.equal(positions.size,100)
})

test('wander, pursuit and escape cannot cross the road, the night street or trees',()=>{
 const {wild,state,player,tick}=setup()
 state.night=true
 for(let i=0;i<400;i++){
   player.x=56+37*Math.sin(i*.06);player.z=61+13*Math.sin(i*.085)
   tick(6)
   assert.ok(wild.animals.filter(a=>a.mode==='windup'||a.mode==='chase').length<=2)
   for(const a of wild.animals){
     assert.ok(inWoods(a.x,a.z)&&!blocked(a.x,a.z,a.breed.r))
     assert.equal(a.y,ground(a.x,a.z))
   }
 }
})

test('independent meat and hide probabilities including both, neither and threshold cases',()=>{
 for(const [type,b] of Object.entries(breeds)){
   const random=rng(500)
   let meat=0,fur=0,both=0,empty=0
   for(let n=0;n<10000;n++){
     const drop=rollGame(type,random)
     meat+=drop.includes(gameMeat);fur+=drop.includes(pelt)
     both+=drop.length===2;empty+=!drop.length
   }
   assert.ok(Math.abs(meat/10000-b.meat)<.018&&Math.abs(fur/10000-b.fur)<.018)
   assert.ok(Math.abs(both/10000-b.meat*b.fur)<.018&&empty>0)
   assert.deepEqual(rollGame(type,()=>0),[gameMeat,pelt])
   assert.deepEqual(rollGame(type,()=>1),[])
 }
})

test('night extends detection, shortens warning and increases attack damage, hare flees',()=>{
 for(const night of [false,true]){
   const {state,player,tick,isolate,hits,notes}=setup()
   const a=isolate()
   state.night=night
   a.mode='wander';a.until=100
   player.z=66.8
   a.z=57
   tick(2)
   assert.equal(a.mode,night?'alert':'wander')
   a.mode='wander';a.z=65.5
   tick(21)
   assert.equal(a.mode,night?'windup':'alert')
   tick(36)
   assert.equal(hits[0],night?30:24)
   assert.ok(player.z>67,'contact solver applied recoil')
   assert.ok(notes.length>=3&&notes.every(n=>n[6].family==='wildlife'&&n[6].position))
 }
 const {tick,hits,isolate,player}=setup()
 const a=isolate(2)
 player.x=a.x;player.z=a.z+1
 tick(30)
 assert.equal(a.mode,'flee')
 tick(60)
 assert.deepEqual(hits,[])
})

test('bites require clear contact, no damage on the road or to a mounted player',()=>{
 for(const reason of ['cover','car','road','immune','down']){
   const {state,player,tick,isolate,hits,world}=setup()
   const a=isolate()
   if(reason==='cover')world.clear=()=>false
   if(reason==='car')state.ride={car:true}
   if(reason==='road')player.z=69.8
   if(reason==='immune')state.immune=3
   if(reason==='down')state.down=2
   a.z=player.z-.6;a.mode='windup';a.until=0
   tick(18)
   assert.deepEqual(hits,[])
 }
})

test('nearest living hit, trunk cover, melee arc, stagger and single death',()=>{
 const {wild,player,tick}=setup()
 wild.poseForPhoto()
 const [a,b]=wild.animals
 const ray=new T.Ray(new T.Vector3(48,2.37,66),new T.Vector3(0,0,-1))
 Object.assign(a,{x:48,z:64.2})
 Object.assign(b,{x:48,z:61})
 assert.equal(wild.rayHit(ray,6).a,a)
 assert.equal(wild.rayHit(ray,.25),undefined)
 assert.equal(wild.melee({x:0,z:-1},weapons[8],4),a)
 assert.equal(wild.melee({x:0,z:1},weapons[8],4),undefined)
 wild.damage(a,36);tick(2)
 assert.ok(a.hp===60&&a.hurt>0&&a.z<64.2)
 wild.damage(a,60)
 const loot=a.items
 wild.damage(a,100)
 assert.equal(a.items,loot)
 assert.equal(wild.rayHit(ray,6).a,b)
 const [x,z]=trees.find(([x,z])=>x>36&&x<50&&z<57)
 ray.origin.set(x,2.37,z+1)
 Object.assign(b,{x,z:z-1.3,y:ground(x,z)})
 assert.equal(wild.rayHit(ray,3),undefined)
})

test('partial pickup, retry after making space, persistence, one-unit transfer, sale and fish isolation',()=>{
 const {wild,player,state,isolate,tick,storage,messages}=setup()
 const a=isolate(),p=state.pack
 player.x=a.x;player.z=a.z+1
 wild.damage(a,200)
 a.items=[gameMeat,pelt]
 for(let i=0;i<3;i++)assert.ok(p.add(gameMeat))
 while(p.bag.length<limits.bag)assert.ok(p.add({kind:'bag',name:'占位'}))
 tick(25)
 assert.equal(p.bag[1].qty,4)
 assert.deepEqual(a.items,[pelt])
 assert.match(messages.at(-1),/背包已满/)
 p.discard(p.bag.at(-1));tick(25)
 assert.equal(a.items.length,0)
 const q=inventory(state,weapons,()=>storage)
 const meat=q.bag[1],hide=q.bag.at(-1)
 assert.deepEqual([category(meat),category(hide)],['食物','材料'])
 assert.ok(q.transfer('bag',meat))
 assert.equal(meat.qty,3)
 assert.equal(q.vault.at(-1).qty,1)
 assert.equal(q.sell(),0)
 assert.equal(q.sell(hide),16)
 assert.equal(q.sell(hide),0)
 assert.equal(q.sell(meat),9)
 assert.equal(meat.qty,2)
 assert.equal(state.money,133)
 assert.equal(state.journal.cash.fish,0)
 assert.equal(state.journal.cash.hunting,25)
 assert.equal(inventory(state,weapons,()=>storage).bag[1].qty,2)
})

test('corpse and unused loot expire separately, replacement respects cooldown and distance',()=>{
 const {wild,player,tick,isolate,state}=setup()
 const a=isolate()
 wild.damage(a,120)
 a.items=[pelt]
 assert.ok(a.retry>=48&&a.retry<=72)
 tick(365)
 assert.equal(a.mode,'gone');assert.equal(a.items.length,1)
 tick(850)
 assert.equal(a.hp,0);assert.equal(a.items.length,0)
 state.time=a.retry;tick()
 assert.equal(a.hp,a.breed.hp)
 assert.ok(Math.hypot(a.x-player.x,a.z-player.z)>=13&&inWoods(a.x,a.z))
})

test('batched near/far meshes have finite pose, valid indices, reduced mobile LOD and zero street draws',()=>{
 const {wild,state,player}=setup(),scene=new T.Scene()
 wild.poseForPhoto()
 const draw=wildlifeView(scene,state,wild.animals,ground,true)
 for(const a of wild.animals){a.x=48;a.z=61}
 draw()
 const mesh=scene.children[0],g=mesh.geometry,high=g.drawRange.count
 assert.equal(scene.children.filter(o=>o.visible).length,2)
 function validate(){
   const count=g.drawRange.count
   let max=0
   for(let i=0;i<count;i++)max=Math.max(max,g.index.array[i])
   assert.ok(max<g.attributes.position.count&&count<=g.index.count)
   for(const attr of Object.values(g.attributes))assert.ok(attr.array.subarray(0,max*3+3).every(Number.isFinite))
 }
 validate()
 state.time=1;player.x=66;draw()
 assert.ok(g.drawRange.count<.75*high)
 validate()
 state.time=2;player.x=48
 for(const a of wild.animals){wild.damage(a,1000);a.items=[pelt,gameMeat]}
 state.time=2.8;draw();validate()
 assert.equal(scene.children.filter(o=>o.visible).length,3)
 player.x=0;player.z=0;state.time=4;draw()
 assert.ok(scene.children.every(o=>!o.visible))
})

test('full quiver does not duplicate recovered arrows and partial top-up stops at 24',()=>{
 const state={gun:0,ammo:[],money:10,arrows:24}
 const pack=inventory(state,weapons,()=>({getItem(){},setItem(){}}))
 assert.equal(pack.recoverArrow(),false)
 assert.equal(pack.bag.filter(g=>g.kind==='ammo').length,1)
 assert.ok(pack.consumeArrow())
 assert.ok(pack.add({kind:'ammo',ammo:'arrow',name:'箭矢',qty:12}))
 assert.equal(state.arrows,24)
 assert.ok(pack.transfer('bag',pack.bag[1]))
 assert.equal(state.arrows,23)
 assert.ok(pack.recoverArrow())
 assert.equal(pack.transfer('vault',pack.vault.at(-1)),false)
 assert.equal(pack.vault.at(-1).qty,1)
})

test('raised terrain and trunks clip the shot at the first contact, including short or vertical rays',()=>{
 const {wild}=setup()
 const [x,z,s]=trees.find(([u,v])=>u>36&&u<50&&v<57)
 const ray=new T.Ray(new T.Vector3(x,ground(x,z)+.7,z+1),new T.Vector3(0,0,-1))
 assert.ok(Math.abs(wild.cover(ray,4)-(1-.18*s))<.001)
 assert.equal(wild.cover(ray,.25),.25)
 ray.origin.z=z+.18*s+.04
 assert.ok(Math.abs(wild.cover(ray,.11)-.04)<.001)
 ray.origin.y=ground(x,z)+5
 assert.equal(wild.cover(ray,1),1)
 ray.origin.set(48,ground(48,64)+.23,64)
 ray.direction.set(0,-1,0)
 assert.ok(Math.abs(wild.cover(ray,.5)-.23)<.001)
 ray.origin.set(0,2,41)
 assert.equal(wild.cover(ray,10),10)
})

test('teleport cannot leave stale attackers occupying the two local slots',()=>{
 const {wild,state,player,tick}=setup()
 state.night=true
 const [a,b,,c,,d]=wild.animals
 for(const animal of wild.animals)Object.assign(animal,{hp:0,mode:'gone',retry:Infinity})
 for(const [i,h] of [a,b,c,d].entries()){
   h.hp=h.breed.hp;h.mode=['windup','chase','alert','alert'][i]
   h.x=i<2?26+i*3:81+i*3;h.z=61;h.until=0
 }
 player.x=88;player.z=63
 tick()
 assert.deepEqual([a.mode,b.mode,c.mode,d.mode],['flee','flee','chase','chase'])
})

test('blocked charge yields, no footstep or stride when fully blocked, free travel resumes',()=>{
 const {state,world,player,tick,notes,isolate}=setup()
 const a=isolate()
 state.night=true
 Object.assign(a,{x:48,z:61,mode:'chase',giveUp:state.time+1})
 const oldPhase=a.phase
 world.blocked=()=>true
 tick(35)
 assert.equal(a.mode,'flee')
 assert.equal(a.phase,oldPhase)
 assert.equal(a.pace,0)
 assert.equal(notes.length,0)
 world.blocked=blocked
 tick(3)
 assert.ok(a.z<61&&a.phase>oldPhase)
 assert.ok(player.z>=66)
})

test('walk, recoil and backstep respect live animals without locking passage over a corpse',()=>{
 const {wild,state,player,isolate,world}=setup()
 const a=isolate()
 a.x=48;a.z=62
 state.wildlife=wild
 world.walk=(p,dx,dz)=>{p.x+=dx;p.z+=dz;return Math.hypot(dx,dz)}
 const c=state.contacts
 c.walk(0,-5,.8)
 assert.ok(player.z>=63.439&&player.z<63.5)
 const z=player.z
 c.knockback({x:48,z:65},6)
 c.advance(.025)
 assert.ok(player.z>=z-.001)
 assert.ok(c.walk(0,.4,.09)>.39)
 assert.ok(c.walk(.2,-.6,.09)>.2)
 assert.ok(player.x>48.1)
 wild.damage(a,100)
 c.walk(0,-2,.5)
 assert.ok(player.z<62)
})

test('a vehicle entering a footprint does not strand wildlife under a parked car',()=>{
 const {world,state,player,isolate,tick}=setup()
 const a=isolate()
 Object.assign(a,{x:48,z:62,pace:0,mode:'wander',until:100})
 state.ride={car:true}
 player.x=48;player.z=63
 world.wall=blocked
 world.blocked=(x,z,r)=>Math.hypot(x-48,z-62)<r+.9||blocked(x,z,r)
 tick(24)
 assert.equal(a.mode,'flee')
 assert.ok(!world.blocked(a.x,a.z,a.breed.reach))
})

test('every moving and rotating animal keeps its full footprint out of the trunks',()=>{
 const {wild,player,tick,state}=setup()
 state.night=true
 for(let i=0;i<600;i++){
   player.x=54+32*Math.sin(i*.025);player.z=60+8*Math.cos(i*.08)
   tick(2)
   for(const a of wild.animals){
     assert.ok(!blocked(a.x,a.z,a.breed.reach),a.type+' clipped a tree')
     for(const b of wild.animals)if(b!==a)assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=a.breed.reach+b.breed.reach)
   }
 }
})

test('terrain tilt and fall preserve ground contact, normal frames upload only positions',()=>{
 const {state,wild,player}=setup()
 const slope=(x,z)=>1.6+.083*(x-42)-.067*(z-55)
 player.x=42;player.z=59
 for(const a of wild.animals.slice(0,3)){
   Object.assign(a,{x:42,z:55,y:slope(42,55),mode:'wander',pace:1})
   const scene=new T.Scene(),draw=wildlifeView(scene,state,[a],slope,true)
   const g=scene.children[0].geometry
   let versions
   for(let j=0;j<30;j++){
     state.time+=.05;a.phase=j*.32;a.angle=j*.45
     if(j===29)Object.assign(a,{mode:'dead',hp:0,death:state.time-.6,pace:0})
     draw()
     const p=g.attributes.position
     let min=Infinity
     for(let i=0;i<g.drawRange.count;i++){
       const k=g.index.getX(i)
       min=Math.min(min,p.getY(k)-slope(p.getX(k),p.getZ(k)))
     }
     assert.ok(min>0&&min<(a.type==='hare'&&a.hp?.14:.019),a.type+' gap '+min)
     if(!j)versions=[p.version,g.attributes.color.version,g.index.version]
     else assert.deepEqual([p.version,g.attributes.color.version,g.index.version],[versions[0]+j,versions[1],versions[2]])
   }
   player.z=80;state.time+=.05;draw()
   assert.ok(g.index.version>versions[2])
   player.z=59;state.time+=.05;draw()
   assert.ok(g.index.version>versions[2]+1)
 }
})

test('wild calls, footfalls and impacts feed the actual mixer with attenuation and voice limits',async()=>{
 const {mixer}=await import('./audioMixer.js')
 const {notes,state,player,isolate,tick,wild}=setup()
 const a=isolate(1)
 Object.assign(a,{x:48,z:61,mode:'wander'})
 state.night=true;player.z=66
 tick(24);wild.damage(a,9)
 assert.ok(notes.some(n=>n[4]==='sawtooth'))
 assert.ok(notes.some(n=>n[6].rank===0&&n[4]==='noise'))
 assert.ok(notes.some(n=>n[0]===890))
 const noop=()=>{}
 const param=()=>({value:0,setTargetAtTime:noop,setValueAtTime:noop,exponentialRampToValueAtTime:noop,linearRampToValueAtTime:noop})
 const node=()=>({connect:n=>n,disconnect:noop,start:noop,stop:noop,gain:param(),frequency:param(),Q:param(),
   positionX:param(),positionY:param(),positionZ:param()})
 const ctx={currentTime:0,sampleRate:1000,createBuffer:(ch,n)=>({getChannelData:()=>new Float32Array(n)}),
   createGain:node,createBiquadFilter:node,createPanner:node,createOscillator:node,createBufferSource:node}
 const audio=mixer(ctx,true,node())
 const [freq,end,seconds,level,type,delay,meta]=notes[0]
 function play(dist){
   audio.frame({position:{x:meta.position.x,y:2,z:meta.position.z+dist}},state,{})
   return audio.source({freq,end,seconds,level,type,delay,...meta})
 }
 const close=play(1),far=play(22)
 assert.equal(close.pan.distanceModel,'inverse')
 assert.ok(close.pan.rolloffFactor>0&&far.level<close.level&&far.level>0)
 assert.equal(play(25),undefined)
 for(let i=0;i<15;i++)play(3)
 assert.ok(audio.stats().active<=4&&audio.stats().located<=4)
})

test('walking inward from the road respects the full body even before entering aggro range',()=>{
 const {wild,state,player,isolate,world,tick,hits}=setup()
 const a=isolate()
 a.x=48;a.z=69.4;a.mode='windup';a.until=0
 state.wildlife=wild
 player.x=48;player.z=72
 world.walk=(p,dx,dz)=>{p.x+=dx;p.z+=dz;return Math.hypot(dx,dz)}
 state.contacts.walk(0,-4,.75)
 assert.ok(!inWoods(player.x,player.z))
 assert.ok(player.z>=70.839&&player.z<70.85)
 tick(10)
 assert.equal(hits.length,0)
})

test('twenty per stack, save both bins, sell single units and never credit the fish ledger',()=>{
 const {state,storage}=setup(),pack=state.pack
 for(const item of [gameMeat,pelt]){
   for(let i=0;i<21;i++)assert.ok(pack.add(item))
   const stacks=pack.bag.filter(g=>g.name===item.name)
   assert.deepEqual(stacks.map(g=>g.qty),[20,1])
   assert.ok(pack.transfer('bag',stacks[0]))
   assert.deepEqual(stacks.map(g=>g.qty),[19,1])
 }
 const q=inventory(state,weapons,()=>storage)
 for(const item of [gameMeat,pelt]){
   const stack=q.vault.find(g=>g.name===item.name)
   assert.equal(stack.qty,1)
   assert.equal(q.sell(stack),0)
   assert.ok(q.transfer('vault',stack))
   const row=q.bag.find(g=>g.name===item.name)
   assert.equal(row.qty,20)
   assert.equal(q.sell(row),item.cost)
   assert.equal(row.qty,19)
 }
 assert.equal(q.sell(),0)
 assert.equal(state.money,133)
 assert.equal(state.journal.cash.fish,0)
})

test('bend entry reuses preallocated streams across first sight, exit, LOD and return',()=>{
 for(const compact of [true,false]){
   const {wild,state,player}=setup(),scene=new T.Scene()
   const draw=wildlifeView(scene,state,wild.animals,ground,compact)
   const [mesh,shade,halo]=draw.batches,g=mesh.geometry
   assert.deepEqual(draw.batches,scene.children)
   const buffers=()=>[g.attributes.position,g.attributes.color,g.index]
   const streams=buffers()
   assert.ok(streams.every(a=>a?.usage===T.DynamicDrawUsage&&a.version===0))
   assert.ok(streams.reduce((n,a)=>n+a.array.byteLength,0)<=264000)
   for(const a of wild.animals){a.x=26;a.z=62}
   player.x=0
   for(const z of [63.9,64,65,63.9,64]){
     state.time+=.05;player.z=z;draw()
     assert.equal(mesh.visible,z>=64)
     assert.equal(shade.visible,mesh.visible)
     assert.equal(halo.visible,false)
     buffers().forEach((a,i)=>assert.equal(a,streams[i]))
   }
   const low=g.drawRange.count
   player.x=22;state.time+=.05;draw()
   assert.ok(low>0&&g.drawRange.count>low)
   buffers().forEach((a,i)=>assert.equal(a,streams[i]))
   assert.equal(scene.children.length,3)
 }
})

for(const fails of [false,true])test('hidden bend upload restores renderer and live batches after '+(fails?'failure':'success'),t=>{
 const {wild,state}=setup(),scene=new T.Scene(),camera=new T.PerspectiveCamera()
 const batches=wildlifeView(scene,state,wild.animals,ground,true).batches
 const sun=new T.DirectionalLight(),unused=new T.PointLight()
 unused.visible=false
 scene.add(sun,unused)
 scene.fog=new T.FogExp2(0xaabbcc,.001)
 const children=scene.children.slice(),previous={},warmTarget={}
 batches[1].geometry.setDrawRange(1,6)
 const counts=batches.map(o=>o.geometry.drawRange.count)
 let current=previous,snapshot
 const renderer={
   autoClear:true,sortObjects:true,shadowMap:{autoUpdate:true,needsUpdate:true},
   setRenderTarget(target){current=target},getRenderTarget(){return current},
   render(pass,cam){
     snapshot=[pass.children.slice(),cam,current,pass.fog,pass.matrixWorldAutoUpdate,
       this.autoClear,this.sortObjects,this.shadowMap.autoUpdate,this.shadowMap.needsUpdate,
       batches.every(o=>o.parent===scene&&o.visible&&!o.frustumCulled&&o.geometry.drawRange.count===3)]
     if(fails)throw Error('test lost context')
   }
 }
 const warn=t.mock.method(console,'warn',()=>{})
 assert.equal(warmWildlife({renderer,scene,camera,warmTarget},batches),!fails)
 assert.deepEqual(snapshot,[[sun,...batches],camera,warmTarget,scene.fog,false,false,false,false,false,true])
 assert.equal(warn.mock.callCount(),Number(fails))
 assert.equal(current,previous)
 assert.ok(renderer.autoClear&&renderer.sortObjects&&renderer.shadowMap.autoUpdate&&renderer.shadowMap.needsUpdate)
 assert.deepEqual(scene.children,children)
 assert.ok(batches.every((o,i)=>!o.visible&&o.parent===scene&&o.geometry.drawRange.count===counts[i]))
 assert.equal(batches[1].geometry.drawRange.start,1)
 assert.equal(warmWildlife({scene,camera},batches),false)
})
