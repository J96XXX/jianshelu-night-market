// Read a short window of only the active mono line. No per-frame FFT, extra
// AudioNodes, PCM copies or crowd scan. The cursor includes scheduled onset.
export function playbackClock(ctx,buffer,start,rate=1){
 const pcm=buffer.getChannelData?.(0),hz=buffer.sampleRate
 const duration=buffer.duration/rate
 return {
  get elapsed(){return ctx.currentTime-start},
  duration,
  level(t){
   if(!pcm||t<0||t>=duration)return 0
   const at=Math.floor(t*rate*hz),end=Math.min(pcm.length,at+hz*.029)
   let sum=0,n=0
   for(let i=Math.max(0,at-Math.floor(hz*.02));i<end;i+=8){sum+=pcm[i]*pcm[i];n++}
   return Math.min(1,Math.max(0,Math.sqrt(sum/(n||1))*9-.023)**.73)
  }
 }
}

// Write morph influences on the cloned mesh, never on its shared geometry.
export function speechRig(model,motion){
 let face
 model.traverse(o=>{if(o.morphTargetDictionary?.AK_25_JawOpen!=null)face=o})
 const d=face?.morphTargetDictionary,w=face?.morphTargetInfluences
 const set=(name,value)=>{if(d?.[name]!=null)w[d[name]]=value}
 let talking=false
 function clear(){
  if(!talking)return
  motion.unvoice()
  for(const name of channels)set(name,0)
  talking=false
 }
 function speak(kind,t,level,weight,gesture=true){
  motion.unvoice()
  talking=true
  const plea=kind==='surrender',wave=kind==='hawking',stern=kind==='dispute'||kind==='patrol'||kind==='reminder'
  const smile=wave||kind==='greeting'||kind==='thanks'||kind==='reconcile'
  const round=(.5+.5*Math.sin(t*13.2)) * level
  set(channels[0],level*(wave||plea?.70:.51))
  set(channels[1],round*.29)
  set(channels[2],level*.19)
  set(channels[3],level*.19)
  set(channels[4],weight*(plea?.68:wave?.29:.09))
  set(channels[5],weight*(smile?.32:0))
  set(channels[6],weight*(smile?.32:0))
  set(channels[7],weight*(plea?.43:0))
  set(channels[8],weight*(plea?.43:0))
  set(channels[9],weight*(stern?.36:0))
  set(channels[10],weight*(stern?.36:0))
  motion.voice(t,level,weight,wave,gesture&&!plea)
 }
 return {speak,clear}
}
const channels=['AK_25_JawOpen','AK_32_MouthFunnel','AK_34_MouthLowerDownLeft','AK_35_MouthLowerDownRight',
 'AK_03_BrowInnerUp','AK_44_MouthSmileLeft','AK_45_MouthSmileRight','AK_30_MouthFrownLeft',
 'AK_31_MouthFrownRight','AK_01_BrowDownLeft','AK_02_BrowDownRight']

// One head owns the foreground. Restore on interruption, culling and LOD exit.
export function speechMotion(){
 let owner
 return (s,time)=>{
   const p=s?.p,a=p?.actor,clock=s?.clock
   if(!s&&!owner)return false
   const t=clock?clock.elapsed:s?.elapsed??(time-s?.start)
   const remaining=clock?clock.duration-t:s?.end-s?.start-t
   const visible=a?.root.visible&&t>=0&&remaining>0&&!p.offDuty&&(s.kind==='ouch'||!p.down&&!p.stun)
   const next=visible?a.speechRig:null
   const changed=!!owner||!!next
   if(owner&&owner!==next)owner.clear()
   owner=next
   if(owner){
     const k=Math.min(1,t*6,remaining*6)
     // Script-only dialogue uses a syllable rhythm. Recorded pauses stay closed.
     const level=clock?clock.level(t):(.35+.31*Math.sin(t*23))*(.72+.28*Math.sin(7*t))
     const free=s.kind!=='ouch'&&!p.down&&!p.stun&&!p.bump&&!p.reaction&&!p.swing&&!p.snackKind&&!p.courier&&!p.activity&&p.cast?.role!=='angler'
     owner.speak(s.kind,t,level*k,k,free)
   }
   return changed
 }
}
