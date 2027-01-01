"""Bind the supplied Y-up FBX to the same joint spaces as the player clips."""
from collections import defaultdict
from pathlib import Path
import numpy as np
from scipy.spatial.transform import Rotation
from bip01 import reference, align
from fbx import read_fbx

REFERENCE = Path(__file__).resolve().parents[4]/'resources/rocketbox/Male_Adult_10.low.glb'


class Rig:
    def __init__(self, path):
        doc = read_fbx(path)
        objects = doc['Objects']
        self.children = defaultdict(list)
        nodes = {n.fields[0]:n for n in objects.children}
        parent, models, pivots, active = {}, {}, {}, set()
        for link in doc['Connections'].all('C'):
            if link.fields[0] != 'OO':
                continue
            a,b = link.fields[1:3]
            self.children[b].append(nodes[a])
            if b in nodes and nodes[b].name == 'Model':
                if nodes[a].name == 'Model':
                    parent[nodes[a].fields[1]] = nodes[b].fields[1]
                if nodes[a].name == 'Geometry':
                    models[a] = nodes[b]
        self.geometry = {models[g.fields[0]].fields[1]:g for g in objects.all('Geometry')
                         if g.fields[2]=='Mesh'}
        for c in objects.all('Deformer'):
            if c.fields[2] != 'Cluster':
                continue
            k = self.bone(c)
            point = c.value('TransformLink')[12:15]*.01
            assert np.allclose(pivots.setdefault(k,point),point)
            if len(c.value('Indexes',[])):
                active.add(k)
        self.active = active
        self.shapeCount = sum(g.fields[2]=='Shape' for g in objects.all('Geometry'))
        self.prepare(parent,pivots)

    def sub(self,node,kind):
        return [x for x in self.children[node.fields[0]] if x.name==kind]

    def bone(self,cluster):
        bone, = self.sub(cluster,'Model')
        return bone.fields[1]

    def prepare(self,parents,pivots):
        frames, hierarchy = reference(REFERENCE)
        mapping = dict(pelvis='Pelvis',spine_01='Spine',spine_03='Spine1',
                       spine_04='Spine2',neck_01='Neck',head='Head')
        for side in ('l','r'):
            for src,dst in zip(('clavicle','upperarm','lowerarm','hand','thigh','calf','foot','ball'),
                               ('Clavicle','UpperArm','Forearm','Hand','Thigh','Calf','Foot','Toe0')):
                mapping[src+'_'+side] = side.upper()+'_'+dst
        mapping = {k:'Bip01_'+v for k,v in mapping.items()}
        inverse = {v:k for k,v in mapping.items()}
        use = set(mapping) | self.active
        for k in list(use):
            while k not in mapping:
                k = parents[k]
                use.add(k)
        self.joints = [k for k in pivots if k in use]
        target = {k:frames[v][:3,3] for k,v in mapping.items()}
        # Keep the neck, jaw and collar continuous. The source has five spine
        # joints, the clip has three. Do not scale the jacket per vertebra.
        start,end = 'pelvis','neck_01'
        shifts = [target[k]-pivots[k] for k in [start,end]]
        R,T = {},{}
        for k in mapping:
            if k.endswith(('_l','_r')):
                continue
            t = np.clip((pivots[k][1]-pivots[start][1])/(pivots[end][1]-pivots[start][1]),0,1)
            R[k],T[k] = np.eye(3), shifts[0]*(1-t)+shifts[1]*t
        for s in ('l','r'):
            for a,b in [('thigh','calf'),('calf','foot'),('upperarm','lowerarm'),('lowerarm','hand')]:
                k,j = a+'_'+s,b+'_'+s
                R[k] = align(pivots[j]-pivots[k],target[j]-target[k])
                T[k] = target[k]-R[k]@pivots[k]
            k = 'clavicle_'+s
            R[k] = np.eye(3)
            T[k] = .55*shifts[1]+.45*(target['upperarm_'+s]-pivots['upperarm_'+s])
            # Match the palm plane as well as the long axis, preserving finger curl.
            k = 'hand_'+s
            def basis(x,y):
                x = x/np.linalg.norm(x)
                z = np.cross(x,y)
                z /= np.linalg.norm(z)
                return np.column_stack((x,np.cross(z,x),z))
            src = basis(*[pivots[f+'_01_'+s]-pivots[k] for f in ['middle','index']])
            dst = basis(*[frames['Bip01_'+s.upper()+'_Finger'+i][:3,3]-target[k] for i in '21'])
            R[k] = dst@src.T
            T[k] = target[k]-R[k]@pivots[k]
            # Fit the shoe to the IK solver's heel and ball. Local +X points
            # down, +Y forward, so a flat sole stays level as the leg turns.
            k = 'foot_'+s
            toe = 'ball_'+s
            axis = pivots[toe]-pivots[k]
            yaw = np.arctan2(axis[0],axis[2])
            shoe = Rotation.from_euler('y',yaw).as_matrix()
            flat = frames[mapping[k]][:3,:3]@np.array([[0,-1,0],[0,0,1],[-1,0,0]])
            R[k] = flat @ np.diag([.94,1,.91]) @ shoe.T
            T[k] = target[k]-R[k]@pivots[k]-flat[:,1]*.0205
            R[toe],T[toe] = R[k],T[k]
        self.R,self.T = {},{}
        world, parent = {},{}
        for k in self.joints:
            a = k
            while a not in mapping:
                a = parents[a]
            self.R[k],self.T[k] = R[a],T[a]
            m = world[k] = np.eye(4)
            if k in mapping:
                parent[k] = inverse.get(hierarchy[mapping[k]])
                m[:] = frames[mapping[k]]
            else:
                parent[k] = parents[k]
                m[:3,3] = R[a]@pivots[k]+T[a]
                m[:3,:3] = frames[mapping[a]][:3,:3]
        self.nodes = []
        for k in self.joints:
            frame = np.linalg.inv(world[parent[k]])@world[k] if parent[k] else world[k]
            node = dict(name=mapping.get(k,k),extras=dict(fbxJoint=k),
                        translation=frame[:3,3].round(9).tolist(),
                        rotation=Rotation.from_matrix(frame[:3,:3]).as_quat().round(10).tolist())
            children = [i for i,j in enumerate(self.joints) if parent[j]==k]
            if children:
                node['children'] = children
            self.nodes.append(node)
        assert [k for k in self.joints if not parent[k]] == ['pelvis']
        self.inverses = np.array([np.linalg.inv(world[k]).T for k in self.joints],'<f4')

    def mesh(self,name):
        g = self.geometry[name]
        skin, = [x for x in self.sub(g,'Deformer') if x.fields[2]=='Skin']
        clusters = self.sub(skin,'Deformer')
        c = clusters[0]
        # Blender exported different local axes for the head and garments.
        base = c.value('TransformLink').reshape(4,4).T@c.value('Transform').reshape(4,4).T
        assert np.allclose(base,base.round(),atol=.0001)
        rot = base.round()[:3,:3]
        points = g.value('Vertices').reshape(-1,3)@rot.T
        blink = np.zeros_like(points)
        for shape in self.sub(g,'Deformer'):
            if shape.fields[2]!='BlendShape':
                continue
            for channel in self.sub(shape,'Deformer'):
                delta, = self.sub(channel,'Geometry')
                if delta.fields[1] in ['eyeBlinkLeft','eyeBlinkRight']:
                    blink[delta.value('Indexes')] += delta.value('Vertices').reshape(-1,3)@rot.T*.01
        used = [c for c in clusters if len(c.value('Indexes',[]))]
        ids = [self.joints.index(self.bone(c)) for c in used]
        weights = np.zeros((len(points),len(ids)))
        for i,c in enumerate(used):
            weights[c.value('Indexes'),i] = c.value('Weights')
        total = weights.sum(1,keepdims=True)
        assert weights.min()>=0 and abs(total-1).max()<.003
        weights /= total
        rest = np.zeros_like(points)
        for i,j in enumerate(ids):
            mask = weights[:,i]>0
            k = self.joints[j]
            rest[mask] += (points[mask]@self.R[k].T*.01+self.T[k])*weights[mask,i,None]
        uv = g.all('LayerElementUV')[0]
        coords = uv.value('UV').reshape(-1,2).copy()
        coords[:,1] = 1-coords[:,1]
        polygons = g.value('PolygonVertexIndex')
        starts = np.r_[0,np.where(polygons<0)[0]+1]
        parts = g.all('LayerElementMaterial')[0].value('Materials')
        n = np.diff(starts)
        assert set(n).issubset({3,4,5})
        p = np.where(polygons<0,~polygons,polygons)
        # Fan from the best corner, avoiding thin triangles in quads/pentagons.
        corners, materials = [],[]
        for count in sorted(set(n)):
            first = starts[:-1][n==count]
            faces = first[:,None]+np.arange(count)
            fan = np.array([[0,i,i+1] for i in range(1,count-1)])
            if count>3:
                def quality(offset):
                    a,b,c = (points[p[faces[:,(fan+offset)%count]]]).transpose(2,0,1,3)
                    area = np.linalg.norm(np.cross(b-a,c-a),axis=2)
                    edge = ((a-b)**2+(b-c)**2+(c-a)**2).sum(2)
                    return (area/np.maximum(edge,1.e-14)).min(1)
                off = np.argmax([quality(i) for i in range(count)],0)
                faces = np.take_along_axis(faces,(np.arange(count)+off[:,None])%count,1)
            corners.append(faces[:,fan].reshape(-1,3))
            materials.append(np.repeat(parts[n==count] if len(parts)>1 else np.zeros(len(first),int),count-2))
        corners = np.concatenate(corners)
        return (points,rest,blink,p[corners],coords,uv.value('UVIndex')[corners],
                np.concatenate(materials),weights,np.array(ids),float(abs(total-1).max()))
