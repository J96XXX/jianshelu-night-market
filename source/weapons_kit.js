// Official Kenney Blaster Kit (CC0 1.0) loader & normalizer for weapons 4-6.
import * as T from 'three'
import {finishGear} from './gearSurface.js'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {WEAPON_GLBS, unpackKenneyGLB} from './kenney_assets.js'

const loader=new GLTFLoader()
const SPECS=[
 {key:'rifle',scale:.86,pos:[0,.04,-.157],tint:null},
 {key:'pulse',scale:.84,pos:[0,.045,-.09],tint:0x55d8ff},
 {key:'cannon',scale:.92,pos:[0,.045,-.215],tint:0xffb84d}
]

const fpSyncCallbacks=[]
export function onKenneyWeaponsReady(cb){fpSyncCallbacks.push(cb)}

export function attachKenneyGuns(grip,guns){
 for(const spec of SPECS){
  const holder=new T.Group()
  holder.name='kenney_'+spec.key
  holder.visible=false
  grip.add(holder)
  guns.push(holder)
  const buf=unpackKenneyGLB(WEAPON_GLBS[spec.key],'blaster')
  loader.parse(buf,'',gltf=>{
   const model=gltf.scene
   model.scale.setScalar(spec.scale)
   model.position.set(...spec.pos)
   model.traverse(o=>{
    if(!o.isMesh)return
    if(o.material){
     o.material=finishGear(o.material.clone())
     if(spec.tint&&o.name.toLowerCase().includes('blaster')&&o.material.color){
      // Subtle sci-fi emissive accent strip on energy/shock weapons
      o.material.emissive=new T.Color(spec.tint)
      o.material.emissiveIntensity=.14
     }
    }
   })
   holder.add(model)
   for(const cb of fpSyncCallbacks)cb(guns.indexOf(holder),holder)
  },err=>console.warn('Kenney weapon parse failed',spec.key,err))
 }
}
