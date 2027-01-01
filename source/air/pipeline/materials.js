// Native surface pass. The WebGL projection is shared with the depth pass,
// so convert clip z from [-w,w] to WebGPU's [0,w] without flipping world Y.
const frame=/* wgsl */`
struct Frame {
  vp: mat4x4f,
  eyeTime: vec4f,
  pilotPower: vec4f,
  sunNight: vec4f,
  courseIsland: vec4f,
  weather: vec4f,
}
@group(0) @binding(0) var<uniform> scene: Frame;
fn project(p:vec3f)->vec4f{
  let clip=scene.vp*vec4f(p,1.);
  return vec4f(clip.xy,(clip.z+clip.w)*.5,clip.w);
}
// Nonlinear transport through the unorm canvas, reversed in the GL material.
// Alpha zero marks an uncovered sample at a triangle edge.
fn packLight(rgb:vec3f)->vec4f{
  let c=clamp(rgb,vec3f(0.),vec3f(16.));
  return vec4f(sqrt(c/(vec3f(1.)+c)),1.);
}
`

export const armorWGSL=frame+/* wgsl */`
struct Armor {
  @builtin(position) clip:vec4f,
  @location(0) world:vec3f,
  @location(1) n:vec3f,
  @location(2) pigment:vec3f,
  @location(3) glow:f32,
}
@vertex fn vertex(@location(0) position:vec3f, @location(1) normal:vec3f,
  @location(2) coat:vec3f, @location(3) emission:f32,
  @location(4) mx:vec4f, @location(5) my:vec4f, @location(6) mz:vec4f,
  @location(7) mw:vec4f)->Armor{
  let model=mat4x4f(mx,my,mz,mw);
  let p=(model*vec4f(position,1.)).xyz;
  let n=normalize((model*vec4f(normal,0.)).xyz);
  return Armor(project(p),p,n,coat,emission);
}
@fragment fn fragment(a:Armor)->@location(0) vec4f{
  let n=normalize(a.n);
  let v=normalize(scene.eyeTime.xyz-a.world);
  let r=reflect(-v,n);
  let night=clamp(scene.sunNight.w,0.,1.);
  let keyDir=normalize(scene.sunNight.xyz);
  let rim=pow(max(0.,1.-abs(dot(n,v))),3.);
  let key=max(0.,dot(n,keyDir));
  let sky=smoothstep(-.35,.82,n.y);
  let cool=max(0.,dot(n,keyDir));
  let keyColor=mix(vec3f(1.,.71,.46),vec3f(.36,.58,1.),night);
  var light=mix(vec3f(.26,.38,.6),vec3f(.53,.65,.82),sky);
  light+=keyColor*key*(.84+.14*cool)+vec3f(.21,.74,1.)*cool*(.7+.3*night);
  let satin=smoothstep(.15,.7,a.pigment.b);
  var c=a.pigment*light*(1.-night*.17);
  let detail=scene.weather.y;
  let cell=fract(a.world*vec3f(1.83,2.37,1.61));
  let seam=min(min(min(cell.x,1.-cell.x),min(cell.y,1.-cell.y)),min(cell.z,1.-cell.z));
  let panelLine=1.-smoothstep(.014,.052,seam);
  let brush=.972+.028*sin(dot(a.world,vec3f(6.1,7.7,5.3)));
  c*=brush*(1.-panelLine*detail*(.2+.16*(1.-satin)));
  let strip=pow(max(dot(r,normalize(vec3f(-.25,.83,-.42))),0.),26.);
  c+=vec3f(.7,.82,1.)*(.44*strip+.19*pow(max(r.y,0.),8.))*(1.-satin*.53);
  c+=vec3f(.041,.21,.31)*pow(max(0.,1.-abs(r.y)),13.)*(1.-satin);
  c+=rim*vec3f(.22,.61,.89)*(.17+cool);
  let wet=scene.weather.x;
  let wetSpec=pow(max(dot(r,keyDir),0.),mix(18.,42.,satin));
  c+=mix(vec3f(.16,.28,.46),vec3f(.55,.72,1.),night)*wetSpec*wet*(.08+.14*(1.-satin));
  c+=a.pigment*a.glow*(.91+.1*sin(scene.eyeTime.w*6.)+.38*scene.pilotPower.w);
  return packLight(c)*.75; // Premultiplied armor coverage tag.
}
`

export const seaWGSL=frame+/* wgsl */`
@group(0) @binding(1) var shore:texture_2d<f32>;
@group(0) @binding(2) var coastSampler:sampler;
struct Water {
  @builtin(position) clip:vec4f,
  @location(0) world:vec3f,
  @location(1) slope:vec2f,
}
fn wave(p:vec2f,k:vec2f,w:f32,h:f32)->vec3f{
  let phi=dot(k,p)+scene.eyeTime.w*w;
  return vec3f(k*h*cos(phi),h*sin(phi));
}
@vertex fn vertex(@location(0) position:vec3f)->Water{
  let p=position.xz+scene.pilotPower.xz;
  let q=p-scene.courseIsland.zw;
  let shelf=max(max(q.y-276.,-q.y-258.),abs(q.x)-260.);
  let weight=.07+.93*smoothstep(0.,107.,min(p.y-117.,shelf));
  let farWeight=1.-smoothstep(85.,400.,length(position.xz));
  let swell=(wave(p,vec2f(.123,.063),1.16,.74)+wave(p,vec2f(-.075,.179),1.38,.43)
            +wave(p,vec2f(.217,-.24),1.78,.22)+wave(p,vec2f(.48,.091),2.19,.094))*weight*farWeight;
  let at=vec3f(p.x,swell.z,p.y);
  return Water(project(at),at,swell.xy);
}
fn hash(p:vec2f)->f32{
  var r=fract(p.xyx*.1031);
  r+=vec3f(dot(r,r.yzx+vec3f(31.32)));
  return fract((r.x+r.y)*r.z);
}
fn noise(p:vec2f)->f32{
  let i=floor(p);
  let a=fract(p);
  let s=a*a*(vec2f(3.)-2.*a);
  return mix(mix(hash(i),hash(i+vec2f(1,0)),s.x),
    mix(hash(i+vec2f(0,1)),hash(i+vec2f(1.)),s.x),s.y);
}
// Integration source for the tail of seaWGSL, beginning at fn beach.
// Reuses the pipeline's Water, scene, noise, shore, coastSampler and packLight.
fn beach(p:vec2f)->f32{
  let q=p-scene.courseIsland.zw;
  let radial=length(q);
  if(radial>660.){
    let front=mix(97.,83.,smoothstep(111.,131.,p.x));
    let edge=vec2f(max(-22.-p.x,p.x-236.),max(-120.-p.y,p.y-front));
    return length(max(edge,vec2f(0.)))+min(max(edge.x,edge.y),0.);
  }
  var turn=sign(q.y)*.25;
  if(abs(q.x)>=.0001){turn=atan2(q.y,q.x)*.159154943;}
  let radius=textureSampleLevel(shore,coastSampler,vec2f(turn,.5),0.).rg;
  return radial-dot(radius,vec2f(256.,1.))*(255./128.*1.02973);
}
@fragment fn fragment(a:Water)->@location(0) vec4f{
  let at=a.world;
  let p=at.xz;
  let f=length(fwidth(p));
  if(p.y<75. && p.y> -210. && abs(p.x)<19.){discard;}
  let time=scene.eyeTime.w;
  let night=scene.sunNight.w;
  let sun=scene.sunNight.xyz;
  let pilot=scene.pilotPower.xyz;
  let power=scene.pilotPower.w;
  let course=scene.courseIsland.xy;
  let rain=scene.weather.x;
  let eye=scene.eyeTime.xyz-at;
  let view=eye*inverseSqrt(max(dot(eye,eye),.0001));
  let nearWater=1.-smoothstep(.35,2.6,f);
  let offshore=1.-smoothstep(3.,19.,f);

  let bed=mat2x2f(.012,-.014,.008,.021)*p;
  let shoal=mix(noise(bed),.5,smoothstep(26.,85.,f));
  var wind=.5;
  if(f<2.6){wind=mix(.5,noise(p*vec2f(.145,.29)+vec2f(time*.24)),nearWater);}
  let chop=vec2f(sin(dot(p,vec2f(.12,.063))+time*1.16+shoal*2.3),
                 cos(dot(p,vec2f(-.074,.18))+time*1.38-shoal*1.6+wind*.52));
  var g=a.slope+offshore*(chop*.081+vec2f((shoal-.5)*.058));
  g+=vec2f(.13,.16)*(wind-.5);
  var flecks=wind;
  var caustic=0.;
  if(scene.weather.y>.5 && f<1.6){
    let resolved=1.-smoothstep(.25,1.6,f);
    let ripples=vec2f(cos(dot(p,vec2f(.28,1.28))+time*3.42+wind*3.),
                      sin(dot(p,vec2f(-1.34,.47))+time*3.96+shoal*8.));
    g+=ripples*.059*resolved;
    flecks+=.13*ripples.x*resolved;
    caustic=(1.-smoothstep(.02,.31,abs(ripples.x+ripples.y)))*resolved;
    if(f<.65){
      let q=p*vec2f(.71,1.52)+vec2f(time*.5);
      let grain=(vec2f(noise(q),noise(q.yx*1.3))-vec2f(.5))*(1.-smoothstep(.08,.65,f));
      g+=grain*(.17+.06*rain);
      flecks+=.48*grain.x;
    }
  }

  let dist=beach(p);
  let lip=smoothstep(.58,1.48,at.y+wind*.56+g.y*1.24);
  var foam=lip*smoothstep(.44,.83,flecks)*nearWater;
  if(f<2.6 && dist> -6. && dist<11.){
    let wash=dist+at.y*2.7+(wind-.5)*1.54+.46*sin(time*1.71+p.x*.37+p.y*.16);
    let width=min(.8,f);
    let lace=1.-smoothstep(.06,.72+width,abs(wash-1.15));
    let breaker=1.-smoothstep(.09,.58+width,abs(wash-3.6+shoal*.78));
    foam+=nearWater*(lace*(.26+.74*wind)+breaker*.64*smoothstep(.36,.77,flecks));
  }
  var spray=0.;
  let delta=pilot.xz-p;
  if(pilot.y<24. && dot(delta,delta)<1156.){
    let low=1.-smoothstep(4.,24.,pilot.y);
    let thrust=low*clamp(power,0.,1.35);
    let radius=length(delta);
    let ring=sin(2.38*radius-5.3*time+wind*1.9)*(1.-smoothstep(.2,1.2,f));
    let push=(.4*low+.6*thrust)*(1.-smoothstep(0.,13.,radius));
    g+=delta*(.13*push*ring/max(radius,.5));
    let back=dot(delta,course);
    let across=abs(dot(delta,vec2f(course.y,-course.x)));
    let wake=abs(across-1.1-max(0.,back)*.32+(wind-.5)*1.35);
    let plume=(1.-smoothstep(.12,1.52,wake))*smoothstep(-3.,1.,back)*(1.-smoothstep(2.,30.,back));
    let churn=thrust*plume*(.36+.77*wind);
    spray=churn+push*(.39+.21*ring);
    foam+=nearWater*(churn*smoothstep(.41,.81,flecks)+push*smoothstep(.48,.94,ring)*.38);
  }

  let depth=max(dist,0.)*(1.34-.72*shoal);
  let shelf=1.-smoothstep(6.,78.,depth);
  let shallows=1.-smoothstep(1.,17.,depth);
  let reefBand=smoothstep(8.,23.,depth)*(1.-smoothstep(26.,55.,depth))*smoothstep(.31,.7,shoal);
  let deep=mix(vec3f(.002,.034,.112),vec3f(.001,.009,.043),night);
  let blue=mix(vec3f(.006,.196,.314),vec3f(.002,.066,.152),night);
  let cyan=mix(vec3f(.016,.439,.394),vec3f(.005,.122,.157),night);
  let sand=mix(vec3f(.216,.535,.422),vec3f(.029,.149,.175),night);
  let body=clamp(.11+.53*shoal+.91*g.y+.12*chop.x*offshore+.14*at.y+.17*lip,0.,1.);
  var c=mix(deep,blue,body);
  c=mix(c,cyan,shelf*(.49+.43*body));
  c=mix(c,deep,.58*reefBand);
  c=mix(c,sand,shallows*(.46+.29*body+.23*caustic));
  let n=normalize(vec3f(-g.x,1.,-g.y));
  let ray=reflect(-view,n);
  let grazing=pow(clamp(1.-dot(view,n),0.,1.),4.);
  let reflection=mix(vec3f(.056,.312,.531),vec3f(.013,.075,.175),night);
  c=mix(c,reflection,(.07+.51*grazing)*(1.-.38*abs(ray.y)))*(1.-.29*rain);
  let daylight=mix(vec3f(1.,.54,.21),vec3f(1.,.894,.69),smoothstep(.07,.62,sun.y));
  let light=mix(daylight,vec3f(.46,.77,1.),night);
  let alignment=dot(ray,sun);
  let lateral=dot(ray.xz,vec2f(-sun.z,sun.x));
  let blur=1.-(1.-.6*rain)*(1.-smoothstep(.06,2.4,f));
  let spark=pow(clamp(alignment,0.,1.),mix(840.,96.,blur));
  let path=pow(clamp(alignment-1.65*lateral*lateral,0.,1.),23.);
  let glint=spark*mix(3.65,.32,blur)+path*(.13+.25*wind);
  let rim=smoothstep(.13,.36,g.y-.46*g.x)*(.21+.79*wind);
  c+=light*(glint*(.38+.62*offshore)+rim*.16)*(1.-.73*rain)*(1.-.53*night);
  let whitecap=mix(vec3f(.69,.868,.86),vec3f(.106,.254,.348),night);
  c+=whitecap*min(1.,foam)*(1.-.28*rain);
  c+=vec3f(.045,.42,.59)*spray*(1.-.32*rain);
  return packLight(c);
}
`
