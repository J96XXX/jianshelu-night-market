// A 13-bit pair uses 91 printable symbols. Exclude quotes, backslashes and '<'
// so the JSON is safe in a script's raw text and never needs HTML escaping.
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {gzipSync}=require('node:zlib')
const alphabet=Array.from({length:94},(_,i)=>String.fromCharCode(i+33))
 .filter(c=>!['"','\\','<'].includes(c)).join('')

function compact(bytes){
 const out=Buffer.alloc(2+2*Math.ceil(bytes.length*8/13))
 let pending=0,bits=0,at=2
 function emit(value){
  out[at++]=alphabet.charCodeAt(value%91)
  out[at++]=alphabet.charCodeAt(Math.floor(value/91))
 }
 for(const b of bytes){
  pending|=b<<bits
  bits+=8
  if(bits<13)continue
  emit(pending&8191)
  bits-=13
  pending>>>=13
 }
 if(bits)emit(pending)
 out[0]=46
 out[1]=alphabet.charCodeAt(bits)
 return out.toString('ascii')
}

function peopleArchive(ids){
 const models=ids.map(id=>({id,data:compact(gzipSync(
  readFileSync(join(__dirname,'../../../../resources/rocketbox/low',id+'.low.glb')),{level:9}))}))
 const model=join(__dirname,'../models/army_girl.low.glb.gz')
 models[0].guest=compact(readFileSync(model))
 return JSON.stringify(models)
}
module.exports={compact,peopleArchive}
