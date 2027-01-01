"""Offline Army Girl conversion. Usage: python3 convert.py /path/to/army_girl.fbx"""
from pathlib import Path
from hashlib import sha256
import gzip
import json
import struct
import sys
import numpy as np
from bip01 import retarget
from fbx import extract
from reduce import simplify

BASE = Path(__file__).resolve().parents[1]
REFERENCE = BASE.parents[2] / 'resources/rocketbox/low/Female_Adult_16.low.glb'


def palette(p, part):
    # Standalone GLB fallback colours. The game adds detail in bind space.
    x,y,z = p.T
    shade = np.full((len(p), 3), [226, 159, 120])
    shade[part==0] = [72, 90, 68]
    shade[(part==0)&(z<121)] = [49, 62, 68]
    shade[(part==0)&((z<20)|(abs(z-123)<2.8))] = [56, 37, 32]
    shade[(part==1)&(y < -6.5)&(abs(z-178)<.91)&(abs(x)<2.6)] = [167, 58, 57]
    shade[part==2] = [66, 40, 34]
    shade[part==3] = [34, 22, 25]
    shade[part==5] = [250, 235, 219]
    shade[(part==5)&(y<-5.9)] = [52, 34, 31]
    return np.round(np.power(shade / 255, 2.2)*255).astype('u1')


class GLB:
    def __init__(self):
        self.data = bytearray()
        self.views = []
        self.accessors = []

    def add(self, values, kind, normalized=False, bounds=False):
        values = np.ascontiguousarray(values)
        code = {'int8':5120,'uint8':5121,'uint16':5123,'float32':5126}[str(values.dtype)]
        a = dict(bufferView=len(self.views), componentType=code, count=len(values), type=kind)
        if bounds:
            a.update(min=values.min(axis=0).tolist(), max=values.max(axis=0).tolist())
        if normalized:
            a['normalized'] = True
        view = dict(buffer=0, byteOffset=len(self.data), byteLength=values.nbytes)
        if code == 5120 and kind == 'VEC3':
            view['byteStride'] = 4
            values = np.pad(values,((0,0),(0,1)))
            view['byteLength'] = values.nbytes
        self.views.append(view)
        self.data.extend(values.tobytes())
        self.data.extend(bytes(-len(self.data)%4))
        self.accessors.append(a)
        return len(self.accessors)-1

    def finish(self, **root):
        obj = dict(asset=dict(version='2.0',generator='Pirten / people'),
                   buffers=[dict(byteLength=len(self.data))], bufferViews=self.views,
                   accessors=self.accessors, scene=0, **root)
        js = json.dumps(obj,separators=(',',':'),allow_nan=False).encode()
        js += b' '*(-len(js)%4)
        return (struct.pack('<4sIII4s',b'glTF',2,28+len(js)+len(self.data),len(js),b'JSON')+
                js+struct.pack('<I4s',len(self.data),b'BIN\0')+self.data)


def convert(path):
    if not __debug__:
        raise RuntimeError('Keep conversion assertions enabled')
    points, tri, part, uv, tiles, w, names, parents, pivots = extract(path)
    rest, nodes, inverses = retarget(points,w,names,parents,pivots,REFERENCE)
    faces, materials, tiles = simplify(points,tri,part,tiles,w,6300)
    keys = np.stack((faces,tiles,np.broadcast_to(materials[:,None],faces.shape)),axis=-1)
    pairs, index = np.unique(keys.reshape(-1,3),axis=0,return_inverse=True)
    source, uv_id, region = pairs.T
    # One vertex per UV or material split. Smooth across UV seams.
    a,b,c = rest[faces].transpose(1,0,2)
    fn = np.cross(b-a,c-a)
    normals = np.zeros_like(rest)
    for side in faces.T:
        np.add.at(normals,side,fn)
    normals = normals[source]
    lens = np.linalg.norm(normals,axis=1,keepdims=True)
    assert lens.min() > 1.e-10
    normals /= lens
    joint = np.argsort(-w[source],kind='stable')[:,:8].astype('u1')
    weight = np.take_along_axis(w[source],joint,axis=1).astype('<f4')
    joint[weight==0] = 0
    check = np.zeros((len(source),len(names)))
    np.add.at(check,(np.arange(len(source))[:,None],joint),weight)
    assert np.max(abs(w[source]-check)) < 1.e-7
    assert np.all(check.sum(0)>0)
    assert set(np.where((w>0).sum(1)>4)[0]).issubset(source)
    glb = GLB()
    # Round position to 0.1 mm before gzip. Keep UV tiles beyond the first atlas.
    # _CUT stores the undeformed coordinates in 0.1 mm and material island.
    pos = rest[source].round(4).astype('<f4')
    assert np.isfinite(pos).all() and len(pos)<65536
    x,y,z = pos[index.reshape(-1,3)].transpose(1,0,2)
    assert np.all(np.linalg.norm(np.cross(y-x,z-x),axis=1)>0)
    cut = np.column_stack((np.round(points[source]*100)+[6000,2000,100],region)).astype('<u2')
    rgba = np.column_stack((palette(points[source],region),np.full(len(source),255,'u1')))
    attrs = dict(POSITION=glb.add(pos,'VEC3',bounds=True),
                 NORMAL=glb.add(np.round(normals*127).astype('i1'),'VEC3',True),
                 COLOR_0=glb.add(rgba,'VEC4',True),
                 TEXCOORD_0=glb.add(uv[uv_id].astype('<f4'),'VEC2'),
                 _CUT=glb.add(cut,'VEC4'))
    for block in [0,1]:
        s = slice(block*4,block*4+4)
        attrs['JOINTS_'+str(block)] = glb.add(joint[:,s],'VEC4')
        attrs['WEIGHTS_'+str(block)] = glb.add(weight[:,s],'VEC4')
    primitive = dict(attributes=attrs,indices=glb.add(index.flatten().astype('<u2'),'SCALAR'),material=0)
    pelvis = names.index('pelvis')
    skin = dict(joints=list(range(len(names))),skeleton=pelvis,
                inverseBindMatrices=glb.add(inverses.astype('<f4'),'MAT4'))
    data = glb.finish(extensionsUsed=['KHR_mesh_quantization'],
                      extensionsRequired=['KHR_mesh_quantization'],scenes=[dict(nodes=[pelvis,len(nodes)])],
                      nodes=nodes+[dict(name='ArmyGuest',mesh=0,skin=0)],skins=[skin],
                      meshes=[dict(primitives=[primitive])],
                      materials=[dict(name='CoastCotton',doubleSided=True,
                          pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=.78))])
    report = dict(inputBytes=path.stat().st_size,sourceSHA256=sha256(path.read_bytes()).hexdigest(),
                  referenceSHA256=sha256(REFERENCE.read_bytes()).hexdigest(),
                  sourcePoints=len(points),sourceTriangles=len(tri),triangles=len(faces),
                  materialTriangles=np.bincount(materials).tolist(),points=len(np.unique(source)),
                  vertices=len(source),joints=len(names),maxInfluences=int((weight>0).sum(1).max()),
                  keptAboveFour=len(np.unique(source[weight[:,4]>0])),
                  maxWeightError=float(np.max(abs(check-w[source]))),
                  maxSumError=float(np.max(abs(check.sum(1)-1))),
                  glbBytes=len(data),glbSHA256=sha256(data).hexdigest())
    return data,report


def save(path, data):
    temp = path.with_suffix(path.suffix+'.tmp')
    temp.write_bytes(data)
    temp.replace(path)


if __name__=='__main__':
    data, report = convert(Path(sys.argv[1]).expanduser())
    packed = gzip.compress(data,compresslevel=9,mtime=0)
    assert gzip.decompress(packed)==data
    report.update(gzipBytes=len(packed),gzipSHA256=sha256(packed).hexdigest())
    out = BASE/'models'
    out.mkdir(exist_ok=True)
    save(out/'army_girl.low.glb',data)
    save(out/'army_girl.low.glb.gz',packed)
    save(out/'army_girl.json',(json.dumps(report,indent=2)+'\n').encode())
    print(json.dumps(report,indent=2))
