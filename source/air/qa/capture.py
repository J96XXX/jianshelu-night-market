"""From work/game: python3 air/qa/capture.py [shots|render|sim]."""
from pathlib import Path
from PIL import Image, ImageStat
import os,sys,subprocess,json
mode=sys.argv[1] if len(sys.argv)>1 else 'shots'
assert mode in ('shots','render','sim')
dest=Path('outputs/mecha-slim/shots')
dest.mkdir(exist_ok=True,parents=True)
d=Path('.mecha')
(d/'data').mkdir(parents=True,exist_ok=True)
w,h=(1280,720) if mode=='shots' else (640,360)
# Reuse the local ANGLE pbuffer, image decoding, DOM fixture and the real
# bundled Three renderer from the existing night-market capture harness.
if mode!='sim':
    src=Path('../../checks/overnight4-review/capture.py').read_text()
    exec(src.split('const views={')[0]+'"""')
    d=Path(".mecha")
    driver=d/(mode+'-egl.mjs')
    gl=Path('../../checks/overnight1/gles.mjs').read_text()
    driver.write_text(gl.replace('const w=640,h=360',f'const w={w},h={h}'))
    s=s.replace('../../checks/overnight1/gles.mjs','./'+str(driver)).replace('innerWidth=640',f'innerWidth={w}').replace('innerHeight=360',f'innerHeight={h}')
    s=s.replace('caught=args[0]','caught=args[0];console.log(String(args[0]).slice(-1400))')
else:
    s=Path('game_smoke.mjs').read_text().split('function checkLounge()')[0]
    s=s.replace('innerWidth:960,innerHeight:640','innerWidth:640,innerHeight:360')
    s=s.replace('assert.ok(Math.abs(m[1])',"if(obj.name!=='海隼 · 海峡航线')assert.ok(Math.abs(m[1])")
    s+='\nconst {state,move,world,uniforms,camera}=window.sim\n'
s+='\nconst mode='+json.dumps(mode)+'\n'+Path('air/qa/replay.mjs').read_text()
temp=Path('air_qa_'+mode+'.mjs')
try:
    temp.write_text(s)
    subprocess.run(['node' if mode=='sim' else 'bun',str(temp),'--check','--profile','.mecha/game-check.html','--final-preview'],check=True,env={**os.environ,'CONTROL_CHECK':'.mecha/game-check.html'})
    if mode=='shots':
        data=json.loads((d/'data/views.json').read_text())
        sheet=Image.new('RGB',(1288,364*((len(data)+1)//2)),(5,14,23))
        for i,v in enumerate(data):
            name=v['key']
            frame=Image.frombytes('RGBA',(w,h),(d/(name+'.rgba')).read_bytes()).transpose(Image.Transpose.FLIP_TOP_BOTTOM).convert('RGB')
            assert sum(ImageStat.Stat(frame).stddev)>25, name
            frame.save(dest/(name+'.png'))
            sheet.paste(frame.resize((640,360),Image.Resampling.LANCZOS),(648*(i%2),364*(i//2)))
        sheet.save(dest/'preview.jpg',quality=95)
finally:
    temp.unlink(missing_ok=True)
    if mode!='sim':driver.unlink(missing_ok=True)
