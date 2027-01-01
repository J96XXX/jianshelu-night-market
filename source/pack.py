"""Bake the existing street into spatial batches, leaving parked bikes individually selectable."""
import sys, math, json, struct, gzip, collections
from pathlib import Path
import cv2
import numpy as np

source = Path(sys.argv[1]).read_bytes()
header_len = struct.unpack_from('<I', source, 12)[0]
g = json.loads(source[20:20+header_len])
binary = memoryview(source)[28+header_len:]
def view(i):
    v = g['bufferViews'][i]
    start = v.get('byteOffset',0)
    return binary[start:start+v['byteLength']]
def array(i):
    a = g['accessors'][i]
    return np.frombuffer(view(a['bufferView']), dtype={5123:'H',5126:'f',5125:'I'}[a['componentType']]).reshape(a['count'],-1)
def encode(x):
    return np.rint(np.clip(x,0,1)*255).astype('B')

buf = bytearray()
def append(data):
    buf.extend(bytes(-len(buf)%4))
    entry = [len(buf),len(data)]
    buf.extend(data)
    return entry

meta = dict(textures=[], chunks=[], stalls=[], bikes=[], shops=[], staff=[], doors=[])
grid = np.zeros((2680,300),'uint8')
for im in g['images']:
    meta['textures'].append(append(view(im['bufferView'])))
batches=collections.defaultdict(list)
for category,root in enumerate(g['scenes'][0]['nodes']):
    for num,i in enumerate(g['nodes'][root]['children']):
        obj=g['nodes'][i]
        name=obj['name']
        x,y,z=obj['translation']
        if category==7 and not name.startswith(('cook','shop','buy')): continue
        if category==7 and name.startswith('buy') and num%3: continue
        yaw=2*math.atan2(obj['rotation'][1],obj['rotation'][3])
        if category==7:
            meta['staff'].append([round(x,3),round(z,3),round(yaw+math.pi,3),name.split(' ')[0][:4]])
            continue
        if category==2 and '气球' not in name:
            meta['stalls'].append([x,z,name.split(' · ')[0].strip()])
        if category==0 and abs(x)>7 and '弧形' not in name:
            width=0
            for part in g['meshes'][obj['mesh']]['primitives']:
                vert=array(part['attributes']['POSITION'])
                back=vert[vert[:,2]<-4,0]
                if len(back): width=max(width,round(float(np.ptp(back)),3))
            meta['shops'].append([x,z,name.split(' · ')[0],width])
        if category==3: meta['bikes'].append([x,y,z,yaw-math.pi/2])
        cs,sn=math.cos(yaw),math.sin(yaw)
        rot=np.array([[cs,0,sn],[0,1,0],[-sn,0,cs]],dtype='f')
        for prim in g['meshes'][obj['mesh']]['primitives']:
            mid=prim['material']
            mat=g['materials'][mid]
            pbr=mat['pbrMetallicRoughness']
            texture=pbr.get('baseColorTexture',{}).get('index',-1)
            tag=mat['name']
            kind={'接触阴影':'shadow','窗玻璃':'glass','实景沥青':'road','树叶':'leaf','深色窗玻璃':'pane'}.get(tag,'solid')
            a=prim['attributes']
            p=(array(a['POSITION'])@rot.T+np.array([x,y,z],'f'))
            n=array(a['NORMAL'])@rot.T
            faces=array(prim['indices']).reshape(-1,3).astype('i')
            if category not in (3,4) and kind!='shadow':
                tri=p[faces]
                tri=tri[(tri[:,:,1].min(axis=1)<1.67)&(tri[:,:,1].max(axis=1)>.248)]
                coords=np.rint((tri[:,:,[0,2]]+[15,200])*10).astype('i')
                for t in coords: cv2.fillConvexPoly(grid,t,1)
            c=array(a['COLOR_0'])[:,:3]/65535. if 'COLOR_0' in a else np.ones_like(p)
            emission=np.array(mat.get('emissiveFactor',[0.,0.,0.]))
            params=np.empty((len(p),4),'B')
            params[:,:3]=encode(np.sqrt(emission))
            params[:,3]=int(255*(1-pbr.get('roughnessFactor',.9)))
            uv=array(a['TEXCOORD_0']) if texture>=0 else None
            batch=(math.floor(z/10),texture,kind,num if category==3 else -1,category==7)
            batches[batch].append((p,n,encode(np.sqrt(c)),params,uv,faces))
# Trace real walkable paths from pavement to the display aisle using the collision mesh.
walk=1-cv2.dilate(grid,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5)))
for x,z,title,width in meta['shops']:
    if abs(abs(x)-7.38)>.05 or width<2:continue
    side=1 if x>0 else -1
    candidates=[]
    for i in range(round((z+200-width/2+.35)*10),round((z+200+width/2-.35)*10)):
        if not 60<i<2639: continue
        line=walk[i,150+side*np.arange(62,109)]
        end=np.where(line==0)[0]
        reach=int(end[0]) if len(end) else 47
        if reach>=22:candidates.append((i,reach))
    if not candidates:continue
    idx=np.array([a for a,b in candidates])
    groups=np.split(idx,np.where(np.diff(idx)>1)[0]+1)
    lane=max(groups,key=len)
    door=lane[len(lane)//2]
    meta['doors'].append([side,round(door/10-200,2),round(min(9.2,6.2+dict(candidates)[door]*.1-.18),2),title,z,width])
print('shops',meta['shops'][:3],'open',len(meta['doors']),'staff',len(meta['staff']),meta['staff'][:3])
meta['grid']=append(grid.tobytes())
for (tile,texture,kind,bike,crowd),items in batches.items():
    rows=list(zip(*items))
    pos=np.concatenate(rows[0])
    normal=np.concatenate(rows[1])
    offset=np.cumsum([0]+[len(x) for x in rows[0]])
    indices=np.concatenate([row[-1]+start for row,start in zip(items,offset)])
    # Keep silhouette and signage at distance, cull subpixel detail.
    tri=pos[indices]
    area=np.linalg.norm(np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]),axis=1)
    large=(area>.004) | (texture>=0)
    medium=(area>.00072) | large
    ordered=np.concatenate([indices[large],indices[medium & ~large],indices[~medium]])
    origin=(pos.max(axis=0)+pos.min(axis=0))*.5
    unit=np.maximum((pos.max(axis=0)-origin)/32760,.00025)
    attrs=[append(np.rint((pos-origin)/unit).astype('h').tobytes()),
           append(np.rint(normal.clip(-1,1)*127).astype('b').tobytes()),
           append(np.concatenate(rows[2]).tobytes()),append(np.concatenate(rows[3]).tobytes()),
           append(ordered.astype('H' if len(pos)<65536 else 'I').tobytes())]
    if texture>=0:attrs.append(append(np.concatenate(rows[4]).astype('f').tobytes()))
    meta['chunks'].append(dict(attrs=attrs,origin=origin.tolist(),unit=unit.tolist(),texture=texture,
        kind=kind,bike=bike,crowd=crowd,medium=int(medium.sum()*3),large=int(large.sum()*3)))
head=json.dumps(meta,ensure_ascii=False,separators=(',',':')).encode()
head+=b' '*(-len(head)%4)
Path('../city2.gz').write_bytes(gzip.compress(struct.pack('<I',len(head))+head+buf,compresslevel=4))
print(len(meta['chunks']),len(meta['stalls']),len(meta['bikes']),len(buf))
cv2.imwrite('../collision2.png',grid*255)

