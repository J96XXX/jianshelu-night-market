import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Texture,TextureLoader,AnimationClip} from 'three'
import {loadCrowdSkinPool} from '../../../crowdSkin.js'
import {peopleArchive} from '../tools/archive.cjs'

globalThis.self=globalThis
globalThis.Image=class{set src(_){this.height=1;queueMicrotask(()=>this.onload?.())}}
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
TextureLoader.prototype.load=()=>new Texture()

export const ids=['Female_Adult_02','Male_Adult_07','Business_Female_01','Construction_Male_02',
 'Chef_Female_01','Delivery_Male_01','Female_Adult_16','Police_Male_05','Female_Child_02']
export function clips(){
 const anim=JSON.parse(gunzipSync(readFileSync('rocketbox-anims.json.gz')))
 const result={}
 for(const data of anim.clips){
  const clip=AnimationClip.parse(data)
  result[clip.name]=clip
  const p=clip.tracks.find(t=>t.name==='Bip01_Pelvis.position').values
  for(let k=0;k<p.length;k+=3)p[k]=p[k+2]=0
 }
 return result
}
export const tag=textContent=>({textContent,remove(){}})
export function pool(templates=ids.slice(0,1)){
 return loadCrowdSkinPool(tag(peopleArchive(templates)),clips())
}
