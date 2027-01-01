import * as T from 'three'

// Only the dome is veiled. No scene fog or depth fade on air terrain and water.
const fragmentShader=/* glsl */`
varying vec3 ray;
uniform vec3 solar,haze;
uniform vec2 cloudRange;
uniform float night,time,rain,detail,warm,clouds,fog;
float hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
 q+=dot(q,q.yzx+19.19);
 return fract((q.x+q.y)*q.z);
}
// Match the street sky's coarse cells. Differentiate the same four corners
// for sun-facing relief without marching a second ray through the clouds.
float cloudCell(vec2 p){
 vec3 q=fract(p.xyx*.1031);
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
vec3 cloudNoise(vec2 p){
 vec2 i=floor(p),t=fract(p),a=t*t*(3.-2.*t);
 float bl=cloudCell(i),br=cloudCell(i+vec2(1,0));
 float tl=cloudCell(i+vec2(0,1)),tr=cloudCell(i+1.);
 vec2 rows=mix(vec2(bl,tl),vec2(br,tr),a.x);
 vec2 slope=vec2(mix(br-bl,tr-tl,a.y),rows.y-rows.x);
 return vec3(mix(rows.x,rows.y,a.y),slope*6.*t*(1.-t));
}
vec3 cloudSky(vec3 sky,vec2 plane,float footprint,float h,float sd,float md){
 vec2 drift=time*vec2(.002,.0006),uv=plane+drift;
 vec3 bank=cloudNoise(uv*2.),tuft=cloudNoise(uv*5.);
 // Approach mean density and zero slope as distant cells become subpixel.
 tuft=mix(tuft,vec3(.5,0.,0.),smoothstep(.07,.2,footprint));
 float mass=.55*bank.x+.30*tuft.x+.075;
 vec2 slope=1.1*bank.yz+1.5*tuft.yz;
 float veil=0.;
 if(detail>.5 && footprint<.10){
   float fine=1.-smoothstep(.021,.074,footprint);
   vec3 curl=cloudNoise(uv*13.);
   mass+=fine*.15*(curl.x-.5);
   slope+=fine*.91*curl.yz;
   if(footprint<.032){
     vec2 r=mat2(.8,.6,-.6,.8)*uv*31.+.73*vec2(curl.x,tuft.x);
     mass+=.072*(cloudNoise(r).x-.5)*(1.-smoothstep(.009,.032,footprint));
   }
   // High wind draws a second, thinner sheet across the broken banks.
   vec2 streak=mat2(1.7,-2.7,.51,9.)*(plane+drift*1.61);
   streak.y+=.68*bank.x;
   veil=smoothstep(.49,.87,cloudNoise(streak).x)*(1.-smoothstep(.03,.10,footprint));
 }
 float cover=smoothstep(cloudRange.x,cloudRange.y,mass);
 float core=smoothstep(cloudRange.x,.18+cloudRange.y,mass);
 // Project the solar direction onto the cloud plane. The moon lights
 // the opposite face, with a continuous blend across both twilights.
 vec2 light=solar.xz-plane*solar.y;
 float side=-dot(slope,light)*inversesqrt((.21+dot(slope,slope))*(.08+dot(light,light)));
 float relief=side*(1.-2.*night);
 float scatter=1./(1.+3.5*sd*sd);
 vec3 shade=mix(vec3(.238,.346,.504),vec3(.014,.022,.061),night);
 vec3 lit=mix(vec3(.96,.982,1.),vec3(.081,.112,.192),night);
 shade=mix(shade,vec3(.134,.088,.178),warm);
 lit=mix(lit,vec3(1.,.443,.172),warm*(.26+.74*scatter));
 float diffuse=clamp(.63+.29*relief+.12*h-.46*core,0.,1.);
 vec3 cloud=mix(shade,lit,diffuse)*(1.-.54*rain);
 float altitude=smoothstep(.01,.20,h);
 sky=mix(sky,lit,veil*altitude*(.15+.18*scatter)*(1.-clouds));
 float fringe=4.*cover*(1.-cover);
 cloud+=lit*fringe*(.18+.56*max(0.,relief))*(1.-rain)
       *(scatter*(1.-night)+night/(1.+6.*md*md));
 float opacity=cover*(.89+.11*core)*altitude;
 return mix(sky,cloud,opacity);
}
void main(){
 vec3 d=normalize(ray);
 float h=max(0.,d.y),sd=length(solar-d),md=length(solar+d);
 // Derivatives must be taken before diverging at the horizon.
 vec2 plane=d.xz/(h+.12);
 float footprint=length(fwidth(plane)),angle=length(fwidth(d));
 float clearAir=(1.-.74*clouds)*(1.-.65*rain);
 vec3 high=mix(vec3(.043,.219,.52),vec3(.003,.008,.044),night);
 vec3 mid=mix(vec3(.11,.43,.68),vec3(.018,.05,.136),night);
 vec3 c=mix(mid,high,smoothstep(.01,.62,h));
 c=mix(c,haze,.32*clouds+.24*rain);
 // A warm west/east horizon and a cool anti-solar belt follow the ground sun.
 float belt=warm*exp(-7.*h)*clearAir;
 c+=belt*mix(vec3(.096,.026,.104),vec3(.72,.21,.045),exp(-1.6*sd));
 if(detail>.5 && h>.045 && night>.05){
   vec2 cell=d.xz/(d.y+1.)*480.;
   float seed=hash(floor(cell)),span=300.*angle/(1.+h);
   float radius=clamp(.22+.42*span,.29,.5);
   float star=(1.-smoothstep(0.,radius,length(fract(cell)-.5)))*.083/(radius*radius);
   star*=(1.-smoothstep(.58,1.12,span))*smoothstep(.026,.06,md);
   c+=vec3(.58,.83,1.)*star*step(.975,seed)*(.9+.27*sin(time+seed*591.))*night*clearAir*smoothstep(.045,.18,h);
 }
 c=mix(haze,c,1.-exp(-9.*h));
 float horizon=smoothstep(-.025,.035,d.y)*clearAir;
 float day=horizon*smoothstep(-.10,.03,solar.y);
 float moon=horizon*smoothstep(-.10,.03,-solar.y);
 vec3 sunlight=mix(vec3(1.,.94,.8),vec3(1.,.47,.16),warm);
 float aa=clamp(.43*angle,.0015,.01);
 c+=day*sunlight*(.037/(.035+sd)+4.*(1.-smoothstep(.0225-aa,.0225+aa,sd)));
 c+=moon*vec3(.69,.81,1.)*(.009/(.055+md)+1.9*(1.-smoothstep(.0245-aa,.0245+aa,md)));
 if(h>.01)c=cloudSky(c,plane,footprint,h,sd,md);
 gl_FragColor=vec4(mix(c,haze,.91*fog),1.);
}`

export function createSky(root,u,env){
 const solar=new T.Vector3(),cloudRange=new T.Vector2(.73,.92)
 // The host already supplies street time + flight time. Keep env.time
 // untouched for water and armor, and support flight-only previews.
 const uniforms={...env,time:u.time??env.time,solar:{value:solar},cloudRange:{value:cloudRange},
   warm:{value:0},fog:{value:0},clouds:{value:0}}
 const dome=new T.Mesh(new T.SphereGeometry(1200,48,24),new T.ShaderMaterial({
   side:T.BackSide,depthWrite:false,uniforms,
   vertexShader:`varying vec3 ray;
    void main(){ray=position;gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+ray,1.);gl_Position.z=gl_Position.w;}`,
   fragmentShader
 }))
 dome.renderOrder=-100
 dome.frustumCulled=false
 const fill=new T.HemisphereLight(0xd4eaff,0x819580,1)
 const key=new T.DirectionalLight(0xffe7c9,1)
 root.add(dome,fill,key)
 const noon=new T.Color(0xfff0d7),dusk=new T.Color(0xffa163),moon=new T.Color(0x95bcff)
 const skyDay=new T.Color(0xd4eaff),skyNight=new T.Color(0x91a6eb)
 function update(s){
   const {night,rain,warm=0,clouds=0,fog=0,direct=1}=s
   uniforms.warm.value=warm
   uniforms.clouds.value=clouds
   uniforms.fog.value=fog
   // A few more isolated banks in clear air, closing the gaps in rain.
   const bias=.096*(1-clouds)**2
   cloudRange.set(.73-.55*clouds-.08*rain-bias,.92-.49*clouds-.09*rain-bias)
   // Same ephemeris and key handover as climate.daylight. Legacy previews
   // supply just hour, night and rain.
   const a=((s.hour??12)-6)*Math.PI/12
   solar.set(s.sunX??Math.cos(a),s.sunY??.88*Math.sin(a),s.sunZ??.475*Math.sin(a)).normalize()
   const sun=env.sun.value
   if(s.keyX!=null)sun.set(s.keyX,s.keyY,s.keyZ).normalize()
   else sun.copy(solar).multiplyScalar(solar.y<0?-1:1)
   env.haze.value.copy(u.mist.value)
   key.position.copy(sun)
   key.color.copy(noon).lerp(moon,night).lerp(dusk,warm*.82)
   key.intensity=(2.1-1.69*night)*direct*(1-.54*clouds)*(1-.45*rain)*(1-.52*fog)
   fill.color.copy(skyDay).lerp(skyNight,night).lerp(env.haze.value,.23*clouds)
   fill.intensity=(1.76-1.1*night)*(1-.15*rain)+.21*(1-direct)
 }
 return {update,dispose(){
   root.remove(dome,fill,key)
   dome.geometry.dispose()
   dome.material.dispose()
 }}
}
