import {hours,trading} from './trading.js'

// Index only the original fluorescent strips and printed faces belonging to a
// counter. Leave the printed pigment, UVs, surface finish and shop lights alone.
// Each run belongs to one material buffer and carries its exact open-state RGB.
export function counterLighting(chunks,stalls){
 const bins=new Map(),groups=new Map()
 for(const [x,z,name] of stalls){
   const shift=hours(name,true),key=shift[0]
   if(!groups.has(key))groups.set(key,{shift,runs:[],on:true})
   const row={x,z,group:groups.get(key)}
   for(let j=Math.floor(z-1.52);j<=Math.floor(z+1.52);j++)bins.set(j*2+(x>0),row)
 }
 const locate=(x,z)=>{
   const row=bins.get(Math.floor(z)*2+(x>0))
   if(row&&Math.abs(x-row.x)<.91&&Math.abs(z-row.z)<1.52)return row.group
 }
 for(const {mesh} of chunks){
   const {marketId,panelSize,finish,position:p}=mesh.geometry.attributes
   if(!finish||!p||(!marketId&&!panelSize))continue
   const data=finish.array
   let run
   function mark(i,n,group){
     if(!group)return
     if(run&&run.start+run.count===i&&run.group===group){run.count+=n;return}
     run={start:i,count:n,group,finish}
     group.runs.push(run)
   }
   if(panelSize){
     for(let i=0;i+3<p.count;i+=4){
       const y=(p.getY(i)+p.getY(i+2))*.5
       if(y<.3||y>2.85)continue
       const x=(p.getX(i)+p.getX(i+2))*.5,z=(p.getZ(i)+p.getZ(i+2))*.5
       if(Math.abs(x)>2.18)mark(i,4,locate(x,z))
     }
   }else{
     for(let i=0;i<p.count;i++){
       const k=i*4
       if(data[k]!==250||data[k+1]!==243||data[k+2]!==231||p.getY(i)<1.87||p.getY(i)>2.55)continue
       mark(i,1,locate(p.getX(i),p.getZ(i)))
     }
   }
 }
 for(const {runs} of groups.values())for(const r of runs)
   r.saved=r.finish.array.slice(4*r.start,4*(r.start+r.count))
 let last=-1
 return hour=>{
   const h=Math.floor(hour)
   if(h===last)return
   last=h
   for(const g of groups.values()){
     const on=trading(g.shift,h)
     if(on===g.on)continue
     g.on=on
     for(const {start,count,finish,saved} of g.runs){
       const data=finish.array,off=4*start
       if(on)data.set(saved,off)
       else for(let i=off;i<off+4*count;i+=4)data[i]=data[i+1]=data[i+2]=0
       // A hidden street block can be asleep for several game days. Do
       // not accumulate duplicate dirty ranges until the player returns.
       if(!finish.updateRanges.some(r=>r.start===off&&r.count===4*count))
         finish.addUpdateRange(off,4*count)
       finish.needsUpdate=true
     }
   }
 }
}
