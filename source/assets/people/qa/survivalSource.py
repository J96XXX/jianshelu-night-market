"""Verify the reduced mesh against the supplied clusters without writing assets."""
import gzip
from hashlib import sha256
import json
from pathlib import Path
import resource
import struct
import sys
import numpy as np

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
from survival_convert import BASE, convert
from survival_rig import Rig

source = Path(sys.argv[1]) if len(sys.argv)>1 else Path('outputs/survival/source/survival_character.fbx')
folder = BASE/'models'
report = json.loads((folder/'survival_character.json').read_text())
glb = (folder/'survival_character.low.glb').read_bytes()
packed = (folder/'survival_character.low.glb.gz').read_bytes()
assert sha256(source.read_bytes()).hexdigest()==report['sourceSHA256']
assert gzip.decompress(packed)==glb
size = struct.unpack_from('<I',glb,12)[0]
doc = json.loads(glb[20:20+size])
rig = Rig(source)
assert [doc['nodes'][i]['extras']['fbxJoint'] for i in doc['skins'][0]['joints']]==rig.joints
maximum = 0.
checked = 0
seen = set()
for node in doc['nodes']:
    if 'mesh' not in node:
        continue
    primitive = doc['meshes'][node['mesh']]['primitives'][0]
    def read(key,k):
        a = doc['accessors'][primitive['attributes'][key]]
        offset = doc['bufferViews'][a['bufferView']]['byteOffset']+28+size
        return np.frombuffer(glb,{5121:'u1',5126:'<f4'}[a['componentType']],k*a['count'],offset).reshape(-1,k)
    xyz,uv = read('POSITION',3),read('TEXCOORD_0',2)
    weights = np.zeros((len(xyz),len(rig.joints)))
    for i in range(5):
        if 'JOINTS_'+str(i) in primitive['attributes']:
            idx = read('JOINTS_'+str(i),4)
            np.add.at(weights,(np.arange(len(xyz))[:,None],idx),read('WEIGHTS_'+str(i),4))
    for name,start,n in node['extras']['regions']:
        # Join emitted vertices to their source via UV and bind position,
        # independently of collapse order and index reordering.
        _,rest,_,tri,coords,tiles,_,w,ids,_ = rig.mesh(name)
        lookup = {}
        for p,j in zip(tri.ravel(),tiles.ravel()):
            lookup.setdefault(coords[j].astype('<f4').tobytes(),set()).add(p)
        for i in range(start,start+n):
            candidates = lookup[uv[i].tobytes()]
            choices = [j for j in candidates if np.max(abs(rest[j]-xyz[i]))<.000051]
            assert choices,(name,i)
            error,j = min((np.max(abs(weights[i,ids]-w[j])),j) for j in choices)
            assert error<1.e-7 and np.count_nonzero(w[j])==np.count_nonzero(weights[i])
            maximum = max(maximum,error)
            seen.add((name,j))
            checked += 1
assert checked==report['vertices'] and len(seen)==report['points']
print('FBX / GLB UV, joint and weight comparisons',checked,'unique control points',len(seen),'max error',maximum)
del rig
binary,measured = convert(source)
assert binary==glb and all(measured[k]==report[k] for k in measured)
print('Source conversion byte-identical. Peak KiB',resource.getrusage(resource.RUSAGE_SELF).ru_maxrss)
