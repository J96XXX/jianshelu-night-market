// GPU-instanced neon rain streaks with automatic covered-arcade & shop interior clipping.
import * as T from 'three'

export const underArcade=(x,z)=>Math.abs(x)>6.15&&Math.abs(x)<18&&z>-168&&z<56

export function createWeather(scene,lighting,sheds=[],offsetX=0,offsetZ=0){
 const count=1350
 const base=new T.PlaneGeometry(.016,.68)
 const geo=new T.InstancedBufferGeometry()
 geo.index=base.index
 geo.attributes.position=base.attributes.position
 geo.attributes.uv=base.attributes.uv
 const seeds=new Float32Array(count*3)
 const speeds=new Float32Array(count)
 for(let i=0;i<count;i++){
  seeds[i*3]=((i*73.137)%1000)/1000 // x hash
  seeds[i*3+1]=((i*191.73)%1000)/1000 // y phase
  seeds[i*3+2]=((i*317.41)%1000)/1000 // z hash
  speeds[i]=.75+((i*53)%100)/200
 }
 geo.setAttribute('aSeed',new T.InstancedBufferAttribute(seeds,3))
 geo.setAttribute('aSpeed',new T.InstancedBufferAttribute(speeds,1))
 geo.instanceCount=count

 const roofs=Array.from({length:5},(_,i)=>{
   const b=sheds[i]
   return b?new T.Vector4(b.x+offsetX,b.z+offsetZ,b.w/2,b.d/2):new T.Vector4()
 })
 const uniforms={
  roofs:{value:roofs},
  uTime:{value:0},
  lampPos:lighting.lampPos,lampRGB:lighting.lampRGB,
  night:lighting.night,keyTint:lighting.keyTint,keyDirection:lighting.keyDirection,
  uViewport:{value:new T.Vector4()},
  uRain:{value:0},
  uCamPos:{value:new T.Vector3()}
 }
 // Jitter only at the invisible end of a fall. Use the same slope for motion
 // and both ends of the streak. Expand subpixel widths in the scene target,
 // conserving integrated brightness and including that expansion at eaves.
 // Use the maximum width at ground level so its fade survives resolution changes.
 const mat=new T.ShaderMaterial({
  uniforms,
  transparent:true,
  depthWrite:false,
  side:T.DoubleSide,forceSinglePass:true,
  blending:T.AdditiveBlending,
  vertexShader:`
   attribute vec3 aSeed;
   attribute float aSpeed;
   uniform float uTime,uRain,night;
   uniform vec3 uCamPos,lampRGB[2],keyTint,keyDirection;
   uniform vec4 uViewport,lampPos[2],roofs[5];
   varying vec4 vLight;
   varying vec2 vUv;
   float clearance(vec2 gap,float y){return max(max(gap.x,gap.y),y);}
   void main(){
    vUv=uv;
    float phase=aSeed.y-uTime*aSpeed*.92,fall=fract(phase);
    vec2 j=fract(aSeed.yx*vec2(29.,37.)+floor(phase)*vec2(.618,.414))-.5;
    vec2 span=vec2(28.,36.);
    vec2 cell=mod(aSeed.xz*span+j-uCamPos.xz+.5*span,span)-.5*span;
    vec2 edge=abs(cell)*2./span;
    vec2 slope=(vec2(1.08,.2)+.32*j)/(18.*aSpeed);
    vec3 axis=vec3(slope.x,1.,slope.y);
    vec3 center=vec3(cell.x,-.3,cell.y)+vec3(uCamPos.x,0.,uCamPos.z)+axis*(18.*fall);
    vec3 ray=center-uCamPos;
    float d=length(ray);
    float fade=(1.-smoothstep(.89,1.,max(edge.x,edge.y)))*smoothstep(.85,2.2,d);
    fade*=smoothstep(0.,.12,fall)*(1.-smoothstep(.85,1.,fall))*(1.-smoothstep(10.,19.,length(ray.xz)));
    ray/=max(.001,d);
    vec3 right=cross(axis,ray);
    float side=length(right);
    right/=max(side,.001);
    float r=.01*aSpeed,w=clamp(1.8*d/(max(uViewport.w,1.)*projectionMatrix[1][1]),r,.042);
    float stretch=aSpeed*(.77+.35*uRain);
    vec3 pad=abs(axis)*(.34*stretch)+abs(right)*w;
    float low=center.y-pad.y,gap=low-abs(right.y)*(.042-w);
    if(low<4.3){
     vec2 p=vec2(abs(center.x),center.z);
     gap=min(gap,clearance(max(vec2(6.15,-168.)-p,p-vec2(18.,56.))-pad.xz,low-4.));
    }
    if(center.x>90.&&low<9.)for(int i=0;i<5;i++){
     gap=min(gap,clearance(abs(center.xz-roofs[i].xy)-roofs[i].zw-pad.xz,low-(i==4?8.65:6.6)));
    }
    fade*=smoothstep(0.,.2,gap)*smoothstep(.015,.09,side)*uRain;
    if(fade<.004){gl_Position=vec4(2.,2.,2.,1.);return;}
    vec3 wp=center+axis*(position.y*stretch)+right*(sign(position.x)*w);
    vec3 lamps=vec3(0.);
    for(int i=0;i<2;i++){
     vec3 delta=lampPos[i].xyz-wp;
     float q=dot(delta,delta),reach=max(0.,1.-q*lampPos[i].w);
     float back=max(0.,dot(ray,delta));
     lamps+=lampRGB[i]*reach*reach*(.052+.16*back*back/(.25+q))/(1.+.08*q);
    }
    vec3 sky=mix(vec3(.61,.72,.81),vec3(.24,.37,.58),night);
    float sun=max(0.,dot(ray,keyDirection));
    sky+=keyTint*(.18+.68*sun*sun*sun*sun);
    vLight=vec4(sky+lamps/(1.+max(lamps.r,max(lamps.g,lamps.b))),.4*fade*r/w);
    gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
   }
  `,
  fragmentShader:`
   varying vec4 vLight;
   varying vec2 vUv;
   void main(){
    float y=vUv.y;
    float tail=smoothstep(0.,.15,y)*(1.-smoothstep(.16,1.,y));
    float core=1.-smoothstep(0.,1.,abs(2.*vUv.x-1.));
    gl_FragColor=vec4(vLight.rgb,vLight.a*tail*core);
   }
  `
 })
 const mesh=new T.Mesh(geo,mat)
 mesh.onBeforeRender=renderer=>renderer.getCurrentViewport(uniforms.uViewport.value)
 mesh.name='neon_rain'
 mesh.userData.skipReflection=true
 mesh.frustumCulled=false
 mesh.renderOrder=6
 mesh.visible=false
 scene.add(mesh)
 return {
  mesh,
  // Use the same world-space footprints as the shader, at the player's ear.
  sheltered({x,y,z}){
   if(y+1.6<4&&underArcade(x,z))return true
   if(x>90&&y+1.6<8.65)for(const r of roofs)
    if((r===roofs[4]||y+1.6<6.6)&&Math.abs(x-r.x)<r.z&&Math.abs(z-r.y)<r.w)return true
   return false
  },
  update(t,rain,camera){
   uniforms.uTime.value=t
   uniforms.uRain.value=rain
   uniforms.uCamPos.value.copy(camera.position)
   geo.instanceCount=Math.ceil((lighting.surfaceDetail.value>.5?count:720)*(.45+.55*rain))
   mesh.visible=rain>.02
  }
 }
}
