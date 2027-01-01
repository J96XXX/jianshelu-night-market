"""Small read-only binary FBX reader. Reads clusters before any four-weight limit."""
from pathlib import Path
from struct import unpack, calcsize
from zlib import decompress
import numpy as np


class Node:
    def __init__(self, name, fields, children):
        self.name, self.fields, self.children = name, fields, children

    def all(self, name):
        return [n for n in self.children if n.name == name]

    def value(self, name, default=None):
        return next((n.fields[0] for n in self.children if n.name == name), default)


def read_fbx(path):
    with Path(path).open('rb') as f:
        def read(fmt):
            return unpack('<'+fmt, f.read(calcsize('<'+fmt)))

        if f.read(23) != b'Kaydara FBX Binary  \0\x1a\0':
            raise ValueError('Expected binary FBX')
        version, = read('I')
        def field():
            kind = f.read(1).decode('ascii')
            if kind in 'SR':
                data = f.read(read('I')[0])
                return data.split(b'\0')[0].decode(errors='replace') if kind == 'S' else data
            if kind in 'fdilbc':
                count, codec, length = read('III')
                data = f.read(length)
                return np.frombuffer(decompress(data) if codec else data,
                                     '<'+dict(f='f4',d='f8',l='i8',i='i4',b='u1',c='u1')[kind], count)
            return read(dict(Y='h', C='?', I='i', F='f', D='d', L='q')[kind])[0]

        def nodes(end):
            out = []
            while f.tell() < end:
                stop, count, _, size = read('QQQB' if version >= 7500 else 'IIIB')
                if stop == 0:
                    break
                name = f.read(size).decode()
                fields = [field() for _ in range(count)]
                out.append(Node(name, fields, nodes(stop)))
                if f.tell() != stop:
                    raise ValueError('Invalid FBX node '+name)
            return out
        return {n.name:n for n in nodes(Path(path).stat().st_size)}


def extract(path):
    tree = read_fbx(path)
    objects = tree['Objects']
    mesh, = objects.all('Geometry')
    points = mesh.value('Vertices').reshape(-1, 3)
    index = mesh.value('PolygonVertexIndex').reshape(-1, 3)
    if (index[:, :2] < 0).any() or (index[:, 2] >= 0).any():
        raise ValueError('Expected triangles')
    triangles = np.where(index < 0, ~index, index)
    uv = mesh.all('LayerElementUV')[0]
    assert uv.value('MappingInformationType') == 'ByPolygonVertex'
    coords = uv.value('UV').reshape(-1, 2).copy()
    coords[:, 1] = 1 - coords[:, 1]
    tiles = uv.value('UVIndex').reshape(-1, 3)
    parts = mesh.all('LayerElementMaterial')[0].value('Materials')
    assert [m.fields[1] for m in objects.all('Material')] == [
        'body', 'head', 'hair', 'eyelashes', 'body_skin', 'eyes']
    models = {n.fields[0]:n.fields[1] for n in objects.all('Model')}
    links = [n.fields[1:3] for n in tree['Connections'].all('C') if n.fields[0]=='OO']
    joints = {dst:models[src] for src,dst in links if src in models}
    parents = {models[src]:models[dst] for src,dst in links if src in models and dst in models}
    clusters = [n for n in objects.all('Deformer') if n.fields[2]=='Cluster']
    names = [joints[c.fields[0]] for c in clusters]
    weights = np.zeros((len(points), len(names)))
    pivots = {}
    for i, c in enumerate(clusters):
        weights[c.value('Indexes'), i] = c.value('Weights')
        pivots[names[i]] = c.value('TransformLink')[12:15]
    assert len(set(names)) == len(names) == 77
    assert (weights >= 0).all() and np.max(abs(weights.sum(1)-1)) < 2e-6
    weights /= weights.sum(1, keepdims=True)
    return points, triangles, parts, coords, tiles, weights, names, parents, pivots
