// Part IDs are flat per face. Detail coordinates are in metres relative to the
// body or rotating axle. Never reuse the Kenney palette lookup as a detail UV.
import * as T from 'three'
import {materialDetail} from './surfaceMaps.js'

export const PART={paint:1,glass:2,tire:3,rim:4,seat:5,lens:6,metal:7,trim:8,chrome:9,beacon:10}
let map
export function motorMap(){
  if(map)return map
  const size=128, data=new Uint8Array(size*size*4)
  let seed=17371
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const index=(x,y)=>4*((x&127)+128*(y&127))
  // Fine grit, scratches, embossed hide, dried splash. Wrap every mark
  // across tile edges, then let the mip chain filter it at grazing angles.
  for(let i=0;i<data.length;i+=4){
    data[i]=random()*256
    data[i+2]=39+random()*80
  }
  for(let i=0;i<95;i++){
    const x=random()*size,y=random()*size,slope=random()*.8-.4
    const length=5+random()**3*52, strength=64+random()*190
    for(let j=0;j<length;j++){
      const xx=x+j,yy=y+j*slope+.45*Math.sin(j*.17)
      const k=index(xx,yy)+1,l=index(xx,yy+1)+1
      const a=strength*Math.sin(j/length*Math.PI),f=yy%1
      data[k]=Math.max(data[k],a*(1-f))
      data[l]=Math.max(data[l],a*f)
    }
  }
  for(let i=0;i<1900;i++){
    const x=random()*size,y=random()*size,hide=i<1400
    const radius=hide?1.1+random()*1.7:.7+random()**4*6
    const edge=Math.ceil(radius),level=100+random()*154
    for(let j=-edge;j<=edge;j++)for(let k=-edge;k<=edge;k++){
      const r=(j*j+k*k*(hide?1.65:1))/(radius*radius)
      const off=index(Math.floor(x+j),Math.floor(y+k))+(hide?2:3)
      if(r<1)data[off]=Math.max(data[off],level*(1-r*r))
    }
  }
  map=new T.DataTexture(data,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

export const motorVaryings=`
  varying vec3 motorPos;
  flat varying float motorID;
`
export const motorFragment=motorVaryings+`
  uniform sampler2D motorGrain;
  #ifdef MOTOR_PANELS
    uniform vec3 axles;
    uniform vec4 doors;
  #endif
  #ifdef MOTOR_COACH
    uniform float stopLight, reverseLight;
  #endif
  #ifdef MOTOR_SIGNALS
    uniform vec3 signalL, signalR;
  #endif
  // Eye-space or street-space bump gradient. No tangent buffers required.
  void motorFinish(inout vec3 base,inout float rough,inout float metal,inout vec3 glow,
                   inout vec3 n,vec3 surfacePos,float detail){
    vec3 p=motorPos;
    int part=int(motorID+.5);
    vec3 dx=dFdx(surfacePos),dy=dFdy(surfacePos);
    vec3 fw=fwidth(p);
    float pixel=max(max(fw.x,fw.y),fw.z);
    float fade=detail*(1.-smoothstep(.009,.043,pixel));
    float fine=fade*(1.-smoothstep(.0018,.009,pixel));
    float rate=part==${PART.seat}?7.5:part==${PART.tire}?3.6:1.65;
    vec2 uv=(p.xy+vec2(.72,-.48)*p.z)*rate;
    vec2 ux=dFdx(uv),uy=dFdy(uv);
    vec4 grain=vec4(.5,0.,.5,0.);
    if(fade>.001)grain=textureGrad(motorGrain,uv,ux,uy);
    float grit=(grain.r-.5)*fade;
    float mark=grain.g*fade;
    float bump=0.;
    if(part==${PART.paint}){
      metal=.29;
      rough=.235+.035*grit+.39*mark;
      base=mix(base,vec3(.61,.58,.53),.22*mark);
      base*=1.+grit*.045;
      bump=-mark*.00029;
      #ifdef MOTOR_PANELS
        // All panel coordinates are in unscaled body space, including
        // vehicles whose body origin is offset from the wheelbase centre.
        float side=smoothstep(.48,.575,abs(p.x));
        float edge=min(abs(p.z-axles.x),abs(p.z-axles.y));
        float radial=length(vec2(edge,p.y-axles.z));
        float arch=(1.-smoothstep(.34,.51,radial))*(.9+grit*.3);
        float sill=1.-smoothstep(.18,.52,p.y);
        float mud=clamp(side*(arch+sill*.53),0.,1.);
        float stain=mud*(.11+(.79*grain.a+.17*grit)*fade);
        base=mix(base,vec3(.155,.104,.065),stain);
        rough=mix(rough,.81,stain);
        metal*=1.-stain;
        float panel=min(abs(p.z-doors.x),min(abs(p.z-doors.y),abs(p.z-doors.z)));
        float seam=(1.-smoothstep(.003,.006+min(.01,fw.z),panel))*side*fade;
        seam*=smoothstep(.26,.34,p.y)*(1.-smoothstep(.78,.81,p.y));
        base*=1.-.79*seam;
        bump-=.0014*seam;
        // Small amber side markers on passenger cars, longer segmented
        // red/silver reflective tape on service and cargo vehicles.
        float strip=doors.w>.5?.715:.53;
        float band=1.-smoothstep(.014,.02+min(.006,fw.y),abs(p.y-strip));
        float cell=fract((p.z+.06)*2.9);
        float tape=band*side*fade;
        vec3 foil=vec3(1.,.31,.024);
        if(doors.w>.5){
          tape*=smoothstep(.02,.05,cell)*(1.-smoothstep(.95,.98,cell));
          foil=mix(doors.w>1.5?vec3(.035,.16,.65):vec3(.76,.032,.014),vec3(.88),step(.5,cell));
        }else tape*=1.-smoothstep(.062,.072,abs(edge-.35));
        base=mix(base,foil,tape);
        float facing=abs(dot(n,normalize(surfacePos)));
        glow+=foil*tape*(.13+.66*pow(facing,8.));
        rough=mix(rough,.24,tape);
      #endif
    }else if(part==${PART.glass}){
      rough=.095+.22*mark;
      metal=.38;
      #ifdef MOTOR_FLEET
        base*=vec3(.065,.134,.195);
        base*=.78+.36*smoothstep(.78,1.17,p.y);
      #endif
      base+=vec3(.054)*mark;
    }else if(part==${PART.tire}){
      float radius=length(p.yz);
      float tread=smoothstep(.175,.254,radius);
      float rib=0.;
      if(fine>.001&&tread>0.){
        float groove=atan(p.z,p.y)*7.63944+abs(p.x)*17.;
        rib=(1.-smoothstep(.043,.145,abs(fract(groove)-.5)))*tread*fine;
      }
      float dust=clamp(.044+(.39*grain.a+.1*grit)*fade,.0,.65)*(.52+.48*tread);
      base=mix(base*.74,vec3(.186,.125,.079),dust)*(1.-.58*rib);
      rough=.86+.085*grit;
      metal=0.;
      bump=.00058*grit-.0014*rib;
    }else if(part==${PART.seat}){
      float pore=(grain.b-.5)*fade;
      float quilting=abs(fract((p.z+.03)*17.)-.5);
      float crease=(1.-smoothstep(.024,.083,quilting))*fade;
      float stitch=(1.-smoothstep(.001,.0028,abs(abs(p.x)-.146)))*fine;
      stitch*=smoothstep(.14,.24,abs(fract(76.*p.z)-.5));
      base=base*(1.+pore*.35-.42*crease)+vec3(.14,.095,.062)*stitch;
      rough=.61+pore*.21+crease*.13;
      metal=.012;
      bump=.00063*pore-.0017*crease+.0009*stitch;
    }else if(part==${PART.lens}||part==${PART.beacon}){
      float flute=cos((p.x+.53*p.z)*437.)*fine;
      float facet=cos(p.y*323.)*fine;
      float lens=.86+.22*flute+.13*facet;
      if(part==${PART.beacon}){glow=base; base*=.19;}
      #ifdef MOTOR_FLEET
        #ifdef MOTOR_COACH
          float stop=step(1.3,p.z)*step(base.g,.05);
          float backup=step(1.3,p.z)*step(.64,base.b);
          glow=base*mix(1.48+stop*stopLight*4.4,.035+reverseLight*3.75,backup);
        #else
          glow=base*1.54;
        #endif
        #ifdef MOTOR_SIGNALS
          if(p.y>1.16||(doors.w==2.&&p.z>1.35))
            glow=p.x>=0.?signalL:signalR;
        #endif
      #endif
      glow*=lens;
      base*=lens;
      metal=.13;
      rough=.14-.033*flute;
      bump=.0011*flute+.00054*facet;
    }else if(part==${PART.trim}){
      metal=.055;
      rough=.68+.09*grit;
      base*=1.+.08*grit;
    }else{
      metal=part==${PART.chrome}?.93:.78;
      rough=(part==${PART.chrome}?.115:part==${PART.rim}?.225:.32)+mark*.27+grit*.06;
      base*=1.+.06*grit;
      if(part==${PART.rim}){
        float dust=.17*grain.a*fade;
        base=mix(base,vec3(.16,.12,.085),dust);
        rough+=dust;
      }
    }
    vec3 tx=cross(dy,n),ty=cross(n,dx);
    float det=dot(dx,tx);
    vec3 slope=dFdx(bump)*tx+dFdy(bump)*ty;
    n=normalize(n-slope*sign(det)/max(abs(det),1.e-9));
  }
`

// One shader variant for each geometry layout, shared across colours and
// instances. Per-material uniforms keep AI lights independent of player cars.
export function motorMaterial(mat,role,layout=null){
  const fleet=!!layout?.origin
  const panels=!!layout?.axle
  const flags=(fleet?'#define MOTOR_FLEET\n':'')+(panels?'#define MOTOR_PANELS\n':'')+
    (layout?.brake?'#define MOTOR_COACH\n':'')+(layout?.signals?'#define MOTOR_SIGNALS\n':'')
  mat.envMapIntensity=role==='chrome'||role==='glass'?1.5:1.24
  mat.customProgramCacheKey=()=>'motor/'+flags
  mat.onBeforeCompile=shader=>{
    shader.uniforms.motorDetail=materialDetail
    shader.uniforms.motorGrain={value:motorMap()}
    if(panels){
      shader.uniforms.axles={value:new T.Vector3(...layout.axle)}
      shader.uniforms.doors={value:new T.Vector4(...layout.doors)}
    }
    if(layout?.brake){shader.uniforms.stopLight=layout.brake;shader.uniforms.reverseLight=layout.reverse||{value:0}}
    if(layout?.signals){
      shader.uniforms.signalL={value:layout.signals[0].material.color}
      shader.uniforms.signalR={value:layout.signals[1].material.color}
    }
    if(fleet)shader.uniforms.motorOrigin={value:layout.origin}
    else shader.uniforms.motorRole={value:PART[role]}
    shader.vertexShader=motorVaryings+(fleet?
      'attribute float motorPart; uniform vec3 motorOrigin;\n':
      'uniform float motorRole;\n')+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        motorPos=${fleet?'position+motorOrigin':'position'};
        motorID=${fleet?'motorPart':'motorRole'};
      `)
    shader.fragmentShader=flags+'uniform float motorDetail;\n'+motorFragment+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      motorFinish(diffuseColor.rgb,roughnessFactor,metalnessFactor,totalEmissiveRadiance,
                  normal,-vViewPosition,motorDetail*(1.-smoothstep(9.,19.,length(vViewPosition))));
    `)
  }
  return mat
}

export function signalLens(color){
  return motorMaterial(new T.MeshStandardMaterial({color}),'beacon')
}
