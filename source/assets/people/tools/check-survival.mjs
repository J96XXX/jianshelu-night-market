// Read only the GLB header and JSON. No allocation proportional to mesh or texture size.
import {openSync,readSync,closeSync,fstatSync} from 'node:fs'
import {inspectSurvival} from '../survival.js'
const [, ,file,body='Survival_body']=process.argv
if(!file){
 console.log('用法 node check-survival.mjs reduced.glb [bodyMaterial]')
}else{
 const fd=openSync(file,'r')
 try{
  const prefix=Buffer.alloc(20),size=fstatSync(fd).size
  readSync(fd,prefix,0,20,0)
  if(prefix.toString('ascii',0,7)==='Kaydara')throw Error('FBX 需先减面并重定向至 Bip01，保留源件')
  const length=20+prefix.readUInt32LE(12)
  if(prefix.toString('ascii',0,4)!=='glTF'||length>size||length>8*1024*1024)
   throw Error('文件类型或元数据大小不适合轻测')
  const data=Buffer.alloc(length)
  if(readSync(fd,data,0,length,0)!==length)throw Error('元数据读取不完整')
  console.log(JSON.stringify(inspectSurvival(data,size,body)))
 }finally{closeSync(fd)}
}
