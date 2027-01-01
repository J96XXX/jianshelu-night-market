import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {cityArchive} from './cityArchive.mjs'
import * as T from 'three'
import {cooker,stallLight,stovePulse,footTraffic,streetPace,counterSlot} from './marketRhythm.js'
import {heatSources,streetSteam,curlMap} from './streetHeat.js'
import {servingSet,serveCarts} from './servingTray.js'
import {cartFittings} from './stallDetails.js'
globalThis.document={getElementById:()=>({textContent:fs.readFileSync('../resources/port/collision.json','utf8'),remove(){}})}
const {makeStreetChunks}=await import('./city.js')
const {localActors}=await import('./audioScene.js')
const {meta,read}=await cityArchive()
const chunks=makeStreetChunks(new T.Scene(),meta.chunks,read,meta.textures)
const rows=cartFittings(chunks,meta.stalls)
const uniforms=()=>({surfaceDetail:{value:1},night:{value:1},rain:{value:0}})

test('one heat classification for all 75 carts and the original service sounds',()=>{
 assert.equal(rows.length,75)
 assert.deepEqual(['grill','wok','broth','cleaver',undefined].map(k=>rows.filter(s=>cooker(s.name)===k).length),[15,20,6,4,30])
 assert.equal(new Set(['grill','broth','wok',undefined].map(stallLight)).size,4)
 for(const s of rows.filter(s=>/凉面|冰粉|凉皮|面包|水果|瓜|凉拌|钵钵鸡/.test(s.name)))assert.equal(cooker(s.name),undefined,s.name)
 assert.equal(cooker('烤鸭'),'cleaver')
 assert.equal(cooker('烤冷面'),'wok')
 assert.equal(cooker('卤串 一元一串'),'broth')
})
test('heat originates inside the correct cart footprint, above the broth surface',()=>{
 const vents=heatSources(rows)
 assert.equal(vents.length,41)
 for(const v of vents){
   const s=rows.find(r=>r.z===v.z)
   assert.ok(Math.abs(v.x-s.x)<.2&&Math.abs(v.depth-s.z)<.68,s.name)
   if(v.kind==='broth')assert.ok(v.y>1.364&&v.y<1.4)
   if(s.plate)assert.ok(v.y>s.plate.y)
   assert.equal(v.kind,cooker(s.name))
 }
})
test('cold and closed sites do not emit even when visited backwards or after midnight',()=>{
 const s=new T.Scene(),u=uniforms()
 const step=streetSteam(s,[{x:-3,z:0,name:'烤串'},{x:3,z:1,name:'鸡蛋饼'},{x:-3,z:4,name:'冰粉'}],u)
 const mesh=s.children[0]
 for(const [h,n] of [[3,0],[8,6],[17,12],[23,6],[1.99,6],[2,0],[19.9,12]]){
   step(.11,0,h)
   assert.equal(mesh.count,n)
   assert.equal(mesh.visible,!!n)
 }
 step(1,0,20,25);assert.ok(!mesh.visible)
 assert.ok(!mesh.material.depthWrite&&!mesh.castShadow&&mesh.userData.skipReflection)
})
test('fixed heat pool, active instance range, finite phases and less work on compact devices',()=>{
 const s=new T.Scene(),u=uniforms(),step=streetSteam(s,rows,u),m=s.children[0]
 assert.equal(s.children.length,1)
 assert.equal(m.instanceMatrix.count,72)
 const buf=m.instanceMatrix.array
 for(const fine of [1,0]){
   u.surfaceDetail.value=fine
   let peak=0,peakTrays=0,seen=0
   const detail=new T.Scene(),tray=serveCarts(detail,rows),batch=detail.children[0]
   for(let z=-200;z<70;z+=.41){
     step(111+z*.6,z,20)
     tray(0,z,fine)
     peak=Math.max(peak,m.count)
     peakTrays=Math.max(peakTrays,batch.count)
     assert.equal(m.count%(fine?6:3),0)
     assert.equal(m.instanceMatrix.array,buf)
     if(m.visible)assert.deepEqual(m.instanceMatrix.updateRanges,[{start:0,count:m.count*16}])
     for(let i=0;i<m.count;i++){
       const off=i*16
       assert.ok(buf[off+9]>=0&&buf[off+9]<1)
       if(buf[off+10]<0)seen++
     }
   }
   assert.ok(seen&&buf.every(Number.isFinite))
   assert.ok(peak>0&&peak<=(fine?72:24))
   assert.ok(peakTrays>0&&peakTrays<=(fine?8:5))
   console.log({fine,peak,peakTrays,triangles:batch.geometry.index.count/3})
 }
})
test('equal seeds, no flat vapour, shared flare and sizzle envelope, rain damps coals',()=>{
 const a=curlMap(),b=curlMap()
 assert.equal(a.image.data.byteLength,16384)
 assert.deepEqual(a.image.data,b.image.data)
 assert.ok(new Set(a.image.data).size>160)
 const scene=new T.Scene(),u=uniforms(),step=streetSteam(scene,[{x:3,z:0,name:'烧烤'}],u)
 const v=scene.children[0].instanceMatrix.array
 const fire=5*16
 const opacity=(t,rain)=>{u.rain.value=rain;step(t,0,20);return v[fire+9]}
 const at=.066/.197
 assert.ok(opacity(at,0)>opacity(0,0)*6)
 assert.ok(opacity(at,1)<opacity(at,0)*.4)
 for(const z of [-186.8,-13,20.9,61.3]){
   let hi=0,lo=1
   for(let j=0;j<220;j++){
     const x=stovePulse(j/20,z)
     hi=Math.max(hi,x);lo=Math.min(lo,x)
     assert.ok(x>=0&&x<=1)
   }
   assert.ok(hi>.99&&lo===0)
 }
})
test('actual countertop alignment, outward cloth normals and one reusable indexed service batch',()=>{
 const g=servingSet()
 assert.ok(g.attributes.normal.getY(3)>.99&&g.attributes.normal.getX(110)<-.97)
 assert.ok(g.index.count/3<1100)
 assert.ok(new Set(g.attributes.color.array).size>100)
 assert.equal(rows.filter(s=>s.plate).length,53)
 for(const row of rows.filter(s=>s.plate)){
   const scene=new T.Scene(),update=serveCarts(scene,[row]),m=scene.children[0]
   update(0,row.z,true)
   const v=m.instanceMatrix.version
   update(0,row.z+.1,true)
   assert.equal(m.instanceMatrix.version,v)
   const pose=new T.Matrix4()
   m.getMatrixAt(0,pose)
   const centre=new T.Vector3().setFromMatrixPosition(pose)
   assert.ok(Math.abs(centre.y-row.top.y)<.001)
   assert.ok(Math.abs(centre.x)<Math.abs(row.x)-.45)
   assert.ok(Math.abs(centre.z-row.z)<row.top.l/2-.23)
   update(27,row.z,true)
   assert.ok(!m.visible&&m.count===0)
 }
})
test('peak traffic, lunch, shelter and two customers choosing the same approach',()=>{
 assert.ok(footTraffic(20)>footTraffic(12)&&footTraffic(12)>footTraffic(14.9))
 assert.ok(footTraffic(20,1)<footTraffic(20)&&footTraffic(2)<footTraffic(17))
 assert.ok(streetPace(1,0,0,1)!==streetPace(1,10,0,1))
 const stall={x:3.2,z:4},p={x:1,z:2},player={x:0,z:-2}
 const a=counterSlot(stall,0,p,player),b=counterSlot(stall,a.slot,p,player)
 assert.ok(Math.abs(a.z-b.z)>1&&a.slot!==b.slot)
 assert.equal(counterSlot(stall,a.slot|b.slot,p,player),undefined)
 assert.equal(counterSlot(stall,0,p,a).slot,b.slot)
 assert.equal(counterSlot(stall,0,p,b).slot,a.slot)
})
test('three heat voices keep the same third source across small listener jitter, release at a real pass or closure',()=>{
 const stalls=[-1,1,-4,4].map(x=>({x,z:0,name:'牛杂粉'}))
 const read=(x,last)=>localActors({stalls},{x,z:0},null,new Map(),.1,false,last).hot
 const a=read(-.1),b=read(.1,a),c=read(.9,b)
 assert.deepEqual(a.map(h=>h.s.x).sort(),b.map(h=>h.s.x).sort())
 assert.ok(c.some(h=>h.s.x===4)&&!c.some(h=>h.s.x===-4))
 stalls[3].closed=true
 assert.ok(!read(.9,c).some(h=>h.s.x===4))
})

test('review | all 53 service sets clear the original 3D condiment dispensers and cooker hardware',()=>{
 const boxes=[],tmp=new T.Vector3()
 for(const row of rows.filter(s=>s.plate)){
   const scene=new T.Scene(),update=serveCarts(scene,[row])
   update(0,row.z,true)
   const shelf=scene.children[0],inverse=new T.Matrix4()
   shelf.getMatrixAt(0,inverse)
   // Check the working volume of the jars, sticks and spoons above the
   // draped cloth. Include every triangle of the original mesh at full LOD.
   boxes.push({row,inverse:inverse.invert(),bounds:new T.Box3(
     new T.Vector3(.01,.011,-.2),new T.Vector3(.15,.31,.225))})
 }
 assert.equal(boxes.length,53)
 const tri=new T.Triangle()
 let probes=0
 for(const c of chunks){
   if(c.kind!=='solid')continue
   const g=c.mesh.geometry,p=g.attributes.position,indices=g.index.array
   for(const {row:r,inverse,bounds} of boxes){
     if(c.box.distanceToPoint(tmp.set(r.x,1,r.z))>1.8)continue
     for(let j=0;j<indices.length;j+=3){
       const a=indices[j]
       if(Math.abs(p.getZ(a)-r.z)>2.5||Math.abs(p.getX(a)-r.x)>2||p.getY(a)>3)continue
       tri.setFromAttributeAndIndices(p,a,indices[j+1],indices[j+2])
       tri.a.applyMatrix4(inverse);tri.b.applyMatrix4(inverse);tri.c.applyMatrix4(inverse)
       probes++
       assert.ok(!bounds.intersectsTriangle(tri),r.name+' surface collision')
     }
   }
 }
 assert.ok(probes>10000)
 console.log('3D cart triangle checks',probes)
})
test('review | all measured light origins follow the two cart designs and stay below the canopy',()=>{
 const signs=rows.filter(r=>r.sign)
 assert.equal(signs.length,7)
 for(const r of rows){
   const lamp=r.lamp,dx=(r.x-lamp.x)*Math.sign(r.x)
   assert.ok(Math.abs(lamp.z-r.z)<.03)
   if(r.strip){
     assert.ok(dx>.375&&dx<.38)
     assert.ok(lamp.y<r.strip.min.y&&lamp.y>r.strip.min.y-.03)
     assert.ok(lamp.y>1.9&&lamp.y<2.4)
   }else assert.ok(dx<-.4&&lamp.y>1.55&&lamp.y<1.9)
 }
 const vents=heatSources(rows)
 assert.ok(vents.every(v=>v.ceiling<2.55&&v.ceiling>v.y+.5))
})
test('review | 507 cart prints, 68 tube pairs and no shop or UV changes after repeated closing and reopening',async()=>{
 const {counterLighting}=await import('./stallLights.js')
 const {trading,hours}=await import('./trading.js')
 const switchAt=counterLighting(chunks,meta.stalls)
 const orig=[]
 for(const {mesh} of chunks){
   const {finish:f,position:p,panelSize,uv}=mesh.geometry.attributes
   if(f)orig.push({f,p,panelSize,rgb:f.array.slice(),uv,tc:uv?.array.slice()})
 }
 switchAt(20)
 assert.ok(orig.every(a=>!a.f.version))
 switchAt(3)
 const touched=orig.filter(a=>a.f.version)
 let panels=0,tubes=0
 const groups=new Map()
 for(const {f,p,panelSize,rgb} of touched){
   for(let i=0;i<f.count;i++){
     const k=i*4
     if(f.array[k]===rgb[k])continue
     const r=rows.find(r=>Math.abs(r.x-p.getX(i))<.95&&Math.abs(r.z-p.getZ(i))<1.64)
     assert.ok(r,'unrelated lighting modified')
     assert.equal(f.array[k+1]+f.array[k+2],0)
     assert.equal(f.array[k+3],rgb[k+3])
     if(panelSize)panels++
     else{
       assert.ok(rgb[k]===250&&rgb[k+1]===243&&rgb[k+2]===231)
       tubes++
     }
     if(!groups.has(r))groups.set(r,[])
     groups.get(r).push([f,k,rgb[k]])
   }
 }
 assert.equal(groups.size,75)
 assert.equal(tubes,68*48)
 assert.equal(panels,507*4)
 const pending=()=>orig.reduce((n,{f})=>n+f.updateRanges.length,0)
 const count=pending()
 for(const h of [6,10,16,22.99,23,1.99,2,19.5,3,19,3,20]){
   switchAt(h)
   for(const [r,items] of groups){
     const open=trading(hours(r.name,true),h)
     for(const [attr,i,v] of items)assert.equal(attr.array[i],open?v:0,r.name)
   }
   assert.equal(pending(),count)
 }
 for(const {f,rgb,uv,tc} of orig){
   assert.deepEqual(f.array,rgb)
   if(uv)assert.deepEqual(uv.array,tc)
 }
})
test('review | counter light halos do not linger after a stall closes',async()=>{
 const {streetHalos}=await import('./streetDecor.js')
 const scene=new T.Scene(),step=streetHalos(scene,[[1,2,0,1,0xff9933,[16,2]],[-1,2,0,1,0xffffff,[6,23]],[0,5,0,2,0xffaaaa]],new T.Texture())
 const m=scene.children[0],c=m.instanceColor,before=c.array.slice()
 step(0,1,0,20)
 assert.deepEqual(c.array,before)
 const version=c.version
 step(0,1,.4,20.3);assert.equal(c.version,version)
 step(0,1,.4,23.1);assert.ok(c.getX(0)>0&&!c.getX(1))
 step(0,1,0,3);assert.ok(!c.getX(0)&&!c.getX(1)&&c.getX(2)>0)
 step(0,1,0,7);assert.ok(!c.getX(0)&&c.getX(1)>0)
 step(0,1,0,20);assert.deepEqual(c.array,before)
})
test('review | tubers give off steam at the baked food, sparks stay on grills, mist fades under the measured lights',()=>{
 const row=rows.find(r=>r.name==='烤红薯')
 const [v]=heatSources([row])
 assert.ok(v.baked&&row.food.some(f=>Math.hypot(f[0]-v.x,f[1]-v.y,f[2]-v.depth)<.045))
 const scene=new T.Scene(),step=streetSteam(scene,[row],uniforms())
 step(2,row.z,20)
 const m=scene.children[0],data=m.instanceMatrix.array
 assert.equal(m.count,6)
 for(let i=0;i<m.count;i++){
   const k=i*16
   assert.ok(data[k+10]>0)
   assert.ok(Math.abs(data[k+1]+data[k+13]-row.ceiling)<.00001)
 }
 assert.match(m.material.fragmentShader,/smoothstep\([^)]*clearance\)/)
})
test('review | full heat pools fade tied farthest plumes and submit far to near',()=>{
 const scene=new T.Scene(),u=uniforms()
 const queue=Array.from({length:9},(_,i)=>({x:i===8?-3:3,z:Math.min(7,i),name:'铁板'}))
 const step=streetSteam(scene,queue,u)
 u.surfaceDetail.value=0
 step(.425,0,19)
 const m=scene.children[0]
 assert.equal(m.count,24)
 for(let i=0;i<3;i++)assert.equal(m.instanceMatrix.array[16*i+9],0)
 assert.ok(m.instanceMatrix.array[23*16+9]>0)
})
test('review | fitting buffers are sized to the busiest block, retain exact poses and stay off across the water',async()=>{
 const {addCartDetails}=await import('./stallDetails.js')
 const scene=new T.Scene(),update=addCartDetails(scene,chunks,meta.stalls,rows)
 const [metal,food]=scene.children
 const pose=new T.Matrix4(),color=new T.Color()
 for(const fine of [false,true])for(let z=-190;z<66;z+=1.13){
   update(z,fine)
   for(const [m,k,radius] of [[metal,'metal',fine?14:8],[food,'food',fine?8:4.5]]){
     const visible=rows.filter(r=>Math.abs(r.z-z)<=radius).flatMap(r=>r[k])
     assert.equal(m.count,visible.length)
     assert.ok(m.count<=m.instanceMatrix.count)
     assert.ok(m.instanceMatrix.count<rows.reduce((n,r)=>n+r[k].length,0)/3)
     for(const j of [0,m.count-1]){
       if(!m.count)continue
       m.getMatrixAt(j,pose)
       m.getColorAt(j,color)
       const [x,y,d,,,,,hex]=visible[j]
       assert.ok(Math.hypot(pose.elements[12]-x,pose.elements[13]-y,pose.elements[14]-d)<.00002)
       assert.equal(color.getHex(),hex)
     }
   }
 }
 update(20,true,121)
 assert.ok(scene.children.every(m=>!m.visible&&m.count===0))
 console.log('fittings',metal.instanceMatrix.count,food.instanceMatrix.count)
})
test('review | the third panner softens before the cross-over without allocating an extra voice',()=>{
 const stalls=[-1,1,-4,4].map(x=>({x,z:0,name:'铁板'}))
 const read=(x,old)=>localActors({stalls},{x,z:0},null,new Map(),.1,false,old).hot
 const a=read(-1),b=read(0,a),c=read(.4,b),d=read(.6,c)
 for(const group of [a,b,c,d]){
   assert.equal(group.length,3)
   assert.ok(group.every(h=>h.blend>=.24&&h.blend<=1))
 }
 const last=q=>q.find(h=>h.s===stalls[2])
 assert.ok(last(a).blend>last(b).blend&&last(b).blend>last(c).blend)
 assert.ok(!last(d)&&d.some(h=>h.s===stalls[3]))
})
