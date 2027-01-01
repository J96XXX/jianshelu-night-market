import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {face} from './hillSteps.js'
import {makeHouses,removeOldHouses,packPort,houseAtlas} from './hillHouses.js'
import {MAT} from './surfaceMaps.js'

const {terrain,boxes,cylinders}=JSON.parse(readFileSync('../resources/port/collision.json'))
const samples=[]
for(let i=0;i<terrain.length;i+=3){
 const x=Math.round((terrain[i]+70)/2.5),z=Math.round((terrain[i+2]+70)/2.5)
 samples[x+z*57]=Math.round(1000*terrain[i+1])
}
const labels=[]
const ctx={fillText:(...args)=>labels.push(args),fillRect(){}}
globalThis.document={getElementById:()=>({textContent:JSON.stringify({boxes,cylinders,samples}),remove(){}}),
 createElement:()=>({getContext:()=>ctx})}
const {hillside,portWall,portHeight,offsetX:X,offsetZ:Z,sheds}=await import('./portGround.js')
const {mergeHarbor,portMaterial}=await import('./harbor.js')
const {wayfinding}=await import('./wayfinding.js')
const {makeCoast}=await import('./coast.js')
const {furnish,clearApproach,openDoors}=await import('./warehouses.js')
const mat=portMaterial({},new T.Texture(),houseAtlas())
const group=new T.Group()
const update=makeHouses(group,hillside,mat)
const base=group.children.at(-1)
const near=(a,b)=>assert.ok(Math.abs(a-b)<.002,a+' != '+b)
const hit=(b,u,v,r=.24,h)=>{const [x,z]=b.at(u,v);return portWall(x+X,z+Z,r,h)}
const ground=(b,u,v)=>{const [x,z]=b.at(u,v);return portHeight(x+X,z+Z)}
const ray=(b,u,v)=>{
 const [x,z]=b.at(u,v)
 const r=new T.Raycaster(new T.Vector3(x,b.y+.32,z),new T.Vector3(0,-1,0))
 return r.intersectObject(base)[0]?.point.y
}

test('replace only village triangles, leaving the ground, foliage and rest of the port intact',async()=>{
 const bin=readFileSync('../resources/port/harbor.glb')
 const glb=await new GLTFLoader().parseAsync(bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.length),'')
 const g=mergeHarbor(glb.scene),cut=g.userData.structureCount
 const index=g.index.array.slice()
 const p=g.attributes.position
 let removed=0
 for(let i=0;i<cut;i+=3)if(p.getZ(index[i])< -33){
   for(let j=i;j<i+3;j++){
     const x=p.getX(index[j]),z=p.getZ(index[j])
     assert.ok(hillside.some(b=>{
       const u=(x-b.x)*b.c-(z-b.z)*b.s,v=(x-b.x)*b.s+(z-b.z)*b.c
       return Math.abs(u)<b.half+.64&&Math.abs(v)<b.d/2+1.06
     }))
   }
   removed+=3
 }
 removeOldHouses(g)
 assert.equal(cut-g.userData.structureCount,removed)
 assert.deepEqual(g.index.array.slice(g.userData.structureCount),index.slice(cut))
 assert.equal(removed/3,5026)
 assert.ok(base.geometry.index.count<removed)
})

test('all 16 addresses have finite indexed geometry, material channels and normals',()=>{
 assert.equal(hillside.length,16)
 assert.equal(group.children.length,17)
 const ids=new Set(group.children.flatMap(m=>Array.from(m.geometry.attributes.surfaceId.array)))
 for(const key of ['wood','metal','glass','concrete','stucco','brick','roof'])assert.ok(ids.has(MAT[key]))
 for(const mesh of group.children){
   const g=mesh.geometry,n=g.attributes.normal
   assert.equal(mesh.material,mat)
   assert.ok(g.index.array.every(i=>i<n.count))
   for(const a of Object.values(g.attributes)){
     assert.equal(a.count,n.count)
     assert.ok(a.array.every(Number.isFinite))
   }
   for(let i=0;i<n.count;i++)near(Math.hypot(n.getX(i),n.getY(i),n.getZ(i)),1)
 }
 assert.equal(labels.length,32)
 assert.equal(new Set(labels.map(([v])=>v)).size,17)
 for(const kind of [-5,-4,-3,-2])assert.ok(base.geometry.attributes.surface.array.includes(kind))
 assert.ok(group.children.slice(0,16).every(m=>m.geometry.attributes.surface.array.includes(-1)))
})

test('each tread supports feet at rendered height and connects to the door and hillside',()=>{
 let total=0
 for(const b of hillside){
   assert.ok(b.run>=.25&&b.rise<=.2)
   let prev=b.bottom+.012
   for(let i=0;i<b.steps;i++){
     const u=b.start+(i+.5)*b.run
     const expected=b.bottom+(i+1)*b.rise
     near(ray(b,u,.84),expected)
     const actual=ground(b,u,.84)
     near(actual,expected+.012)
     near(actual-prev,b.rise)
     prev=actual;total++
   }
   for(let u=b.start-1.1;u<b.half-.75;u+=.05){
     assert.ok(!hit(b,u,.84),'blocked '+b.id+' at '+u)
     assert.ok(!hit(b,u,.84,.12,ground(b,u,.84)+1.52))
   }
   near(ray(b,b.half-.82,.84),b.y)
   near(ground(b,b.half-.82,.84),b.y+.012)
   for(let v=.84;v<3.32;v+=.06)assert.ok(!hit(b,b.start-.55,v),'path '+b.id+' at '+v)
 }
 console.log('Treads checked',total)
})

test('balustrades, planters, house body and vehicle clearance agree with the approach',()=>{
 for(const b of hillside){
   assert.ok(hit(b,b.end,face-.04))
   assert.ok(hit(b,0,-.42))
   assert.ok(hit(b,b.end,.84,.71))
   assert.ok(hit(b,b.half-.04,.67))
   if(b.garden)assert.ok(hit(b,.5,face+.51))
   assert.ok(hit(b,b.end,.84,.1,b.y-.05))
   assert.ok(!hit(b,b.end,.84,.1,b.y+1.3))
 }
 assert.ok(!portWall(X-41,Z-32))
})

test('three distance bands with hysteresis and shorter compact range, one far draw',()=>{
 const b=hillside[0],mesh=group.children[0]
 const move=(r,low=false)=>update(b.x,b.z+r,low)
 const visits=[]
 for(const r of [0,18,20,36,40,42,39,37,17.5,16]){
   move(r)
   visits.push(mesh.visible?mesh.geometry.drawRange.count===mesh.geometry.index.count?2:1:0)
 }
 assert.deepEqual(visits,[2,2,1,1,1,0,0,1,1,2])
 move(15,true);assert.ok(mesh.geometry.drawRange.count<mesh.geometry.index.count)
 move(30,true);assert.ok(!mesh.visible)
 update(0,22,false)
 assert.deepEqual(group.children.filter(m=>m.visible),[base])
 const bytes=group.children.reduce((n,m)=>n+[m.geometry.index,...Object.values(m.geometry.attributes)].reduce((k,a)=>k+a.array.byteLength,0),0)
 console.log('Far triangles',base.geometry.index.count/3,'geometry bytes',bytes)
 assert.ok(bytes<5*1024**2)
})

test('wayfinding signs face the approach and the four commercial warehouses only, with changing light levels',()=>{
 const group=new T.Group()
 const level=wayfinding(group),mesh=group.children[0],n=mesh.geometry.attributes.normal
 assert.equal(n.count,4*(4+(sheds.length-1)*2))
 const pAttr=mesh.geometry.attributes.position
 for(let i=16;i<n.count;i++)assert.ok(Math.abs(pAttr.getX(i)-sheds[4].x)>7)
 for(let i=0;i<4;i++)near(n.getX(i*4),i%2?1:-1)
 for(let i=4;i<n.count/4;i++)near(n.getZ(i*4),i%2?1:-1)
 level(0);near(mesh.material.color.r,.9)
 level(1);near(mesh.material.color.r,.62)
 const set=furnish(group),lights=group.children.at(-1)
 const p={x:X+sheds[0].x,z:Z+sheds[0].z}
 set(p,0);const day=lights.material.color.r
 set(p,1);assert.ok(lights.material.color.r>day)
 assert.ok(group.children[1].visible)
})

test('coast undergrowth is a single near-only opaque batch with a continuous roadside',()=>{
 const scene=new T.Scene(),update=makeCoast(scene)
 const m=scene.getObjectByName('林下蕨叶与潮线')
 assert.ok(m&&m.isMesh&&!m.material.transparent)
 const p=m.geometry.attributes.position
 for(let i=0;i<p.count;i++)assert.ok(p.getZ(i)<71||p.getZ(i)>80)
 update({x:41,z:71});assert.ok(m.visible)
 update({x:0,z:3});assert.ok(!m.visible)
})


test('compaction preserves the indexed values of every channel, including warehouse cuts and the hull',async()=>{
 const bin=readFileSync('../resources/port/harbor.glb')
 const {scene}=await new GLTFLoader().parseAsync(bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.length),'')
 clearApproach(scene)
 const src=removeOldHouses(mergeHarbor(scene)),packed=packPort(src.clone())
 packed.userData={...src.userData}
 const unused=src.attributes.position.count-packed.attributes.position.count
 assert.equal(unused,14888+8982) // original village plus cleared apron
 assert.equal(new Set(packed.index.array).size,packed.attributes.position.count)
 const bytes=g=>[g.index,...Object.values(g.attributes)].reduce((n,a)=>n+a.array.byteLength,0)
 openDoors(src);openDoors(packed)
 assert.equal(packed.userData.structureCount,src.userData.structureCount)
 assert.equal(packed.index.count,src.index.count)
 for(const [name,a] of Object.entries(src.attributes)){
   const b=packed.attributes[name]
   assert.equal(b.itemSize,a.itemSize)
   assert.equal(b.normalized,a.normalized)
   for(let i=0;i<packed.index.count;i++){
     const j=src.index.array[i]*a.itemSize,k=packed.index.array[i]*b.itemSize
     for(let c=0;c<a.itemSize;c++)assert.equal(a.array[j+c],b.array[k+c])
   }
 }
 console.log('Harbour GL buffers before/after',bytes(src),bytes(packed))
 const stride=Object.values(src.attributes).reduce((n,a)=>n+a.itemSize*a.array.BYTES_PER_ELEMENT,0)
 assert.equal(bytes(src)-bytes(packed),unused*stride)
})

test('both edges of every tread clear terrain and join the actual triangular approach within gait tolerance',()=>{
 let peak=0
 for(const b of hillside){
   update(b.x,b.z,false)
   const detail=group.children[b.id]
   for(const v of [.41,.62,.84,1.03,1.18]){
     for(let i=0;i<b.steps;i++){
       const u=b.start+(i+.5)*b.run,Y=b.bottom+(i+1)*b.rise
       near(ray(b,u,v),Y)
       near(ground(b,u,v),Y+.012)
       assert.ok(b.grade(u,v)<Y)
     }
     for(let u=b.start-1.1;u<=b.end+.05;u+=.023){
       const here=ground(b,u,v)
       for(const [du,dv] of [[.04,0],[0,.04],[.028,.028],[-.028,.028]]){
         const delta=Math.abs(here-ground(b,u+du,v+dv))
         peak=Math.max(peak,delta)
         assert.ok(delta<.19,'height jump '+delta+' at '+b.id+' '+u+' '+v)
       }
     }
   }
   for(let k=0;k<4;k++)for(let j=0;j<b.rows;j++){
     for(const side of [.26,.77]){
       const u=b.start+(k-4+side)*.3,v=face+(j-4+side)*(j<4?.35:.33)
       const [x,z]=b.at(u,v),h=ground(b,u,v)-.012
       const r=new T.Raycaster(new T.Vector3(x,h+.1,z),new T.Vector3(0,-1,0),0,.15)
       near(r.intersectObject(detail)[0]?.point.y,h)
       assert.ok(h>b.grade(u,v))
     }
   }
 }
 console.log('Worst sampled 4cm change (m)',peak)
})

test('end rails, planters, overhanging clay roof, lantern and canopy stop the correct probes',()=>{
 for(const b of hillside){
   const door=b.half-.82
   assert.ok(hit(b,b.start+.03,face))
   assert.ok(hit(b,b.half-.34,1.2))
   assert.ok(!hit(b,door,.84))
   for(const [u,v,dY] of [[0,-b.d/2,b.ridge-.4],[b.half+.29,-b.d/2,b.h-.08],
       [door,.716,2.175],[door+.6,.85,2.39],[b.half-.34,1.2,.38]]){
     assert.ok(hit(b,u,v,.115,b.y+dY),'camera in geometry at '+b.id+' '+[u,v,dY])
   }
   assert.ok(!hit(b,door,.716,.115,b.y+1.63))
   assert.ok(!hit(b,door,.716,.115,b.y+2.65))
 }
})

test('packed housing keeps address UVs readable for both handednesses and reduces storage',()=>{
 const bytes=m=>[m.geometry.index,...Object.values(m.geometry.attributes)].reduce((v,a)=>v+a.array.byteLength,0)
 assert.ok(group.children.reduce((n,m)=>n+bytes(m),0)<2400000)
 for(const b of hillside){
   const {uv,position:p,surface}=group.children[b.id].geometry.attributes
   const i=surface.array.indexOf(-4)
   assert.ok(i>=0)
   assert.equal(Math.floor(uv.getX(i)*4)+Math.floor(uv.getY(i)*8)*4,b.id)
   assert.ok(uv.getY(i)>uv.getY(i+2))
   assert.ok((uv.getX(i+1)-uv.getX(i))*(p.getX(i+1)-p.getX(i))>0)
 }
})

test('coast direction plates sit on real backs, clear the vehicle corridor and stay outside the warehouse opening',()=>{
 const scene=new T.Scene(),group=new T.Group()
 makeCoast(scene)({x:60,z:72})
 wayfinding(group)
 const p=group.children[0].geometry.attributes.position
 const props=scene.children[0].children[1]
 for(let j=0;j<4;j++){
   const i=j*4
   const centre=new T.Vector3().fromBufferAttribute(p,i).lerp(new T.Vector3().fromBufferAttribute(p,i+3),.5)
   centre.add(new T.Vector3(X,0,Z))
   const ray=new T.Raycaster(centre,new T.Vector3(j%2?-1:1,0,0),0,.021)
   near(ray.intersectObject(props)[0]?.distance,.01)
   assert.ok(centre.y-1.9>.266+2.6)
 }
 for(let j=16;j<p.count;j++)assert.ok(p.getY(j)>4.2)
})

test('north slope height samples match all 1,792 GLB terrain triangles and paving stays above them',async()=>{
 const {terrainSurface}=await import('./portSurface.js')
 const groundY=terrainSurface(samples)
 const bin=readFileSync('../resources/port/harbor.glb')
 const {scene}=await new GLTFLoader().parseAsync(bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.length),'')
 const g=mergeHarbor(scene),positions=g.attributes.position
 let count=0,error=0,minimum=Infinity
 const a=new T.Vector3(),v=new T.Vector3()
 for(let j=0;j<g.index.count;j+=3){
   if(g.attributes.surface.getX(g.index.getX(j))!==1)continue
   a.set(0,0,0)
   for(let k=0;k<3;k++)a.add(v.fromBufferAttribute(positions,g.index.getX(j+k)))
   a.divideScalar(3)
   if(a.z>=-30)continue
   count++
   error=Math.max(error,Math.abs(a.y-groundY(a.x,a.z)))
 }
 assert.equal(count,1792)
 assert.ok(error<.00051,'mesh disagreement '+error)
 for(const b of hillside){
   for(let j=0;j<b.rows;j++)for(let k=0;k<(j<4?4:8);k++){
     const p=b.path[j*9+k]
     for(let i=0;i<10;i++)for(let n=0;n<10;n++){
       const u=p[0]+.03*(i+.5),v=p[2]+(j<4?.035:.033)*(n+.5)
       const floor=ground(b,u,v)-.012
       minimum=Math.min(minimum,floor-b.grade(u,v))
       if(i===4&&n===4)assert.ok(hit(b,u,v,.115,floor-.012),'camera crossed paving '+b.id)
     }
   }
 }
 console.log('North terrain error and minimum stone clearance (m)',error,minimum)
 assert.ok(minimum>.004)
})
