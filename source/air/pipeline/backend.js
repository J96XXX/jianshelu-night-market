import {armorWGSL,seaWGSL} from './materials.js'
import {nativeSurfaces} from './surfaces.js'

function canvasFor(source,device,format){
 const canvas=source.ownerDocument.createElement('canvas')
 if(canvas===source)throw new Error('WebGPU requires a separate canvas')
 const context=canvas.getContext('webgpu')
 if(!context)throw new Error('No separate WebGPU canvas')
 context.configure({device,format,alphaMode:'premultiplied',
   usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC})
 return {context,canvas}
}

function attribute(shaderLocation,count){
 return {arrayStride:count*4,attributes:[{shaderLocation,offset:0,format:count===1?'float32':'float32x3'}]}
}

async function programs(device,format){
 const position=attribute(0,3)
 const instance={arrayStride:64,stepMode:'instance',attributes:[0,1,2,3].map(i=>({
   shaderLocation:4+i,offset:i*16,format:'float32x4'
 }))}
 function compile(label,code,buffers){
   const module=device.createShaderModule({label,code})
   return device.createRenderPipelineAsync({
     label,layout:'auto',
     vertex:{module,entryPoint:'vertex',buffers},
     fragment:{module,entryPoint:'fragment',targets:[{format}]},
     primitive:{topology:'triangle-list',cullMode:'back'},
     depthStencil:{format:'depth24plus',depthWriteEnabled:true,depthCompare:'less-equal'}
   })
 }
 const sea=await compile('ocean',seaWGSL,[position])
 const armor=await compile('armor',armorWGSL,[position,attribute(1,3),attribute(2,3),attribute(3,1),instance])
 return {sea,armor}
}

// Acquisition never blocks the game loop. A failed or disposed attempt is
// terminal for this owner, including promises that settle after teardown.
export function createBackend(city,gpu){
 let device,offscreen,surfaces,compiled,ready
 let active=false,closed=false,reason=''
 const source=city.renderer?.domElement
 const fault=e=>close(e.error?.message || 'WebGPU device error')
 function close(message){
   if(closed)return
   closed=true
   active=false
   reason=message
   device?.removeEventListener('uncapturederror',fault)
   surfaces?.dispose()
   offscreen?.context.unconfigure()
   device?.destroy()
   surfaces=compiled=device=offscreen=null
 }
 function fail(error){close(error?.message || 'WebGPU unavailable')}
 async function init(){
   try{
     if(!gpu?.requestAdapter || !source?.ownerDocument ||
       !city.film?.target?.depthTexture || !city.film.grade?.update ||
       !city.renderer.initTexture || !city.renderer.capabilities?.isWebGL2)
       throw new Error('WebGPU or compatible city film unavailable')
     const adapter=await gpu.requestAdapter({powerPreference:city.compact?'low-power':'high-performance'})
     if(closed)return false
     if(!adapter || adapter.isFallbackAdapter)throw new Error('No hardware WebGPU adapter')
     const candidate=await adapter.requestDevice()
     if(closed){candidate.destroy();return false}
     device=candidate
     device.lost.then(info=>close(info?.message || 'Device lost'),fail)
     device.addEventListener('uncapturederror',fault)
     const format=gpu.getPreferredCanvasFormat()
     const pipelines=await programs(device,format)
     if(closed)return false
     device.pushErrorScope('validation')
     offscreen=canvasFor(source,device,format)
     const error=await device.popErrorScope()
     if(error)throw error
     if(closed)return false
     compiled=pipelines
     return true
   }catch(e){fail(e);return false}
 }
 // A ground-only session never needs an adapter or a second canvas.
 function start(){return ready??=closed?Promise.resolve(false):init()}
 return {
   get ready(){return start()},
   get backend(){return active?'webgpu':'webgl2'},
   get reason(){return reason},
   prepare(root){
     active=false
     if(!root||closed)return null
     if(!compiled){start();return null}
     try{
       surfaces??=nativeSurfaces(device,compiled,offscreen,city)
       const pairs=surfaces.prepare(root)
       active=true
       return pairs
     }catch(e){fail(e);return null}
   },
   releaseFlight(){
     active=false
     surfaces?.dispose()
     surfaces=null
     if(offscreen)offscreen.canvas.width=offscreen.canvas.height=1
   },
   dispose(){close('Disposed')}
 }
}
