# Run in work/game after node build.cjs --overnight10 [--check].
# Run from work/game, each test has its own state, renderer and audio mocks.
import os,pathlib,subprocess,re,concurrent.futures,sys,time
night=os.environ.get('FINAL_NIGHT')
if night and night not in ('8','9','10'):raise ValueError('FINAL_NIGHT must be 8, 9 or 10')
stage11=night or '--overnight11' in sys.argv
if '--overnight11' in sys.argv:sys.argv.remove('--overnight11')
base=pathlib.Path('.stage11' if stage11 else '.stage10')
if night:base=pathlib.Path('.final-night')/night
for folder in ('units','scenes'):(base/folder).mkdir(parents=True,exist_ok=True)
release=str(base/('overnight11.html' if stage11 else 'overnight10.html'))
if night:release=str(base/'game.html')
os.environ.update(ULTIMATE12_FILE=release,CROWD_CANDIDATE=release,CONTROL_CHECK=release.replace('.html','-check.html'))
jobs=[]
def scene(name,args='',**env):
 jobs.append(('scenes',name,['node','game_smoke.mjs',*args.split()],env))
def formal(name,args='',**env):scene(name,'--ultimate12 '+release+' '+args,**env)
if stage11:scene("overnight11","--check --overnight11")
scene("overnight10","--check --overnight10")
scene('overnight9','--check --overnight9')
scene('lanterns','--check --lanterns')
scene('replay','--check --matches --replay')
scene('rain','--check',AUDIT9_TEST='1')
formal('rain-release',AUDIT9_TEST='1')
for name in 'audit9 detail contacts surrender-interrupt matches horizon vehicles dialogue experience angling shops island island-fishing wildlife furniture tv controls armory home leisure surrender-cast surrender-audio audio-review surrender guidance journal hills shift price-only home-restore pack-restore wardrobe-restore audit-controls'.split():
 scene(name,'--check --'+name)
scene('tvmedia','--check --tv --tv-media')
scene('pair-drive','--check',DETAIL_TEST='pair')
for v in ['milk','elder','kid','1','patrol']:scene('voice-'+v,'--check',VOICE_TEST=v)
for v in ['1','stall','pair']:formal('hook-'+v,DETAIL_TEST=v)
formal('home-release',HOME_TEST='1')
formal('tv-release','--tv')
formal('startup')
scene('bend-preview','--check --bend-preview')
formal('bend-release','--bend-preview')
scene('final-preview','--check --final-preview')
formal('final-release','--final-preview')
for hook in 'front tea book armory stairs vault port table desk wc shower robe catch trophy fridge stove'.split():formal('home-'+hook, HOME_TEST=hook)
for hook in ['1','night']:formal('wild-'+hook,WILD_TEST=hook)
for hook in ['1','wall']:formal('controls-'+hook,CONTROL_TEST=hook)
for hook in ['1','night','drive']:formal('isle-'+hook,ISLAND_TEST=hook)
scene('playthrough','--check')
units=[('units',p.name,['node',p.name],{}) for p in sorted(pathlib.Path('.').glob('*_test.mjs'))]
if sys.argv[1:]:
 requested=set(sys.argv[1:])
 jobs=[j for j in jobs+units if j[1] in requested]
 missing=requested-{j[1] for j in jobs}
 if missing:sys.exit('Unknown jobs '+str(missing))
else:
 jobs[0:0]=units
 jobs.sort(key=lambda j: j[1] not in ['overnight11','audit9','dialogue','home-port','furniture','overnight9','overnight9_test.mjs','reachability_test.mjs','island'])
 if '--resume' in os.environ.get('OPTIONS',''):
  done={line.split()[1] for line in (base/'regression.log').read_text().splitlines() if len(line.split())==5 and line.split()[2]=='0'}
  jobs=[j for j in jobs if j[1] not in done]
def run(job):
 folder,key,cmd,env=job
 path=base/folder/key
 start=time.time()
 with path.open('w') as out:
  try:r=subprocess.run(cmd,stdout=out,stderr=subprocess.STDOUT,env={**os.environ,**env},timeout=580).returncode
  except subprocess.TimeoutExpired:r=124
 text=path.read_text(errors='replace')
 n=re.search(r'^ℹ pass (\d+)|^(\d+)/\2 tests passed',text,re.M)
 total=next((int(x) for x in n.groups() if x),0) if n else 0
 if folder=='units' and (not total or re.search(r'^ℹ (?:skipped|cancelled|fail) [1-9]',text,re.M)):r=r or 1
 print(folder,key,r,total,round(time.time()-start,1),flush=True)
 return r
with concurrent.futures.ThreadPoolExecutor(max_workers=int(os.environ.get("SUITE_WORKERS",2))) as pool:
 codes=list(pool.map(run,jobs))
sys.exit(any(codes))
