import * as T from 'three'
import {MAT} from './surfaceMaps.js'
import {face,eave} from './hillSteps.js'

// Texture values are multipliers in the port shader. The upper half holds
// enamel addresses. Leave a gutter between cells for bilinear filtering.
export function houseAtlas(){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=512
 const g=canvas.getContext('2d')
 function fill(x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h)}
 for(let i=0;i<16;i++){
   const x=i%4*128,y=(i>>2)*64
   fill(x,y,128,64,'#15373c')
   fill(x+5,y+5,118,54,'#e4c891')
   fill(x+7,y+7,114,50,i%3?'#194753':'#88382a')
   g.textAlign='center';g.fillStyle='#fff3cd'
   g.font='bold 17px sans-serif';g.fillText('望江巷',x+40,y+39)
   g.font='bold 30px sans-serif';g.fillText(String(i+1).padStart(2,'0'),x+93,y+43)
   for(const u of [10,115])fill(x+u,y+31,3,3,'#ccb582')
 }
 for(let i=0;i<4;i++){
   const x=i*128
   // Recess, upper sky reflection, sheer folds and a dark lower sash.
   for(let j=0;j<128;j++){
     const a=188-j*.81
     fill(x,256+j,128,1,'rgb('+[a*.76,a*.92,a+13]+')')
     const wood=110+Math.sin(j*2.76)*8+Math.sin(j*.21)*5
     fill(x+j,384,1,128,'rgb('+[wood,wood*.93,wood*.86]+')')
   }
   for(let k=0;k<2;k++){
     const w=17+i*5
     for(let j=0;j<w;j++){
       const c=144+28*Math.cos(j*.75)
       fill(x+(k?127-j:j),256,1,128,'rgb('+[c,c*.94,c*.84]+')')
     }
     for(let r=0;r<2;r++){
       const u=x+10+56*k,v=393+61*r
       fill(u,v,50,50,'#503b30');fill(u+2,v+2,48,48,'#bfa48a')
       fill(u+4,v+4,43,44,'#796357')
     }
   }
   fill(x,256,128,11,'#39434d');fill(x,363,128,21,'#433e32')
   fill(x+76,342,16,24,'#383331');fill(x+65,337,38,6,'#382f28')
 }
 const t=new T.CanvasTexture(canvas)
 t.flipY=false;t.anisotropy=2
 return t
}

// All points end up in harbour space so the existing weather, shadow,
// headlamp and wet-surface code can run on the same shader program.
function buffer(){
 const pos=[],color=[],uv=[],surface=[],layer=[],index=[],rgb=new T.Color()
 function polygon(b,points,hex,mat,kind=0,tile=-1){
   const start=layer.length
   rgb.set(hex)
   const w=tile%4*128,h=tile<16?(tile>>2)*64:tile<20?256:384
   for(let i=0;i<points.length;i++){
     const [u,y,v]=points[i],x=b.side*u,z=b.d/2+v
     pos.push(b.x+b.c*x+b.s*z,b.y+y,b.z-b.s*x+b.c*z)
     color.push(Math.round(rgb.r*255),Math.round(rgb.g*255),Math.round(rgb.b*255))
     layer.push(mat);surface.push(kind)
     if(tile<0)uv.push(0,0)
     else uv.push((w+((i===1||i===2)===(b.side>0)?125:3))/512,(h+(i<2?(tile<16?61:125):3))/512)
     if(i>1)index.push(start,start+i-(b.side>0?1:0),start+i-(b.side>0?0:1))
   }
 }
 function geometry(){
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
   g.setAttribute('pigment',new T.Uint8BufferAttribute(color,3,true))
   g.setAttribute('uv',new T.Uint16BufferAttribute(Uint16Array.from(uv,u=>Math.round(u*65535)),2,true))
   g.setAttribute('surface',new T.Int8BufferAttribute(surface,1))
   g.setAttribute('surfaceId',new T.Uint8BufferAttribute(layer,1))
   g.setIndex(index)
   g.computeVertexNormals()
   const n=Int16Array.from(g.attributes.normal.array,f=>Math.round(32767*f))
   g.setAttribute('normal',new T.Int16BufferAttribute(n,3,true))
   return g
 }
 return {polygon,geometry,index}
}

const steel=0x28444a,clay=0xa35638,cream=0xe1d5b9,oak=0x603c2c,stone=0x807b6e
const {metal,wood,brick,stucco,concrete,roof,glass}=MAT
function build(b,base,detail){
 const {id,w,h,d,half:L,start,end,steps,run,rise,y,bottom,grade}=b
 const trim=[0x28625f,0x683a2c,0x325065,0x594136][id%4]
 const lime=[0xe1d4b7,0xc6d0c5,0xdbc4a7,0xd6d4c9,0xe6d3b0][id%5]
 const tile=[0x4b5762,0x94513e,0x465d64,0x6a6060,0x9b5139,0x485159][id%6]
 const door=L-.82,e=h-.08,f=eave,{ridge,hip}=b
 let dst=base
 const poly=(...p)=>dst.polygon(b,...p)
 function panel(x,y,z,w,h,c,m,k,t){
   poly([[x-w/2,y,z],[x+w/2,y,z],[x+w/2,y+h,z],[x-w/2,y+h,z]],c,m,k,t)
 }
 function box(x,y,z,w,h,d,c,m=metal,k=0){
   const l=x-w/2,r=x+w/2,t=y+h/2,a=y-h/2,F=z+d/2,B=z-d/2
   const p=[l,a,F],q=[r,a,F],s=[r,t,F],u=[l,t,F],v=[l,a,B],j=[r,a,B],o=[r,t,B],n=[l,t,B]
   for(const points of [[p,q,s,u],[j,v,n,o],[v,p,u,n],[q,j,o,s],[u,s,o,n],[v,j,q,p]])poly(points,c,m,k)
 }
 // Rectangular rails follow the true rise of each flight.
 function rail(x0,y0,x1,y1,z,r,c,m){
   const p=[x0,y0,z+r],q=[x1,y1,z+r],s=[x1,y1+r*2,z+r],t=[x0,y0+r*2,z+r]
   const [a,j,o,n]=[p,q,s,t].map(([x,y])=>[x,y,z-r])
   for(const pts of [[p,q,s,t],[j,a,n,o],[t,s,o,n],[a,j,q,p],[a,p,t,n],[q,j,o,s]])poly(pts,c,m)
 }
 const dx=L+f,front=[-dx,e,f],right=[dx,e,f],back=[dx,e,-d-f],left=[-dx,e,-d-f]
 const A=[-hip,ridge,-d/2],B=[hip,ridge,-d/2]
 // Pyramidal, hipped and gabled roofs. Flag -5 selects fired tile relief.
 poly(hip?[front,right,B,A]:[front,right,A],tile,roof,-5)
 poly(hip?[back,left,A,B]:[back,left,A],tile,roof,-5)
 if(hip<dx){
   poly([right,back,B],tile,roof,-5);poly([left,front,A],tile,roof,-5)
 }else{
   for(const s of [-1,1]){
     const x=s*L
     poly([[x,e,s>0?f:-d-f],[x,e,s>0?-d-f:f],[x,ridge,-d/2]],lime,stucco)
   }
 }
 poly([left,back,right,front],oak,wood)
 if(hip)box(0,ridge,-d/2,hip*2+.14,.17,.21,tile,roof)
 // Foundation extends down to bedrock, including the downhill corners.
 const depth=Math.max(...[-L,L].map(u=>y-grade(u,.2)))+.2
 box(0,-depth/2,-d/2,w+.3,depth,d+.3,stone,brick)
 box(0,e/2,-d/2,w,e,d,lime,stucco)
 box(0,.15,-d/2,w+.05,.3,d+.05,trim,brick)
 box(0,e-.12,-d/2,w+.07,.24,d+.07,oak,wood)
 if(id%3!==2){
   box(-1,ridge-.21,-d*.56,.51,2,.51,clay,brick)
   box(-1,ridge+.8,-d*.56,.64,.13,.64,stone,concrete)
 }
 const cols=w>6.4?3:2,span=(w-2)/cols,win=span*.7
 for(let i=0;i<cols;i++){
   const u=-L+.18+(i+.5)*span
   panel(u,.82,.025,win+.18,1.59,trim,wood)
   panel(u,.92,.036,win,1.38,0x496074,glass,(i+id)%4?-2:-3,16+(i+id)%4)
 }
 for(const s of [-1,1]){
   const x=s*(L+.025)
   for(const v of [-.28*d,-.72*d]){
     const rect=(x,y,r,H)=>[[x,y,v+s*r],[x,y,v-s*r],[x,y+H,v-s*r],[x,y+H,v+s*r]]
     poly(rect(x,.92,.62,1.44),trim,wood)
     poly(rect(x+.009*s,1,.53,1.24),0x445765,glass,id%2===0&&v>-.5*d?-2:-3,17)
   }
   const u=s*w*.24
   const rear=(z,y,r,H)=>[[u+r,y,z],[u-r,y,z],[u-r,y+H,z],[u+r,y+H,z]]
   poly(rear(-d-.025,.94,.73,1.44),trim,wood)
   poly(rear(-d-.038,1,.61,1.26),0x456274,glass,s>0?-2:-3,18)
 }
 panel(door,0,.045,1.17,2.3,trim,wood)
 panel(door,.02,.06,.96,2.12,0xa7714a,wood,-4,20)
 box(door,2.39,.42,1.75,.125,1.08,tile,roof)
 const deck=(end+L)/2
 box(deck,-.12,.83,L-end,.24,face-.11,stone,concrete)
 // Solid stair stringer. Keep actual treads and the balcony on every LOD.
 for(let i=0;i<steps;i++){
   const u=start+i*run,top=bottom+(i+1)*rise-y
   poly([[u,top,face],[u+run,top,face],[u+run,top,.15],[u,top,.15]],i%2?0xb7ac94:0xb1a48b,concrete)
   poly([[u,top-rise,.15],[u,top-rise,face],[u,top,face],[u,top,.15]],stone,concrete)
   poly([[u,top,face],[u,top-rise,face],[u+run,top,face]],stone,brick)
 }
 const low=Math.min(grade(start,face),grade(end,face),grade(L,face))-.42-y
 poly([[start,low,face],[end,low,face],[end,0,face],[start,bottom-y,face]],stone,brick)
 poly([[start,low,.15],[start,low,face],[start,bottom-y,face],[start,bottom-y,.15]],stone,brick)
 // Close the downhill end with a solid pier that stops under the coping.
 box(deck,(low-.24)/2,.85,L-end,-low-.24,face-.15,stone,brick)
 rail(start,bottom-y+.86,end,.86,face-.04,.045,trim,wood)
 box(deck,.905,face-.04,L-end,.09,.09,trim,wood)
 box(L-.055,.905,.84,.09,.09,1.43,trim,wood)
 for(const x of [end,L-.055])box(x,.43,face-.04,.1,.86,.1,trim,wood)
 // Mid range retains the street-facing silhouette and stair guard.
 dst=detail
 const posts=Math.ceil((end-start)/.76)
 for(let i=0;i<posts;i++){
   const x=start+(end-start)*i/posts
   box(x,bottom-y+(x-start)*rise/run+.42,face-.04,.072,.92,.072,steel)
 }
 rail(start,bottom-y+.42,end,.42,face-.04,.023,steel,metal)
 for(const z of [f,-d-f])box(0,e-.035,z,dx*2+.08,.155,.12,trim,wood)
 for(const s of [-1,1]){
   box(s*dx,e-.035,-d/2,.12,.155,d+f*2,trim,wood)
   box(s*(L-.05),e*.5,.04,.14,e,.14,trim,wood)
   box(door+s*.55,1.14,.09,.114,2.28,.13,trim,wood)
   box(door+s*.68,2.22,.23,.084,.32,.46,oak,wood)
 }
 for(let i=0;i<cols;i++){
   const u=-L+.18+(i+.5)*span
   box(u,.823,.105,win+.35,.119,.31,cream,concrete)
   box(u,1.61,.065,.055,1.4,.08,trim,wood)
   box(u,1.95,.068,win,.052,.075,trim,wood)
   for(const s of [-1,1])box(u+s*(win+.072)/2,1.6,.078,.084,1.51,.1,trim,wood)
 }
 // A stepped cap highlights the hip and the rake against the distant slope.
 for(const s of [-1,1])for(const v of [f,-d-f]){
   const u=s*dx,t=s*hip,z=-d/2
   const X=.069*(v-z)/Math.hypot(v-z,u-t),Z=.069*(t-u)/Math.hypot(v-z,u-t)
   const edge=(a,h,b,sign)=>[a+sign*X,h,b+sign*Z]
   const p=edge(u,e+.045,v,1),q=edge(u,e+.045,v,-1),r=edge(t,ridge+.055,z,-1),k=edge(t,ridge+.055,z,1)
   const lip=[u,e+.132,v],top=[t,ridge+.134,z]
   poly([k,top,lip,p],tile,roof)
   poly([top,r,q,lip],tile,roof)
   poly([p,q,lip],tile,roof)
 }
 // Ledge flower boxes, an open screen fence and enamel house number.
 const garden=-L+.2+span*.5
 box(garden,1,.223,win,.26,.25,clay,brick)
 box(garden,1.12,.223,win+.05,.058,.29,cream,concrete)
 const fence=5+id%3
 for(let i=1;i<fence;i++)box(end+(L-end)*i/fence,.46,face-.04,.046,.82,.044,trim,wood)
 box(deck,.18,face-.04,L-end,.068,.074,trim,wood)
 for(let i=0;i<5;i++)box(L-.055,.45,.22+i*.263,.048,.87,.05,trim,wood)
 box(door,2.167,.14,1.23,.135,.17,trim,wood)
 box(door-.87,1.54,.048,.52,.28,.072,steel)
 panel(door-.87,1.406,.087,.492,.243,0xbcbcbc,metal,-4,id)
 box(door,2.175,.716,.21,.29,.21,0xffc279,glass,-1)
 box(door,2.33,.716,.31,.09,.31,steel)
 box(door,2.007,.716,.228,.058,.228,steel)
 // Match the diagonal and elevations of the walking surface.
 for(let j=0;j<b.rows;j++)for(let i=0;i<(j<4?4:8);i++){
   const p=j*9+i,path=b.path
   const tint=[0xa6987e,0xb7ae99,0x938976,0xaea28e][(j+(i>>1)+id)%4]
   poly([path[p+9],path[p+10],path[p+1],path[p]],tint,concrete)
 }
 if(b.garden){
   const {left,right,front,back}=b.garden
   const n=4,dx=(right-left)/n
   for(let i=0;i<n;i++){
     const x=left+(i+.5)*dx,Y=grade(x,front)-y
     box(x,Y+.045,(back+front)/2,dx-.008,.48,front-back,stone,brick)
     box(x,Y+.303,(back+front)/2,dx,.058,front-back+.04,cream,concrete)
     box(x,Y+.34,(back+front)/2,dx-.055,.037,.48,0x392f1e,brick)
     box(x,Y+.516,front-.04,dx,.064,.065,trim,wood)
     for(const s of [-1,1])box(x+s*.23*dx,Y+.47,front-.04,.069,.49,.066,trim,wood)
     plant(x,Y+.34,back+.31,.25+.045*Math.sin(i+id),i*8+id,7)
   }
 }
 const medium=detail.index.length
 // Close range. The eave is scalloped in silhouette even when viewed from below.
 for(let i=-Math.floor(dx/.225);i<=Math.floor(dx/.225);i++){
   const u=i*.225
   poly([[u-.094,e-.04,f+.067],[u+.094,e-.04,f+.067],[u+.055,e+.066,f+.085],[u-.055,e+.066,f+.085]],tile,roof)
   poly([[u-.055,e+.066,f+.085],[u+.055,e+.066,f+.085],[u+.055,e+.106,f-.055],[u-.055,e+.106,f-.055]],tile,roof)
 }
 for(let i=0;i<steps;i++){
   const u=start+i*run
   box(u,bottom+(i+1)*rise-y-.024,.86,.066,.047,1.43,cream,concrete)
 }
 for(const s of [-1,1]){
   box(door+s*.23,1.14,.089,.38,.12,.047,oak,wood)
   box(door+s*.065,1.064,.137,.036,.205,.061,0xe1ae63)
   box(door+s*.065,1.064,.091,.084,.271,.032,steel)
   for(const v of [-.28*d,-.72*d]){
     box(s*(L+.082),1.675,v,.105,1.34,.06,trim,wood)
     box(s*(L+.082),1.85,v,.105,.06,1.16,trim,wood)
     box(s*(L+.115),.93,v,.24,.103,1.43,cream,concrete)
   }
   box(s*w*.24,1.65,-d-.067,.055,1.34,.076,trim,wood)
   box(s*w*.24,1.77,-d-.067,1.32,.055,.076,trim,wood)
   box(door+s*.45,2.434,.42,.064,.058,1.12,trim,wood)
 }
 // Fan-shaped folded leaves. No alpha planes, no extra materials.
 function plant(x,Y,z,r,seed,count=13){
   for(let j=0;j<count;j++){
     const a=seed+j*2.4,u=r*Math.cos(a),v=r*Math.sin(a),h=r*(1+j%4*.35)
     const p=[x,Y,z],q=[x+u,Y+h,z+v],l=[x+u*.6-v*.43,Y+h*.78,z+v*.6+u*.43],t=[x+u*.6+v*.43,Y+h*.78,z+v*.6-u*.43]
     for(const [a,b] of [[l,t],[t,l]]){
       poly([p,a,q],j%2?0x57813d:0x839843,wood)
       poly([p,q,b],j%2?0x3c643d:0x537738,wood)
     }
   }
 }
 for(let i=-1;i<=1;i++)plant(garden+i*win*.31,1.12,.25,.153,id+i)
 box(L-.284,.2,1.226,.32,.4,.32,clay,brick)
 box(L-.284,.39,1.226,.38,.078,.38,cream,concrete)
 plant(L-.284,.42,1.226,.283,id)
 return medium
}

// Replace only the obsolete village in the export's structure prefix. Terrain,
// rocks and foliage come later in the index, independent of their Z position.
export function removeOldHouses(g){
 const limit=g.userData.structureCount,src=g.index.array,p=g.attributes.position
 let end=0
 for(let i=0;i<limit;i+=3){
   if(p.getZ(src[i])< -33&&p.getZ(src[i+1])< -33&&p.getZ(src[i+2])< -33)continue
   for(let j=0;j<3;j++)src[end++]=src[i+j]
 }
 g.userData.structureCount=end
 src.copyWithin(end,limit)
 g.setIndex(new T.BufferAttribute(src.subarray(0,end+src.length-limit),1))
 return g
}

// Compact all channels together before openDoors copies and splits the
// structure. No coordinate welding: hard edges and panel seams stay distinct.
export function packPort(g){
 const map=new Uint32Array(g.attributes.position.count),indices=g.index.array
 for(const i of indices)map[i]=1
 let count=0
 for(let i=0;i<map.length;i++)if(map[i])map[i]=++count
 for(const [name,a] of Object.entries(g.attributes)){
   const n=a.itemSize,src=a.array,dst=new src.constructor(n*count)
   for(let i=0,j=0;i<map.length;i++)if(map[i]){
     for(let k=0;k<n;k++)dst[j++]=src[i*n+k]
   }
   g.setAttribute(name,new T.BufferAttribute(dst,n,a.normalized))
 }
 for(let j=0;j<indices.length;j++)indices[j]=map[indices[j]]-1
 return g
}

export function makeHouses(group,plans,material){
 const base=buffer()
 const pieces=plans.map(b=>{
   const detail=buffer(),medium=build(b,base,detail)
   const mesh=new T.Mesh(detail.geometry(),material)
   mesh.name='望江巷 '+(b.id+1)
   group.add(mesh)
   mesh.visible=false
   return {mesh,b,medium,near:false}
 })
 const village=new T.Mesh(base.geometry(),material)
 village.name='望江巷 · 坡屋'
 village.castShadow=true
 group.add(village)
 return (x,z,compact)=>{
   for(const f of pieces){
     const {mesh,b}=f
     const dist=(x-b.x)**2+(z-b.z)**2
     mesh.visible=dist<((compact?26:38)+(mesh.visible?3:0))**2
     f.near=dist<((compact?11:17)+(f.near?2:0))**2
     mesh.geometry.drawRange.count=f.near?mesh.geometry.index.count:f.medium
   }
 }
}
