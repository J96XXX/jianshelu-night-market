// One linear tile shared by board hardware and both equipment sets.
// R = stipple, G = brushed roughness, B = walnut, A = fine scratches.
import {materialDetail} from './surfaceMaps.js'
import {tileNoise,repeatMap} from './personSurface.js'

let grain
export function gearGrain(){
  if(grain)return grain
  const n=128, data=new Uint8ClampedArray(4*n*n)
  const grit=tileNoise(n,n,2087), lathe=tileNoise(4,n,7821)
  const bend=tileNoise(3,4,801), pore=tileNoise(7,86,610), cuts=tileNoise(8,n,511)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=x/n,v=y/n,i=4*(y*n+x),g=grit(u,v)
    const t=v+.051*bend(u,v)+.008*bend(2*u,3*v)
    const ring=.5+.5*Math.sin(Math.PI*2*(t*16+1.8*bend(u,t)))
    const scratch=Math.max(0,(cuts(u,v)-.87)*7.69)
    data[i]=255*g
    data[i+1]=174+85*(lathe(u,v)-.5)+38*(g-.5)-67*scratch
    data[i+2]=49+88*ring+85*pore(u,t)+32*(g-.5)-56*ring**8
    data[i+3]=255*scratch
  }
  grain=repeatMap(new Uint8Array(data.buffer),n)
  return grain
}

export const G={polymer:0,wood:1,steel:2,paint:3}

// The procedural meshes already use panel() for the colour stream.
// On GLBs, U is constant across each triangle. Keep the V gradients and
// all original texels, distinguishing enamel from alloy by the palette.
const vertex=`
  #ifndef USE_MAP
    attribute float surfaceKind;
  #endif
  varying vec4 vGear;
`
const project=`
  #include <begin_vertex>
  vec3 gearN=abs(normal);
  float bevel=smoothstep(.015,.27,1.-max(gearN.x,max(gearN.y,gearN.z)));
  #ifdef USE_MAP
    float band=floor(uv.x*8.);
    float finish=band<.5 ? 3. : (band<1.5 ? 0. : 2.);
    bevel*=.29;
  #else
    float finish=surfaceKind;
  #endif
  vec2 gearUV=vec2(position.z+.46*position.x,position.y+.76*position.x);
  if(finish==1.)gearUV.y-=position.z*.075;
  vGear=vec4(gearUV*(finish==1. ? vec2(4.,9.) : vec2(8.)),finish,bevel);
`
const fragment=`
  varying vec4 vGear;
  uniform sampler2D gearTile;
  uniform float gearDetail;
`
const finish=`
  #include <emissivemap_fragment>
  vec4 grain=gearDetail>.5?texture2D(gearTile,vGear.xy):vec4(.5,.5,.5,.0);
  float kind=vGear.z,edge=vGear.w;
  #ifdef USE_MAP
    // Green and orange share U columns with blue-grey steel.
    vec3 base=diffuseColor.rgb;
    if(base.g>1.45*base.b || base.r>1.55*base.g)kind=3.;
    totalEmissiveRadiance*=kind>2.5 ? 1.0 : .07;
  #endif
  if(kind<.5){
    diffuseColor.rgb*=.78+.44*grain.r+.16*edge;
    roughnessFactor=.71+.21*grain.r;
    metalnessFactor=.015;
  }else if(kind<1.5){
    diffuseColor.rgb*=vec3(.63,.53,.42)+grain.b*vec3(.82,1.,1.18);
    roughnessFactor=.61-.23*grain.b+.05*grain.r;
    metalnessFactor=0.;
  }else if(kind<2.5){
    float wear=clamp(edge*(.09+.29*grain.r)+.22*grain.a,0.,.45);
    diffuseColor.rgb=mix(diffuseColor.rgb*(.85+.23*grain.g),vec3(.59,.62,.65),wear);
    metalnessFactor=.63+wear*.72;
    roughnessFactor=.24+.31*grain.g-.28*wear;
  }else{
    diffuseColor.rgb*=.92+.16*grain.r;
    metalnessFactor=.16;
    roughnessFactor=.33+.17*grain.g;
  }
`

export function finishGear(material){
  material.onBeforeCompile=shader=>{
    shader.uniforms.gearDetail=materialDetail
    shader.uniforms.gearTile={value:gearGrain()}
    shader.vertexShader=vertex+shader.vertexShader.replace('#include <begin_vertex>',project)
    shader.fragmentShader=fragment+shader.fragmentShader.replace('#include <emissivemap_fragment>',finish)
  }
  material.customProgramCacheKey=()=>'gear-v1'
  return material
}

