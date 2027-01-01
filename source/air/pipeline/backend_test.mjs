import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createOcean} from '../ocean/index.js'
import {createRig} from '../flight/index.js'
import {createFilmGrade,createMapPipeline,createPipeline} from './index.js'
import {flightMeshes} from './surfaces.js'

// Recording doubles only. No browser, GPU, WGSL validation or pixel tests.
globalThis.GPUBufferUsage={UNIFORM:1,VERTEX:2,COPY_DST:4,INDEX:8}
globalThis.GPUTextureUsage={RENDER_ATTACHMENT:1,TEXTURE_BINDING:2,COPY_SRC:4,COPY_DST:8}
function fixture(mode){
 const log={canvases:[],programs:[],copies:0,draws:0,destroyed:0,indices:[],armor:[],frames:[],adapters:0,uploads:[],rects:[],scissors:[],depths:0}
 const texture=()=>({createView:()=>({}),destroy(){}})
 const source={
   width:640,height:360,after(el){el.parentNode=this},
   getContext(){throw new Error('Attempt to replace the stage context')},
   ownerDocument:{createElement(){
     const canvas={
       style:{},setAttribute(){},remove(){this.parentNode=null},
       getContext(name){
         assert.equal(name,'webgpu')
         if(mode==='context')return null
         return {configure(){},unconfigure(){},getCurrentTexture:texture}
       }
     }
     log.canvases.push(canvas)
     return canvas
   }}
 }
 const device={
   lost:new Promise(resolve=>{log.lose=()=>resolve({message:'lost'})}),
   addEventListener(name,fn){log.fault=fn},removeEventListener(){},
   destroy(){log.destroyed++},pushErrorScope(){},async popErrorScope(){return null},
   createShaderModule:spec=>spec,
   async createRenderPipelineAsync(p){
     if(p.label===mode)throw new Error('Rejected pipeline '+mode)
     assert.match(p.fragment.module.code,/@fragment/)
     assert.match(p.vertex.module.code,/@vertex/)
     log.programs.push(p.label)
     return {getBindGroupLayout:()=>({})}
   },
   createTexture(spec){if(spec.format==="depth24plus")log.depths++;return texture()},createBindGroup:()=>({}),createSampler:()=>({}),
   createBuffer({size}){return {getMappedRange:()=>new ArrayBuffer(size),unmap(){},destroy(){}}},
   createCommandEncoder(){
     return {beginRenderPass(){return {
       setViewport(...args){log.rects.push(args)},setScissorRect(...args){log.scissors.push(args)},
       setPipeline(){},setBindGroup(){},setVertexBuffer(){},setIndexBuffer(){},
       drawIndexed(count){log.indices.push(count)},
       draw(count,instances,start,first){if(count!==3)log.armor.push(first)},
       end(){}
     }},finish(){return {}}}
   },
   queue:{
     writeBuffer(buffer,offset,data){if(data.length===36)log.frames.push([...data])},
     writeTexture(){},submit(){},
     copyExternalImageToTexture(input){
       assert.equal(input.source,source)
       log.copies++
       if(mode==='copy')throw new Error('copy failed')
     }
   }
 }
 const adapter={isFallbackAdapter:mode==='software',async requestDevice(){
   if(mode==='device')throw new Error('device denied')
   if(mode==='pending')return new Promise(resolve=>{log.resume=()=>resolve(device)})
   return device
 }}
 const nav={gpu:{async requestAdapter(){log.adapters++;return mode==='adapter'?null:adapter},getPreferredCanvasFormat:()=> 'bgra8unorm'}}
 const city={
   quality:0,setQuality(q){this.quality=q;this.uniforms.surfaceDetail.value=Number(q!==2)},
   renderer:{domElement:source,capabilities:{isWebGL2:true},initTexture(t){log.uploads.push(t)},
     getContext(){return {isContextLost:()=>false,getError:()=>mode==='transfer'?1:0,NO_ERROR:0}}},
   film:{grade:createFilmGrade(),target:{depthTexture:{},width:640,height:360}},
   uniforms:{night:{value:.45},rain:{value:.1},mist:{value:new T.Color()},surfaceDetail:{value:1}},
   camera:new T.PerspectiveCamera(61,16/9,.1,2000),
   render(){log.draws++},renderFlight(){log.draws++}
 }
 if(mode==='depth')city.film.target.depthTexture=null
 return {city,log,map:createMapPipeline(city,{nav})}
}

test('missing compatibility, adapter, device, context or any failed program stays on WebGL2',async()=>{
 for(const mode of ['depth','adapter','software','device','context','ocean','armor']){
   const {log,map}=fixture(mode)
   assert.equal(await map.ready,false,mode)
   map.render(1,.016)
   assert.equal(log.draws,1)
   assert.equal(log.copies,0)
   assert.equal(map.backend,'webgl2')
   assert.ok(map.fallbackReason)
   map.dispose()
 }
})

test('dispose during initialization releases the late device without a mounted layer',async()=>{
 const {log,map}=fixture('pending')
 const ready=map.ready
 await Promise.resolve()
 map.dispose()
 log.resume()
 assert.equal(await ready,false)
 assert.equal(log.destroyed,1)
 assert.equal(log.canvases.length,0)
})

test('ground-only sessions and elevated walks skip GPU startup, parked armor tracks the key',()=>{
 const {log,map,city}=fixture()
 const root=new T.Scene(),pipe=createPipeline({city,root})
 const dir=new T.Vector3(1,2,3).normalize()
 city.uniforms.keyDirection={value:dir}
 for(const [id,taps,clarity] of [['smooth',0,0],['balanced',4,.045],['fine',4,.07],['cinema',8,.09]]){
   map.setQuality(id)
   dir.negate()
   map.render(231,.016)
   assert.deepEqual(city.film.grade.uniforms.laneSharp.value.toArray(),[taps,clarity])
   assert.ok(pipe.env.sun.value.equals(dir))
   assert.equal(pipe.env.time.value,231)
   assert.equal(pipe.env.detail.value,id==='smooth'?0:1)
   pipe.update({x:1,y:100,z:2,speed:0,time:5},{hour:0,night:1,rain:0})
   pipe.draw(.016)
 }
 assert.deepEqual([log.adapters,log.canvases.length,log.copies,log.uploads.length,log.draws],[0,0,0,0,8])
 pipe.dispose();map.dispose()
})

test('device loss and validation after a flight use the original stage and never replay a frame',async()=>{
 for(const mode of ['loss','validation']){
   const {log,map,city}=fixture(mode)
   const root=new T.Scene(),pipe=createPipeline({city,root})
   const rig=createRig(root,pipe.env),sea=createOcean(root,pipe.env)
   pipe.draw(.016)
   assert.equal(map.backend,'webgl2')
   assert.equal(await map.ready,true)
   assert.deepEqual(log.programs,['ocean','armor'])
   pipe.draw(.016)
   assert.equal(map.backend,'webgpu',map.fallbackReason)
   assert.equal(log.canvases.length,1)
   assert.ok(!log.canvases[0].parentNode)
   if(mode==='loss')log.lose()
   else log.fault({error:{message:'validation error'}})
   await Promise.resolve()
   assert.equal(map.backend,'webgl2')
   assert.equal(log.destroyed,1)
   pipe.draw(.016)
   map.render(1.016,.016)
   assert.deepEqual([log.draws,log.copies,log.uploads.length,log.adapters],[4,0,1,1])
   rig.dispose();sea.dispose();pipe.dispose();map.dispose()
   assert.equal(log.destroyed,1)
 }
})

test('real geometry, LOD switch and proxy restoration through a recording device',async()=>{
 const {log,map,city}=fixture()
 assert.ok(await map.ready)
 const root=new T.Scene(),pipe=createPipeline({city,root})
 const rig=createRig(root,pipe.env),sea=createOcean(root,pipe.env)
 const state={x:5,y:42,z:307,speed:39,time:13,bank:.1,yaw:.4,pitch:0,fold:.8,boost:0}
 const rect=city.film.target.viewport=new T.Vector4(0,0,461,260)
 for(const level of ['smooth','cinema']){
   map.setQuality(level)
   pipe.update(state,{hour:12,night:.45,rain:.1})
   sea.update(state)
   rig.update(state)
   const {water,armor}=flightMeshes(root)
   const originals=[water,...armor].map(m=>m.material)
   city.renderFlight=(scene,dt)=>{
     assert.equal(scene,root)
     assert.equal(dt,.017)
     assert.ok(water.material.uniforms.nativeSurface.value.isCanvasTexture)
     assert.match(armor[0].material.fragmentShader,/texelFetch/)
     assert.equal(city.film.grade.uniforms.laneGrade.value.y,0)
     log.draws++
   }
   pipe.draw(.017)
   assert.equal(pipe.backend,'webgpu',map.fallbackReason)
   assert.equal(log.armor.length,armor.length)
   assert.deepEqual(log.armor,armor.map((_,i)=>i))
   log.armor.length=0
   for(const [i,mesh] of [water,...armor].entries())assert.equal(mesh.material,originals[i])
   assert.deepEqual(log.frames.at(-1).slice(19,24),[13,5,42,307,.5])
   assert.equal(log.frames.at(-1)[33],level==='smooth'?0:1)
   rect.set(0,0,640,360)
 }
 assert.deepEqual(log.indices,[6*96*96,6*208*208])
 assert.deepEqual(log.rects,[[0,100,461,260,0,1],[0,0,640,360,0,1]])
 assert.deepEqual(log.scissors,[[0,100,461,260],[0,0,640,360]])
 assert.equal(log.uploads[0],log.uploads[1])
 assert.equal(log.depths,1)
 assert.equal(log.uploads.length,2)
 assert.equal(log.draws,2)
 city.film.target.width=800
 rect.set(0,0,800,360)
 pipe.draw(.017)
 assert.equal(log.depths,2)
 assert.equal(log.canvases[0].width,800)
 assert.notEqual(log.uploads[2],log.uploads[1])
 map.render(1,.016)
 assert.equal(map.backend,'webgl2')
 assert.equal(log.uploads.length,3)
 assert.equal(log.copies,0)
 rig.dispose()
 sea.dispose()
 pipe.dispose()
 assert.equal(root.children.length,0)
 map.dispose()
})

test('incomplete air scene or failed surface upload falls back before the shared draw',async()=>{
 for(const mode of ['missing','transfer']){
   const {log,map,city}=fixture(mode)
   assert.ok(await map.ready)
   const root=new T.Scene(),pipe=createPipeline({city,root})
   const sea=createOcean(root,pipe.env)
   const rig=mode==='transfer'?createRig(root,pipe.env):null
   const water=root.getObjectByName('丰城外海'),original=water.material
   pipe.draw(.016)
   assert.equal(pipe.backend,'webgl2')
   assert.match(map.fallbackReason,mode==='missing'?/interface/:/transfer/)
   assert.equal(water.material,original)
   assert.equal(log.draws,1)
   assert.equal(log.copies,0)
   rig?.dispose()
   sea.dispose()
   pipe.dispose()
   map.dispose()
 }
})
