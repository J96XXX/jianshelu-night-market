import {loadPackedModel} from './packedModel.js'
import * as T from 'three'
import {finishFish} from './fishFinish.js'

// Quaternius' three CC0 animated fish. Each species reuses a rig, with a
// different palette and shape. Keep the swim clip, including fin movement.
const looks={
 yellow_croaker:[0,.98,0xf4b940,0xffeb9a,0],
 sea_bream:[1,.8,0x375167,0xa6d5db,1],
 hairtail:[0,.49,0x8db3cd,0xeffaff,2],
 sea_bass:[0,1.04,0x447879,0xd6ded0,3],
 grouper:[2,.92,0xa64f2c,0xf2bf73,4],
 red_snapper:[1,.91,0xe65041,0xffae83,5]
}
function dressFish(fish){
 const p=fish.geometry.attributes.position
 const sphere=new T.SphereGeometry(1,10,7)
 const gold=new T.MeshStandardMaterial({color:0xffdda1,metalness:.2,roughness:.25})
 const dark=new T.MeshBasicMaterial({color:0x111728})
 const glint=new T.MeshBasicMaterial({color:new T.Color(2,2,2)})
 const v=new T.Vector3()
 let mouth=0
 for(let j=1;j<p.count;j++)if(p.getZ(j)>p.getZ(mouth))mouth=j
 const mounts=[-1,1].map(s=>{
   const rim=new T.Mesh(sphere,gold),iris=new T.Mesh(sphere,dark),shine=new T.Mesh(sphere,glint)
   const base=new T.Group()
   fish.add(base)
   base.add(rim,iris,shine)
   rim.scale.set(.014,.027,.027)
   iris.position.x=.009*s
   iris.scale.set(.009,.019,.019)
   shine.position.set(.018*s,.007,.006)
   shine.scale.setScalar(.005)
   let vertex=0,d=Infinity
   for(let i=0;i<p.count;i++){
     if(p.getX(i)*s<.01)continue
     const k=(p.getY(i)-.026)**2+(p.getZ(i)-.345)**2
     if(k<d){vertex=i;d=k}
   }
   return {base,vertex,s}
 })
 return (line,bobber)=>{
   for(const {base,vertex,s} of mounts){
     fish.getVertexPosition(vertex,base.position)
     base.position.x+=s*.003
   }
   if(!line.visible)return
   const a=line.geometry.attributes.position
   fish.localToWorld(fish.getVertexPosition(mouth,v))
   a.setXYZ(1,v.x,v.y,v.z)
   bobber.getWorldPosition(v)
   a.setXYZ(0,v.x,v.y,v.z)
   a.needsUpdate=true
 }
}

export async function loadCatches(scene){
 const leader=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]),new T.LineBasicMaterial({color:0xffefbc,transparent:true,depthWrite:false,opacity:.56}))
 leader.frustumCulled=false
 leader.visible=false
 scene.add(leader)
 const el=document.getElementById('fishModels')
 const assets=await Promise.all(JSON.parse(el.textContent).map(async (data,rig)=>{
   const gltf=await loadPackedModel(data)
   const obj=gltf.scene
   const fish=obj.children[0]
   if(!fish.isMesh||fish.morphTargetInfluences?.length!==9)throw Error('鱼模型缺少游泳动作')
   fish.material.side=T.DoubleSide
   fish.frustumCulled=false
   fish.visible=false
   scene.add(fish)
   return {group:fish,kind:finishFish(fish,rig),details:dressFish(fish),mask:fish.geometry.attributes.color.array.slice(),clock:0}
 }))
 el.remove()
 const target=new T.Vector3()
 const origin=new T.Vector3()
 let current=null,model=null
 function select(fish){
   if(model)model.group.visible=false
   current=fish
   model=null
   if(!fish)return
   const [index,hueScale,top,bottom,pattern]=looks[fish.id]
   model=assets[index]
   model.kind.value=pattern
   const length=(.62+Math.sqrt(fish.kg)*.21)*(fish.id==='hairtail'?1.34:1)
   model.group.scale.set(length,hueScale*length,length)
   const colors=model.group.geometry.attributes.color
   const palette=[top,bottom,fish.color,0x402820].map(c=>new T.Color(c))
   const m=model.mask
   for(let i=0;i<m.length;i+=3){
     palette[m[i]?0:m[i+1]?1:m[i+2]?2:3].toArray(colors.array,i)
   }
   colors.needsUpdate=true
 }
 return function update(f,dt,time,bobber,camera){
   const show=f&&(f.phase==='caught'||f.phase==='reel'&&f.progress>.45)
   // Keep the palette uploaded while the same fish dips below the surface.
   if(!show&&model&&f?.phase==='reel'&&current===f.fish){
     model.group.visible=leader.visible=false
     return
   }
   const fish=show?f.fish:null
   if(fish!==current)select(fish)
   leader.visible=!!model&&f?.phase==='caught'
   if(!model)return
   const {group}=model
   const caught=f.phase==='caught'
   group.visible=true
   model.clock=(model.clock+dt*(caught?1.25:2.6)*10/(31/24))%10
   const i=Math.floor(model.clock),u=model.clock-i
   const weights=group.morphTargetInfluences
   weights.fill(0)
   if(i>0)weights[i-1]=1-u
   if(i<9)weights[i]=u
   if(!caught){
     bobber.getWorldPosition(group.position)
     group.position.y+=Math.sin(f.elapsed*7)*.15+.015
     group.position.x+=Math.sin(time*6)*.16
     group.rotation.set(.04,Math.PI+.68*Math.sin(time*4),-.18)
     model.details(leader,bobber)
     origin.copy(group.position)
     return
   }
   // Land the fish in view, with its motion continuous from the water.
   const a=Math.min(1,f.elapsed/.72)
   const w=2*Math.tan(T.MathUtils.degToRad(camera.fov*.5))*camera.aspect
   const depth=Math.max(2.05,1.88/w)
   target.set(Math.min(.47,w*.225),.115+.035*Math.sin(time*2.3),-depth).applyMatrix4(camera.matrixWorld)
   group.position.lerpVectors(origin,target,1-(1-a)**3)
   group.position.y+=Math.sin(a*Math.PI)*.7
   group.rotation.order='YXZ'
   group.rotation.set(-.47*a+.09*Math.sin(time*2),Math.PI*(1-.5*a)+.25*Math.cos(time*1.5),.06*Math.sin(time*3))
   model.details(leader,bobber)
 }
}
