import * as T from 'three'

// World-space anchors, one additive batch. Lamp cores are depth tested and
// pushed just outside the housing. The soft edge never writes scene depth.
export function signals(env){
 const primary=[],secondary=[],shafts=[]
 function add(x,y,z,size,color,period=0,bias=.22,extra=false){
   const lamps=extra?secondary:primary
   // Only the two large lanterns in landmarks rotate. Match the port lens
   // and its 38 m throw in harbor.js. West Reef keeps its own revolution.
   const sweep=period&&size===11?[.55,14.2/38,Math.hypot(38,14.2)]:
     period&&size===14?[2*Math.PI/period,.1,88]:null
   lamps.push([x,y,z,size,color,period,bias,sweep])
   if(sweep)shafts.push([x,y,z,size,color,0,0,sweep])
 }
 function build(){
   const material=new T.ShaderMaterial({
     name:'HarborSignals',uniforms:{...env},transparent:true,
     depthTest:true,depthWrite:false,blending:T.AdditiveBlending,
     vertexShader,fragmentShader
   })
   const rows=primary.concat(secondary,shafts)
   const mesh=new T.InstancedMesh(new T.PlaneGeometry(),material,rows.length)
   const pose=new T.Matrix4(),rgb=new T.Color()
   rows.forEach(([x,y,z,size,color,period,bias,sweep],i)=>{
     pose.makeScale(size,bias,period).setPosition(x,y,z)
     // Off-diagonal slots carry rad/s, descent per metre and shaft length.
     if(sweep){
       pose.elements[1]=sweep[0]
       pose.elements[4]=sweep[1]
       pose.elements[8]=period?0:sweep[2]
     }
     mesh.setMatrixAt(i,pose)
     mesh.setColorAt(i,rgb.setHex(color))
   })
   mesh.name='海峡 · 导航灯晕'
   // One batch straddles both shorelines, individual culling is in the vertex shader.
   mesh.frustumCulled=false
   mesh.visible=false
   const low=primary.length,high=rows.length
   return {mesh,update(fine){
     mesh.visible=env.night?.value>.015
     mesh.count=fine?high:low
   }}
 }
 return {add,build}
}

// The core moves towards the observer along its sight line to preserve the
// projected centre. A tower's second quad faces the observer about its axis.
// Interpolate distance and radius separately so the taper has no diagonal seam.
const vertexShader=/* glsl */`
uniform float time,night,rain,detail;
varying vec3 tint,point;
void main(){
  vec4 anchor=instanceMatrix[3];
  vec4 eye=viewMatrix*anchor;
  float period=instanceMatrix[2].z;
  float width=instanceMatrix[0].x;
  float offset=instanceMatrix[1].y;
  float d=length(eye.xyz);
  float fade=smoothstep(1.+offset,3.5+offset,d)*(1.-smoothstep(420.,645.,d));
  float rate=instanceMatrix[0].y;
  float pulse=1.;
  if(rate>0.){
    vec3 axis=vec3(sin(time*rate),-instanceMatrix[1].x,cos(time*rate));
    axis*=inversesqrt(dot(axis,axis));
    vec3 view=cameraPosition-anchor.xyz;
    float facing=dot(view,axis)/max(.01,d);
    float reach=instanceMatrix[2].x;
    if(reach>0.){
      vec3 side=cross(view,axis);
      float gap=length(side);
      fade*=smoothstep(2.,8.,gap)*(1.-smoothstep(.92,.998,abs(facing)));
      float t=position.x+.5;
      float radius=.44+t*reach*(.066+.018*rain);
      float across=position.y*2.*radius;
      vec3 p=anchor.xyz+t*reach*axis+side*(across/max(.01,gap));
      point=vec3(across,radius,1.+t);
      tint=instanceColor*night*fade*(.11+.12*rain);
      gl_Position=fade>.001?projectionMatrix*(viewMatrix*vec4(p,1.)):vec4(2.,2.,2.,1.);
      return;
    }
    pulse=.34+.58*smoothstep(.76,.98,facing)+.64*smoothstep(.965,.999,facing);
  }else if(period>0.){
    float arc=6.283185*mod(time,period)/period+anchor.x*.117+anchor.z*.034;
    pulse=.24+.76*smoothstep(-.45,.95,cos(arc));
  }
  float field=max(.01,-eye.z)/projectionMatrix[1].y;
  float span=clamp(width,.027*field,.56*field);
  float gain=.34+.66*min(1.,width/span);
  eye.xy+=position.xy*span;
  eye.xyz*=1.-offset/max(d,offset+.01);
  tint=instanceColor*pulse*night*fade*gain*(.84+.16*detail);
  point=vec3(position.xy*2.,0.);
  gl_Position=fade>.001?projectionMatrix*eye:vec4(2.,2.,2.,1.);
}
`

// Filter the Gaussian core by pixel size. Rain redistributes the light
// towards the outer halo. Both profiles go to zero at the disc boundary.
const fragmentShader=/* glsl */`
uniform float rain;
varying vec3 tint,point;
void main(){
  float px=min(.65,fwidth(point.x));
  if(point.z>0.){
    float t=point.z-1.;
    float u=point.x/point.y;
    float fall=smoothstep(.01,.06,t)*(1.-smoothstep(.44,1.,t))/(1.+4.*t);
    float rim=max(0.,1.-u*u);
    gl_FragColor=vec4(tint,fall*rim*rim);
    return;
  }
  float r=dot(point.xy,point.xy);
  float mask=max(0.,1.-r);
  float halo=mask*mask*exp(r*mix(-6.2,-2.45,rain));
  float core=exp(-r/(.017+.9*px*px));
  float light=(1.54-.61*rain)*core+(.49+.12*rain)*halo;
  gl_FragColor=vec4(tint*light,mask);
}
`
