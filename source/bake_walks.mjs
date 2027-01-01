// Offline only. Rasterize the same OSM streets as the pavement builder.
// Prefer the verge, penalise leaving it, and certify every shortcut against
// the collision atlas (including pier rails, beach chairs and the ice van).
import {writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {bridgeX,islandZ,data,island,npcs,stores} from './island.js'
const {abs,min,max,round,hypot}=Math
const W=601,size=W*W,index=(x,z)=>round(x)+300+(round(z)+300)*W
const X=i=>i%W-300,Z=i=>(i/W|0)-300
const road=new Float32Array(size).fill(10),cost=new Float32Array(size)
for(const {w,p} of data.roads)for(let i=1;i<p.length;i++){
 const [x,z]=p[i-1],dx=p[i][0]-x,dz=p[i][1]-z,n=Math.ceil(hypot(dx,dz)*2)
 for(let k=0;k<=n;k++){
   const a=x+dx*k/n,b=z+dz*k/n
   for(let u=round(a)-7;u<=a+7;u++)for(let v=round(b)-7;v<=b+7;v++){
     const h=index(u,v)
     road[h]=min(road[h],hypot(u-a,v-b)-w/2)
   }
 }
}
const free=(x,z,r)=>island.wall(x+bridgeX,z+islandZ,r)===false
for(let i=0;i<size;i++){
 const x=X(i),z=Z(i)
 if(z< -230||!free(x,z,.55))continue
 cost[i]=min(6,1+abs(road[i]-.43)*.63)
 if(island.zone(x+bridgeX,z+islandZ)==='pier')cost[i]=1.1
}
function clear(a,b,r=.36){
 const dx=b[0]-a[0],dz=b[1]-a[1],n=Math.ceil(hypot(dx,dz)*10)
 for(let j=0;j<=n;j++)if(!free(a[0]+dx*j/n,a[1]+dz*j/n,r))return false
 return true
}
function snap([x,z],exact){
 for(let r=0;r<14;r++)for(let u=-r;u<=r;u++)for(let v=-r;v<=r;v++){
   const i=index(x+u,z+v)
   if(cost[i]&&(!exact||clear([x,z],[X(i),Z(i)],.27)))return i
 }
 throw Error('inaccessible '+[x,z])
}
const dist=new Float64Array(size),parent=new Int32Array(size)
function path(a,b){
 const from=snap(a,true),to=snap(b,true),heap=[]
 dist.fill(Infinity)
 function put(i,d,prev){
   dist[i]=d;parent[i]=prev
   const f=d+hypot(X(i)-X(to),Z(i)-Z(to))
   let j=heap.length
   while(j&&heap[(j-1)>>1].f>f){heap[j]=heap[(j-1)>>1];j=(j-1)>>1}
   heap[j]={i,d,f}
 }
 put(from,0,-1)
 while(heap.length){
   const {i,d}=heap[0],tail=heap.pop()
   if(i===to)break
   if(heap.length){
     let j=0
     while(j*2+1<heap.length){
       let k=j*2+1
       if(k+1<heap.length&&heap[k+1].f<heap[k].f)k++
       if(heap[k].f>=tail.f)break
       heap[j]=heap[k];j=k
     }
     heap[j]=tail
   }
   if(d!==dist[i])continue
   for(const step of [1,-1,W,-W,W+1,W-1,-W+1,-W-1]){
     const h=i+step
     if(!cost[h])continue
     const next=d+cost[h]*(abs(step)===1||abs(step)===W?1:Math.SQRT2)
     if(next<dist[h]&&free((X(i)+X(h))/2,(Z(i)+Z(h))/2,.43))put(h,next,i)
   }
 }
 if(!isFinite(dist[to]))throw Error('disconnected '+a+' to '+b)
 const chain=[]
 for(let i=to;i>=0;i=parent[i])chain.push([X(i),Z(i)])
 chain.reverse()
 const line=[a]
 for(let j=0;j<chain.length;){
   // Only straighten runs within the same street corridor.
   let k=j+1
   for(;k<chain.length;k++){
     const [x,z]=chain[j],dx=chain[k][0]-x,dz=chain[k][1]-z
     let turn=false
     for(let m=j+1;m<k;m++)if(abs((chain[m][0]-x)*dz-(chain[m][1]-z)*dx)>1.25*hypot(dx,dz)){turn=true;break}
     if(turn||!clear(chain[j],chain[k]))break
   }
   line.push(chain[j])
   if(k===chain.length){line.push(chain.at(-1));break}
   j=max(j+1,k-1)
 }
 line.push(b)
 return line.filter((v,i)=>i&&hypot(v[0]-line[i-1][0],v[1]-line[i-1][1])>.001)
}
const coord=q=>[round((q.x-bridgeX)*100)/100,round((q.z-islandZ)*100)/100]
const nearest=(q,points,rank=0)=>points.slice().sort((a,b)=>hypot(a[0]-q[0],a[1]-q[1])-hypot(b[0]-q[0],b[1]-q[1]))[rank]
const shops=stores.map(s=>{
 const a=coord(s),i=snap(a)
 return [X(i),Z(i),'shop',round(-s.a*100)]
})
const coast=[[-220,30],[-220,96],[-224,-12],[60,-212],[124,-215],[-87,217],[-50,210],[-103,-211],[0,-220],[-175,158],[172,189],[180,-179]].map(([x,z])=>{
 const i=snap([x,z]);return [X(i),Z(i),'beach',round(Math.atan2(-x,-z)*100)]
})
const fish=data.piers.map(({p:[x,z],dir:[u,v],length})=>{
 const i=snap([x+u*(length-5),z+v*(length-5)])
 return [X(i),Z(i),'fish',round(Math.atan2(-u,-v)*100)]
})
const plans=[]
function tour(home,stops){
 const nodes=[home]
 for(const q of stops){
   const seg=path(nodes.at(-1),q)
   if(seg.length){seg[seg.length-1]=q;nodes.push(...seg)}
 }
 if(nodes.length<3)throw Error('short '+home)
 for(let i=1;i<nodes.length;i++)if(!clear(nodes[i-1],nodes[i],.26))throw Error('wall '+nodes[i-1]+' to '+nodes[i])
 plans.push(nodes.slice(0,-1))
}
for(const [i,q] of npcs.entries()){
 const h=[...coord(q),q.role==='angler'?'fish':q.role==='vendor'?'shop':'home',round(-q.a*100)]
 const s=nearest(h,shops,i%3+1)
 const dest=nearest(h,i%5===0?fish:coast)
 tour(h,[s,dest,h])
}
// Shorter neighbourhood walks keep a base population on shopping streets,
// at the bridge landing, at the fishing piers and along all three beaches.
const blocks=[
 [[-4,-218],[5,-190],[41,-185]], [[4,-212],[-7,-184],[-42,-185]],
 [[-178,7],[-179,62],[-171,102]], [[-171,10],[-171,-57],[-145,7]],
 [[-218,27],[-217,66],[-205,46]], [[-220,67],[-218,115],[-193,104]],
 [[-56,34],[-56,91],[-47,101]], [[-49,13],[-49,55],[-56,92]],
 [[-52,-74],[-48,-10],[-87,12]], [[-94,-186],[-42,-182],[-97,-211]],
 [[-104,14],[-136,13],[-135,36]], [[-165,101],[-114,99],[-111,136]],
 [[-171,115],[-174,187],[-139,188]], [[-157,-88],[-176,-139],[-171,-30]],
 [[-8,-86],[1,-51],[-4,4]], [[53,-185],[85,-184],[79,-211]],
 [[109,-185],[148,-182],[125,-212]], [[158,-106],[152,-182],[190,-184]],
 [[53,102],[8,101],[-15,107]], [[47,26],[54,79],[67,102]],
 [[98,46],[147,51],[181,58]], [[131,107],[177,101],[185,140]],
 [[185,10],[199,27],[179,44]], [[58,187],[104,192],[111,200]],
 [[-81,210],[-52,196],[-96,189]], [[-3,151],[-56,144],[-50,182]],
 [[-175,40],[-141,13],[-124,90]], [[54,-81],[92,-61],[49,-17]],
 ...data.piers.map(({p:[x,z],dir:[u,v]},i)=>[[x-u*4,z-v*4],[x+u*18,z+v*18],fish[i]])
]
for(const group of blocks){
 const [a,b,c]=group.map(q=>{const i=snap(q);return [X(i),Z(i)]})
 const h=[...a,'home',0],dest=group[2][2]?group[2]:[...c,'beach',round(Math.atan2(-c[0],-c[1])*100)]
 const s=nearest(b,shops)
 tour(h,[hypot(b[0]-s[0],b[1]-s[1])<29?s:[...b,'rest',0],dest,h])
}
const blob=gzipSync(JSON.stringify(plans),{level:9}).toString('base64')
writeFileSync('walkAtlas.js','// Generated by bake_walks.mjs · OSM contributors · ODbL 1.0\nexport default "'+blob+'"\n')
console.log(plans.length,'circuits',plans.flat().length,'nodes',blob.length,'encoded bytes')
