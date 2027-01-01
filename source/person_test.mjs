// CPU regression tests. Stub only the browser image loader, then build real rigs.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {WebGLProgram} from 'three/src/renderers/webgl/WebGLProgram.js'
import {makeHero,firstPersonArm} from './hero.js'
import {makeActor} from './actors.js'
import {addPierFolk} from './pierFolk.js'
import {S,apparel} from './apparel.js'
import {makeUmbrella} from './rainGear.js'
import {attachNpcHumanHead} from './human.js'
import {tileNoise} from './personSurface.js'

T.TextureLoader.prototype.load=function(url){
  assert.ok(url.startsWith('data:image/webp;base64,'))
  return new T.Texture()
}
const actor=makeHero(()=>[])
const meshes=[]
actor.root.traverse(o=>{if(o.isMesh)meshes.push(o)})
const named=name=>actor.root.getObjectByName(name)
const face=named('hm08_face')
const jacket=meshes.filter(m=>m.material.color.getHex()===0x303137)
function sample(g,x,y,z){
  const {position:p,color:c}=g.attributes
  let nearest=Infinity,value
  for(let i=0;i<p.count;i++){
    const d=(p.getX(i)-x)**2+(p.getY(i)-y)**2+(p.getZ(i)-z)**2
    if(d<nearest){nearest=d;value=c.getW(i)}
  }
  return value
}

test('all three face shapes use the same anatomical finish, four cuts share the near LOD',()=>{
  const faces=new Set(),cuts=new Set()
  for(let i=1;i<=12;i++){
    const low=new T.Group()
    const {group,setHeadLod}=attachNpcHumanHead(new T.Group(),low,i,0xbe9075,0x46312e,i%3===1)
    const [skin,hair,eyes,brows]=group.children
    assert.ok(group.visible&&!low.visible)
    faces.add(skin.geometry)
    cuts.add(hair.geometry)
    assert.equal(eyes.children.length,2)
    assert.ok(brows.material.alphaTest>0&&hair.material.alphaTest>0)
    assert.equal(skin.material.normalMap,face.material.normalMap)
    assert.equal(skin.material.map,face.material.map)
    assert.equal(skin.geometry.attributes.color.count,skin.geometry.attributes.position.count)
    const probe=(x,y,z)=>sample(skin.geometry,x,y,z)
    const nose=probe(0,.041,-.115),forehead=probe(0,.122,-.098),cheek=probe(.043,.049,-.089)
    assert.ok(nose<forehead&&forehead<cheek&&cheek<probe(0,-.08,.04))
    for(const [near,helmet] of [[false,false],[true,true],[true,false]]){
      setHeadLod(near,helmet)
      assert.equal(group.visible,near&&!helmet)
      assert.equal(low.visible,!group.visible)
    }
  }
  assert.equal(faces.size,3)
  assert.equal(cuts.size,4)
  assert.equal(named('hm08_eyes').children.length,2)
  for(const part of ['hair','brows','eyes','face','l','r'])assert.ok(named('hm08_'+part))
})

test('finish channels survive r171 shader expansion on skin, jacket and boots',()=>{
  const noop=()=>{}
  const finished=meshes.filter(o=>o.geometry.attributes.color?.itemSize===4)
  assert.equal(finished.length,6)
  for(const o of finished){
    const m=o.material,g=o.geometry
    assert.ok(m.vertexColors&&!m.transparent&&g.attributes.color.normalized)
    assert.equal(g.attributes.color.count,g.attributes.position.count)
    const src=[]
    const gl={createProgram:noop,createShader:noop,attachShader:noop,compileShader:noop,linkProgram:noop,
      shaderSource:(_,s)=>src.push(s)}
    const lib=m.isMeshPhysicalMaterial?T.ShaderLib.physical:T.ShaderLib.standard
    const params={
      vertexShader:lib.vertexShader,fragmentShader:lib.fragmentShader,defines:m.defines,
      shaderType:m.type,shaderName:'Person',vertexColors:m.vertexColors,vertexAlphas:true,
      map:!!m.map,mapUv:'uv',normalMap:true,normalMapUv:'uv',normalMapTangentSpace:true,
      roughnessMap:!!m.roughnessMap,roughnessMapUv:'uv',clearcoat:m.clearcoat>0,
      skinning:!!o.isSkinnedMesh,opaque:true,precision:'highp',envMapCubeUVHeight:null,
      toneMapping:T.NoToneMapping,outputColorSpace:T.LinearSRGBColorSpace,
      numDirLights:1,numPointLights:2,numSpotLights:0,numSpotLightShadows:0,
      numDirLightShadows:1,numPointLightShadows:0,numSpotLightMaps:0,numSpotLightShadowsWithMaps:0,
      numRectAreaLights:0,numHemiLights:0,numLightProbes:0,numClippingPlanes:0,numClipIntersection:0
    }
    m.onBeforeCompile(params)
    new WebGLProgram({getContext:()=>gl},'',params,{})
    const [vert,frag]=src
    assert.match(vert,/#define USE_COLOR_ALPHA/)
    assert.match(frag,/roughnessFactor \*= vColor\.a/)
    assert.match(frag,/material\.clearcoatRoughness \*= mix/)
    assert.deepEqual((vert+frag).split('\n').filter(s=>/#include|undefined|NaN/.test(s)),[])
  }
})

test('cuffs, rear elbows and toe boxes are burnished and share dye and leather maps',()=>{
  assert.equal(jacket.length,3)
  const sleeves=jacket[1].geometry
  for(const s of [-1,1]){
    const polished=(x,y,z)=>sample(sleeves,s*x,y,z)
    assert.ok(polished(.252,.915,0)<polished(.252,1,0))
    assert.ok(polished(.2,1.15,.058)<polished(.2,1.15,-.058))
  }
  const boots=meshes.filter(o=>o.material.color.getHex()===0x1c1e24)
  assert.equal(boots.length,2)
  for(const boot of boots){
    const g=boot.geometry
    assert.ok(sample(g,0,-.037,-.164)<sample(g,0,0,.049))
    assert.equal(boot.material.normalMap,jacket[0].material.normalMap)
  }
  actor.dye(0x893957)
  for(const j of jacket)assert.equal(j.material.color.getHex(),0x893957)
  actor.dye(0)
  for(const j of jacket)assert.equal(j.material.color.getHex(),0x22242a)
})

test('periodic, mip-filtered maps and matching seam positions, weights and normals',async()=>{
  const noise=tileNoise(17,19,29)
  assert.ok(Math.abs(noise(.38,.71)-noise(1.38,-.29))<1e-10)
  const shirt=meshes.find(o=>o.isSkinnedMesh&&o.material.color.getHex()===0xf7f7f4)
  const pants=meshes.find(o=>o.isSkinnedMesh&&o.material.color.getHex()===0x1d1f26)
  assert.notEqual(shirt.material.normalMap,pants.material.normalMap)
  for(const [o,segments,rows] of [[shirt,24,8],[jacket[1],20,12],[pants,22,3]]){
    const attrs=o.geometry.attributes
    for(let r=0;r<rows;r++){
      const a=r*(segments+1),b=a+segments
      assert.ok(attrs.uv.getX(b)>attrs.uv.getX(a))
      for(const key of ['position','normal','skinIndex','skinWeight']){
        const attr=attrs[key]
        for(let k=0;k<attr.itemSize;k++)assert.equal(attr.getComponent(a,k),attr.getComponent(b,k))
      }
    }
  }
  globalThis.matchMedia=()=>({matches:true})
  const small=(await import('./hero.js?compact')).makeHero(()=>[])
  delete globalThis.matchMedia
  const textures=new Set()
  small.root.traverse(o=>{
    if(!o.isMesh)return
    for(const key of ['map','normalMap','roughnessMap']){
      const t=o.material[key]
      if(t?.isDataTexture)textures.add(t)
    }
  })
  for(const t of textures){
    assert.equal(t.wrapS,T.RepeatWrapping)
    assert.equal(t.minFilter,T.LinearMipmapLinearFilter)
    assert.ok(t.generateMipmaps&&t.image.width<=128)
  }
  assert.ok(textures.size>=6)
})

test('blink, carry, ride, skate and fishing keep finite bone transforms and normalized weights',()=>{
  for(const o of meshes.filter(m=>m.isSkinnedMesh)){
    const w=o.geometry.attributes.skinWeight
    for(let i=0;i<w.count;i++)assert.ok(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<1e-5)
  }
  const check=()=>{
    actor.root.updateMatrixWorld(true)
    actor.root.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite)))
    for(const o of [face,...jacket]){
      const v=o.getVertexPosition(0,new T.Vector3())
      assert.ok(Number.isFinite(v.lengthSq()))
    }
  }
  actor.pose(.075,.7,1,false,0,false,0,0)
  assert.ok(face.morphTargetInfluences[0]>.99)
  for(const kind of ['bag','cup']){actor.carryPose(kind,.8);check()}
  actor.pose(1,1,4,true,0,false,0,0,.4)
  assert.ok(named('hero_helmet').visible&&!named('hm08_hair').visible)
  const visor=named('hero_helmet').children[3].material
  assert.ok(!visor.transparent&&visor.roughness>=.15&&visor.clearcoat<.5&&visor.specularIntensity<1)
  check()
  actor.skate({speed:4,push:.3,steer:.2},1.6)
  assert.ok(!named('hero_helmet').visible&&named('hm08_hair').visible)
  check()
  for(const phase of ['cast','reel','caught']){
    actor.fishPose({phase,tension:.47,elapsed:.24,holding:true},2.2)
    check()
  }
})

test('street, staff, story, patrol and rider batches keep constant surface IDs per triangle',()=>{
  const seen=new Set(),kinds=new Set(),buffers=new Set()
  function inspect(mesh){
    if(mesh.material!==apparel||seen.has(mesh.geometry))return
    const g=mesh.geometry,tag=g.attributes.surfaceKind
    seen.add(g)
    for(const attr of [g.index,...Object.values(g.attributes)])buffers.add(attr)
    assert.equal(tag.count,g.attributes.position.count)
    const idx=g.index.array
    for(let i=0;i<idx.length;i+=3){
      const kind=tag.getX(idx[i])
      assert.equal(tag.getX(idx[i+1]),kind)
      assert.equal(tag.getX(idx[i+2]),kind)
      kinds.add(kind)
    }
  }
  const looks=Array.from({length:19},(_,i)=>i+1)
  const jobs={'':looks,cook:looks,rider:[7,8,9,10,11],patrol:[11],chen:[14],zhou:[11],linwan:[16],ajie:[5],angler:[2,5,12]}
  for(const [role,list] of Object.entries(jobs))for(const i of list){
    const h=makeActor(i,role)
    h.root.traverse(inspect)
    const hand=h.grip.parent.children.find(o=>o.isMesh).geometry
    // Both hands use the same skin colour. The left is bare. On the right
    // the bag handles pass through the grip, so position alone is ambiguous.
    const left=h.carry.parent.children.find(o=>o.isMesh).geometry
    const skin=new T.Color().fromBufferAttribute(left.attributes.color,0)
    assert.ok(left.attributes.surfaceKind.array.every(k=>k===S.skin))
    const type=hand.attributes.surfaceKind,tint=new T.Color()
    let skinCount=0
    for(let j=0;j<type.count;j++){
      const bare=tint.fromBufferAttribute(hand.attributes.color,j).equals(skin)
      assert.equal(type.getX(j)===S.skin,bare)
      if(bare)skinCount++
    }
    assert.equal(skinCount,left.attributes.position.count)
    if(role==='rider'){
      h.pose(0,0,0,true,0,false,0,0)
      assert.equal(h.head.getObjectByName('npc_hm08_head').visible,false)
      h.pose(1,0,0,false,0,false,0,0)
      assert.equal(h.head.getObjectByName('npc_hm08_head').visible,true)
    }
  }
  for(const k of Object.values(S))if(k!==S.grip)assert.ok(kinds.has(k))
  assert.ok([...buffers].reduce((n,a)=>n+a.array.byteLength,0)<5e6)
})

test('shared trim buffers switch separately and the officer uniform stays independent of Zhou',()=>{
  function torso(h){return h.head.parent.children.find(o=>o.isMesh)}
  const a=makeActor(11,'patrol'),b=makeActor(11,'patrol'),zhou=makeActor(11,'zhou')
  const full=torso(a).geometry
  assert.notEqual(full,torso(zhou).geometry)
  assert.equal(new T.Color().fromBufferAttribute(full.attributes.color,0).getHex(),0x1b2845)
  assert.equal(torso(b).geometry,full)
  a.setHeadLod(false)
  const far=torso(a).geometry
  assert.equal(far.index,full.index)
  assert.equal(far.attributes.position,full.attributes.position)
  assert.ok(far.drawRange.count<far.index.count)
  assert.equal(torso(b).geometry.drawRange.count,Infinity)
  a.setHeadLod(true)
  assert.equal(torso(a).geometry,full)
})

test('r171 expands the wardrobe shader and keeps weave out of the skin branch',()=>{
  const noop=()=>{},src=[]
  const gl={createProgram:noop,createShader:noop,attachShader:noop,compileShader:noop,linkProgram:noop,
    shaderSource:(_,s)=>src.push(s)}
  const params={...T.ShaderLib.standard,uniforms:{},defines:apparel.defines,shaderType:apparel.type,
    shaderName:'Wardrobe',vertexColors:true,opaque:true,precision:'highp',envMapCubeUVHeight:null,
    toneMapping:T.NoToneMapping,outputColorSpace:T.LinearSRGBColorSpace,numDirLights:1,numPointLights:2,
    numSpotLights:0,numSpotLightShadows:0,numDirLightShadows:1,numPointLightShadows:0,
    numSpotLightMaps:0,numSpotLightShadowsWithMaps:0,numRectAreaLights:0,numHemiLights:0,
    numLightProbes:0,numClippingPlanes:0,numClipIntersection:0}
  apparel.onBeforeCompile(params)
  assert.equal(params.uniforms.threadMap.value.image.data.length,128*128*4)
  new WebGLProgram({getContext:()=>gl},'',params,{})
  const [vert,frag]=src
  assert.match(vert,/vGarment=vec4\(position,surfaceKind\)/)
  assert.ok(frag.includes('kind<='+S.shoe+'.0')&&S.skin>S.shoe)
  const skin=frag.split('kind=='+S.skin+'.0){')[1].split('}')[0]
  assert.match(skin,/roughnessFactor/)
  assert.doesNotMatch(skin,/texture2D|threadMap|fold/)
  assert.deepEqual((vert+frag).split('\n').filter(s=>/#include|undefined|NaN/.test(s)),[])
})

test('pier hats and grips stay visible up close with face LOD and far culling with the bucket',()=>{
  const scene=new T.Group()
  let folk
  const update=addPierFolk(scene,{trackPier:roots=>{folk=roots}})
  assert.equal(folk.length,7)
  assert.equal(folk.filter(root=>root.position.x< -70).length,2)
  for(const root of folk.slice(0,3)){
    const {x,z}=root.position,head=root.getObjectByName('npc_hm08_head')
    const bucket=scene.getObjectByName('pierFolk').children.find(o=>o.name==='pier_bucket'&&Math.abs(o.position.z-z-.38)<.001)
    assert.ok(root.getObjectByName('stitched_cap'))
    let grip=false
    root.traverse(o=>{if(o.geometry?.attributes.surfaceKind?.array.includes(S.grip))grip=true})
    assert.ok(grip&&bucket.children[0].geometry.attributes.surfaceKind.array.includes(S.plastic))
    for(const [d,visible] of [[0,true],[.64,true],[.66,true],[21.99,true],[22.01,true],[57.99,true],[58.01,false]]){
      update(1,x+d,z)
      assert.equal(root.visible,visible)
      assert.equal(bucket.visible,d<58)
      if(visible)assert.equal(head.visible,d<22)
    }
  }
})

test('rain covers share maps and preserve anchors, FPS uses the original skin and dyed sleeve',()=>{
  const a=makeUmbrella(0x883322),b=makeUmbrella(0x883322)
  assert.ok(!a.visible&&a.position.equals(new T.Vector3(.14,1.46,-.04)))
  assert.equal(a.children.length,2)
  const cover=a.children[0]
  assert.equal(cover.geometry,b.children[0].geometry)
  assert.equal(cover.material,b.children[0].material)
  assert.ok(cover.material.bumpMap&&cover.material.roughnessMap)
  cover.geometry.computeBoundingBox()
  assert.ok(Math.abs(cover.geometry.boundingBox.max.x-.46)<1e-6)
  const original=named('hm08_r'),before=original.geometry.attributes.position.array.slice()
  const [hand,guard]=firstPersonArm(actor)
  assert.equal(hand.material,original.material)
  assert.notEqual(hand.geometry,original.geometry)
  assert.deepEqual(original.geometry.attributes.position.array,before)
  assert.equal(guard.material,jacket[0].material)
  actor.dye(0x3b4731)
  assert.equal(guard.material.color.getHex(),0x3b4731)
  actor.dye(0)
  assert.ok(new T.Box3().setFromObject(hand,true).intersectsBox(new T.Box3().setFromObject(guard,true)))
})
