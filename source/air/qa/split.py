"""Extract an existing offline release in 64 KiB chunks. No build, upload or network."""
from pathlib import Path
import hashlib,json,shutil,os,tempfile
if not __debug__:
    raise RuntimeError("Run without -O so all integrity checks are active")
source=Path('.mecha/game.html')
legacy=Path('../../deploy')
dest=Path('outputs/mecha-stage4')
dest.mkdir(parents=True,exist_ok=True)
# Always verify a fresh tree. Never mix previous files with a new release.
staging=tempfile.TemporaryDirectory(dir=dest)
out=Path(staging.name)
offline=out/'丰城建设路夜市-海隼07第四阶段.html'
web=out/'pages'
web.mkdir(exist_ok=True)
(web/'assets').mkdir(exist_ok=True)
size=65536
relay=b'wss://minigames-relay.prong-jackrabbit.workers.dev'
def digest(path):
    with path.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def until(f,token,write):
    """Leave cursor immediately after token even if split across chunks."""
    while True:
        chunk=f.read(size)
        if not chunk:raise ValueError(token)
        i=chunk.find(token)
        if i>=0:
            write(chunk[:i])
            f.seek(i+len(token)-len(chunk),1)
            return
        if len(chunk)<len(token):raise ValueError(token)
        take=len(chunk)-len(token)+1
        write(chunk[:take]);f.seek(take-len(chunk),1)
def has(path,token):
    with path.open('rb') as f:
        try:until(f,token,lambda _:None)
        except ValueError:return False
        return True
assert has(source,relay) and not has(source,b'window.sim=')
assert has(source,b'id="flightTrip"') and has(source,b'id="airHangar"')
assert source.stat().st_size<=42_000_000,source
# build.cjs replaces the source atomically. Share its inode when possible.
try:os.link(source,offline)
except OSError:shutil.copyfile(source,offline)
assert digest(offline)==digest(source)
for name in ['loader.js','island-preview.html']:shutil.copyfile(legacy/name,web/name)
for name in ['audio','tv']:shutil.copytree(legacy/name,web/name,dirs_exist_ok=True)
jobs=json.loads((web/'loader.js').read_text().split('const jobs=')[1].split(';')[0])
assert len(jobs)==9 and len(dict(jobs)['asset'])==2
for _,parts in jobs:
    assert parts and all(Path(p).parent==Path('assets') for p in parts)
def field(name):return b'id="'+name.encode()+b'">'
checks=[]
with offline.open('rb') as src,(web/'index.html').open('wb') as page:
    for name,files in jobs:
        marker=field(name)
        until(src,marker,page.write);page.write(marker)
        begin=src.tell()
        until(src,b'</script>',lambda _:None)
        length=src.tell()-begin-len(b'</script>')
        assert length>0
        src.seek(begin)
        for i,path in enumerate(files):
            n=length*(i+1)//len(files)-length*i//len(files)
            with (web/path).open('wb') as asset:
                while n:
                    buf=src.read(min(n,size))
                    assert buf
                    asset.write(buf);n-=len(buf)
        assert src.read(9)==b'</script>'
        page.write(b'</script>')
    until(src,b'<script>',page.write)
    with (web/'game.js').open('wb') as js:until(src,b'</script>',js.write)
    page.write(b'<script src="loader.js"></script>')
    shutil.copyfileobj(src,page,length=size)
assert has(web/'game.js',relay) and not has(web/'game.js',b'window.sim=')
# Independently reconstruct the offline document by walking the split index.
with (web/'index.html').open('rb') as page,offline.open('rb') as src:
    def verify(buf):
        assert src.read(len(buf))==buf,src.tell()
    def merge(key,paths):
        start=src.tell()
        for path in paths:
            with (web/path).open('rb') as part:
                while buf:=part.read(size):verify(buf)
        checks.append([key,src.tell()-start,paths])
    for key,paths in jobs:
        marker=field(key)
        until(page,marker,verify);verify(marker)
        merge(key,paths)
    until(page,b'<script src="loader.js"></script>',verify)
    verify(b'<script>');merge('game.js',['game.js']);verify(b'</script>')
    while buf:=page.read(size):verify(buf)
    assert not src.read(1)
files=sorted(p for p in web.rglob('*') if p.is_file())
for p in files:
    assert p.stat().st_size<25*1024**2,p
    if p.relative_to(web).parts[0] in ['loader.js','island-preview.html','audio','tv']:
        assert digest(p)==digest(legacy/p.relative_to(web))
with (out/'pages.sha256').open('w') as manifest:
    for p in files:print(digest(p),'',p.relative_to(web),file=manifest)
result={'offline':offline.name,'sha256':digest(offline),'bytes':offline.stat().st_size,'files':len(files),
    'total':sum(p.stat().st_size for p in files),'max':max(p.stat().st_size for p in files),
    'reassembled':checks,'relay':relay.decode(),'sizes':{str(p.relative_to(web)):p.stat().st_size for p in files}}
(out/'delivery.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
(out/'offline.sha256').write_text(result['sha256']+'  '+offline.name+'\n')
# Commit only verified artifacts. Keep the per-suite QA ledger outside this set.
previous=dest/'pages'
if previous.exists():previous.rename(out/'old-pages')
try:
    web.rename(previous)
except OSError:
    if (out/'old-pages').exists():(out/'old-pages').rename(previous)
    raise
for item in [offline,out/'pages.sha256',out/'offline.sha256',out/'delivery.json']:
    item.replace(dest/item.name)
staging.cleanup()
print(result['sha256'],result['bytes'],result['files'],result['total'],result['max'])
print('OK: byte comparison incl. index,',len(checks),'payloads')
