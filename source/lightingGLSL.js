// Use r171's own atlas addressing. The PMREM dimensions come from the
// actual target, including the extra low-resolution roughness tiles.
export const skyLighting=`
  uniform vec3 skyLobes[4], skyTint, skyLayout;
  uniform sampler2D skyMap;
  #define ENVMAP_TYPE_CUBE_UV
  #define CUBEUV_TEXEL_WIDTH skyLayout.x
  #define CUBEUV_TEXEL_HEIGHT skyLayout.y
  #define CUBEUV_MAX_MIP skyLayout.z
  #include <cube_uv_reflection_fragment>

  vec3 skyDiffuse(vec3 n){
    return max(vec3(.016),skyLobes[0]+skyLobes[1]*n.x+skyLobes[2]*n.y+skyLobes[3]*n.z)*skyTint;
  }
  vec3 skyRadiance(vec3 r,float rough){
    vec3 radiance;
    if(skyLayout.z>0.){
      radiance=textureCubeUV(skyMap,r,max(.12,rough)).rgb*skyTint;
    }else{
      vec2 uv=vec2(atan(r.z,r.x)*.159154943,asin(clamp(r.y,-1.,1.))*.318309886)+.5;
      radiance=mix(textureLod(skyMap,uv,0.).rgb*skyTint,skyDiffuse(r),rough);
    }
    return min(radiance,vec3(5.));
  }
`

export const keyLighting=`
  uniform vec3 keyDirection,keyTint;
  uniform mat4 sunMatrix;
  uniform highp sampler2DShadow sunDepth;
  uniform vec4 sunFilter;
  float depthTap(vec3 p,vec2 offset){
    return textureLod(sunDepth,vec3(p.xy+offset,p.z),0.);
  }
  // Rotated square, four bilinear comparisons on fine, one on adaptive.
  float keyVisibility(vec3 wp,vec3 normal){
    if(sunFilter.w<=0.)return 1.;
    vec3 p=(sunMatrix*vec4(wp+normal*sunFilter.z,1.)).xyz;
    vec2 edge=abs(p.xy-.5);
    float weight=1.-smoothstep(.38,.49,max(edge.x,edge.y));
    if(weight<=0.||p.z<=0.||p.z>=1.)return 1.;
    p.z+=sunFilter.y;
    vec2 a=sunFilter.x*vec2(.72,.32),b=vec2(-a.y,a.x);
    float coverage=sunFilter.x>0. ?
      .25*(depthTap(p,a)+depthTap(p,-a)+depthTap(p,b)+depthTap(p,-b)):depthTap(p,vec2(0.));
    return mix(1.,coverage,sunFilter.w*weight);
  }
`

export const areaLighting=keyLighting+`
  // Mean exponential density along the ray, with a uniform background.
  // The near-horizontal limit avoids cancellation at grazing angles.
  float heightFog(float y,float optical,float airborne){
    if(airborne>.5)return 0.;
    float h=.085*abs(y-cameraPosition.y);
    float low=min(y,cameraPosition.y);
    float layer=exp(min(1.,.085*(1.6-low)))*(h<.01?1.-.5*h+h*h/6.:(1.-exp(-h))/h);
    return 1.-exp(-optical*(.44+.56*layer));
  }
  uniform vec4 lampPos[2];
  uniform vec3 lampRGB[2];
  vec3 nearbyLight(vec3 wp,vec3 n,bool market){
    vec3 sum=vec3(0.);
    for(int i=0;i<2;i++){
      vec3 delta=lampPos[i].xyz-wp;
      float d2=dot(delta,delta);
      float radius=d2*lampPos[i].w;
      if(radius>=1.)continue;
      float lobe=max(0.,dot(n,delta)*inversesqrt(max(.0001,d2)));
      float fade=1.-radius*radius;
      if(market){
        // Limit spill through the arcade wall and the floor above it.
        if(abs(wp.x)>7.42 && abs(lampPos[i].x)<6.)fade*=.13;
        fade*=1.-smoothstep(3.1,4.1,wp.y);
      }
      sum+=lampRGB[i]*(fade*fade*(.085+.915*lobe)/(.38+d2));
    }
    return sum;
  }
`

// Included only after surfaceFragment (Finish and material indices).
export const surfaceLighting=skyLighting+`
  vec3 skySpecular(Finish f,int layer,vec3 n,vec3 viewDir,vec3 base,float coast){
    bool glass=layer==MAT_GLASS, metal=layer==MAT_METAL;
    if(surfaceDetail<.5||f.amount<=0.||(!glass&&!metal&&f.wet<.075))return vec3(0.);
    vec3 r=reflect(-viewDir,n);
    vec3 reflected=skyRadiance(r,f.rough);
    // Replace distant city lights with a cool horizon on the waterfront.
    vec3 horizon=mix(vec3(.046,.068,.115),skyDiffuse(r),smoothstep(-.12,.42,r.y));
    reflected=mix(reflected,horizon,.65*coast);
    float grazing=1.-clamp(abs(dot(n,viewDir)),0.,1.);
    vec3 f0=metal?mix(vec3(.21),base,.38)*(1.-f.wear*.48):vec3(glass?.095:.036);
    vec3 fresnel=mix(f0,vec3(1.),pow(grazing,5.));
    float weight=metal||glass?.84:f.wet*.57;
    return reflected*fresnel*(weight*f.amount*(1.-.62*f.rough));
  }
`
