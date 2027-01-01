import * as T from 'three'

// Merge small painted parts once, keeping authored normals and linear colours.
// The wheels share their own geometry so the spoke pattern can turn.
const {sin,cos,PI}=Math
export function kit(){
 const pos=[],norm=[],col=[],index=[],c=new T.Color(),up=new T.Vector3(0,1,0)
 function put(g,ink,x=0,y=0,z=0){
   const k=pos.length/3
   g.translate(x,y,z)
   pos.push(...g.attributes.position.array)
   norm.push(...g.attributes.normal.array)
   c.setHex(ink)
   for(let i=0;i<g.attributes.position.count;i++)col.push(c.r,c.g,c.b)
   for(const i of g.index.array)index.push(k+i)
 }
 function tube([x,y,z],[a,b,d],r,ink,top=r,steps=7){
   const v=new T.Vector3(a-x,b-y,d-z)
   const g=new T.CylinderGeometry(top,r,v.length(),steps)
   g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,v.normalize()))
   put(g,ink,(x+a)/2,(y+b)/2,(z+d)/2)
 }
 const ring=(x,y,z,r,w,c)=>put(new T.TorusGeometry(r,w,6,24).rotateY(PI/2),c,x,y,z)
 const oval=(x,y,z,w,h,d,c)=>put(new T.SphereGeometry(1,9,6).scale(w,h,d),c,x,y,z)
 const box=(x,y,z,w,h,d,c)=>put(new T.BoxGeometry(w,h,d),c,x,y,z)
 function finish(){
   const g=new T.BufferGeometry()
   for(const [k,v] of [['position',pos],['normal',norm],['color',col]])g.setAttribute(k,new T.Float32BufferAttribute(v,3))
   g.setIndex(index)
   g.computeBoundingSphere()
   return g
 }
 return {put,tube,ring,oval,box,finish}
}

const rubber=0x282326,steel=0xbac6c9,cream=0xffebca,copper=0xc1804c,teal=0x0e8080
export function cycleGeometry(){
 const frame=kit(),wheel=kit()
 const {tube,box,oval,ring}=frame
 const seat=[0,.84,.138],neck=[0,.888,-.45],crank=[0,.314,-.056]
 tube(seat,crank,.022,teal)
 tube(seat,neck,.019,teal)
 tube(crank,[0,.726,-.486],.025,teal)
 tube([0,.71,-.488],neck,.029,teal)
 tube(neck,[0,1.133,-.445],.014,steel)
 tube([-.293,1.137,-.403],[.293,1.137,-.403],.014,steel)
 ring(.087,.314,-.056,.104,.012,steel)
 oval(0,.865,.13,.116,.044,.163,0x713e29)
 for(const s of [-1,1]){
   const hub=[s*.062,.342,.59]
   tube(seat,hub,.014,teal)
   tube(crank,hub,.014,teal)
   tube([0,.748,-.48],[s*.062,.342,-.59],.021,teal,.013)
   tube([s*.286,1.137,-.41],[s*.286,1.137,-.311],.023,rubber)
   tube([.084,.342+s*.034,.59],[.084,.314+s*.1,-.056],.007,rubber)
   for(let i=0;i<7;i++){
     const z=-.622-.012*i
     tube([s*.159,.962,z],[s*.129,.763,z+.019],.007,copper)
   }
 }
 tube([0,.928,-.517],[0,.928,-.406],.014,steel)
 box(0,.754,-.673,.27,.023,.219,copper)
 for(let j=0;j<5;j++){
   const h=.783+.042*j
   for(const s of [-1,1]){
     box(s*(.13+.007*j),h,-.673,.017,.019,.232+.013*j,copper)
     box(0,h,-.673+s*(.113+.006*j),.275+.014*j,.019,.016,j===4?cream:copper)
   }
 }
 for(let i=0;i<6;i++)oval(.084*cos(i),.96+.029*sin(3*i),-.671+.061*sin(i),.052,.048,.055,i%2?0xffb62e:0x76a63e)
 wheel.ring(0,0,0,.316,.026,rubber)
 wheel.ring(0,0,0,.293,.013,cream)
 wheel.tube([-.065,0,0],[.065,0,0],.035,steel)
 for(let i=0;i<14;i++){
   const a=i*PI/7
   wheel.tube([i%2?.023:-.023,0,0],[0,.29*cos(a),.29*sin(a)],.0032,steel,.0032,3)
 }
 wheel.box(0,.205,0,.015,.07,.026,0xe88c25)
 return [frame.finish(),wheel.finish()]
}
export function handProp(kind){
 const {box,tube,oval,finish}=kit()
 if(kind==='photo'){
   box(0,0,0,.081,.158,.014,0x1d3543)
   box(0,0,.0075,.074,.143,.003,0x6692a3)
   for(let i=0;i<2;i++)oval(-.022,.037+.021*i,-.008,.009,.009,.004,steel)
 }else if(kind==='drink'){
   tube([0,-.075,0],[0,.075,0],.035,0xe48225,.053,12)
   tube([0,.071,0],[0,.083,0],.055,cream,.055,12)
   tube([0,.082,0],[0,.15,.022],.005,teal)
   oval(0,.006,-.044,.019,.021,.004,cream)
 }else{
   tube([0,-.118,.253],[0,.941,-2.041],.014,0x394450,.004)
   tube([0,-.1,.217],[0,.079,-.171],.021,copper)
   oval(.016,-.03,-.084,.033,.058,.058,steel)
   for(const t of [.23,.48,.716,.92])tube([0,t,-2.17*t],[0,t+.01,-2.17*(t+.01)],.012,copper)
 }
 return {geo:finish(),material:new T.MeshStandardMaterial({vertexColors:true,roughness:.47})}
}

// Preserve the original textured folds and skin. Only dye the shirt area
// of the T-pose below the collar. One shared program for all patterns.
const palette=[0x169487,0xe55c42,0x297394,0xe49a28,0x904975,0x357464]
export function vacationWear(actor,index){
 if(!actor.model)return
 actor.model.traverse(o=>{
   if(!o.isSkinnedMesh)return
   for(const m of Array.isArray(o.material)?o.material:[o.material]){
     if(!m||!(/_body$/.test(m.name)||m.name==='f204'))continue
     m.customProgramCacheKey=()=> 'island-prints'
     m.onBeforeCompile=shader=>{
       shader.uniforms.fabric={value:new T.Color(palette[index%palette.length])}
       shader.uniforms.printId={value:index%3}
       shader.vertexShader='varying vec3 clothPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nclothPoint=position;')
       shader.fragmentShader='varying vec3 clothPoint; uniform vec3 fabric; uniform float printId;\n'+
        shader.fragmentShader.replace('#include <map_fragment>',`
         #include <map_fragment>
         vec3 v=clothPoint;
         float mask=(1.-smoothstep(.21,.24,abs(v.x)))*smoothstep(.01,.045,v.y)*(1.-smoothstep(.47,.51,v.y));
         mask*=smoothstep(.018,.077,abs(v.z));
         float k=v.y*10.5;
         vec2 uv=vec2(v.x*8.,v.y*7.);
         uv.x+=floor(uv.y)*.5;
         vec2 p=fract(uv)-.5;
         float petal=length(p)-.052*cos(5.*atan(p.y,p.x+.0001));
         float printMix=printId<.5?1.-smoothstep(.155,.192,petal):printId<1.5?1.-smoothstep(.11,.145,abs(fract(k)-.5)):0.;
         vec3 dye=mix(fabric,vec3(.94,.81,.58),printMix*.76*(1.-smoothstep(.12,.47,fwidth(k))));
         diffuseColor.rgb=mix(diffuseColor.rgb,dye*(.27+1.22*sqrt(dot(diffuseColor.rgb,vec3(.26,.58,.16)))),mask*.84);`)
     }
   }
 })
}
