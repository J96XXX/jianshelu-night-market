// CPU fixtures need the city header, not the 58 MB of mesh and texture data.
// Cache only its JSON text so each world gets an independent mutable object.
import {createReadStream} from 'node:fs'
import {createGunzip} from 'node:zlib'

async function readHeader(){
 const stream=createReadStream(new URL('../city2.gz',import.meta.url))
 const decoder=createGunzip()
 stream.on('error',err=>decoder.destroy(err))
 const chunks=[]
 let size=0,end
 try{
  for await(const chunk of stream.pipe(decoder)){
   chunks.push(chunk)
   size+=chunk.length
   if(end===undefined&&size>=4)end=4+Buffer.concat(chunks,4).readUInt32LE()
   if(size>=end)return Buffer.concat(chunks,end).toString('utf8',4)
  }
  throw Error('Truncated city header')
 }finally{stream.destroy()}
}
const header=await readHeader()
export function cityMeta(){
 return JSON.parse(header)
}
