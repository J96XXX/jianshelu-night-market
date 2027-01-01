import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {horizons,rockVertex,rockFragment} from './rock.js'
import {createTerrain} from './index.js'

function grid(xs,zs,level){
 return new Float32Array(zs.flatMap((z,j)=>xs.flatMap((x,i)=>[x,level(i,j),z])))
}

// Independent reference: look at every sample along each cardinal ray.
function check(p,w,bytes,skip=1){
 const count=p.length/3
 assert.equal(bytes.length,4*count)
 for(let i=0;i<count;i+=skip){
   const col=i%w
   for(const [c,step] of [1,-1,w,-w].entries()){
     let angle=0
     for(let j=i+step;j>=0&&j<count;j+=step){
       if(c<2&&j-j%w!==i-col)break
       const d=Math.hypot(p[3*j]-p[3*i],p[3*j+2]-p[3*i+2])
       angle=Math.max(angle,Math.atan2(p[3*j+1]-p[3*i+1],d))
     }
     assert.ok(Math.abs(bytes[4*i+c]-255*Math.sin(angle))<=.500001,`vertex ${i} channel ${c}`)
   }
 }
}

test('flat rows have an open sky, with no wrap at corners or across rows',()=>{
 const p=grid([0,1,4],[1,2,4,8],()=>-2)
 assert.ok(horizons(p,3).every(x=>x===0))
 const q=grid([0,1,4],[1,2,4,8],(x,z)=>x===2&&z===0?4:0)
 const h=horizons(q,3)
 assert.deepEqual([...h.slice(0,4)],[180,0,0,0])
 assert.deepEqual([...h.slice(20,24)],[0,0,0,247])
 check(q,3,h)
})

test('distant ridges can overtop nearby blockers in either axis on irregular strips',()=>{
 const p=grid([-8,-7,-4,0,1,3,8],[-6,-1,0,2,8],(i,j)=>i===3&&j===2?0:i*j%3-1+(i===0||j===4?10:0))
 const h=horizons(p,7)
 check(p,7,h)
 assert.ok(h[(2*7+3)*4+1]>180&&h[(2*7+3)*4+2]>180)
})

for(const compact of [true,false])test(`terrain skyline agrees with exhaustive rays, compact=${compact}`,()=>{
 const root=new T.Scene(),terrain=createTerrain(root,{},()=>0,compact)
 const {position:p,horizon:h}=terrain.rock.geometry.attributes
 assert.ok(h.array instanceof Uint8Array&&h.normalized)
 assert.equal(h.itemSize,4)
 assert.equal(h.count,p.count)
 let w=1
 while(p.getZ(w)===p.getZ(0))w++
 check(p.array,w,h.array,113)
 terrain.dispose()
 assert.equal(root.children.length,0)
})

test('visual data stays static through weather, detail and tree visibility changes',()=>{
 const root=new T.Scene(),env={sun:{value:new T.Vector3()},night:{value:0},rain:{value:0},detail:{value:0}}
 const t=createTerrain(root,env,()=>0,true),[ridge,wood]=root.children
 const {material:m,geometry:g}=ridge,h=g.attributes.horizon
 assert.equal(m.uniforms,env)
 assert.equal(m.vertexShader,rockVertex)
 assert.equal(m.fragmentShader,rockFragment)
 assert.match(rockVertex,/vec4 horizon;/)
 assert.match(rockFragment,/dot\(n,sun\)/)
 assert.doesNotMatch(rockFragment,/sampler|texture\(|gl_FragDepth|discard/)
 let freed=0
 for(const item of [g,m,wood,wood.geometry,wood.material])item.addEventListener('dispose',()=>freed++)
 for(const z of [619,620,621,10]){
   env.detail.value=1-env.detail.value
   env.rain.value=env.detail.value
   env.sun.value.set(Math.sin(z),.3,0).normalize()
   t.update({z})
   assert.equal(wood.visible,z<620)
   assert.equal(root.children.length,2)
   assert.equal(g.attributes.horizon,h)
   assert.equal(h.version,0)
 }
 t.dispose()
 assert.equal(freed,5)
 assert.equal(root.children.length,0)
})
