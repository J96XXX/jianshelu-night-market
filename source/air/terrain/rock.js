// Sine of the highest skyline angle in +X, -X, +Z, -Z. Sweep each
// strip from the far end. A point below a chord can never occlude its
// ends from later observers. Use metres, not the irregular knot indices.
export function horizons(p,width){
 const count=p.length/3,height=count/width
 const out=new Uint8Array(4*count),hull=new Int32Array(Math.max(width,height))
 function scan(start,step,length,axis,channel){
   let top=0
   for(let k=start,i=0;i<length;i++,k+=step){
     const x=p[k*3+axis],y=p[k*3+1]
     while(top){
       const a=hull[top-1],dx=Math.abs(p[a+axis]-x),dy=p[a+1]-y
       if(top>1){
         const b=hull[top-2]
         if(dy*Math.abs(p[b+axis]-x)<=(p[b+1]-y)*dx){top--;continue}
       }
       if(dy>0)out[4*k+channel]=Math.round(255*dy/Math.sqrt(dx*dx+dy*dy))
       break
     }
     hull[top++]=k*3
   }
 }
 for(let k=0;k<count;k+=width){
   scan(k+width-1,-1,width,0,0)
   scan(k,1,width,0,1)
 }
 for(let k=0;k<width;k++){
   scan(count-width+k,-width,height,2,2)
   scan(k,width,height,2,3)
 }
 return out
}

export const rockVertex=`
in vec4 horizon;
uniform vec3 sun;
varying vec3 at,slope;
varying vec2 shelter;
void main(){
 at=position;
 slope=normal;
 vec4 w=max(vec4(sun.x,-sun.x,sun.z,-sun.z),0.);
 float rim=dot(horizon,w*w)/max(.0001,dot(w,w));
 shelter=vec2(dot(horizon,vec4(.25)),smoothstep(-.12,.14,sun.y-rim));
 gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
}`
export const rockFragment=`
uniform vec3 sun;
uniform float night,rain,detail;
varying vec3 at,slope;
varying vec2 shelter;
float randomRock(vec2 p){
 vec3 q=fract(p.xyx*vec3(.119,.113,.103));
 q+=dot(q,q.yzx+31.9);
 return fract((q.x+q.y)*q.z);
}
float strata(vec2 p){
 vec2 i=floor(p),t=fract(p);t=t*t*(3.-2.*t);
 return mix(mix(randomRock(i),randomRock(i+vec2(1,0)),t.x),
   mix(randomRock(i+vec2(0,1)),randomRock(i+1.),t.x),t.y);
}
void main(){
 vec3 facet=normalize(cross(dFdx(at),dFdy(at)));
 vec3 n=normalize(mix(slope,facet,.36));
 vec2 rock=at.xz+at.y*vec2(.4,-.6);
 float pixel=length(fwidth(at));
 float band=strata(rock*.081);
 float fissure=strata(rock*.41+band*2.);
 float grain=.5,bed=0.,width=1.;
 if(detail>.5){
   bed=dot(at,vec3(.09,.63,-.055))+band+.24*fissure;
   width=fwidth(bed);
   if(pixel<.52)grain=mix(strata(rock*2.7),.5,smoothstep(.07,.52,pixel));
 }
 fissure=mix(fissure,.5,smoothstep(.5,2.5,pixel));
 float vein=.5+.5*sin(.46*at.y+.21*at.x+band*5.+fissure);
 float noiseRock=.32*band+.51*fissure+.17*grain;
 float h=at.y+(band-.5)*10.+(fissure-.5)*5.;
 float shelf=n.y+.37*(noiseRock-.5);
 float cover=shelter.x;
 float moss=smoothstep(.49,.88,shelf+.14*cover)*(1.-smoothstep(25.,44.,h));
 vec3 stone=mix(vec3(.081,.098,.122),vec3(.356,.31,.263),.51*vein+.49*noiseRock);
 if(width<.42&&pixel<.9){
   float face=(1.-smoothstep(.51,.91,n.y))*(1.-smoothstep(.06,.42,width))*(1.-smoothstep(.42,.9,pixel));
   float d=fract(bed+.5)-.5;
   float crack=1.-smoothstep(.01,.065+width,abs(d));
   float lip=1.-smoothstep(.01,.07+width,abs(d-.094));
   stone*=1.+face*(.27*lip-.56*crack)*(.56+.8*grain);
   n=normalize(n+vec3(.09,.63,-.055)*face*(.49*lip-.29*crack));
 }
 vec3 grass=mix(vec3(.022,.079,.053),vec3(.213,.302,.103),smoothstep(.19,.79,noiseRock));
 vec3 col=mix(stone,grass,moss);
 col=mix(col,vec3(.53,.398,.236),.7*(1.-smoothstep(.32,3.4,h))*smoothstep(.49,.91,n.y));
 float snow=smoothstep(41.,52.,h+9.*(shelf-.65)-n.z*3.+7.*cover)*smoothstep(.27,.75,shelf);
 vec3 ice=mix(vec3(.44,.615,.74),vec3(.96,.97,.99),.33+.61*noiseRock);
 col=mix(col,ice,snow);
 float shore=1.-smoothstep(.13,.68+.36*fissure,at.y);
 float wet=max(shore,rain)*(.98-.67*moss)*(1.-snow);
 float diffuse=max(0.,dot(n,sun));
 vec3 sky=mix(vec3(.35,.46,.62),vec3(.088,.147,.28),night)*(1.-.65*cover);
 vec3 key=mix(vec3(1.43,.59,.25),vec3(1.19,1.06,.88),smoothstep(.08,.56,sun.y));
 key=mix(key,vec3(.19,.31,.51),night)*shelter.y*(1.-.68*rain)*smoothstep(.23,.92,abs(1.-2.*night));
 col*=sky*(.55+.55*n.y)+key*diffuse;
 col*=(.69+.61*noiseRock)*(1.-.38*wet);
 if(detail>.5&&wet>0.&&pixel<1.5){
   vec3 v=cameraPosition-at;
   v*=inversesqrt(max(dot(v,v),.0001));
   float rim=1.-clamp(dot(n,v),0.,1.);
   float gleam=pow(clamp(dot(v,reflect(-sun,n)),0.,1.),24.);
   col+=wet*(1.-smoothstep(.38,1.5,pixel))*(sky*(.024+.21*rim*rim)+.49*key*diffuse*gleam);
 }
 gl_FragColor=vec4(col,1.);
}`
