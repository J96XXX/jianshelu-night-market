const {hypot,sin,cos,abs,PI}=Math
export const elevated=k=>k==='roof'||k==='ridge'||k==='platform'||k==='santorini'
export const label={water:'海面 · 涉水',roof:'屋顶',ridge:'山地 / 草坡',platform:'海上平台',pier:'栈桥',bridge:'大桥',street:'陆地',santorini:'圣托里尼'}
const ring=Array.from({length:8},(_,i)=>[sin(i*PI/4),cos(i*PI/4)])
const layer=(a,b)=>a&&b&&(a.kind===b.kind||a.kind!=='water'&&b.kind!=='water'&&!elevated(a.kind)&&!elevated(b.kind))
const close=(a,b,d)=>layer(a,b)&&a.walkable!==false&&b.walkable!==false&&abs(a.y-b.y)<=d

export function landingSites({surface,wooded},world,contacts){
 function occupied(x,z,r,kind){
   if(kind==='ridge')return wooded(x,z,r)
   if(elevated(kind))return false
   if(world.blocked(x,z,r)||!contacts.free(x,z))return true
   const overlaps=p=>!p.offDuty&&hypot(p.x-x,p.z-z)<r+.38
   return world.people?.some(overlaps)||world.extras?.some(overlaps)||
     world.commuters?.cars.some(v=>hypot(v.x-x,v.z-z)<r+2.22)
 }
 function afloat(x,z){
   return surface(x,z)?.kind==='water'&&ring.every(([u,v])=>surface(x+u*1.96,z+v*1.96)?.kind==='water')
 }
 function inspect(x,z,yaw,preferred){
   const centre=surface(x,z)
   if(!centre||!Number.isFinite(centre.y))return {reason:'超出地图或缺少地表'}
   const {kind,y}=centre
   if(kind==='water')return afloat(x,z)?{x,y,z,yaw,kind}:{reason:'水域过窄 · 请远离岸线或桥墩'}
   if(centre.walkable===false||occupied(x,z,1.12,kind))return {reason:'落点有障碍 · 请移开'}
   // Support the feet and the folded shoulders. Opposite samples may
   // differ on a pitched roof, but a cliff or a parapet breaks the plane.
   const samples=[]
   for(const [u,v] of ring){
     const q=surface(x+u*1.12,z+v*1.12)
     if(!layer(q,centre))return {reason:'边缘悬空 · 请向内移动'}
     if(!close(q,centre,.65))return {reason:'坡度或高差过大'}
     samples.push(q)
   }
   for(let i=0;i<4;i++){
     const delta=samples[i].y+samples[i+4].y-2*y
     if(abs(delta)>.46)return {reason:'支撑面不平'}
   }
   // A visible exit needs a continuous short walk between hull and pilot.
   for(let i=0;i<(preferred?1:8);i++){
     const a=yaw+PI+(i%2?-1:1)*Math.ceil(i/2)*PI/4
     const dx=preferred?preferred.x-x:sin(a)*2.24,dz=preferred?preferred.z-z:cos(a)*2.24
     const u=x+dx,v=z+dz,q=surface(u,v)
     if(!close(q,centre,1.3)||occupied(u,v,.34,kind))continue
     let prev=centre,ok=true
     for(let j=1;j<=5;j++){
       const t=j/5,b=surface(x+dx*t,z+dz*t)
       if(!close(prev,b,.3)||j>=3&&occupied(x+dx*t,z+dz*t,.3,kind)){ok=false;break}
       prev=b
     }
     if(!ok||!ring.every(([m,n])=>close(surface(u+m*.28,v+n*.28),q,.21)))continue
     const east=(samples[2].y-samples[6].y)/2.24,south=(samples[0].y-samples[4].y)/2.24
     const roll=Math.atan(east*cos(yaw)-south*sin(yaw))
     return {x,y,z,yaw,roll,kind,exit:{x:u,z:v,y:q.y,a:preferred?.a??Math.atan2(-dx,dz)}}
   }
   return {reason:'没有安全下机空间'}
 }
 function request(f){
   if(f.phase!=='cruise')return {reason:'巡航后可降落'}
   if(f.under)return {reason:'桥下净空受限 · 请横移至开阔水域'}
   if(f.speed>9)return {reason:'请制动至 32 km/h 以下'}
   const site=inspect(f.x,f.z,f.yaw)
   if(site.reason)return site
   // In a narrow valley a neighbouring peak can hold cruise far above
   // the street. Always allow an approach from the lowest safe cruise.
   const ceiling=Math.max(site.y+72,(f.floor?.(f.x,f.z)??0)+5)
   if(f.y>ceiling)return {reason:'请下降至海拔 '+Math.floor(ceiling)+' m 内'}
   if(f.y-site.y<2.25)return {reason:'离地过低 · 请上升'}
   return site
 }
 function valid(site){
   const now=inspect(site.x,site.z,site.yaw,site.exit)
   return !now.reason&&close(site,now,.04)&&(site.kind==='water'||abs(site.exit.y-now.exit.y)<.04)
 }
 // Retain the existing guided player spawn and park beside it.
 function guided(p){
   if(!p)return
   for(const side of [1,-1]){
     const site=inspect(p.x,p.z+side*2.24,side===1?0:PI,p)
     if(!site.reason&&site.exit&&!elevated(site.kind))return site
   }
 }
 return {inspect,request,valid,guided,afloat}
}

// The street collision atlas is deliberately solid outside its bounds.
// Walk only on the connected surface, checking the pilot's footprint as
// well as each short step. Slide along an edge instead of falling through.
export function walkSurface(p,dx,dz,parked,{surface,wooded}){
 const n=Math.max(1,Math.ceil(hypot(dx,dz)/.12)),x=p.x,z=p.z
 function step(a,b){
   if(!a&&!b)return false
   const u=p.x+a,v=p.z+b
   if(hypot(u-parked.x,v-parked.z)<1.28||parked.kind==='ridge'&&wooded(u,v,.27))return false
   const q=surface(u,v)
   if(!close(q,{kind:parked.kind,y:p.y},.055+.65*hypot(a,b)))return false
   // The volcanic shore reaches a 1:1 grade on the dry side of the gates.
   const rise=parked.kind==='santorini'?.24:.18
   for(const [m,l] of ring)if(!close(q,surface(u+m*.24,v+l*.24),rise))return false
   Object.assign(p,{x:u,y:q.y,z:v})
   return true
 }
 for(let i=0;i<n;i++)if(!step(dx/n,dz/n)&&!step(dx/n,0))step(0,dz/n)
 return hypot(p.x-x,p.z-z)
}
