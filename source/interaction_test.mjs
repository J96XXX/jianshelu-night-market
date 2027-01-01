import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {cityMeta} from './cityMeta.mjs'
import * as T from 'three'
import {loadCrowdSkinPool} from './crowdSkin.js'
import {advanceReaction,impactPerson,checkVehicle,recover,threaten,clearReaction} from './reactions.js'

const html=readFileSync(process.env.CONTROL_CHECK||'../hero-v2-check.html')
function tag(id){
 const start=html.indexOf('id="'+id+'"')
 assert.ok(start>=0,id)
 return html.toString('utf8',html.indexOf('>',start)+1,html.indexOf('</script>',start)).trim()
}
globalThis.self=globalThis
globalThis.Image=class{set src(v){this.width=this.height=1;queueMicrotask(()=>this.onload?.())}}
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
T.TextureLoader.prototype.load=()=>new T.Texture()
const noop=()=>{}
const ctx=new Proxy({createRadialGradient:()=>({addColorStop:noop}),createLinearGradient:()=>({addColorStop:noop})},{get:(o,k)=>o[k]||noop})
globalThis.document={
 getElementById:id=>({textContent:id==='portTerrain'?tag(id):'',remove:noop}),
 createElement:()=>({getContext:()=>ctx})
}
const {advanceCrowd}=await import('./crowd.js')
const {initAction}=await import('./action.js')
const {socialLife}=await import('./social.js')
const {weapons}=await import('./actors.js')
const animation=JSON.parse(gunzipSync(Buffer.from(tag('heroAnimations'),'base64')))
const clips=Object.fromEntries(animation.clips.map(c=>[c.name,T.AnimationClip.parse(c)]))
for(const c of Object.values(clips))for(const track of c.tracks){
 if(track.name.endsWith('.position'))for(let i=0;i<track.values.length;i+=3)track.values[i]=track.values[i+2]=0
}
const pool=await loadCrowdSkinPool({textContent:tag('crowdModels'),remove:noop},clips)
const at=(actor,name)=>actor.model.getObjectByName('Bip01_'+name).getWorldPosition(new T.Vector3())
function person(i=1,x=0,z=0,job=''){
 return {actor:pool.create(i,job),i,x,z,job,angle:0,speed:1,phase:0,dir:1,
  home:{x,z,angle:0},shadow:new T.Group(),fixed:!!job,stun:0,down:0,fear:0,swing:0,anger:0}
}
const free=()=>false,clear=()=>true
function frame(p,game,i){
 advanceCrowd([p],[],1/60,i/60,game,free,clear)
}
function visible(actor){
 assert.ok(actor.root.visible&&actor.model.visible)
 let meshes=0
 actor.model.traverse(o=>{
  if(!o.isSkinnedMesh)return
  meshes++
  assert.ok(o.visible&&o.material.depthWrite&&!o.material.transparent&&o.material.opacity===1)
 })
 assert.ok(meshes>0&&meshes<=3)
 return meshes
}
function normalArms(actor){
 for(const side of ['L','R']){
  const y=n=>at(actor,side+'_'+n).y
  assert.ok(y('UpperArm')-y('Forearm')>.085,actor.model.name+' upper arm')
  assert.ok(y('UpperArm')-y('Hand')>.1,actor.model.name+' wrist')
 }
}

test('seven templates are posed on creation, walk, run and stay opaque through LOD changes',()=>{
 const ids=new Set()
 let parts=0
 for(const [i,role] of [[0,''],[1,''],[2,''],[3,''],[4,''],[5,'rider'],[6,'cook']]){
  const a=pool.create(i,role)
  ids.add(a.model.name)
  normalArms(a)
  parts+=visible(a)
  for(let n=1;n<=90;n++){
   a.pose(n/30,n*.19,n<=30?1.45:n<=60?4:0)
   a.setHeadLod(n%2===0)
   normalArms(a)
   visible(a)
  }
  const other=pool.create(i,role)
  const partsOf=b=>{const list=[];b.model.traverse(o=>{if(o.isSkinnedMesh)list.push(o)});return list}
  const left=partsOf(a),right=partsOf(other)
  assert.equal(left[0].geometry,right[0].geometry)
  assert.notEqual(left[0].material,right[0].material)
  left[0].material.opacity=.2
  visible(other)
 }
 assert.equal(ids.size,7)
 assert.equal(parts,17)
})

test('story spawn without animation counters remains alive at contact and after far culling',()=>{
 const p=person(14,0,0,'story'),state={player:{x:.08,z:.1}}
 let i=0
 for(const [d,hz] of [[.1,60],[18,30],[26,15],[44,0],[.05,60]]){
  state.player.z=d
  const before=p.animUpdates||0
  for(let frameNo=0;frameNo<60;frameNo++)frame(p,state,++i)
  if(hz){
   assert.equal(p.animHz,hz)
   assert.ok(Math.abs(p.animUpdates-before-hz)<=1)
   visible(p.actor)
   normalArms(p.actor)
  }else assert.equal(p.actor.root.visible,false)
 }
 assert.doesNotMatch(readFileSync('main.js','utf8'),/p\.actor\.root\.visible\s*=\s*false/)
})

test('a nonlethal blow takes short steps, protects the torso and releases locomotion',()=>{
 const p=person(),game={player:{x:0,z:-1}}
 impactPerson(p,game.player,false)
 for(let i=0;i<23;i++)frame(p,game,i)
 assert.equal(p.mode,'stagger')
 assert.ok(p.z>.08&&p.stun>0)
 const wrist=at(p.actor,'R_Hand').sub(p.actor.root.position)
 assert.ok(Math.abs(wrist.x)<.18&&wrist.y>1&&wrist.z<-.1)
 for(let i=23;i<69;i++)frame(p,game,i)
 assert.equal(p.mode,'flee')
 assert.ok(!p.down&&p.reaction.speed>2)
})

test('slow and fast vehicle hits, all three landings, braced recovery and escape',()=>{
 for(const speed of [3,11])for(const [x,z,pose] of [[0,-.5,'back'],[0,.5,'front'],[.5,0,'side']]){
  const p=person(),player={x,z},game={player,ride:{car:true,speed,a:0}}
  game.social={hit:(who,ko,v)=>impactPerson(who,player,ko,v)}
  checkVehicle(p,game)
  assert.equal(p.mode,speed>7?'fall':'stagger')
  assert.equal(p.reaction.impact.pose,pose)
  assert.ok(game.ride.speed<speed)
  game.ride=null
  const phases=new Set()
  let support=false,prev,peak=0,rest=0,swing=0
  for(let i=0;i<310;i++){
   frame(p,game,i)
   phases.add(p.mode)
   const y=at(p.actor,'Head').y-p.actor.root.position.y
   if(p.mode==='rise'){
    const palm=at(p.actor,'L_Hand').y-p.actor.root.position.y
    if(palm<.13&&y>.16)support=true
    peak=Math.max(peak,Math.abs(y-prev))
   }
   if(p.mode==='ground'&&y<.39)rest++
   swing=Math.max(swing,p.reaction?.impact?.swing||0)
   if(p.mode==='flee'){assert.ok(prev>1.43);break}
   assert.ok(Number.isFinite(y)&&y>.045)
   prev=y
  }
  assert.deepEqual([...phases],[...(speed<7?['stagger']:[]),'fall','ground','rise','flee'])
  assert.ok(rest>20&&support&&peak<.135&&!p.down,JSON.stringify({rest,support,peak,speed,pose}))
  assert.equal(swing>.1,speed>=7)
 }
})

test('rescue shortens only the grounded hold and cannot skip getting up',()=>{
 const p=person(),state={player:{x:0,z:1}}
 impactPerson(p,state.player,true,12)
 advanceReaction(p,state,.55,free)
 assert.equal(p.mode,'ground')
 recover(p)
 advanceReaction(p,state,.01,free)
 assert.ok(p.mode==='rise'&&p.down>1.5)
 advanceReaction(p,state,1.7,free)
 assert.equal(p.mode,'flee')
})

test('real camera aim, ammo, fire prewarm, hit, delayed witness report and flight',()=>{
 const target=person(2,0,-4),witness=person(3,4,-3),runner=person(5,-5,-4),shelter=person(7,7,-1)
 const world={people:[target,witness,runner,shelter],clear,blocked:free}
 const camera=new T.PerspectiveCamera(),scene=new T.Scene(),hero={grip:new T.Group()}
 camera.position.set(0,1.33,0)
 const state={player:new T.Vector3(),time:1,ammo:weapons.map(w=>w.capacity),targets:[],gun:0,muted:true}
 const hud={toast:noop},sound={note:noop,shot:noop},reports=[]
 state.patrol={notifyDown:noop,addHeat:(n,text)=>reports.push(text)}
 let warmed=0
 const action=initAction({scene,camera,chunks:[],uniforms:{flash:{value:new T.Vector4()}},renderer:{compile(){warmed++}}},world,state,hero,hud,sound)
 state.social=socialLife(world,state,hero,hud,sound,noop,noop,action,camera,scene,null)
 action.prewarm();action.prewarm()
 assert.equal(warmed,1)
 action.equip(1)
 state.aim=true
 world.clear=free
 assert.equal(action.observe(),null)
 world.clear=clear
 for(let i=0;i<45;i++){
  assert.equal(action.observe(),target)
  frame(target,state,i)
 }
 assert.equal(target.mode,'cower')
 for(const side of ['L','R'])assert.ok(at(target.actor,side+'_Hand').y>at(target.actor,'Head').y)
 action.attack()
 assert.equal(state.ammo[1],11)
 assert.equal(target.mode,'stagger')
 assert.equal(witness.mode,'call_police')
 assert.equal(runner.mode,'flee')
 assert.equal(shelter.mode,'duck')
 assert.ok(!reports.includes('街坊目击报警'))
 advanceReaction(witness,state,1.25,free)
 assert.ok(reports.includes('街坊目击报警'))
 assert.equal(witness.mode,'flee')
 action.reload()
 assert.ok(state.reload>0)
 action.equip(2)
 assert.equal(state.reload,0)
 state.seat={}
 state.time+=2
 action.attack()
 assert.equal(state.ammo[2],weapons[2].capacity)
})

test('full market loads every street actor, suspends dining for danger and resumes ecology',async t=>{
 const {initWorld}=await import('./world.js')
 const {spawnStories}=await import('./stories.js')
 const {createEcology}=await import('./ecology.js')
 const {setCrowdSkinPool}=await import('./actors.js')
 const {threaten}=await import('./reactions.js')
 setCrowdSkinPool(pool)
 t.after(()=>setCrowdSkinPool(null))
 const meta=cityMeta()
 const scene=new T.Scene(),world=initWorld({...meta,removed:new Set(),scene})
 const state={player:new T.Vector3(-.43,0,50),weather:'night',time:0}
 spawnStories(scene,world.people,state)
 const ecology=createEcology(scene,world,state)
 assert.deepEqual([world.doors.length,world.stalls.length,world.people.filter(p=>p.job==='cook').length],[61,75,58])
 const total=world.people.reduce((count,p)=>count+visible(p.actor),0)
 for(const p of world.people)normalArms(p.actor)
 const diner=world.people.find(p=>p.sit)
 assert.ok(diner)
 state.player.set(diner.x+.05,0,diner.z)
 function step(){
  state.time+=1/60
  ecology.update(1/60,state.time)
  world.pedestrians(1/60,state.time,state)
 }
 for(let i=0;i<26;i++)step()
 assert.ok(at(diner.actor,'Head').y-diner.actor.root.position.y<1.35)
 threaten(diner)
 step()
 assert.ok(!diner.ecoActive&&!diner.sit)
 for(let i=0;i<270;i++)step()
 assert.ok(!diner.reaction&&diner.ecoActive)
 const nearby=world.people.filter(p=>p.actor.root.visible)
 t.diagnostic('street actors '+world.people.length+', total skinned parts '+total+', visible '+nearby.length+' / '+nearby.reduce((n,p)=>n+visible(p.actor),0)+' parts')
})

test('real shoulder check blends into a two-hand shove, releases and respects surrender',()=>{
 const p=person(2,0,0,'story'),a=p.actor,game={player:{x:0,z:1.1}}
 const chest=a.model.getObjectByName('Bip01_Spine2')
 const idle=pool.create(2,'story')
 let last,turn=0,peak=0
 for(let i=0;i<96;i++){
   if(i===9)p.bump={start:i/60,end:i/60+.52,force:1,side:1,push:true}
   frame(p,game,i)
   idle.pose(i/60,p.phase,0)
   const angle=chest.quaternion.angleTo(idle.model.getObjectByName('Bip01_Spine2').quaternion)
   peak=Math.max(peak,angle)
   if(last)turn=Math.max(turn,last.angleTo(chest.quaternion))
   last=chest.quaternion.clone()
   if(i===95)assert.ok(angle<.01)
 }
 assert.ok(peak>.19&&turn<.15,JSON.stringify({peak,turn}))
 p.bump={start:1.6,end:2.2,force:1,side:-1,push:true}
 threaten(p)
 for(let i=96;i<132;i++)frame(p,game,i)
 assert.equal(p.mode,'cower')
 assert.ok(at(a,'R_Hand').y>at(a,'Spine2').y)
})

test('the shared vehicle reaction still reaches non-player pedestrians when contacts is active',()=>{
 const p=person(0,0),player={x:0,z:1.2}
 const state={player,contacts:{},ride:{car:true,a:0,speed:9}}
 state.social={hit(who,ko,speed){impactPerson(who,player,ko,speed)}}
 checkVehicle(p,state)
 assert.equal(p.reaction.kind,'fall')
 assert.equal(p.reaction.impact.fast,true)
})

test('real effects, six weapon slots and late models compile with the live scene without reparenting',()=>{
 const camera=new T.PerspectiveCamera(),scene=new T.Scene(),warmTarget={},screen={}
 const guns=Array.from({length:6},()=>new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial()))
 const hero={guns},state={targets:[]},calls=[]
 let current=screen
 const renderer={getRenderTarget:()=>current,setRenderTarget:t=>current=t,compile(group,cam,world){
   calls.push({items:group.children.slice(),cam,world,current})
 }}
 const action=initAction({renderer,warmTarget,camera,scene,chunks:[]},{},state,hero,{},{} )
 scene.add(...guns)
 action.prewarm();action.prewarm()
 assert.equal(current,screen);assert.equal(calls.length,1)
 const {items,cam,world,current:target}=calls[0]
 assert.equal(cam,camera);assert.equal(world,scene);assert.equal(target,warmTarget)
 assert.ok(items.every(o=>o.parent===scene)&&guns.every(g=>items.includes(g)))
 const spark=items.find(o=>o.isInstancedMesh)
 assert.equal(spark.instanceColor.count,22)
 assert.equal(spark.geometry.attributes.color.itemSize,4)
 assert.equal(spark.visible,false)
 assert.equal(items.find(o=>o.isLine).geometry.attributes.color.itemSize,4)
 action.warmGear(guns[4])
 assert.equal(calls[1].items[0],guns[4]);assert.equal(current,screen)
})

function actionRig(renderer){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),grip=new T.Group(),arm=new T.Mesh()
 const state={targets:[],time:1,ammo:weapons.map(w=>w.capacity),player:new T.Vector3(),gun:1}
 const setup={scene,camera,renderer,warmTarget:{},chunks:[],uniforms:{flash:{value:new T.Vector4()}}}
 const action=initAction(setup,{people:[]},state,{grip},{toast:noop},{shot:noop,note:noop},arm)
 return {action,state,arm,scene,line:scene.children.find(o=>o.isLine)}
}
test('shot renders on its own frame at low frame rates, expires and cannot replay after melee',()=>{
 const {action,state,line,scene}=actionRig()
 action.animate(.01);action.attack()
 assert.equal(line.visible,true)
 assert.equal(line.material.opacity,.94)
 const ammo=state.ammo[1]
 action.attack();assert.equal(state.ammo[1],ammo)
 state.time+=.085;action.animate(.085);assert.equal(line.visible,false)
 state.time++;state.social={target:()=>null}
 action.equip(0);action.attack();action.equip(1);action.animate(.01)
 assert.equal(line.visible,false)
 state.time++;action.equip(6);action.attack()
 assert.ok(scene.children.some(o=>o.isMesh&&!o.isInstancedMesh&&o.visible&&o.material.opacity===.68))
})

test('warmup retries after a compile error, restores the previous target and includes first-person arm',t=>{
 let target={},tries=0,items
 const original=target
 t.mock.method(console,'warn',noop)
 const {action,arm}=actionRig({getRenderTarget:()=>target,setRenderTarget:v=>target=v,
   compile(group){tries++;if(tries===1)throw Error('renderer busy');items=group.children}})
 assert.equal(action.prewarm().prewarmed,false)
 assert.equal(target,original)
 assert.equal(action.prewarm().prewarmed,true)
 assert.ok(items.includes(arm))
 assert.equal(target,original)
 action.prewarm();assert.equal(tries,2)
})

test('pier visitor uses the same sidestep and impact in world space without snapping back to the promenade',async()=>{
 const {addPierFolk}=await import('./pierFolk.js')
 const {createContacts}=await import('./contacts.js')
 const world={people:[],extras:[],blocked:free,clear}
 const group=new T.Group(),ox=166,oz=83
 const animate=addPierFolk(group,{trackPier:noop},world,oz,ox,()=>1.8)
 const p=world.extras.find(q=>q.i===6)
 const player={x:p.x,z:p.z+1.101,a:0},game={player,time:0}
 const v=game.ride={car:false,x:player.x,z:player.z,a:0,speed:.8}
 game.social={hit(q,ko,speed){impactPerson(q,player,ko,speed)}}
 const contacts=game.contacts=createContacts(world,game)
 const dt=.01,origin=p.x
 function step(){
   const z=v.z
   player.z=v.z-=v.speed*dt
   game.time+=dt
   contacts.drive(v,v.x,z,dt)
   animate(game.time,player.x-ox,player.z-oz,game)
   const root=p.actor.root.position
   assert.ok(Math.hypot(root.x+ox-p.x,root.z+oz-p.z)<.001)
 }
 for(let i=0;i<29;i++)step()
 assert.ok(!p.reaction&&Math.abs(p.x-origin)>.5&&v.speed>.75)
 player.x=v.x=p.x
 player.z=v.z=p.z+1.12
 v.speed=10
 for(let i=0;i<76;i++)step()
 assert.ok(p.down&&p.mode==='ground'&&Math.abs(p.reaction.impact.roll)>2&&v.speed>8)
})
test('pier timers finish out of view and offscreen recovery never needs a pose update',async()=>{
 const {addPierFolk}=await import('./pierFolk.js')
 const world={people:[],extras:[],blocked:free,clear},group=new T.Group()
 const update=addPierFolk(group,{trackPier:noop},world)
 const p=world.extras.find(q=>q.i===6),home={x:p.x,z:p.z}
 const game={player:{x:home.x,z:home.z+1},ride:{x:home.x,z:home.z+1,car:true,a:0,speed:10}}
 game.social={hit(q,ko,speed){impactPerson(q,game.player,ko,speed)}}
 update(.01,p.x,p.z,game)
 assert.ok(p.down)
 game.ride=null
 let poses=0
 const original=p.actor.pose
 p.actor.pose=()=>poses++
 for(let i=1;i<=230;i++){
   group.visible=i<32
   game.player.x=200
   update(i*.04,200,200,game)
 }
 assert.ok(!p.down&&!p.reaction&&!p.returning)
 assert.equal(poses,0)
 assert.ok(Math.hypot(p.x-home.x,p.z-home.z)<.05)
 p.actor.pose=original
 group.visible=true
 update(9.24,home.x,home.z,game)
 assert.ok(p.actor.root.visible&&p.actor.root.position.distanceTo(new T.Vector3(p.x,p.groundY,p.z))<.001)
})

test('surrender uses the nearest visible upper-body intersection, with independent player and camera limits',async()=>{
 const {createDialogue}=await import('./dialogue.js')
 const camera=new T.PerspectiveCamera(),scene=new T.Scene()
 const state={player:new T.Vector3(),aim:true,gun:1,time:0,targets:[]}
 const p=person(2,0,-4),q=person(3,0,-12),world={people:[q,p],extras:[],clear}
 const calls=[]
 const sound={line:(id,p)=>{calls.push({id,p})}}
 const action=initAction({scene,camera,chunks:[]},world,state,{},{},sound)
 const d=state.dialogue=createDialogue(state,world,sound,{x:90,z:0},()=>0)
 camera.position.set(0,1.22,0)
 for(const [key,value] of Object.entries({aim:false,gun:0,seat:{},down:1,reload:1,fishing:{}})){
   const prev=state[key]
   state[key]=value
   action.observe();state.time+=.4;action.observe()
   assert.ok(!p.reaction&&!q.reaction)
   state[key]=prev
 }
 world.clear=free
 assert.equal(action.observe(),null)
 world.clear=clear
 camera.rotation.y=Math.PI
 assert.equal(action.observe(),null)
 camera.rotation.y=0
 p.actor.root.visible=false;q.z=-12.001
 assert.equal(action.observe(),null)
 q.z=-12
 camera.position.z=6.661
 assert.equal(action.observe(),null)
 camera.position.z=6.659
 assert.equal(action.observe(),q)
 clearReaction(q)
 q.down=1
 assert.equal(action.observe(),null)
 q.down=0
 p.actor.root.visible=true
 camera.position.z=0
 camera.position.x=.661
 assert.equal(action.observe(),null)
 camera.position.x=.659
 assert.equal(action.observe(),p)
 state.time+=.19
 assert.equal(action.observe(),p)
 state.aim=false;action.observe()
 assert.equal(calls.length,0)
 state.aim=true;state.time+=.5
 action.observe()
 state.time+=.21;action.observe()
 assert.equal(calls.length,1)
 assert.equal(d.bubble.p,p)
 assert.ok(!q.reaction)
 for(const kind of ['duck','flee','call_police']){
   p.reaction={kind,age:.31}
   assert.equal(action.observe(),p)
   assert.deepEqual(p.reaction,{kind,age:.31})
   assert.ok(!q.reaction)
 }
})

test('island beach, phone, drink, waiting, dance and rod animate real rigs and release on approach',()=>{
 for(const [activity,time] of [['sun',2],['photo',2],['drink',10],['queue',2],['dance',2],['fish',2]]){
   const p=person(0,-46,1090,'local'),game={player:{x:-42,z:1090},climate:{sky:{hour:11,rain:0}}}
   p.islander=true
   p.point={...p.home,role:activity==='fish'?'angler':'visitor',activity:activity==='drink'?'queue':activity}
   const step=t=>{
     advanceCrowd([p],[],1/60,t,game,free,clear)
     p.actor.root.updateMatrixWorld(true)
     p.actor.root.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite),activity))
   }
   for(let i=0;i<15;i++)step(time+i/60)
   assert.equal(p.activity,activity)
   const h=at(p.actor,'Head').y-p.actor.root.position.y
   const hand=at(p.actor,'R_Hand').y-p.actor.root.position.y
   console.log('island pose',activity,'head',h.toFixed(2),'hand',hand.toFixed(2))
   assert.equal(!!p.actor.activityProp?.visible,['photo','drink','fish'].includes(activity))
   if(activity==='sun'){
     assert.ok(h>.06&&h<.55)
     for(const side of ['L','R'])for(const joint of ['Hand','Forearm','Calf','Foot']){
       const above=at(p.actor,side+'_'+joint).y-p.actor.root.position.y
       assert.ok(above>.04&&above<.39,joint+' '+above)
     }
   }
   else assert.ok(h>1.1)
   if(activity==='photo'||activity==='drink')assert.ok(hand>1.12)
   game.player.x=p.x+.78
   step(time+.4)
   assert.equal(p.activity,null)
   assert.ok(!p.actor.activityProp?.visible)
   assert.ok(at(p.actor,'Head').y-p.actor.root.position.y>1.1)
 }
})

test('island loop riders keep hands and ankles near the controls while moving, yielding and returning',async()=>{
 const {circuits,beginRoutine}=await import('./islandRoutine.js')
 const {vacationWear}=await import('./islandGear.js')
 const {island}=await import('./island.js')
 const point=circuits[0],state={player:{x:7,z:1086},climate:{sky:{hour:11,rain:0}}}
 const p=person(1,point.x,point.z,'local')
 Object.assign(p,{angle:-point.a,islander:true,point,routine:beginRoutine(point)})
 vacationWear(p.actor,1)
 let shirts=0
 p.actor.root.traverse(o=>{
   if(o.isSkinnedMesh)for(const m of [o.material].flat())if(m.customProgramCacheKey()==='island-prints')shirts++
 })
 assert.ok(shirts>0)
 const step=t=>{
   advanceCrowd([p],[],1/60,t,state,island.wall,clear)
   p.actor.root.updateMatrixWorld(true)
 }
 let wrist=0,ankle=0,turn=0
 for(let i=1;i<=525;i++){
   step(i/60)
   assert.equal(p.activity,'cycle')
   const {crank}=p.routine
   turn=Math.max(turn,Math.abs(p.routine.turn))
   for(const s of [-1,1]){
     const joint=k=>p.actor.root.worldToLocal(at(p.actor,(s<0?'L_':'R_')+k))
     const bar=new T.Vector3(.272*s,1.148,-.343)
     const foot=new T.Vector3(.168*s,.437+.152*s*Math.cos(crank),.032+.152*s*Math.sin(crank))
     wrist=Math.max(wrist,joint('Hand').distanceTo(bar))
     ankle=Math.max(ankle,joint('Foot').distanceTo(foot))
   }
 }
 console.log('cycle: wrist, ankle, steering',wrist,ankle,turn)
 assert.ok(wrist<.12&&ankle<.13&&turn>.05)
 p.social=.3
 const start={x:p.x,z:p.z}
 step(526/60)
 assert.equal(p.activity,null)
 assert.equal(p.z,start.z)
 for(let j=527;j<586;j++)step(j/60)
 assert.equal(p.activity,'cycle')
 assert.ok(Math.hypot(p.x-start.x,p.z-start.z)>.4)
})
test('towel guest sits up over multiple frames and contact cancels the pose immediately',()=>{
 const p=person(1,-48,1099,'local')
 Object.assign(p,{islander:true,point:{...p.home,activity:'sun'}})
 const sky={hour:11,rain:0},state={player:{x:-45,z:1095},climate:{sky}}
 const step=i=>advanceCrowd([p],[],1/60,i/60,state,free,clear)
 step(0)
 assert.equal(p.recline,1)
 sky.rain=.6
 for(let i=1;i<=16;i++)step(i)
 assert.ok(p.recline>.3&&p.recline<.7)
 for(let i=17;i<=46;i++)step(i)
 assert.equal(p.recline,0)
 sky.rain=0
 for(let i=47;i<=97;i++)step(i)
 assert.equal(p.recline,1)
 p.social=1
 step(98)
 assert.equal(p.recline,0)
})

test('expired contact does not permanently suppress island roles or halt their routes',async()=>{
 const {circuits,beginRoutine}=await import('./islandRoutine.js')
 const {island}=await import('./island.js')
 const {extras}=await import('./islandLife.js')
 const state={player:{x:0,z:0},climate:{sky:{hour:11,rain:0}}}
 for(const point of [...circuits,...extras,island.points.npcs.find(a=>a.role==='angler')]){
   const p=person(1,point.x,point.z,'local')
   Object.assign(p,{islander:true,point,angle:-point.a,routine:beginRoutine(point),
    bump:{start:0,end:.38,force:.5,side:1}})
   Object.assign(state.player,{x:p.x+4,z:p.z+3})
   const tick=i=>advanceCrowd([p],[],1/60,i/60,state,island.wall,clear)
   for(let j=1;j<22;j++)tick(j)
   assert.equal(p.activity,null)
   for(let j=22;j<100;j++)tick(j)
   assert.equal(p.bump,null,point.activity||point.role)
   assert.equal(p.activity,point.activity||'fish')
   if(point.length)assert.ok(Math.hypot(p.x-point.x,p.z-point.z)>.8)
 }
})
test('both real fishing rigs cast clear of the wooden deck through a full reeling cycle',async()=>{
 const {island}=await import('./island.js')
 const {islandFauna}=await import('./islandFauna.js')
 for(const point of island.points.npcs.filter(q=>q.role==='angler')){
   const p=person(1,point.x,point.z,'local')
   Object.assign(p,{point,islander:true,angle:-point.a,home:{...point,angle:-point.a}})
   const state={player:{x:p.x+3,z:p.z},climate:{sky:{hour:21}}}
   const draw=islandFauna(new T.Scene(),[p],island.wall,false,()=>new T.Group())
   const parts=draw.batches[0],v=new T.Vector3(),m=new T.Matrix4()
   let clearance=Infinity
   let counted=0
   for(let f=1;f<420;f++){
     if(f===300){
       p.social=.85
       state.player.x=p.x
       state.player.z=p.z-3.2
     }
     state.time=f/30
     advanceCrowd([p],[],1/30,state.time,state,island.wall,clear)
     draw(state)
     if(f>=300&&p.activity!=='fish'){
       assert.ok(!parts.visible&&!p.actor.activityProp.visible)
       continue
     }
     counted++
     assert.equal(parts.count,6)
     for(let i=0;i<5;i++){
       parts.getMatrixAt(i,m)
       for(let j=-5;j<=5;j++){
         v.set(0,j/5,0).applyMatrix4(m)
         if(island.zone(v.x,v.z)==='pier')clearance=Math.min(clearance,v.y-island.height(v.x,v.z))
       }
     }
     parts.getMatrixAt(5,m);v.setFromMatrixPosition(m)
     assert.equal(island.zone(v.x,v.z),'sea')
   }
   assert.ok(counted>360&&p.activity==='fish')
   console.log('pier line minimum clearance',point.x,Number.isFinite(clearance)?clearance.toFixed(3):'tip beyond deck',counted)
   assert.ok(clearance>.15)
 }
})
test('real beach guests get up, walk to the umbrellas in rain and lie back on the correct towels',async()=>{
 const {island}=await import('./island.js')
 const {extras}=await import('./islandLife.js')
 const sky={hour:11,rain:0},state={player:{x:-52,z:1095},climate:{sky}}
 for(const site of extras.filter(q=>q.activity==='sun')){
   const p=person(1,site.x,site.z,'local')
   Object.assign(p,{islander:true,point:site,angle:-site.a,home:{...site,angle:-site.a}})
   let maxStep=0,travel=0
   for(let i=0;i<360;i++){
     const x=p.x,z=p.z
     sky.rain=i>=20&&i<170?.7:0
     advanceCrowd([p],[],1/60,i/60,state,island.wall,clear)
     const delta=Math.hypot(p.x-x,p.z-z)
     travel+=delta;maxStep=Math.max(maxStep,delta)
     if(p.recline>0)assert.ok(delta<.0001,'no sliding while lying down')
     assert.ok(!island.wall(p.x,p.z,.23))
     if(i===16||i===350)assert.ok(p.recline===1&&p.activity==='sun')
     if(i===166)assert.ok(p.recline===0&&Math.hypot(p.x-site.shelter.x,p.z-site.shelter.z)<.1)
   }
   assert.ok(maxStep<=1.59/60&&travel>3.4)
 }
})
test('photographer points the lens towards the performer and lowers the phone before the break',async()=>{
 const {extras,phoneLift}=await import('./islandLife.js')
 const dancer=extras.find(q=>q.activity==='dance')
 const point=extras.find(q=>q.activity==='photo'&&q.x===6)
 const p=person(0,point.x,point.z,'local')
 Object.assign(p,{islander:true,point,angle:-point.a,home:{...point,angle:-point.a}})
 const state={player:{x:0,z:1091},climate:{sky:{hour:16,rain:0}}}
 const hand=()=>p.actor.grip.getWorldPosition(new T.Vector3())
 let high=0
 for(let j=0;j<270;j++){
   const t=j/60
   advanceCrowd([p],[],1/60,t,state,free,clear)
   if(j===160){
     const target=Math.atan2(p.x-dancer.x,p.z-dancer.z)
     assert.ok(Math.abs(p.angle-target)<.11)
     assert.ok(p.actor.activityProp.visible&&phoneLift(p,t)===1)
     high=hand().y
   }
   if(j===256)assert.ok(high-hand().y>.28)
 }
 assert.equal(p.activity,null)
 assert.equal(p.actor.activityProp.visible,false)
})
