import {pulseTint} from '../assets/vehicles-weapons/weapons.js'
import * as T from 'three'
import {seaHeight} from './ocean/index.js'
import {island} from '../island.js'

const axis=new T.Vector3(0,1,0),range=210
const label={person:'震退',vehicle:'装甲命中',solid:'撞击',balloon:'金星 + ¥10',water:'水花'}
const color={person:0x96ffff,vehicle:0xffad42,solid:0xffd290,water:0x7ddfff,balloon:0xffe051}

// Camera sight line, then a second trace from the animated emitter. A
// shoulder peeking past cover cannot shoot through it at short range.
export function pulseRay(ray,limit,trace,targets,time){
 const point=new T.Vector3(),box=new T.Box3(),sphere=new T.Sphere(),local=new T.Ray()
 let distance=trace(ray,limit),kind=distance<limit?'solid':'',target
 for(const t of targets){
   const {x,y,z,h,w,d,a}=t
   local.copy(ray)
   local.origin.sub(point.set(x,y,z)).applyAxisAngle(axis,a)
   local.direction.applyAxisAngle(axis,a)
   box.min.set(-w,0,-d)
   box.max.set(w,h,d)
   sphere.center.set(0,0,0);sphere.radius=w
   const hit=t.kind==='balloon'?local.intersectSphere(sphere,point):local.intersectBox(box,point)
   if(!hit)continue
   const m=local.origin.distanceTo(hit)
   if(m<distance){distance=m;kind=t.kind;target=t}
 }
 // Timber pier slabs are instanced by the near streamer. The map owns
 // their deck level independently of whether the tile was just swapped.
 function contact(t){
   ray.at(t,point)
   if(point.y>3)return
   if(island.zone(point.x,point.z)==='pier'&&point.y<=island.height(point.x,point.z))return 'solid'
   if(Math.abs(point.x)<19&&point.z<75&&point.z> -210)return
   if(point.y<=seaHeight(point.x,point.z,time))return 'water'
 }
 if(ray.direction.y<0&&ray.origin.y+distance*ray.direction.y<3){
   const start=Math.max(0,(3-ray.origin.y)/ray.direction.y)
   for(let t=start;t<distance;t+=.45){
     const hit=contact(t)
     if(!hit)continue
     let lo=Math.max(0,t-.45),hi=t
     for(let j=0;j<7;j++){
       const mid=(lo+hi)*.5
       if(contact(mid))hi=mid
       else lo=mid
     }
     distance=hi;kind=hit;target=null
     break
   }
 }
 return {point:ray.at(distance,point),kind,target}
}

export function pulseSound(sound,kind){
 const play=(...args)=>sound.note(...args)
 play(1740,165,.126,.18,'triangle')
 play(226,49,.14,.17,'sine')
 if(!kind)return
 play(kind==='water'?1450:3870,kind==='vehicle'?640:110,.128,.14,'noise',.043)
 if(kind!=='water')play(kind==='person'?710:1280,kind==='vehicle'?460:1870,.085,.1,'sine',.049)
}

// One quad per ribbon, flare or rim. Store the width and the transverse
// distance separately so perspective interpolation preserves the beam axis.
const vertexShader=/* glsl */`
attribute vec4 tail,tip,ink;
uniform vec4 viewport;
centroid varying vec3 st;
flat varying vec4 glow;
flat varying vec2 shape;
void main(){
 vec3 a=(viewMatrix*vec4(tail.xyz,1.)).xyz;
 vec2 q=position.xy;
 float mode=tail.w,r=tip.w;
 vec3 p=a;
 glow=ink;
 shape=vec2(mode,r);
 if(mode<1.5){
   vec3 b=(viewMatrix*vec4(tip.xyz,1.)).xyz;
   vec2 d=a.xy*b.z-b.xy*a.z;
   vec2 along=length(d)>.00001?normalize(d):vec2(1.,0.);
   p=mix(a,b,q.y*.5+.5);
   float pixel=-2.*p.z/max(1.,viewport.w*projectionMatrix[1][1]);
   float w=max(r,(mode<.5?5.2:1.5)*pixel);
   p.xy+=vec2(-along.y,along.x)*q.x*w;
   if(mode>.5)p.xy+=along*q.y*w;
   st=vec3(q.x*w,q.y,w);
 }else{
   if(mode>3.5)p+=mat3(viewMatrix)*vec3(q.x,dot(q,tip.xz),q.y)*r;
   else p.xy+=q*r;
   st=vec3(q,1.);
 }
 gl_Position=projectionMatrix*vec4(p,1.);
}`
const fragmentShader=/* glsl */`
centroid varying vec3 st;
flat varying vec4 glow;
flat varying vec2 shape;
void main(){
 vec2 q=clamp(vec2(st.x/max(st.z,.001),st.y),-1.,1.);
 float m=shape.x,d=length(q),x=q.x*q.x,t=glow.w;
 float aa=clamp(.55*fwidth(d),.028,.32);
 vec3 c=glow.rgb;
 if(m<1.5){
   c*=min(1.,shape.y/max(st.z,.001));
   if(m<.5){
     float crest=q.y+1.-3.1*t;
     c*=vec3(.04,.58,1.)*.56*exp(-5.*x)
       +vec3(.72,1.,1.)*exp(-47.*x)*(1.05+1.25*exp(-14.*crest*crest));
   }else c*=exp(-3.8*x)*(1.-q.y*q.y)*(.9+.65*q.y);
 }else if(m<2.5){
   c*=exp(-5.*d*d)+1.6*exp(-46.*d*d)+.38*exp(-4.*x-138.*q.y*q.y);
 }else{
   float rim=abs(d-.79);
   float line=1.-smoothstep(.012,.04+aa,rim);
   if(m>3.5){
     float echo=abs(d-.56+.09*t);
     line+=.48*(1.-smoothstep(0.,.06+aa,echo));
   }
   c*=line*min(1.,.06/aa)*(1.-smoothstep(.9,1.,d));
 }
 gl_FragColor=vec4(c,1.-smoothstep(.65,2.,gl_FragCoord.w));
}`

// Two beam elements plus three overlapping impacts at the .19 s cadence.
const drops=12,beamLife=.14
function pulseBatch(root){
 const g=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
 g.deleteAttribute('normal').deleteAttribute('uv')
 const data=new T.InstancedInterleavedBuffer(new Float32Array((2+3*(2+drops))*12),12)
 data.setUsage(T.DynamicDrawUsage)
 const field=(name,offset)=>{
   const a=new T.InterleavedBufferAttribute(data,4,offset)
   g.setAttribute(name,a)
   return a
 }
 const tail=field('tail',0),tip=field('tip',4),ink=field('ink',8)
 const viewport={value:new T.Vector4()}
 const mesh=new T.Mesh(g,new T.ShaderMaterial({
   name:'PulseTrail',uniforms:{viewport},vertexShader,fragmentShader,
   transparent:true,side:T.DoubleSide,forceSinglePass:true,
   depthWrite:false,blending:T.AdditiveBlending
 }))
 mesh.frustumCulled=false
 mesh.onBeforeRender=renderer=>renderer.getCurrentViewport(viewport.value)
 root.add(mesh)
 return {reset(){g.instanceCount=0;mesh.visible=false},add(mode,a,b,r,c,gain,t){
   const i=g.instanceCount++
   tail.setXYZW(i,a.x,a.y,a.z,mode)
   tip.setXYZW(i,b.x,b.y,b.z,r)
   ink.setXYZW(i,c.r*gain,c.g*gain,c.b*gain,t)
 },commit(){
   if(g.instanceCount){mesh.visible=true;data.needsUpdate=true}
 }}
}

// Sample the rendered grid, including its distance filter. A single analytic
// wave height can put the ring under a long triangle on the coarse sea.
function bracket(p,n,x){
 let l=0,h=n
 while(h-l>1){
   const m=(l+h)>>1
   if(p.getX(m)>x)h=m
   else l=m
 }
 return l
}
function swell(f,x,z){
 return seaHeight(f.x+x,f.z+z,f.time)*(1-T.MathUtils.smoothstep(Math.hypot(x,z),85,400))
}
function height(f,p,n,u,v){
 // The square PlaneGeometry has the same increasing knots on X and Z.
 const i=bracket(p,n,u),j=bracket(p,n,v)
 let a=p.getX(i),b=p.getX(i+1),c=p.getX(j),d=p.getX(j+1)
 if((u-a)/(b-a)+(v-c)/(d-c)>1){
   const t=a,s=c
   a=b;b=t;c=d;d=s
 }
 const y=swell(f,a,c)
 return y+(u-a)*(swell(f,b,c)-y)/(b-a)+(v-c)*(swell(f,a,d)-y)/(d-c)
}
function ripple(water,f,center,slope,r){
 const grid=water?.geometry,n=grid?.parameters?.widthSegments
 const {x,z}=center
 if(!n){
   center.y=seaHeight(x,z,f.time)+.04
   slope.set(0,0,0)
   return
 }
 const p=grid.attributes.position,u=x-f.x,v=z-f.z
 center.y=height(f,p,n,u,v)+.04
 // Fit the tilt across the full diameter to ease over triangle edges.
 if(r)slope.set((height(f,p,n,u+r,v)-height(f,p,n,u-r,v))/(2*r),0,
   (height(f,p,n,u,v+r)-height(f,p,n,u,v-r))/(2*r))
}

export function pulseCannon(root,rig,trace,targets,sound){
 const sight=new T.Raycaster(),barrel=new T.Ray(),batch=pulseBatch(root)
 const water=root.getObjectByName('丰城外海')
 const white=new T.Color(),blue=new T.Color(pulseTint),spin=new T.Quaternion()
 const a=new T.Vector3(),b=new T.Vector3(),center=new T.Vector3(),slope=new T.Vector3()
 const shots=Array.from({length:3},()=>({from:new T.Vector3(),end:new T.Vector3(),
   tint:new T.Color(),jets:Array.from({length:drops},()=>new T.Vector3())}))
 let last=-1,side=0,kind='',next=0
 function clear(){
   batch.reset()
   rig.resetEmitters?.()
   for(const shot of shots)shot.life=0
   kind='';last=-1;side=next=0
 }
 clear()
 function shoot(f,camera,list){
   last=f.time
   sight.setFromCamera(f.aim,camera)
   const aim=pulseRay(sight.ray,range,trace,list,f.time)
   const s=shots[next]
   s.side=side
   rig.muzzle(side,barrel.origin)
   rig.discharge?.(side,f.time)
   side=1-side
   barrel.direction.subVectors(aim.point,barrel.origin).normalize()
   const distance=aim.point.distanceTo(barrel.origin)
   const first=pulseRay(barrel,Math.min(range,distance+.1),trace,list,f.time)
   // The .45 m march can skip the last .1 m. Only reuse a confirmed
   // water endpoint on a clear, in-range barrel ray. Never inherit a target.
   const hit=!first.kind&&aim.kind==='water'&&distance<=range?aim:first
   kind=hit.kind
   if(hit.target)targets.hit(hit.target,f.time)
   pulseSound(sound,kind)
   next=(next+1)%shots.length
   s.start=last
   s.from.copy(barrel.origin)
   s.end.copy(hit.point)
   s.width=.23+.0013*s.from.distanceTo(s.end)
   s.wet=kind==='water'
   s.life=s.wet?.54:kind?.25:beamLife
   if(!kind)return
   s.tint.setHex(color[kind])
   if(s.wet)ripple(water,f,s.end,slope)
   else{
     s.end.addScaledVector(barrel.direction,-.06)
     spin.setFromUnitVectors(axis,a.copy(barrel.direction).negate())
   }
   for(let i=0;i<drops;i++){
     const angle=i*2.4+last*3,seed=(i*7%13)/13
     const r=s.wet?1.3+1.8*seed:2.8+4*seed
     const jet=s.jets[i].set(r*Math.cos(angle),s.wet?4.2-2*seed:1+seed,r*Math.sin(angle))
     if(!s.wet)jet.applyQuaternion(spin).multiplyScalar(kind==='person'?.54:1)
   }
 }
 function draw(s,f){
   const age=f.time-s.start
   if(!s.life||age<0||age>=s.life)return
   if(age<beamLife){
     const k=age/beamLife
     batch.add(0,s.from,s.end,s.width,white,1-k,k)
     // The short-lived muzzle glow follows the retreating arm while the
     // pulse path and impact remain fixed at their original world positions.
     const tip=rig.discharge?rig.muzzle(s.side,center):s.from
     batch.add(2,tip,tip,.6-.25*k,blue,(1-k)**3,k)
   }
   if(s.life===beamLife)return
   const t=age/s.life,fade=1-t,r=.27+1.82*t
   center.copy(s.end)
   if(s.wet)ripple(water,f,center,slope,.79*r)
   batch.add(2,center,center,.48+.48*t,s.tint,fade**3,t)
   batch.add(s.wet?4:3,center,slope,r,s.tint,fade*fade,t)
   // A short exposure along each ballistic arc. Both ends use the shot
   // clock so a pause, low FPS or camera change cannot advance a droplet.
   const back=Math.max(0,age-(s.wet?.072:.048))
   for(const v of s.jets){
     a.copy(s.end).addScaledVector(v,back)
     b.copy(s.end).addScaledVector(v,age)
     a.y-=4.905*back*back
     b.y-=4.905*age*age
     batch.add(1,a,b,s.wet?.073:.05,s.tint,Math.min(1,age*24)*fade,t)
   }
 }
 function update(f,camera,trigger){
   const list=targets.update(camera,f.time)
   if(trigger&&(f.phase==='cruise'||f.phase==='water')&&f.time-last>=.19)shoot(f,camera,list)
   batch.reset()
   for(const shot of shots)draw(shot,f)
   batch.commit()
   return kind&&f.time-last<.35?label[kind]:''
 }
 return {clear,update}
}
