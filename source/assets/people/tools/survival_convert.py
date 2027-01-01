"""Rebuild the player asset only. Run from work/game with the supplied FBX path."""
import gzip
from hashlib import sha256
import json
from pathlib import Path
import sys
import numpy as np
from convert import BASE, GLB, save
from survival_lod import simplify, normal
from survival_rig import Rig, REFERENCE

BUDGET = dict(Jacket=2450, Eyebrows=190, Hair=1700, Backpack=2350, Gloves=990,
              Mouth1=350, Body3=3700, Eyeleash=160, Eye=510, Jeans=1420, Shoes=1390)


def color(name,points):
    # All paths in the supplied file refer to external, missing maps. Provide a
    # standalone linear vertex palette; finer detail is shaded in bind space.
    x,h,z = points.T
    x = abs(x)
    base = dict(Jacket='c36838',Eyebrows='50302a',Hair='543128',Backpack='52665a',
                Gloves='392c2b',Mouth1='622b30',Body3='d69874',Eyeleash='331d20',
                Eye='f4e7d9',Jeans='394761',Shoes='684333')
    out = np.tile(np.frombuffer(bytes.fromhex(base[name]),'u1'),(len(x),1))
    if name=='Jacket':
        out[(h>150)|(h<100)|((x>39)&(h<114))] = [68,51,45]
        out[(x<1.25)&(z>7)] = [60,44,35]
        out[(h>139)&(h<=150)&(x>18)] = [166,77,45]
        out[(x>34)&(abs(h-119)<1)] = [235,190,108]
    elif name=='Backpack':
        out[(x>15)|(h<108)|(z>-13)] = [46,50,45]
        out[(z<-22)&(h>136)] = [106,116,88]
        out[(z<-28)&(h>118)&(h<124)] = [163,99,54]
        out[(z<-23)&(abs(x-10)<1.15)] = [55,53,42]
    elif name=='Gloves':
        out[h>104] = [94,68,44]
    elif name=='Shoes':
        out[h<3.7] = [40,34,34]
        out[(h>=3.7)&(h<4.3)] = [184,139,84]
    elif name=='Hair':
        out[h<176] = [57,33,28]
        out[h>184] = [102,63,44]
    elif name=='Eye':
        dist = np.hypot(x-3.34,h-173.08)
        out[(z>12)&(dist<.65)] = [97,51,29]
        out[(z>12)&(dist<.35)] = [31,22,21]
    elif name=='Body3':
        out[(z>13.4)&(np.hypot(x/2.59,(h-166.14)/.71)<1)] = [148,68,60]
        out[(h>175)&(z<5)] = [79,47,37]
    return np.column_stack((np.rint((out/255)**2.2*255),np.full(len(x),255))).astype('u1')


def reduce_mesh(rig,name,limit,report):
    p,rest,blink,tri,uv,tiles,parts,w,ids,norm_error = rig.mesh(name)
    faces,tiles,parts = simplify(name,p,rest,tri,tiles,parts,w,limit)
    normals = np.zeros_like(rest)
    fn = normal(rest,faces)
    for col in faces.T:
        np.add.at(normals,col,fn)
    norms = np.linalg.norm(normals,axis=1,keepdims=True)
    normals /= np.maximum(norms,1.e-16)
    retained = np.unique(faces)
    assert (w[retained].sum(0)>0).all()
    report['parts'][name] = dict(sourcePoints=len(p),points=len(retained),
        sourceTriangles=len(tri),triangles=len(faces),maxInputSumError=norm_error)
    groups = {'Backpack':'pack','Eye':'head','Hair':'head','Mouth1':'head',
              'Eyebrows':'head','Eyeleash':'head'}
    # Separate the head for blink deltas and the pack for seated clearance.
    group = np.full(len(faces),groups.get(name,'body'),dtype='<U4')
    if name=='Body3':
        group[parts!=2] = 'head'
    for key in np.unique(group):
        mask = group==key
        pair,index = np.unique(np.stack((faces[mask],tiles[mask]),2).reshape(-1,2),axis=0,return_inverse=True)
        src,texture = pair.T
        order = np.argsort(-w[src],axis=1,kind='stable')[:,:20]
        weight = np.take_along_axis(w[src],order,axis=1).astype('<f4')
        joints = ids[order].astype('u1')
        joints[weight==0] = 0
        check = np.zeros_like(w[src])
        np.put_along_axis(check,order,weight,1)
        error = float(np.max(abs(check-w[src])))
        assert error<1.e-7 and np.array_equal(check>0,w[src]>0)
        report['maxWeightError'] = max(report['maxWeightError'],error)
        report['maxSumError'] = max(report['maxSumError'],float(abs(check.sum(1)-1).max()))
        pos = rest[src].round(4).astype('<f4')
        bad = np.linalg.norm(normal(pos,index.reshape(-1,3)),axis=1)==0
        if bad.any():
            fine = np.isin(src,src[index.reshape(-1,3)[bad]])
            pos[fine] = rest[src[fine]]
        assert np.isfinite(pos).all() and np.min(norms[src])>1.e-14
        assert np.linalg.norm(normal(pos,index.reshape(-1,3)),axis=1).min()>0, name
        def pad(x):
            return np.pad(x,((0,0),(0,20-x.shape[1])))
        yield key,dict(name=name,position=pos,indices=index.flatten(),
            normals=np.round(normals[src]*127).astype('i1'),color=color(name,p[src]),
            uv=uv[texture].astype('<f4'),blink=blink[src].round(5).astype('<f4'),
            joints=pad(joints),weights=pad(weight))


def convert(path):
    if not __debug__:
        raise ValueError('Conversion requires assertions')
    rig = Rig(path)
    report = dict(sourceSHA256=sha256(path.read_bytes()).hexdigest(),inputBytes=path.stat().st_size,
        referenceSHA256=sha256(REFERENCE.read_bytes()).hexdigest(),joints=len(rig.joints),
        weightedJoints=len(rig.active),sourceShapes=rig.shapeCount,parts={},
        maxWeightError=0.,maxSumError=0.,vertices=0,influences=0,aboveFour=0,maxInfluences=0)
    batches = dict(body=[],head=[],pack=[])
    for name,limit in BUDGET.items():
        for key,section in reduce_mesh(rig,name,limit,report):
            batches[key].append(section)
        print(name,report['parts'][name]['triangles'],flush=True)
    glb = GLB()
    meshes,materials,nodes = [],[],list(rig.nodes)
    roots = [rig.joints.index('pelvis')]
    for key,batch in batches.items():
        def join(k):
            return np.concatenate([section[k] for section in batch])
        indices,ranges = [],[]
        start = 0
        for section in batch:
            ranges.append([section['name'],start,len(section['position'])])
            indices.append(section['indices']+start)
            start += len(section['position'])
        assert start<65536
        joints,w = join('joints'),join('weights')
        count = (w>0).sum(1)
        report['vertices'] += start
        report['influences'] += int(count.sum())
        report['aboveFour'] += int((count>4).sum())
        report['maxInfluences'] = max(report['maxInfluences'],int(count.max()))
        attrs = dict(POSITION=glb.add(join('position'),'VEC3',bounds=True),
                     NORMAL=glb.add(join('normals'),'VEC3',True),
                     COLOR_0=glb.add(join('color'),'VEC4',True),
                     TEXCOORD_0=glb.add(join('uv'),'VEC2'))
        for i in range((count.max()+3)//4):
            s = slice(i*4,i*4+4)
            attrs['JOINTS_'+str(i)] = glb.add(joints[:,s],'VEC4')
            attrs['WEIGHTS_'+str(i)] = glb.add(w[:,s],'VEC4')
        primitive = dict(attributes=attrs,indices=glb.add(np.concatenate(indices).astype('<u2'),'SCALAR'),
                         material=len(materials))
        mesh = dict(primitives=[primitive])
        if key=='head':
            primitive['targets'] = [dict(POSITION=glb.add(join('blink'),'VEC3',bounds=True))]
            mesh.update(weights=[0],extras=dict(targetNames=['Blink']))
        materials.append(dict(name='Survival_'+key,doubleSided=True,
                         pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=.79)))
        roots.append(len(nodes))
        nodes.append(dict(name='Survival_'+key,skin=0,mesh=len(meshes),extras=dict(regions=ranges)))
        meshes.append(mesh)
    skin = dict(skeleton=roots[0],joints=list(range(len(rig.joints))),
                inverseBindMatrices=glb.add(rig.inverses,'MAT4'))
    data = glb.finish(extensionsUsed=['KHR_mesh_quantization'],extensionsRequired=['KHR_mesh_quantization'],
                      scenes=[dict(nodes=roots)],skins=[skin],nodes=nodes,meshes=meshes,materials=materials)
    for field in ('sourcePoints','points','sourceTriangles','triangles'):
        report[field] = sum(p[field] for p in report['parts'].values())
    report.update(glbSHA256=sha256(data).hexdigest(),glbBytes=len(data))
    return data,report


if __name__=='__main__':
    data,report = convert(Path(sys.argv[1]))
    packed = gzip.compress(data,compresslevel=9,mtime=0)
    assert gzip.decompress(packed)==data
    report.update(gzipBytes=len(packed),gzipSHA256=sha256(packed).hexdigest())
    out = BASE/'models'
    save(out/'survival_character.low.glb',data)
    save(out/'survival_character.low.glb.gz',packed)
    save(out/'survival_character.json',(json.dumps(report,indent=2)+'\n').encode())
    print(json.dumps(report,indent=2))
