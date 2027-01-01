"""Replay the project's offscreen GL harness with the same cameras for each build."""
from pathlib import Path
import os,sys,subprocess
from PIL import Image,ImageStat
stage=sys.argv[1] if len(sys.argv)>1 else '10'
assert stage in {'8','9','10'}
dest=Path('.final-night')/stage
prefix=Path('../../checks/overnight4-review/capture.py').read_text().split('const views={')[0]
# Reuse the local EGL / Three r171 setup up to (but not including) the old views.
exec(prefix+'"""')
s+=r"""
const shots={market:[.2,42,0,-.065],steam:[-1.36,6.53,-1.236,.119],counter:[-1.17,21.82,-1.11,.115],
  shop:[4.93,5.3,.97,-.16],bend:[1.75,71.65,2.22,.038],quay:[151,78,2.35,.05],
  rain:[.2,25.6,-.55,.105],compact:[-1.17,21.82,-1.11,.115]}
step(16.67)
assert.ok(atlas)
const shotsLog=[]
for(const [key,[x,z,a,pitch]] of Object.entries(shots)){
 if(key==='rain'){window.sim.setWeather('rain');window.sim.advanceSky(12)}
 if(key==='compact'){get('quality').onclick();get('quality').onclick()}
 move(x,z,a);state.view=1;state.pitch=pitch
 step(33);step(33);gl.finish()
 const bytes=new Uint8Array(640*360*4)
 gl.readPixels(0,0,640,360,gl.RGBA,gl.UNSIGNED_BYTE,bytes)
 const error=gl.getError()
 const snap={key,eye:camera.position.toArray(),hour:state.climate.sky.hour,error,detail:uniforms.surfaceDetail.value,rain:uniforms.rain.value,calls:window.sim.performanceStats.drawCalls}
 console.log(JSON.stringify(snap))
 assert.equal(error,0)
 if(key==='compact')assert.equal(snap.detail,0)
 shotsLog.push(snap)
 fs.writeFileSync(process.env.OUT+'/'+key+'.rgba',bytes)
}
fs.writeFileSync(process.env.OUT+'/views.json',JSON.stringify(shotsLog))
process.exit(caught?1:0)
"""
tmp=Path('night_view_'+stage+'.mjs')
try:
 tmp.write_text(s)
 subprocess.run(['bun',str(tmp),'--check','--final-preview'],env={**os.environ,'CONTROL_CHECK':str(dest/'game-check.html'),'OUT':str(dest)},timeout=720,check=True)
 sheet=Image.new('RGB',(1288,1464),'#101b24')
 for i,view in enumerate(['market','steam','counter','shop','bend','quay','rain','compact']):
  im=Image.frombytes('RGBA',(640,360),(dest/(view+'.rgba')).read_bytes()).transpose(Image.Transpose.FLIP_TOP_BOTTOM).convert('RGB')
  assert sum(ImageStat.Stat(im).stddev)>12
  im.save(dest/(view+'.png'))
  sheet.paste(im,(648*(i%2),368*(i//2)))
 sheet.save(dest/'preview.jpg',quality=95)
finally:tmp.unlink(missing_ok=True)
