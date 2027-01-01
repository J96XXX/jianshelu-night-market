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
  // Keep the shallow tide line legible after the broad vertex swell fades.
  let tide=.5+.5*sin(time*.72+dist*1.65+p.x*.11+p.y*.037+shoal*2.4);
  let shoreline=1.-smoothstep(-2.6,7.2,dist);
  let lapping=shoreline*(.24+.76*tide)*smoothstep(.09,2.4,f);
  let tideLace=1.-smoothstep(.16,.72,abs(sin(dist*2.18+time*.94+shoal*3.1)));
  let wetSheen=shoreline*tideLace*(.25+.75*tide)*smoothstep(.12,2.8,f);
  foam+=lapping*(.16+.33*tideLace);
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
  let tideTint=mix(vec3f(.018,.19,.22),vec3f(.11,.47,.47),night);
  c=mix(c,tideTint,wetSheen*(.08+.12*night));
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
