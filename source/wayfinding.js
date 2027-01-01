import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {coastHeight,offsetX,offsetZ,roadZ,signPosts,sheds,homeBay} from './portGround.js'

// One printed atlas, on the existing lamp posts and the inner lintels.
// The player reading the two sides of a post faces opposite directions.
export function wayfinding(group){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=512
 const g=canvas.getContext('2d')
 g.textAlign='center'
 const signs=[]
 function plate(row,code,label,reverse){
   const y=row*128
   g.fillStyle='#0b242e';g.fillRect(0,y,512,128)
   g.fillStyle='#ead8ac';g.fillRect(6,y+6,500,116)
   g.fillStyle=reverse?'#1f4755':'#176157';g.fillRect(10,y+10,492,108)
   g.fillStyle='#f2c36d';g.fillRect(18,y+18,108,92)
   g.fillStyle='#142c35';g.font='bold 46px sans-serif';g.fillText(code,72,y+80)
   g.fillStyle='#fff5d9';g.font='bold 47px sans-serif';g.fillText(label,314,y+80)
 }
 plate(0,'港','丰城港 ↑　滩 →')
 plate(1,'街','建设路 ↑　林 →',true)
 plate(2,'南','滨水码头　↑')
 plate(3,'北','望江巷　↑',true)
 function put(row,x,y,z,width,angle){
   const geo=new T.PlaneGeometry(width,width/4),uv=geo.attributes.uv
   for(let j=0;j<uv.count;j++)uv.setY(j,1-(row+.985-uv.getY(j)*.97)/4)
   signs.push(geo.rotateY(angle).translate(x,y,z))
 }
 for(const x of signPosts){
   const z=roadZ-4.55,y=coastHeight(x,z)+3.18
   put(0,x-offsetX-.14,y,z-offsetZ,2.13,-Math.PI/2)
   put(1,x-offsetX+.14,y,z-offsetZ,2.13,Math.PI/2)
 }
 for(const b of sheds){
   if(b===homeBay)continue
   const {x,y,z,d}=b,edge=d/2-.122
   put(2,x,y+2.92,z+edge,2.45,Math.PI)
   put(3,x,y+2.92,z-edge,2.45,0)
 }
 const tex=new T.CanvasTexture(canvas)
 tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
 const m=new T.Mesh(mergeGeometries(signs),new T.MeshBasicMaterial({map:tex}))
 m.name='海滨路与仓内导向牌'
 group.add(m)
 return level=>m.material.color.setScalar(.9-.28*level)
}
