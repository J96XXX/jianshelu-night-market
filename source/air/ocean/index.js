import * as T from 'three'
import {coastProfile} from '../../islandCoast.js'
import {bridgeX,islandZ} from '../../island.js'

// Geometry and near-water effects use the same four travelling waves.
// Fade swell on the two shelves, keeping the open sea outside the island.
const swells=[[.123,.063,1.16,.74],[-.075,.179,1.38,.43],[.217,-.24,1.78,.22],[.48,.091,2.19,.094]]
export function seaHeight(x,z,time){
 let y=0
 for(let i=0;i<swells.length;i++){
   const k=swells[i]
   y+=k[3]*Math.sin(x*k[0]+z*k[1]+time*k[2])
 }
 const shore=Math.max(z-islandZ-276,islandZ-z-258,Math.abs(x-bridgeX)-260)
 return y*(.07+.93*T.MathUtils.smoothstep(Math.min(z-117,shore),0,107))
}
const waves=`
float sea(vec2 p,out vec2 slope){
 float y=0.;slope=vec2(0.);
 ${swells.map(([a,b,w,h])=>`{
   vec2 k=vec2(${a},${b});float phi=dot(k,p)+time*${w};
   y+=${h}*sin(phi);slope+=k*${h}*cos(phi);
 }`).join('\n')}
 vec2 q=p-island;
 float shelf=max(max(q.y-276.,-q.y-258.),abs(q.x)-260.);
 float weight=.07+.93*smoothstep(0.,107.,min(p.y-117.,shelf));
 slope*=weight;return y*weight;
}`
const vertex=`
uniform float time;
uniform vec2 island;
uniform vec3 pilot;
varying vec3 at;
varying vec2 gradient;
${waves}
void main(){
 vec2 xz=position.xz+pilot.xz;
 float y=sea(xz,gradient);
 // Filter geometry before the outer rings undersample the wave train.
 float farWeight=1.-smoothstep(85.,400.,length(position.xz));
 gradient*=farWeight;
 at=vec3(xz.x,y*farWeight,xz.y);
 gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
}`
const fragment=`
uniform float time,rain,night,power;
uniform vec3 sun,pilot;
uniform vec2 course,island;
uniform sampler2D reef;
varying vec3 at;
varying vec2 gradient;
float hash(vec2 p){
 vec3 r=fract(p.xyx*.1031);
 r+=dot(r,r.yzx+31.32);
 return fract((r.x+r.y)*r.z);
}
float swellNoise(vec2 p){
 vec2 i=floor(p),s=fract(p); s=s*s*(3.-2.*s);
 return mix(mix(hash(i),hash(i+vec2(1,0)),s.x),mix(hash(i+vec2(0,1)),hash(i+1.),s.x),s.y);
}
float beach(vec2 p){
 vec2 q=p-island;
 float radial=length(q);
 // Packed coast radius <528 m, shelf reach <126 m. At 660 m both
 // shores are deep, so the mainland can skip the polar lookup.
 if(radial>660.){
   float front=mix(97.,83.,smoothstep(111.,131.,p.x));
   // Close the quay inland. An open half-strip paints a shoal beyond
   // the mountains. Euclidean corner distance rounds the outer bands.
   vec2 edge=vec2(max(-22.-p.x,p.x-236.),max(-120.-p.y,p.y-front));
   return length(max(edge,vec2(0.)))+min(max(edge.x,edge.y),0.);
 }
 float turn=abs(q.x)<.0001?sign(q.y)*.25:atan(q.y,q.x)*.159154943;
 vec2 radius=textureLod(reef,vec2(turn,.5),0.).rg;
 return radial-dot(radius,vec2(256.,1.))*(255./128.*1.02973);
}
void main(){
 vec2 p=at.xz;
 // One footprint in metres, evaluated before any fragment exits.
 float f=length(fwidth(p));
 // The market road is at datum. The mainland, not a wave crest, owns it.
 if(p.y<75.&&p.y> -210.&&abs(p.x)<19.)discard;
 vec3 eye=cameraPosition-at;
 vec3 view=eye*inversesqrt(max(dot(eye,eye),.0001));
 float local=1.-smoothstep(.35,2.6,f);
 float offshore=1.-smoothstep(3.,19.,f);

 // Anchor the bottom in world space. Let the wind travel over it.
 vec2 bed=mat2(.012,-.014,.008,.021)*p;
 float shoal=mix(swellNoise(bed),.5,smoothstep(26.,85.,f));
 float wind=.5;
 if(f<2.6)wind=mix(.5,swellNoise(p*vec2(.145,.29)+time*.24),local);
 vec2 chop=vec2(sin(dot(p,vec2(.12,.063))+time*1.16+shoal*2.3),
                cos(dot(p,vec2(-.074,.18))+time*1.38-shoal*1.6+wind*.52));
 vec2 g=gradient+offshore*(chop*.081+(shoal-.5)*.058);
 g+=vec2(.13,.16)*(wind-.5);
 float flecks=wind;
 float caustic=0.;
 #ifdef FINE_SEA
 if(f<1.6){
   float resolved=1.-smoothstep(.25,1.6,f);
   vec2 ripples=vec2(cos(dot(p,vec2(.28,1.28))+time*3.42+wind*3.),
                     sin(dot(p,vec2(-1.34,.47))+time*3.96+shoal*8.));
   g+=ripples*.059*resolved;
   flecks+=.13*ripples.x*resolved;
   caustic=(1.-smoothstep(.02,.31,abs(ripples.x+ripples.y)))*resolved;
   if(f<.65){
     vec2 q=p*vec2(.71,1.52)+time*.5;
     vec2 grain=(vec2(swellNoise(q),swellNoise(q.yx*1.3))-vec2(.5))*(1.-smoothstep(.08,.65,f));
     g+=grain*(.17+.06*rain);
     flecks+=.48*grain.x;
   }
 }
 #endif

 float dist=beach(p);
 float lip=smoothstep(.58,1.48,at.y+wind*.56+g.y*1.24);
 float foam=lip*smoothstep(.44,.83,flecks)*local;
 // A shallow, moving tide line keeps the near shore readable after the
 // broad vertex swell fades. It is screen-footprint limited, so the open
 // sea and the mobile tier pay only for the scalar phase calculation.
 float tide=.5+.5*sin(time*.72+dist*1.65+p.x*.11+p.y*.037+shoal*2.4);
 float shoreline=1.-smoothstep(-2.6,7.2,dist);
 float lapping=shoreline*(.24+.76*tide)*smoothstep(.09,2.4,f);
 float tideLace=1.-smoothstep(.16,.72,abs(sin(dist*2.18+time*.94+shoal*3.1)));
 float wetSheen=shoreline*tideLace*(.25+.75*tide)*smoothstep(.12,2.8,f);
 foam+=lapping*(.16+.33*tideLace);
 if(f<2.6 && dist> -6. && dist<11.){
   float wash=dist+at.y*2.7+(wind-.5)*1.54+.46*sin(time*1.71+p.x*.37+p.y*.16);
   float width=min(.8,f);
   float lace=1.-smoothstep(.06,.72+width,abs(wash-1.15));
   float breaker=1.-smoothstep(.09,.58+width,abs(wash-3.6+shoal*.78));
   foam+=local*(lace*(.26+.74*wind)+breaker*.64*smoothstep(.36,.77,flecks));
 }

 // Limit downwash to the low aircraft's immediate neighbourhood. Distort
 // the reflected light with the pressure ring as well as lifting spray.
 float spray=0.;
 vec2 delta=pilot.xz-p;
 if(pilot.y<24. && dot(delta,delta)<1156.){
   float low=1.-smoothstep(4.,24.,pilot.y);
   float thrust=low*clamp(power,0.,1.35);
   float radius=length(delta);
   float ring=sin(2.38*radius-5.3*time+wind*1.9)*(1.-smoothstep(.2,1.2,f));
   // Forward speed can be zero in a hover. Only the V wake needs speed.
   float push=(.4*low+.6*thrust)*(1.-smoothstep(0.,13.,radius));
   g+=delta*(.13*push*ring/max(radius,.5));
   float back=dot(delta,course);
   float across=abs(dot(delta,vec2(course.y,-course.x)));
   float wake=abs(across-1.1-max(0.,back)*.32+(wind-.5)*1.35);
   float plume=(1.-smoothstep(.12,1.52,wake))*smoothstep(-3.,1.,back)*(1.-smoothstep(2.,30.,back));
   float churn=thrust*plume*(.36+.77*wind);
   spray=churn+push*(.39+.21*ring);
   foam+=local*(churn*smoothstep(.41,.81,flecks)+push*smoothstep(.48,.94,ring)*.38);
 }

 float depth=max(dist,0.)*(1.34-.72*shoal);
 float shelf=1.-smoothstep(6.,78.,depth);
 float shallows=1.-smoothstep(1.,17.,depth);
 float reefBand=smoothstep(8.,23.,depth)*(1.-smoothstep(26.,55.,depth))*smoothstep(.31,.7,shoal);
 vec3 deep=mix(vec3(.002,.034,.112),vec3(.001,.009,.043),night);
 vec3 blue=mix(vec3(.006,.196,.314),vec3(.002,.066,.152),night);
 vec3 cyan=mix(vec3(.016,.439,.394),vec3(.005,.122,.157),night);
 vec3 sand=mix(vec3(.216,.535,.422),vec3(.029,.149,.175),night);
 // Retain broad colour variation beyond the vertex displacement cutoff.
 float body=clamp(.11+.53*shoal+.91*g.y+.12*chop.x*offshore+.14*at.y+.17*lip,0.,1.);
 vec3 c=mix(deep,blue,body);
 c=mix(c,cyan,shelf*(.49+.43*body));
 c=mix(c,deep,.58*reefBand);
 c=mix(c,sand,shallows*(.46+.29*body+.23*caustic));
 // Damp sand and foam catch a low, moving glint without adding a texture.
 vec3 tideTint=mix(vec3(.018,.19,.22),vec3(.11,.47,.47),night);
 c=mix(c,tideTint,wetSheen*(.08+.12*night));

 vec3 n=normalize(vec3(-g.x,1.,-g.y));
 vec3 ray=reflect(-view,n);
 float grazing=pow(clamp(1.-dot(view,n),0.,1.),4.);
 vec3 reflection=mix(vec3(.056,.312,.531),vec3(.013,.075,.175),night);
 c=mix(c,reflection,(.07+.51*grazing)*(1.-.38*abs(ray.y)))*(1.-.29*rain);

 // A supplies the current key (sun or moon). Narrow the path across its
 // azimuth, and broaden the bright core as the pixel footprint grows.
 vec3 daylight=mix(vec3(1.,.54,.21),vec3(1.,.894,.69),smoothstep(.07,.62,sun.y));
 vec3 light=mix(daylight,vec3(.46,.77,1.),night);
 float alignment=dot(ray,sun);
 float lateral=dot(ray.xz,vec2(-sun.z,sun.x));
 float blur=1.-(1.-.6*rain)*(1.-smoothstep(.06,2.4,f));
 float spark=pow(clamp(alignment,0.,1.),mix(840.,96.,blur));
 float path=pow(clamp(alignment-1.65*lateral*lateral,0.,1.),23.);
 float glint=spark*mix(3.65,.32,blur)+path*(.13+.25*wind);
 float rim=smoothstep(.13,.36,g.y-.46*g.x)*(.21+.79*wind);
 c+=light*(glint*(.38+.62*offshore)+rim*.16)*(1.-.73*rain)*(1.-.53*night);
 vec3 whitecap=mix(vec3(.69,.868,.86),vec3(.106,.254,.348),night);
 c+=whitecap*min(1.,foam)*(1.-.28*rain);
 c+=vec3(.045,.42,.59)*spray*(1.-.32*rain);
 gl_FragColor=vec4(c,1.);
}`
function grid(n){
 const geo=new T.PlaneGeometry(2,2,n,n),p=geo.attributes.position
 const scale=x=>x*(52+234*x*x+1550*x**8)
 for(let i=0;i<p.count;i++)p.setXYZ(i,scale(p.getX(i)),0,-scale(p.getY(i)))
 geo.deleteAttribute('uv');geo.deleteAttribute('normal')
 return geo
}
export function createOcean(root,env){
 const course={value:new T.Vector2()},island={value:new T.Vector2(bridgeX,islandZ)}
 const reef={value:coastProfile()},uniforms={...env,course,island,reef}
 // Lazily allocate each tier. Mobile automatic mode never pays for fine.
 const tiers=[]
 function tier(i){
   return tiers[i]??={geometry:grid(i?208:96),material:new T.ShaderMaterial({
     uniforms,precision:'highp',defines:i?{FINE_SEA:1}:{},vertexShader:vertex,fragmentShader:fragment
   })}
 }
 const first=tier(+!!env.detail.value)
 const water=new T.Mesh(first.geometry,first.material)
 let disposed=false
 water.name='丰城外海'
 water.frustumCulled=false
 root.add(water)
 return {update(f){
   if(disposed)return
   course.value.set(Math.sin(f.yaw),Math.cos(f.yaw))
   const next=tier(+!!env.detail.value)
   water.geometry=next.geometry;water.material=next.material
 },dispose(){
   if(disposed)return
   disposed=true
   root.remove(water)
   for(const t of tiers)if(t){t.geometry.dispose();t.material.dispose()}
   tiers.length=0
   reef.value.dispose()
 }}
}
