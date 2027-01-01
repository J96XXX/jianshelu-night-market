import * as T from 'three'
import {MAT} from '../../surfaceMaps.js'

// Only the street copy owns this channel. The pane batch also contains
// tubes and shop glazing. Require two triangles of an upright rectangle.
function windows(g){
 const {position:p}=g.attributes,idx=g.index.array,{start,count}=g.drawRange
 const end=Math.min(idx.length,start+count)
 let a
 for(let i=start;i+5<end;i+=3){
   const l=idx[i],r=idx[i+1],t=idx[i+2],u=idx[i+5],y=p.getY(l)
   if(y<3||l!==idx[i+3]||t!==idx[i+4]||y!==p.getY(r)||p.getY(t)!==p.getY(u))continue
   const x=p.getX(l),z=p.getZ(l),h=p.getY(t)-y
   if(h<.65||x!==p.getX(u)||z!==p.getZ(u)||p.getX(r)!==p.getX(t)||p.getZ(r)!==p.getZ(t))continue
   const w=Math.hypot(x-p.getX(r),z-p.getZ(r))
   if(w<.32||w>4||h>4)continue
   // Low bits carry the corner, high bits the aspect and a stable room seed.
   a??=new Uint8Array(2*p.count)
   const ratio=2*Math.min(127,Math.round(16*h/w))
   const key=Math.round(131*(x+p.getX(r))+73*(z+p.getZ(r))+109*y)
   const id=2+2*((Math.imul(key,0x9e3779b1)>>>16)%127)
   a[2*l]=a[2*u]=ratio;a[2*r]=a[2*t]=ratio+1
   a[2*l+1]=a[2*r+1]=id;a[2*t+1]=a[2*u+1]=id+1
   i+=3
 }
 if(a)return g.setAttribute('paneChart',new T.BufferAttribute(a,2))
}

const weather=/* glsl */`
uniform float cDetail,cWet,cNight;
uniform vec3 cSun,cAir;
`
// Trace in units of window height. The frame stays at the glass, the
// blinds are just behind it and the view terminates at the first wall.
const rooms=/* glsl */`
void flightCoat(vec3 p,vec3 n){
 vec2 uv=bay.xy-.5;
 vec2 px=fwidth(uv);
 if(bay.w<.5)return;
 float id=bay.w/128.,ratio=bay.z/16.;
 float span=max(px.x,px.y);
 float coverage=1.-smoothstep(.15,.64,span);
 vec3 v=cameraPosition-p;
 v*=inversesqrt(max(dot(v,v),.0001));
 float front=clamp(dot(v,n),0.,1.),rim=1.-front;
 vec3 r=reflect(-v,n);
 float horizon=smoothstep(-.22,.32,r.y);
 vec3 sky=mix(vec3(.036,.054,.085),cAir,horizon);
 float lamp=smoothstep(.42,.51,id)*(.54+.43*id);
 vec3 bulb=mix(vec3(1.32,.72,.31),vec3(.59,.82,1.),step(.81,id));
 float light=.43;
 if(cDetail>.5&&coverage>0.){
   vec2 ray=-vec2(dot(v.xz,vec2(n.z,-n.x))*ratio,v.y)/max(.22,front);
   vec2 hit=(.5-sign(ray)*uv)/max(abs(ray),vec2(.001));
   float depth=min(.34,min(hit.x,hit.y));
   vec2 wall=uv+depth*ray;
   float back=smoothstep(.26,.34,depth);
   vec2 d=wall-vec2(0.,.19);
   float pool=1./(1.+8.*dot(d,d));
   float room=.26+.28*back+.36*pool+.19*wall.y;
   vec2 curtain=uv+ray*min(depth,.064);
   float fold=.56+.14*cos(40.*curtain.x+id*6.)*(1.-smoothstep(.02,.11,span));
   room*=mix(1.,fold,smoothstep(.18,.34,abs(curtain.x)+.1*id));
   float blind=smoothstep(.01,.06,curtain.y-.41+fract(id*7.)*.59);
   room*=1.-.61*blind;
   light=mix(light,room,coverage);
   float glint=dot(r,cSun);
   sky+=keyTint*pow(clamp(glint,0.,1.),54.)*coverage;
 }
 vec3 glow=mix(bulb*lamp,vec3(.47,.34,.24),smoothstep(.55,1.4,span));
 vec3 c=gl_FragColor.rgb*(.52+.64*light)+glow*light*cNight;
 float fresnel=.11+.56*rim*rim+.09*cWet;
 c=mix(c,sky,fresnel);
 vec2 edge=.5-abs(uv);
 float frame=min(edge.x/ratio,edge.y);
 if(cDetail>.5)frame=min(frame,abs(uv.y-.21)*1.7);
 float aa=max(.003,.5*max(px.x/ratio,px.y));
 float sash=(1.-smoothstep(.016-aa,.016+aa,frame))*min(1.,.032/aa);
 gl_FragColor.rgb=mix(c,vec3(.054,.07,.081)+.12*cAir,sash*coverage);
}
`

// The source finishes already contain their own scans, panels, signs, lamps,
// weather and parcel colours. Keep them, then grade only tagged upper surfaces.
const coat=/* glsl */`
uniform mat4 modelMatrix;
vec3 coatEye(vec3 p){
 vec3 eye=cameraPosition-modelMatrix[3].xyz-p;
 return eye*inversesqrt(max(.0001,dot(eye,eye)));
}
void flightCoat(vec3 p,vec3 axis){
 vec3 c=gl_FragColor.rgb;
 float scale=max(.001,length(fwidth(p)));
 float reach=1.-smoothstep(.08,.55,scale);
 float up=abs(axis.y);
 float u=abs(axis.x)>abs(axis.z)?p.z:p.x;
 if(vLayer==MAT_ROOF&&axis.y>.6){
   vec3 n=axis*inversesqrt(max(.001,dot(axis,axis)));
   vec3 v=coatEye(p);
   vec2 tangent=vec2(axis.z,-axis.x);
   tangent=up>.995?vec2(1.,0.):tangent*inversesqrt(max(.001,dot(tangent,tangent)));
   float run=dot(tangent,p.xz);
   float fall=dot(vec2(-tangent.y,tangent.x),p.xz)/n.y;
   float film=.52,gloss=.29;
   #ifdef C_QUAY
   if(part< -4.5){
     float kiln=fract(floor(run/.9)*.38197);
     c*=1.+(.19*kiln-.095)*reach;
     film=.23;
     gloss=.06;
   }else
   #endif
   {
     bool flatTop=up>.995;
     vec2 size=flatTop?vec2(1.2,2.4):vec2(5./3.4,4.);
     vec2 q=vec2(flatTop?run:run-.5/3.4,fall)/size;
     q.y+=.5*mod(floor(q.x),2.);
     float sheet=fract(dot(floor(q),vec2(.379,.713)));
     vec2 edge=abs(fract(q+.5)-.5)*size;
     float seam=min(edge.x,edge.y);
     float aa=min(.18,scale*.36);
     float joint=1.-smoothstep(.009,.032+aa,seam);
     float lip=1.-smoothstep(.005,.021+aa,abs(seam-.048));
     float fine=1.-smoothstep(.025,.22,scale);
     c*=1.+(.17*sheet-.085)*reach+(.19*lip-.44*joint)*fine;
     if(!flatTop){film=.61;gloss=.53;}
     if(cDetail>.5&&reach>0.){
       if(flatTop){
         float basin=sin(run*2.1+fall*.6)+sin(fall*3.1-run*.71);
         film+=reach*(.34*smoothstep(-.25,1.,basin+.57*sheet)-.19);
       }else{
         float bolt=length(vec2(abs(fract(run*3.4)-.5)/3.4,edge.y-.092));
         c+=cAir*.31*(1.-smoothstep(.009,.024+aa,bolt))*fine;
       }
     }
   }
   float wet=film*cWet;
   float rim=1.-clamp(dot(n,v),0.,1.);
   c*=1.-.15*wet;
   c+=cAir*(.012+.092*wet+(.09+wet*.36)*rim*rim);
   if(cDetail>.5&&reach>0.){
     vec3 halfRay=v+cSun;
     float glint=dot(n,halfRay)*inversesqrt(max(.0001,dot(halfRay,halfRay)));
     float spec=pow(clamp(glint,0.,1.),19.+67.*(gloss+wet));
     c+=keyTint*(gloss+wet)*spec*reach*max(0.,dot(n,cSun))*(.58-.42*cNight);
   }
 }else if(up<.3&&(vLayer==MAT_STUCCO||vLayer==MAT_BRICK)&&p.y>4.4){
   float floorLine=abs(fract((p.y-.52)/3.04+.5)-.5);
   float band=1.-smoothstep(.018,.057,floorLine);
   c*=1.-.25*band*reach;
   c+=vec3(.061,.052,.042)*(1.-cNight)*reach*(1.-smoothstep(.008,.03,abs(floorLine-.06)));
 }
 #ifdef C_QUAY
   if(vLayer==MAT_GLASS&&up<.3&&p.y>3.&&abs(part+1.)>.5){
     float rim=1.-clamp(abs(dot(axis,coatEye(p))),0.,1.);
     c+=cAir*(.045+(.16+.12*cWet)*rim*rim);
   }
   if(p.z>0.&&p.y<1.4&&up<.48){
     float tide=1.-smoothstep(.09,.77,p.y);
     float chalk=1.-smoothstep(.026,.125,abs(p.y-.49));
     c=c*(1.-.32*tide)+vec3(.061,.071,.062)*chalk*(1.-.65*cNight);
   }
   if(vLayer==MAT_METAL&&cDetail>.5&&p.y<9.){
     // Rolled edges and oxidation on existing freight panels and piles.
     float streak=fract(floor(u*6.2)*.371);
     float scaleLine=abs(fract(p.y*.91+.06*streak)-.5);
     float rust=smoothstep(.52,.94,streak)*(1.-smoothstep(.015,.17,scaleLine));
     c=mix(c,vec3(.25,.082,.026)*(1.-.77*cNight),.53*rust*reach);
     c+=cAir*.076*reach*(1.-smoothstep(.009,.039,scaleLine));
   }
   if(vLayer==MAT_WOOD&&p.z>0.&&p.z<26.3&&up>.9){
     float edge=abs(p.x-(p.x< -10.?-22.:p.x<15.?2.:28.));
     c*=1.-.34*smoothstep(1.39,1.7,edge);
     c+=vec3(.23,.17,.092)*(1.-smoothstep(.015,.071,abs(edge-1.58)))*(1.-.64*cNight);
   }
 #endif
 gl_FragColor.rgb=max(vec3(0.),c);
}
`

// A private shader instance per distinct city material, with shallow uniform
// bindings. In particular ShaderMaterial.clone() would clone texture objects.
export function cityFinishes(env,owned){
 const cache=new Map(),direction=new T.Vector2(0,1)
 function apply(mesh,port){
   const src=mesh.material
   if(!src?.isShaderMaterial||!mesh.geometry.hasAttribute('surfaceId'))return
   let fs=src.fragmentShader,vs=src.vertexShader
   const main=/\bvoid\s+main\s*\(\s*\)/
   const inputs=port?/varying vec3 vColor,\s*pos,\s*norm;/:/varying vec3 wp,\s*wn,\s*albedo;/
   if(!fs.includes('flat in int vLayer;')||!inputs.test(fs)||!main.test(fs)||
     !fs.includes('keyTint')||port&&!fs.includes('varying float part;'))return
   const pane=!port&&src.defines.PANE_SURFACE
   const curtains=/#ifdef PANE_SURFACE\b([^#]+)#endif/
   if(pane){
     if(!mesh.geometry.index||!curtains.test(fs)||!main.test(vs)||!windows(mesh.geometry))return
   }
   if(!cache.has(src)){
     const uniforms={...src.uniforms,cAir:env.haze,cSun:env.sun,cDetail:env.detail,cNight:env.night,cWet:env.rain}
     if(port)uniforms.beaconDir={value:direction}
     if(pane){
       const link='varying vec4 bay;\n'
       vs=link+'attribute vec2 paneChart;\n'+vs.replace(main,'void paneVertex()')+
         '\nvoid main(){paneVertex();bay=vec4(mod(paneChart,2.),floor(paneChart*.5));}'
       // Keep original shading on uncharted faces without lighting a room twice.
       fs=link+fs.replace(curtains,'if(bay.w<.5){$1}')
     }
     const mat=new T.ShaderMaterial({
       uniforms,defines:{...src.defines,...(port?{C_QUAY:1}:{})},
       vertexShader:vs,
       fragmentShader:fs.replace(main,'void originalCity()')+weather+
         (pane?rooms:coat)+'\nvoid main(){ originalCity(); flightCoat('+(port?'pos,norm':'wp,wn')+'); }',
       side:src.side,transparent:src.transparent,depthWrite:src.depthWrite,depthTest:src.depthTest,
       forceSinglePass:src.forceSinglePass
     })
     mat.name=port?'QuayCoating':'StreetCoating'
     owned.add(mat)
     cache.set(src,mat)
   }
   mesh.material=cache.get(src)
 }
 return {apply,turn(t){
   direction.set(Math.sin(.55*t),Math.cos(.55*t))
 }}
}

// Keep only long open roof edges. Position keys join split normals across
// triangles, so neither a diagonal nor a ridge shared by two pans gets a lip.
export function roofEdges(g,port,draw){
 const {position:p,surfaceId:type}=g.attributes
 if(!type||!g.index)return
 const edges=new Map(),idx=g.index.array
 function key(i){
   return Math.round(p.getX(i)*100)+','+Math.round(p.getY(i)*100)+','+Math.round(p.getZ(i)*100)
 }
 function record(a,b){
   const dx=p.getX(a)-p.getX(b),dz=p.getZ(a)-p.getZ(b)
   if(dx*dx+dz*dz<5.76||Math.abs(p.getY(a)-p.getY(b))>.08)return
   const x=key(a),y=key(b),k=x<y?x+'|'+y:y+'|'+x
   edges.set(k,edges.has(k)?null:[a,b])
 }
 const end=Math.min(idx.length,g.drawRange.start+g.drawRange.count)
 for(let i=g.drawRange.start;i<end;i+=3){
   const a=idx[i],b=idx[i+1],c=idx[i+2]
   if(type.getX(a)!==MAT.roof||p.getY(a)<4.5||port&&p.getZ(a)<-32)continue
   record(a,b);record(b,c);record(c,a)
 }
 for(const pair of edges.values())if(pair){
   const [a,b]=pair
   draw(p.getX(a),p.getY(a),p.getZ(a),p.getX(b),p.getY(b),p.getZ(b))
 }
}
