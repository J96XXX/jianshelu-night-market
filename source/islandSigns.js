import {BufferGeometry,CanvasTexture,DoubleSide,Float32BufferAttribute,Mesh,MeshBasicMaterial,SRGBColorSpace} from 'three'
import {stores} from './island.js'
const names={restaurant:'BAY GRILL',clothes:'ISLAND WEAR',second_hand:'VINTAGE',nightclub:'PALM CLUB',beauty:'BEAUTY',florist:'FLORIST',
 supermarket:'MARKET',bar:'SUNSET BAR',cafe:'CAFÉ SOL',bait:'BAIT & TACKLE',oyster:'OYSTER BAR',bakery:'BAKERY',
 souvenir:'ISLAND GIFTS',surf:'SURF CO.',juice:'FRESH LIME',diner:'DINER',record:'VINYL',ice:'ICE CREAM',market:'MARKET',bistro:'BISTRO',
 'Duval Street':'杜瓦尔街','Truman Avenue':'杜鲁门大道','Southard Street':'南街','Simonton Street':'西蒙顿街','Keys Approach':'群岛大桥'}
const entries=Object.keys(names),rows=Math.ceil(entries.length/2)
const colors=['#154249','#973d29','#374d62','#513147','#9a5228','#174f42']
const title=new Map(stores.map(q=>[q.type,q.name.split(' · ')[1]]))
// One mipmapped atlas and a single draw per labelled cell, including the
// double-sided street blades. Inset the UVs to keep neighbours out of mips.
export function signs(){
 if(typeof document==='undefined')return
 const canvas=document.createElement('canvas')
 canvas.width=1024;canvas.height=rows*92
 const ctx=canvas.getContext?.('2d')
 if(!ctx)return
 const tex=new CanvasTexture(canvas)
 tex.colorSpace=SRGBColorSpace;tex.anisotropy=4
 const mat=new MeshBasicMaterial({map:tex,side:DoubleSide})
 let cursor=0
 function step(){
   if(cursor===entries.length)return
   const i=cursor++,key=entries[i],shop=title.has(key)
   const x=(i%2)*512,y=Math.floor(i/2)*92
   ctx.save();ctx.translate(x,y)
   ctx.fillStyle=shop?colors[i%colors.length]:'#075d52';ctx.fillRect(0,0,512,92)
   ctx.strokeStyle=ctx.fillStyle=shop?'#ffdea1':'#ebf9f8'
   ctx.lineWidth=2.5;ctx.strokeRect(9,8,494,76)
   if(shop){
     ctx.beginPath();ctx.arc(53,43,17,Math.PI,Math.PI*2);ctx.fill()
     for(let j=0;j<3;j++)ctx.fillRect(29+j*4,47+6*j,48-8*j,2.7)
   }
   ctx.fillStyle='#fff5d9'
   ctx.font='bold 49px "Noto Serif CJK SC","Songti SC",serif'
   ctx.textBaseline='middle';ctx.textAlign='center'
   ctx.fillText(shop?title.get(key):names[key],shop?194:130,46,209)
   ctx.fillStyle=shop?'#ffdea1':'#ffffff'
   ctx.fillRect(shop?314:249,22,2,48)
   ctx.font='bold 23px sans-serif'
   ctx.fillText(shop?names[key]:key,shop?409:375,48,shop?163:220)
   ctx.restore()
   if(cursor===entries.length)tex.needsUpdate=true
 }
 function make(labels){
   while(cursor<entries.length)step()
   const p=[],uv=[],idx=[]
   for(const [key,...pts] of labels){
     const i=entries.indexOf(key)
     if(i<0)throw Error('missing island sign '+key)
     const t=1-(Math.floor(i/2)+.043)/rows,b=t-.914/rows
     const u=(i%2)*.5+.005,v=u+.49,j=p.length/3
     p.push(...pts.flat());uv.push(v,b,u,b,u,t,v,t)
     idx.push(j,j+1,j+2,j,j+2,j+3)
   }
   const geo=new BufferGeometry()
   geo.setAttribute('position',new Float32BufferAttribute(p,3))
   geo.setAttribute('uv',new Float32BufferAttribute(uv,2));geo.setIndex(idx)
   return new Mesh(geo,mat)
 }
 return {make,step,get ready(){return cursor===entries.length},update(level){mat.color.setRGB(.88+.42*level,.87+.32*level,.84+.21*level)},dispose(){tex.dispose();mat.dispose()}}
}
