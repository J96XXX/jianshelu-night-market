import {K} from './islandArchitecture.js'
// Rendering and the collision grid share these island-local measurements.
export const van={x:-218.5,z:44}
export const towels=[[-224.5,54.36],[-221.5,62.38]]
const chairOffset=.853,boardOffset=.54
export function beachBounds(d){
 const boxes=[],floor=d.level-.074
 const add=(x,z,w,l,h,kind)=>boxes.push([x-w,z-l,x+w,z+l,floor+h,kind,boxes.length])
 add(van.x,van.z,1.09,2.39,2.36,'van')
 add(van.x,van.z+.65,1.26,1.31,1.26,'counter')
 add(van.x,van.z,.32,.32,3.64,'cone')
 for(const [i,[x,z]] of d.umbrellas.entries()){
   for(const side of [-1,1]){
     const u=x+side*chairOffset
     add(u,z+.073,.35,.36,.586,'headrest')
     add(u,z+1.07,.35,.65,.327,'lounger')
   }
   if(i%2===0)add(x+boardOffset,z-.893,.28,.302,2.11,'surfboard')
 }
 return boxes
}
// Rendering each shore separately keeps the other three beaches out of
// the island street's draw list. Split the long west strand at the van.
export const beachZone=(x,z)=>x< -180?(z<35?0:1):z<0?2:3
export function beachRegions(d){
 const regions=[]
 for(const [x,z] of [...d.umbrellas,[van.x,van.z],...towels]){
   const id=beachZone(x,z)
   const bounds=regions[id]??=[Infinity,Infinity,-Infinity,-Infinity]
   bounds[0]=Math.min(bounds[0],x-3);bounds[1]=Math.min(bounds[1],z-3)
   bounds[2]=Math.max(bounds[2],x+3);bounds[3]=Math.max(bounds[3],z+3)
 }
 return regions
}
const ivory=0xfff1cd,berry=0xc85464
function iceCreamVan(g,d){
 const y=d.level-.074,{x,z}=van
 const box=(a,h,b,w,t,l,c)=>g.box(x+a,y+h,z+b,w,t,l,c)
 const shell=0x78c6bc
 box(0,.39,0,1.79,.24,4.55,0x303b3c)
 box(0,.79,0,1.98,.72,4.61,shell)
 box(0,1.633,.696,1.96,1.18,3.2,ivory)
 box(0,1.47,-1.4,1.84,.82,1.03,0x294854)
 box(0,1.92,-1.4,1.98,.12,1.14,ivory)
 box(0,2.284,.68,2.05,.15,3.32,ivory)
 box(0,.48,-2.35,1.97,.19,.136,0xc1c7be)
 box(0,.79,-2.325,1.12,.24,.053,0x263a3e)
 for(const side of [-1,1]){
   box(.778*side,.824,-2.32,.295,.211,.064,ivory)
   box(side*.87,1.49,-1.923,.077,.844,.08,ivory)
   box(.987*side,1.65,.65,.061,.875,2.37,0x294854)
   box(1.08*side,1.21,.65,.34,.082,2.63,0xb78050)
   for(let k=0;k<9;k++)box(1.18*side,2.071,-.59+k*.31,.516,.092,.31,k%2?ivory:berry)
   for(const b of [-1.52,1.51]){
     const at=a=>[x+a*side,y+.35,z+b]
     g.pipe(at(.76),at(1.053),.367,0x272626,14,.367,true)
     g.pipe(at(1.054),at(1.076),.221,0xabb2ac,10,.219,true)
   }
 }
 // Pinstriping, window seals, chrome trim, stacked cones and a serving rail.
 for(const s of [-1,1]){
   box(.997*s,.934,0,.018,.06,4.57,ivory)
   box(.997*s,1.014,0,.018,.037,4.58,berry)
   box(.997*s,1.6,-.59,.035,.79,.056,shell)
   box(.997*s,1.6,1.87,.035,.79,.056,shell)
   box(1.02*s,1.588,1.14,.043,.719,.846,0x243434)
   for(let i=0;i<4;i++){
     const h=1.788-.119*i
     box(s*1.05,h,1.006,.009,.023,.21+i*.042,ivory)
     box(s*1.05,h,1.389,.009,.045,.068,[berry,0xe9b644,shell,ivory][i])
     const a=x+1.14*s,b=z-.28+i*.212
     g.pipe([a,y+1.26,b],[a,y+1.457,b],.015,0xd9964d,7,.063,true)
     scoop(g,a,y+1.473,b,.074,[ivory,berry,0x9dc567,0x6c4532][i])
   }
   for(let i=0;i<9;i++)box(1.422*s,1.986,-.59+i*.31,.023,.139,.31,i%2?ivory:berry)
   box(1.073*s,1.48,-1.68,.25,.033,.034,0x383a38)
   box(1.174*s,1.53,-1.668,.066,.17,.11,0x626365)
   box(.998*s,1.13,-1.028,.048,.043,.21,0xc6d6cd)
   box(.807*s,.87,2.31,.143,.217,.042,berry)
   for(const b of [-1.52,1.51])g.pipe([x+s*1.077,y+.35,z+b],[x+s*1.096,y+.35,z+b],.147,ivory,10,.128,true)
 }
 for(let i=0;i<6;i++)box(0,.688+.039*i,-2.356,1.08,.015,.014,0x899796)
 g.pipe([x,y+2.34,z],[x,y+2.95,z],.053,0xcf8c47,12,.269,true)
 for(const j of [.19,.36,.54]){
   const r=.053+j*.354
   g.pipe([x,y+2.34+j,z],[x,y+2.362+j,z],r+.014,0xeab177,12,r+.02,true)
 }
 scoop(g,x,y+3.041,z,.309,berry)
 scoop(g,x,y+3.346,z,.227,ivory)
 scoop(g,x+.041,y+3.564,z,.076,berry)
 // Two polished rails and shaded glass behind the serving hatches.
 for(const side of [-1,1]){
   const u=x+side*1.022
   g.face([[u,y+1.29,z-.51],[u,y+1.29,z+.677],[u,y+2.013,z+.677],[u,y+2.013,z-.51]],0x194858,K.window)
   g.pipe([u,y+1.266,z-.55],[u,y+1.266,z+1.86],.017,0xf8e2b0,6)
   for(let j=0;j<5;j++){
     const h=y+.641+.042*Math.sin(j*.864)
     const a=z-.28+.22*j
     g.pipe([x+.989*side,h,a],[x+.998*side,h,a],.081,[ivory,berry,0xf9b752,ivory,0x50868c][j],10,.081,true)
   }
 }
}
export function* beachSteps(g,d,zone){
 if(zone===beachZone(van.x,van.z))iceCreamVan(g,d)
 const y=d.level-.074
 for(const [i,[a,b,k]] of d.umbrellas.entries()){
   if(beachZone(a,b)!==zone)continue
   yield
   const tone=[0x248a93,0xe1723f,0xb73847,0x3086b1,0xf1ad36][k]
   g.pipe([a,y,b],[a,y+2.76,b],.047,0xa26637,7,.038,true)
   // Curved gores with sewn valances and perimeter piping.
   const at=(j,r,h)=>[a+r*Math.sin(j*Math.PI/5),y+h,b+r*Math.cos(j*Math.PI/5)]
   for(let j=0;j<10;j++){
     const color=j%2?ivory:tone
     const m=at(j,1.14,2.419),n=at(j+1,1.14,2.419),l=at(j,2.17,1.942),r=at(j+1,2.17,1.942)
     g.face([[a,y+2.69,b],m,n],color,K.cloth,[[.5,1],[0,0],[1,0]])
     g.face([m,l,r,n],color,K.cloth)
     g.face([l,at(j,2.184,1.813),at(j+.5,2.094,1.731),at(j+1,2.184,1.813),r],color,K.valance,[[0,1],[0,0],[.5,0],[1,0],[1,1]])
   }
   for(const s of [-1,1]){
     const u=a+s*chairOffset
     for(const w of [-1,1])g.pipe([u+w*.315,y+.052,b-.28],[u+w*.315,y+.306,b+1.69],.026,0xbc9661,5)
     for(const w of [-1,1])g.box(u,y+.135,b+.71+w*.703,.675,.22,.064,0xab8152)
     const at=(x,h,z)=>[u+x,y+h,b+z]
     g.face([at(-.348,.582,-.249),at(.348,.582,-.249),at(.348,.233,.422),at(-.348,.233,.422)],ivory,K.cloth)
     g.face([at(-.348,.233,.422),at(.348,.233,.422),at(.348,.297,1.715),at(-.348,.297,1.715)],ivory,K.cloth)
     for(let j=0;j<4;j++){
       const z=1.2+.127*j,h=.279+.0063*j
       g.face([at(-.32,h,z),at(.32,h,z),at(.32,h+.006,z+.09),at(-.32,h+.006,z+.09)],tone,K.cloth)
     }
   }
   if(i%2)continue
   // Rounded rails and resin stringer. Lean away from the fabric.
   const point=(r,t,h)=>[a+boardOffset+r,y+.03+t*2.08,b-1.12+.49*t+h-.084*(t-.5)**2]
   let last
   for(let j=0;j<=12;j++){
     const t=j/12,w=.27*Math.sin(Math.PI*t)**.61+.018*(1-t)
     const ring=[point(-w,t,0),point(0,t,-.053),point(w,t,0),point(0,t,.049)]
     if(last)for(let k=0;k<4;k++){
       const l=(k+1)%4
       const panel=[last[k],last[l],ring[l],ring[k]]
       g.face(panel,j===4||j===9?ivory:tone,K.resin,panel.map(([x,h])=>[x-a-boardOffset,h-y]))
     }
     last=ring
   }
   g.pipe(point(0,.023,-.056),point(0,.971,-.056),.01,ivory,4)
   g.face([point(0,.045,.049),point(0,.039,.233),point(0,.214,.041)],0x274550)
 }
 // Keep the towels and their guests clear of the footrests.
 for(const [a,b] of towels){
   if(beachZone(a,b)!==zone)continue
   for(let j=0;j<15;j++){
     const s=a-1.17+j*.156
     g.face([[s,y+.021,b-.48],[s+.156,y+.021,b-.48],[s+.156,y+.021,b+.48],[s,y+.021,b+.48]],j===1||j===13||j===3||j===11?ivory:berry,K.cloth)
   }
 }
}
export function shoreBirds(g,d){
 d.piers.forEach(({p:[a,b],dir:[u,v],length})=>{
   for(let j=0;j<5;j++){
     const t=length-8+j*3.2,k=6+j*1.3
     const px=a+t*u+k*v,pz=b+t*v+k*u
     const h=6.45+Math.sin(j*2.34)*1.47
     const face=(p,c)=>g.face(p,c,K.bird,p.map(()=>[px,pz]))
     const vertex=(s,y,z)=>[px+s,h+y,pz+z]
     const back=vertex(0,.063,-.073),belly=vertex(0,-.087,-.084),nose=vertex(0,.037,-.267)
     for(const side of [-1,1]){
       const wing=(s,y,z)=>vertex(s*side,y,z)
       const flank=wing(.077,0,-.117),tail=wing(.093,.033,.272)
       face([back,flank,tail,vertex(0,.03,.26)],ivory)
       face([belly,flank,tail,vertex(0,.03,.26)],0xdbd9d1)
       face([back,nose,flank],ivory);face([flank,nose,belly],ivory)
       face([nose,wing(.031,-.007,-.22),vertex(0,-.013,-.346)],0xefaa44)
       face([wing(0,0,-.14),wing(.34,.12,-.12),wing(.43,.12,.109),wing(0,0,.13)],0xeeeade)
       face([wing(.34,.12,-.12),wing(.69,.1,.082),wing(.43,.12,.109)],0xbec2c7)
       face([wing(.69,.1,.082),wing(.849,.046,.23),wing(.43,.12,.109)],0x3b454f)
     }
   }
   // The head and lower mandible move as one over the overlapping neck.
   const x=a+u*(length+3.4)+v*9,z=b+v*(length+3.4)+u*9
   g.pipe([x,-.45,z],[x,2.26,z],.136,0x765744,7,.136,true)
   g.pipe([x,2.189,z],[x,2.263,z],.149,0xb49362,8,.149,true)
   for(const s of [-1,1]){
     g.pipe([x+s*.087,2.245,z],[x+s*.087,2.463,z+.026],.034,0x594536,5)
     g.pipe([x+s*.126,2.565,z-.156],[x+s*.114,2.49,z+.479],.129,0x494644,8,.034,true)
   }
   g.pipe([x,2.56,z-.246],[x,2.499,z+.403],.213,0x94877c,9,.108,true)
   g.pipe([x,2.526,z-.208],[x,2.947,z-.334],.136,0xe2d3b8,9,.098,true)
   const pivot=[x,z-.334]
   const head={face:(p,c)=>g.face(p,c,K.perch,p.map(()=>pivot))}
   scoop(head,x,2.994,z-.359,.146,0xf1db94)
   for(const s of [-1,1]){
     scoop(head,x+s*.13,3.018,z-.404,.021,0x211f18)
     const a=[x+s*.076,2.97,z-.418],b=[x,2.897,z-.951]
     head.face([a,b,[x,2.763,z-.617],[x,2.87,z-.404]],0xb87447)
     head.face([a,b,[x,3.024,z-.425]],0xe5b158)
   }
 })
}
function scoop(g,x,y,z,r,c){
 const p=(a,h)=>[x+r*Math.cos(a*.785398)*Math.cos(h),y+r*Math.sin(h),z+r*Math.sin(a*.785398)*Math.cos(h)]
 for(let j=0;j<8;j++)for(let k=-2;k<2;k++){
   const a=k*Math.PI/4,b=(k+1)*Math.PI/4
   const row=[p(j,a),p(j,b),p(j+1,b),p(j+1,a)]
   if(k===-2)row.pop()
   if(k===1)row.splice(2,1)
   g.face(row,c)
 }
}
