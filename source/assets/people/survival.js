import {gunzipSync} from 'three/addons/libs/fflate.module.js'
import {expand} from './archive.js'
import {parseModel} from '../../packedModel.js'

// The incoming asset must already be reduced and retargeted. Inspect GLB
// metadata before decoding images, and keep the live player untouched on failure.
export const survivalVersion='survival-bip01-v1'
const bodyName='Survival_body'
export function unpackHero(text){
 return gunzipSync(expand(text))
}
export function bundledHero(text){
 return survivalModel({version:survivalVersion,bodyMaterial:bodyName,glb:unpackHero(text)})
}
export async function reserveHero(tag){
 const entry=JSON.parse(tag.textContent).find(m=>m.id==='Male_Adult_07')
 const parsed=await survivalModel({version:survivalVersion,bodyMaterial:'m013_body',glb:unpackHero(entry.data)})
 parsed.scene.traverse(o=>{
  if(o.isSkinnedMesh)o.material.name=o.material.name.replace('m013_','m024_')
 })
 return parsed
}
export const requiredBones=['Pelvis','Spine','Spine1','Spine2','Neck','Head',
 ...['L','R'].flatMap(s=>['Clavicle','UpperArm','Forearm','Hand','Thigh','Calf','Foot','Toe0'].map(k=>s+'_'+k))
].map(name=>'Bip01_'+name)

export function inspectSurvival(header,size,bodyMaterial){
 const view=new DataView(header.buffer,header.byteOffset,header.byteLength)
 if(header.length<20||view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2||
  view.getUint32(8,true)!==size||view.getUint32(16,true)!==0x4e4f534a)
   throw Error('需要完整的 GLB 2.0 文件')
 const end=20+view.getUint32(12,true)
 if(end>header.length||end>size)throw Error('GLB 元数据不完整')
 const json=JSON.parse(new TextDecoder().decode(header.subarray(20,end)))
 if([...(json.buffers||[]),...(json.images||[])].some(o=>o.uri))throw Error('主角资源必须内嵌')
 const nodes=new Set(json.nodes.map(n=>n.name?.replace(/ /g,'_')))
 const absent=requiredBones.filter(name=>!nodes.has(name))
 if(absent.length)throw Error('需要重定向 '+absent.join(', '))
 const body=json.materials?.findIndex(m=>m.name===bodyMaterial)
 const parts=json.meshes.flatMap(m=>m.primitives)
 if(!bodyMaterial||!(body>=0)||parts.filter(p=>p.material===body).length!==1)
   throw Error('指定唯一的身体材质，包含主视角右前臂')
 const full=bodyMaterial===bodyName
 if(full&&(!['body','head','pack'].every(k=>json.materials.some(m=>m.name==='Survival_'+k))||parts.length!==3))
  throw Error('Survival 部件不完整')
 for(const p of parts){
  const a=p.attributes
  if(p.indices==null||['POSITION','TEXCOORD_0','JOINTS_0','WEIGHTS_0'].some(k=>a[k]==null))
   throw Error('需要索引、UV 和蒙皮')
  const sets=Object.keys(a).filter(k=>k.startsWith('WEIGHTS_')).length
  if(sets>(full?5:1)||full&&a.COLOR_0==null)throw Error('主角蒙皮或顶点色不兼容')
  for(let i=0;i<sets;i++){
   for(const prefix of ['WEIGHTS_','JOINTS_']){
    const accessor=json.accessors[a[prefix+i]]
    if(accessor?.type!=='VEC4'||accessor.count!==json.accessors[a.POSITION].count)
      throw Error('主角权重集不完整')
   }
  }
 }
 return {version:survivalVersion,bodyMaterial,bytes:size,primitives:parts.length}
}

export async function survivalModel({glb,bodyMaterial,version}){
 if(version!==survivalVersion)throw Error('Survival 接口版本错误')
 const bytes=glb instanceof Uint8Array?glb:new Uint8Array(glb)
 inspectSurvival(bytes,bytes.byteLength,bodyMaterial)
 const parsed=await parseModel(bytes),model=parsed.scene
 let body
 model.traverse(o=>{
  if(o.isSkinnedMesh&&o.material?.name===bodyMaterial)body=o
 })
 if(!body||!requiredBones.every(k=>model.getObjectByName(k)?.isBone))throw Error('Survival 绑定不完整')
 const get=k=>model.getObjectByName('Bip01_'+k)
 const pelvis=get('Pelvis')
 if(Math.abs(pelvis.position.y-.91)>.08)throw Error('请将骨架归一至米制 Bip01 站姿')
 for(const side of ['L_','R_']){
  for(const [parent,name] of [['Thigh','Calf'],['Calf','Foot'],['UpperArm','Forearm'],['Forearm','Hand']]){
   const joint=get(side+name),p=joint.position
   if(joint.parent!==get(side+parent)||p.x<.16||p.x>.52||Math.hypot(p.y,p.z)>.01)
    throw Error('骨骼需沿局部 +X '+joint.name)
  }
 }
 const {skinIndex}=body.geometry.attributes
 const forearm=get('R_Forearm'),hand=get('R_Hand')
 const sleeve=body.skeleton.bones.map(b=>belongsTo(b,forearm)&&!belongsTo(b,hand))
 let hasArm=false
 const triangles=body.geometry.index
 for(let i=0;i<triangles.count;i+=3){
  if(sleeve[skinIndex.getX(triangles.getX(i))]&&sleeve[skinIndex.getX(triangles.getX(i+1))]&&
     sleeve[skinIndex.getX(triangles.getX(i+2))]){hasArm=true;break}
 }
 if(!hasArm)throw Error('身体网格缺少右前臂')
 if(bodyMaterial===bodyName){
  const parts=[]
  model.traverse(o=>{if(o.isSkinnedMesh)parts.push(o)})
  const labels=new Set(parts.map(o=>o.material.name))
  if(parts.length!==3||!['body','head','pack'].every(k=>labels.has('Survival_'+k))||
     parts.some(o=>!o.userData.regions?.length)||!parts.find(o=>o.material.name==='Survival_head')?.morphTargetInfluences?.length)
    throw Error('Survival 服装或表情信息缺失')
  for(const side of ['l','r']){
   const fingers=['index_metacarpal','pinky_metacarpal',
    ...['index','middle','ring','pinky'].flatMap(f=>[1,2,3].map(i=>f+'_0'+i))]
   if(!fingers.every(f=>model.getObjectByName(f+'_'+side)?.isBone))throw Error('Survival 手指关节缺失')
  }
  for(const mesh of parts)mesh.material.name=mesh.material.name.replace('Survival_','m024_')
  parsed.survival=parts
 }
 body.material.name='m024_body'
 return parsed
}

export function belongsTo(b,ancestor){
 for(let node=b;node;node=node.parent)if(node===ancestor)return true
 return false
}
