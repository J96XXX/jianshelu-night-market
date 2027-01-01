import {gunzipSync} from 'three/addons/libs/fflate.module.js'

// Limit temporary binary strings on browsers without typed-array Base64.
// Archive tags contain standard, unwrapped Base64. Split on whole quartets.
export function decodeBytes(text){
 if(Uint8Array.fromBase64)return Uint8Array.fromBase64(text)
 if(/\s/.test(text))text=text.replace(/\s/g,'')
 const end=text.endsWith('==')?2:text.endsWith('=')?1:0
 const bytes=new Uint8Array(Math.floor(text.length*3/4)-end)
 for(let i=0,j=0;i<text.length;i+=65536){
   const s=atob(text.slice(i,i+65536))
   for(let k=0;k<s.length;k++)bytes[j++]=s.charCodeAt(k)
 }
 return bytes
}

export function unpackBytes(text){
 return gunzipSync(decodeBytes(text))
}

export function unpackJSON(text){
 return JSON.parse(new TextDecoder().decode(unpackBytes(text)))
}

// Restore the byte at the same channel or column in the previous sample.
// Uint8Array wraps modulo 256, so no second full-size buffer is needed.
export function unpackDeltas(text,stride){
 const bytes=unpackBytes(text)
 for(let i=stride;i<bytes.length;i++)bytes[i]+=bytes[i-stride]
 return bytes
}

// fflate often returns a complete backing store. GLTFLoader consumes an
// ArrayBuffer and cannot account for the offset of a smaller typed view.
export function exactBuffer(bytes){
 const {buffer,byteOffset,byteLength}=bytes
 return byteLength===buffer.byteLength?buffer:buffer.slice(byteOffset,byteOffset+byteLength)
}
