import * as T from 'three'
import {materialDetail} from './surfaceMaps.js'

// The three source meshes have only relative position targets. Average face
// normals at coincident rest vertices, keeping the two fin faces separate.
// Precompute the nine normal deltas once, without welding or reordering a
// single position. The eyes and line still sample their original vertices.
function swimNormals(g,fin){
  const p=g.attributes.position,faces=g.attributes.normal
  const ids=new Uint16Array(p.count),points=new Map()
  for(let j=0;j<p.count;j++){
    const key=p.getX(j)+','+p.getY(j)+','+p.getZ(j)+','+(fin[j]?Math.sign(faces.getX(j))*2+1:0)
    if(!points.has(key))points.set(key,points.size)
    ids[j]=points.get(key)
  }
  const sums=Array.from({length:points.size},()=>new T.Vector3())
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
  function frame(delta){
    const data=new Float32Array(p.array.length)
    const vertex=(out,j)=>{
      const i=3*j
      return out.set(p.array[i]+(delta?.[i]||0),p.array[i+1]+(delta?.[i+1]||0),p.array[i+2]+(delta?.[i+2]||0))
    }
    for(const n of sums)n.set(0,0,0)
    for(let j=0;j<p.count;j+=3){
      vertex(a,j);vertex(b,j+1);vertex(c,j+2)
      b.sub(a).cross(c.sub(a)).normalize()
      for(let k=j;k<j+3;k++){
        sums[ids[k]].add(b)
        b.toArray(data,k*3)
      }
    }
    for(const n of sums)n.normalize()
    for(let j=0;j<p.count;j++){
      const n=sums[ids[j]]
      a.fromArray(data,j*3)
      if(a.dot(n)>.24)a.lerp(n,fin[j]?.56:.88)
      if(a.lengthSq()<1e-9)a.fromBufferAttribute(faces,j)
      if(a.lengthSq()<1e-9)a.set(0,1,0)
      a.normalize().toArray(data,j*3)
    }
    return data
  }
  const rest=frame()
  g.morphAttributes.normal=g.morphAttributes.position.map(target=>{
    const n=frame(target.array)
    for(let j=0;j<n.length;j++)n[j]-=rest[j]
    return new T.BufferAttribute(n,3)
  })
  g.setAttribute('normal',new T.BufferAttribute(rest,3))
}

// Use the undeformed body in fish lengths, with the nose at +Z. Only
// view-space normals and reflections change as the swimmer bends.
const markings=`
uniform int speciesIndex;
uniform float fishDetail;
varying vec4 vFishRest;
float fishHash(vec2 cell){
  vec3 h=fract(cell.xyx*vec3(.1031,.103,.0973));
  h+=dot(h,h.yzx+33.33);
  return fract((h.x+h.y)*h.z);
}
float flecks(vec2 p,float coverage){
  vec2 c=floor(p);
  float rnd=fishHash(c);
  vec2 ctr=vec2(fishHash(c+7.3),fishHash(c-3.9))*.54+.23;
  return step(1.-coverage,rnd)*(1.-smoothstep(.06,.14,length(fract(p)-ctr)));
}
`

const skin=`
  vec2 q=vFishRest.zy;
  float fin=vFishRest.w;
  bool silver=speciesIndex==2;
  float halfDepth=(speciesIndex==1||speciesIndex==5)?.242:(speciesIndex==4?.174:.121);
  float spine=.012+.017*sin((q.x+.26)*4.6);
  float side=(q.y-spine)/halfDepth;
  float belly=1.-smoothstep(-.81,.07,side);
  float flank=(1.-fin)*smoothstep(-.38,-.23,q.x)*(1.-smoothstep(.20,.32,q.x));
  float lateral=flank*(1.-smoothstep(.002,.006,abs(q.y-spine)));

  // Offset half a scale every other row. Fade the crescents before they
  // fall below a pixel, especially on the fish coming up from the water.
  vec2 cells=q*vec2(45.,56.);
  float pixel=max(fwidth(cells.x),fwidth(cells.y));
  float relief=fishDetail*flank*(1.-smoothstep(.28,.92,pixel))*(silver?.13:1.);
  cells.x+=.5*mod(floor(cells.y),2.);
  float scatter=fishDetail>.5?fishHash(floor(cells)):.5;
  vec2 tile=fract(cells)-.5;
  float arc=length((tile-vec2(.21,0.))*vec2(.81,1.));
  float edge=1.-smoothstep(.015,.078,abs(arc-.43));
  float plate=(1.-smoothstep(.18,.52,arc))*.62-.54*edge;
  vec3 paint=diffuseColor.rgb;
  vec3 stripe=vec3(.75,.79,.69);
  float dorsal=smoothstep(-.05,.8,side);
  if(speciesIndex==0){
    // Yellow croaker, pale belly and warm gold stripe.
    paint=mix(paint,vec3(.94,.79,.43),belly*.52);
    paint=mix(paint,vec3(.39,.24,.072),dorsal*.62);
    stripe=vec3(1.,.69,.17);
  }else if(speciesIndex==1){
    // Sea bream, graphite bars tapering towards the belly.
    float bar=smoothstep(.24,.94,cos(q.x*59.+side*.62));
    paint=mix(paint,vec3(.44,.56,.56),belly*.76);
    paint*=1.-flank*bar*(.14+.43*smoothstep(-.65,.57,side));
    stripe=vec3(.31,.44,.48);
  }else if(silver){
    float ribbon=1.-smoothstep(.24,.68,abs(side+.035));
    paint=mix(vec3(.32,.49,.65),vec3(.78,.88,.95),ribbon+.18*belly*(1.-ribbon));
    paint*=1.-.42*dorsal;
    paint+=.044*cos(q.y*228.+sin(q.x*18.));
    stripe=vec3(.91,.98,1.);
  }else if(speciesIndex==3){
    paint=mix(paint,vec3(.57,.65,.56),.56*belly);
    paint=mix(paint,vec3(.07,.16,.135),dorsal*.62);
    float spots=flecks(q*vec2(19.,29.),.67)*smoothstep(-.28,.27,side);
    paint*=1.-.76*flank*spots;
    stripe=vec3(.16,.23,.19);
  }else if(speciesIndex==4){
    // Grouper. Irregular islands and ochre speckles cross the old palette
    // boundaries, including the dorsal fin and the caudal fan.
    vec2 p=q*vec2(35.,39.);
    float blotch=sin(p.x+.8*sin(p.y))+cos(1.13*p.y-.8*sin(p.x*.53))
               +.56*sin(p.x*1.87+p.y*1.4)+.23*sin(p.x*3.7-p.y*3.1);
    vec3 ochre=mix(vec3(.34,.115,.043),vec3(.68,.39,.145),belly);
    paint=mix(paint,ochre,.79);
    paint=mix(paint,vec3(.087,.032,.018),smoothstep(.12,.62,blotch)*.89);
    paint=mix(paint,vec3(.87,.59,.27),flecks(q*32.,.73)*.66);
    stripe=vec3(.52,.29,.125);
  }else{
    paint=mix(paint,vec3(.93,.57,.38),belly*.79);
    paint*=1.-.22*dorsal;
    paint=mix(paint,vec3(.19,.65,.77),flecks(q*vec2(25.,22.),.47)*flank*smoothstep(-.16,.38,side));
    stripe=vec3(.93,.52,.27);
  }
  paint=mix(paint,stripe,lateral*.59);
  float gill=abs(q.x-.279-.049*side*side-.012*side);
  paint*=1.-.30*(1.-smoothstep(.001,.008,gill))*(1.-smoothstep(.46,.86,abs(side)));
  paint*=1.+relief*(plate*.24+(scatter-.5)*.13);

  vec2 fan=q.x<-.24?q-vec2(-.267,-.017):q-vec2(.157,sign(q.y)*.055);
  float rayAngle=atan(fan.y,fan.x+.00001);
  float rays=.5+.5*cos(rayAngle*41.+length(fan)*12.);
  float web=fin*(1.-smoothstep(.12,.45,pixel))*(1.-rays);
  paint=mix(paint,paint*.57+vec3(.36,.32,.25),web*.73);
  paint*=1.-fin*.32*rays;
  diffuseColor.rgb=max(paint,vec3(.001));
  roughnessFactor=clamp((silver?.17:.255)+.11*fin+relief*(.10*edge-.085*scatter),.13,.49);
  metalnessFactor=silver?.60:.105+relief*.11;
`

const highlights=`
  // Perturb the *animated* normal by the relief of each scale. Derive
  // tangents from view-space positions, so the highlight follows the bend.
  if(fishDetail>.5){
    vec3 dxFish=dFdx(-vViewPosition),dyFish=dFdy(-vViewPosition);
    vec3 txFish=cross(dyFish,normal),tyFish=cross(normal,dxFish);
    float detFish=dot(dxFish,txFish);
    float hFish=.00074*(relief*plate+.3*web);
    vec3 dFish=dFdx(hFish)*txFish+dFdy(hFish)*tyFish;
    normal=normalize(normal-sign(detFish)*dFish/max(abs(detFish),1e-9));
  }
  vec3 lookFish=normalize(vViewPosition);
  float rim=pow(1.-clamp(dot(normal,lookFish),0.,1.),3.);
  vec3 reflection=reflect(-lookFish,normal);
  float band=pow(max(0.,1.-abs(reflection.y-.42)),silver?6.:11.);
  vec3 pearl=mix(vec3(.34,.57,.65),vec3(.85,.80,.60),belly);
  totalEmissiveRadiance+=pearl*(rim*.105+band*(silver?.42:.11)+web*.14);
`

export function finishFish(fish,rig){
  const g=fish.geometry,{position:p,color}=g.attributes
  const fin=new Uint8Array(p.count)
  for(let i=0;i<p.count;i+=3){
    let membrane=color.getZ(i)>0
    if(rig===2){
      // This rig stores the fin triangles in the back colour. Pick the
      // narrow tail and projecting dorsal/ventral webs in rest space.
      const x=(p.getX(i)+p.getX(i+1)+p.getX(i+2))/3
      const y=(p.getY(i)+p.getY(i+1)+p.getY(i+2))/3
      const z=(p.getZ(i)+p.getZ(i+1)+p.getZ(i+2))/3
      membrane=z<-.295||(Math.abs(y)>.144&&Math.abs(x)<.023)
    }
    if(membrane)fin.fill(1,i,i+3)
  }
  swimNormals(g,fin)
  g.setAttribute('finRegion',new T.BufferAttribute(fin,1))
  const kind={value:0}
  fish.material.onBeforeCompile=shader=>{
    shader.uniforms.fishDetail=materialDetail
    shader.uniforms.speciesIndex=kind
    shader.vertexShader='attribute float finRegion;\nvarying vec4 vFishRest;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vFishRest=vec4(position,finRegion);')
    shader.fragmentShader=markings+shader.fragmentShader
      .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n'+skin)
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+highlights)
  }
  return kind
}
