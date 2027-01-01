import { SURFACES, UNTREATED, SCAN, scanIndices } from './surfaceMaps.js'

const check=typeof CHECK_GAME!=='undefined'&&CHECK_GAME

// Flat interpolation prevents an unrelated material appearing between IDs.
// Three r171 supplies the GLSL ES 3.00 prefix for ShaderMaterial.
export const surfaceVertex=`
  attribute float surfaceId;
  flat out int vLayer;
`

// Both the film of water and the road beneath use the same world-space mask.
// The alpha channel is a linear height sample, independent of sRGB decoding.
export const roadMoisture=`
  float roadPools(vec2 p,float rain,float h){
    float basin=.61*noise(p*vec2(.78,.52))+.29*noise(p*3.7)+.1*(1.-h);
    return smoothstep(.32-.21*rain,.83-.14*rain,basin);
  }
`

export const surfaceFragment=`
  ${SURFACES.map(([key],i)=>'const int MAT_'+key.toUpperCase()+' = '+i+';').join('\n')}
  const int NO_LAYER = ${UNTREATED};
  const int scanIndex[${SURFACES.length}]=int[${SURFACES.length}](${scanIndices.join(',')});
  int materialMap(int layer){
    if(layer==NO_LAYER)return NO_LAYER;
    return scanIndex[clamp(layer,0,${SURFACES.length-1})];
  }
  flat in int vLayer;
  uniform highp sampler2DArray surfaceColor,surfaceData;
  uniform vec3 surfaceScale[${SURFACES.length}];
  uniform float surfaceDetail;

  struct Finish {
    float rough;
    float wear;
    float height;
    float wet;
    float amount;
  };

  // Input p is fixed in street or port coordinates, never chunk-relative.
  // Project the height gradient into the actual tangent plane on slopes.
  Finish applyMappedSurface(int layer,int mapIndex,vec3 p,float dist,inout vec3 base,inout vec3 n){
    Finish f=Finish(.8,0.,.5,0.,0.);
    vec3 an=abs(n);
    vec3 u=vec3(1.,0.,0.),v=vec3(0.,0.,1.);
    if(an.y<max(an.x,an.z)){
      vec3 along=an.x>an.z?vec3(0.,0.,1.):vec3(1.,0.,0.);
      bool timber=layer==MAT_WOOD;
      u=timber?vec3(0.,1.,0.):along;
      v=timber?along:vec3(0.,1.,0.);
    }
    vec3 spec=surfaceScale[clamp(layer,0,${SURFACES.length-1})];
    // Concrete034 covers a 2:1 patch even though the array layers are square.
    if(mapIndex==${SCAN.concrete})spec.y*=2.;
    vec2 uv=vec2(dot(p,u),dot(p,v))*spec.xy;
    // Derivatives before non-uniform early exits. Explicit gradients keep
    // mip selection stable on long grazing-angle pavements.
    vec2 dx=dFdx(uv),dy=dFdy(uv);
    float footprint=max(dot(dx,dx),dot(dy,dy));
    float range=mix(19.,48.,surfaceDetail);
    if(layer==NO_LAYER||dist>=range)return f;
    float fade=1.-smoothstep(.49*range,range,dist);
    vec3 coord=vec3(uv,float(mapIndex));
    vec4 albedo=textureGrad(surfaceColor,coord,dx,dy);
    f.height=albedo.a;
    f.amount=fade;
    f.rough=spec.z;
    if(surfaceDetail>.5){
      vec4 maps=textureGrad(surfaceData,coord,dx,dy);
      f.wear=maps.a;
      f.rough=maps.b;
      vec2 xy=maps.rg*2.-1.;
      float nz=sqrt(max(.001,1.-dot(xy,xy)));
      vec3 slope=(xy.x*u+xy.y*v)/nz;
      float closeUp=1.-smoothstep(.0004,.011,footprint);
      n=normalize(n+(slope-n*dot(slope,n))*(fade*closeUp));
      // Suppress sparkles as the pixel footprint outgrows the microstructure.
      f.rough=mix(max(.54,f.rough),f.rough,closeUp);
    }
    vec3 pigment=albedo.rgb*2.;
    if(layer==MAT_WOOD) pigment=mix(pigment,vec3(.82,.82,.78),f.wear*.23);
    if(layer==MAT_METAL||layer==MAT_ROOF) pigment*=1.-.12*f.wear;
    base*=mix(vec3(1.),pigment,fade);
    return f;
  }

  Finish applySurface(int layer,vec3 p,float dist,inout vec3 base,inout vec3 n){
    return applyMappedSurface(layer,materialMap(layer),p,dist,base,n);
  }

  void dampen(inout Finish f,float water,inout vec3 base){
    f.wet=clamp(water,0.,1.)*f.amount;
    f.rough=mix(f.rough,min(f.rough,.19),f.wet);
    base*=1.-.17*f.wet;
  }

  // GGX distribution, Schlick Fresnel and visibility. Keep the project's
  // existing diffuse and emissive lighting, bound direct light glints in HDR.
  float surfaceSpec(Finish f,vec3 n,vec3 eye,vec3 lightDir,int layer){
    float nl=max(dot(n,lightDir),0.);
    if(f.amount<=0.||nl<=0.||surfaceDetail<.5)return 0.;
    float nv=max(dot(n,eye),.025);
    vec3 halfDir=normalize(eye+lightDir+vec3(.00001));
    float nh=max(dot(n,halfDir),0.);
    float vh=clamp(dot(eye,halfDir),0.,1.);
    float r=clamp(f.rough,.18,1.);
    float a2=r*r*r*r;
    float denom=nh*nh*(a2-1.)+1.;
    float distribution=a2/(3.14159*denom*denom);
    float k=(r+1.)*(r+1.)*.125;
    float visibility=.25/(mix(nv,1.,k)*mix(nl,1.,k));
    float f0=layer==MAT_METAL?mix(.28,.08,f.wear):.04;
    float fresnel=f0+(1.-f0)*pow(1.-vh,5.);
    return min(1.35,nl*distribution*visibility*fresnel)*f.amount;
  }

  ${check?`
  uniform int surfaceDebug;
  vec3 surfaceView(int layer,Finish f,vec3 n){
    if(surfaceDebug==2)return .5+.5*n;
    if(surfaceDebug==3)return vec3(f.rough);
    if(surfaceDebug==4)return vec3(f.wet);
    if(surfaceDebug==5)return vec3(f.wear);
    if(layer==NO_LAYER)return vec3(0.);
    return .5+.45*cos(float(layer)*2.4+vec3(0.,2.1,4.2));
  }`:''}
`

export const inspectSurface=check?`
  if(surfaceDebug>0){
    gl_FragColor=vec4(surfaceView(layer,finishInfo,n),1.);
    return;
  }
`:''
