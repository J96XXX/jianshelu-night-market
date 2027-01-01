"""Build small in-place rotations for both of the market's Y-up, -Z-forward rigs.
Input: world positions from bake_motion.py, Quaternius UAL Standard (CC0)."""
from pathlib import Path
import json,base64
import numpy as np
from scipy.spatial.transform import Rotation as R
def norm(v):return v/max(np.linalg.norm(v),1e-9)
def point(v):
    a=np.array([0.,-1.,0.])
    b=norm(v)
    return R.from_quat(np.r_[np.cross(a,b),1+np.dot(a,b)])
def triad(x,y):
    y=norm(y)
    z=norm(np.cross(x,y))
    return R.from_matrix(np.stack([np.cross(y,z),y,z],axis=1))
def convert(a,name):
    a=a.reshape(18,3)*[-1,1,-1]
    body=triad(a[7]-a[4],a[2]-a[0])
    q=[body]
    for i in [4,7]:
        upper=point(a[i+1]-a[i])
        lower=point(a[i+2]-a[i+1])
        q.extend([body.inv()*upper,upper.inv()*lower])
    maxdrop=0
    for i in [10,14]:
        thigh=point(a[i+1]-a[i])
        shin=point(a[i+2]-a[i+1])
        v=a[i+3]-a[i+2]
        pitch=np.clip(np.arctan2(v[1],-v[2])+.54,-1.24,.58)
        foot=R.from_euler('yx',[-np.arctan2(v[0],-v[2])*.5,pitch])
        q.extend([thigh,thigh.inv()*shin,shin.inv()*foot])
        drop=-.415*norm(a[i+1]-a[i])[1]-.396*norm(a[i+2]-a[i+1])[1]
        maxdrop=max(maxdrop,drop+.155*max(0,-np.sin(pitch)))
    # Travel remains physics-driven. Preserve in-air lift for fast gaits.
    lift=np.clip(min(a[13,1],a[17,1])-.018,0,.098) if name in ['Sprint_Loop','Jog_Fwd_Loop'] else 0
    h=np.clip(maxdrop-.811+lift,-.55 if name in ('Sitting_Idle_Loop','Sitting_Talking_Loop') else -.16,.079)
    return np.r_[np.clip(a[0,0],-.1,.1),h,np.concatenate([r.as_quat() for r in q])]
def run():
    source=json.loads(Path('motion.json').read_bytes())
    clips={}
    for name,m in source.items():
        frames=np.array([convert(np.array(f),name) for f in m['frames']])
        assert np.isfinite(frames).all() and frames.shape[1]==46
        data=np.round(frames*32766).astype('<i2')
        clips[name]=[m['duration'],base64.b64encode(data.tobytes()).decode()]
    Path('cycles.js').write_text('// Retargeted from Quaternius Universal Animation Library Standard (CC0)\nexport default '+json.dumps(clips,separators=(',',':'))+'\n',encoding='utf8')
    print(len(clips),'clips',Path('cycles.js').stat().st_size,'bytes')
if __name__=='__main__':run()
