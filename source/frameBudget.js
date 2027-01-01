// Use elapsed time, not frame count, so 30/60/120 Hz screens react similarly.
// Sustained slow frames lower one tier. A recovery needs a longer clean run.
// A single GC pause or a background tab cannot trigger a tier change.
export function frameBudget(compact){
 const samples=new Uint16Array(121),ring=new Uint8Array(120)
 let fill=0,cursor=0,slow=0,fast=0,cool=0
 const stats={scale:3,changes:0,p95ms:0,over16:0,over33:0,samples:0,streamMs:compact?1.6:2.2}
 function reset(){slow=fast=cool=0}
 function sample(dt,automatic,busy){
   if(!(dt>0)||dt>=1)return false
   const k=Math.min(120,Math.round(dt*1000))
   if(fill===ring.length)samples[ring[cursor]]--
   else fill++
   ring[cursor]=k;samples[k]++
   cursor=(cursor+1)%ring.length
   if(dt>1/60)stats.over16++
   if(dt>1/30)stats.over33++
   if(++stats.samples%15===0){
     let left=Math.ceil(fill*.95)
     for(let i=0;i<=120;i++)if((left-=samples[i])<=0){stats.p95ms=i;break}
   }
   const step=Math.min(.08,dt)
   slow=Math.min(1,Math.max(0,slow+(dt>1/32?step:-step*1.5)))
   fast=dt<1/54?Math.min(4,fast+step):Math.max(0,fast-step*5)
   stats.streamMs=(compact?1.6:2.2)*(slow>.19||stats.p95ms>34?.55:1)
   cool=Math.max(0,cool-step)
   if(!automatic||cool>0||busy)return false
   const delta=slow>=.65&&stats.scale>0?-1:fast>=4&&stats.scale<3?1:0
   if(!delta)return false
   stats.scale+=delta
   stats.changes++
   slow=fast=0
   cool=delta<0?1.25:3
   return true
 }
 return {sample,reset,stats}
}

// Static chunks have world-space bounds. Index the maximum reach of each
// chunk once. The active band is also the reflection pass's candidate list.
export function streetWindows(chunks,removed){
 const bands=new Map(),empty=[]
 let active=chunks
 for(const c of chunks){
   const limit=c.facade?53:c.crowd?34:c.bike>=0?39:86
   for(let j=Math.floor((c.box.min.z-limit)/24);j<=Math.floor((c.box.max.z+limit)/24);j++){
     if(!bands.has(j))bands.set(j,[])
     bands.get(j).push(c)
   }
 }
 function update(eye,low){
   const list=bands.get(Math.floor(eye.z/24))||empty
   if(active!==list){
     for(const c of active)c.mesh.visible=false
     active=list
   }
   for(const c of list){
     const d=c.box.distanceToPoint(eye)
     const limit=c.facade?(low?32:53):c.crowd?34:c.bike>=0?39:low?61:86
     c.mesh.visible=d<limit&&!removed.has(c.bike)
     if(!c.mesh.visible)continue
     const range=c.mesh.geometry.drawRange,lod=d*(low?1.48:1)
     // Keep the more detailed prefix for another metre on retreat. Never
     // delay close detail or let shooting see a different geometry prefix.
     const far=range.count===c.large?36:37
     const medium=range.count===Infinity?21:20
     range.count=lod>far?c.large:(lod>medium||low&&c.facade)?c.medium:Infinity
   }
   return active
 }
 return {update}
}

// Fast drive-throughs don't request the opposite end of the bridge.
// Interacting bypasses this dwell time, even on the first eligible frame.
export function portalDwell(){
 let last,x,z,age=0
 return (p,portal,seconds)=>{
   if(!portal||last!==portal||Math.abs(x-p.x)+Math.abs(z-p.z)>.45){
     last=portal;x=p.x;z=p.z;age=0
   }else age+=Math.min(seconds,.1)
   return age>=.18?portal.to:null
 }
}
