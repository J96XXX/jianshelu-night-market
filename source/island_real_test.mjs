import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Vector3,Frustum,Matrix4,PerspectiveCamera} from 'three'
import {data,island,stores,bridgeX,islandZ} from './island.js'
import {K} from './islandArchitecture.js'
import {islandCamera,islandDemoKey} from './islandCameras.js'
import {coastalPalms,duneSites} from './islandLandscape.js'
import {coastProfile} from './islandCoast.js'
import {streetSpill} from './islandLightMap.js'
import {createIslandView} from './islandView.js'
import {buildTile,plant} from './islandTiles.js'
import {signs} from './islandSigns.js'
const ids=data.buildings.map((_,i)=>i)
function tile(name,dunes=[]){
 const t=buildTile(data,{name,ids,dunes})
 for(const m of [t.surface,t.light])if(m){
   assert.ok(m.position.every(Number.isFinite)&&m.normal.every(Number.isFinite)&&m.color.every(Number.isFinite),name)
   assert.ok(m.index.every(i=>i*3<m.position.length))
   if(m.finish){
     assert.equal(m.finish.length,m.position.length)
     assert.ok(m.finish.every(Number.isFinite))
   }
 }
 for(const b of [t.boxes,t.bulbs]){
   assert.equal(b.count*16,b.matrix.length)
   assert.equal(b.count*3,b.color.length)
   assert.ok(b.matrix.every(Number.isFinite)&&b.color.every(Number.isFinite))
   const center=new Vector3(...b.center),m=new Matrix4()
   for(let i=0;i<b.count;i++){
     m.fromArray(b.matrix,i*16)
     for(const a of [-.5,.5])for(const z of [-.5,.5])for(const y of [-.5,.5]){
       const d=new Vector3(a,y,z).applyMatrix4(m).distanceTo(center)
       assert.ok(d<=b.radius+.0001)
     }
   }
 }
 return t
}
function kinds(t,...expected){
 const codes=new Set(t.surface.finish.filter((_,i)=>i%3===0))
 for(const k of expected)assert.ok(codes.has(k),'missing '+Object.keys(K).find(s=>K[s]===k))
}
test('bare and named island hooks, clear first person views and unchanged town landing',()=>{
 for(const key of ['street','facade','beach','1','night','town','shop','arrival','pier','bridge']){
   const q=islandCamera(key)
   assert.ok(!island.wall(q.x,q.z,.25),key)
   assert.ok(Number.isFinite(island.height(q.x,q.z)),key)
 }
 assert.equal(islandDemoKey(new URLSearchParams('?islandtest')),'street')
 assert.equal(islandDemoKey(new URLSearchParams('?tvtest=1')),null)
 assert.deepEqual(islandCamera('1'),islandCamera('night'))
 assert.deepEqual(islandCamera('unknown'),islandCamera('town'))
 assert.equal(islandCamera('shop').building,15)
})
test('shop signs, openings, facade layers, sloped roofs and bounded instance transforms',()=>{
 const base=tile('block-test'),trim=tile('facade-test')
 kinds(base,K.window,K.display,K.brick,K.siding,K.door,K.tin)
 kinds(trim,K.blind,K.cloth,K.stone,K.wood,K.leaf,K.walk)
 assert.equal(trim.labels.length,58)
 assert.equal(trim.bulbs.count,116)
 assert.deepEqual(trim.labels.map(t=>t[0]).sort(),stores.map(s=>s.type).sort())
 for(const [,a,b,c] of trim.labels){
   assert.ok(Math.hypot(a[0]-b[0],a[2]-b[2])>3)
   assert.ok(c[1]-b[1]>.85)
 }
})
test('pavement, gutters, road paint, bridge deck and four independently culled marinas',()=>{
 kinds(tile('ground'),K.walk,K.sand,K.grass,K.grate,K.stripe,K.road,K.stone)
 const b=tile('bridge-160')
 kinds(b,K.road,K.walk,K.stripe,K.metal)
 assert.ok(b.bulbs.count>=6)
 const zones=[tile('waterfront'),...data.piers.map((_,i)=>tile('marina-'+i))]
 for(const z of zones.slice(1))assert.ok(z.boxes.count>100)
 const labels=zones.flatMap(z=>z.labels)
 assert.ok(labels.some(l=>l[0]==='Duval Street'))
 assert.equal(labels.length%2,0)
 const painted=[]
 const ctx=new Proxy({fillText:t=>painted.push(t)},{get:(o,k)=>o[k]??(()=>{})})
 globalThis.document={createElement:()=>({getContext:()=>ctx})}
 try{
   const atlas=signs(),mesh=atlas.make(labels)
   assert.equal(mesh.geometry.index.count,labels.length*6)
   assert.ok(mesh.geometry.attributes.uv.array.every(v=>v>0&&v<1))
   assert.ok(painted.includes('海湾鲜烤')&&painted.includes('Duval Street'))
   atlas.dispose()
 }finally{delete globalThis.document}
})
test('radial shallows follow every polygon edge and interpolate continuously across north',()=>{
 const {data:bytes,width:n}=coastProfile().image
 function sample(i){const j=((i+n)%n)*2;return (bytes[j]*256+bytes[j+1])/128}
 let peak=0
 for(const [i,[x,z]] of data.shore.entries()){
   const [u,v]=data.shore[(i+1)%data.shore.length]
   for(const t of [0,.15,.35,.5,.85]){
     const a=x+(u-x)*t,b=z+(v-z)*t
     const s=Math.atan2(b,a)/(2*Math.PI)*n-.5,j=Math.floor(s)
     const r=sample(j)*(1-s+j)+sample(j+1)*(s-j)
     peak=Math.max(peak,Math.abs(r-Math.hypot(a,b)))
   }
 }
 console.log('shore profile max error',peak.toFixed(3),'m')
 assert.ok(peak<.45)
})
test('rooted coastal understory, deterministic geometry and night spill at actual shops',()=>{
 const sites=duneSites(data),palms=coastalPalms(data)
 assert.deepEqual(sites,duneSites(data))
 assert.ok(sites.length>=65&&palms.length>=90)
 for(const [x,z,h] of palms)assert.ok(data.palms.some(([u,v,k])=>u===x&&v===z&&k>h))
 for(const [x,z] of sites)assert.equal(island.zone(x+bridgeX,z+islandZ),'land')
 const t=buildTile(data,{name:'facade-a',ids:[],dunes:sites})
 kinds(t,K.leaf)
 assert.ok(plant(0).index.count>plant(2).index.count*2)
 assert.ok(plant(0).index.count<=1800)
 const tex=streetSpill(),pixels=tex.image.data
 for(const q of stores){
   const x=Math.floor((q.x-bridgeX)/2+128),z=Math.floor((q.z-islandZ)/2+128)
   assert.ok(pixels[z*256+x]>190)
 }
 tex.dispose()
})
test('compact street camera sees signs, shadows and window geometry with bounded scene batches',()=>{
 const scene=new Scene(),uniforms={lampLevel:{value:0}}
 const view=createIslandView({scene,uniforms,compact:true})
 const q=islandCamera('street')
 const cam=new PerspectiveCamera(62,16/9,.06,220)
 cam.position.set(q.x,3.46,q.z);cam.rotation.set(-q.pitch,-q.a,0,'YXZ');cam.updateMatrixWorld()
 const f=new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
 let ready=false
 for(let j=0;j<100;j++){
   ready=view.update(q,q)
   assert.ok(view.stats.built<=1)
 }
 assert.ok(ready)
 scene.updateMatrixWorld(true)
 let calls=0,triangles=0,casters=0,glass=0,plants=0
 scene.traverseVisible(o=>{
   if(!o.isMesh||!f.intersectsObject(o))return
   calls++;triangles+=o.geometry.index.count/3*(o.isInstancedMesh?o.count:1)
   if(o.castShadow)casters++
   if(o.userData.plant!=null)plants++
   if(o.geometry.attributes.finish?.array.some((x,i)=>!(i%3)&&x===K.display))glass++
 })
 console.log('compact street at 1083',JSON.stringify({calls,triangles,casters,glass,plants}))
 assert.ok(casters&&glass&&plants)
 assert.ok(calls<55&&triangles<115000)
 view.dispose();assert.equal(scene.children.length,0)
})

import {conchPlan} from './conchHouse.js'
import {pastime,activityPoints,extras,lifeProps} from './islandLife.js'
import {Group} from 'three'
import {van} from './islandBeach.js'
test('Conch House respects recorded levels, profiles and Duval gallery setbacks',()=>{
 const plans=data.buildings.map((b,i)=>conchPlan(data,b,i))
 assert.ok(plans.every((p,i)=>p.h===data.buildings[i].h&&p.depth>0&&p.depth<2.3))
 assert.ok(plans.filter(p=>p.duval).length>=4)
 assert.ok(plans.filter(p=>p.fence).length>180)
 assert.ok(plans.every((p,i)=>data.buildings[i].shop?p.deck===0:p.deck>.4))
 assert.ok(data.buildings.filter(b=>b.heightFrom).length===3)
})
test('existing and optional roles clear collision, react to approach, weather and interrupted gestures',()=>{
 assert.equal(activityPoints.length,52)
 for(const q of activityPoints)assert.ok(!island.wall(q.x,q.z,.25))
 const sky={hour:11,rain:0},state={climate:{sky}}
 for(const point of extras){
   const p={...point,point,home:point,islander:true,i:0}
   assert.equal(pastime(p,state,1,5,0),point.activity)
   if(point.activity==='queue')assert.equal(pastime(p,state,10,5,0),'drink')
   for(const key of ['stun','focus','anger','social','talking','down','reaction','fear','offDuty']){
     assert.equal(pastime({...p,[key]:true},state,1,5,0),null)
   }
   assert.equal(pastime(p,state,1,1,0),null)
   sky.rain=.6;assert.equal(pastime(p,state,1,5,0),null);sky.rain=0
 }
 const actor={grip:new Group()}
 for(const key of ['fish','drink','photo']){
   lifeProps(actor,key);assert.equal(actor.grip.children.length,1)
   assert.ok(actor.activityProp.visible)
   lifeProps(actor,null);assert.ok(!actor.activityProp.visible)
 }
 assert.ok(island.wall(bridgeX+van.x,islandZ+van.z,.1))
 assert.ok(!island.wall(bridgeX+van.x,islandZ+van.z,.1,8))
 const q=islandCamera('life')
 assert.ok(!island.wall(q.x,q.z,.36))
})

import {beachRegions,beachZone,towels,beachBounds} from './islandBeach.js'
test('four shore packets each contain exactly their own fabric and resin, no duplication in marina batches',()=>{
 const regions=beachRegions(data)
 assert.equal(regions.length,4)
 let boards=0,shades=0
 for(let i=0;i<regions.length;i++){
   const [x,z,u,v]=regions[i]
   const {surface,boxes}=tile('beach-'+i)
   const labels=surface.finish.filter((_,j)=>j%3===0)
   const local=data.umbrellas.filter(([a,b])=>beachZone(a,b)===i)
   const boardCount=data.umbrellas.filter(([a,b],j)=>j%2===0&&beachZone(a,b)===i).length
   assert.equal(labels.filter(k=>k===K.valance).length,local.length*10*5)
   assert.equal(labels.filter(k=>k===K.resin).length,boardCount*12*4*4)
   assert.ok(boxes.count>=local.length*4)
   for(let j=0;j<surface.position.length;j+=3){
     assert.ok(surface.position[j]>=x&&surface.position[j]<=u&&surface.position[j+2]>=z&&surface.position[j+2]<=v)
   }
   boards+=boardCount;shades+=local.length
 }
 assert.equal(shades,29)
 assert.equal(boards,15)
 assert.equal(beachBounds(data).filter(b=>b[5]==='lounger').length,shades*2)
 for(const name of ['waterfront','marina-0','marina-1','marina-2','marina-3']){
   const s=tile(name).surface.finish
   assert.ok(!s.some((v,i)=>i%3===0&&(v===K.valance||v===K.resin)))
 }
 for(const [x,z] of towels)assert.ok(extras.some(p=>p.activity==='sun'&&p.x===x+bridgeX&&p.z===z+islandZ))
})
test('beach packet visibility, repeated vegetation swaps and clearing on a return flight',()=>{
 const scene=new Scene(),view=createIslandView({scene,uniforms:{lampLevel:{value:0}},compact:true})
 const q=islandCamera('walk'),root=view.root
 const settle=p=>{for(let i=0;i<105;i++){view.update(p,p);assert.ok(view.stats.built<=1)}}
 settle(q)
 assert.ok(root.getObjectByName('beach-1')?.visible)
 assert.ok(!root.getObjectByName('beach-2')?.visible)
 // Find a resident plant whose geometry actually changes in both directions.
 const plantMeshes=[]
 root.traverse(o=>{if(o.userData.plant!=null)plantMeshes.push(o)})
 const old=plantMeshes.map(o=>[o.geometry,o.boundingSphere])
 const next={x:q.x+72,z:q.z}
 view.update(next,next)
 const j=plantMeshes.findIndex((o,i)=>o.geometry!==old[i][0]&&o.parent?.parent===root)
 assert.ok(j>=0)
 const obj=plantMeshes[j],changed=obj.boundingSphere
 assert.ok(changed&&changed!==old[j][1])
 view.update(q,q)
 assert.equal(obj.boundingSphere,old[j][1])
 view.update(next,next)
 assert.equal(obj.boundingSphere,changed)
 settle({x:176.5,z:76})
 assert.ok(root.children.every(c=>c.name.startsWith('bridge-')))
 view.dispose()
 assert.equal(scene.children.length,0)
})
