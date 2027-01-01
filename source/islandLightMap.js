import {DataTexture,RedFormat,LinearFilter} from 'three'
import {data,stores,bridgeX,islandZ} from './island.js'
// Low-frequency spill beyond the two physically shaded nearby lamps.
// Sample at ground level in island-local metres. No new dynamic lights.
export function streetSpill(){
 const n=256,values=new Uint8Array(n*n)
 function add(x,z,r,strength){
   const a=x*.5+n*.5-.5,b=z*.5+n*.5-.5
   for(let j=Math.ceil(b-r);j<=b+r;j++)for(let i=Math.ceil(a-r);i<=a+r;i++){
     const d=((i-a)**2+(j-b)**2)/(r*r)
     if(d<1&&i>=0&&i<n&&j>=0&&j<n){
       const t=j*n+i
       values[t]=Math.min(255,values[t]+Math.round(strength*(1-d)**2))
     }
   }
 }
 for(const [x,z] of data.lamps)add(x,z,4.55,210)
 for(const s of stores)add(s.x-bridgeX,s.z-islandZ,3.29,246)
 const tex=new DataTexture(values,n,n,RedFormat)
 tex.minFilter=tex.magFilter=LinearFilter
 tex.needsUpdate=true
 return tex
}
