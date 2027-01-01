"""Compile and link only. Native GLES 3 via ANGLE, no browser, drawing or readback."""
import ctypes as c,os,resource,json,subprocess
from pathlib import Path
resource.setrlimit(resource.RLIMIT_CORE,(0,0))
# Use the project's local native ANGLE libraries, as in checks/overnight1.
lib=Path('../fengcheng-history/node_modules/.remotion/chrome-headless-shell/linux64/chrome-headless-shell-linux64').resolve()
os.environ['VK_ICD_FILENAMES']=str(lib/'vk_swiftshader_icd.json')
sources=json.loads(subprocess.check_output(['node','--max-old-space-size=80','--max-semi-space-size=2','--input-type=module','-'],text=True,input="""
import * as T from 'three'
import {createOcean} from './air/ocean/index.js'
import {createPipeline} from './air/pipeline/index.js'
import {rockVertex,rockFragment} from './air/terrain/rock.js'
const root=new T.Scene(),{env}=createPipeline({city:{uniforms:{}},root})
const ocean=createOcean(root,env)
const {vertexShader:v,fragmentShader:f}=root.children[0].material
const water=root.getObjectByName('丰城外海').material
console.log(JSON.stringify({sky:[v,f],mountain:[rockVertex,rockFragment],
 mobile:[water.vertexShader,water.fragmentShader],fine:[water.vertexShader,'#define FINE_SEA 1\\n'+water.fragmentShader]}))
"""))
E=c.CDLL(str(lib/'libEGL.so'))
G=c.CDLL(str(lib/'libGLESv2.so'))
i,p=c.c_int,c.c_void_p
def fun(owner,name,r,*args):
    fn=getattr(owner,name)
    fn.argtypes,fn.restype=args,r
    return fn
def attrs(*args):return (i*(len(args)+1))(*args,0x3038)
d=fun(E,'eglGetPlatformDisplay',p,i,p,p)(0x3202,None,(c.c_long*5)(0x3203,0x3450,0x3209,0x3487,0x3038))
assert d and fun(E,'eglInitialize',i,p,p,p)(d,None,None)
cfg,n=p(),i()
assert fun(E,'eglChooseConfig',i,p,p,p,i,p)(d,attrs(0x3033,1,0x3040,0x40),c.byref(cfg),1,c.byref(n)) and n.value
surf=fun(E,'eglCreatePbufferSurface',p,p,p,p)(d,cfg,attrs(0x3057,1,0x3056,1))
ctx=fun(E,'eglCreateContext',p,p,p,p,p)(d,cfg,None,attrs(0x3098,3))
assert ctx and surf and fun(E,'eglMakeCurrent',i,p,p,p,p)(d,surf,surf,ctx)
def check(kind,index,flag):
    ok=i()
    getattr(G,'glGet'+kind+'iv')(index,flag,c.byref(ok))
    if not ok.value:
        buf=c.create_string_buffer(4096)
        getattr(G,'glGet'+kind+'InfoLog')(index,len(buf),None,buf)
        raise ValueError(buf.value.decode())
prefix='#version 300 es\nprecision highp float;\nuniform vec3 cameraPosition;\n'
vhead=prefix+'#define varying out\nin vec3 position,normal; uniform mat4 viewMatrix,projectionMatrix;\n'
fhead=prefix+'#define varying in\nout vec4 outColor;\n#define gl_FragColor outColor\n'
for name,(vertex,fragment) in sources.items():
    program=G.glCreateProgram()
    for mode,text in ((0x8b31,vhead+vertex),(0x8b30,fhead+fragment)):
        shader=G.glCreateShader(mode)
        encoded=c.c_char_p(text.encode())
        G.glShaderSource(shader,1,c.byref(encoded),None)
        G.glCompileShader(shader)
        check('Shader',shader,0x8b81)
        G.glAttachShader(program,shader)
        G.glDeleteShader(shader)
    G.glLinkProgram(program)
    check('Program',program,0x8b82)
    G.glDeleteProgram(program)
    print(name,'GLES3 compile + link OK')
