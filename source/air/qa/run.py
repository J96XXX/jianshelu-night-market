"""Run from work/game. Reuse the stage-12 whole-bundle test drivers."""
from pathlib import Path
import os,sys,subprocess
D=Path('.mecha')
def run(command,source=None,**env):
    subprocess.run(command,input=source,text=True,check=True,env={**os.environ,**env})
def suite(args):
    src=Path('stage10_verify.py').read_text().replace('.stage11',str(D)).replace('overnight11.html','game.html')
    run([sys.executable,'-','--overnight11',*args],src,FINAL_NIGHT='',OPTIONS='')
def scene(name,desktop=False,slow=False):
    src=Path('game_smoke.mjs').read_text()
    start="if(process.argv.includes('--overnight11'))"
    assert src.count(start)==1
    src=src.replace(start,"return (await import('./"+name+".mjs')).check({sim:window.sim,frame,tap,get,options,pick,touchPress,clickListeners})\n "+start)
    run(['node','--input-type=module','-','--check','--profile',str(D/'game-check.html')]+(['--desktop'] if desktop else []),src,SLOW_BRIDGE='1' if slow else '')
def flight(desktop):
    src=Path('game_smoke.mjs').read_text().split('function checkLounge()')[0]
    # Stage-12's ground camera must never bank. The air camera intentionally rolls.
    src=src.replace("assert.ok(Math.abs(m[1])","if(obj.name!=='海隼 · 海峡航线')assert.ok(Math.abs(m[1])")
    src+=Path('air/qa/check.mjs').read_text()
    run(['node','--input-type=module','-','--check','--profile',str(D/'game-check.html')]+(['--desktop'] if desktop else []),src)
if __name__=='__main__':
    (D/'data').mkdir(parents=True,exist_ok=True)
    for task in sys.argv[1:]:
        if task=='suite':
            suite(sys.argv[sys.argv.index('suite')+1:])
            break
        if task=='scenes':
            for desktop in [True,False]:scene('overnight12_check',desktop)
        elif task=='live':
            for slow in [False,True]:scene('air/qa/longplay',False,slow)
        elif task=='flight':
            for desktop in [True,False]:flight(desktop)
        else:raise ValueError(task)
