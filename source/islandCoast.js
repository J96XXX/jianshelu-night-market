import {DataTexture,RGFormat,LinearFilter,RepeatWrapping} from 'three'
import {data} from './island.js'

// The shore is star shaped about data.origin. One scan around the existing
// polygon instead of a second, approximate rounded rectangle. The beach
// strips use the same radial scaling at Y=.16 and Y=-.44.
export function coastProfile(shore=data.shore,size=2048){
 const bytes=new Uint8Array(size*2)
 const turn=Math.PI*2
 const angle=([x,z])=>Math.atan2(z,x)
 for(let i=0;i<shore.length;i++){
   const a=shore[i],b=shore[(i+1)%shore.length]
   const first=angle(a)/turn*size
   let last=angle(b)/turn*size
   if(last<first)last+=size
   for(let n=Math.ceil(first-.5);n<last-.5;n++){
     const theta=(n+.5)*turn/size
     const distance=(a[0]*b[1]-b[0]*a[1])/(Math.cos(theta)*(b[1]-a[1])-Math.sin(theta)*(b[0]-a[0]))
     const index=((n+size)%size)*2,packed=Math.round(distance*128)
     bytes[index]=packed>>8;bytes[index+1]=packed&255
   }
 }
 const tex=new DataTexture(bytes,size,1,RGFormat)
 tex.wrapS=RepeatWrapping
 tex.minFilter=tex.magFilter=LinearFilter
 tex.needsUpdate=true
 return tex
}

export const islandWater=`
 uniform sampler2D reefProfile;
 float coastDistance(vec2 local){
   vec2 q=local-vec2(10.5,960.);
   float turn=atan(q.y,q.x)*.159154943;
   vec2 radius=textureLod(reefProfile,vec2(turn,.5),0.).rg;
   return length(q)-dot(radius,vec2(256.,1.))*(255./128.*1.02973);
 }
 // Optical depth rather than alpha blending keeps the depth-writing water
 // pass and the fishing line occlusion of the contiguous harbour surface.
 vec3 reefWater(vec3 col,float shore,vec3 n,vec3 eye,float wave,float fres,float footprint){
   vec2 p=vLocal.xz;
   float clock=uTime*.98;
   float wash=shore+wave*5.1+.33*sin(p.x*1.65+p.y*.6+clock);
   float depth=max(.03,.168*wash);
   float optical=depth/max(.29,eye.y);
   vec2 bed=p+n.xz*(.63+depth*.47);
   vec2 waves=sin(mat2(2.4,.7,-1.2,3.1)*bed+sin(bed.yx*1.27-clock)+clock);
   float caustic=pow(max(0.,1.-abs(waves.x+waves.y)*.74),5.)*(1.-smoothstep(.04,.29,footprint));
   float ripple=.045*sin(bed.x*18.+waves.y)+.057*waves.x;
   vec3 sand=vec3(.56,.482,.304)*(.82+ripple+.49*caustic);
   vec3 transmittance=exp(-vec3(.93,.49,.42)*optical);
   vec3 shallow=mix(vec3(.012,.276,.296),sand,transmittance);
   shallow*=mix(vec3(1.),vec3(.09,.26,.36),uNight);
   float shoreWeight=1.-smoothstep(3.,28.,wash);
   col=mix(col,shallow,shoreWeight*(1.-fres)*(.92-.53*uRain));
   float fringe=wash+.35*waves.x+.22*waves.y;
   float crest=1.-smoothstep(.08,.74,abs(fringe-.72-.53*sin(1.66*clock)));
   float lines=1.-smoothstep(.05,.52,abs(fringe-3.65-.57*sin(clock*1.32)));
   float lace=smoothstep(-.7,.32,waves.x+waves.y+.36*sin(p.x*11.+p.y*7.+clock));
   float foam=clamp(crest*(.54+.51*lace)+lines*lace*.72+lace*.41*(1.-smoothstep(.15,2.2,abs(fringe))),0.,1.);
   return mix(col,mix(vec3(.81,.89,.85),vec3(.098,.197,.24),uNight),foam);
 }
`
