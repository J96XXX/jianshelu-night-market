import {BufferAttribute,DoubleSide,Matrix4,MeshDepthMaterial,MeshDistanceMaterial,
 RGBADepthPacking,Vector3} from 'three'

// Three r171 normalizes set zero by itself. Restore its original mass once,
// then use the same bone matrices in position, normal, shadow and CPU paths.
function bindWeights(mesh){
 const a=mesh.geometry.attributes
 const sets=[[a.skinIndex,a.skinWeight]]
 let declarations='',mix=''
 for(let j=1;a['weights_'+j];j++){
  sets.push([a['joints_'+j],a['weights_'+j]])
  declarations+='attribute vec4 joints_'+j+',weights_'+j+';\n'
  for(const c of 'xyzw'){
   const w='weights_'+j+'.'+c
   mix+='if('+w+'>0.) extra+=getBoneMatrix(joints_'+j+'.'+c+')*'+w+';\n'
  }
 }
 if(sets.length===1)return
 const first=a.skinWeight
 for(let i=0;i<first.count;i++){
  let mass=1
  for(let j=1;j<sets.length;j++)for(let k=0;k<4;k++)mass-=sets[j][1].getComponent(i,k)
  if(!(mass>0&&first.getX(i)>0))throw Error('Survival 蒙皮权重无效')
  if(mass<1)for(let k=0;k<4;k++)first.setComponent(i,k,mass*first.getComponent(i,k))
 }
 function inject(shader){
  shader.vertexShader=declarations+shader.vertexShader.replace('#include <skinbase_vertex>',`
   #include <skinbase_vertex>
   #ifdef USE_SKINNING
    if(weights_1.x>0.){
     mat4 extra=mat4(0.);
     `+mix+`
     boneMatX+=extra/skinWeight.x;
    }
   #endif`)
 }
 const base=new Vector3(),v=new Vector3(),m=new Matrix4()
 mesh.applyBoneTransform=function(i,target){
  const {bones,boneInverses}=this.skeleton
  base.copy(target).applyMatrix4(this.bindMatrix)
  target.setScalar(0)
  for(let j=0;j<sets.length;j++){
   const pair=sets[j]
   if(!pair[1].getX(i))break
   for(let k=0;k<4;k++){
    const w=pair[1].getComponent(i,k)
    if(!w)break
    const b=pair[0].getComponent(i,k)
    m.multiplyMatrices(bones[b].matrixWorld,boneInverses[b])
    target.addScaledVector(v.copy(base).applyMatrix4(m),w)
   }
  }
  return target.applyMatrix4(this.bindMatrixInverse)
 }
 mesh.customDepthMaterial=new MeshDepthMaterial({depthPacking:RGBADepthPacking,side:DoubleSide})
 mesh.customDistanceMaterial=new MeshDistanceMaterial({side:DoubleSide})
 for(const mat of [mesh.material,mesh.customDepthMaterial,mesh.customDistanceMaterial]){
  mat.onBeforeCompile=inject
  mat.customProgramCacheKey=()=>mesh.name+'-skin-'+sets.length
 }
}

// All motifs live in the rest pose. Vertex colors also work in GLB viewers.
const tone=`{
 vec3 ink=vColor.rgb;
 vec3 p=vRest.xyz;
 float zone=floor(vRest.w+.5),x=abs(p.x),h=p.y,z=p.z;
 if(zone==1.){
   float hem=abs(h-1.04), stripe=abs(h-1.36);
   float light=dot(ink,vec3(.28,.6,.12));
   if(style>0.){
     ink=diffuse*(.35+2.85*light);
     if(style==2.)ink=mix(ink,vec3(.022,.055,.083),smoothstep(1.38,1.4,h));
     if(style==3.&&stripe<.024||style==4.&&abs(stripe-.059)<.018)ink=vec3(.91,.73,.42);
   }
   if(z>.066 && x<.009)ink=mix(vec3(.062,.038,.026),vec3(.57,.38,.18),step(.57,fract(h*95.)));
   if(hem<.004&&x<.24)ink*=.48;
   if(x>.34&&abs(h-1.21)<.012)ink=vec3(.79,.51,.26);
 }else if(zone==2.){
   if(shoeOn>.5&&h>.041)ink=shoeTint*(.4+2.6*ink.r);
   if(h<.029)ink=vec3(.023,.018,.015);
 }else if(zone==3.&&z>.105){
   vec2 eye=(p.xy-vec2(.0334*sign(p.x),1.7235))*100.;
   float d=length(eye);
   ink=mix(vec3(.18,.07,.022),vec3(.009,.004,.002),smoothstep(.46,.64,d));
   ink=mix(vec3(.009),ink,smoothstep(.21,.29,d));
   ink=mix(ink,vec3(.79,.71,.61),smoothstep(.60,.65,d));
   ink+=.93*(1.-smoothstep(.044,.102,length(eye-vec2(-.16,.21))));
 }else if(zone==4.&&z>.086){
   float lip=length(vec2(x*39.,(h-1.654-.06*x)*134.));
   ink=mix(ink,vec3(.34,.064,.05),.82*(1.-smoothstep(.74,1.1,lip)));
   ink=mix(ink,vec3(.54,.1,.074),.22*(1.-smoothstep(.004,.033,length(vec2(x-.052,h-1.695)))));
 }else if(zone==5.){
   ink*=.78+.42*smoothstep(1.68,1.88,h)+.082*sin(840.*p.x+175.*h+510.*z);
 }else if(zone==6.&&z<-.225){
   if(abs(h-1.26)<.006)ink=vec3(.067,.046,.031);
   if(h>1.28&&h<1.34&&x<.049)ink=abs(x+.45*(h-1.31)-.023)<.006?vec3(.9,.63,.27):vec3(.047,.037,.027);
 }
 diffuseColor.rgb=ink;
}`

export function dressSurvival(meshes,uniforms){
 for(const mesh of meshes){
  bindWeights(mesh)
  const geometry=mesh.geometry,mat=mesh.material
  const region=new Uint8Array(geometry.attributes.position.count)
  for(const [name,first,n] of mesh.userData.regions){
   const id={Jacket:1,Shoes:2,Eye:3,Body3:4,Hair:5,Backpack:6}[name]||0
   region.fill(id,first,first+n)
  }
  geometry.setAttribute('region',new BufferAttribute(region,1))
  const inject=mat.onBeforeCompile
  mat.onBeforeCompile=shader=>{
   inject(shader)
   Object.assign(shader.uniforms,uniforms)
   shader.vertexShader='attribute float region; varying vec4 vRest;\n#ifndef USE_SKINNING\nattribute vec3 sleeveRest;\n#endif\n'+shader.vertexShader
    .replace('#include <begin_vertex>','#include <begin_vertex>\n#ifdef USE_SKINNING\nvRest=vec4(position,region);\n#else\nvRest=vec4(sleeveRest,region);\n#endif')
   shader.fragmentShader='varying vec4 vRest; uniform float style,shoeOn; uniform vec3 shoeTint;\n'+shader.fragmentShader
    .replace('#include <color_fragment>',tone)
  }
 }
}
