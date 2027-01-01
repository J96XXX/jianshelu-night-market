"""Rebind a centimetre, Z-up A-pose to the game's metre, Y-up Bip01 clip space."""
import json
import struct
import numpy as np
from scipy.spatial.transform import Rotation


def reference(path):
    # Only the joint frames are needed. Do not decode or duplicate any Rocketbox mesh.
    with path.open('rb') as f:
        f.seek(12)
        length, kind = struct.unpack('<I4s', f.read(8))
        assert kind == b'JSON'
        scene = json.loads(f.read(length))
    frames, hierarchy = {}, {}
    def visit(i, parent, matrix):
        node = scene['nodes'][i]
        name = node['name'].replace(' ', '_')
        frame = np.eye(4)
        frame[:3, :3] = Rotation.from_quat(node.get('rotation',[0,0,0,1])).as_matrix()
        frame[:3, 3] = node.get('translation',[0]*3)
        assert np.allclose(node.get('scale',[1]*3), 1) or 'mesh' in node
        frames[name] = matrix @ frame
        hierarchy[name] = parent
        for child in node.get('children', []):
            visit(child, name, frames[name])
    for root in scene['scenes'][0]['nodes']:
        visit(root, None, np.eye(4))
    return frames, hierarchy


def align(a,b):
    # Minimal swing preserves roll. Stretch only along the bone axis.
    x = a / np.linalg.norm(a)
    y = b / np.linalg.norm(b)
    u,v,w = np.cross(x,y)
    K = np.array([[0,-w,v],[w,0,-u],[-v,u,0]])
    rot = np.eye(3) + K + (K @ K)/(1 + x@y)
    return rot @ (np.eye(3) + (np.linalg.norm(b)/np.linalg.norm(a)-1)*np.outer(x,x))


def retarget(points, weights, joints, parents, pivots, reference_path):
    frames, hierarchy = reference(reference_path)
    mapping = dict(pelvis='Pelvis',spine_01='Spine',spine_02='Spine1',
                   spine_03='Spine2',neck_01='Neck',head='Head')
    segments = {}
    for s in ['l','r']:
        for seq in [('clavicle','upperarm','lowerarm','hand'),('thigh','calf','foot','ball')]:
            for a,b in zip(seq,seq[1:]):
                segments[a+'_'+s] = b+'_'+s
        for k,v in zip(['clavicle','upperarm','lowerarm','hand','thigh','calf','foot','ball'],
                       ['Clavicle','UpperArm','Forearm','Hand','Thigh','Calf','Foot','Toe0']):
            mapping[k+'_'+s] = s.upper()+'_'+v
    mapped = {k:'Bip01_'+v for k,v in mapping.items()}
    axes = np.array([[1,0,0],[0,0,1],[0,-1,0]]) * .0087
    source = {k:axes@p for k,p in pivots.items()}
    target = {k:frames[v][:3,3].copy() for k,v in mapped.items()}
    # Preserve the original neck length above the clavicles and the sole plane.
    target['head'] = target['neck_01'] + source['head'] - source['neck_01']
    transforms = {}
    for k in mapping:
        s = k[-1]
        if k.startswith('foot_'):
            rot = Rotation.from_euler('y', .18 if s=='l' else -.18).as_matrix()
        elif k.startswith('ball_'):
            rot = transforms['foot_'+s][0]
            target[k] = rot @ source[k] + transforms['foot_'+s][1]
        elif k.startswith('hand_'):
            a = source['middle_01_'+s] - source[k]
            b = frames['Bip01_'+s.upper()+'_Finger2'][:3,3] - target[k]
            rot = align(a, b*np.linalg.norm(a)/np.linalg.norm(b))
        elif k in segments:
            end = segments[k]
            rot = align(source[end]-source[k], target[end]-target[k])
        else:
            rot = np.eye(3)
        transforms[k] = rot, target[k]-rot@source[k]
        # Do not shear the neck with the different spacing of the two spines.
        # Place the trunk surface continuously between the pelvis and neck pivots.
        if k.startswith(("spine_", "clavicle_")):
            t = np.clip((source[k][1]-source["pelvis"][1]) / .42, 0, 1)
            shift = (1-t)*(target["pelvis"]-source["pelvis"]) + t*(target["neck_01"]-source["neck_01"])
            transforms[k] = np.eye(3), shift
    # Keep every twist, finger and expression cluster as a distinct skin joint.
    # Bip01 parents differ at the clavicles and hips. Use the clip hierarchy there.
    dest = {v:k for k,v in mapped.items()}
    world, parent = {}, {}
    result = np.zeros_like(points)
    for i,k in enumerate(joints):
        ancestor = k
        while ancestor not in mapped:
            ancestor = parents[ancestor]
        rot, offset = transforms[ancestor]
        world[k] = np.eye(4)
        if k in mapped:
            parent[k] = dest.get(hierarchy[mapped[k]])
            world[k][:3,:3] = frames[mapped[k]][:3,:3]
        else:
            parent[k] = parents[k]
        world[k][:3,3] = target[k] if k in mapped else rot@source[k]+offset
        mask = weights[:,i] > 0
        result[mask] += (points[mask] @ (rot @ axes).T + offset) * weights[mask,i,None]
    nodes = []
    for k in joints:
        frame = world[k] if not parent[k] else np.linalg.inv(world[parent[k]])@world[k]
        node = dict(name=mapped.get(k,k), extras=dict(fbxJoint=k),
                    translation=frame[:3,3].round(9).tolist(),
                    rotation=Rotation.from_matrix(frame[:3,:3]).as_quat().round(10).tolist())
        children = [i for i,j in enumerate(joints) if parent[j]==k]
        if children:
            node['children'] = children
        nodes.append(node)
    assert [k for k in parent if parent[k] is None] == ['pelvis']
    inverses = np.array([np.linalg.inv(world[k]).T for k in joints])
    return result, nodes, inverses
