import {BufferGeometry,Color, Matrix4, Vector3, MeshDepthMaterial, MeshDistanceMaterial, RGBADepthPacking,
 SkinnedMesh, DoubleSide} from 'three'

// GLTFLoader normalizes its first four weights. Undo that scale, then accumulate
// the rest in the same matrix used by normals, vertex positions and shadows.
function extraWeights(shader){
 shader.vertexShader='attribute vec4 joints_1, weights_1;\n'+shader.vertexShader.replace(
  '#include <skinbase_vertex>',`#include <skinbase_vertex>
  #ifdef USE_SKINNING
   if(weights_1.x>0.){
    float remaining=1.-dot(weights_1,vec4(1.));
    boneMatX*=remaining; boneMatY*=remaining; boneMatZ*=remaining; boneMatW*=remaining;
    mat4 extra=getBoneMatrix(joints_1.x)*weights_1.x;
    if(weights_1.y>0.)extra+=getBoneMatrix(joints_1.y)*weights_1.y;
    if(weights_1.z>0.)extra+=getBoneMatrix(joints_1.z)*weights_1.z;
    if(weights_1.w>0.)extra+=getBoneMatrix(joints_1.w)*weights_1.w;
    boneMatX+=extra*(1./skinWeight.x);
   }
  #endif`)
}

const base=new Vector3(),v=new Vector3(),matrix=new Matrix4()
function applySkin(i,target){
 const {skinIndex,skinWeight,joints_1,weights_1}=this.geometry.attributes
 if(!weights_1.getX(i))return SkinnedMesh.prototype.applyBoneTransform.call(this,i,target)
 const {bones,boneInverses}=this.skeleton
 let rest=1
 for(let k=0;k<4;k++)rest-=weights_1.getComponent(i,k)
 base.copy(target).applyMatrix4(this.bindMatrix)
 target.setScalar(0)
 for(let k=0;k<8;k++){
  const weight=k<4?rest*skinWeight.getComponent(i,k):weights_1.getComponent(i,k-4)
  if(!weight)continue
  const joint=(k<4?skinIndex:joints_1).getComponent(i,k%4)
  matrix.multiplyMatrices(bones[joint].matrixWorld,boneInverses[joint])
  target.addScaledVector(v.copy(base).applyMatrix4(matrix),weight)
 }
 return target.applyMatrix4(this.bindMatrixInverse)
}

const depth=new MeshDepthMaterial({depthPacking:RGBADepthPacking,side:DoubleSide})
const distance=new MeshDistanceMaterial({side:DoubleSide})
depth.onBeforeCompile=distance.onBeforeCompile=extraWeights

// [complexion, hair, outer fabric, trousers, swimwear, trim]
const looks=[
 [0xf0b690,0x30202a,0xa74835,0x374563,0x007f89,0xffedc6],
 [0xb97350,0x14161e,0xefe2b8,0x3f534e,0xf25548,0xffcc52],
 [0xf5c59f,0x713425,0x387477,0x283441,0x3851af,0xfff4e2],
 [0xd79266,0x37221a,0x69724c,0x353e43,0xc63363,0xffd580],
 [0x99593a,0x201816,0x9c718f,0x323448,0xeba330,0x252941]
]

// Centimetres in the unposed FBX. No screen-space pattern can slide over a knee.
const paint=`{
 vec3 p=seamPoint.xyz;
 float region=floor(seamPoint.w+.5), x=abs(p.x), h=p.z;
 vec3 ink=skinTone;
 if(region<.5||(bathing>.5&&region>3.5&&region<4.5&&x<10.&&h>150.)){
  float stripe=abs(fract(h*.38)-.5);
  if(bathing>.5){
   // Opaque athletic two-piece with halter straps, high waist and piping.
   float upper=min(h-138.,154.6+.19*x-h);
   float strap=1.18-abs(x-(10.7-.23*(h-154.)));
   if(h>151.&&h<167.) upper=max(upper,strap);
   float lower=min(121.-h,h-94.-min(16.,1.04*x));
   float hem=max(upper,lower);
   float dotPrint=length(fract(vec2(p.x+.36*h+p.y*.55,h)*.23)-.5);
   vec3 printDye=mix(swim,edging,.77*(1.-smoothstep(.122,.156,dotPrint))*step(2.,mod(cutId,3.)));
   vec3 cloth=mix(edging,printDye,smoothstep(.55,.72,hem));
   ink=mix(skinTone,cloth,smoothstep(-.06,.08,hem));
   if(h<2.8||abs(h-7.)<1.3&&p.y<4.)ink=swim;
  }else{
   ink=h<124.?denim:jacket;
   if(h<21.||abs(h-123.)<2.6)ink=vec3(.052,.032,.023);
   if(h>125.&&h<158.){
    if(cutId<.5)ink=mix(jacket,edging,.82*(1.-smoothstep(.09,.13,stripe)));
    else if(cutId<1.5)ink=mix(jacket,denim,.86*step(146.,h+x*.48));
    else if(cutId<2.5)ink=mix(jacket,edging,.8*(1.-smoothstep(.3,.5,abs(x-8.))));
    else if(cutId<3.5)ink*=.84+.25*step(.2,sin(x*1.15+h*.7)+cos(p.y*.86+h));
    else ink=mix(jacket,edging,.85*(1.-smoothstep(.3,.45,abs(h-144.))));
   }
   if(abs(h-123.)<1.42&&x<2.9&&p.y<0.)ink=vec3(.56,.34,.12);
   if(abs(h-22.)<.48)ink=edging;
  }
 }else if(region<1.5&&p.y<0.){
  float dx=x-3.15;
  float cheek=1.-smoothstep(.4,2.7,length(vec2(dx-1.,h-181.7)));
  ink=mix(ink,vec3(.74,.13,.105),.18*cheek);
  float lip=length(vec2(x*.417,(h-178.10-.11*x)*1.31));
  if(p.y< -5.8)ink=mix(ink,vec3(.48,.053,.056),1.-smoothstep(.83,1.,lip));
  float brow=abs(h-187.05+.145*dx*dx-.19*dx);
  ink=mix(ink,hairTone,.94*(1.-smoothstep(.14,.32,brow))*(1.-smoothstep(1.74,2.26,abs(dx))));
 }else if(region>1.5&&region<2.5){
  ink=hairTone*(.78+.38*smoothstep(170.,197.,h)+.072*sin(22.*x+.32*h));
 }else if(region>2.5&&region<3.5){
  ink=hairTone*.42;
 }else if(region>4.5){
  vec2 eye=vec2(x-3.1,h-185.08);
  ink=mix(vec3(.91,.84,.76),vec3(.074,.038,.019),1.-smoothstep(.61,.69,length(eye)));
  ink=mix(ink,vec3(.009),1.-smoothstep(.3,.39,length(eye)));
  ink+=vec3(.87)*(1.-smoothstep(.08,.15,length(eye-vec2(-.22,.25))));
 }
 diffuseColor.rgb=ink*diffuse;
}`

// Cache one position buffer per silhouette. All skin, seam and index buffers
// still belong to the template. Shape adjustments stay clear of the eye sockets.
const shapes=new WeakMap()
function silhouette(source,id){
 let cache=shapes.get(source)
 if(!cache){cache=[];shapes.set(source,cache)}
 if(cache[id])return cache[id]
 const g=new BufferGeometry()
 for(const [name,a] of Object.entries(source.attributes))g.setAttribute(name,a)
 g.setIndex(source.index)
 const {position,_cut}=source.attributes
 const pos=position.clone()
 const [hair,cheek,waist]=[[.92,.95,1.03],[1.22,1.07,.96],[.73,.99,.98],
  [1.04,.93,1.05],[1.32,1.05,1]][id]
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
  const part=_cut.getW(i),h=_cut.getZ(i)*.01-1
  if(part===2){
   const lock=Math.max(0,Math.min(1,(190-h)/12))
   pos.setXYZ(i,x*(1+.24*(hair-1)),y-.009*Math.max(0,187-h)*(hair-1)*lock,
    z-.018*(hair-1)*lock)
  }else if(part===1){
   pos.setX(i,x*(1+(cheek-1)*Math.max(0,1-Math.abs(h-178)/6)))
  }else if(part===0){
   const taper=1+(waist-1)*Math.max(0,1-Math.abs(h-124)/20)
   pos.setXYZ(i,x*taper,y,z*taper)
  }
 }
 g.setAttribute('position',pos)
 cache[id]=g
 return g
}

export const guestLooks=[5,9,10,14,19]
export function dressGuest(model,index){
 const mesh=model.getObjectByName('ArmyGuest')
 const material=mesh.material
 const variant=guestLooks.includes(index)?guestLooks.indexOf(index):Math.abs(index)%looks.length
 mesh.geometry=silhouette(mesh.geometry,variant)
 const colors=looks[variant].map(hex=>({value:new Color(hex)}))
 const [skinTone,hairTone,jacket,denim,swim,edging]=colors
 const bathing={value:0},cutId={value:variant}
 mesh.customDepthMaterial=depth
 mesh.customDistanceMaterial=distance
 mesh.applyBoneTransform=applySkin
 material.color.set(0xffffff)
 material.customProgramCacheKey=()=> 'coast-cotton-1'
 material.onBeforeCompile=shader=>{
  extraWeights(shader)
  Object.assign(shader.uniforms,{skinTone,hairTone,jacket,denim,swim,edging,bathing,cutId})
  shader.vertexShader='attribute vec4 _cut; varying vec4 seamPoint;\n'+shader.vertexShader
    .replace('#include <begin_vertex>',`#include <begin_vertex>
      seamPoint=vec4((_cut.xyz-vec3(6000.,2000.,100.))*.01,_cut.w);`)
  shader.fragmentShader=`varying vec4 seamPoint;
   uniform vec3 skinTone,hairTone,jacket,denim,swim,edging;
   uniform float bathing,cutId;\n`+shader.fragmentShader.replace('#include <color_fragment>',paint)
 }
 return function setBeach(on){
  bathing.value=+!!on
  model.userData.beach=!!on
 }
}
