// Bake Quaternius' Blender armatures (FBX export) into a compact swim loop.
// One mesh per rig. Vertex colors act as palette keys for the six in-game fish.
import fs from 'node:fs'
import {FBXLoader} from 'three/examples/jsm/loaders/FBXLoader.js'
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js'
import * as T from 'three'
globalThis.FileReader=class{
 async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend?.()}
}
const folder='../resources/fish/'
for(let i=1;i<=3;i++){
 const model=new FBXLoader().parse(new Uint8Array(fs.readFileSync(folder+'FBX/Fish'+i+'.fbx')).buffer,'')
 const mixer=new T.AnimationMixer(model)
 const clip=model.animations[0]
 mixer.clipAction(clip).play()
 let m
 model.traverse(o=>{if(o.isSkinnedMesh)m=o})
 const count=m.geometry.attributes.position.count
 const colors=new Float32Array(count*3)
 for(const group of m.geometry.groups){
   const name=m.material[group.materialIndex].name
   const mask=name==='Outline'?[0,0,0]:['Bottom','Front','Stripes'].includes(name)?[0,1,0]:name==='Fins'?[0,0,1]:[1,0,0]
   for(let j=group.start;j<group.start+group.count;j++)colors.set(mask,j*3)
 }
 const g=new T.BufferGeometry(),samples=[],p=new T.Vector3()
 const bounds=new T.Box3()
 for(let j=0;j<10;j++){
   mixer.setTime(clip.duration*j/10)
   model.updateMatrixWorld(true)
   const pos=new Float32Array(count*3)
   for(let k=0;k<count;k++){
     m.getVertexPosition(k,p).applyMatrix4(m.matrixWorld)
     bounds.expandByPoint(p)
     p.toArray(pos,k*3)
   }
   samples.push(pos)
 }
 const mid=bounds.getCenter(p).toArray(),len=bounds.max.z-bounds.min.z
 // Quantize to submillimeter steps on a 1 m fish before gzip.
 for(const arr of samples)for(let j=0;j<arr.length;j++)arr[j]=Math.round((arr[j]-mid[j%3])/len*2048)/2048
 g.setAttribute('position',new T.BufferAttribute(samples[0],3))
 g.setAttribute('color',new T.BufferAttribute(colors,3))
 g.computeVertexNormals()
 g.morphTargetsRelative=true
 g.morphAttributes.position=samples.slice(1).map(frame=>new T.BufferAttribute(frame.map((v,j)=>v-samples[0][j]),3))
 const fish=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.37,metalness:.14}))
 fish.name='Quaternius_Fish_'+i
 const data=await new GLTFExporter().parseAsync(fish,{binary:true})
 fs.writeFileSync(folder+'fish'+i+'.glb',new Uint8Array(data))
 console.log(i,count,clip.name,clip.duration,data.byteLength)
}
