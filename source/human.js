import {unpackBytes} from './bytes.js'
import * as T from 'three'
import {fringe} from './fringe.js'
import assets from './person.js'
import {skinNormal,vertexFinish} from './personSurface.js'

const loader=new T.TextureLoader()
// This archive is only used by the procedural sample export.
let archive
const rawBin=()=>archive??=unpackBytes(assets.bin)
function readI16([off,len],scale){
 const src=new Int16Array(rawBin().buffer,rawBin().byteOffset+off,len/2)
 return Float32Array.from(src,n=>n/scale)
}
function readU16([off,len]){
 return new Uint16Array(rawBin().buffer.slice(rawBin().byteOffset+off,rawBin().byteOffset+off+len))
}
const texCache=new Map()
function getMap(key){
 if(!texCache.has(key)){
  const map=loader.load('data:image/webp;base64,'+assets.maps[key])
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  texCache.set(key,map)
 }
 return texCache.get(key)
}
const geoCache=new Map()
function getGeo(key,morphKey=null){
 const ck=morphKey?key+':'+morphKey:key
 if(geoCache.has(ck))return geoCache.get(ck)
 const a=assets.meta[key], g=new T.BufferGeometry()
 g.setIndex(new T.BufferAttribute(readU16(a.i),1))
 const pos=readI16(a.p,100000)
 if(morphKey&&a[morphKey]){
  const d=readI16(a[morphKey],100000)
  for(let i=0;i<pos.length;i++)pos[i]+=d[i]
 }
 // Comb the crown into a swept arc. Leave the hairline and ear roots fitted.
 if(key.startsWith('hair'))for(let i=0;i<pos.length;i+=3){
   const w=T.MathUtils.smoothstep(pos[i+1],.081,.19)
   pos[i]*=1+.055*w
   pos[i+1]+=w*(.002+.004*Math.sin(31*pos[i]+13*pos[i+2]))
   pos[i+2]+=w*.006
 }
 if(key==='l'||key==='r')for(let i=0;i<pos.length;i+=3){
   // Relax the palm. The outer fingers curl further than the index.
   const bend=T.MathUtils.smoothstep(-pos[i+1],.075,.185)
   const curl=bend*(.022+.016*T.MathUtils.smoothstep(pos[i+2],-.035,.044))
   pos[i]+=(key==='l'?1:-1)*curl
   pos[i+1]+=.32*bend*curl
 }
 g.setAttribute('position',new T.BufferAttribute(pos,3))
 g.setAttribute('uv',new T.BufferAttribute(readI16(a.u,30000),2))
 if(a.finish){
  const [off,len]=a.finish
  const finish=rawBin().slice(off,off+len)
  // Local occlusion under the brows, nose and lower lip survives flat light.
  for(let i=0,j=0;i<pos.length;i+=3,j+=4){
    const x=Math.abs(pos[i]),y=pos[i+1]
    if(pos[i+2]>-.067)continue
    const spot=(cx,cy,w,h)=>Math.exp(-(((x-cx)/w)**2+((y-cy)/h)**2))
    const lip=spot(.008,.005,.016,.007)
    const shade=1-.18*spot(.032,.088,.024,.012)-.16*spot(.007,.034,.016,.005)-.13*spot(.009,-.005,.018,.006)
    finish[j]*=shade;finish[j+1]*=shade-.14*lip;finish[j+2]*=shade-.085*lip
  }
  g.setAttribute('color',new T.BufferAttribute(finish,4,true))
 }
 g.computeVertexNormals()
 if(a.blink){
  g.morphTargetsRelative=true
  g.morphAttributes.position=[new T.BufferAttribute(readI16(a.blink,100000),3)]
 }
 geoCache.set(ck,g)
 return g
}
function part(key,opts={}){
 const a=assets.meta[key]
 const g=getGeo(key)
 const m=new T.MeshStandardMaterial({map:getMap(a.map),roughness:.62,envMapIntensity:.42,...opts})
 const mesh=new T.Mesh(g,m)
 mesh.name='hm08_'+key
 return mesh
}

// The face mask is in bind space. Only the high-detail head uses a micro normal.
function skinMaterial(tint=0xffffff){
 return vertexFinish(new T.MeshStandardMaterial({
  map:getMap(assets.meta.face.map),color:tint,
  normalMap:skinNormal(),normalScale:new T.Vector2(.19,.19),
  roughness:.65,envMapIntensity:.54
 }))
}
const hairSurface={roughness:.57,envMapIntensity:.39,alphaTest:.33,side:T.DoubleSide}
const browSurface={roughness:.78,envMapIntensity:.32,alphaTest:.145,side:T.DoubleSide}
const sharedCatchlightMat=new T.MeshBasicMaterial({color:0xfff7df})
const heroGlint=new T.SphereGeometry(.00088,7,5)
const npcGlint=new T.SphereGeometry(.0009,6,4)
function catchlights(eyes,geometry){
 for(const s of [-1,1]){
  const glint=new T.Mesh(geometry,sharedCatchlightMat)
  glint.position.set(s*.0304+.0016,.0784,-.09158)
  eyes.add(glint)
 }
}

export function dressHuman(head,left,right,bindSkinned){
 const scalp=part('hair',{...hairSurface,color:0x867e7a})
 const brows=part('brows',{...browSurface,color:0x857468})
 const eyes=part('eyes',{roughness:.24,envMapIntensity:.58})
 catchlights(eyes,heroGlint)
 scalp.add(fringe())
 head.add(scalp,brows,eyes)
 left.add(part('l'))
 right.add(part('r'))
 // Anchor the bottom of the neck at the chest. The face follows the head bone.
 const g=getGeo('face').clone()
 const m=skinMaterial()
 const weights=[],bones=[],pos=g.getAttribute('position')
 for(let i=0;i<pos.count;i++){
  const y=pos.getY(i)
  const top=T.MathUtils.smoothstep(y,-.078,-.033)
  const low=1-T.MathUtils.smoothstep(y,-.105,-.063)
  bones.push(2,3,4,0)
  weights.push(low,1-low-top,top,0)
 }
 g.translate(0,1.544,-.023)
 g.setAttribute('skinIndex',new T.Uint16BufferAttribute(bones,4))
 g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
 const face=bindSkinned(g,m)
 face.name='hm08_face'
 return {scalp,face}
}

const HAIR_KEYS=['hair','hair2','hair3','hair4']
const npcMatCache=new Map()
function cachedMat(key,mapKey,colorHex,opts){
 const ck=key+':'+colorHex
 if(!npcMatCache.has(ck)){
  npcMatCache.set(ck,key==='face'?skinMaterial(colorHex):new T.MeshStandardMaterial({map:getMap(mapKey),color:colorHex,roughness:.62,envMapIntensity:.42,...opts}))
 }
 return npcMatCache.get(ck)
}
const npcWireMat=new T.MeshStandardMaterial({color:0xc8a96e,metalness:.75,roughness:.28})
const npcRimGeo=new T.TorusGeometry(.0215,.0012,6,18)
const npcBridgeGeo=new T.BoxGeometry(.016,.0018,.0018)

export function attachNpcHumanHead(headBone,lowPolyFace,index,skinHex,hairHex,isFemale){
 const group=new T.Group()
 group.name='npc_hm08_head'
 group.position.set(0,.052,-.006)
 group.scale.setScalar(.915)

 const morph=isFemale?'soft':(index===14||index===11||index%5===0)?'mature':null
 const skinTint=new T.Color(skinHex).lerp(new T.Color(0xffffff),.46).getHex()
 const faceMesh=new T.Mesh(getGeo('face',morph),cachedMat('face',assets.meta.face.map,skinTint))

 const hairKey=index===14?'hair':isFemale?(index%2?'hair3':'hair4'):HAIR_KEYS[index%HAIR_KEYS.length]
 const hairMeta=assets.meta[hairKey]||assets.meta.hair
 const hairTint=new T.Color(hairHex).lerp(new T.Color(0xb8aea6),.38).getHex()
 const hairMesh=new T.Mesh(getGeo(hairMeta===assets.meta.hair?'hair':hairKey),cachedMat('hair_'+hairKey,hairMeta.map,hairTint,hairSurface))

 const eyesMesh=new T.Mesh(getGeo('eyes'),cachedMat('eyes',assets.meta.eyes.map,0xffffff,{roughness:.24,envMapIntensity:.55}))
 catchlights(eyesMesh,npcGlint)
 const browsMesh=new T.Mesh(getGeo('brows'),cachedMat('brows',assets.meta.brows.map,hairTint,browSurface))
 group.add(faceMesh,hairMesh,eyesMesh,browsMesh)

 // Distinct round wire glasses on watchmaker 老陈 (look 14) & selected citizens
 if(index===14||index%7===0){
  const gl=new T.Group()
  for(const s of [-1,1]){
   const rim=new T.Mesh(npcRimGeo,npcWireMat)
   rim.position.set(s*.030,.076,-.098)
   gl.add(rim)
  }
  const bridge=new T.Mesh(npcBridgeGeo,npcWireMat)
  bridge.position.set(0,.078,-.099)
  gl.add(bridge)
  group.add(gl)
 }

 headBone.add(group)
 function setHeadLod(near,helmeted=false){
  const show=!!near&&!helmeted
  // Both meshes start visible. Always synchronize the fallback on first use.
  group.visible=show
  if(lowPolyFace)lowPolyFace.visible=!show
 }
 // Start with sculpted head visible so story NPCs and close citizens look crisp immediately
 setHeadLod(true,false)
 function blink(t){
   if(!group.visible)return
   const cycle=(t+index*.53)%(3.4+.24*(index%6))
   faceMesh.morphTargetInfluences[0]=cycle<.155?Math.sin(cycle*Math.PI/.155)**2:0
 }
 return {group,setHeadLod,blink}
}
