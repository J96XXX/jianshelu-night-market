import * as T from 'three'
import {batch} from './batches.js'
import {leftAt,fittings,rails,stair,step,tread,rise as H,loftLights} from './armory.js'

const oak=0xc78851,walnut=0x693e2b,deep=0x154452,teal=0x357279,gold=0xf1b657,
 cream=0xffedc2,brass=0xc89041,ink=0x15232c,steel=0x465c64,silver=0x8aa2a1,red=0xc34432
const signs=[-1,1]
export function buildStair(shell,lit,w,d){
 const B=shell.box,{start,end,x,w:width,n}=stair
 // Plaster soffit, oak boards and beams split around a real opening.
 const [l,r]=rails
 for(const [a,b,c,e] of [[-w/2,l,-d/2,d/2],[r,w/2,-d/2,d/2],[l,r,-d/2,end],[l,r,start,d/2]]){
   B((a+b)/2,H-.111,(c+e)/2,b-a,.165,e-c,0xc7bfa7)
   const count=Math.ceil((b-a)/.39),size=(b-a)/count
   for(let i=0;i<count;i++)B(a+(i+.5)*size,H-.017,(c+e)/2,size-.006,.034,e-c,[oak,0xc08b61,0xb3784e,0xb87c55][i%4])
 }
 for(const u of [-5.7,-3.93,l-.061,r+.061,1.41,3.94,5.7])B(u,H-.255,0,.115,.145,d,deep)
 for(let i=0;i<n;i++){
   const z=start-(i+.5)*tread,y=(i+1)*step
   const width=r-leftAt(z),x=r-width/2
   B(x,y-.103,z,width,.202,tread+.003,walnut)
   B(x,y-.024,z,width,.048,tread+.027,i%2?oak:0xde9f5f)
   B(x,y-.035,z+tread/2+.016,width-.08,.022,.01,brass)
   if(i%4===0)lit.box(x,y-.105,z+tread/2+.004,.47,.025,.01,0xffcb70)
 }
 for(const a of rails){
   // Two sloping rails with a continuous mitre at the widening.
   for(const [i,j] of [[0,12],[12,n]]){
     const za=start-i*tread,zb=start-j*tread
     const u=a===l?leftAt(za):a,v=a===l?leftAt(zb):a
     const len=Math.hypot(v-u,(j-i)*step,zb-za)
     const rotation=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(u-v,(i-j)*step,za-zb).normalize())
     for(const [h,t,c] of [[-.04,.135,deep],[.96,.078,gold],[.53,.034,steel]])
       shell.add(new T.BoxGeometry(.088,t,len+.006).applyQuaternion(rotation),(u+v)/2,(i+j)*step/2+h,(za+zb)/2,c)
   }
   for(let i=0;i<=n;i+=2){
     const z=start-i*tread,y=H*i/n,u=a===l?leftAt(z):a
     B(u,y+.46,z,.056,1.02,.056,deep)
     if(i%4===0)B(u,y+.86,z,.071,.056,.071,brass)
   }
   // Guard the opening above the flight, with a clear landing to the north.
   for(const h of [.04,.48,.98])B(a,H+h,(start+end)/2,.076,h===.48?.038:.071,start-end,h===.98?oak:deep)
   for(let i=0;i<=5;i++)B(a,H+.5,start-i*(start-end)/5,.068,1,.068,teal)
 }
 for(const h of [.04,.48,.98])B((l+r)/2,H+h,start,width,.072,.088,h===.98?oak:deep)
 // A cabinet infills the low, inaccessible part under the steps.
 for(let i=0;i<7;i++){
   const h=(2*i+.45)*step
   B(x,h/2,start-(2*i+1)*tread,stair.base-.075,h,tread*2-.01,teal)
 }
 // Brass arrow on the lower newel.
 B(r,.68,start,.32,.5,.081,deep)
 B(r,.68,start+.046,.041,.29,.015,gold)
 for(const s of signs)B(r+s*.053,.76,start+.046,.042,.17,.015,gold,0,0,s*.69)
}

// Locally batched workshop. Long guns use independent silhouettes, two
// contrasting stocks and tiny peep sights, without cloning an actor rig.
export function makeArmory(root,material,lit){
 const b=batch(),B=b.box
 const C=(x,y,z,r,d,c)=>b.add(new T.CylinderGeometry(r,r,d,12),x,y,z,c,Math.PI/2)
 function strip(x,y,z,w,h,d,c=0xffdc93){lit.box(x,H+y,z,w,h,d,c)}
 function rifle(x,y,z,i){
   const accent=[oak,teal,walnut,0x487380,red,0x95c5b9][i%6]
   const long=i!==1
   B(x-.56,y-.045,z,.46,.147,.116,accent,0,0,.12)
   B(x-.788,y-.072,z,.055,.21,.132,ink)
   B(x-.28,y,z,.231,.085,.108,steel)
   B(x,y,z,.45,.165,.14,ink)
   B(x,y+.063,z+.063,.29,.033,.04,steel)
   B(x-.116,y-.166,z,.093,.236,.098,accent,0,0,-.32)
   B(x+.108,y-.163,z,.127,i===2?.18:.296,.086,steel,0,0,.16)
   B(x+.466,y+.019,z,long?.611:.48,.06,.066,ink)
   B(x+.35,y,z,.32,.114,.127,accent)
   for(let j=0;j<4;j++)B(x+.24+j*.064,y,z+.065,.024,.071,.009,ink)
   B(x+(long?.8:.69),y+.018,z,.14,.094,.1,steel)
   B(x+.582,y+.089,z,.04,.106,.042,ink)
   if(i%2===0){
     B(x-.04,y+.114,z,.134,.062,.059,steel)
     B(x-.04,y+.18,z,.32,.09,.073,ink)
     B(x+.13,y+.18,z,.057,.115,.104,teal)
   }
   for(const s of signs)B(x+s*.43,y-.098,z,.068,.053,.24,gold)
 }
 // Lined walls, clear openings in the original port shell, deep reveals.
 B(0,2.865,0,13.54,.096,9.66,0xc3bda6)
 for(const s of signs){
   B(s*6.681,1.43,0,.18,2.86,9.68,0xe9d7b5)
   B(s*6.56,.48,0,.08,.96,9.41,teal)
   B(s*6.55,1,0,.13,.08,9.45,oak)
   // Pocket tracks, brass brushes and illuminated end stops.
   B(s*6.49,1.4,4.8,.18,2.8,.37,deep)
   B(s*6.39,1.33,4.74,.038,2.66,.062,brass)
   strip(s*6.32,1.15,4.67,.042,.22,.027,0x83e1db)
 }
 B(0,1.43,-4.78,13.35,2.86,.22,teal)
 B(0,2.745,4.8,13.2,.25,.38,deep)
 B(0,.008,4.79,12.88,.016,.22,brass)
 strip(0,2.625,4.63,12.74,.031,.045)
 for(let i=-3;i<=3;i++)B(i*1.91,2.73,0,.13,.21,9.48,deep)
 const envelope=b.count
 for(const [x,z] of loftLights){
   B(x,2.59,z,1.86,.157,.38,deep)
   strip(x,2.505,z,1.73,.031,.31)
   for(const s of signs)B(x+s*.79,2.7,z,.04,.241,.04,brass)
 }
 for(const [x,z,w,d,h,type] of fittings){
   if(type==='wall'){
     B(x,1.38,z,w,2.74,.16,deep)
     for(let i=0;i<16;i++)B(x,1+i*.1,z+.087,w-.18,.087,.055,i%2?0x346275:0x365969)
     for(const a of [-1,0,1]){
       for(const s of signs)B(x+a*1.84+s*.907,1.75,z+.128,.058,1.97,.086,brass)
       for(let j=0;j<2;j++)rifle(x+a*1.84,1.48+j*.746,z+.246,a+1+j*3)
       strip(x+a*1.84,2.61,z+.22,1.64,.039,.192)
     }
     B(x,2.686,z+.099,w+.061,.095,.477,walnut)
   }else if(type==='safe'){
     B(x,h/2,z,w,h,d,ink)
     B(x,1.139,z+.616,1.233,2,.117,steel)
     B(x,1.139,z+.678,1.11,1.87,.035,deep)
     for(const s of signs){
       B(x+.538,1.139+s*.69,z+.714,.115,.213,.099,brass)
       B(x,1.139+s*.82,z+.7,.946,.023,.018,silver)
     }
     C(x,1.23,z+.74,.327,.09,ink)
     C(x,1.23,z+.8,.25,.05,steel)
     for(let i=0;i<3;i++)B(x,1.23,z+.863,.72,.048,.064,gold,0,0,i*Math.PI/3)
     C(x,1.23,z+.91,.093,.056,silver)
     strip(x,1.824,z+.71,.366,.055,.034,0x73ffd4)
   }else if(type==='rack'){
     for(const s of signs)for(const k of signs)B(x+s*.44,1.22,z+k*2,.085,2.44,.083,deep)
     for(let i=0;i<4;i++){
       B(x,.17+i*.72,z,1,.087,d,oak)
       if(i<3)for(let j=-1;j<=1;j++)crate(x,.217+i*.72,z+j*1.28,i+j,true)
     }
   }else if(type==='bench'){
     B(x,.451,z,w-.15,.902,d-.1,deep)
     B(x,.92,z,w,.134,d,oak)
     for(let i=-2;i<=2;i++)for(let j=0;j<3;j++){
       B(x+i*.936,.211+j*.249,z+.45,.902,.22,.054,j===1?steel:teal)
       B(x+i*.936,.227+j*.249,z+.49,.32,.044,.052,brass)
     }
     B(x,1,z,2.32,.018,.722,0x275257)
     for(let i=0;i<9;i++)B(x-.81+i*.21,1.013,z,.009,.006,.69,silver)
     B(x,1.06,z,1.37,.109,.15,ink)
     B(x-.616,1.059,z+.083,.53,.112,.239,walnut,0,.26)
     B(x+.688,1.061,z,.429,.07,.06,steel)
     crate(x+1.82,1,z,1)
     for(let j=0;j<5;j++)B(x-2+j*.094,1.096,z,.061,.209,.068,brass)
     B(x-1.814,1.031,z,.536,.077,.196,ink)
   }else if(type==='cases'){
     crate(x-.51,.02,z,0);crate(x+.52,.02,z,1);crate(x+.48,.53,z,2)
   }else{
     B(x,.57,z,w,1.14,d,teal)
     B(x,1.16,z,w+.026,.092,d+.05,oak)
     for(let i=-1;i<=1;i++)for(let j=0;j<3;j++){
       B(x-.453,.26+j*.34,z+i*.798,.055,.31,.746,steel)
       B(x-.49,.28+j*.34,z+i*.798,.05,.066,.31,brass)
     }
   }
 }
 function crate(x,y,z,i,side=false){
   const color=i===1?red:i===2?teal:0x5c704d
   const w=side?.68:.961,d=side?1.11:.63
   B(x,y+.242,z,w,.46,d,color)
   B(x,y+.414,z,w+.04,.073,d+.037,ink)
   for(const s of signs)B(x+(side?0:s*.32),y+.25,z+(side?s*.34:0),side?w+.03:.064,.5,side?.064:d+.04,brass)
   B(x+(side?.347:0),y+.24,z+(side?0:.321),side?.04:.27,.11,side?.27:.04,cream)
 }
 // Inlaid runner and a striped safety line at the stairhead.
 B(1.89,.009,-.77,5.31,.016,3.59,deep)
 for(const s of signs){
   B(1.89+s*2.52,.02,-.77,.04,.008,3.37,brass)
   B(1.89,.02,-.77+s*1.647,5.04,.008,.04,brass)
 }
 for(let j=-5;j<=5;j++)B((rails[0]+rails[1])/2+j*.173,.014,stair.end-.144,.103,.015,.192,gold,0,.42)
 const mesh=new T.Mesh(b.merge(),material)
 mesh.name='二楼 · 港景武器库'
 mesh.position.y=H;mesh.receiveShadow=true
 root.add(mesh)
 return (dist,eyeY)=>{
   mesh.visible=dist<30
   mesh.geometry.drawRange.count=dist<13&&eyeY>H-1.32?Infinity:envelope
 }
}
