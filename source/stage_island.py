"""Publish the verified local release into the existing split loader layout."""
from pathlib import Path
import hashlib
import re
from shutil import copyfile
import os

deploy = Path('../../deploy')
html = Path('../island.html')
target = Path('../../outputs/丰城建设路夜市-海岛并入版.html')
doc = html.read_bytes()
prefix, game = doc.rsplit(b'<script>',1)
game, suffix = game.rsplit(b'</script>',1)
assert b'window.sim=' not in game and b'islandtest' in game and b'tvtest' in game
assert b'OpenStreetMap contributors' in prefix and b'opendatacommons.org/licenses/odbl/' in prefix
assert (deploy/'loader.js').is_file()
count=0
def check(match):
    global count
    key=match[2].decode()
    paths=['asset-1','asset-2'] if key=='asset' else [key]
    payload=b''.join((deploy/'assets'/f'{x}.txt').read_bytes() for x in paths)
    assert match[3]==payload, f'Split assets changed for {key}'
    count+=1
    return match[1]+b'</script>'
index=re.sub(rb'(<script type="[^"]+" id="([^"]+)">)(.*?)</script>',check,prefix,flags=re.S)
assert count==9
index=(index+b'<script src="loader.js"></script>'+suffix).replace(b'\r\n',b'\n')
if target.exists() and target.read_bytes()!=doc:
    old=target.read_bytes()
    backup=Path('../../checks/island-review')/(target.stem+'-'+hashlib.sha256(old).hexdigest()[:12]+'.html')
    backup.parent.mkdir(parents=True, exist_ok=True)
    if not backup.exists():
        os.link(target,backup)
    assert backup.read_bytes()==old
    print('Prior revision',backup)
if not target.exists() or target.read_bytes()!=doc:
    staged=target.with_suffix('.html.new')
    copyfile(html,staged)
    assert staged.read_bytes()==doc
    staged.replace(target)
assert target.read_bytes()==doc
for name,content in [('game.js',game),('index.html',index)]:
    tmp=deploy/(name+'.new')
    tmp.write_bytes(content)
    tmp.replace(deploy/name)
print(target,len(doc),hashlib.sha256(doc).hexdigest())
print('game.js',len(game),'index.html',len(index),'asset tags',count)
