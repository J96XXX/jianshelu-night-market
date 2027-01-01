import {Vector2,Vector4} from 'three'
import {presentation} from './present.js'

// Insert before the city's existing AO/bloom limiter and filmic shoulder.
// All operations here are in linear light. Keep the only sRGB conversion in film().
export function createFilmGrade(){
 const settings=new Vector4(1,0,0,0),sharp=new Vector2()
 return {
   uniforms:{laneGrade:{value:settings},laneSharp:{value:sharp}},
   presentation,
   header:/* glsl */`
     uniform vec4 laneGrade;
     uniform vec2 laneSharp;
     uniform vec3 mist;
     uniform float warmth, fogLevel, cloudCover;
     // Keep the city shoulder for neutrals. In bright signs and emissive
     // armor, blend toward a shared RGB gain so the core retains its hue.
     vec3 laneTone(vec3 c){
       vec3 mapped=(c*(2.51*c+.03))/(c*(2.56*c+.59)+.14);
       float p=max(c.r,max(c.g,c.b));
       float white=max(mapped.r,max(mapped.g,mapped.b));
       float preserve=(.10+.12*laneGrade.z)*smoothstep(.78,3.2,p);
       return mix(mapped,c*(white/max(p,.001)),preserve);
     }
   `,
   compose:/* glsl */`
     // Air scenes, interiors and close subjects (including the float) are exempt.
     // Existing surface fog supplies most extinction. Add only distant inscatter.
     float veil=laneGrade.y*smoothstep(12.,58.,viewZ)
       *(.15+.23*rain+.62*fogLevel)*(1.-.48*streetLook);
     col=mix(col,mist,veil*(1.-smoothstep(.32,1.18,source)));

     // The cinema lens uses a wider, four-lobe halo on the existing mip chain.
     // The original luminance limiter below still protects sign strokes.
     if(laneGrade.z>.5){
       vec2 radius=13./frameArea.zw;
       vec3 halo=glowAt(tc+vec2(radius.x,0.),4)
                +glowAt(tc-vec2(radius.x,0.),4)
                +glowAt(tc+vec2(0.,radius.y),4)
                +glowAt(tc-vec2(0.,radius.y),4);
       bloom+=spill(halo*.25,.66*threshold)*(.056+.084*night);
     }
     bloom*=laneGrade.x*(1.-.21*fogLevel);
     // Bias midtones toward sunset while keeping white lettering neutral.
     float mids=smoothstep(.015,.23,source)*(1.-smoothstep(.38,1.1,source));
     col*=vec3(1.)+vec3(.088,.012,-.065)*mids*warmth*(1.-.66*cloudCover);
     col*=1.+mids*(.048*night-.044*cloudCover+laneGrade.w);
   `,
   update(profile,air,inside){
     sharp.set(profile.taps,profile.clarity)
     settings.set(profile.glow,air||inside?0:profile.scatter,Number(profile.id==='cinema'),
       air?-.025:0)
   }
 }
}
