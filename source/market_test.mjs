// CPU regressions for material sharing, item transforms and street decorations.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {makeFood} from './food.js'
import {foodTone,menuFor} from './goods.js'
import {detailMaps,prepareDetails} from './detailMaps.js'
import fs from 'node:fs'

const surfaces=['lamp','dew','bag','kraft','char','broth','crepe','paint','post','stone']
test('both device tiers share linear maps and preserve droplet and lantern gradients',async()=>{
  for(const compact of [false,true]){
    const kit=compact?await import('./detailMaps.js?compact'):{detailMaps,prepareDetails}
    await kit.prepareDetails(compact)
    let bytes=0
    for(const name of surfaces){
      const result=kit.detailMaps(name)
      assert.equal(result,kit.detailMaps(name))
      const {map,bumpMap,roughnessMap}=result
      const {data,width,height}=map.image
      assert.equal(height,compact?80:128)
      assert.ok(map.generateMipmaps&&map.wrapS===T.RepeatWrapping)
      assert.equal(map.colorSpace,T.NoColorSpace)
      bytes+=data.byteLength
      if(name==='lamp'){
        assert.equal(bumpMap,undefined)
        const center=width*height*2
        assert.ok(data[center]>2*data[0])
      }else{
        assert.equal(bumpMap,roughnessMap)
        assert.equal(bumpMap.format,T.RGFormat)
        const rg=bumpMap.image.data
        bytes+=rg.byteLength
        assert.equal(rg.length,width*height*2)
        for(const k of [0,1])assert.ok(rg.some((v,i)=>i%2===k&&v!==rg[k]),name)
      }
      if(name==='dew'){
        assert.ok(data.some((a,i)=>i%4===3&&a>160))
        assert.ok(data.some((a,i)=>i%4===3&&a<85))
      }
    }
    assert.ok(bytes<(compact?500000:1250000))
  }
})

test('three bounded palettes per kind reuse geometry with independent grip transforms',()=>{
  for(const kind of ['tea','skewer','bowl','wrap','bag']){
    const base=makeFood(kind)
    assert.ok(base.children.length<=10)
    const colors=new Set()
    for(let tone=0;tone<3;tone++){
      const model=makeFood(kind,tone),copy=makeFood(kind,tone)
      assert.notEqual(model,copy)
      model.position.set(1,2,3)
      assert.equal(copy.position.length(),0)
      assert.equal(copy.scale.x,1)
      colors.add(model.children.map(m=>m.material.color.getHexString()).join('/'))
      model.children.forEach((mesh,i)=>{
        assert.equal(mesh.geometry,base.children[i].geometry)
        assert.equal(mesh.material,copy.children[i].material)
        assert.ok(mesh.userData.receiveOnly&&mesh.receiveShadow)
        assert.ok(mesh.geometry.getAttribute('uv'))
        mesh.geometry.computeBoundingSphere()
        assert.ok(Number.isFinite(mesh.geometry.boundingSphere.radius))
      })
    }
    assert.equal(colors.size,3)
  }
  const tea=menuFor({name:'奶茶'})
  assert.deepEqual(tea.map(foodTone),[0,1,2,2])
  assert.deepEqual(tea.map(g=>[g.kind,g.cost,g.hp]),[['tea',9,24],['tea',6,16],['tea',7,18],['tea',13,34]])
})

test('original sign lettering, opaque lamps and one instanced glow batch',async()=>{
  const labels=[]
  const gradient={addColorStop(){}}
  const canvas={createRadialGradient:()=>gradient,createLinearGradient:()=>gradient,
    beginPath(){},lineTo(){},stroke(){},fillRect(){},fillText:(...args)=>labels.push(args)}
  const prior=globalThis.document
  globalThis.document={
    createElement:()=>({getContext:()=>canvas}),
    getElementById:()=>({textContent:fs.readFileSync('../resources/port/collision.json','utf8'),remove(){}})
  }
  try{
    const {lightingUniforms}=await import('./lighting.js')
    const {decorate}=await import('./atmosphere.js')
    const scene=new T.Scene(),uniforms={...lightingUniforms(),night:{value:1},rain:{value:0}}
    const update=decorate({scene,stalls:[[3,20,'茶']],uniforms})
    update(1,25)
    // Raycast the actual end decorations. A code-string check alone misses
    // posts under renamed constants and visible bars without a wall collider.
    scene.updateMatrixWorld(true)
    for(let i=-24;i<=24;i++){
      const ray=new T.Raycaster(new T.Vector3(i/4,1.6,65.32),new T.Vector3(0,-1,0),0,1.55)
      assert.equal(ray.intersectObject(scene).length,0,'street exit prop at '+i/4)
    }
    const north=new T.Raycaster(new T.Vector3(0,1.6,-195.35),new T.Vector3(0,-1,0),0,1.55)
    assert.ok(north.intersectObject(scene).length>0,'opposite end retained')
    assert.deepEqual(labels,[['城 市 烟 火 气    ·    最 抚 老 城 味',1024,264,1820],['丰 城     /     建 设 路 夜 市',1024,367]])
    const roofs=scene.getObjectByName('入口远楼与屋顶')
    assert.ok(roofs.isInstancedMesh&&roofs.count===118)
    assert.equal(roofs.instanceColor.count,roofs.count)
    assert.ok(!roofs.material.transparent)
    const lights=scene.children.filter(m=>m.isInstancedMesh&&m.material.transparent)
    assert.equal(lights.length,1)
    assert.equal(lights[0].count,18*9+46+1)
    assert.equal(lights[0].material.depthWrite,false)
    assert.equal(lights[0].material.uniforms.streetZ.value,25)
    // Keep the no-cooking case above. Hot stalls add just one batch.
    const hot=new T.Scene()
    const detail=uniforms.surfaceDetail={value:1}
    uniforms.time={value:1}
    const cook=decorate({scene:hot,stalls:[[3,20,'烤串'],[-3,26,'铁板']],uniforms})
    const vapour=hot.children.filter(m=>m.isInstancedMesh&&m.material.uniforms?.mistMap)
    assert.equal(vapour.length,1)
    const [steam]=vapour
    assert.equal(steam.material.depthWrite,false)
    assert.equal(steam.userData.skipReflection,true)
    cook(1,25)
    assert.equal(steam.count,12)
    assert.ok(steam.instanceMatrix.array.every(Number.isFinite))
    detail.value=0
    cook(1,25)
    assert.equal(steam.count,6)
    cook(1,50)
    assert.equal(steam.visible,false)
    const lanterns=scene.children.find(m=>m.material?.map===detailMaps('lamp').map)
    assert.equal(lanterns.count,36)
    assert.equal(lanterns.material.transparent,false)
    const bulbs=scene.children.find(m=>m.count===342)
    const palette=bulbs.instanceColor.array
    assert.ok(palette.some((c,i)=>i%3===0&&c>palette[i+2]))
    assert.ok(palette.some((c,i)=>i%3===0&&c<palette[i+2]))
    for(const m of scene.children.filter(m=>m.isInstancedMesh)){
      assert.ok(m.instanceMatrix.array.every(Number.isFinite))
      if(m.instanceColor)assert.ok(m.instanceColor.array.every(Number.isFinite))
    }
  }finally{
    globalThis.document=prior
  }
})
