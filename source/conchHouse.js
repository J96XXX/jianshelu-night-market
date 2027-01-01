// Conch houses face the road with a full gallery. Respect the original
// centreline widths, shop threshold and any recorded building levels.
const {min,max,hypot,cos,sin,ceil}=Math
const white=0xf9f4e3
const pastel=['#a5d7cf','#efbbae','#f4eacb','#dfebde','#b1d1e2','#e6cce0','#efe2b0','#f4f0df']
const zinc=[0x85918f,0x949fa2,0x758583,0x9a9b91,0x869494,0xa9afac]
const cache=new WeakMap()
export function conchPlan(data,b,i){
 if(cache.has(b))return cache.get(b)
 const [[x,z],[u,v]]=b.p,mx=(x+u)/2,mz=(z+v)/2
 let width=Infinity,street=''
 for(const road of data.roads)for(let j=1;j<road.p.length;j++){
   const [a,c]=road.p[j-1],[e,f]=road.p[j]
   const s=e-a,t=f-c,k=max(0,min(1,((mx-a)*s+(mz-c)*t)/(s*s+t*t||1)))
   const d=hypot(mx-a-k*s,mz-c-k*t)-road.w/2
   if(d<width){width=d;street=road.name}
 }
 const shop=!!b.shop,duval=shop&&(street==='Duval Street'||Math.abs(mx+175)<11&&Math.abs(v-z)>Math.abs(u-x))
 const depth=min(shop?2.23:1.58,max(.42,width-.27))
 const plan={duval,depth,fence:!shop&&width>2.57,deck:shop?0:.46,
   // The source colour series is synthetic when building:colour is absent.
   color:duval?[0xb87961,0xbf9179,0xb97259][i%3]:pastel[b.src%pastel.length],
   roof:zinc[(i*5)%zinc.length],h:b.h}
 cache.set(b,plan)
 return plan
}
export function gallery(g,{at,box,plane,w,h,step,shop,upper,depth,fence,i,accent,kind}){
 const mid=w*.5,deck=shop?0:.46
 const top=shop?3.06:upper?step:2.98
 const bays=max(2,min(6,ceil(w/3.38))),span=(w-.34)/bays
 const postX=j=>.17+j*span
 if(!shop){
   box(mid,depth*.5,.393,w,depth+.12,.135,0xa28b71)
   plane(mid,depth+.077,.32,w,.16,white)
   for(let k=0;k<3;k++)box(mid,depth+.18+.24*k,.315-.126*k,min(1.65,w*.48),.29,.126,0xbda484)
 }
 // A sheet metal eyebrow above each gallery. Tall storefront letters
 // stay below the upper handrail, with a clear line of sight from the road.
 const hood=upper?h:top
 g.face([at(-.09,.02,hood+.19),at(w+.09,.02,hood+.19),at(w+.09,depth+.24,hood-.04),at(-.09,depth+.24,hood-.04)],
   0x8b9a99,kind.tin,[[0,0],[w,0],[w,depth],[0,depth]])
 box(mid,depth+.16,hood-.095,w+.26,.155,.17,white)
 if(upper){
   box(mid,depth*.5,top,w+.11,depth+.22,.158,0xe7dec7)
   for(const y of [top+.16,top+.98])box(mid,depth,y,w,.1,.1,white)
   for(let j=.25;j<w-.14;j+=.196)plane(j,depth,top+.16,.065,.79,white)
   for(const s of [.12,w-.12])box(s,depth*.5,top+.98,.103,depth,.083,white)
 }
 for(let j=0;j<=bays;j++){
   const s=postX(j)
   if(!shop)box(s,depth-.054,.154,.27,.28,.424,0x827a6d)
   if(shop&&j&&j<bays&&Math.abs(s-mid)<1.13)continue
   box(s,depth,deck+(hood-deck)*.5,.127,.145,hood-deck,white)
   box(s,depth,deck+.34,.204,.195,.68,0xe0e0d0)
   box(s,depth,deck+.705,.248,.23,.075,accent)
   for(const y of upper?[top,hood]:[hood]){
     box(s,depth,y-.243,.266,.216,.114,white)
     // Sawn gingerbread with a scalloped inner edge and a pierced diamond.
     for(const r of [-1,1])if(j+r>=0&&j+r<=bays){
       const p=(a,b)=>at(s+r*a,depth+.014,y-b)
       g.face([p(.064,.13),p(.64,.13),p(.45,.24),p(.13,.24)],white)
       g.face([p(.066,.23),p(.143,.23),p(.143,.49),p(.066,.68)],white)
       g.face([p(.13,.445),p(.42,.22),p(.51,.218),p(.128,.55)],white)
       g.face([p(.245,.227),p(.296,.293),p(.245,.363),p(.194,.293)],white)
     }
   }
 }
 if(!shop){
   for(const r of [-1,1]){
     const extent=mid-.98
     if(extent<=.35)continue
     const s=mid+r*(.98+extent/2),front=fence?depth+.79:depth+.032
     for(const y of [.24,.67])plane(s,front,deck*(fence?0:1)+y,extent,.073,0xd7d9ca)
     const n=ceil(extent/.167)
     for(let j=0;j<n;j++){
       const l=mid+r*(.98+extent*(j+.5)/n)
       const p=(a,y)=>at(l+a,front+.042,(fence?0:deck)+y)
       g.face([p(-.056,.044),p(.056,.044),p(.056,.811),p(0,fence?.931:.811),p(-.056,.811)],white)
     }
     if(fence)box(mid+r*.98,front,.48,.143,.141,1.06,white)
   }
 }
 if(i%3===0&&!shop)return
 // Cascades of small coloured bracts among pointed leaves along one post.
 const side=i%2?1:-1,anchor=side>0?w-.18:.18
 const tone=[0xb63168,0xd24968,0xb74388,0xd8544a][i%4]
 for(let j=0;j<21;j++){
   const a=j*2.39996,k=j/21,t=.5+.5*sin(j*31.23+i)
   const x=anchor-side*(k*.61+.18*cos(a)),y=top-.37-.68*t-.12*sin(a),z=depth+.12+.22*sin(a)
   const p=(u,v,r=0)=>at(x+u,z+r,y+v)
   g.face([p(-.13,.05),p(.02,-.19,.13),p(.12,.06,.08),p(.015,.21)],j%2?0x336934:0x5a863a,kind.leaf)
   if(j%3)g.face([p(-.072,.021,.12),p(-.022,-.105,.17),p(.077,-.04,.135),p(.057,.078,.15)],tone)
 }
}
