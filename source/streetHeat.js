import * as T from 'three'
import {hours,trading} from './trading.js'
import {cooker,stovePulse} from './marketRhythm.js'

// One 64-square tile of wrapping value noise. Two decorrelated channels bend
// the plume, the third tears its edge. Mips keep distant steam from crawling.
export function curlMap(){
 const n=64,bytes=new Uint8Array(n*n*4)
 const mix=(a,b,x)=>a+(b-a)*x
 function noise(u,v,k,salt){
   const x=Math.floor(u*k),y=Math.floor(v*k)
   const a=u*k-x,b=v*k-y
   const r=(i,j)=>{
     let h=Math.imul((i&(k-1))+k*(j&(k-1))+salt,0x85ebca6b)
     h=Math.imul(h^(h>>>13),0xc2b2ae35)
     return (h>>>24)
   }
   return mix(mix(r(x,y),r(x+1,y),a*a*(3-2*a)),mix(r(x,y+1),r(x+1,y+1),a*a*(3-2*a)),b*b*(3-2*b))
 }
 for(let i=0;i<n*n;i++){
   const x=(i%n)/n,y=(i>>6)/n
   for(let c=0;c<3;c++){
     const seed=2557*c
     bytes[4*i+c]=.52*noise(x,y,4,seed)+.28*noise(x,y,8,seed+71)+.14*noise(x,y,16,seed+569)+.06*noise(x,y,32,seed+1089)
   }
   bytes[4*i+3]=255
 }
 const tex=new T.DataTexture(bytes,n,n)
 tex.wrapS=tex.wrapT=T.RepeatWrapping
 tex.generateMipmaps=true
 tex.minFilter=T.LinearMipmapLinearFilter
 tex.magFilter=T.LinearFilter
 tex.needsUpdate=true
 return tex
}

export function heatSources(rows){
 const vents=[]
 for(const {x,z,name,plate,food,ceiling} of rows){
   const kind=cooker(name)
   if(!kind||kind==='cleaver')continue
   // A pot sits well above the sheet metal. Some carts face the other
   // way and the long griddle is offset towards the food display.
   const soup=food?.find(f=>f[1]>1.35)
   // Sweet potatoes roast in a closed drum. Use the nearest measured
   // potato instead of putting an open flame over the empty cart centre.
   const tuber=/烤红薯/.test(name)&&food?.length?
     food.reduce((a,b)=>Math.abs(b[2]-z)<Math.abs(a[2]-z)?b:a):null
   const side=Math.sign(x)
   vents.push({kind,shift:hours(name,true),z,side,ceiling:ceiling??2.85,baked:!!tuber,
     x:tuber?x+(tuber[0]-x)*.88:(plate?.x??x)-side*.085,
     y:tuber?tuber[1]+.006:soup?1.372:(plate?.y??1.08)+.119,
     depth:tuber?tuber[2]:soup?soup[2]:(plate?.z??z),seed:z*2.8703})
 }
 return vents
}

const varyings=`
varying vec2 tc;
varying vec4 effect;
varying float clearance,base;
varying vec3 scatter;`
// Steam faces the camera. Fire rises along world Y. Light each corner.
const vertexShader=varyings+`
uniform vec4 lampPos[2];
uniform vec3 lampRGB[2];
void main(){
 tc=uv;
 effect=instanceMatrix[2];
 vec2 d=position.xy*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
 vec3 offset=vec3(d.x,effect.z<0.?0.:d.y,0.)*mat3(viewMatrix);
 if(effect.z<0.)offset.y=d.y;
 clearance=instanceMatrix[0].y-offset.y;
 base=instanceMatrix[1].x+offset.y;
 vec3 p=instanceMatrix[3].xyz+offset;
 vec3 v=cameraPosition-p;
 v*=inversesqrt(max(.001,dot(v,v)));
 scatter=vec3(0.);
 for(int j=0;j<2;j++){
   vec3 ray=lampPos[j].xyz-p;
   float r2=max(.001,dot(ray,ray));
   float fade=max(0.,1.-r2*lampPos[j].w);
   float back=max(0.,-dot(v,ray)*inversesqrt(r2));
   scatter+=lampRGB[j]*(fade*fade*(.07+.31*back*back)/(.8+r2));
 }
 scatter/=max(1.,max(scatter.r,max(scatter.g,scatter.b))/.84);
 vec4 eye=modelViewMatrix*vec4(p,1.);
 effect.y*=smoothstep(.16,.68,-eye.z);
 gl_Position=projectionMatrix*eye;
}`
// Stagger sparks by half a cycle. Fade the distortion at the quad edges.
const fragmentShader=varyings+`
uniform sampler2D mistMap;
uniform float time,night;
void main(){
 float age=effect.x,alpha=effect.y*smoothstep(.01,.21,clearance);
 vec2 q=tc*2.-1.;
 vec3 c=texture2D(mistMap,tc*.76+effect.w*vec2(1.,.38)+time*vec2(.037,effect.z<0.?-.68:-.28)).rgb-.5;
 if(effect.z<0.){
   float y=tc.y,x=q.x+.19*c.x+y*(.73*c.y-.13);
   vec2 d=(x+vec2(.14,-.155))*vec2(3.15,4.1);
   vec2 r=d*d+y*vec2(2.5,3.3)-c.zy*.95;
   float flame=1.-smoothstep(.08,1.13,min(r.x,r.y));
   vec2 t=fract(time*1.36+effect.w+vec2(0.,.5));
   vec2 dx=q.x-vec2(-1.,1.)*(.14+t*(.52-.34*t))-.45*t*c.x;
   vec2 dy=2.*(y-.14-.75*t);
   vec2 sparks=(1.-smoothstep(0.,.005,dx*dx+dy*dy))*smoothstep(0.,.1,t)*(1.-t);
   float glow=max(flame,max(sparks.x,sparks.y));
   gl_FragColor=vec4(mix(vec3(1.8,.23,.015),vec3(3.2,1.33,.19),glow),alpha*glow*smoothstep(0.,.012,base));
 }else{
   q+=(1.-q*q)*c.xy*vec2(.9,.35)*(.5+.5*age);
   q.x*=1.+.5*(1.-tc.y)*(1.-age);
   float edge=1.-smoothstep(.03,1.,dot(q,q));
   float fold=1.-smoothstep(0.,.38,abs(q.x+1.7*c.z+.31*q.y));
   float density=edge*(.23+.7*smoothstep(-.24,.22,c.z+.16*c.x)+.42*fold);
   vec3 back=mix(vec3(.77,.83,.89),vec3(1.,.84,.65),night);
   vec3 haze=mix(back,vec3(1.,.49,.19),effect.z*(1.-age))*(1.-.37*effect.z*age);
   haze+=scatter*(1.-.58*density);
   gl_FragColor=vec4(haze,1.-exp(-density*alpha*smoothstep(0.,.065,base)));
 }
}`

export function streetSteam(scene,rows,uniforms){
 const vents=heatSources(rows)
 if(!vents.length)return ()=>{}
 const clock={value:0}
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,
   uniforms:{mistMap:{value:curlMap()},time:clock,night:uniforms.night,
     lampPos:uniforms.lampPos,lampRGB:uniforms.lampRGB},vertexShader,fragmentShader})
 const mesh=new T.InstancedMesh(new T.PlaneGeometry(),mat,12*6)
 mesh.name='炉烟、锅汽与炭星'
 const attr=mesh.instanceMatrix.setUsage(T.DynamicDrawUsage),m=attr.array
 mesh.frustumCulled=mesh.visible=false
 mesh.userData.skipReflection=true
 scene.add(mesh)
 const near=new Array(vents.length)
 return (t,z,hour,x=0)=>{
   clock.value=t
   const fine=uniforms.surfaceDetail?.value!==0,radius=fine?22:15
   const rain=uniforms.rain.value,drift=1+.54*rain,quantity=fine?6:3
   let count=0,active=0
   for(const v of vents){
     if(Math.abs(v.z-z)>=radius||!trading(v.shift,hour))continue
     const dd=(x-v.x)**2+(z-v.depth)**2
     if(dd>=radius*radius)continue
     v.d=dd
     let j=active++
     while(j&&near[j-1].d>dd){near[j]=near[j-1];j--}
     near[j]=v
   }
   // Draw back to front. If a busy block fills the pool, let the last
   // plume go transparent as its distance ties the next one in line.
   const limit=Math.min(active,fine?12:8)
   const edge=limit<active?near[limit].d:radius*radius
   for(let k=limit-1;k>=0;k--){
     const v=near[k],coal=v.kind==='grill'&&!v.baked,pot=v.kind==='broth'
     const pulse=stovePulse(t,v.z)
     const fade=(v.baked?.67:1)*(1-T.MathUtils.smoothstep(v.d,edge*.55,edge))
     const rate=pot?.53:coal?.37:.62
     const steam=quantity-Number(coal)
     const spread=pot||v.baked?.075:.18
     for(let i=0;i<quantity;i++){
       const seed=v.seed+i*1.91
       const u=t*rate+i/steam+v.seed
       const age=u-Math.floor(u),billow=age*(2-age)
       const fire=i===steam
       const dx=fire?0:drift*age*(.085*Math.sin(seed+t*1.42)-.15*v.side)
       const dz=fire?0:spread*Math.sin(seed*3.1)+age*drift*.14*Math.cos(seed-.9*t)
       const height=fire?.29:(.24+.63*billow)*(pot?1.14:.93)
       const width=fire?.46:.13+billow*(pot?.46:.56)
       const lift=fire?.137:age*(pot?.98:coal?.91:.68)
       const opacity=fire?(.095+.81*pulse)*(1-.72*rain):
         Math.sin(Math.PI*age)*(pot?.28:coal?.16:.21)*(.8+.62*pulse)*(fine?1:1.54)
       // Pack ceiling and source distances beside width and height.
       const p=16*count++
       m[p]=width;m[p+1]=v.ceiling-v.y-lift;m[p+4]=lift;m[p+5]=height
       m[p+8]=age;m[p+9]=opacity*fade;m[p+10]=fire?-1:pot?.09:coal?.65:.34;m[p+11]=seed%1
       m[p+12]=v.x+dx;m[p+13]=v.y+lift;m[p+14]=v.depth+dz
     }
   }
   mesh.count=count
   mesh.visible=count>0
   if(count){
     attr.clearUpdateRanges()
     attr.addUpdateRange(0,16*count)
     attr.needsUpdate=true
   }
 }
}
