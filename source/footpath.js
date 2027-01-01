// Short collision-tested legs. Search for either a road (any X) or a point.
// Count samples across the generator and its caller so work can span frames.
export function footpath(world,budget=280,radius=.26){
 let checks=0
 const clear=(a,b,seen,key)=>{
   const dx=b.x-a.x,dz=b.z-a.z,n=Math.ceil(Math.hypot(dx,dz)/.18)
   for(let i=n;i>0;i--){
     checks++
     if(world.blocked(a.x+dx*i/n,a.z+dz*i/n,b.door ? .24 : radius)){
       // A solid endpoint stays solid from every direction. An obstructed
       // edge may still be entered via another neighbour.
       if(i===n&&seen)seen.add(key)
       return false
     }
   }
   return true
 }
 function *access(p,lane,target){
   const gap=(x,z)=>target?Math.hypot(x-target.x,z-target.z):Math.abs(z-lane)
   const start={x:p.x,z:p.z,cost:0,rank:0},goal=target||{x:p.x,z:lane}
   if(clear(start,goal))return [goal]
   const open=[start],seen=new Set([0])
   for(let step=0;open.length&&step<1100;step++){
     if(checks>budget)yield
     let k=0
     for(let i=1;i<open.length;i++)if(open[i].rank<open[k].rank)k=i
     const a=open[k];open[k]=open.at(-1);open.pop()
     if(gap(a.x,a.z)<(target ? .33 : .23)){
       const path=[]
       for(let q=a;q.prev;){
         path.push(q)
         let r=q.prev
         // Test progressively longer segments, avoiding a quadratic rescan.
         for(let n=1;r.prev;n*=2){
           let end=r
           for(let j=0;j<n&&end.prev;j++)end=end.prev
           if(checks+Math.hypot(q.x-end.x,q.z-end.z)/.18>budget+40)yield
           if(!clear(q,end))break
           r=end
         }
         q=r
       }
       return path
     }
     for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++){
       const x=a.x+u*.44,z=a.z+v*.44
       const key=Math.round((x-p.x)/.44)+2048*Math.round((z-p.z)/.44)
       if(seen.has(key)||!clear(a,{x,z},seen,key))continue
       seen.add(key)
       const cost=a.cost+(u&&v ? .622 : .44)
       open.push({x,z,cost,rank:cost+1.65*gap(x,z),prev:a})
     }
   }
   return []
 }
 return {access,clear,begin(){checks=0}}
}
