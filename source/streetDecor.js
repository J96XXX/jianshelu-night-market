import {trading} from './trading.js'
import * as T from 'three'

// The letterforms stay on the original 2048 px canvas. Restrict specular
// light to a soft strip so even the fine strokes survive camera rotation.
export function laminatedSign(atlas){
  atlas.anisotropy=4
  return new T.ShaderMaterial({
    uniforms:{printMap:{value:atlas}},
    vertexShader:`
      varying vec2 tc;
      varying vec3 eye;
      void main(){
        tc=uv;
        vec4 wp=modelMatrix*vec4(position,1.);
        eye=cameraPosition-wp.xyz;
        gl_Position=projectionMatrix*viewMatrix*wp;
      }`,
    fragmentShader:`
      uniform sampler2D printMap;
      varying vec2 tc;
      varying vec3 eye;
      void main(){
        vec3 v=normalize(eye);
        vec3 ink=texture2D(printMap,tc).rgb*vec3(1.45,1.4,1.4);
        vec2 margin=min(tc,1.-tc)*vec2(14.4,3.6);
        float edge=1.-smoothstep(.005,.082,min(margin.x,margin.y));
        float stripe=1.-smoothstep(.006,.121,abs(v.y-.25*v.x+.13));
        float film=.011+.046*stripe+.072*pow(1.-clamp(v.z,0.,1.),3.);
        vec3 color=ink*(1.-.24*edge)+film*vec3(.73,.87,1.);
        gl_FragColor=vec4(color,1.);
      }`
  })
}

// Project the street axis at the lamp centre. A rank-one stretch along
// that direction keeps the halo area constant, even in an end-on view.
const haloIO=`
varying vec2 tc;
varying vec4 tint;`
const haloVertex=haloIO+`
uniform float streetZ,detail;
void main(){
 vec4 p=modelMatrix*instanceMatrix[3],e=viewMatrix*p;
 float d=length(e.xyz);
 float w=1.-smoothstep(16.+12.*detail,23.+16.*detail,max(abs(p.z-streetZ),.5*d));
 w*=smoothstep(.32,1.22,d);
 tc=uv;
 tint=vec4(instanceColor,w);
 if(w==0.||instanceColor==vec3(0)){gl_Position=vec4(2,2,2,1);return;}
 vec2 q=position.xy;
 float s=instanceMatrix[0].x,h=instanceMatrix[1].y;
 if(s>h){
   vec3 z=viewMatrix[2].xyz;
   vec2 a=z.xy+z.z*e.xy/max(.01,-e.z);
   float r=dot(a,a),k=(s/h-1.)/max(1.,r);
   q+=a*(k*dot(a,q));
   s=sqrt(s*h/(1.+k*r));
 }
 e.xy+=s*q;
 gl_Position=projectionMatrix*e;
}`
// Redistribute light from the core to the skirt in rain. Taper the
// outer rim independently of the mip level of the two radial maps.
const haloFragment=haloIO+`
uniform sampler2D falloff;
uniform float strength,focus;
void main(){
 vec2 p=tc*2.-1.;
 float a=texture2D(falloff,tc).a;
 a*=1.02+focus*(a-.26);
 a*=1.-smoothstep(.81,1.,dot(p,p));
 gl_FragColor=vec4(tint.rgb,a*tint.a*strength);
}`
export function streetHalos(scene,entries,texture,detail={value:1}){
  const uniforms={detail,falloff:{value:texture},strength:{value:.56},focus:{value:.32},streetZ:{value:0}}
  const mat=new T.ShaderMaterial({
    uniforms,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:haloVertex,fragmentShader:haloFragment
  })
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(),mat,entries.length)
  const transform=new T.Matrix4(),color=new T.Color(),scheduled=[]
  entries.forEach(([x,y,z,size,rgb,shift],i)=>{
    // Covered carts use 1.37 m glows, open carts use .89 m sign glows.
    const timed=Array.isArray(shift),stretch=timed&&size>1?1.4:1
    mesh.setMatrixAt(i,transform.makeScale(size*stretch,timed?size*.61/stretch:size,size).setPosition(x,y,z))
    mesh.setColorAt(i,color.setHex(rgb))
    if(timed)scheduled.push({i,rgb,shift,on:true})
  })
  scene.add(mesh)
  let last=-1
  return (z,night,rain,hour=20)=>{
    const h=Math.floor(hour)
    if(h!==last){
      last=h
      let changed=false
      for(const lamp of scheduled){
        const on=trading(lamp.shift,h)
        if(lamp.on===on)continue
        lamp.on=on
        mesh.setColorAt(lamp.i,color.setHex(on?lamp.rgb:0))
        changed=true
      }
      if(changed)mesh.instanceColor.needsUpdate=true
    }
    uniforms.streetZ.value=z
    mesh.visible=night>.002
    uniforms.focus.value=.32-.7*rain
    uniforms.strength.value=night*(.56+.04*rain)
  }
}

// Instanced foliage and bulbs use a shared gradient plus a per-instance
// tint. Branch tips pick up more of the yellow overhead light.
export function gradientGeometry(geo,foliage){
  const p=geo.getAttribute('position'),rgb=new Float32Array(p.count*3)
  for(let i=0;i<p.count;i++){
    const t=p.getY(i),x=p.getX(i),z=p.getZ(i)
    if(foliage){
      const light=.79+.37*t+.14*Math.sin(x*18+z*13)
      rgb[i*3]=light*(1+.14*t)
      rgb[i*3+1]=light
      rgb[i*3+2]=light*(1-.19*t)
    }else{
      const core=1-.65*t*t
      rgb[i*3]=.34+.66*core
      rgb[i*3+1]=.18+.82*core
      rgb[i*3+2]=core
    }
  }
  geo.setAttribute('color',new T.BufferAttribute(rgb,3))
  return geo
}

export function tintInstances(mesh,tones){
  const color=new T.Color()
  for(let i=0;i<mesh.count;i++)mesh.setColorAt(i,color.fromArray(tones[i]))
  return mesh
}
