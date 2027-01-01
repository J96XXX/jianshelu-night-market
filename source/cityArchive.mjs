// Offline tools and geometry tests read the same single-member city archive.
// Use its gzip size trailer to avoid an extra concatenation of 58 MB of chunks.
import {open} from 'node:fs/promises'
import {createGunzip} from 'node:zlib'
import {pipeline} from 'node:stream/promises'

export async function cityArchive(){
 const file=await open(new URL('../city2.gz',import.meta.url))
 try{
  const trailer=Buffer.alloc(4)
  await file.read(trailer,0,4,(await file.stat()).size-4)
  const raw=Buffer.allocUnsafe(trailer.readUInt32LE())
  let offset=0
  await pipeline(file.createReadStream({autoClose:false}),createGunzip(),async stream=>{
   for await(const chunk of stream){
    raw.set(chunk,offset)
    offset+=chunk.length
   }
  })
  if(offset!==raw.length)throw Error('City archive length mismatch')
  const start=4+raw.readUInt32LE()
  const meta=JSON.parse(raw.toString('utf8',4,start))
  const read=(Type,[off,len])=>new Type(raw.buffer,raw.byteOffset+start+off,len/Type.BYTES_PER_ELEMENT)
  return {raw,meta,read}
 }finally{await file.close()}
}
