"""Two-file Pages delta only. No offline HTML, baking, recompression or deploy."""
from pathlib import Path
import hashlib,json,os,re,resource,subprocess,tempfile
resource.setrlimit(resource.RLIMIT_CORE,(0,0))
base=Path('outputs/mecha-stage1')
out=Path('.mecha/delta')
patch=out/'patch'
patch.mkdir(exist_ok=True,parents=True)
relay='wss://minigames-relay.prong-jackrabbit.workers.dev'
def digest(path):
    with path.open('rb') as stream:return hashlib.file_digest(stream,'sha256').hexdigest()
before={line[66:]:line[:64] for line in (base/'pages.sha256').read_text().splitlines()}
assert len(before)==121
for name,expected in before.items():
    if digest(base/'pages'/name)!=expected:raise ValueError('Unexpected baseline '+name)
# Share the exact full-build HTML and script transforms. Keep historical
# stage 2 files immutable when rebuilding a delta for newer source.
env=dict(os.environ,GOMAXPROCS='1',GOMEMLIMIT='48MiB')
def render(expr):
    return subprocess.check_output(['node','--max-old-space-size=80','--max-semi-space-size=2',
        '-e',f"process.stdout.write(require('./build.cjs').{expr})"],env=env)
html=render('shell()').decode()
loader=(base/'pages/loader.js').read_text()
jobs=json.loads(loader.split('const jobs=')[1].split(';')[0])
assert len(jobs)==9
for key,paths in jobs:
    assert all(path in before for path in paths)
    html,count=re.subn('(id="'+key+'">)[A-Z_]+</script>',r'\1</script>',html)
    assert count==1,key
assert html.count('<script>GAME_BUNDLE</script>')==1
html=html.replace('<script>GAME_BUNDLE</script>','<script src="loader.js"></script>')
assert 'data-key="KeyR" aria-label="切换降落点"' in html and '全图自由飞' in html
assert len(html.encode())<128*1024
# Native JS-only bundling, one worker and a small GC budget. No asset reads
# by build.cjs or its baking pipeline. Do not touch any existing release.
with tempfile.TemporaryDirectory(dir=out) as temp:
    path=Path(temp)
    (path/'index.html').write_text(html)
    js=render('bundle(false,true)')
    (path/'game.js').write_bytes(js)
    assert len(js)<3*1024*1024 and relay.encode() in js and b'window.sim=' not in js
    assert all(marker in js for marker in [b'FINE_SEA',b'airborne',b'noiseRock',b'airGoal'])
    subprocess.run(['node','--max-old-space-size=80','--max-semi-space-size=2','--check',str(path/'game.js')],check=True)
    for name in ['index.html','game.js']:
        assert digest(path/name)!=before[name]
        (path/name).replace(patch/name)
entries={}
for name,sha in before.items():
    changed=name in ('index.html','game.js')
    file=(patch if changed else base/'pages')/name
    size=file.stat().st_size
    assert size<25*1024*1024
    entries[name]={'bytes':size,'sha256':digest(file) if changed else sha}
delta={k:entries[k] for k in ['index.html','game.js']}
for name,items in [('patch',delta),('pages',entries)]:
    (out/(name+'.sha256')).write_text(''.join(row['sha256']+'  '+key+'\n' for key,row in items.items()))
manifest={'baseline':'mecha-stage1/pages','changed':delta,'unchanged':len(before)-len(delta),
          'files':len(entries),'total':sum(r['bytes'] for r in entries.values()),
          'largest':max(r['bytes'] for r in entries.values()),'relay':relay}
(out/'delivery.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(manifest,ensure_ascii=False,indent=2))
