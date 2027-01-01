import {unpackDeltas} from './bytes.js'
import data from './passageData.js'

// The atlas contains support heights and triangle footprints, never a player
// radius. Test a continuous disc against occupied cells, including at corners.
function unpack({data,x0,z0,cols,rows,scale}){
 const cells=unpackDeltas(data,cols)
 const words=Math.ceil(cols/32)
 const solids=new Uint32Array(words*rows),tall=new Uint32Array(words*rows)
 for(let i=0,y=0;y<rows;y++)for(let x=0;x<cols;x++,i++){
   const cell=cells[i]
   if(!cell||cell>=64)solids[y*words+(x>>5)]|=1<<(x&31)
   if(cell&128)tall[y*words+(x>>5)]|=1<<(x&31)
 }
 function height(x,z){
   const u=Math.floor((x-x0)*scale),v=Math.floor((z-z0)*scale)
   if(u<0||u>=cols||v<0||v>=rows)return 0
   const level=cells[v*cols+u]&63
   return level?(level-8)/200:0
 }
 function blocked(x,z,r,above=false){
   const u=(x-x0)*scale,v=(z-z0)*scale,d=Math.max(.001,r*scale)
   if(!above&&(u<d||v<d||u+d>=cols||v+d>=rows))return true
   const map=above?tall:solids
   const end=Math.min(rows-1,Math.floor(v+d))
   for(let row=Math.max(0,Math.floor(v-d));row<=end;row++){
     const dy=Math.max(0,Math.abs(row+.5-v)-.5)
     const span=Math.sqrt(Math.max(0,d*d-dy*dy))
     const a=Math.max(0,Math.floor(u-span)),b=Math.min(cols-1,Math.floor(u+span))
     if(b<a)continue
     const start=row*words+(a>>5),last=row*words+(b>>5)
     const left=-1<<(a&31),right=0xffffffff>>>(31-(b&31))
     if(start===last){
       if(map[start]&left&right)return true
     }else{
       if((map[start]&left)||(map[last]&right))return true
       for(let k=start+1;k<last;k++)if(map[k])return true
     }
   }
   return false
 }
 return {height,blocked}
}
export const street=unpack(data.street)
export const dock=unpack(data.port)

// The steel gate feet are added at runtime and are not in either source mesh.
export function atGate(across,along,r){
 const u=Math.max(0,Math.abs(Math.abs(across)-3.95)-.255)
 const v=Math.max(0,Math.abs(along)-.34)
 return u*u+v*v<r*r
}
