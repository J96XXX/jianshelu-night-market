const {air,press,release,offshore,performanceStats:perf}=window.sim
const real=mode!=='sim'
function flush(){
 if(real){
   gl.finish()
   assert.equal(gl.getError(),0,'GL error')
 }
 assert.ok(!caught)
}
step(16.67)
flush()
const tapKey=k=>{press(k);release(k)}
if(mode==='shots'){
 tapKey('KeyI')
 const f=air.current
 assert.ok(f)
 const records=[]
 function shot(key,pose){
   Object.assign(f,pose)
   for(let n=0;n<180;n++)if(offshore.update(f,f,2.2)&&!offshore.stats.queued)break
   offshore.show(f)
   air.paint(0)
   flush()
   const pixels=new Uint8Array(innerWidth*innerHeight*4)
   gl.readPixels(0,0,innerWidth,innerHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
   flush()
   fs.writeFileSync('.mecha/'+key+'.rgba',pixels)
   records.push({key,pose,eye:camera.position.toArray(),hour:state.climate.sky.hour,calls:perf.drawCalls,triangles:perf.triangles})
   console.log(key,perf.drawCalls,perf.triangles)
 }
 shot('01-lift',{x:144,y:6.8,z:102,orbit:-.82,time:.74})
 shot('02-sea',{x:94,y:21,z:409,yaw:.06,bank:.09,pitch:.05,boost:.41,fold:1,orbit:0,time:10.64,speed:61})
 shot('03-armor',{x:99,y:24,z:487,yaw:.04,bank:-.08,pitch:-.1,boost:0,fold:.23,orbit:2.56,time:12.3,speed:4})
 shot('04-island',{x:172,y:27,z:771,yaw:.078,bank:0,pitch:.06,boost:0,fold:1,orbit:0,time:18.74,speed:37})
 window.sim.advanceSky(13*150)
 shot('05-bank',{x:69,y:12,z:376,yaw:.154,bank:-.43,pitch:.13,boost:.88,fold:1,orbit:-.89,time:8.9,speed:76})
 shot('06-skim',{x:28,y:5,z:473,yaw:-.07,bank:.04,pitch:.09,boost:.14,fold:1,orbit:0,time:10,speed:42})
 fs.writeFileSync('.mecha/data/views.json',JSON.stringify(records,null,2))
}
process.exit(0)
