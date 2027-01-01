// Metres in the surveyed footprint. The local s axis runs along a facade,
// positive k runs OUT from it. No changes to shop, door or collision points.
import {conchPlan,gallery} from './conchHouse.js'
import {shell} from './islandDraw.js'
const {min,max,hypot,floor,sin,cos,PI}=Math
export const hash=n=>{const v=sin(n*127.1+31.3)*43758.5453;return v-floor(v)}
export const K={plain:0,stucco:1,siding:2,tile:3,tin:4,window:5,display:6,blind:7,cloth:8,
  road:9,walk:10,stone:11,stripe:12,grass:13,sand:14,wood:15,metal:16,bark:17,leaf:18,door:19,grate:20,brick:21,bird:22,perch:23,valance:24,resin:25}
const chalk=0xede7d6,lip=0xfff3d9,shade=0x776e62,steel=0x263b3b,oak=0x874b2e
const paint=[0x25685f,0x9a4237,0x406778,0x45685d,0x534945,0xa25432,0x2b5269]
const textile=[0x195557,0xb13328,0xf0b144,0x325872,0x247463,0x833536]
export function architecture(g,lit,b,i,Y,detail,data){
 const {p,h,style,shop}=b,accent=paint[(i*5)%paint.length],ink=textile[i%6]
 const plan=conchPlan(data,b,i)
 const {deck,depth,roof}=plan
 const floors=h>=6?2:1,step=h/floors,porch=!plan.duval
 if(!detail){
   // The clipped roof triangles all share the same ridge-aligned coordinates.
   let length=0,dx=1,dz=0
   p.forEach(([x,z],j)=>{
     const [a,c]=p[(j+1)%p.length],l=hypot(a-x,c-z)
     if(l>length){length=l;dx=(a-x)/l;dz=(c-z)/l}
   })
   shell({...g,face(pts,c){
     if(c===roof)g.face(pts,c,K.tin,pts.map(([x,y,z])=>[x*dx+z*dz,y*2.55]))
     else {
       const wall=pts.map(([x,y,z])=>[x,Math.max(y,Y+deck-.07),z])
       g.face(wall,plan.color,porch?K.siding:K.brick,wall.map(([,y])=>[y-Y,Y+h-y]))
     }
   },flat(poly,y){g.flat(poly,y,0x979489,K.stone)}},{...b,style:"conch"},Y,roof)
 }
 p.forEach(([x,z],edge)=>{
   const [a,c]=p[(edge+1)%p.length],w=hypot(a-x,c-z)
   if(w<.18)return
   const u=(a-x)/w,v=(c-z)/w,ang=Math.atan2(-v,u),mid=w*.5
   const at=(s,k,t)=>[x+s*u+k*v,Y+t,z+s*v-k*u]
   const box=(s,k,t,l,d,f,color)=>g.box(...at(s,k,t),l,f,d,color,ang)
   const plane=(s,k,t,l,f,color,kind=0,batch=g)=>{
     const left=s-l/2,right=s+l/2
     batch.face([at(left,k,t),at(right,k,t),at(right,k,t+f),at(left,k,t+f)],color,kind)
   }
   const storefront=!edge&&!!shop,signTop=min(h-.13,3.94)
   const bays=edge?min(6,floor(w/3.5)):min(7,2*floor((w+.8)/7)+1)
   const count=edge?max(1,bays):max(3,bays),pitch=w/count
   const wide=w>=3.06
   if(!detail){
     if(w<2.42)return
     // One quad per opening carries glass, reflections, the frame and reveals
     // even after the separate close-up trim batch retires.
     for(let j=0;j<floors;j++){
       const display=storefront&&!j
       for(let k=0;k<count;k++){
         const s=pitch*(k+.5),center=k===(count-1)/2
         if(!edge&&!j&&center&&wide){
           plane(mid,.055,.025+deck,min(1.42,pitch*.86),2.52-deck*.54,accent,K.door)
           continue
         }
         const bottom=j*step+(display?.39:storefront&&j?.98:.79+(j?0:deck*.59))
         const width=display?min(3.45,pitch*.88):min(1.52,pitch*.64)
         const height=display?2.07:min(1.83,(j+1)*step-bottom-.38)
         if(height<.52)continue
         plane(s,.044,bottom,width,height,hash(i*29+j*3+edge*7+k)>.36?0x607b83:0x324d59,display?K.display:K.window)
       }
     }
     return
   }
   // Plinth and shadow lines wrap the whole building including the returns.
   plane(mid,-.09,-.07,w,deck+.085,0x463d35,K.stone)
   if(deck)for(let k=.16;k<w;k+=2.44)plane(k,.021,-.08,.253,.51,0xbab39f,K.stone)
   plane(mid,.026,deck||.28,w,.12,lip)
   if(w<2.35)return
   plane(mid,.027,h-.36,w,.31,chalk,K.wood)
   plane(mid,.03,h-.39,w,.055,shade)
   if(floors>1&&!storefront){
     plane(mid,.035,step-.21,w,.2,chalk)
     plane(mid,.04,step-.255,w,.05,shade)
   }
   if(!edge||w>6)box(mid,.065,h-.05,w+.14,.29,.15,accent)
   if(edge){
     if(w>5){
       plane(.1,.047,.3,.19,h-.35,chalk)
       if((edge+i)%3===0)box(w-.17,.074,h*.5,.084,.11,h,accent)
       for(let k=0;k<count;k++)for(let j=0;j<floors;j++){
         const s=pitch*(k+.5),l=min(1.52,pitch*.64)
         plane(s,.068,j*step+.69,l+.16,.12,lip)
         if(porch&&pitch>2.58)for(const r of [-1,1])plane(s+r*(l/2+.165),.055,j*step+.79,.29,1.83,accent,K.blind)
       }
     }
     return
   }
   if(!wide)return
   for(const r of [-1,1])box(mid+r*(mid-.106),.052,h*.5,.197,.134,h,chalk)
   for(let j=0;j<floors;j++)for(let k=0;k<count;k++){
     if(!j&&k===(count-1)/2)continue
     const display=storefront&&!j,s=(k+.5)*pitch,l=display?min(3.45,pitch*.88):min(1.52,pitch*.64)
     const t=j*step+(display?.39:storefront&&j?.98:.79+(j?0:deck*.59))
     const height=display?2.07:min(1.83,(j+1)*step-t-.38)
     box(s,.105,t-.046,l+.15,.218,.105,lip)
     plane(s,.049,t-.16,l+.11,.067,shade)
     for(const r of [-1,1]){
       plane(s+r*(l*.5-.036),.08,t,.082,height,chalk)
       if(!display&&pitch-l>.42)plane(s+r*(l*.5+min(.24,(pitch-l)*.21)),.069,t,min(.4,(pitch-l)*.4),height,accent,K.blind)
     }
     if(display){
       plane(s,.093,t+.43,l,.065,oak)
       plane(s,.091,t+1.52,l,.063,accent)
       for(let m=-1;m<=1;m++){
         const pos=s+l*.27*m
         if(l>1.55)plane(pos,.084,t,.032,height,steel)
         const y=t+.48
         // Bottles, folded stock or framed prints behind the lower rail.
         const item=[0xbf6432,0x43726b,0xc89959,0xd7c49b][(i+m+5)%4]
         const size=.2+.19*hash(i+m*17+k)
         plane(pos,.068,y,min(.23,l*.18),size,item)
         plane(pos,.071,y+.055,min(.18,l*.13),.085,lip)
         if(i%3)plane(pos,.068,y+size,.067,.096,item)
       }
     }else{
       plane(s,.086,t+height,l+.12,.113,chalk)
       plane(s,.076,t+height*.51,l,.072,chalk)
     }
   }
   // Fill the setback between the shop threshold and the street paving.
   // The strip stays below the surveyed road and the original curb.
   if(storefront)g.face([at(0,0,-.056),at(w,0,-.056),at(w,3.82,-.056),at(0,3.82,-.056)],0xb7a688,K.walk,[[0,0],[w,0],[w,3.82],[0,3.82]])
   const doorWidth=min(1.42,pitch*.86)
   for(const r of [-1,1])box(mid+r*doorWidth*.47,.094,1.27,.1,.16,2.56,lip)
   box(mid,.117,2.56+deck*.46,doorWidth+.14,.21,.117,lip)
   if(shop)box(mid,.16,.055,doorWidth+.08,.38,.101,0x9a8f7b)
   box(mid+doorWidth*.31,.133,1.13+deck,.046,.087,.33,0xc59550)
   gallery(g,{at,box,plane,w,h,step,shop,upper:floors===2,depth,fence:plan.fence,i,accent,kind:K})
   if(!shop)return
   const width=min(11,w-.19)
   const left=mid-width/2,right=mid+width/2
   const parts=2*floor(width/.78)+1
   for(let n=0;n<parts;n++){
     const a=left+n*width/parts,c=a+width/parts,shade=n%2?(i%3===0?0xd5bb91:lip):ink
     g.face([at(a,.1,2.96),at(c,.1,2.96),at(c,depth,2.52),at(a,depth,2.52)],shade,K.cloth)
     const m=(a+c)/2
     g.face([at(a,depth,2.52),at(c,depth,2.52),at(c,depth,2.36),at(m,depth,2.31),at(a,depth,2.36)],shade,K.cloth)
   }
   for(const s of [left,right]){
     g.pipe(at(s,.085,2.21),at(s,depth,2.51),.024,steel,4)
     g.pipe(at(s,.085,2.92),at(s,depth,2.51),.03,steel,4)
   }
   const sign=min(5.5,w-.47)
   box(mid,depth+.163,3.465,sign+.14,.28,.994,steel)
   box(mid,depth+.175,3.97,sign+.24,.355,.072,oak)
   g.labels.push([shop,at(mid-sign/2,depth+.316,3.014),at(mid+sign/2,depth+.316,3.014),at(mid+sign/2,depth+.316,signTop),at(mid-sign/2,depth+.316,signTop)])
   for(const r of [-1,1]){
     const s=mid+r*sign*.33
     box(s,depth+.39,3.995,.062,.48,.052,steel)
     box(s,depth+.62,3.953,.39,.16,.084,steel)
     lit.box(...at(s,depth+.617,3.889),.31,.043,.11,0xffda95,ang)
   }
   // Keep the centre aisle clear for the existing purchase point.
   const pot=.48,board=w-.59
   g.pipe(at(pot,.5,-.06),at(pot,.5,.51),.197,0x9b4c34,7,.29)
   g.pipe(at(pot,.5,.46),at(pot,.5,.56),.31,0xc1704b,7,.306,true)
   for(let k=0;k<13;k++){
     const a=k*2.4,t=hash(k+17*i)
     const tip=at(pot+.39*cos(a),.51+.35*sin(a),.76+.57*t)
     g.face([at(pot,.51,.54),at(pot+.22*cos(a)-.134*sin(a),.51+.24*sin(a),.76+.29*t),tip],k%2?0x346334:0x698e3c,K.leaf)
   }
   box(board,.52,.551,.62,.083,1.13,oak)
   plane(board,.572,.17,.528,.865,0x193334)
   for(let j=0;j<6;j++)plane(board,.58,.33+j*.103,.27+.13*hash(i+j),j===5?.044:.019,j===5?0xffcd85:chalk)
   for(const r of [-1,1])g.pipe(at(board+r*.264,.16,0),at(board+r*.264,.49,1),.034,oak,4)
 })
}
