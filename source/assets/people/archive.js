import {gunzipSync} from 'three/addons/libs/fflate.module.js'
import {loadPackedModel,parseModel} from '../../packedModel.js'

const digits=new Int16Array(128).fill(-1)
for(let c=33,i=0;c<=126;c++)if(c!==34&&c!==60&&c!==92)digits[c]=i++

// Decode directly to the original gzip stream, without a second Base64 copy.
export function expand(text){
 const last=digits[text.charCodeAt(1)],pairs=(text.length-2)/2
 const n=pairs*13-(last?13-last:0)
 if(text[0]!=='.'||!(last>=0&&last<=12)||n<0||n%8||pairs%1)throw Error('人物数据长度错误')
 const bytes=new Uint8Array(n/8)
 let bits=0,pending=0,at=0
 for(let i=2;i<text.length;i+=2){
  const a=digits[text.charCodeAt(i)],b=digits[text.charCodeAt(i+1)]
  const value=a+91*b
  if(!(a>=0&&b>=0&&value<8192))throw Error('人物数据编码错误')
  pending|=value<<bits
  bits+=i+2===text.length&&last?last:13
  while(bits>=8){
   bytes[at++]=pending&255
   pending>>>=8
   bits-=8
  }
 }
 if(pending)throw Error('人物数据尾部错误')
 return bytes
}

export function loadPerson(data){
 return data.startsWith('.')?parseModel(gunzipSync(expand(data))):loadPackedModel(data)
}
