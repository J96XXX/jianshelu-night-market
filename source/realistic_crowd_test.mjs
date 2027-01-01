import {comparisonModels} from './assets/people/qa/compare.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,statSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {loadCrowdSkinPool} from './crowdSkin.js'
import {readFileSync as readText} from 'node:fs'

globalThis.self=globalThis
globalThis.Image=class{set src(v){this.width=1;this.height=1;queueMicrotask(()=>this.onload?.())}}
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
T.TextureLoader.prototype.load=()=>new T.Texture()

const candidate=process.env.CROWD_CANDIDATE||'../../outputs/丰城建设路夜市-全员写实版.html'
const html=readFileSync(candidate,'utf8')
const tag=id=>html.match(new RegExp(`<script[^>]+id="${id}"[^>]*>([\\s\\S]*?)</script>`))?.[1]?.trim()

const fullCast=tag('voices')?.includes('M/voice-patrol-01')
const identities=['Female_Adult_02','Male_Adult_07','Business_Female_01','Construction_Male_02',
 'Chef_Female_01','Delivery_Male_01','Female_Adult_16']
if(fullCast)identities.push('Police_Male_05','Female_Child_02')

test('全员写实候选包离线、体积受控并嵌入共享模型池',()=>{
 const size=statSync(candidate).size
 // Preserve the historical seven-template cap. Charge the full cast only
 // for the two added models and the exact accepted voice payload delta.
 let extension=0
 if(fullCast){
   const voices=tag('voices')
   assert.deepEqual(JSON.parse(voices),JSON.parse(readFileSync('../cast-voices.json','utf8')))
   const models=tag('crowdModels')
   extension=Buffer.byteLength(voices)-statSync('../voices.json').size+
     Buffer.byteLength(models)-Buffer.byteLength(JSON.stringify(JSON.parse(models).slice(0,7)))
   assert.ok(extension>0&&extension<=3_224_000)
   assert.ok(size<=42_000_000)
 }
 assert.ok(size-extension<=41_500_000)
 assert.doesNotMatch(html,/<script[^>]+src=/)
 const models=comparisonModels(tag('crowdModels'))
 assert.deepEqual(models.map(x=>x.id),identities)
 assert.equal(models.length,identities.length)
 for(const model of models){
  const bytes=gunzipSync(Buffer.from(model.data,'base64'))
  assert.ok(bytes.slice(0,4).equals(Buffer.from('glTF')))
  if(fullCast)assert.ok(bytes.equals(readFileSync('../resources/rocketbox/low/'+model.id+'.low.glb')))
 }
 assert.match(html,/animHz/)
 assert.match(html,/rocketbox_pedestrian/)
 const actionSource=readText('action.js','utf8')
 // Zero required arguments. Optional batches share the same compile pass.
 assert.match(actionSource,/function prewarm\((?:\.\.\.\w+)?\)/)
 assert.match(actionSource,/renderer\?\.compile/)
 assert.match(actionSource,/sparkShower/)
 const citySource=readText('city.js','utf8')
 assert.match(citySource,/Math\.min\(2,devicePixelRatio/)
 assert.match(citySource,/compatibilityFallback/)
})

test('共享 Rocketbox 池覆盖摊主、行人、骑手和巡逻角色',async()=>{
 const models=tag('crowdModels')
 const anim=JSON.parse(gunzipSync(Buffer.from(tag('heroAnimations'),'base64')))
 const clips=Object.fromEntries(anim.clips.map(data=>[data.name,T.AnimationClip.parse(data)]))
 const pool=await loadCrowdSkinPool({textContent:models,remove(){}},clips)
 assert.equal(pool.templates.size,identities.length)
 for(const [i,role] of [[0,'cook'],[1,'rider'],[2,'patrol'],[3,''],[4,'zhou'],[5,'linwan']]){
  const actor=pool.create(i,role)
  const skins=[]
  actor.root.traverse(o=>{if(o.isSkinnedMesh)skins.push(o)})
  assert.ok(skins.length>=2&&skins.length<=3)
  assert.ok(skins.every(o=>o.skeleton.bones.length===80))
  actor.pose(1.2,.7,1.4,false,0,false,0,0)
  actor.perform(1.2,.7,1.4,{talk:true})
  actor.posture(0,.1,0,0)
  actor.root.updateMatrixWorld(true)
  actor.root.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite)))
  const root=actor.root,bone=skins[0].skeleton.bones[20]
  const before=bone.matrixWorld.clone(),expected=before.clone()
  root.visible=false
  root.position.x+=7
  root.updateMatrixWorld(true)
  assert.ok(bone.matrixWorld.equals(before),'hidden actors skip skeleton propagation')
  root.visible=true
  root.updateMatrixWorld()
  expected.elements[12]+=7
  assert.ok(bone.matrixWorld.elements.every((v,k)=>Math.abs(v-expected.elements[k])<1e-6),'first visible pose uses current position')
  // An explicit IK query still works during initialization and between frames.
  root.visible=false
  root.position.z+=3
  root.updateWorldMatrix(true,true)
  assert.ok(Math.abs(bone.matrixWorld.elements[14]-before.elements[14]-3)<1e-6)
 }
})
