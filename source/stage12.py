"""Stage 12 uses the shared build, whole suite and browser harness in place.
Redirect stage 11 paths in memory so concurrent releases keep their own files.
Run from work/game. All products, including the check bundle, stay here.
"""
from pathlib import Path
import os,subprocess,sys
review='--review' in sys.argv
if review:sys.argv.remove('--review')
D=Path('.stage12b' if review else '.stage12')
D.mkdir(exist_ok=True)
def redirected(file):
    src=Path(file).read_text()
    if '.stage11' not in src:raise RuntimeError('Check output paths in '+file)
    return src.replace('.stage11',str(D)).replace('overnight11.html','overnight12.html').replace('overnight11-check.html','overnight12-check.html')
def run(cmd,source=None,**env):
    subprocess.run(cmd,input=source,text=True,env={**os.environ,**env},check=True)
def build(check,baseline=False):
    target='--overnight12b' if review else '--overnight12'
    run(['node','build.cjs',target]+(['--check'] if check else [])+(['--before'] if baseline else []))
def scene(name,path,*args):
    # Keep the real input handlers, asset equality checks, and frame loop.
    src=Path('game_smoke.mjs').read_text()
    entry="if(process.argv.includes('--overnight11'))"
    assert src.count(entry)==1
    src=src.replace(entry,"return (await import('./"+name+".mjs')).check({sim:window.sim,frame,tap,get,options,pick,touchPress,clickListeners})\n "+entry)
    run(['node','--input-type=module','-','--check','--profile',str(D/path),*args],src)
if __name__=='__main__':
    for task in sys.argv[1:]:
        if task=='before':build(True,True)
        elif task=='check':build(True)
        elif task=='release':build(False)
        elif task=='suite':run([sys.executable,'-','--overnight11'],redirected('stage10_verify.py'),FINAL_NIGHT='',OPTIONS='')
        elif task in ('scene','desktop'):scene('overnight12_check','overnight12-check.html',*(['--desktop'] if task=='desktop' else []))
        elif task=='audit':scene('overnight12_audit','before-check.html')
        else:raise ValueError(task)
