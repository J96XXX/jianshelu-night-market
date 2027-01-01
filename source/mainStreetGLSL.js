import {MathUtils} from 'three'

// The district and harbor share one film pass. Reduce the split tone deeper
// indoors to retain food, label and clothing colours under warm shop lights.
export function streetWeight({x},inside){
  return inside ? 1-.58*MathUtils.smoothstep(Math.abs(x),7.35,9.7) : 1
}

// Project each emitter onto the actual receiving height. Using relative
// vectors also works on the sloping harbor roads and the raised plank decks.
export const wetLight=`
  float wetStreak(vec3 p,vec3 source,float grit,float width){
    vec2 ray=source.xz-cameraPosition.xz;
    float span=max(.01,length(ray));
    ray/=span;
    float eye=max(.08,cameraPosition.y-p.y);
    float lamp=max(.08,source.y-p.y);
    vec2 q=p.xz-mix(cameraPosition.xz,source.xz,eye/(eye+lamp));
    float side=dot(q,vec2(-ray.y,ray.x))+grit*(.085+.0025*span);
    vec2 delta=vec2(side/(width+.004*span),dot(q,ray)/(.46+.116*span));
    float weight=1./(1.+dot(delta,delta));
    return weight*weight*(1.-smoothstep(19.,51.,span));
  }
`

export const wireStart=50,wireEnd=-188,wireStep=14

// Mirror the wire lights through the wet plane, then spread each footprint
// along the sightline. This also works when the planar reflector is off.
export const streetReflections=`
  float streak(vec2 p,vec2 light,float y,float grit){
    return wetStreak(vec3(p.x,0.,p.y),vec3(light.x,y,light.y),grit,.073);
  }
  vec3 wireReflections(vec3 p,float relief,float rough,float wet){
    float y=max(.28,cameraPosition.y);
    float hit=p.z+(p.z-cameraPosition.z)*4.4/y;
    float line=clamp((${wireStart}.-hit)/${wireStep}.,0.,${(wireStart-wireEnd)/wireStep}.);
    float row=floor(line+.5);
    float grain=surfaceDetail<.5?relief-.5:noise(p.xz*vec2(11.,83.))-.5;
    float grit=grain+(relief-.5)*2.6;
    vec3 shine=vec3(0.);
    for(int k=-1;k<=1;k++){
      float j=row+float(k);
      if(j<0.||j>${(wireStart-wireEnd)/wireStep}.||(surfaceDetail<.5&&k!=0))continue;
      // Fade the outer row before it leaves the moving three-wire window.
      float fade=surfaceDetail<.5?1.-smoothstep(.31,.5,abs(j-line)):1.-smoothstep(.71,1.5,abs(j-line));
      float z=${wireStart}.-${wireStep}.*j;
      float amber=streak(p.xz,vec2(-3.55,z-.568),4.32,grit)+streak(p.xz,vec2(3.55,z+.568),4.32,grit);
      shine+=vec3(1.82,.54,.095)*amber*fade;
      shine+=vec3(1.08,.047,.39)*fade*streak(p.xz,vec2(-2.13,z-.341),4.55,grit);
      shine+=vec3(.025,.76,1.04)*fade*streak(p.xz,vec2(2.13,z+.341),4.55,grit);
      shine+=vec3(.71,.39,.125)*fade*streak(p.xz,vec2(0.,z),4.44,grit);
    }
    return shine*(.39+.77*wet)*(1.06-.54*rough)*clamp(.76+grain+grit*.48,.11,1.42);
  }
`
