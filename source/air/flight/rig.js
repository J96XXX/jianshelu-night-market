import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// 海隼 07. The graphite frame remains visible at every joint. A section
// has its own pivot but bakes all its armour, fasteners and trim in one draw.
const porcelain=0xdde6ed,silver=0x869bb1,carbon=0x101626,steel=0x293650,
 gold=0xff7a18,bronze=0xa94818,titanium=0x506580,glass=0x10334d,
 teal=0x36efff,hot=0xff9c31
const alloyVertex=`
attribute vec3 coat;
attribute float emission;
varying vec3 pigment,at,n,grainAxis;
varying float glow;
void main(){
 pigment=coat;glow=emission;
 vec4 p=modelMatrix*vec4(position,1.);
 n=normalize(mat3(modelMatrix)*normal);
 grainAxis=normalize(mat3(modelMatrix)*vec3(6.1,7.7,5.3));
 at=p.xyz;
 gl_Position=projectionMatrix*viewMatrix*p;
}`
const alloyFragment=`
uniform vec3 sun;
uniform float time,night,power,rain,detail;
varying vec3 pigment,at,n,grainAxis;
varying float glow;
// Apply once in linear space, including on imported native samples.
#define SURFACE_GLINT brushGlint()
vec3 brushGlint(){
 if(detail<.5||glow>0.)return vec3(0.);
 vec3 N=normalize(n),L=normalize(sun),R=reflect(normalize(at-cameraPosition),N);
 float t=dot(cross(N,grainAxis),R-L);
 float lobe=pow(clamp(dot(R,L)-1.3*t*t,0.,1.),18.);
 return mix(vec3(.16,.115,.074),vec3(.05,.09,.16),night)*lobe*max(0.,dot(N,L));
}
void main(){
 vec3 normalW=normalize(n);
 vec3 v=normalize(cameraPosition-at);
 vec3 r=reflect(-v,normalW);
 float rim=pow(max(0.,1.-abs(dot(normalW,v))),3.);
 vec3 keyDir=normalize(sun);
 float key=max(0.,dot(normalW,keyDir));
 vec3 keyColor=mix(vec3(1.,.71,.46),vec3(.36,.58,1.),night);
 float skydome=smoothstep(-.35,.82,normalW.y);
 float cool=key;
 vec3 light=mix(vec3(.26,.38,.6),vec3(.53,.65,.82),skydome);
 light+=keyColor*key*(.84+.14*cool)+vec3(.21,.74,1.)*cool*(.7+.3*night);
 float satin=smoothstep(.15,.7,pigment.b);
 vec3 col=pigment*light*(1.-night*.17);
 vec3 cell=fract(at*vec3(1.83,2.37,1.61));
 vec3 edge=min(cell,1.-cell);
 float seam=min(min(edge.x,edge.y),edge.z);
 float panelLine=1.-smoothstep(.014,.052,seam);
 float brush=.972+.028*sin(dot(at,vec3(6.1,7.7,5.3)));
 col*=brush*(1.-panelLine*detail*(.2+.16*(1.-satin)));
 float strip=pow(max(dot(r,normalize(vec3(-.25,.83,-.42))),0.),26.);
 col+=vec3(.7,.82,1.)*(.44*strip+.19*pow(max(r.y,0.),8.))*(1.-satin*.53);
 col+=vec3(.041,.21,.31)*pow(max(0.,1.-abs(r.y)),13.)*(1.-satin);
 col+=rim*vec3(.22,.61,.89)*(.17+cool);
 float wetSpec=pow(max(dot(r,keyDir),0.),mix(18.,42.,satin));
 col+=mix(vec3(.16,.28,.46),vec3(.55,.72,1.),night)*wetSpec*rain*(.08+.14*(1.-satin));
 col+=pigment*glow*(.91+.1*sin(time*6.)+.38*power);
 gl_FragColor=vec4(col+SURFACE_GLINT,1.);
}`

// An eight-sided loft with independent shoulder, hip and edge bevels.
// Tilted faces catch thin highlights even in the low sample tier.
function cuirass(w,h,d,taper,shift){
 const v=[],index=[],k=Math.min(h*.17,w*.11,d*.14)
 for(const [j,y,s] of [[0,-h/2,.81],[1,-h/2+k,1],[2,h/2-k,1],[3,h/2,.83]]){
   const l=(y/h+.5),x=w*.5*s*T.MathUtils.lerp(taper,1,l),z=d*.5*s
   const cut=Math.min(x,z)*.43
   for(const [a,b] of [[-x+cut,z],[x-cut,z],[x,z-cut],[x,-z+cut],[x-cut,-z],[-x+cut,-z],[-x,-z+cut],[-x,z-cut]]){
     v.push(a+shift*(l-.5),y,b)
   }
   for(let i=0;i<8&&j;i++){
     const a=8*(j-1)+i,b=8*(j-1)+(i+1)%8
     index.push(a,b,a+8,b,b+8,a+8)
   }
 }
 for(let i=1;i<7;i++)index.push(0,i+1,i,24,24+i,25+i)
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(v,3))
 g.setIndex(index)
 return g.toNonIndexed()
}
function section(parent,mat,x=0,y=0,z=0){
 const pivot=new T.Group(),parts=[],skins=new Map()
 parent.add(pivot);pivot.position.set(x,y,z)
 function piece(g,c,a,b,d,rx=0,ry=0,rz=0,e=0){
   if(g.index)g=g.toNonIndexed()
   g.deleteAttribute('uv')
   g.rotateZ(rz);g.rotateY(ry);g.rotateX(rx);g.translate(a,b,d)
   g.computeVertexNormals()
   const n=g.attributes.position.count,rgb=new T.Color(c),colors=new Float32Array(n*3)
   for(let i=0;i<n;i++)rgb.toArray(colors,i*3)
   g.setAttribute('coat',new T.BufferAttribute(colors,3))
   g.setAttribute('emission',new T.BufferAttribute(new Float32Array(n).fill(e),1))
   parts.push(g)
 }
 const plate=(c,x,y,z,w,h,d,t=.8,rx=0,ry=0,rz=0,shift=0,e=0)=>
    piece(cuirass(w,h,d,t,shift),c,x,y,z,rx,ry,rz,e)
 const spool=(c,x,y,z,a,b,h,rx=0,e=0,rz=0)=>piece(new T.CylinderGeometry(a,b,h,12),c,x,y,z,rx,0,rz,e)
 const slit=(x,y,z,w,h,d,c=teal,rz=0)=>plate(c,x,y,z,w,h,d,1,0,0,rz,0,2.85)
 // Batch thin stamped surfaces by alloy before merging the moving section.
 function quad(c,a,b,d,f){
   if(!skins.has(c))skins.set(c,[])
   skins.get(c).push(...a,...b,...d,...a,...d,...f)
 }
 function finish(){
   for(const [c,v] of skins){
     const g=new T.BufferGeometry()
     g.setAttribute('position',new T.Float32BufferAttribute(v,3))
     piece(g,c,0,0,0)
   }
   pivot.add(new T.Mesh(mergeGeometries(parts),mat))
   parts.length=0
   return pivot
 }
 return {pivot,plate,spool,piece,slit,quad,finish}
}

function pilot(body){
 const {plate,spool,piece,slit}=body
 plate(carbon,0,.59,.095,.75,.36,.73)
 // Raised collar, pressure helmet, smoked wraparound visor and comms.
 spool(titanium,0,.78,.09,.27,.3,.16)
 piece(new T.IcosahedronGeometry(.338,2).scale(.92,1.1,1),porcelain,0,1.093,.112)
 plate(glass,0,1.119,.338,.61,.255,.283,.8,-.09)
 slit(0,1.16,.483,.42,.029,.025)
 plate(steel,0,.962,.39,.24,.19,.14,.72)
 plate(gold,0,1.363,.112,.094,.135,.391)
 for(const s of [-1,1]){
   spool(steel,s*.29,1.06,.08,.125,.126,.084,0,0,Math.PI/2)
   spool(gold,s*.34,1.06,.08,.092,.092,.04,0,0,Math.PI/2)
   plate(titanium,s*.222,1.043,-.12,.092,.45,.108,.71,0,0,-s*.18)
   plate(silver,s*.265,1.351,-.13,.036,.35,.05,1,0,0,-s*.18)
 }
 slit(0,1.08,-.218,.27,.055,.044)
}
function fuselage(node,mat){
 const o=section(node,mat),{plate,spool,slit,quad}=o
 plate(carbon,0,.18,0,1.13,1.08,.83,.64)
 plate(steel,0,-.43,0,.88,.41,.61)
 plate(porcelain,0,.42,.32,1.27,.66,.566,.59,-.11)
 plate(gold,0,.31,.608,.286,.56,.132,.28,-.12)
 plate(titanium,0,.26,-.39,.61,1.04,.23,.78)
 plate(carbon,0,.3,-.543,.46,.67,.17,1)
 slit(0,.54,-.64,.335,.039,.035,hot)
 for(let j=0;j<2;j++)slit(0,.09-j*.068,-.64,.31-.06*j,.032,.035)
 // Stencilled 07 on the dorsal access cover. From aft, right is -X.
 const mark=(x,y)=>[-.024*(x+.14*(y-5)),.184+.024*y,-.632]
 const zero=(r,h,b)=>[[-r,b-h],[b-r,-h],[r-b,-h],[r,b-h],
   [r,h-b],[r-b,h],[b-r,h],[-r,h-b]].map(([x,y])=>mark(x-3.5,y+5))
 const rim=zero(3,5,1.3),hole=zero(1.32,3.32,.46)
 for(let i=0;i<8;i++){
   const j=(i+1)%8
   quad(porcelain,rim[i],rim[j],hole[j],hole[i])
 }
 quad(porcelain,mark(.7,8.3),mark(6.5,8.3),mark(6.5,10),mark(.7,10))
 quad(porcelain,mark(1,0),mark(3,0),mark(6.5,8.3),mark(4.5,8.3))
 for(const s of [-1,1]){
   plate(porcelain,.438*s,.347,-.35,.39,.854,.436,.55,-.11,0,-s*.16)
   plate(gold,s*.445,.506,-.606,.18,.35,.085,.84,0,0,-s*.16)
   plate(steel,s*.41,-.276,-.236,.43,.49,.549,.88,.18,0,s*.23)
   plate(porcelain,s*.509,-.473,-.29,.264,.4,.494,1.39,.19,0,s*.18)
   spool(carbon,s*.694,.52,0,.239,.251,.32,0,0,Math.PI/2)
 }
 pilot(o)
 return o.finish()
}
function wing(parent,mat,s){
 const {plate,slit,spool,quad,finish}=section(parent,mat,s*.92,.64,-.24)
 spool(steel,0,0,0,.239,.2,.413,Math.PI/2)
 // A pair of articulated swept foils with exposed spars and slotted tips.
 const rake=new T.Euler(.078,s*.421,0),deck=new T.Vector3(s*1.264,.145,-.45)
 plate(carbon,s*1.16,.05,-.38,2.75,.18,.62,.95,.04,s*.37)
 plate(porcelain,deck.x,deck.y,deck.z,2.61,.151,.69,.98,rake.x,rake.y)
 plate(titanium,s*1.51,.026,-.78,2.18,.135,.28,.84,0,s*.33)
 plate(gold,s*2.423,.139,-.989,.341,.173,.63,.94,.08,s*.42)
 plate(steel,s*2.633,.17,-1.08,.153,.21,.606,1,0,s*.42)
 // Wrap the port/starboard lights around the tips for folded flight.
 plate(s===1?teal:hot,s*2.515,.17,-1.345,.174,.219,.084,1,0,s*.42,0,0,1.8)
 // Work in the plane of the bevelled skin so the louvers cannot sink
 // into the swept wing. Reverse winding on the opposite shoulder.
 const p=(u,y,z)=>new T.Vector3(s*u,y,z).applyEuler(rake).add(deck).toArray()
 const face=(color,a,b,c,d)=>s>0?quad(color,a,b,c,d):quad(color,d,c,b,a)
 function band(color,x,w,z0,z1,offset,h=.08,tip=h){
   const a=p(x,h,z0),b=p(x+offset,h,z1),c=p(x+offset+w,tip,z1),d=p(x+w,tip,z0)
   face(color,a,b,c,d)
   return [a,b,c,d]
 }
 band(carbon,-.34,.7,-.218,.218,.08)
 for(let i=0;i<4;i++){
   const x=-.307+i*.162
   const [a,b,c,d]=band(titanium,x,.089,-.18,.18,.066,.078,.12)
   band(silver,x+.089,.031,-.18,.18,.066,.12,.116)
   const [e,f,g,h]=band(steel,x+.12,.016,-.18,.18,.066,.116,.078)
   face(steel,a,d,e,h)
   face(steel,b,g,f,c)
 }
 for(const [color,x,w] of [[gold,.52,.13],[carbon,.705,.054]]){
   band(color,x,w,-.254,0,.165)
   band(color,x+.165,w,0,.254,-.165)
 }
 for(let i=0;i<2;i++){
   const x=s*(.65+i*.58)
   plate(steel,x,-.08,-.587-i*.24,.28,.333,1.37,.72)
   plate(silver,x,-.04,-.933-i*.235,.19,.22,.84)
   slit(x,-.048,-1.357-i*.235,.117,.083,.045)
 }
 plate(porcelain,s*.79,-.07,-.74,1.72,.129,.48,.91,.18,s*.63,s*-.23)
 return finish()
}
function arm(parent,mat,s){
 const o=section(parent,mat,s*.89,.519,.12),{plate,spool,slit}=o
 plate(carbon,0,-.31,0,.344,.82,.424)
 plate(porcelain,s*.081,.046,.036,.706,.584,.78,.7,.11,0,-s*.26)
 plate(gold,s*.092,.192,-.03,.715,.186,.82,.95,.11,0,-s*.26)
 plate(steel,s*.11,-.006,-.338,.466,.26,.145,.69,0,0,-s*.23)
 slit(s*.11,.019,-.414,.296,.049,.036,teal,-s*.23)
 spool(titanium,0,-.578,0,.212,.207,.451,0,0,Math.PI/2)
 plate(steel,0,-.972,.14,.478,.7,.53,.68,-.24)
 plate(porcelain,s*.125,-.908,.12,.353,.653,.56,.51,-.23,0,s*.18)
 plate(gold,s*.064,-1.2,.19,.393,.131,.381,1,-.24)
 plate(carbon,0,-1.396,.266,.321,.305,.342,.91)
 for(let i=0;i<3;i++)plate(titanium,s*.117,-1.377,.172+i*.1,.151,.198,.077)
 // Twin pulse emitters. Their tips move with the articulated forearms.
 spool(steel,s*.19,-1.23,.49,.148,.172,.68,Math.PI/2)
 spool(gold,s*.19,-1.23,.78,.158,.158,.088,Math.PI/2)
 // A dark aperture with a luminous inner core and two cooling bands.
 for(const z of [.48,.607])spool(titanium,s*.19,-1.23,z,.176,.176,.033,Math.PI/2)
 spool(carbon,s*.19,-1.23,.825,.123,.123,.052,Math.PI/2)
 spool(teal,s*.19,-1.23,.854,.089,.089,.024,Math.PI/2,3)
 return o.finish()
}
// With MSAA a covered sample can have its pixel centre outside the thin
// exhaust triangle. Extrapolated negative UVs made the fractional power
// undefined, contaminating even the coarse bloom mips of the HDR target.
const flareVert=`centroid varying vec2 st;void main(){
 st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
const flareFrag=`centroid varying vec2 st;uniform float time,power;
 void main(){
  float y=clamp(st.y,0.,1.);
  float pulse=.84+.16*sin(y*23.-time*33.);
  float knot=pow(max(0.,cos(y*21.+time*1.3)),6.);
  vec3 core=mix(vec3(.09,.28,1.),vec3(.12,1.54,2.25),y);
  gl_FragColor=vec4(core,pow(y,1.75)*pulse*(.5+.7*knot+power*.47));
 }`
// A recessed annulus and a white pilot inside twelve folded nozzle petals.
// Index the throat to the same twelve facets as the collar and plume.
function nozzle({spool,quad},k){
 spool(carbon,0,-.387,0,k*.986,k*1.18,.324)
 spool(bronze,0,-.44,0,k*1.22,k*1.28,.096)
 spool(steel,0,-.59,0,k*1.24,k*1.04,.232)
 spool(teal,0,-.699,0,k*.91,k*.91,.034,0,3.6)
 spool(carbon,0,-.717,0,k*.72,k*.66,.026)
 spool(0xebffff,0,-.734,0,k*.41,k*.46,.036,0,5.2)
 for(let i=0;i<12;i++){
   const edge=(y,r,w)=>[-w,w].map(t=>{
     const a=(i+.5+t)*Math.PI/6
     return [k*r*Math.sin(a),y,k*r*Math.cos(a)]
   })
   const [a,b]=edge(-.47,1.25,.44),[c,d]=edge(-.55,1.35,.43)
   const [e,f]=edge(-.736,1.12,.38),[g,h]=edge(-.752,.99,.37)
   const [j,l]=edge(-.69,.94,.37),[u,v]=edge(-.52,1.07,.43)
   quad(silver,a,c,d,b)
   quad(titanium,c,e,f,d)
   quad(silver,e,g,h,f)
   quad(carbon,g,j,l,h)
   quad(steel,c,j,g,e)
   quad(steel,d,f,h,l)
   quad(steel,a,u,j,c)
   quad(steel,b,d,l,v)
 }
}
function engine(parent,mat,fx,s,boot){
 const o=section(parent,mat,boot?0:s*.67,boot?-.98:.384,boot?-.092:-.886)
 const {plate,spool,slit}=o,k=boot?.174:.279
 plate(steel,0,.12,0,k*2.36,1.06,k*2.47,.82)
 plate(porcelain,0,.25,-.032,k*2.43,.812,k*2.563,.75,-.065)
 plate(gold,0,.46,-.051,k*2.49,.139,k*2.567,.96,-.065)
 plate(titanium,0,-.178,0,k*2.66,.315,k*2.58,.71)
 nozzle(o,k)
 if(!boot){
   plate(steel,s*.28,.318,.025,.128,1.423,.54,.72,.084,0,-s*.062)
   slit(s*.287,.625,-.2,.08,.557,.067)
 }
 const pivot=o.finish()
 const plume=new T.Mesh(new T.CylinderGeometry(k*.83,.012,1,12,1,true).translate(0,-.5,0),fx.jet)
 plume.position.y=-.73
 const light=new T.Sprite(fx.halo)
 light.position.y=-.931
 light.scale.setScalar(k*6.32)
 pivot.add(plume,light)
 return {pivot,plume,light}
}
function leg(parent,mat,fx,s){
 const thigh=section(parent,mat,s*.309,-.532,.04)
 thigh.plate(steel,0,-.28,0,.41,.69,.459)
 thigh.plate(silver,0,-.245,.036,.44,.452,.514,.81)
 thigh.spool(carbon,0,-.543,0,.212,.203,.474,0,0,Math.PI/2)
 const shin=section(thigh.pivot,mat,0,-.559,0)
 shin.plate(porcelain,0,-.32,0,.52,.678,.598,.62,-.135)
 shin.plate(gold,0,-.318,-.295,.31,.222,.16,.42)
 shin.plate(steel,0,-.58,.073,.389,.31,.35)
 shin.plate(carbon,0,-.65,.227,.445,.276,.59,1,.17)
 const boot=engine(shin.pivot,mat,fx,s,true)
 boot.pivot.scale.setScalar(.57)
 boot.pivot.position.y=-.391
 return {thigh:thigh.finish(),shin:shin.finish(),boot}
}
function exhaust(env){
 const map=new Uint8Array(64*64*4)
 for(let i=0;i<4096;i++){
   const x=i%64-31.5,y=Math.floor(i/64)-31.5
   const r=Math.hypot(x,y)/32
   map.set([31,198,255,Math.round(255*Math.max(0,1-r)**3)],i*4)
 }
 const tex=new T.DataTexture(map,64,64)
 tex.magFilter=T.LinearFilter;tex.needsUpdate=true
 const mix={transparent:true,depthWrite:false,blending:T.AdditiveBlending}
 return {tex,halo:new T.SpriteMaterial({map:tex,...mix}),
   jet:new T.ShaderMaterial({uniforms:env,vertexShader:flareVert,fragmentShader:flareFrag,side:T.DoubleSide,...mix})}
}
function pontoon(node,mat){
 const p=section(node,mat)
 p.plate(carbon,0,0,0,.59,.47,3.14,1.2)
 p.plate(porcelain,0,.2,.02,.66,.22,3.04,.74)
 p.plate(gold,0,.23,1.18,.67,.18,.32,.87)
 p.plate(steel,0,.09,1.52,.51,.35,.56,.64,-.42)
 p.slit(0,.05,-1.59,.45,.11,.06)
 const hull=p.finish()
 hull.name='伸缩浮筒'
 return hull
}
export function createRig(root,env){
 const node=new T.Group()
 node.name='海隼 07'
 root.add(node)
 const mat=new T.ShaderMaterial({uniforms:env,vertexShader:alloyVertex,fragmentShader:alloyFragment})
 const body=fuselage(node,mat),fx=exhaust(env)
 const sides=[-1,1].map(s=>({s,hull:pontoon(node,mat),wing:wing(body,mat,s),arm:arm(body,mat,s),
   leg:leg(node,mat,fx,s),engine:engine(body,mat,fx,s,false)}))
 // Keep the kick on the articulated arm. The gameplay ray samples the
 // actual tip at ignition. Changing views never moves that hit point.
 const fired=[-1,-1]
 function resetEmitters(){
   for(let i=0;i<2;i++){
     fired[i]=-1
     sides[i].arm.position.z=.12
   }
 }
 return {node,resetEmitters,discharge(side,time){fired[side]=time},muzzle(side,out){
   const part=sides[side]
   return part.arm.localToWorld(out.set(part.s*.19,-1.23,.88))
 },park(parent,site){
   resetEmitters()
   parent.add(node)
   this.update({...site,y:site.kind==='water'?1.18:site.y+1.9,float:site.kind==='water'?1:0,pitch:0,bank:0,fold:0,boost:0,time:0,parked:true})
 },update(f){
   const t=f.fold,w=f.float||0
   // Retract the outer spans during a low pass. Keep the tips in the
   // surveyed corridor even in a tight, banked turn between facades.
   const tucked=f.skim&&!f.guide?1-T.MathUtils.smoothstep(f.y-(f.ground??f.start.y),6,14):0
   // Pull the chord in with the sweep. At full float the two rear
   // pods otherwise cross each other behind the dorsal cover.
   const sweep=Math.max(w,tucked*t)
   node.position.set(f.x,f.y+(1-w)*.064*Math.sin(f.time*3.24),f.z)
   node.rotation.set(f.pitch,f.yaw,f.bank,'YXZ')
   body.rotation.x=t*.63+w*.18
   for(const {s,hull,wing,arm,leg,engine} of sides){
     hull.visible=w>.002
     hull.scale.set(.45+.55*w,.42+.58*w,Math.max(.01,w))
     hull.position.set(s*(.36+.8*w),-.53-.63*w,0)
     wing.scale.set((1-.67*Math.max(w,tucked))*(1-.32*sweep),1,1-.48*sweep)
     wing.rotation.z=s*(1.31-1.14*t-1.19*w)+f.bank*.28
     wing.rotation.y=s*(.4-.37*t+.82*sweep)
     // Lift the folded trailing edge over the nacelle. Ease off as the
     // pontoons deploy and the fuselage comes upright again.
     wing.rotation.x=-.51*t+sweep*(2.4-.74*sweep-.59*w)
     const age=f.time-fired[s>0?1:0]
     const kick=age>=0&&age<.23?Math.sin(Math.PI*Math.min(1,age/.23))*(1-age/.23)**2:0
     arm.position.z=.12-.207*kick
     arm.rotation.x=.31*t-.97*w-.091*kick
     arm.rotation.z=s*(.14+.36*t)
     leg.thigh.position.y=-.532+(f.parked?s*.42*Math.tan(f.roll||0):0)
     leg.thigh.rotation.x=(f.parked?0:.94*t+s*(.103+f.bank*.24))+.69*w
     leg.thigh.rotation.z=s*(.093+.22*t+.69*w)
     leg.shin.rotation.x=.6*t+.081-.95*w
     engine.pivot.rotation.x=.27+t*.68+1.22*w
     for(const jet of [engine,leg.boot]){
       jet.plume.visible=jet.light.visible=!f.parked&&w<.86
       jet.plume.scale.y=(1-w)*(.86+t*1.28+f.boost*1.71)*(.97+.064*Math.sin(f.time*44+s))
       jet.light.scale.setScalar((jet===engine?1.76:1.23)*(1+f.boost*.4))
     }
   }
 },dispose(){
   root.remove(node)
   node.traverse(o=>{if(o.isMesh)o.geometry.dispose()})
   mat.dispose();fx.jet.dispose();fx.halo.dispose();fx.tex.dispose()
 }}
}
