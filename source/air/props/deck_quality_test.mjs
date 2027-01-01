// Narrow exterior fixture. No renderer, streamed city, input or main loop.
import assert from 'node:assert/strict'
import {test,after} from 'node:test'
import * as T from 'three'
import {createExteriors} from './index.js'

const centres=[[116,316],[256,616]],sides=[-1,1]
const scene=new T.Scene(),empty=new T.Group()
const env={night:{value:0},time:{value:0},detail:{value:0},rain:{value:0}}
const exterior=createExteriors(scene,{
 harborCover:{group:empty,meshes:[]},coastExterior:[],chunks:[]
},env)
after(()=>exterior.dispose())
const deck=exterior.floats,decor=scene.getObjectByName('海峡 · 外景装饰')
const hardware=decor.getObjectByName('检修区 · 杆形浮标')
const lights=decor.getObjectByName('海峡 · 导航灯晕')
const g=hardware.geometry,p=g.attributes.position
scene.updateMatrixWorld()
const cast=new T.Raycaster()
function hit(mesh,x,y,z,dx=-1,dy=0,dz=0){
 cast.ray.origin.set(x,y,z)
 cast.ray.direction.set(dx,dy,dz)
 return cast.intersectObject(mesh,false)[0]?.point
}
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<.0001,actual+' vs '+expected)

test('the deck borrows the flight clock and keeps the same opaque batch through quality and weather changes',()=>{
 const material=deck.material,geometry=deck.geometry
 assert.deepEqual(material.defines,{DECK:1})
 assert.ok(material.depthWrite&&material.depthTest&&!material.transparent)
 assert.match(material.fragmentShader,/uniform float time;/)
 assert.match(material.fragmentShader,/padNumber\(local\.x\*sign\(local\.y\),approach,two\)/)
 assert.match(material.fragmentShader,/bool two=world\.z>466\.;/)
 assert.equal(geometry.getAttribute('uv').count,geometry.getAttribute('position').count)
 for(const detail of [0,1,0])for(const night of [0,.5,1])for(const rain of [0,1]){
   env.time.value+=.25
   env.detail.value=detail
   env.night.value=night;env.rain.value=rain
   const saved=structuredClone(env)
   exterior.update({x:116,y:6,z:316},empty)
   assert.deepEqual(env,saved)
   for(const [key,u] of Object.entries(env))assert.equal(deck.material.uniforms[key],u)
   assert.equal(deck.material,material)
   assert.equal(deck.geometry,geometry)
   assert.equal(hardware.geometry,g)
   assert.equal(lights.visible,night>0)
   assert.ok(hardware.visible&&deck.visible)
 }
})

test('all twelve rubbing plates lie under the deck, meet the hull and leave clear gaps',()=>{
 assert.equal(hardware.parent,decor)
 assert.equal(deck.parent,scene)
 assert.equal(hardware.material.side,T.DoubleSide)
 assert.ok(g.index.count/3<=560&&p.count<=960)
 for(const [x,z] of centres)for(const s of sides){
   for(const dz of [-7.5,0,7.5]){
     const v=z+dz
     for(const y of [.57,1,1.48,1.8]){
       const u=hit(hardware,x+s*9,y,v,-s).x
       close(s*(u-x),6.45+1.47*(y-.52)/1.32)
       close(s*(hit(deck,x+s*9,y,v,-s).x-x),6.45)
       for(const t of sides){
         const bevel=s*(hit(hardware,x+s*9,y,v+t*.21,-s).x-x)
         assert.ok(bevel>6.45&&bevel<s*(u-x))
       }
     }
     const top=hit(hardware,x+s*7,5,v,0,-1)
     assert.ok(top.y<1.84)
     close(hit(deck,x+s*7,5,v,0,-1).y,2.52)
     assert.equal(hit(hardware,x+s*9,1,v+.3,-s),undefined)
   }
 }
})

test('no service hardware reaches the walking plane, no duplicate faces or degenerate triangles',()=>{
 const tri=new T.Triangle(),seen=new Set()
 let under=0
 for(let i=0;i<g.index.count;i+=3){
   const corners=[tri.a,tri.b,tri.c]
   for(const [j,v] of corners.entries()){
     v.fromBufferAttribute(p,g.index.getX(i+j))
     const [x,z]=centres[+(v.z>466)]
     if(Math.abs(v.x-x)<=8){
       assert.ok(Math.abs(v.z-z)<=10&&Math.abs(v.x-x)>=6.4499&&v.y<=1.8401)
       under++
     }else{
       assert.ok(Math.abs(v.x-x)>=12.4699&&Math.abs(v.z-z)>=14.4699&&v.y<=2.2101)
     }
   }
   assert.ok(tri.getArea()>.0001)
   const key=corners.map(v=>v.toArray().join()).sort().join('|')
   assert.ok(!seen.has(key))
   seen.add(key)
 }
 assert.equal(under,12*8*3)
})

test('the four spar buoys have continuous octagonal joints, closed lanterns and matching light anchors',()=>{
 for(const [x,z] of centres)for(const s of sides){
   const u=x+s*13,v=z+s*15
   for(const [y,r] of [[.67,.53],[1.16,.24],[1.34,.108]]){
     for(const d of sides)close(hit(hardware,u+1,y+d*.00001,v).x-u,r)
   }
   close(hit(hardware,u,5,v,0,-1).y,2.21)
   const m=new T.Matrix4()
   let matches=0
   for(let i=0;i<lights.count;i++){
     lights.getMatrixAt(i,m)
     if(m.elements[12]===u&&m.elements[14]===v){
       close(m.elements[13],2.14)
       close(m.elements[10],3.85)
       matches++
     }
   }
   assert.equal(matches,1)
 }
})
