"""Run inside play.py --check to measure normal in-game frames at the food stalls."""
import statistics
ev=page.evaluate
ev("""()=>{
 const scene=sim.camera.parent
 const prior=scene.onBeforeRender
 window.testFrames={stamps:[],reflections:0}
 scene.onBeforeRender=function(r,scene,cam,...rest){
  if(cam===sim.camera){
   testFrames.stamps.push(performance.now())
   testFrames.width=r.getRenderTarget()?.width
   testFrames.height=r.getRenderTarget()?.height
  }else testFrames.reflections++
  return prior.call(this,r,scene,cam,...rest)
 }
 sim.move(.04,22,0)
}""")
rates=[]
for i in range(3):
 page.wait_for_timeout(450)
 ev("testFrames.stamps=[];testFrames.reflections=0")
 page.wait_for_timeout(2300)
 sample=ev("""()=>{const a=testFrames.stamps,t=a.slice(1).map((x,i)=>x-a[i]).sort((x,y)=>x-y)
 return {fps:Math.round(1000*t.length/(a.at(-1)-a[0])),p95ms:Math.round(t[Math.floor(t.length*.95)]*10)/10,
 w:testFrames.width,h:testFrames.height,frames:a.length,reflections:testFrames.reflections}}""")
 print(sample,flush=True)
 rates.append(sample['fps'])
print('median',statistics.median(rates),flush=True)
