import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {bridgeX,islandZ} from '../../island.js'
import {createOcean,seaHeight} from './index.js'

const wgsl=readFileSync(new URL('./sea-fragment.wgsl',import.meta.url),'utf8')

// Reference the original metres/seconds and phases independently of the shader.
function swell(x,z,t){
 return .74*Math.sin(.123*x+.063*z+1.16*t)
       +.43*Math.sin(-.075*x+.179*z+1.38*t)
       +.22*Math.sin(.217*x-.24*z+1.78*t)
       +.094*Math.sin(.48*x+.091*z+2.19*t)
}

test('four waves keep their phase and attenuate on both shelves',()=>{
 const sites=[
   [0,405,1],[144,102,.07],[0,117+53.5,.535],[0,224,1],
   [bridgeX,islandZ-258,.07],[bridgeX,islandZ+276,.07],
   [bridgeX-260,islandZ,.07],[bridgeX+260+53.5,islandZ,.535],
   [bridgeX,islandZ-258-107,1],[bridgeX,islandZ+276+107,1]
 ]
 for(const [x,z,scale] of sites){
   for(let i=0;i<128;i++){
     const t=i*.375,h=seaHeight(x,z,t)
     assert.equal(h,seaHeight(x,z,t))
     assert.ok(Math.abs(h-swell(x,z,t)*scale)<1e-11)
     assert.ok(Math.abs(h)<=1.484*scale+1e-11)
   }
 }
})

function fixture(detail=0){
 const root=new T.Scene()
 const values={time:12,night:.8,rain:.5,detail,sun:new T.Vector3(0,1,0),
   haze:new T.Color(),pilot:new T.Vector3(4,10,320),power:.7}
 const env={}
 for(const [key,value] of Object.entries(values)){
   env[key]={value:Object.freeze(value)}
   if(key!=='detail')Object.freeze(env[key])
 }
 const ocean=createOcean(root,Object.freeze(env))
 const water=root.getObjectByName('丰城外海')
 return {root,env,ocean,water}
}

test('one water mesh borrows env and reuses each detail tier',()=>{
 const {root,env,ocean,water}=fixture()
 assert.deepEqual(Object.keys(ocean).sort(),['dispose','update'])
 assert.ok(water.isMesh)
 const tiers=[]
 for(const detail of [0,1,0,1]){
   env.detail.value=detail
   ocean.update(Object.freeze({yaw:Math.PI/2}))
   assert.equal(root.children.length,1)
   assert.equal(root.children[0],water)
   const {material,geometry}=water
   const {uniforms:u}=material
   for(const key in env)assert.equal(u[key],env[key])
   assert.equal(env.detail.value,detail)
   assert.ok(u.course.value.distanceTo(new T.Vector2(1,0))<1e-10)
   assert.deepEqual(u.island.value.toArray(),[bridgeX,islandZ])
   assert.equal(u.reef.value.image.data.byteLength,4096)
   assert.equal(geometry.index.count,6*(detail?208:96)**2)
   assert.equal(!!material.defines.FINE_SEA,!!detail)
   tiers[detail]??={material,geometry}
   assert.equal(material,tiers[detail].material)
   assert.equal(geometry,tiers[detail].geometry)
 }
 assert.equal(tiers[0].material.uniforms,tiers[1].material.uniforms)
 ocean.dispose()
})

test('dispose releases only allocated grids, materials and the single coast texture',()=>{
 for(const sequence of [[0],[1],[1,0,1]]){
   const {root,env,ocean,water}=fixture(sequence[0])
   const other=new T.Group()
   root.add(other)
   const counts=new Map()
   for(const detail of sequence){
     env.detail.value=detail
     ocean.update({yaw:0})
     for(const item of [water.geometry,water.material,water.material.uniforms.reef.value]){
       if(counts.has(item))continue
       counts.set(item,0)
       item.addEventListener('dispose',()=>counts.set(item,counts.get(item)+1))
     }
   }
   ocean.dispose()
   const material=water.material
   env.detail.value=1-env.detail.value
   ocean.update({yaw:.7})
   assert.equal(water.material,material)
   ocean.dispose()
   assert.equal(water.parent,null)
   assert.equal(root.children.length,1)
   assert.equal(root.children[0],other)
   assert.equal(counts.size,2*new Set(sequence).size+1)
   for(const count of counts.values())assert.equal(count,1)
 }
})

// Require the entire base to be bounded, even if the exponent is an integer.
// Find the top-level comma so nested dot(), clamp() etc. cannot hide a minus.
function checkPowers(source){
 let count=0
 for(const match of source.matchAll(/\bpow\s*\(/g)){
   const start=match.index+match[0].length
   let depth=0,end=start
   for(;end<source.length;end++){
     if(source[end]==='(')depth++
     if(source[end]===')')depth--
     if(source[end]===','&&depth===0)break
   }
   assert.ok(end<source.length)
   const base=source.slice(start,end).replace(/\s/g,'')
   assert.match(base,/^clamp\(.+,0\.,1\.\)$/)
   count++
 }
 return count
}

test('all shader powers clamp their base, including extrapolated negative inputs',()=>{
 assert.throws(()=>checkPowers('pow(dot(view,n),1.75)'))
 assert.throws(()=>checkPowers('pow(clamp(v,0.,1.)-.1,4.)'))
 const {ocean,water}=fixture(1)
 const {vertexShader:v,fragmentShader:f}=water.material
 assert.ok(checkPowers(v)+checkPowers(f)>=3)
 assert.equal(water.material.precision,'highp')
 assert.match(f,/inversesqrt\(max\(dot\(eye,eye\),\.0001\)\)/)
 assert.match(f,/\/max\(radius,\.5\)/)
 assert.equal(f.match(/\bfwidth\(/g).length,1)
 assert.ok(f.indexOf('fwidth(')<f.indexOf('discard;'))
 assert.doesNotMatch(f,/haze|fog/i)
 ocean.dispose()
})

test('mobile retains broad bands and foam while fine detail is compile-time gated',()=>{
 const {ocean,water}=fixture()
 const {vertexShader:v,fragmentShader:f}=water.material
 assert.equal(v.match(/float phi=/g).length,4)
 const mobile=f.replace(/#ifdef FINE_SEA[^]*?#endif/g,'')
 assert.doesNotMatch(mobile,/\b(ripples|grain)\b/)
 assert.match(f,/if\(f<\.65\)/)
 for(const term of ['shoal','chop','reefBand','glint','foam','lace','plume','ring']){
   assert.ok(mobile.includes(term),term)
 }
 assert.equal(mobile.match(/textureLod\(/g).length,1)
 // Count call sites without the function declaration.
 assert.equal(mobile.match(/swellNoise\(/g).length-1,2)
 assert.equal(f.match(/swellNoise\(/g).length-1,4)
 ocean.dispose()
})

test('island lookup and bounded quay meet beyond both visible shelves',()=>{
 const {ocean,water}=fixture()
 const reach=78/(1.34-.72)
 const maxRadius=65535/128*1.02973
 for(const code of [water.material.fragmentShader,wgsl]){
   const cutoff=Number(code.match(/if\(radial>(\d+)\.\)/)[1])
   assert.match(code,/max\(-120\.-p\.y,p\.y-front\)/)
   assert.match(code,/smoothstep\(6\.,78\.,depth\)/)
   assert.match(code,/1\.34-\.72\*shoal/)
   assert.ok(cutoff-maxRadius>reach)
   assert.ok(islandZ-cutoff-97>reach)
 }
 ocean.dispose()
})

test('WGSL handoff has the same shading coefficients and guarded powers',()=>{
 const {ocean,water}=fixture()
 const glsl=water.material.fragmentShader
 assert.match(wgsl,/@fragment fn fragment\(a:Water\)/)
 assert.match(wgsl,/if\(scene\.weather\.y>\.5 && f<1\.6\)/)
 assert.match(wgsl,/return packLight\(c\);/)
 assert.equal(checkPowers(wgsl),checkPowers(glsl))
 // Skip input unpacking, the uniform detail switch and transport encoding.
 // Both languages use decimal points on all floating-point constants.
 function coefficients(code,output){
   const start=code.indexOf('view=eye*'),end=code.indexOf(output)
   assert.ok(start>0&&end>start)
   return code.slice(start,end).replace(/\/\/.*/g,'').replace('scene.weather.y>.5','')
     .match(/-?(?:\d+\.\d*|\.\d+)/g)
 }
 assert.deepEqual(coefficients(wgsl,'return packLight'),coefficients(glsl,'gl_FragColor'))
 ocean.dispose()
})
