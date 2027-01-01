import * as T from 'three'

// No imports from the flight/ocean implementations. Use their live meshes,
// matrices and uniforms, including the reef and whichever grid is active.
function floatAttribute(geometry,key,size){
 const attr=geometry.getAttribute(key)
 if(!(attr?.array instanceof Float32Array) || attr.itemSize!==size || attr.normalized ||
    attr.isInterleavedBufferAttribute || attr.count!==geometry.attributes.position.count)
   throw new Error('Unsupported surface attribute '+key)
 return attr.array
}

export function flightMeshes(root){
 const water=root.getObjectByName('丰城外海')
 const rig=root.getObjectByName('海隼 07')
 const u=water?.material?.uniforms
 const image=u?.reef?.value?.image
 if(!water?.visible || !rig || !u.course || !u.island || !(image?.data instanceof Uint8Array)
    || image.height!==1 || image.data.length!==2*image.width)
   throw new Error('Ocean or armor interface unavailable')
 const armor=[]
 rig.traverseVisible(o=>{
   if(o.isMesh && o.geometry.hasAttribute('coat') && o.geometry.hasAttribute('emission'))armor.push(o)
 })
 if(!armor.length)throw new Error('Missing armor')
 return {water,armor,rig}
}

// WebGL still owns the depth test, MSAA coverage, transparent exhaust and
// occlusion by streamed city meshes. Uncovered edge samples use the original
// fragment shader. Restore even if the shared renderer throws mid-frame.
export function substitute(pairs,render){
 let changed=0
 try{
   for(const pair of pairs){
     pair.mesh.material=pair.proxy
     changed++
   }
   return render()
 }finally{
   while(changed){
     const pair=pairs[--changed]
     pair.mesh.material=pair.original
   }
 }
}

function coverageMaterial(original,sampler,sea){
 const source=original.fragmentShader
 if(!source.includes('void main()') || !original.isShaderMaterial)throw new Error('Unsupported surface shader')
 const fragmentShader=source.replace('void main()','void originalSurface()')+/* glsl */`
   uniform sampler2D nativeSurface;
   void main(){
     vec4 transport=texelFetch(nativeSurface,ivec2(gl_FragCoord.xy),0);
     if(${sea?'transport.a>.9':'transport.a>.5 && transport.a<.9'}){
       vec3 encoded=transport.rgb/transport.a;
       vec3 c=encoded*encoded;
       gl_FragColor=vec4(c/max(vec3(.05),1.-c),1.);
       #ifdef SURFACE_GLINT
         gl_FragColor.rgb+=SURFACE_GLINT;
       #endif
     }else{
       originalSurface();
     }
   }`
 return new T.ShaderMaterial({uniforms:{...original.uniforms,nativeSurface:sampler},
   defines:{...original.defines},vertexShader:original.vertexShader,fragmentShader,
   side:original.side,depthWrite:original.depthWrite,depthTest:original.depthTest})
}

export function nativeSurfaces(device,pipelines,screen,city){
 const {renderer,camera,film}=city
 const {canvas,context}=screen
 const matrix=new T.Matrix4(),eye=new T.Vector3(),values=new Float32Array(36)
 const frame=device.createBuffer({size:values.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
 const sampler={value:null}
 const buffers=new Map(),proxies=new Map()
 const coastSampler=device.createSampler({addressModeU:'repeat',minFilter:'linear',magFilter:'linear'})
 const layout=pipelines.armor.getBindGroupLayout(0)
 const armorGroup=device.createBindGroup({layout,entries:[{binding:0,resource:{buffer:frame}}]})
 let reef,coast,waterGroup,depth,models,transforms

 function resize(width,height){
   if(depth && width===canvas.width && height===canvas.height)return false
   depth?.destroy()
   sampler.value?.dispose()
   canvas.width=width
   canvas.height=height
   depth=device.createTexture({size:[width,height],format:'depth24plus',usage:GPUTextureUsage.RENDER_ATTACHMENT})
   const texture=new T.CanvasTexture(canvas)
   texture.minFilter=texture.magFilter=T.NearestFilter
   texture.premultiplyAlpha=true
   texture.generateMipmaps=false
   sampler.value=texture
   return true
 }
 function upload(data,usage){
   const size=Math.ceil(data.byteLength/4)*4
   const buffer=device.createBuffer({size,usage,mappedAtCreation:true})
   new Uint8Array(buffer.getMappedRange()).set(new Uint8Array(data.buffer,data.byteOffset,data.byteLength))
   buffer.unmap()
   return buffer
 }
 function vertexData(g,sea){
   if(buffers.has(g))return buffers.get(g)
   const attributes=[floatAttribute(g,'position',3)]
   if(sea){
     if(!(g.index?.array instanceof Uint16Array || g.index?.array instanceof Uint32Array))
       throw new Error('Unsupported ocean grid')
   }else{
     if(g.index)throw new Error('Unsupported armor geometry')
     attributes.push(floatAttribute(g,'normal',3),floatAttribute(g,'coat',3),floatAttribute(g,'emission',1))
   }
   const data={vertices:attributes.map(a=>upload(a,GPUBufferUsage.VERTEX))}
   if(sea){
     data.index=upload(g.index.array,GPUBufferUsage.INDEX)
     data.type=g.index.array instanceof Uint16Array?'uint16':'uint32'
   }
   buffers.set(g,data)
   return data
 }
 function bindCoast(image){
   if(coast===image)return
   reef?.destroy()
   reef=device.createTexture({size:[image.width,1],format:'rg8unorm',
     usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST})
   device.queue.writeTexture({texture:reef},image.data,{},[image.width,1])
   waterGroup=device.createBindGroup({layout:pipelines.sea.getBindGroupLayout(0),entries:[
     {binding:0,resource:{buffer:frame}},{binding:1,resource:reef.createView()},{binding:2,resource:coastSampler}
   ]})
   coast=image
 }
 function uniforms(u,armor){
   matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).toArray(values,0)
   camera.getWorldPosition(eye).toArray(values,16)
   values[19]=u.time.value
   u.pilot.value.toArray(values,20)
   values[23]=u.power.value
   u.sun.value.toArray(values,24)
   values[27]=u.night.value
   u.course.value.toArray(values,28)
   u.island.value.toArray(values,30)
   values[32]=u.rain.value
   values[33]=u.detail.value
   device.queue.writeBuffer(frame,0,values)
   if(!transforms || transforms.length<armor.length*16){
     models?.destroy()
     transforms=new Float32Array(armor.length*16)
     models=device.createBuffer({size:transforms.byteLength,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST})
   }
   armor.forEach((mesh,i)=>mesh.matrixWorld.toArray(transforms,i*16))
   device.queue.writeBuffer(models,0,transforms)
 }
 function prepare(root){
   const {water,armor,rig}=flightMeshes(root)
   const {width,height}=film.target
   const resized=resize(width,height)
   camera.updateWorldMatrix(true,false)
   rig.updateWorldMatrix(true,true)
   bindCoast(water.material.uniforms.reef.value.image)
   uniforms(water.material.uniforms,armor)
   const pairs=[water,...armor].map(mesh=>{
     const original=mesh.material
     if(!proxies.has(original))proxies.set(original,coverageMaterial(original,sampler,mesh===water))
     return {mesh,original,proxy:proxies.get(original),data:vertexData(mesh.geometry,mesh===water)}
   })
   const encoder=device.createCommandEncoder()
   const pass=encoder.beginRenderPass({
     colorAttachments:[{view:context.getCurrentTexture().createView(),loadOp:'clear',storeOp:'store',
       clearValue:[0,0,0,0]}],
     depthStencilAttachment:{view:depth.createView(),depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'discard'}
   })
   // CanvasTexture flips Y when imported. Match the bottom-left GL
   // viewport without resizing the canvas, depth or transport texture.
   const rect=film.target.viewport
   if(rect){
     const y=height-rect.y-rect.w
     pass.setViewport(rect.x,y,rect.z,rect.w,0,1)
     pass.setScissorRect(rect.x,y,rect.z,rect.w)
   }
   const grid=pairs[0].data
   pass.setPipeline(pipelines.sea)
   pass.setBindGroup(0,waterGroup)
   pass.setVertexBuffer(0,grid.vertices[0])
   pass.setIndexBuffer(grid.index,grid.type)
   pass.drawIndexed(water.geometry.index.count)
   pass.setPipeline(pipelines.armor)
   pass.setBindGroup(0,armorGroup)
   pass.setVertexBuffer(4,models)
   for(let i=1;i<pairs.length;i++){
     const {data,mesh}=pairs[i]
     data.vertices.forEach((buffer,j)=>pass.setVertexBuffer(j,buffer))
     pass.draw(mesh.geometry.attributes.position.count,1,0,i-1)
   }
   pass.end()
   device.queue.submit([encoder.finish()])
   sampler.value.needsUpdate=true
   renderer.initTexture(sampler.value)
   const gl=renderer.getContext()
   // Check each new allocation without forcing a synchronous GL query per frame.
   if(gl.isContextLost() || (resized && gl.getError()!==gl.NO_ERROR))throw new Error('Surface transfer failed')
   return pairs
 }
 function dispose(){
   sampler.value?.dispose()
   for(const proxy of proxies.values())proxy.dispose()
   for(const {vertices,index} of buffers.values()){
     vertices.forEach(v=>v.destroy())
     index?.destroy()
   }
   proxies.clear()
   buffers.clear()
   frame.destroy()
   models?.destroy()
   reef?.destroy()
   depth?.destroy()
 }
 return {prepare,dispose}
}
