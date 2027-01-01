import * as T from 'three'
import {facade} from './architecture.js'

// Same linear target as the flight sky. Small ambient tint, no depth fog.
// All world units are metres. Avoid zero-length half vectors at grazing angles.
const lighting=/* glsl */`
uniform vec3 sun,haze;
uniform float night,rain,detail;
varying vec3 world,paint,axis;
vec3 unitVector(vec3 p){
 return p*inversesqrt(max(dot(p,p),.0001));
}
vec3 faceNormal(){
 return unitVector(axis)*sign(dot(axis,cameraPosition-world)+.000001);
}
vec3 finishPaint(vec3 base,vec3 n,vec3 v,float gloss,vec3 emission){
 float wet=clamp(rain,0.,1.);
 float sky=.5+.5*n.y;
 float key=max(0.,dot(n,sun));
 float glint=dot(n,unitVector(v+sun));
 float rim=1.-clamp(dot(n,v),0.,1.);
 vec3 air=mix(vec3(.41,.53,.66),vec3(.07,.12,.23),night);
 air=mix(air,haze,.22);
 vec3 fill=air*(.62+.39*sky)+vec3(.081,.068,.064)*(1.-night);
 vec3 lamp=mix(vec3(.86,.77,.61),vec3(.083,.128,.235),night);
 float spec=pow(clamp(glint,0.,1.),mix(13.,52.,gloss));
 float film=(.12+.33*wet)*gloss;
 vec3 c=base*(fill+lamp*key*(1.-.49*wet))*(1.-.21*wet);
 c+=film*(lamp*spec*(1.-.32*wet)+air*(.11+.34*wet*sky+rim*rim));
 return max(vec3(0.),c+emission*(1.-.21*wet));
}
`

// Signed distances in deck metres. Read 01 or 02 from either approach.
const marine=/* glsl */`
#ifdef DECK
uniform float time;
float padNumber(float x,float y,bool two){
 float a=abs(x+.92),b=abs(y),u=x-.92,v=abs(u);
 float zero=abs(max(max(a-.59,b-.94),.7071*(a+b-1.31)))-.15;
 float d;
 if(two){
   float bars=max(v-.72,min(b,abs(b-.94))-.15);
   d=min(bars,max(abs(u-.57*sign(y))-.15,b-.94));
 }else{
   float flag=max(abs(u+.24)-.32,abs(y-u*.65-.94)-.17);
   d=min(max(v-.16,b-1.09),max(v-.53,abs(y+.94)-.15));
   d=min(d,max(flag,y-1.09));
 }
 return min(zero,d);
}
#endif
void main(){
 vec3 n=faceNormal(),v=unitVector(cameraPosition-world);
 vec3 base=paint,emission=vec3(0.);
 vec2 p=world.xz;
 float y=world.y;
 float gloss=.34;
 float footprint=max(.001,length(fwidth(world)));
 float fine=1.-smoothstep(.055,.43,footprint);
 float grain=fract(dot(floor(p*2.6),vec2(.368,.719)));
 float tide=1.-smoothstep(.12,.82,y);
 float salt=1.-smoothstep(.01,.22,abs(y-.46));
 if(detail>.5){
   float runoff=fract(dot(floor(p*9.),vec2(.274,.627)));
   tide=clamp(tide+.18*runoff*salt*fine,0.,1.);
   base=mix(base,vec3(.27,.092,.035),salt*runoff*.51*fine);
 }
 base*=1.-.51*tide;
 base+=vec3(.06,.061,.047)*salt;
 gloss+=.29*tide;
 #ifdef DECK
   bool two=world.z>466.;
   vec2 local=p-(two?vec2(256.,616.):vec2(116.,316.));
   vec2 a=abs(local);
   float edge=min(8.-a.x,10.-a.y);
   if(y>2.49&&y<2.525&&n.y>.8){
     vec2 tile=local/vec2(2.,2.5);
     vec2 joints=abs(fract(tile+.5)-.5)*vec2(2.,2.5);
     float seam=min(joints.x,joints.y);
     float sheet=fract(dot(floor(tile),vec2(.311,.721)));
     float aa=clamp(.38*footprint,.008,.26);
     float ink=1.-smoothstep(.28,.96,footprint);
     base*=1.+(.19*sheet-.1)*ink-.32*(1.-smoothstep(.01,.052,seam))*fine;
     float rail=1.-smoothstep(.015,.31,abs(edge-.51));
     float r=length(a),rim=abs(r-5.09);
     base*=1.-.45*rail-.63*(1.-smoothstep(.32,.76,rim));
     float spoke=min(min(a.x,a.y),.7071*abs(a.x-a.y));
     float tick=max(spoke-.17,abs(r-4.48)-.32);
     float approach=7.14-a.y;
     float number=padNumber(local.x*sign(local.y),approach,two);
     float stripe=abs(a.x-4.),row=approach+.62*stripe-.34;
     float arrow=max(stripe-1.,abs(abs(row)-.51)-.16);
     float label=ink*(1.-smoothstep(-aa,aa,number));
     float guide=ink*(1.-smoothstep(-aa,aa,min(arrow,tick)));
     vec3 hue=two?vec3(.06,.84,1.):vec3(1.,.43,.053);
     base=mix(mix(base,vec3(.88,.9,.83),label),hue,guide);
     float pulse=.49;
     vec2 corner=a-vec2(7.76,9.75);
     float spill=.19/(1.+5.*rim*rim)+.31/(1.+dot(corner,corner));
     if(detail>.5){
       pulse+=.21*cos(1.55*time-2.6*row)*step(5.,a.y);
       float stud=1.-smoothstep(.029,.074,length(joints-.105));
       float chevron=1.-smoothstep(.19,.24,abs(fract((a.x+a.y)*.81)-.5));
       float warning=smoothstep(.76,.81,edge)*(1.-smoothstep(1.03,1.09,edge));
       base=mix(base,vec3(.71,.36,.052),warning*chevron*fine);
       base+=vec3(.23,.23,.21)*stud*fine;
     }
     emission=night*(vec3(.16,.85,1.)*spill*(.62+.6*rain)+label*.21+hue*guide*pulse);
     gloss=.61-.28*(label+guide);
   }else if(y>=2.525){
     float bright=step(.68,paint.g)*step(.73,paint.b);
     emission=paint*night*(.18+bright*(paint.r>.52?.16:y>3.3?1.72:.68));
   }else{
     float weld=1.-smoothstep(.03,.08,abs(y-2.28));
     float rust=(1.-smoothstep(.08,.55,abs(y-1.88)))*smoothstep(.45,.94,grain);
     base=mix(base,vec3(.33,.102,.037),rust*.65);
     base+=vec3(.09,.1,.096)*weld;
   }
 #elif defined(BRIDGE)
   // Tubular ribs, cream hangers and the higher arch keep the source profile.
   if(y>14.6){
     float wire=step(.66,paint.r);
     gloss=.74;
     base*=.87+.24*max(0.,n.y);
     emission=night*(vec3(.023,.12,.19)+wire*vec3(.24,.17,.071));
     if(detail>.5){
       float sleeve=1.-smoothstep(.036,.115,abs(fract(p.y*.25+.5)-.5));
       base=mix(base,vec3(.47,.61,.56),sleeve*.36*fine*(1.-wire));
     }
   }else{
     float joint=1.-smoothstep(.016,.069,abs(fract(y*.47)-.5));
     if(abs(n.y)<.4)base*=.9-.21*joint*fine;
     if(n.y>.8)gloss=.18+.18*rain;
   }
 #else
   // Two timber tones encode the long axis of the deck and its end span.
   if(paint.r>paint.g*1.8&&paint.b<.19){
     gloss=.16;
     if(n.y>.87&&paint.r>.44&&paint.r<.52){
       float along=paint.g>.23?p.x:p.y;
       float joint=abs(fract(along/.61+.5)-.5);
       base*=1.-fine*.32*(1.-smoothstep(.018,.064,joint));
       if(detail>.5)base*=1.+.09*fine*sin(dot(p,vec2(3.7,4.4))+floor(along/.61));
     }
   }
   if(paint.r>.94&&paint.g>.49&&paint.b<.48)emission=paint*night*1.38;
   if(detail>.5){
     float saltRun=smoothstep(.52,.94,grain)*(1.-smoothstep(.34,1.52,y));
     base=mix(base,vec3(.21,.071,.025),.45*saltRun*fine);
   }
 #endif
 gl_FragColor=vec4(finishPaint(base,n,v,gloss,emission),1.);
}`

export function finish(env,kind){
 return new T.ShaderMaterial({
   name:'Coast_'+kind,uniforms:{...env},defines:{[kind]:1},
   side:kind==='DECK'?T.FrontSide:T.DoubleSide,vertexColors:true,
   vertexShader:/* glsl */`
   varying vec3 world,paint,axis;
   #ifdef HOUSE
     attribute vec4 panel;
     varying vec4 panelUV;
   #endif
   void main(){
     world=(modelMatrix*vec4(position,1.)).xyz;
     axis=mat3(modelMatrix)*normal;
     paint=color;
     #ifdef HOUSE
       panelUV=panel;
     #endif
     gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
   }`,
   fragmentShader:lighting+(kind==='HOUSE'?facade:marine)
 })
}
