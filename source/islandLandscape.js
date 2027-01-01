import {bridgeSection,bridge,shoreLife} from './islandDraw.js'
import {hash,K} from './islandArchitecture.js'
const {abs,min,max,cos,sin,PI,hypot}=Math
const ivory=0xe7dfc4,iron=0x37494c,yellow=0xe4a038
export function* groundSteps(d,g){
 const y=d.level,p=d.shore
 g.flat(p,y-.082,0xd6b887,K.sand)
 yield
 g.flat(p.map(([x,z])=>[x*.891,z*.89]),y-.068,0x819046,K.grass)
 yield
 for(const [i,[x,z]] of p.entries()){
   if(i%8===7)yield
   const [a,b]=p[(i+1)%p.length]
   function band(s,t,h,j,c){
     g.face([[x*s,h,z*s],[a*s,h,b*s],[a*t,j,b*t],[x*t,j,z*t]],c,K.sand)
   }
   band(1,1.026,y-.082,.16,0xd8b781)
   band(1.026,1.04,.16,-.44,0xc3ad86)
   band(1.04,1.08,-.44,-2,0x677d70)
   if(i%4===0&&abs(x)>23&&abs(z)>130)
     for(let j=0;j<3;j++){
       const u=x*1.033+j*.67,v=z*1.034-.52*j,h=.26+hash(i+j)*.72-j*.16
       g.pipe([u,-.54,v],[u-.21,h,v+.17],1.06-j*.15,j===0?0x766e5d:0x9b9079,6,.48-j*.096,true)
     }
 }
 const nodes=new Map()
 for(const r of d.roads)for(const pt of r.p)nodes.set(pt.join(),1+(nodes.get(pt.join())||0))
 for(const [index,r] of d.roads.entries()){
   const lane=r.type==='lane',main=r.type==='main'||r.type==='link'
   const h=y-.027+index*.00027,w=r.w/2,extra=lane?.42:1.55
   let run=0
   for(let j=1;j<r.p.length;j++){
     const [x,z]=r.p[j-1],[a,b]=r.p[j],L=hypot(a-x,b-z)
     if(L<.01)continue
     const u=(a-x)/L,v=(b-z)/L
     const at=(s,k,t)=>[x+u*s-v*k,t,z+v*s+u*k]
     function strip(s,t,l,m,f,c,kind,high=f){
       if(t<=s)return
       g.face([at(s,l,f),at(t,l,f),at(t,m,high),at(s,m,high)],c,kind,[[l,s+run],[l,t+run],[m,t+run],[m,s+run]])
     }
     strip(0,L,-w-extra,w+extra,h-.027,0xcabca2,K.walk)
     const asphalt=lane?0x928876:main?0x454749:0x535354
     strip(0,L,-w,w,h,asphalt,K.road)
     const cap=s=>{
       const coords=Array.from({length:10},(_,k)=>[w*sin(k*PI/5),s+w*cos(k*PI/5)])
       g.face(coords.map(([l,t])=>at(t,l,h-.001)),asphalt,K.road,coords)
     }
     if(j===1&&r.type!=='link')cap(0)
     cap(L)
     const left=nodes.get(r.p[j-1].join())>1,right=nodes.get(r.p[j].join())>1
     const start=left?4.44:0,end=right?L-4.44:L
     if(!lane&&end-start>1.5){
       for(const side of [-1,1]){
         const a=side*(w+.018),b=side*(w+.219)
         strip(start,end,a,a,h-.008,0x908878,K.stone,h+.071)
         strip(start,end,a,b,h+.072,0xd1c7ad,K.stone)
         strip(start,end,b,b,h+.072,0xa49a89,K.stone,h-.014)
         strip(start,end,b,side*(w+extra),h-.009,0xc9bba1,K.walk)
         strip(start,end,side*(w-.33),side*(w-.216),h+.007,ivory,K.stripe)
         if(end-start>9){
           const drain=start+(side>0?2.5:5.2)
           strip(drain,drain+.72,side*(w-.45),side*(w-.016),h+.012,iron,K.grate)
         }
       }
       const zebra=(main||r.name==='Olivia Street')&&end-start>8
       for(const s of [start,end-1.84]){
         if(!zebra||(s===start?!left:!right))continue
         for(let k=-w+.62;k<w-.79;k+=.84)strip(s,s+1.84,k,k+.42,y+.003,ivory,K.stripe)
         const t=s===start?s+2.34:s-.59
         strip(t,t+.19,(s===start?1:-1)*.32,(s===start?1:-1)*(w-.27),y+.003,ivory,K.stripe)
       }
       const A=start+(zebra&&left?2.85:0),B=end-(zebra&&right?2.85:0)
       if(main)for(const f of [-1,1])strip(A,B,.065*f,.18*f,h+.009,yellow,K.stripe)
       else for(let s=A+1.5;s<B-1.5;s+=5.8)strip(s,min(s+2.32,B),-.064,.064,h+.008,ivory,K.stripe)
       for(let s=A+3;s<B;s+=8)if(main){
         strip(s,s+.115,-.06,.06,h+.014,0xffcf5c,K.stripe)
       }
     }
     run+=L
     yield
   }
 }
}
export function* waterfrontSteps(g,lit,d){
 shoreLife(g,lit,{...d,umbrellas:[]})
 const y=d.level
 // Share existing lamp foundations. Find the nearest centreline and orient
 // each two-sided street blade across the direction of travel.
 const roads=d.roads.filter(r=>r.type==='main'||r.type==='link')
 for(const [i,[x,z]] of d.lamps.entries()){
   if(!(i%4))yield
   g.box(x,y+.185,z,.36,.46,.36,iron)
   g.box(x,y+.48,z,.253,.134,.253,0x8e7347)
   for(const t of [-1,1])g.box(x+t*.241,y+4.292,z,.043,.73,.042,iron)
   let best=6.4,road
   for(const r of roads)for(let j=1;j<r.p.length;j++){
     const [a,b]=r.p[j-1],[c,e]=r.p[j],l=hypot(c-a,e-b)
     if(!l)continue
     const u=(c-a)/l,v=(e-b)/l,s=max(0,min(l,(x-a)*u+(z-b)*v))
     const dist=hypot(x-a-s*u,z-b-s*v)
     if(best>dist){best=dist;road={u,v,name:r.name}}
   }
   if(!road||i%3===1)continue
   const {u,v,name}=road
   g.box(x,y+3.1,z,1.9,.435,.09,iron,Math.atan2(u,v))
   for(const r of [-1,1]){
     const at=(s,h)=>[x+r*(s*v+.053*u),y+h,z+r*(-s*u+.053*v)]
     g.labels.push([name,at(-.9,2.914),at(.9,2.914),at(.9,3.286),at(-.9,3.286)])
   }
 }
}
export function* crossingSteps(g,lit,d,from){
 const at=(s,x,t)=>[x,bridgeSection(d,s).y+t,d.bridge.start+s]
 // Keep the existing deck profile, arch and rail positions. Classify the
 // source palette on import, not per fragment or by sampling screen colours.
 bridge({...g,face(p,c){
   const type=c===4675173?K.road:c===12102036?K.walk:c===16758592||c===16773843&&p.every(a=>Math.abs(a[0])<=4)?K.stripe:K.stone
   g.face(p,type===K.road?0x484950:c,type,p.map(([x,,z])=>[x,z]))
 }},lit,d,from,from+80)
 for(let s=from;s<from+80;s+=4){
   if(s%16===0)yield
   const w=bridgeSection(d,s).half
   if(s%40===0&&s>0){
     for(const j of [-1,1]){
       const t=s+j*.084
       g.face([at(s,-w+.39,.019),at(s,w-.39,.019),at(t,w-.39,.019),at(t,-w+.39,.019)],j>0?0x343336:0x858380,K.metal)
     }
   }
   for(const sign of [-1,1]){
     const x=(w-.14)*sign
     g.box(...at(s,x,.253),.22,.184,.27,iron)
     g.box(...at(s,x-sign*.085,.86),.072,.162,.133,sign===1?0xe9ca6c:0xd8623e)
     const n=(bridgeSection(d,s+4).half-.14)*sign
     g.pipe(at(s,x,.81),at(s+4,n,.81),.037,0x556875,4)
     if(s%24===12&&s>27&&(s<320||s>400)){
       g.box(...at(s,x,.61),.32,.83,.32,0x34444c)
       g.box(...at(s,x-sign*1.44,6.266),.89,.141,.45,iron)
       g.pipe(at(s,x,5.13),at(s,x-sign*1.11,6.08),.041,iron,4)
     }
   }
 }
 for(const s of d.bridge.piers)if(s>=from&&s<from+80){
   const {half,y}=bridgeSection(d,s)
   for(const side of [-1,1]){
     const x=side*half*.55
     g.box(...at(s,x,-1.62),1.86,.49,1.83,0x888781)
     if(y>4)g.box(x,1.01,d.bridge.start+s,1.73,.18,1.72,0x4f6467)
   }
 }
}
// A bent taper, segmented old leaf bases and split drooping pinnae. All
// palms reuse the same mesh, with height, rotation and tint per instance.
export function palm(g){
 const trunk=t=>[1.18*t*t,8.3*t,.42*t*t]
 for(let i=0;i<7;i++){
   const j=i/7
   g.pipe(trunk(j),trunk(j+1/7),.228-j*.09,0x866345,6,.211-j*.09)
 }
 const [x,y,z]=trunk(1)
 for(let j=0;j<13;j++){
   const a=j*2.4,u=cos(a),v=sin(a),l=3.95-j*.127
   const at=(t,k=0)=>[x+u*l*t-v*k,y+(2.9+j*.09)*t-(5.1-j*.275)*t*t-abs(k)*.79,z+v*l*t+u*k]
   const tone=[0x786335,0x53652a,0x43642d,0x326236,0x568331,0x759740,0x91a849][j>>1]
   for(let i=0;i<8;i++){
     const t=i/8,w=(.125+.53*sin((t+.05)*PI))*(.81+.32*hash(i+j))
     for(const side of [-1,1]){
       const k=w*side
       g.face([at(t),at(t+.126),at(min(1,t+.23),k*.71),at(t+.139,k)],side>0?tone:(j%2?0x52762d:0x688b35),K.leaf)
     }
   }
 }
 for(let j=0;j<4;j++){
   const a=j*2.4,px=x+.24*cos(a),pz=z+.24*sin(a)
   g.pipe([px,y-.4,pz],[px,y-.04,pz],.108,0x786025,5,.15,true)
 }
 // Dense ground foliage stays inside the root ball, clear of traffic.
 for(let j=0;j<14;j++){
   const a=j*2.4,t=.25+hash(j)*.48
   g.face([[.14*cos(a),0,.14*sin(a)],[t*cos(a)-.18*sin(a),t,.5*sin(a)],[.76*cos(a),t*.68,.76*sin(a)]],j%2?0x638634:0x476a29,K.leaf)
 }
}

// Younger palms grow out of existing coastal root balls. Their bases share
// the surveyed trunk position, so the walkable beach and car lanes stay open.
export function coastalPalms(d){
 const out=[]
 d.palms.forEach(([x,z,h,a],i)=>{
   if(max(abs(x),abs(z))<185||hash(i+157)>.66)return
   out.push([x,z,h*(.39+.225*hash(i*7)),a+2.13+hash(i)])
 })
 return out
}

// Low fan palms and grass along the sand/turf transition. Generated only
// in nearby cells, with gaps for existing roads, docks and landing points.
export function duneSites(d){
 const sites=[]
 d.shore.forEach(([x,z],i)=>{
   if(i%3===0)return
   const s=.885+.045*hash(i*31)
   const px=x*s,pz=z*s
   if(Math.abs(px)<14||d.aabbs.some(([a,b,c,e])=>px>a-1&&px<c+1&&pz>b-1&&pz<e+1))return
   for(const road of d.roads)for(let j=1;j<road.p.length;j++){
     const [a,b]=road.p[j-1],[c,e]=road.p[j],u=c-a,v=e-b
     const f=max(0,min(1,((px-a)*u+(pz-b)*v)/(u*u+v*v||1)))
     if(hypot(px-a-u*f,pz-b-v*f)<road.w/2+2.8)return
   }
   sites.push([px,pz,i])
 })
 return sites
}
export function dune(g,y,[x,z,seed]){
 for(let j=0;j<14;j++){
   const a=2.4*j+seed,v=cos(a),u=sin(a),s=.6+.72*hash(j+seed)
   const pt=(t,k,h)=>[x+s*(u*t+v*k),y-.11+s*h,z+s*(v*t-u*k)]
   const shade=[0x5f772b,0x788e37,0x466329,0x839248][j%4]
   g.face([pt(0,0,0),pt(.48,-.134,.79),pt(.92,0,.62),pt(.5,.12,.7)],shade,K.leaf)
   for(let m=0;m<3;m++){
     const k=hash(seed+8*j+m),t=.85+.52*k
     g.face([pt(t,.07,0),pt(t,-.07,0),pt(t+.26,0,.28+.28*hash(m+j))],m===1?0xb5ac57:shade,K.leaf)
   }
 }
}
