// Narrow fixture: collision samples only. No full city, renderer or browser.
import {readFileSync} from 'node:fs'
import {island} from '../../island.js'
const {terrain,boxes,cylinders}=JSON.parse(readFileSync('../resources/port/collision.json'))
const samples=[]
for(let i=0;i<terrain.length;i+=3){
 const x=Math.round((terrain[i]+70)/2.5),z=Math.round((terrain[i+2]+70)/2.5)
 samples[x+z*57]=Math.round(1000*terrain[i+1])
}
globalThis.document={getElementById:()=>({textContent:JSON.stringify({boxes,cylinders,samples}),remove(){}})}
const {portHeight,coastHeight,seam,onCoast}=await import('../../portGround.js')
export const height=(x,z)=>island.height(x,z)??(x>=seam?portHeight(x,z):onCoast(x,z)?coastHeight(x,z):0)
