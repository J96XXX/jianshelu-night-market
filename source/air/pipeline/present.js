// Fold the old display pass into the existing film draw. Sample the
// cropped linear source for local contrast, then dither in display space.
export const presentation=/* glsl */`
 vec3 c=gl_FragColor.rgb;
 vec3 weights=vec3(.2126,.7152,.0722);
 float y=clamp(dot(c,weights),0.,1.);
 float mid=4.*y*(1.-y);
 if(laneSharp.x>0.){
   vec2 dx=vec2(1./frameArea.z,0.);
   vec2 dy=vec2(0.,1./frameArea.w);
   vec3 crossMean=.25*(colorAt(tc-dx)+colorAt(tc+dx)+colorAt(tc-dy)+colorAt(tc+dy));
   vec3 edge=(center-crossMean)/(1.+source);
   float guard=1.-smoothstep(.06,.24,length(edge));
   c+=edge*laneSharp.y*guard*mid;
   if(laneSharp.x>4.){
     vec3 diag=.25*(colorAt(tc-dx-dy)+colorAt(tc+dx+dy)+colorAt(tc-dx+dy)+colorAt(tc+dx-dy));
     vec3 delta=clamp((diag-center)/(1.+source),-1.,1.);
     float lum=dot(delta,weights);
     float chroma=length(delta-vec3(lum));
     c+=delta*.09*smoothstep(.08,.32,abs(lum))*(1.-smoothstep(.04,.2,chroma));
   }
 }
 float dither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
 c+=((y-.46)*.029*(1.-.48*rain)+.004*night)*mid+dither/255.;
 gl_FragColor.rgb=clamp(c,0.,1.);
`
