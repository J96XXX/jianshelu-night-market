// Keep the large street and facade batches as single draws. Fixed pages
// avoid repeated growth/copying of four large JS arrays during construction.
// Linear pigments and signed normals fit in normalized 16-bit attributes.
// Retain full precision positions and metre-based finish coordinates.
const pageSize=2048
const uv=[[0,0],[1,0],[1,1],[0,1]]
function page(finish){
 return {
   position:new Float32Array(pageSize*3),color:new Uint16Array(pageSize*3),
   finish:finish?new Float32Array(pageSize*3):null,index:new Uint32Array(pageSize*3),
   vertices:0,indices:0
 }
}

export function tileBuffer({batch,rgb},details){
 let count=0,length=0,current
 const pages=[]
 function face(points,tint,kind=0,coords=uv){
   if(!current||current.vertices+points.length>pageSize){
     current=page(details)
     pages.push(current)
   }
   const {position,color,index,finish}=current,c=rgb(tint)
   const red=Math.round(c.r*65535),green=Math.round(c.g*65535),blue=Math.round(c.b*65535)
   for(let i=0;i<points.length;i++){
     const p=points[i],j=3*current.vertices++
     position[j]=p[0];position[j+1]=p[1];position[j+2]=p[2]
     color[j]=red;color[j+1]=green;color[j+2]=blue
     if(kind&&finish){
       const q=coords[i]||uv[0]
       finish[j]=kind;finish[j+1]=q[0];finish[j+2]=q[1]
     }
     if(i<2)continue
     const k=current.indices
     index[k]=count;index[k+1]=count+i-1;index[k+2]=count+i
     current.indices+=3;length+=3
   }
   count+=points.length
 }
 const raw=batch(face)
 function* pack(){
   if(!count)return null
   const position=new Float32Array(count*3),color=new Uint16Array(count*3)
   const normal=new Int16Array(count*3),finish=details?new Float32Array(count*3):undefined
   const index=count>=65536?new Uint32Array(length):new Uint16Array(length)
   let loX=Infinity,loY=Infinity,loZ=Infinity,hiX=-Infinity,hiY=-Infinity,hiZ=-Infinity
   let at=0,it=0
   // Every face owns its vertices, including the two caps of a pipe.
   // A page ends at a face boundary, so no normal crosses a page.
   const sums=new Float32Array(Math.min(count,pageSize)*3)
   for(const p of pages){
     const n=p.vertices*3
     position.set(p.position.subarray(0,n),at)
     color.set(p.color.subarray(0,n),at)
     finish?.set(p.finish.subarray(0,n),at)
     index.set(p.index.subarray(0,p.indices),it)
     sums.fill(0)
     for(let i=it;i<it+p.indices;i+=3){
       const a=index[i]*3,b=index[i+1]*3,c=index[i+2]*3
       const x=position[c]-position[b],y=position[c+1]-position[b+1],z=position[c+2]-position[b+2]
       const u=position[a]-position[b],v=position[a+1]-position[b+1],w=position[a+2]-position[b+2]
       const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
       for(let j=i;j<i+3;j++){
         const k=index[j]*3-at
         sums[k]+=nx;sums[k+1]+=ny;sums[k+2]+=nz
       }
     }
     for(let i=0;i<n;i+=3){
       const a=at+i,x=position[a],y=position[a+1],z=position[a+2]
       loX=Math.min(loX,x);loY=Math.min(loY,y);loZ=Math.min(loZ,z)
       hiX=Math.max(hiX,x);hiY=Math.max(hiY,y);hiZ=Math.max(hiZ,z)
       const u=sums[i],v=sums[i+1],w=sums[i+2],k=32767/(Math.sqrt(u*u+v*v+w*w)||1)
       normal[a]=Math.round(u*k);normal[a+1]=Math.round(v*k);normal[a+2]=Math.round(w*k)
     }
     at+=n;it+=p.indices
     yield
   }
   const cx=(loX+hiX)/2,cy=(loY+hiY)/2,cz=(loZ+hiZ)/2
   let r2=0
   for(let i=0;i<position.length;i+=3){
     if(i&&i%(pageSize*3)===0)yield
     const x=position[i]-cx,y=position[i+1]-cy,z=position[i+2]-cz
     r2=Math.max(r2,x*x+y*y+z*z)
   }
   return {position,color,normal,finish,index,center:[cx,cy,cz],radius:Math.sqrt(r2)}
 }
 return {...raw,face,pack,flat(poly,y,c,k){
   for(const tri of raw.triangles(poly))face(tri.map(([x,z])=>[x,y,z]),c,k,tri)
 }}
}
