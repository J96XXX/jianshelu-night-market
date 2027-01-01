import * as T from 'three';
import {coastProfile,islandWater} from './islandCoast.js'
import {skyLighting,keyLighting} from './lightingGLSL.js';

import {swellGLSL,slopeGLSL} from './harborWaves.js';
import {shoreReflection} from './distantShore.js';

const VERT = /* glsl */ `
uniform float uTime, uRain;
uniform vec2 gridOffset;
varying vec3 vLocal, vWorld, vLhWorld;
varying float vWave;

${swellGLSL}
void main() {
  vec3 lpos = position;
  lpos.xz+=gridOffset;
  float h = swell(lpos.xz, uTime, uRain);
  lpos.y += h;
  vec4 wp = modelMatrix * vec4(lpos, 1.0);
  vLocal = lpos; vWorld = wp.xyz; vWave = h;
  vLhWorld = (modelMatrix * vec4(62.0, 14.2, 48.0, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const FRAG = /* glsl */ `
${skyLighting}
${keyLighting}
uniform float surfaceDetail;
uniform float uTime, uNight, uRain;
uniform vec2 beaconDir;
uniform vec4 wakes[4];
uniform vec4 wakeSpeed;
uniform vec3 mist;
uniform float fogLevel,lampLevel,shoreFade;
varying vec3 vLocal, vWorld, vLhWorld;
varying float vWave;

vec2 hash22(vec2 p) {
  return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453);
}
${slopeGLSL}
${shoreReflection}
${islandWater}

// Short capillary waves shape highlights only. Filter their slopes when a
// single pixel covers more than a small part of a wavelength.
vec2 windChop(vec2 p,float t,float footprint) {
  vec2 a = vec2(1.38, -1.07), b = vec2(-1.73, -1.51);
  vec2 slope = .033*a*cos(dot(p,a)+t*3.3) + .019*b*cos(dot(p,b)+t*3.8);
  float closeUp = 1.0-smoothstep(.065,.34,footprint);
  if(closeUp>0.0 && surfaceDetail>.5) {
    vec2 c = vec2(7.8,4.1), d = vec2(-5.3,11.6);
    float turn = dot(slope,vec2(6.0,4.5));
    slope += closeUp*(.0047*c*cos(dot(p,c)+t*5.3+turn)
            + .0021*d*cos(dot(p,d)+t*6.55-turn));
  }
  return slope;
}

float poolLight(vec3 toLamp,vec3 V,vec2 slope) {
  float range = length(toLamp.xz);
  vec2 dir = toLamp.xz/max(range,.001);
  vec2 along = vec2(dot(dir,V.xz),dot(dir,slope));
  vec2 crossDir = vec2(-dir.y,dir.x);
  float side = dot(V.xz,crossDir) + dot(slope,crossDir)*1.34;
  float stripe = 1.0/(1.0+side*side*150.0);
  float height = toLamp.y - range*(V.y-1.3*along.y);
  float spread = 1.0/(1.0+height*height*.20);
  float shine = smoothstep(.23,.83,-along.x)*stripe*spread;
  return (.19+shine*(.94+along.y*2.5))/(1.0+.041*range*range);
}

vec3 nearQuay(vec3 p,vec3 V,vec2 slope,float rain,float night,vec3 col){
  // Each pile pair is 3.5 m apart, repeated every 3 m along a pier.
  float center = p.x < -10. ? -22. : (p.x < 15. ? 2. : 28.);
  float dx = abs(p.x-center);
  float dz = p.z-(.6+3.*clamp(floor((p.z+.9)/3.),0.,8.));
  float pile = length(vec2(dx-1.75,dz))-.18;
  float quay = length(vec2(max(abs(p.x-17.)-53.,0.),max(0.,p.z-.1)));
  float wall = length(max(abs(p.xz-vec2(62.,22.5))-vec2(2.25,22.5),0.));
  wall = min(wall,length(p.xz-vec2(62.,48.))-4.);
  float dist = min(pile,min(wall,quay));
  if(dist < 1.5) {
    float fold = dot(slope,vec2(1.28,-1.03));
    float swirl = sin(dot(p.xz,vec2(9.,6.))+uTime*2.2+fold*8.);
    float rim = max(0.,dist+.075*swirl+fold*.44);
    float lip = 1.-smoothstep(.025,.165+.075*rain,rim);
    float lace = 1.-smoothstep(.01,.145,abs(rim-.29-vWave*.36));
    float froth = (lip+.56*lace)*clamp(.53+1.85*fold+.24*swirl+vWave,.07,1.);
    col=mix(col,vec3(.64,.81,.79)*mix(1.,.49,night),froth*.79);
  }
  float lights = 0.;
  if(p.z<20.){
    float lampX=-24.+21.*clamp(floor((p.x+34.5)/21.),0.,4.);
    lights=poolLight(vec3(lampX,5.62,-1.94)-p,V,slope)*(1.-smoothstep(13.,20.,p.z));
  }
  if(dx<10. && abs(p.z-25.4)<14.){
    vec3 d=vec3(center,2.19,25.4)-p;
    lights+=(poolLight(d-vec3(1.5,0.,0.),V,slope)+poolLight(d+vec3(1.5,0.,0.),V,slope))
           *(1.-smoothstep(7.,10.,dx))*(1.-smoothstep(9.,14.,abs(d.z)));
  }
  return col+vec3(1.55,1.19,.81)*lights*lampLevel;
}
vec2 rainGrad(vec2 p, float t) {
  vec2 g = vec2(0.0);
  for (int i = 0; i < 2; i++) {
    if(i==1 && surfaceDetail<.5)break;
    vec2 q = p * (i == 0 ? 0.42 : 0.71) + float(i) * 19.3;
    vec2 r = hash22(floor(q)), dv = fract(q) - 0.5 - (r - 0.5) * 0.55;
    float age = fract(t * 1.25 + r.x + r.y * 0.5), d = length(dv), rad = age * 0.46;
    float env = smoothstep(0.0, 0.08, age) * (1.0 - age) * (1.0 - age);
    g += (dv / max(d, 0.001)) * cos((d - rad) * 44.0) * exp(-abs(d - rad) * 18.0) * env * 0.16;
  }
  return g;
}

void main() {
  vec3 viewVec = cameraPosition - vWorld;
  float dist = length(viewVec);
  vec3 V = viewVec / max(dist, 0.001);

  float footprint = length(fwidth(vLocal.xz));
  float detailFade = (1.-smoothstep(35.,118.,dist))*(1.-smoothstep(.32,1.6,footprint));
  vec2 g = waveSlope(vLocal.xz,uTime,uRain);
  if(detailFade>0.){
    g += windChop(vLocal.xz,uTime,footprint)*detailFade*(.8+uRain*.35);
    if(uRain>.001) g += rainGrad(vLocal.xz,uTime)*uRain*detailFade;
  }
  vec3 N = normalize(vec3(-g.x, 1.0, -g.y));

  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float fresnel = 0.04 + 0.96 * pow(1.0 - ndv, 4.2);

  vec3 deepCol = mix(vec3(0.028, 0.055, 0.105), vec3(0.012, 0.026, 0.068), uNight);
  vec3 turqCol = mix(vec3(0.065, 0.215, 0.245), vec3(0.028, 0.125, 0.175), uNight);
  float shoal = min(vLocal.z, length(max(abs(vLocal.xz-vec2(62.,24.))-vec2(3.,24.),0.)));
  float shore = (1.-smoothstep(.1,34.,shoal+vWave*3.))*(1.-smoothstep(55.,78.,abs(vLocal.x-15.)));
  float shallows=vLocal.z>615.?coastDistance(vLocal.xz):600.;
  shore=max(shore,1.-smoothstep(0.,42.,shallows+vWave*3.));
  float turqMask = clamp(.10+.69*shore+.19*smoothstep(-.08,.16,vWave)+.09*(1.-ndv),0.,1.);
  vec3 water = mix(deepCol, turqCol, turqMask * (1.0 - uRain * 0.45));

  vec3 fogCol = mist;
  vec3 skyRefl = mix(fogCol * 1.15, vec3(0.11, 0.15, 0.28), uNight * (1.0 - uRain) * 0.45);
  if(surfaceDetail>.5 && dist<38.){
    vec3 r=reflect(-V,N);
    float weight=(1.-smoothstep(18.,38.,dist))*(vLocal.z>615.?.54:.2);
    skyRefl=mix(skyRefl,skyRadiance(r,.25+.18*uRain),weight);
  }
  vec3 col = mix(water, skyRefl, fresnel * 0.82);
  if(shallows<30.&&dist<96.){
    vec3 nearWater=reefWater(col,shallows,N,V,vWave,fresnel,footprint);
    col=mix(col,nearWater,1.-smoothstep(57.,96.,dist));
  }
  if(vLocal.x< -45.&&vLocal.z<23.) {
    float swash=vLocal.z-14.4+vWave*6.+.29*sin(.85*vLocal.x+uTime);
    float lace=sin(1.7*swash+uTime*1.5+.5*sin(vLocal.x*3.7)+.7*sin(vLocal.x*1.1));
    float foam=(1.-smoothstep(.15,4.2,abs(swash)))*smoothstep(.18,.94,lace);
    col=mix(col,vec3(.68,.84,.84),foam*(.61-.26*uNight));
  }

  vec3 Lmoon = keyDirection;
  float nh = max(dot(N, normalize(Lmoon + V)), 0.0);
  float glint = pow(nh, 220.0) * 2.2 + pow(nh, 34.0) * 0.28;
  col += keyTint * keyVisibility(vWorld,vec3(0.,1.,0.)) * glint * mix(1.4,.67,uRain);

  if(surfaceDetail>.5 && vLocal.z<55. && abs(vLocal.x-17.)<58.)
    col=nearQuay(vLocal,V,g,uRain,uNight,col);
  if(surfaceDetail>.5 && vLocal.z>98. && vLocal.z<126.1)
    col+=shoreFade*reflectedShore(vLocal.xz,V,g,uNight,uRain);

  vec3 toLh = vLhWorld - vWorld;
  float lhDist = length(toLh.xz);
  vec2 dirLh = toLh.xz / max(lhDist, 0.001);
  vec2 dirCam = normalize(vWorld.xz - cameraPosition.xz + vec2(1e-5));
  float band = (dirCam.x * dirLh.y - dirCam.y * dirLh.x) * 15.0 + dot(N.xz, vec2(-dirLh.y, dirLh.x)) * 1.9;
  float colBand = exp(-band * band) * smoothstep(0.1, 0.75, dot(dirCam, dirLh));
  float lhSpec = pow(max(dot(N, normalize(normalize(toLh) + V)), 0.0), 48.0);
  // Intersect the moving cone with the displaced water.
  vec2 fromLens = -toLh.xz;
  float ray = dot(fromLens, beaconDir);
  float crossRay = dot(fromLens, vec2(-beaconDir.y, beaconDir.x));
  float vertical = (ray - 38.0) * (14.2 / 38.0) + vWave;
  float width = max(0.4, 0.36 + ray * 0.069);
  float spot = 1.0 - smoothstep(0.25, 1.26, length(vec2(crossRay, vertical)) / width);
  float ripples = clamp(0.78 + dot(N.xz, beaconDir) * 2.4, 0.18, 1.3);
  float lhGlow = (0.18 * colBand + 0.22 * exp(-lhDist * 0.055))
               + spot * (0.67 * ripples + lhSpec * 1.7);
  col += vec3(1.85, 0.91, 0.29) * lhGlow * lampLevel * mix(1.0, 0.7, uRain);

  // The wake uses the same displaced surface and depth as the sea.
  if (surfaceDetail>.5 && vLocal.z > 36.0 && vLocal.z < 105.0 && dist < 110.0) {
    float foam = 0.0;
    for (int i=0; i<4; ++i) {
      vec2 delta = vLocal.xz - wakes[i].xy;
      float back = -dot(delta, wakes[i].zw);
      if (back > 2.5 && back < 16.0) {
        float across = abs(dot(delta, vec2(wakes[i].w, -wakes[i].z)));
        float wash = abs(across - 0.76 - (back-3.0)*0.25 + N.x*0.85);
        float fringe = 1.0 - smoothstep(0.06, 0.31 + back*0.018, wash);
        float bubbles = 0.48 * (1.0 - smoothstep(0.1,1.65,across));
        foam += (fringe + bubbles) * smoothstep(2.5,3.75,back)
              * (1.0-smoothstep(4.0,16.0,back)) * wakeSpeed[i];
      }
    }
    col = mix(col, vec3(0.65,0.77,0.78) * (1.0-0.52*uNight),
              clamp(foam*(0.63+N.z*1.6+vWave),0.0,0.86)*(1.0-smoothstep(78.0,110.0,dist)));
  }

  float fogAmt = 1.0 - exp(-pow(dist * (0.0040 + uRain * 0.0018 + fogLevel*.034), 1.5));
  float edge = max(smoothstep(420., 590., abs(vLocal.x)), smoothstep(1380., 1620., vLocal.z));
  col = mix(col, fogCol, clamp(max(fogAmt, edge), 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
}
`;

function waterGrid(compact,far) {
  // Continuous grid with sub-metre cells across all three fishing spots.
  // Stretch the same rows towards the horizon instead of adding LOD seams.
  function axis(start, spans){
    const a=[start];
    for(const [end,n] of spans){
      for(let i=1;i<=n;i++)a.push(start+(end-start)*i/n);
      start=end;
    }
    return a;
  }
  const xs=far?axis(-320,[[-45,10],[-12,16],[12,compact?36:48],[45,16],[320,10]]):axis(-350,[[-180,6],[-72,compact?38:64],[-35,12],[40,compact?80:100],[72,12],[350,8]]);
  const zs=far?xs:axis(-4,[[0,4],[40,compact?40:54],[80,16],[140,12],[260,6],[696,6]]);
  const geo = new T.PlaneGeometry(1,1,xs.length-1,zs.length-1);
  const p=geo.attributes.position;
  for(let j=0;j<zs.length;j++)for(let i=0;i<xs.length;i++){
    p.setXYZ(j*xs.length+i,xs[i],0,zs[j]);
  }
  geo.deleteAttribute('normal');
  geo.deleteAttribute('uv');
  return geo;
}

export function harborWater(uniforms,compact=false) {
  const mat = new T.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      reefProfile:{value:coastProfile()},gridOffset:{value:new T.Vector2()},shoreMap: {value:null},shoreFade:{value:1},
      beaconDir: {value:new T.Vector2(0,1)},
      wakes: {value:Array.from({length:4},()=>new T.Vector4())},
      wakeSpeed: {value:new T.Vector4()},
      ...uniforms,
      uTime: uniforms.time,
      uNight: uniforms.night,
      uRain: uniforms.rain,
    },
  });
  // Only allocate a second grid on a tier change. Both retain the same
  // analytical swell and increased tessellation at the fishing spots.
  const grids=[];
  const grid=(far=false)=>{
    const coarse=compact||uniforms.surfaceDetail?.value<.5;
    return grids[+coarse+(far?2:0)]??=waterGrid(coarse,far);
  };
  const mesh=new T.Mesh(grid(),mat);
  // Reuse one grid. Beyond the old port keep a fine patch under the
  // player and fishing line. Snap to whole metres to keep the waves stable.
  mesh.frustumCulled=false
  mesh.userData.updateGrid=(p)=>{
    const far=!!p&&p.z>340
    mesh.geometry=grid(far)
    mat.uniforms.gridOffset.value.set(far?Math.round(p.x-mesh.position.x):0,far?Math.round(p.z-mesh.position.z):0)
  };
  return mesh;
}
