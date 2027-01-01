"""Offline cast render. python3 bake_voice.py [--verify] (numpy, ffmpeg and the host Rubber Band 3 library).
No synthesis services. Source clips remain untouched. Cache outside the HTML."""
from pathlib import Path
import base64, concurrent.futures, hashlib, json, subprocess as sp, sys
import numpy as np
import os

here = Path(__file__).resolve().parent
source = here.parent / 'audio-samples/voices'
cache = here.parent / 'voice-render'
cache.mkdir(exist_ok=True)
legacy = json.loads((here.parent / 'voices.json').read_text())
def js(code):
    return json.loads(sp.check_output(['node','--input-type=module','-e',code],cwd=here))
targets,keys = js("""import {registers} from './voiceCast.js';import {takes} from './voiceLibrary.js'
console.log(JSON.stringify([Object.fromEntries(Object.entries(registers).map(([k,v])=>[k,v[2]])),takes()]))""")
# The two old voice names have byte-identical sources. Re-render each part.
for key in legacy:
    if not key.startswith('Kangkang-'):continue
    line=key.split('-',1)[1]
    group=line.split('-')[0]
    codes='M' if group=='reply' else 'MF' if group=='stall' else 'MFG' if group in ['shop','poor'] else 'MFYGO'
    for code in codes:keys.append(code+'/'+line)
for key,codes in {'hawking-01':'M','hawking-02':'M','hawking-03':'F','hawking-04':'M','dispute-01':'MF',
  'dispute-02':'MF','dispute-03':'MF','greeting-01':'MF','greeting-02':'MF','greeting-03':'MF',
  'patrol-01':'M','fishing-01':'M','fishing-02':'M','weather-01':'MF','home-01':'M',
  'english-01':'F','english-03':'F'}.items():
    for code in codes:keys.append(code+'/'+key)

def ff(blob,*args):
    return sp.check_output(['ffmpeg','-loglevel','error','-threads','1','-i','pipe:0','-ac','1',*args,'pipe:1'],input=blob)
def pitch(blob):
    # Window-normalized autocorrelation. Ignore unvoiced and quiet frames.
    x=np.frombuffer(ff(blob,'-ar','16000','-f','f32le'),np.float32)
    a=np.lib.stride_tricks.sliding_window_view(x,800)[::240]
    rms=np.sqrt((a*a).mean(1))
    a=a[rms>np.max(rms)*.12]
    win=np.hanning(800)
    def ac(x):return np.fft.irfft(abs(np.fft.rfft(x,1600))**2)[...,:224]
    c=ac((a-a.mean(1,keepdims=True))*win)/ac(win)
    c/=c[:,0,None]
    peaks=(c>np.roll(c,1,1))&(c>np.roll(c,-1,1))
    c[~peaks]=0
    c[:,:36]=0
    c[:,-1]=0
    c=c[np.max(c,1)>.48]
    if not len(c):raise ValueError('no voiced frames')
    return round(np.median(16000/np.argmax(c*np.exp(-np.arange(224)/620),1)))
# Build-time only. Study the full utterance first, then render with the
# high-resolution offline engine. Set formant scale separately so lowering
# the fundamental does not stretch fricatives or swallow consonants.
import ctypes as ct
from ctypes.util import find_library
lib=ct.CDLL(find_library('rubberband'))
def rb(name,ret,*args):
    fn=getattr(lib,'rubberband_'+name)
    fn.restype=ret
    fn.argtypes=list(args)
    return fn
i,u,p,d=ct.c_int,ct.c_uint,ct.c_void_p,ct.c_double
new=rb('new',p,u,u,i,d,d)
version=rb('get_engine_version',i,p)
free=rb('delete',None,p)
study=rb('study',None,p,p,u,i)
process=rb('process',None,p,p,u,i)
avail=rb('available',i,p)
formant=rb('set_formant_scale',None,p,d)
get=rb('retrieve',u,p,p,u)
size=rb('set_expected_input_duration',None,p,u)

def shift(x,factor,resonance,tempo):
    # Finer, preserve formants, one thread per clip.
    state=new(24000,1,0x20000000|0x1000000|0x10000,1/tempo,factor)
    if not state:raise MemoryError('voice processor')
    try:
        if version(state)!=3:raise RuntimeError('Rubber Band 3 required')
        size(state,len(x))
        formant(state,resonance/factor)
        out=[]
        for fn in study,process:
            for a in range(0,len(x),1024):
                pos=p(x.ctypes.data+a*x.itemsize)
                n=min(1024,len(x)-a)
                fn(state,ct.byref(pos),n,int(n+a>=len(x)))
                if fn==process:
                    k=avail(state)
                    if k>0:
                        buf=np.empty(k,np.float32)
                        length=get(state,ct.byref(p(buf.ctypes.data)),k)
                        out.append(buf[:length])
        return np.concatenate(out)
    finally:free(state)

def trim(x):
    # Keep a margin around low-volume consonants and all interior pauses.
    frames=x[:len(x)//120*120].reshape(-1,120)
    energy=np.sqrt(np.mean(frames**2,axis=1))
    active=np.flatnonzero(energy>energy.max()*.014)
    if not len(active):raise ValueError('empty recording')
    return x[max(0,active[0]*120-1440):(active[-1]+1)*120+2160]

def render(key):
    code,name=key.split('/')
    file=source/(name+'.mp3')
    old=not file.exists()
    blob=base64.b64decode(legacy['Kangkang-'+name]) if old else file.read_bytes()
    target=targets[code]
    stamp=hashlib.sha256(blob+key.encode()+str(target).encode()+Path(__file__).read_bytes().split(b'def main():\n')[0]).hexdigest()[:16]
    path=cache/(key.replace('/','-')+'-'+stamp+'.json')
    if path.exists():return json.loads(path.read_text())
    first=pitch(blob)
    want=target*max(.94,min(1.065,(first/(180 if old else 270))**.32))
    reson,tempo={'M':(.903,.99),'F':(.989,1),'G':(1.02,1.025),'Y':(.934,1.02),'C':(1.055,1.04),'O':(.89,.904)}[code]
    if old:reson*=1.06
    x=np.frombuffer(ff(blob,'-ar','24000','-f','f32le'),np.float32)
    # Do not promise a second-cup discount the catalog does not honor.
    if name=='voice-milktea-01':x=x[:25440]
    x=trim(x)
    trans=want/first
    if trans<.65:trans*=.94
    fx=('tremolo=f=5.4:d=0.11,' if code=='O' else '')+'highpass=f=65,alimiter=limit=0.93:level=0'
    best=None
    for _ in range(5):
        y=shift(x,trans,reson,tempo)
        # Match perceived level without normalizing incidental breaths.
        y*=min(1.45,max(.68,.085/max(y.std(),.0001)))
        out=sp.check_output(['ffmpeg','-loglevel','error','-f','f32le','-ar','24000','-ac','1','-i','pipe:0',
          '-af',fx,'-codec:a','libmp3lame','-b:a',('24k' if old and code in 'YGO' else '32k'),
          '-write_xing','0','-id3v2_version','0','-f','mp3','pipe:1'],input=y.tobytes())
        actual=pitch(out)
        if not best or abs(actual-want)<abs(best[0]-want):best=(actual,out)
        if .92<actual/target<1.083:break
        trans*=max(.84,min(1.16,want/actual))
    actual,out=best
    record=[first,actual,base64.b64encode(out).decode()]
    tmp=path.with_suffix('.'+str(os.getpid())+'.tmp')
    tmp.write_text(json.dumps(record))
    tmp.replace(path)
    return record
def main():
    verify='--verify' in sys.argv
    dest=here.parent/'cast-voices.json'
    if verify:
        assets=json.loads(dest.read_text())
        assert set(keys)==set(assets)
        def work(k):return [0,pitch(base64.b64decode(assets[k])),assets[k]]
    else:work=render
    with concurrent.futures.ThreadPoolExecutor(4) as pool: data=dict(zip(keys,pool.map(work,keys)))
    errors=[(k,a,b) for k,(a,b,_) in data.items() if abs(b/targets[k[0]]-1)>.135]
    if not verify:
        tmp=dest.with_suffix('.'+str(os.getpid())+'.tmp')
        tmp.write_text(json.dumps({k:r[2] for k,r in data.items()},separators=(',',':')))
        tmp.replace(dest)
        tmp=cache/('measured.'+str(os.getpid())+'.tmp')
        tmp.write_text(json.dumps({k:r[:2] for k,r in data.items()}))
        tmp.replace(cache/'measured.json')
    for code in targets:
        f=[v[1] for k,v in data.items() if k[0]==code]
        print(code,len(f),min(f),max(f))
    print(len(data),'files',dest.stat().st_size,'bytes',len(errors),'outside pitch range',errors[:12])
    if errors:raise SystemExit(1)
if __name__=='__main__':main()
