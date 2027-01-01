// The island and the market sample the same colour/height and normal/roughness
// arrays. Extra patterns are measured in metres, filtered before minification.
import {ShaderMaterial,DoubleSide} from 'three'
import {skyLighting,areaLighting} from './lightingGLSL.js'
import {surfaceFragment} from './surfaceGLSL.js'
import {streetSpill} from './islandLightMap.js'
import {K} from './islandArchitecture.js'

export function islandMaterial(uniforms){
 uniforms.islandSpill={value:streetSpill()}
 return new ShaderMaterial({
  uniforms,vertexColors:true,side:DoubleSide,
  vertexShader:`
   attribute vec3 finish;
   uniform float time;
   varying vec3 wp,norm,tint;
   varying vec2 panel;
   flat out int kind;
   void main(){
     vec4 p=vec4(position,1.);
     norm=normal;
     tint=color;
     kind=int(finish.x+.5);
     panel=finish.yz;
     if(kind==${K.valance}){
       float wind=sin(3.1*time+.91*p.x+.57*p.z);
       p.xz+=vec2(.028,.012)*wind*(1.-panel.y);
     }
     if(kind==${K.bird}){
       // The panel contains the flock centre, identical across a bird's
       // entire surface. Turn the beak into the tangent of its flight.
       float phase=panel.x*1.21+panel.y*.831;
       float a=time*(.49+.114*sin(phase))+phase;
       mat2 turn=mat2(cos(a),-sin(a),sin(a),cos(a));
       vec2 offset=p.xz-panel;
       float flap=sin(time*9.34+phase)*smoothstep(.1,.6,cos(time*1.7+phase));
       p.y+=.41*sin(2.*a)+.36*abs(offset.x)*flap+.2*offset.x;
       p.xz=panel+turn*(offset+vec2(6.1+1.6*cos(phase),0.));
       norm.xz=turn*norm.xz;
     }
     if(kind==${K.perch}){
       float a=.49*sin(time*.83+panel.x)+.17*sin(2.42*time+panel.y);
       mat2 look=mat2(cos(a),-sin(a),sin(a),cos(a));
       p.xz=panel+look*(p.xz-panel);
       norm.xz=look*norm.xz;
       p.y-=.082*pow(max(0.,cos(time*1.32+panel.x)),8.);
     }
     #ifdef USE_INSTANCING
       mat3 basis=mat3(instanceMatrix);
       vec3 scaleSq=vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));
       norm=normalize(basis*(norm/scaleSq));
       p=instanceMatrix*p;
       #ifdef USE_INSTANCING_COLOR
         tint*=instanceColor;
       #endif
     #endif
     wp=(modelMatrix*p).xyz;
     gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
   }`,
  fragmentShader:`
   ${skyLighting}
   ${areaLighting}
   ${surfaceFragment}
   ${Object.entries(K).map(([name,id])=>'const int '+name.toUpperCase()+'='+id+';').join('\n')}
   varying vec3 wp,norm,tint;
   varying vec2 panel;
   flat in int kind;
   uniform float airborne,time,rain,night,wetness,fogLevel,lampLevel,cloudCover;
   uniform vec4 beam;
   uniform sampler2D islandSpill;
   uniform vec3 mist;
   float grain(vec2 p){
     vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);
     return fract((q.x+q.y)*q.z);
   }
   float field(vec2 p){
     vec2 i=floor(p),t=fract(p);t=t*t*(3.-2.*t);
     return mix(mix(grain(i),grain(i+vec2(1,0)),t.x),mix(grain(i+vec2(0,1)),grain(i+1.),t.x),t.y);
   }
   float edge(float x){return .5-abs(fract(x)-.5);}
   float line(float x,float r,float px){return 1.-smoothstep(max(0.,r-px),r+px,abs(x));}
   int layerOf(int k){
     if(k==BRICK)return MAT_BRICK;
     if(k==ROAD||k==STRIPE)return MAT_ASPHALT;
     if(k==STUCCO||k==TILE||k==SAND)return MAT_STUCCO;
     if(k==WALK||k==STONE||k==GRASS)return MAT_CONCRETE;
     if(k==TIN||k==METAL||k==GRATE)return MAT_METAL;
     if(k==SIDING||k==WOOD||k==BLIND||k==BARK||k==DOOR)return MAT_WOOD;
     if(k==WINDOW||k==DISPLAY)return MAT_GLASS;
     return NO_LAYER;
   }
   void main(){
     vec3 geom=normalize(norm)*(gl_FrontFacing?1.:-1.);
     vec3 n=geom,v=cameraPosition-wp;
     float d=length(v),up=max(0.,n.y);
     vec3 view=v/max(.001,d);
     int layer=layerOf(kind);
     vec3 base=tint,emission=vec3(0.);
     vec3 local=wp-vec3(176.5,1.88,1043.);
     vec2 ground=local.xz;
     vec2 uv=panel;
     vec2 px=max(fwidth(uv),vec2(.0002));
     float span=max(.0001,length(fwidth(local)));
     float detail=1.-smoothstep(14.,mix(30.,56.,surfaceDetail),d);
     float wet=wetness*up;
     vec3 mapPos=local;
     if(kind==SAND||kind==GRASS)mapPos*=2.55;
     Finish f=applySurface(layer,mapPos,d,base,n);
     if(kind==STUCCO||kind==SIDING||kind==BRICK){
       float vent=.5+.5*sin((local.x+local.z)*7.34);
       float stain=field(vec2(dot(ground,vec2(1.75,1.61)),uv.x*.28));
       base*=.81+.25*stain+.023*vent;
       base*=.56+.44*smoothstep(.14,1.54,uv.x+.43*stain);
       base*=.6+.4*smoothstep(.05,1.12,uv.y);
       if(kind==BRICK){
         vec2 course=vec2(dot(ground,vec2(geom.z,-geom.x))*4.25,local.y*12.9);
         course.x+=mod(floor(course.y),2.)*.5;
         float mortar=line(min(edge(course.x),.37*edge(course.y)),.022,span*1.97);
         base=mix(base*(.84+.27*grain(floor(course))),vec3(.48,.39,.32),mortar*(1.-smoothstep(.012,.066,span)));
       }
       if(kind==SIDING){
         float t=uv.x*5.8;
         base*=1.+(1.-smoothstep(.03,.105,span))*(.075*fract(t)-.34*line(edge(t),.045,px.x*3.));
       }
       emission=base*lampLevel*vec3(.29,.102,.021)*exp(-abs(uv.x-1.84)*.96);
     }else if(kind==WINDOW||kind==DISPLAY||kind==DOOR){
       bool store=kind==DISPLAY;
       bool door=kind==DOOR;
       vec2 e=.5-abs(uv-.5);
       float pane=smoothstep(.047-px.x,.059+px.x,e.x)*smoothstep(.04-px.y,.055+px.y,e.y);
       float rail=door?.4:store?.74:.5;
       pane*=1.-line(uv.y-rail,.018,px.y);
       if(!door)pane*=1.-line(uv.x-.5,.016,px.x);
       vec3 frame=door?tint:store?vec3(.062,.076,.066):vec3(.82,.76,.62);
       frame*=.73+.27*smoothstep(.0,.043,min(e.x,e.y));
       if(door){
         pane*=smoothstep(.4,.43,uv.y)*smoothstep(.084,.12,e.x);
         if(uv.y<.37)frame*=.68+.32*smoothstep(.025,.062,min(edge(uv.x*2.),edge(uv.y*3.)));
       }
       // View-dependent reveal, drawn curtains, transom and back shelves.
       vec2 sight=vec2(dot(view.xz,vec2(-geom.z,geom.x)),view.y);
       vec2 room=uv-sight*.21/max(.41,dot(view,geom));
       float reveal=smoothstep(.01,.11,min(e.x,e.y));
       float curtain=1.-smoothstep(.14,.29,edge(room.x));
       float interior=store?.34+.47*step(.79,fract(room.y*4.)):.53+.25*curtain+.19*curtain*sin(69.*room.x);
       float warm=store?1.:door?.49:step(.083,tint.r)*.78;
       if(store)interior+=.32*step(.83,fract(room.x*7.))*step(.52,fract(room.y*4.));
       vec3 r=reflect(-view,geom);
       vec3 refl=skyDiffuse(r);
       if(surfaceDetail>.5&&d<34.)refl=mix(refl,skyRadiance(r,.19),1.-smoothstep(21.,34.,d));
       float fres=.115+.37*pow(1.-clamp(dot(view,geom),0.,1.),3.);
       base=mix(frame,vec3(.018,.045,.055)+vec3(.046,.058,.042)*interior,pane);
       emission=pane*reveal*(refl*fres+vec3(1.,.532,.208)*interior*warm*(.074+1.55*lampLevel));
       f.amount*=pane;
     }else if(kind==TILE||kind==TIN){
       vec2 t=uv*(kind==TILE?vec2(4.6,3.4):vec2(2.25,.77));
       float ridge=edge(t.x);
       float fade=1.-smoothstep(.055,.21,span);
       base*=.81+.28*grain(floor(t));
       if(kind==TILE){
         base*=1.+fade*(.16*cos(t.x*6.283)-.36*line(edge(t.y),.055,px.y*1.6));
         n=normalize(n+vec3(1.,0.,.22)*(.17*fade*sin(t.x*6.283)));
       }else{
         base*=1.+fade*(.26*line(ridge,.032,px.x)-.26*line(ridge-.061,.028,px.x)-.13*line(edge(t.y),.024,px.y));
         f.rough=mix(f.rough,.31,.56);
       }
     }else if(kind==BLIND||kind==GRATE){
       vec2 slats=kind==BLIND?uv:vec2(uv.y,uv.x);
       float row=kind==BLIND?uv.y*18.:uv.y*15.;
       float border=smoothstep(.034,.064,.5-abs(slats.x-.5))*smoothstep(.042,.061,edge(slats.y));
       base*=1.-border*(.23+.58*line(edge(row),.13,px.y*7.)*(1.-smoothstep(.015,.056,px.y)));
     }else if(kind==RESIN){
       // Sunburst above a pair of arcing pinstripes under polished resin.
       float curve=uv.y+1.37*uv.x*uv.x;
       float ink=line(curve-1.41,.018,span)+line(curve-1.48,.007,span);
       float sun=length(uv-vec2(0.,1.58));
       float fade=1.-smoothstep(.018,.065,span);
       base=mix(base,vec3(.97,.84,.63),clamp(ink*fade,0.,1.));
       base=mix(base,vec3(.95,.37,.055),(1.-smoothstep(.075,.08+span,sun))*fade);
       f.rough=.24;
     }else if(kind==CLOTH||kind==VALANCE){
       base*=.85+.18*smoothstep(.0,.19,edge(uv.x));
       float fade=1.-smoothstep(.006,.037,span);
       float fiber=sin(uv.x*175.)*sin(uv.y*116.);
       base*=1.+fade*(.054*fiber-.14*line(edge(uv.y)-.037,.006,px.y));
       if(kind==VALANCE)base=mix(base,vec3(.96,.79,.54),.67*line(uv.y-.085,.026,px.y));
       emission=base*vec3(.49,.29,.13)*lampLevel;
     }else if(kind==ROAD||kind==STRIPE){
       float patchiness=field(ground*.56);
       float grit=field(ground*4.9);
       float gutter=abs(uv.x);
       float lane=abs(gutter-1.77);
       float tracks=line(lane-.72,.192,.32);
       base*=.74+.38*patchiness+.14*grit-.136*tracks;
       if(detail>0.){
         float fines=grain(floor(ground*112.));
         base*=1.+(fines-.5)*.39*(1.-smoothstep(.007,.047,span));
         if(kind==STRIPE)base*=.6+.38*smoothstep(.1,.55,grit+fines*.17);
         else base*=1.-.21*smoothstep(2.84,3.56,gutter);
       }
       wet=max(wet,.135*lampLevel)*(.19+.81*smoothstep(.26,.77,patchiness*.65+grit*.35+.13*wetness));
     }else if(kind==WALK||kind==STONE){
       vec2 q=uv*(kind==WALK?vec2(3.05,4.68):vec2(.0,1.26));
       if(kind==WALK)q.x+=.5*mod(floor(q.y),2.);
       float joint=kind==WALK?min(edge(q.x),edge(q.y)):edge(q.y);
       float seam=line(joint,.026,span*1.1);
       if(kind==WALK||kind==STONE&&span<.19)base*=.84+.215*grain(floor(q))-.38*seam*(1.-smoothstep(.021,.124,span));
       if(kind==WALK)base*=.85+.15*smoothstep(.0,.6,abs(uv.x)-3.66);
     }else if(kind==GRASS||kind==SAND){
       float low=field(ground*.49),tuft=field(ground*4.9);
       float grit=(grain(floor(ground*87.))-.5)*(1.-smoothstep(.013,.074,span));
       if(kind==GRASS){
         base*=mix(vec3(.37,.54,.49),vec3(1.12,1.04,.82),low);
         base*=.68+.61*tuft+.63*grit;
       }else{
         wet=max(wet,1.-smoothstep(.22,1.,wp.y+.22*tuft));
         float ridge=sin(31.*length(ground)+tuft*1.4+low*7.);
         base*=.86+.154*low+.11*tuft+.32*grit+.062*ridge*detail-.23*wet;
       }
     }else if(kind==LEAF){
       base*=.75+.29*uv.x+.1*sin(uv.y*28.)*detail;
     }else if(kind==BARK){
       base*=.94-.32*line(edge(local.y*7.),.089,span*2.)*(1.-smoothstep(.026,.13,span));
     }
     dampen(f,wet,base);
     float visibility=keyVisibility(wp,geom);
     vec3 light=vec3(.077,.099,.202)+skyDiffuse(n)*.43;
     light=mix(light,light*vec3(.61,1.17,1.02)+vec3(0.,.025,.018),night);
     light+=vec3(.34,.335,.325)*(1.-night)*(1.-.32*cloudCover);
     light+=max(dot(n,keyDirection),0.)*visibility*keyTint*(.87-.34*night);
     if(kind==LEAF)light+=max(dot(-n,keyDirection),0.)*visibility*keyTint*.56;
     if(d<18.)light+=nearbyLight(wp,n,false)*(1.-smoothstep(10.,18.,d));
     if(lampLevel>.025&&kind!=LEAF){
       float pool=0.;
       if(wp.z>801.){
         pool=textureLod(islandSpill,ground/512.+.5,0.).r*(1.-smoothstep(1.3,5.8,local.y));
       }else if(wp.z>110.&&(wp.z<403.||wp.z>483.)){
         vec2 offset=vec2(abs(local.x)-4.2,mod(wp.z-83.,24.)-12.);
         pool=.81/(1.+dot(offset,offset)*.043);
       }
       light+=vec3(1.34,.69,.26)*pool*lampLevel*(.42+.58*up);
     }
     vec2 ray=wp.xz-beam.xy;
     float along=dot(ray,beam.zw),side=abs(dot(ray,vec2(-beam.w,beam.z)));
     float cone=smoothstep(.15,1.8,along)*(1.-smoothstep(6.,17.,along));
     light+=vec3(1.28,1.18,.92)*cone*(1.-smoothstep(.65,1.9+max(0.,along)*.22,side));
     vec3 col=base*light+emission;
     col+=keyTint*visibility*surfaceSpec(f,n,view,keyDirection,layer);
     if(wet>.04&&d<40.){
       vec3 r=reflect(-view,n);
       vec3 reflected=skyDiffuse(r);
       if(surfaceDetail>.5)reflected=skyRadiance(r,.31);
       col+=reflected*wet*(.036+.18*pow(1.-clamp(dot(n,view),0.,1.),4.));
       if(lampLevel>.02)for(int i=0;i<2;i++){
         vec3 toLamp=lampPos[i].xyz-wp;
         vec3 H=normalize(view+normalize(toLamp));
         col+=lampRGB[i]*wet*pow(max(0.,dot(n,H)),29.)/(2.+dot(toLamp,toLamp));
       }
     }
     float fog=heightFog(wp.y,d*d*(mix(.000105,.00021,rain)+.0015*fogLevel),airborne);
     gl_FragColor=vec4(mix(col,mix(mist,vec3(.023,.097,.132),.54*night*(1.-fogLevel)),fog),1.);
   }`
 })
}
