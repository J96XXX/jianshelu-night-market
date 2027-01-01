// Archive loader, only used by the source-asset regression.
// Official Kenney Car Kit (CC0 1.0) loader & normalizer for drivable & emergency night-market vehicles.
import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {PART,motorMaterial,signalLens} from './vehicleSurface.js'
import {VEHICLE_GLBS, VEHICLE_FINISH, unpackKenneyGLB} from './kenney_assets.js'

const loader=new GLTFLoader()
const SCALES={pickup:1.26,harborVan:1.27,sports:1.42,taxi:1.38,delivery:1.28,police:1.40,ambulance:1.34}

// Three door edges in local Z and the reflective tape style. A repeated
// edge indicates a single door. The wheels rotate in their own local space.
const PANELS={
 sports:[-.49,-.49,.52,0], taxi:[-.61,-.04,.6,0],
 delivery:[-.58,.42,1.09,1], pickup:[.22,.22,.96,1],
 police:[-.66,-.07,.64,2], ambulance:[-.5,.42,1.08,3],
 harborVan:[-.82,.04,.83,1]
}

function finishModel(model,kind,signals){
 const {axle,runs}=VEHICLE_FINISH[kind]
 model.traverse(o=>{
  if(!o.isMesh)return
  const g=o.geometry, parts=new Uint8Array(g.attributes.position.count)
  let cursor=0
  for(const [role,count] of runs[o.name]){
   parts.fill(PART[role],cursor,cursor+count)
   cursor+=count
  }
  g.setAttribute('motorPart',new T.BufferAttribute(parts,1))
  const origin=o.name.startsWith('wheel-')?new T.Vector3():o.position.clone()
  // Keep the original GLTF map and UV transform. Per-mesh materials share
  // the program and texture, with their own offset and vehicle light pair.
  o.material=motorMaterial(o.material.clone(),null,{axle,origin,signals,doors:PANELS[kind]})
 })
}

export function makeKenneyCar(kind){
 const root=new T.Group()
 root.name='kenney_car_'+kind
 const wheels=[]
 const steering=new T.Group()
 steering.name='turning'
 root.add(steering)
 const scale=SCALES[kind]||1.38
 const buf=unpackKenneyGLB(VEHICLE_GLBS[kind],'car')
 loader.parse(buf,'',gltf=>{
  const model=gltf.scene
  model.rotation.y=Math.PI // Kenney cars face +Z; rotate to -Z forward
  model.scale.setScalar(scale)
  model.updateMatrixWorld(true)
  const box=new T.Box3().setFromObject(model)
  model.position.y-=box.min.y
  const seen=new Set()
  model.traverse(o=>{
   if(o.name&&o.name.startsWith('wheel-')&&!seen.has(o.name)){
    seen.add(o.name)
    wheels.push(o)
   }
  })
  // Use the kit's actual lamp surfaces. Only the ambulance needs a
  // separate rear stop lens on its printed red panels.
  if(kind==='ambulance'){
   const tail=signalLens(new T.Color(2.2,.2,.14))
   for(const side of [-1,1]){
    const lamp=new T.Mesh(new T.BoxGeometry(.11,.085,.024),tail)
    lamp.position.set(side*.593*scale,model.position.y+.48*scale,1.601*scale)
    root.add(lamp)
   }
  }
  if(kind==='police'||kind==='ambulance'){
   const isPolice=kind==='police'
   // Wrap the original roof bar at its measured height, avoiding a second
   // bar floating above the roof. Retain independent pulse and glow meshes.
   const barY=model.position.y+(isPolice?1.25:1.35)*scale
   const barZ=-(isPolice?.10:.70)*scale
   const half=(isPolice?.35:.4)*scale
   const base=new T.Mesh(new T.BoxGeometry(2*half+.04,.042,.218*scale),new T.MeshStandardMaterial({color:0x1a1e26,roughness:.5,metalness:.5}))
   base.position.set(0,barY-.045*scale,barZ)
   const cap=new T.BoxGeometry(half,.106*scale,.205*scale)
   const lLamp=new T.Mesh(cap,signalLens(new T.Color(.3,.06,.06)))
   lLamp.position.set(-half*.51,barY,barZ)
   const rLamp=new T.Mesh(cap,signalLens(isPolice?new T.Color(.05,.1,.3):new T.Color(.25,.24,.22)))
   rLamp.position.set(half*.51,barY,barZ)
   const glowL=new T.Mesh(new T.SphereGeometry(.42,10,8),new T.MeshBasicMaterial({color:0xff3333,transparent:true,opacity:.24,blending:T.AdditiveBlending,depthWrite:false}))
   glowL.position.copy(lLamp.position);glowL.visible=false
   const glowR=new T.Mesh(new T.SphereGeometry(.42,10,8),new T.MeshBasicMaterial({color:isPolice?0x3399ff:0xfff2d2,transparent:true,opacity:.24,blending:T.AdditiveBlending,depthWrite:false}))
   glowR.position.copy(rLamp.position);glowR.visible=false
   root.add(base,lLamp,rLamp,glowL,glowR)
   root.userData.isPolice=isPolice
   root.userData.beacons=[lLamp,rLamp,glowL,glowR]
  }
  finishModel(model,kind,root.userData.beacons)
  root.add(model)
 },err=>console.warn('Kenney car parse failed',kind,err))
 return {root,wheels,steering}
}
