// CPU asset checks, independent of WebGL and the Playwright suite.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {cityArchive} from './cityArchive.mjs'
import * as T from 'three'
import {cartFittings,addCartDetails} from './stallDetails.js'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {MAT, SURFACES, UNTREATED, bakeSurfaces, surfaceSample, surfaceUniforms} from './surfaceMaps.js'

// portGround reads its embedded JSON when the module is first imported.
globalThis.document={
  getElementById(id) {
    assert.equal(id,'portTerrain')
    return {textContent:fs.readFileSync('../resources/port/collision.json','utf8'),remove(){}}
  }
}
import {makeFronts} from './streetFronts.js'
import {streetWeight} from './mainStreetGLSL.js'
import {STREET_LAYERS,STREET_FIRST,appendStreetScans,SCAN,scanIndices} from './surfaceMaps.js'
const {makeStreetChunks,cityMaterial}=await import('./city.js')
const {mergeHarbor,portMaterial,lights}=await import('./harbor.js')
const {quayFronts,bays}=await import('./quayFronts.js')
const {cargoShift}=await import('./portGround.js')
const {makeLighting,lightingUniforms}=await import('./lighting.js')
delete globalThis.document

test('fixed seed gives identical arrays without using gameplay randomness',async()=>{
  const a=await bakeSurfaces(128,57),b=await bakeSurfaces(128,57)
  assert.deepEqual(a,b)
  assert.notDeepEqual(a.color,(await bakeSurfaces(128,58)).color)
})

test('both sides of each tile boundary agree for RGB, height, roughness and wear',()=>{
  for(let i=0;i<SURFACES.length;i++){
    const sample=(x,y)=>surfaceSample(i,x,y,123,[])
    for(let j=0;j<127;j++){
      const t=j/127, e=1e-8
      for(const [a,b] of [[sample(e,t),sample(1-e,t)],[sample(t,e),sample(t,1-e)]]){
        for(let c=0;c<6;c++){
          assert.ok(Number.isFinite(a[c])&&a[c]>=0&&a[c]<=(c<3?2:1))
          assert.ok(Math.abs(a[c]-b[c])<.001,SURFACES[i][0]+' seam at '+t+' channel '+c)
        }
      }
    }
  }
})

test('shared arrays, colour space, mipmaps, decodable unit normals and varying channels at both sizes',async()=>{
  for(const size of [128,256]){
    const u=await surfaceUniforms(size)
    const color=u.surfaceColor.value, detail=u.surfaceData.value
    assert.equal(color.colorSpace,T.SRGBColorSpace)
    assert.equal(detail.colorSpace,T.NoColorSpace)
    for(const tex of [color,detail]){
      assert.ok(tex.isDataArrayTexture && tex.generateMipmaps)
      assert.equal(tex.wrapS,T.RepeatWrapping)
      assert.equal(tex.wrapT,T.RepeatWrapping)
      assert.equal(tex.image.depth,SURFACES.length)
      assert.equal(tex.image.data.length,4*size*size*SURFACES.length)
    }
    const d=detail.image.data, c=color.image.data
    for(let i=0;i<SURFACES.length;i++){
      let maxSlope=0,roughLo=255,roughHi=0,wearLo=255,wearHi=0,lo=255,hi=0
      for(let j=i*size*size*4;j<(i+1)*size*size*4;j+=4){
        const x=d[j]/127.5-1,y=d[j+1]/127.5-1,r2=x*x+y*y
        maxSlope=Math.max(maxSlope,r2)
        lo=Math.min(lo,c[j]); hi=Math.max(hi,c[j])
        roughLo=Math.min(roughLo,d[j+2]); roughHi=Math.max(roughHi,d[j+2])
        wearLo=Math.min(wearLo,d[j+3]); wearHi=Math.max(wearHi,d[j+3])
      }
      // Z is reconstructed as sqrt(1 - x*x - y*y) in the shared shader.
      assert.ok(maxSlope>.0001&&maxSlope<1,SURFACES[i][0]+' invalid normal XY')
      assert.ok(roughHi>roughLo&&roughLo>0&&wearHi>wearLo&&hi>lo,SURFACES[i][0])
    }
  }
})

function inspectFaces(g,counts) {
  const idx=g.index.array, ids=g.attributes.surfaceId.array
  assert.equal(ids.length,g.attributes.position.count)
  for(let i=0;i<idx.length;i+=3){
    const id=ids[idx[i]]
    assert.equal(ids[idx[i+1]],id)
    assert.equal(ids[idx[i+2]],id)
    const name=id===UNTREATED?'untreated':SURFACES[id][0]
    counts[name]=(counts[name]||0)+1
  }
}

function streetShadowStats(meta,chunks){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const u={...lightingUniforms(),night:{value:1},rain:{value:0}}
  const lighting=makeLighting(scene,{shadowMap:{}},u,{...meta,chunks},false)
  const key=scene.children.find(o=>o.isDirectionalLight)
  const cached=new Map()
  for(const mode of [0,1,2]){
    lighting.quality(mode,3)
    const triangles=[]
    for(let z=-189;z<=62;z+=2){
      camera.position.set(-.43,0,z)
      lighting.update(camera,false,.025)
      scene.updateMatrixWorld()
      key.shadow.updateMatrices(key)
      const frustum=key.shadow.getFrustum()
      let count=0
      for(const {mesh,large,texture,kind} of chunks){
        if(!mesh.castShadow||!frustum.intersectsObject(mesh))continue
        assert.equal(texture,-1)
        assert.equal(kind,'solid')
        const g=mesh.geometry,original=g.index,range=g.drawRange.count
        mesh.onBeforeShadow()
        assert.notEqual(g.index,original)
        if(!cached.has(mesh)){
          assert.ok(g.index.count<=large)
          assert.ok(g.index.array.every(i=>i<g.attributes.position.count))
          cached.set(mesh,g.index)
        }
        assert.equal(g.index,cached.get(mesh))
        count+=g.drawRange.count/3
        mesh.onAfterShadow()
        assert.equal(g.index,original)
        assert.equal(g.drawRange.count,range)
      }
      triangles.push(count)
    }
    triangles.sort((a,b)=>a-b)
    const median=triangles[Math.floor(triangles.length/2)],max=triangles.at(-1)
    if(mode===2)assert.equal(max,0)
    else assert.ok(median>0&&max<50000)
    console.log('Static shadow triangles, mode',mode,{median,max})
  }
}

test('702 street batches retain LOD indices, UVs and images, with lettering excluded',async()=>{
  const {meta,read}=await cityArchive()
  const scene=new T.Scene()
  const chunks=makeStreetChunks(scene,meta.chunks,read,meta.textures)
  assert.equal(chunks.length,702)
  assert.equal(scene.children.length,702)
  const protectedMaps=new Set(), totals={}
  let triangles=0, indoor=0, varnish=0
  for(const [j,c] of chunks.entries()){
    const src=meta.chunks[j], {geometry:g,material:m}=c.mesh
    assert.equal(c.medium,src.medium)
    assert.equal(c.large,src.large)
    assert.equal(c.mesh,scene.children[j])
    assert.equal(m.uniforms.atlas.value,meta.textures[src.texture])
    const idx=g.index.array
    assert.deepEqual(idx,read(idx.constructor,src.attrs[4]))
    triangles+=idx.length/3
    if(src.attrs[5])assert.deepEqual(g.attributes.uv.array,read(Float32Array,src.attrs[5]))
    const skip=c.kind==='shadow'||c.kind==='leaf'||
      (c.kind==='solid'&&c.texture>=0&&![11,12].includes(c.texture))
    if(skip){
      assert.equal(g.attributes.surfaceId,undefined)
      assert.equal(m.defines.DETAIL_SURFACE,undefined)
      if(c.kind==='solid')protectedMaps.add(c.texture)
      continue
    }
    assert.equal(m.defines.DETAIL_SURFACE,1)
    inspectFaces(g,totals)
    const ids=g.attributes.surfaceId.array
    const finish=g.attributes.finish.array
    for(let i=0;i<ids.length;i++){
      if(c.texture===12)assert.equal(ids[i],MAT.tile)
      if(c.kind==='road')assert.equal(ids[i],MAT.asphalt)
      if(ids[i]===MAT.roof)assert.ok(g.attributes.normal.getY(i)>.94&&g.attributes.position.getY(i)>5.25)
      if(ids[i]===MAT.wood&&finish[4*i+3]===181){
        const p=g.attributes.position
        assert.ok(c.bike<0&&Math.abs(p.getX(i))>7.35&&p.getY(i)<2.4&&p.getZ(i)>-168)
        varnish++
      }
      if(finish[4*i]||finish[4*i+1]||finish[4*i+2]){
        if(ids[i]===UNTREATED)continue
        assert.equal(ids[i],MAT.tile)
        assert.ok(Math.abs(g.attributes.position.getY(i)-.218)<.006)
        assert.ok(g.attributes.normal.getY(i)>.98)
        indoor++
      }
    }
  }
  assert.equal(triangles,1751745)
  assert.equal(protectedMaps.size,226)
  assert.ok(indoor>0)
  assert.ok(varnish>0)
  for(const [key] of SURFACES)assert.ok(totals[key]>0,key)
  console.log('Street triangles by layer',totals)
  const signGlows=[]
  const fronts=makeFronts(scene,chunks,meta.shops,cityMaterial(null,'solid',false,true,false),signGlows)
  assert.equal(new Set(fronts.map(c=>c.mesh.material)).size,1)
  const core=fronts.filter(c=>c.box.min.z>=-168.01&&c.box.max.z<=66.01)
  assert.equal(core.length,9)
  assert.equal(signGlows.filter(([,,z])=>z>=-168).length,46)
  assert.equal(fronts.length,11)
  assert.equal(signGlows.length,52)
  assert.ok(fronts.some(c=>c.box.min.z< -199&&c.box.min.x< -11&&c.box.max.x>13))
  assert.ok(fronts.some(c=>c.box.min.z>80&&c.box.max.x>43))
  let rails=0, maxDraws=0, maxLow=0
  for(const c of fronts){
    const g=c.mesh.geometry, a=g.attributes
    if(c.box.min.z<80)assert.ok(c.box.min.y>2.3)
    else assert.ok(c.box.min.y>1.19)
    assert.ok(c.large>0&&c.large<c.medium&&c.medium<g.index.count)
    assert.ok(g.index.array.every(i=>i<a.position.count))
    assert.ok(a.position.array.every(Number.isFinite))
    if(core.includes(c))assert.ok(a.surfaceId.array.includes(MAT.plastic))
    assert.ok(a.surfaceId.array.includes(MAT.metal))
    assert.ok(!c.mesh.material.transparent&&c.mesh.material.depthWrite)
    for(let i=0;i<a.position.count;i++){
      const x=a.position.getX(i),z=a.position.getZ(i)
      assert.ok(Math.abs(x)>5||z< -195||z>80)
      if(core.includes(c)&&Math.abs(a.position.getY(i)-3.0965)<.0001)rails++
    }
  }
  assert.equal(rails/12,meta.shops.length)
  for(let z=-200;z<=66;z++){
    const within=r=>fronts.filter(c=>Math.max(c.box.min.z-z,z-c.box.max.z)<r).length
    maxDraws=Math.max(maxDraws,within(53))
    maxLow=Math.max(maxLow,within(32))
  }
  assert.equal(maxDraws,6)
  assert.equal(maxLow,4)
  console.log('Facade draws before frustum culling',{maxDraws,maxLow})
  streetShadowStats(meta,[...chunks,...fronts])
  const rows=cartFittings(chunks,meta.stalls)
  assert.equal(rows.length,75)
  assert.equal(rows.reduce((sum,row)=>sum+row.plates,0),53)
  for(const {tops,doors,plates,metal,food,x,z,name} of rows){
    assert.deepEqual([tops,doors],[1,2],name)
    assert.equal(metal.length,10+2*plates)
    assert.ok(food.length>0&&food.length<=14,name)
    for(const [px,y,pz] of food){
      assert.ok(Math.abs(px-x)<.4&&Math.abs(pz-z)<.96&&y>=1.065&&y<1.38,name)
      assert.ok(Math.abs(y-1.132)>.003,name)
    }
    for(const [px,y,pz,,w,h,l] of metal){
      assert.ok(Math.abs(px-x)<.72&&Math.abs(pz-z)<1.15&&w>0&&h>0&&l>0,name)
      if(w===.018)assert.ok(l>1.3&&l<3.3,name)
    }
  }
  const props=new T.Scene()
  const update=addCartDetails(props,chunks,meta.stalls)
  assert.equal(props.children.length,2)
  for(const z of [25,0,-95,-180]){
    for(const fine of [true,false]){
      update(z,fine)
      for(const [i,mesh] of props.children.entries()){
        const range=i?(fine?8:4.5):(fine?14:8)
        const visible=rows.filter(s=>Math.abs(s.z-z)<=range)
        assert.equal(mesh.count,visible.reduce((n,s)=>n+(i?s.food:s.metal).length,0))
        assert.ok(mesh.instanceMatrix.array.every(Number.isFinite)&&!mesh.material.transparent)
        assert.ok(mesh.userData.skipReflection)
      }
    }
  }
  update(-481,true)
  assert.ok(props.children.every(m=>!m.visible&&!m.count))
})

test('harbor keeps merged topology, shifted cargo, 56 hull faces and all three plank decks',async()=>{
  const binary=fs.readFileSync('../resources/port/harbor.glb')
  const {scene}=await new GLTFLoader().parseAsync(binary.buffer.slice(binary.byteOffset,binary.byteOffset+binary.length),'')
  const g=mergeHarbor(scene),totals={}
  inspectFaces(g,totals)
  const {position:p,normal:n,surfaceId:ids}=g.attributes
  const indices=g.index.array
  assert.equal(indices.length,34044*3)
  let start=0,offset=0,shifted=0
  scene.traverse(mesh=>{
    if(!mesh.isMesh)return
    assert.equal(start<g.userData.structureCount,/^(Build|Detail|Facade)/.test(mesh.name))
    const src=mesh.geometry,points=src.attributes.position.clone().applyMatrix4(mesh.matrixWorld)
    for(let i=0;i<src.index.count;i++)assert.equal(indices[start+i],src.index.getX(i)+offset)
    for(let i=0;i<points.count;i++){
      const x=points.getX(i),z=points.getZ(i)
      const shift=mesh.name.startsWith('Detail')?cargoShift(x,z):0
      if(shift)shifted++
      assert.equal(p.getX(i+offset),x)
      assert.equal(p.getZ(i+offset),Math.fround(z+shift))
      if(/^(Bush|Round|Pine|Far)/.test(mesh.name))assert.equal(ids.getX(i+offset),UNTREATED)
      if(mesh.name.startsWith('Ground'))assert.notEqual(ids.getX(i+offset),MAT.wood)
    }
    offset+=points.count
    start+=src.index.count
  })
  assert.ok(shifted>0)
  assert.equal(offset,p.count)
  const decks=[0,0,0]
  let boat=0,breakwater=0
  const hull={wood:0,glass:0,metal:0}
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2]
    if([a,b,c].every(j=>Math.abs(p.getX(j)-45)<=2.35&&Math.abs(p.getZ(j)-12)<=4.5&&p.getY(j)>=-.8)){
      boat++
      const id=ids.getX(a)
      hull[SURFACES[id][0]]++
      if(id===MAT.wood)assert.ok(n.getY(a)>.9&&(p.getY(a)+p.getY(b)+p.getY(c))/3<.8)
      if(id===MAT.glass)assert.ok(p.getY(a)<1.8&&g.attributes.pigment.getZ(a)>g.attributes.pigment.getY(a))
    }
    if([a,b,c].every(j=>p.getX(j)>57&&p.getZ(j)>0&&p.getY(j)<1.2)&&ids.getX(a)!==UNTREATED){
      assert.equal(ids.getX(a),MAT.concrete)
      breakwater++
    }
    const z=p.getZ(a)
    if(z<=0||z>26.3||Math.abs(p.getY(a)-1.64)>.005||n.getY(a)<.9)continue
    const j=[-22,2,28].findIndex(x=>Math.abs(p.getX(a)-x)<1.85)
    if(j<0)continue
    assert.equal(ids.getX(a),MAT.wood)
    decks[j]++
  }
  assert.deepEqual(decks,[94,94,94])
  assert.equal(boat,56)
  assert.deepEqual(hull,{wood:3,glass:10,metal:43})
  assert.ok(breakwater>=500)
  for(const key of ['roof','stucco','concrete','wood','glass','metal'])assert.ok(totals[key]>0)
  console.log('Harbor triangles by layer (prior to road overlay)',totals)
})

test('CC0 channels occupy five additional layers without replacing shared materials',()=>{
  assert.deepEqual(STREET_LAYERS,['asphalt','concrete','stucco','wood','metal'])
  const jpg=fs.readFileSync('streetScans.jpg')
  assert.equal(jpg.readUInt16BE(),0xffd8)
  assert.equal(jpg.readUInt16BE(jpg.length-2),0xffd9)
  for(const size of [128,256]){
    const start=STREET_FIRST*size*size*4
    const original={color:new Uint8Array(start).fill(17),data:new Uint8Array(start).fill(47)}
    const pixels=new Uint8Array(3*size*size*STREET_LAYERS.length*4)
    for(let y=0;y<size*STREET_LAYERS.length;y++){
      for(let x=0;x<size*3;x++){
        const i=4*(y*size*3+x)
        pixels.set([Math.floor(y/size)+Math.floor(x/size)*20,x%size,y%size,255],i)
      }
    }
    const out=appendStreetScans(size,original,pixels)
    for(const key of ['color','data'])assert.deepEqual(out[key].subarray(0,start),original[key])
    for(let k=0;k<5;k++)for(const y of [0,39,size-1]){
      const i=start+4*((k*size+y)*size+12)
      assert.deepEqual([...out.color.subarray(i,i+4)],[k,12,y,k+40])
      assert.deepEqual([...out.data.subarray(i,i+3)],[k+20,12,y])
    }
  }
})

test('shared material mapping covers roads, walls, roofs, wood and metal, excluding glass and plastic',()=>{
  for(const [id,kind] of Object.entries({asphalt:'asphalt',concrete:'concrete',tile:'concrete',brick:'stucco',
    stucco:'stucco',wood:'wood',metal:'metal',roof:'metal'}))
    assert.equal(scanIndices[MAT[id]],SCAN[kind])
  for(const k of ['glass','plastic'])assert.equal(scanIndices[MAT[k]],MAT[k])
  const street=cityMaterial(new T.Texture(),'road',false,true)
  const port=portMaterial(street.uniforms,new T.Texture())
  for(const m of [street,port]){
    assert.match(m.fragmentShader,/materialMap\(layer\)/)
    assert.ok(m.fragmentShader.includes('int[10]('+scanIndices.join(',')+')'))
    assert.ok(!m.transparent&&m.depthWrite)
  }
  assert.match(port.fragmentShader,/receiving.*roadBed\|\|deck\|\|wallSlab\|\|moleSlab/)
  assert.match(port.fragmentShader,/surfaceDetail<\.5&&k!=0/)
})

test('night grade reaches the street ends, harbor and threshold, then softens indoors',()=>{
  for(const z of [-570,-507,-476,-200,-168,-155,0,50,65,95])
    for(const x of [-12,0,6,28])assert.equal(streetWeight({x,z}),1)
  for(const s of [-1,1]){
    assert.equal(streetWeight({x:s*7.34},true),1)
    const entry=streetWeight({x:s*7.8},true),inside=streetWeight({x:s*9.25},true)
    assert.ok(entry<1&&entry>inside&&inside>.4)
  }
})

test('all five warehouses and three pier light rows use one opaque batch and one halo draw',()=>{
  const scene=new T.Group(),glows=[]
  const u={...lightingUniforms(),night:{value:1},rain:{value:0},surfaceDetail:{value:1}}
  const mat=portMaterial(u,new T.Texture())
  const part=quayFronts(scene,mat,glows)
  const {mesh,large,medium}=part,g=mesh.geometry,a=g.attributes
  assert.equal(mesh.material,mat)
  assert.equal(scene.children.length,1)
  assert.ok(large>0&&large<medium&&medium<g.index.count)
  assert.ok(g.index.array.every(i=>i<a.position.count))
  for(const attr of Object.values(a))assert.ok(attr.array.every(Number.isFinite))
  assert.equal(bays.length,5)
  for(const {x,back,front} of bays){
    assert.ok(glows.some(([px,,pz])=>px===x&&pz<back))
    assert.ok(glows.some(([px,,pz])=>px===x&&pz>front))
  }
  for(const x of [-22,2,28])for(const side of [-1,1]){
    const caps=glows.filter(([px,,z])=>px===x+1.75*side&&z>0)
    assert.equal(caps.length,4)
  }
  const gradient={addColorStop(){}}
  globalThis.document={createElement:()=>({getContext:()=>({createRadialGradient:()=>gradient,fillRect(){}})})}
  try{
    const update=lights(scene,new T.Vector2(),u,glows)
    update(.4,-507)
    const halos=scene.children.filter(o=>o.isInstancedMesh&&o.material.transparent)
    assert.equal(halos.length,1)
    assert.equal(halos[0].count,45)
    assert.equal(halos[0].material.uniforms.streetZ.value,-507)
    assert.equal(halos[0].material.uniforms.detail,u.surfaceDetail)
    console.log('Quay geometry triangles (full, low)',g.index.count/3,medium/3)
  }finally{delete globalThis.document}
})
