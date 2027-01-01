import {last} from './footwear.js'
import {dressHuman} from './human.js'
import {normalTile,repeatMap,tileNoise,vertexFinish} from './personSurface.js'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {skatePose} from './skatepose.js'
import * as T from 'three'
import {motionRig} from './motion.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const {sin,cos,PI,abs,sqrt,max,min}=Math
const clamp=(x,a,b)=>min(b,max(a,x))
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
// Wear is fixed to the rest mesh, including the merged toe boxes. Vertex
// colour modulates the dye, so changing jacket colour never resets the patina.
function leatherFinish(g,polish){
 const p=g.attributes.position,rgba=new Uint8Array(p.count*4)
 for(let i=0;i<p.count;i++){
  const w=clamp(polish(p.getX(i),p.getY(i),p.getZ(i)),0,1)
  rgba[4*i]=229+26*w
  rgba[4*i+1]=229+21*w
  rgba[4*i+2]=229+13*w
  rgba[4*i+3]=255-91*w
 }
 return g.setAttribute('color',new T.BufferAttribute(rgba,4,true))
}
function sleeveWear(x,y,z){
 const edge=smooth(.981,.841,y)
 const outside=smooth(.176,.246,abs(x))
 const back=smooth(-.028,.047,z)
 const elbow=smooth(1.055,1.15,y)*smooth(1.27,1.15,y)*(.25*outside+.75*back)
 return edge*(.76+.24*outside)+elbow
}

function leatherMaps(size){
 const h=new Float32Array(size*size)
 const base=new Uint8Array(size*size*4),rough=new Uint8Array(base.length)
 const grain=tileNoise(24,28,301),pores=tileNoise(size,size,109)
 const panels=tileNoise(5,5,73),drape=tileNoise(3,3,441)
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=x/size,v=y/size,i=y*size+x
  const crease=sin(2*PI*(3*v+.78*drape(u,v))) + .6*sin(2*PI*(2*u-2*v+.57*panels(u,v)))
  const pebble=grain(u,v),pore=pores(u,v)
  const ridge=1-abs(pebble*2-1)
  const scuff=panels(u+.4,v+.5)-.5
  h[i]=crease*.47+ridge*.135+(pore-.5)*.075
  const value=205+13*crease+11*(pebble-.5)+22*scuff+10*(pore-.5)
  base[i*4]=base[i*4+1]=base[i*4+2]=Math.round(value)
  rough[i*4+1]=Math.round(129-10*crease-28*scuff-14*ridge+12*(pore-.5))
  base[i*4+3]=rough[i*4+3]=255
 }
 return {map:repeatMap(base,size,true),roughnessMap:repeatMap(rough,size),
  normalMap:normalTile(h,size,1.45)}
}

// Interlocking jersey loops on the tee, diagonal twill ridges on the jeans.
// All frequencies are integral so neighbouring tiles meet. The mip chain
// filters out the weave first, leaving the larger folds at walking distance.
function clothMaps(twill,size){
 const height=new Float32Array(size*size),rough=new Uint8Array(size*size*4)
 const fold=tileNoise(twill?4:3,3,twill?591:726),fiber=tileNoise(size,size,205)
 const count=size/4
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=x/size,v=y/size,i=y*size+x,a=2*PI*u*count,b=2*PI*v*count
  const f=fold(u,v),grain=fiber(u,v)-.5
  const weave=twill
   ?.66*cos(a+b)+.34*sin(a)*sin(b)
   :.55*cos(a+.72*sin(b))+.45*cos(b+1.3*cos(a))
  const drape=.62*f+.19*sin(2*PI*(u*3+f))
  height[i]=drape+.127*weave+.054*grain
  rough[i*4]=rough[i*4+2]=Math.round(229+11*f+8*weave+9*grain)
  rough[i*4+1]=Math.round((twill?220:235)-23*weave-12*f+9*grain)
  rough[i*4+3]=255
 }
 const albedo=rough.slice()
 for(let i=0;i<albedo.length;i+=4)albedo[i+1]=albedo[i]
 return {map:repeatMap(albedo,size,true),normalMap:normalTile(height,size,1.8),roughnessMap:repeatMap(rough,size)}
}

let cachedMats=null
function getMaterials(){
 if(cachedMats)return cachedMats
 const compact=globalThis.matchMedia?.('(pointer: coarse)').matches||(globalThis.navigator?.deviceMemory||8)<=4
 const size=compact?128:256
 const leather=leatherMaps(size)
 const leatherMat=vertexFinish(new T.MeshPhysicalMaterial({
  color:0x303137,...leather,normalScale:new T.Vector2(.53,.53),
  roughness:.97,metalness:0,clearcoat:.32,clearcoatRoughness:.35,
  sheen:.11,sheenColor:new T.Color(0x464b56),sheenRoughness:.6,
  envMapIntensity:1.02
 }))
 const zipToothMat=new T.MeshStandardMaterial({
  vertexColors:true,metalness:.83,roughness:.31,envMapIntensity:1.13,side:T.DoubleSide
 })
 const stitchMat=new T.MeshStandardMaterial({color:0x373840,roughness:.79,side:T.DoubleSide})
 const bootMat=vertexFinish(new T.MeshPhysicalMaterial({
  color:0x1c1e24,normalMap:leather.normalMap,roughnessMap:leather.roughnessMap,
  normalScale:new T.Vector2(.32,.32),roughness:1,metalness:0,
  clearcoat:.28,clearcoatRoughness:.39,envMapIntensity:.95
 }))
 const cottonMat=new T.MeshPhysicalMaterial({
  color:0xf7f7f4,...clothMaps(false,size),normalScale:new T.Vector2(.32,.32),
  roughness:.98,sheen:.36,sheenColor:new T.Color(0xffffff),
  sheenRoughness:.76,envMapIntensity:.72
 })
 const trouserMat=new T.MeshPhysicalMaterial({
  color:0x1d1f26,...clothMaps(true,size),normalScale:new T.Vector2(.45,.45),
  roughness:.96,sheen:.19,sheenColor:new T.Color(0x525766),
  sheenRoughness:.8,envMapIntensity:.75
 })
 const metalMat=new T.MeshStandardMaterial({color:0xd8dfe8,metalness:.92,roughness:.255,envMapIntensity:1.18})
 const beltMat=new T.MeshStandardMaterial({color:0x141518,normalMap:leather.normalMap,
  normalScale:new T.Vector2(.26,.26),roughness:.49,envMapIntensity:.93})
 const soleMat=new T.MeshStandardMaterial({color:0x111216,roughness:.88,metalness:.02})
 const lensMat=new T.MeshPhysicalMaterial({
  color:0xeef4ff,transparent:true,opacity:.06,roughness:.13,metalness:0,
  ior:1.48,specularIntensity:.73,clearcoat:.24,clearcoatRoughness:.17,envMapIntensity:.88,depthWrite:false,side:T.DoubleSide,forceSinglePass:true
 })
 const helmetMat=new T.MeshPhysicalMaterial({
  color:0x1a1d24,normalMap:leather.normalMap,normalScale:new T.Vector2(.085,.085),
  roughness:.46,metalness:.12,clearcoat:.45,clearcoatRoughness:.25,envMapIntensity:1.03
 })
 // Smoked polycarbonate stays opaque. Let the curved surface provide
 // grazing reflections without the former second near-mirror lobe.
 const visorMat=new T.MeshPhysicalMaterial({
  color:0x111923,roughness:.19,metalness:0,ior:1.58,specularIntensity:.74,
  clearcoat:.28,clearcoatRoughness:.15,envMapIntensity:.86
 })
 cachedMats={leatherMat,zipToothMat,stitchMat,bootMat,cottonMat,trouserMat,metalMat,beltMat,soleMat,lensMat,helmetMat,visorMat}
 return cachedMats
}

function skinnedTube(rings,seg,weightFn,options={}){
 const {arcStart=0,arcLen=PI*2,closed=true,capBottom=false,capTop=false,uvU=1,uvV=1,deform=null}=options
 const pos=[],uvs=[],si=[],sw=[],idx=[]
 // Duplicate the seam at U=1, evaluating the deformation at angle 0 on
 // both sides (the wrinkle function itself need not be periodic).
 const cols=seg+1
 for(let j=0;j<rings.length;j++){
  const r=rings[j]
  const v=(r.y-rings[0].y)/(rings[rings.length-1].y-rings[0].y)*uvV
  for(let i=0;i<cols;i++){
   const t=i/seg
   const ang=arcStart+(closed&&i===seg?0:t*arcLen)
   const f=r.fold?1+r.fold*(sin(5*ang+j*.8)+.4*cos(9*ang-j*.3)):1
   let x=(r.cx||0)+cos(ang)*r.rx*f
   let z=(r.cz||0)+sin(ang)*r.rz*f
   if(deform){
    const d=deform(x,r.y,z,ang,j)
    if(d){x+=d[0];z+=d[1]}
   }
   pos.push(x,r.y,z)
   uvs.push(t*uvU,v)
   const w=weightFn(x,r.y,z,ang,j)
   let sum=w[1]+w[3]+w[5]+w[7];if(sum<.0001)sum=1
   si.push(w[0],w[2],w[4],w[6])
   sw.push(w[1]/sum,w[3]/sum,w[5]/sum,w[7]/sum)
  }
 }
 for(let j=0;j<rings.length-1;j++){
  for(let i=0;i<seg;i++){
   const a=j*cols+i,c=a+cols
   const bIdx=a+1,dIdx=c+1
   idx.push(a,c,dIdx,dIdx,bIdx,a)
  }
 }
 const addCap=(ring,ringIdx,isTop)=>{
  const cIdx=pos.length/3
  pos.push(ring.cx||0,ring.y,ring.cz||0)
  uvs.push(.5,.5)
  const w=weightFn(ring.cx||0,ring.y,ring.cz||0,0,ringIdx)
  let sum=w[1]+w[3]+w[5]+w[7];if(sum<.0001)sum=1
  si.push(w[0],w[2],w[4],w[6]);sw.push(w[1]/sum,w[3]/sum,w[5]/sum,w[7]/sum)
  // Give the cap a planar chart. Copy the rim weights exactly.
  const base=pos.length/3
  for(let i=0;i<cols;i++){
   const k=ringIdx*cols+i
   const x=pos[3*k],z=pos[3*k+2]
   pos.push(x,ring.y,z)
   uvs.push(.5+(x-(ring.cx||0))/(2*PI*ring.rx),.5+(z-(ring.cz||0))/(2*PI*ring.rz))
   for(let j=4*k;j<4*k+4;j++){si.push(si[j]);sw.push(sw[j])}
  }
  for(let i=0;i<seg;i++){
   const a=base+i,b=a+1
   if(isTop)idx.push(cIdx,b,a)
   else idx.push(cIdx,a,b)
  }
 }
 if(capBottom)addCap(rings[0],0,false)
 if(capTop)addCap(rings[rings.length-1],rings.length-1,true)
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
 geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(si,4))
 geo.setAttribute('skinWeight',new T.Float32BufferAttribute(sw,4))
 geo.setIndex(idx)
 geo.computeVertexNormals()
 const testI=Math.floor(rings.length/2)*cols
 const nAttr=geo.attributes.normal
 const rMid=rings[Math.floor(rings.length/2)]
 const outX=pos[testI*3]-(rMid.cx||0),outZ=pos[testI*3+2]-(rMid.cz||0)
 if(outX*nAttr.getX(testI)+outZ*nAttr.getZ(testI)<0){
  const arr=geo.index.array
  for(let k=0;k<arr.length;k+=3){const tmp=arr[k+1];arr[k+1]=arr[k+2];arr[k+2]=tmp}
  geo.index.needsUpdate=true
  geo.computeVertexNormals()
 }
 if(closed){
  const left=new T.Vector3(),right=new T.Vector3()
  for(let j=0;j<rings.length;j++){
   const a=j*cols,b=a+seg
   left.fromBufferAttribute(nAttr,a).add(right.fromBufferAttribute(nAttr,b)).normalize()
   nAttr.setXYZ(a,left.x,left.y,left.z)
   nAttr.setXYZ(b,left.x,left.y,left.z)
  }
 }
 return geo
}

function staticGeo(geo,x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1){
 const g=geo.index?geo.toNonIndexed():geo.clone()
 g.scale(sx,sy,sz)
 if(rx)g.rotateX(rx)
 if(ry)g.rotateY(ry)
 if(rz)g.rotateZ(rz)
 g.translate(x,y,z)
 if(!g.attributes.normal)g.computeVertexNormals()
 if(!g.attributes.uv)g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count*2),2))
 return g
}

function buildGlassesGroup(metalMat,lensMat){
 const g=new T.Group()
 g.name='hero_glasses'
 const eyeY=.071,eyeZ=-.106,eyeX=.032,rimR=.023
 const mList=[],lList=[]
 for(const s of [-1,1]){
  // Slim round wire rim
  mList.push(staticGeo(new T.TorusGeometry(rimR,.00125,8,28),s*eyeX,eyeY,eyeZ))
  // Clear glass lens
  lList.push(staticGeo(new T.CircleGeometry(rimR-.0008,24),s*eyeX,eyeY,eyeZ))
  // Endpiece lug extending outward past temple so arm clears cheekbones cleanly
  mList.push(staticGeo(new T.BoxGeometry(.012,.0020,.0022),s*(eyeX+rimR+.005),eyeY+.003,eyeZ+.001))
  // Curved wire temple arm reaching back over ear
  const armCurve=new T.CatmullRomCurve3([
   new T.Vector3(s*(eyeX+rimR+.010),eyeY+.003,eyeZ+.001),
   new T.Vector3(s*.082,eyeY+.002,-.052),
   new T.Vector3(s*.086,eyeY-.001,.004),
   new T.Vector3(s*.084,eyeY-.015,.022)
  ])
  mList.push(staticGeo(new T.TubeGeometry(armCurve,14,.00115,6,false)))
  // Nose pad arm & pad resting against nose bridge
  mList.push(staticGeo(new T.BoxGeometry(.0024,.0052,.0014),s*(eyeX-rimR+.0015),eyeY-.002,eyeZ+.005,0,-s*.45,0))
 }
 // Delicate arched wire bridge
 mList.push(staticGeo(new T.TorusGeometry(.0098,.0012,6,14,PI),0,eyeY+.003,eyeZ))
 g.add(new T.Mesh(mergeGeometries(mList),metalMat))
 g.add(new T.Mesh(mergeGeometries(lList),lensMat))
 return g
}

function buildHelmetGroup(helmetMat,visorMat,metalMat){
 const g=new T.Group()
 g.name='hero_helmet'
 const shell=new T.Mesh(new T.SphereGeometry(.146,28,20),helmetMat)
 shell.scale.set(1.01,1.07,1.15)
 shell.position.set(0,.088,.004)
 g.add(shell)
 const chin=new T.Mesh(new T.CylinderGeometry(.116,.106,.095,22,1,false,-PI*.42,PI*.84),helmetMat)
 chin.position.set(0,.014,-.024)
 chin.rotation.x=.12
 g.add(chin)
 const chinCap=new T.Mesh(new T.SphereGeometry(.094,18,12),helmetMat)
 chinCap.scale.set(1.08,.56,.88)
 chinCap.position.set(0,-.016,-.068)
 g.add(chinCap)
 const visor=new T.Mesh(new T.SphereGeometry(.143,26,16,PI*.5-1.1,2.2,PI*.34,PI*.30),visorMat)
 visor.scale.set(1.02,1.04,1.18)
 visor.position.set(0,.084,-.008)
 visor.rotation.y=PI
 g.add(visor)
 for(const s of [-1,1]){
  const hinge=new T.Mesh(new T.CylinderGeometry(.018,.018,.012,12),metalMat)
  hinge.rotation.z=PI/2
  hinge.position.set(s*.147,.082,-.010)
  g.add(hinge)
 }
 const vent=new T.Mesh(new T.BoxGeometry(.058,.014,.012),metalMat)
 vent.position.set(0,-.009,-.164)
 g.add(vent)
 return g
}

function buildBootGroup(side,bootMat,soleMat,metalMat){
 const g=new T.Group()
 const cuff=new T.CylinderGeometry(.051,.047,.078,18)
 const collar=new T.TorusGeometry(.05,.0055,6,20)
 const upper=leatherFinish(mergeGeometries([
  staticGeo(last(side)),staticGeo(cuff,0,.042,.006,0,0,0,1,1,1.14),
  staticGeo(collar,0,.08,.006,PI/2,0,0,1,1.13,1)
 ]),(x,y,z)=>smooth(-.087,-.162,z)*(.74+.26*smooth(-.055,-.017,y))+.22*smooth(.035,.082,y))
 g.add(new T.Mesh(upper,bootMat))
 const rubber=[staticGeo(last(side,true))],eyelets=[]
 for(let i=0;i<5;i++){
   const z=-.101+.014*i,y=-.002+i*.011
   for(const s of [-1,1]){
     eyelets.push(staticGeo(new T.TorusGeometry(.0041,.0013,4,8),s*.028,y-.005,z,1.16))
     const path=new T.CatmullRomCurve3([
      new T.Vector3(s*.029,y-.004,z),new T.Vector3(0,y+.009+s*.001,z+.008),
      new T.Vector3(-s*.029,y+.006,z+.014)])
     rubber.push(staticGeo(new T.TubeGeometry(path,5,.0027,5)))
   }
 }
 g.add(new T.Mesh(mergeGeometries(rubber),soleMat),new T.Mesh(mergeGeometries(eyelets),metalMat))
 return g
}

// Tailored triangular-tapered biker lapel (sleek, NOT a flat floating rectangle!)
// Build the view model once in the existing weapon frame. Copy the right
// hand before flexing it, so world poses and shared hm08 geometry stay intact.
export function firstPersonArm(hero){
 const source=hero.root.getObjectByName('hm08_r')
 const hand=source.geometry.clone(),p=hand.attributes.position
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),length=-p.getY(i),z=p.getZ(i)
  // In wrist space -Y runs towards the fingers, -Z towards the thumb.
  // Roll the distal fingers around the grip, leaving the thumb opposed.
  const thumb=smooth(.041,.057,-z)
  const reach=.087+.009*thumb
  const arc=max(0,length-reach)/.036*(1-.96*thumb)
  const radius=.038+x+.027*smooth(.01,.14,length)
  p.setXYZ(i,radius*cos(arc),-.063-.82*z+.021*smooth(0,.079,length),
    .064-min(length,reach)-radius*sin(arc))
 }
 hand.computeVertexNormals()
 const palm=new T.Mesh(hand,source.material)
 palm.name='fp_hand'
 const rings=[
  [.074,-.17],[.071,-.135],[.067,-.096],[.069,-.072],[.061,-.059],
  [.06,-.044],[.062,-.028],[.055,-.013],[.052,.038],[.046,.065],
  [.049,.069],[.049,.077],[.047,.08],[.045,.108],
  [.046,.111],[.045,.115],[.032,.116],[.031,.099]
 ]
 const sleeve=new T.LatheGeometry(rings.map(([r,y])=>new T.Vector2(r,y)),24)
 const guard=new T.Mesh(leatherFinish(sleeve,(x,y,z)=>
   smooth(.044,.116,y)*(.72+.25*smooth(-.039,.035,x))+ .13*smooth(-.02,.04,z)),
   getMaterials().leatherMat)
 guard.name='fp_guard'
 guard.rotation.x=-1.17
 guard.position.set(.037,-.121,.148)
 return [palm,guard]
}

export function makeHero(buildGuns){
 const {leatherMat,zipToothMat,stitchMat,bootMat,cottonMat,trouserMat,metalMat,beltMat,soleMat,lensMat,helmetMat,visorMat}=getMaterials()
 const root=new T.Group()
 root.rotation.order='YXZ'
 root.name='realistic_biker_hero'

 // Tightened anatomical proportions (shorter natural neck, head grounded cleanly onto shoulders)
 const mkBone=(name,parent,x,y,z)=>{const b=new T.Bone();b.name=name;b.position.set(x,y,z);parent.add(b);return b}
 const hips=mkBone('hips',root,0,.93,0)
 const spine=mkBone('spine',hips,0,.14,0)
 const chest=mkBone('chest',spine,0,.19,0)
 const neck=mkBone('neck',chest,0,.205,-.004)
 const head=mkBone('head',neck,0,.079,-.019)
 const shoulderL=mkBone('shoulderL',chest,-.175,.168,0)
 const upperArmL=mkBone('upperArmL',shoulderL,-.032,-.010,0)
 const forearmL=mkBone('forearmL',upperArmL,0,-.302,0)
 const handL=mkBone('handL',forearmL,0,-.276,0)
 const shoulderR=mkBone('shoulderR',chest,.175,.168,0)
 const upperArmR=mkBone('upperArmR',shoulderR,.032,-.010,0)
 const forearmR=mkBone('forearmR',upperArmR,0,-.302,0)
 const handR=mkBone('handR',forearmR,0,-.276,0)
 const thighL=mkBone('thighL',hips,-.102,-.04,0)
 const shinL=mkBone('shinL',thighL,0,-.42,0)
 const footL=mkBone('footL',shinL,0,-.39,0)
 const thighR=mkBone('thighR',hips,.102,-.04,0)
 const shinR=mkBone('shinR',thighR,0,-.42,0)
 const footR=mkBone('footR',shinR,0,-.39,0)

 const bones=[hips,spine,chest,neck,head,shoulderL,upperArmL,forearmL,handL,shoulderR,upperArmR,forearmR,handR,thighL,shinL,footL,thighR,shinR,footR]
 root.updateMatrixWorld(true)
 const skeleton=new T.Skeleton(bones)

 const torsoWeights=(x,y)=>{
  const t1=smooth(.93,1.10,y)
  const t2=smooth(1.12,1.30,y)
  return [0,max(0,1-t1),1,max(0,t1-t2),2,t2,0,0]
 }
 const armWeights=(isRight)=>(x,y)=>{
  const sh=isRight?10:6,fa=isRight?11:7,hd=isRight?12:8
  const chestW=smooth(.17,.08,abs(x))*(smooth(1.36,1.45,y))*.35
  const eBlend=smooth(1.182,1.03,y)
  const hBlend=smooth(.882,.815,y)
  return [2,chestW,sh,(1-eBlend)*(1-chestW),fa,eBlend*(1-hBlend),hd,hBlend]
 }
 const legWeights=(isRight)=>(x,y)=>{
  const th=isRight?16:13,sn=isRight?17:14,ft=isRight?18:15
  const hipW=smooth(.83,.95,y)*.55
  const kBlend=smooth(.54,.40,y)
  const aBlend=smooth(.13,.07,y)
  return [0,hipW,th,(1-kBlend)*(1-hipW),sn,kBlend*(1-aBlend),ft,aBlend]
 }
 const bindSkinned=(geo,mat)=>{
  const m=new T.SkinnedMesh(geo,mat)
  m.frustumCulled=false
  root.add(m)
  m.bind(skeleton)
  return m
 }

 // 1. White crew-neck t-shirt (clean soft drape)
 const teeGeo=skinnedTube([
  {y:.92,rx:.154,rz:.108},
  {y:1.00,rx:.162,rz:.114},
  {y:1.08,rx:.158,rz:.112,fold:.012},
  {y:1.17,rx:.168,rz:.118,fold:.010},
  {y:1.27,rx:.182,rz:.124,fold:.008},
  {y:1.38,rx:.184,rz:.118},
  {y:1.445,rx:.136,rz:.094},
  {y:1.465,rx:.074,rz:.072}
 ],24,torsoWeights,{uvU:2,uvV:1,capTop:true})
 bindSkinned(teeGeo,cottonMat)

 // Subtle ribbed white crew neckline
 const collarRing=new T.Mesh(new T.TorusGeometry(.066,.0085,10,24),cottonMat)
 collarRing.rotation.x=PI/2+.18
 collarRing.position.set(0,.198,-.008)
 chest.add(collarRing)

 // 2. Fitted polished black asymmetrical motorcycle jacket (torso + compression-folded sleeves + conformed hardware/stitching)
 const jRings=[
  {y:.950,rx:.177,rz:.127,fold:.006},
  {y:.992,rx:.180,rz:.130,fold:.007},
  {y:1.042,rx:.181,rz:.131,fold:.008},
  {y:1.095,rx:.180,rz:.130,fold:.008},
  {y:1.150,rx:.185,rz:.134,fold:.007},
  {y:1.215,rx:.194,rz:.140,fold:.006},
  {y:1.290,rx:.204,rz:.144,fold:.005},
  {y:1.355,rx:.209,rz:.141,fold:.005},
  {y:1.408,rx:.210,rz:.135,fold:.004},
  {y:1.456,rx:.180,rz:.112,fold:.003},
  {y:1.472,rx:.094,rz:.086,fold:0}
 ]
 const jacketTorsoGeo=skinnedTube(jRings,32,torsoWeights,{
  arcStart:-PI*.5+.37,arcLen:PI*2-.76,closed:false,uvU:1.6,uvV:1.3,
  deform:(x,y,z,ang)=>{
   const side=Math.pow(abs(cos(ang)),2.4)
   const ym=smooth(1.005,1.045,y)*smooth(1.23,1.15,y)
   if(side*ym<.01)return null
   const w=(sin((y-1.01)*64+sin(ang)*1.4)*.62+sin((y-1.01)*112-.8)*.38)*.0040*side*ym
   return [cos(ang)*w,sin(ang)*w]
  }
 })
 bindSkinned(leatherFinish(jacketTorsoGeo,(x,y)=>.48*smooth(.985,.941,y)+.22*smooth(1.40,1.47,y)),leatherMat)

 const sleeveGeos=[]
 for(const s of [-1,1]){
  sleeveGeos.push(skinnedTube([
   {y:.835,cx:s*.207,rx:.046,rz:.044},
   {y:.845,cx:s*.207,rx:.048,rz:.047},
   {y:.894,cx:s*.207,rx:.048,rz:.05,fold:.008},
   {y:.904,cx:s*.207,rx:.053,rz:.053,fold:.014},
   {y:.923,cx:s*.207,rx:.050,rz:.051,fold:.016},
   {y:.984,cx:s*.207,rx:.055,rz:.059,cz:-.005,fold:.012},
   {y:1.048,cx:s*.207,rx:.063,rz:.065,cz:-.004,fold:.014},
   {y:1.076,cx:s*.207,rx:.060,rz:.065,cz:.004,fold:.021},
   {y:1.1,cx:s*.207,rx:.059,rz:.067,cz:.009,fold:.015},
   {y:1.122,cx:s*.207,rx:.061,rz:.065,cz:.005,fold:.019},
   {y:1.155,cx:s*.207,rx:.058,rz:.061,fold:.012},
   {y:1.22,cx:s*.207,rx:.063,rz:.073,cz:-.005,fold:.011},
   {y:1.305,cx:s*.205,rx:.070,rz:.08,fold:.012},
   {y:1.363,cx:s*.202,rx:.076,rz:.087,fold:.010},
   {y:1.411,cx:s*.194,rx:.077,rz:.085,fold:.008},
   {y:1.443,cx:s*.179,rx:.066,rz:.066},
   {y:1.464,cx:s*.165,rx:.046,rz:.043},
   {y:1.47,cx:s*.155,rx:.019,rz:.021}
  ],20,armWeights(s>0),{
   uvU:1,uvV:1.2,capTop:true,capBottom:false,
   deform:(x,y,z,ang)=>{
    const inner=.45+.55*smooth(.35,-.85,sin(ang))
    const eMask=smooth(1.014,1.087,y)*smooth(1.21,1.14,y)*inner
    const wMask=smooth(.92,.95,y)*smooth(1.05,1.00,y)*.55
    const m=eMask+wMask
    if(m<.01)return null
    const w=(sin(y*76+s*ang*.7)*.65+sin(y*132-.6)*.35)*.0060*m
    return [cos(ang)*w,sin(ang)*w]
   }
  }))
 }
 bindSkinned(leatherFinish(mergeGeometries(sleeveGeos),sleeveWear),leatherMat)

 // Surface-conforming layered jacket detailing (exact torsoWeights -> zero floating or tearing on chest twist)
 function jacketLayer(list,material){
  const g=mergeGeometries(list)
  if(material===leatherMat)leatherFinish(g,(x,y,z)=>.47*smooth(-.1,-.15,z)+.24*smooth(1.29,1.42,y))
  const v=g.attributes.position,si=[],sw=[]
  for(let i=0;i<v.count;i++){
   const ws=torsoWeights(v.getX(i),v.getY(i))
   for(let j=0;j<8;j+=2){si.push(ws[j]);sw.push(ws[j+1])}
  }
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(si,4))
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(sw,4))
  bindSkinned(g,material)
 }
 const torsoSurf=(y,ang,off=0)=>{
  let rx=jRings[0].rx,rz=jRings[0].rz
  if(y>=jRings[jRings.length-1].y){
   rx=jRings[jRings.length-1].rx;rz=jRings[jRings.length-1].rz
  }else if(y>jRings[0].y){
   for(let i=0;i<jRings.length-1;i++){
    const a=jRings[i],b=jRings[i+1]
    if(y>=a.y&&y<=b.y){
     const t=(y-a.y)/(b.y-a.y)
     rx=a.rx+(b.rx-a.rx)*t;rz=a.rz+(b.rz-a.rz)*t
     break
    }
   }
  }
  const ca=cos(ang),sa=sin(ang)
  const nx=ca/rx,nz=sa/rz,nl=sqrt(nx*nx+nz*nz)||1
  return [ca*rx+(nx/nl)*off,y,sa*rz+(nz/nl)*off,nx/nl,nz/nl]
 }
 const surfPatch=(uSegs,vSegs,evalPt,withBack=false)=>{
  const pos=[],uvs=[],idx=[]
  const outG=[],inG=[],nG=[]
  for(let j=0;j<=vSegs;j++){
   const v=j/vSegs
   for(let i=0;i<=uSegs;i++){
    const u=i/uSegs
    const [y,ang,o0,o1]=evalPt(u,v)
    const p1=torsoSurf(y,ang,o1),p0=torsoSurf(y,ang,o0)
    outG.push([p1[0],p1[1],p1[2],u,v])
    inG.push([p0[0],p0[1],p0[2],u,v])
    nG.push([p1[3],p1[4]])
   }
  }
  const cols=uSegs+1
  const mid=Math.floor(vSegs/2)*cols+Math.floor(uSegs/2)
  const a0=outG[mid],b0=outG[mid+1]||outG[mid-1],c0=outG[mid+cols]||outG[mid-cols]
  const ux=b0[0]-a0[0],uy=b0[1]-a0[1],uz=b0[2]-a0[2]
  const vx=c0[0]-a0[0],vy=c0[1]-a0[1],vz=c0[2]-a0[2]
  const flip=((uy*vz-uz*vy)*nG[mid][0]+(ux*vy-uy*vx)*nG[mid][1])<0
  const pushQ=(pA,pB,pC,pD)=>{
   const base=pos.length/3
   for(const p of [pA,pB,pC,pD]){pos.push(p[0],p[1],p[2]);uvs.push(p[3],p[4])}
   if(flip)idx.push(base,base+3,base+2,base+2,base+1,base)
   else idx.push(base,base+1,base+2,base+2,base+3,base)
  }
  for(let j=0;j<vSegs;j++)for(let i=0;i<uSegs;i++){
   const a=j*cols+i,b=a+1,c=a+cols,d=c+1
   pushQ(outG[a],outG[b],outG[d],outG[c])
   if(withBack)pushQ(inG[a],inG[c],inG[d],inG[b])
  }
  for(let i=0;i<uSegs;i++){
   const a=i,b=i+1,tA=vSegs*cols+i,tB=tA+1
   pushQ(inG[a],inG[b],outG[b],outG[a])
   pushQ(outG[tA],outG[tB],inG[tB],inG[tA])
  }
  for(let j=0;j<vSegs;j++){
   const lA=j*cols,lB=lA+cols,rA=lA+uSegs,rB=rA+cols
   pushQ(inG[lA],outG[lA],outG[lB],inG[lB])
   pushQ(outG[rA],inG[rA],inG[rB],outG[rB])
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo.toNonIndexed()
 }
 const surfSnap=(y,ang,off,rad=.0056,ht=.0034)=>{
  const p=torsoSurf(y,ang,off)
  const g=new T.CylinderGeometry(rad*.86,rad,ht,10)
  const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(p[3],0,p[4]).normalize())
  const m=new T.Matrix4().compose(new T.Vector3(p[0],p[1],p[2]),q,new T.Vector3(1,1,1))
  g.applyMatrix4(m)
  return staticGeo(g)
 }
 const zipPull=(y,ang,off)=>{
  const p=torsoSurf(y,ang,off)
  const out=new T.Vector3(p[3],0,p[4]).normalize()
  const up=new T.Vector3(0,1,0)
  const tan=new T.Vector3().crossVectors(up,out).normalize()
  const basis=new T.Matrix4().makeBasis(tan,up,out)
  const m1=new T.Matrix4().makeTranslation(p[0],p[1],p[2]).multiply(basis)
  const slider=new RoundedBoxGeometry(.0076,.0115,.0052,1,.0011)
  slider.applyMatrix4(m1)
  const pull=new T.TorusGeometry(.0029,.0008,5,14)
  pull.scale(1,2.36,1)
  pull.rotateX(-.13)
  pull.translate(0,-.010,.0034)
  pull.applyMatrix4(m1)
  return [staticGeo(slider),staticGeo(pull)]
 }
 const zipRow=(y0,ang0,y1,ang1,teeth,width,offBase,toothH)=>{
  const dy=y1-y0,da=ang1-ang0
  const pS=torsoSurf((y0+y1)*.5,(ang0+ang1)*.5,offBase)
  const arcScale=sqrt(pS[0]*pS[0]+pS[2]*pS[2])||.16
  const len=sqrt(dy*dy+(da*arcScale)*(da*arcScale))||.05
  const py=-(da*arcScale)/len,pa=dy/len/arcScale
  // Dark recessed backing tape
  stitchGeos.push(surfPatch(1,4,(u,v)=>{
   const w=(u-.5)*width*1.35
   return [y0+dy*v+py*w,ang0+da*v+pa*w,offBase-.0012,offBase+.0006]
  }))
  // Dark woven tape shares the stitching batch. Tooth crowns catch light.
  const pos=[],uvs=[],idx=[],colors=[]
  const addBox=(yc,ac,halfLen,halfW,o0,o1)=>{
   const c00=torsoSurf(yc-dy/len*halfLen-py*halfW,ac-da/len*halfLen-pa*halfW,o0)
   const c10=torsoSurf(yc+dy/len*halfLen-py*halfW,ac+da/len*halfLen-pa*halfW,o0)
   const c11=torsoSurf(yc+dy/len*halfLen+py*halfW,ac+da/len*halfLen+pa*halfW,o0)
   const c01=torsoSurf(yc-dy/len*halfLen+py*halfW,ac-da/len*halfLen+pa*halfW,o0)
   const t00=torsoSurf(yc-dy/len*halfLen-py*halfW,ac-da/len*halfLen-pa*halfW,o1)
   const t10=torsoSurf(yc+dy/len*halfLen-py*halfW,ac+da/len*halfLen-pa*halfW,o1)
   const t11=torsoSurf(yc+dy/len*halfLen+py*halfW,ac+da/len*halfLen+pa*halfW,o1)
   const t01=torsoSurf(yc-dy/len*halfLen+py*halfW,ac-da/len*halfLen+pa*halfW,o1)
   const q=(A,B,C,D,crown=false)=>{
    const base=pos.length/3
    for(const P of [A,B,C,D]){
     pos.push(P[0],P[1],P[2]);uvs.push(0,0)
     if(crown)colors.push(.46,.386,.287)
     else colors.push(.16,.135,.11)
    }
    idx.push(base,base+1,base+2,base+2,base+3,base)
   }
   q(t00,t10,t11,t01,true)
   q(c00,c10,t10,t00);q(c10,c11,t11,t10);q(c11,c01,t01,t11);q(c01,c00,t00,t01)
  }
  const step=len/teeth,hl=step*.30,hw=width*.5
  for(let k=0;k<teeth;k++){
   const t=(k+.5)/teeth
   addBox(y0+dy*t,ang0+da*t,hl,hw,offBase,offBase+toothH)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g.toNonIndexed()
 }
 const doubleStitchArc=(yBase,ang0,ang1,vDip,count,off,rowGap=.0052)=>{
  const pos=[],uvs=[],idx=[]
  for(const rowOff of [0,rowGap]){
   for(let k=0;k<count;k++){
    const u0=(k+.15)/count,u1=(k+.75)/count
    const a0=ang0+(ang1-ang0)*u0,a1=ang0+(ang1-ang0)*u1
    const y0=yBase+vDip*sin(u0*PI)+rowOff,y1=yBase+vDip*sin(u1*PI)+rowOff
    const p0=torsoSurf(y0-.0008,a0,off),p1=torsoSurf(y1-.0008,a1,off)
    const p2=torsoSurf(y1+.0008,a1,off),p3=torsoSurf(y0+.0008,a0,off)
    const base=pos.length/3
    for(const P of [p0,p1,p2,p3]){pos.push(P[0],P[1],P[2]);uvs.push(0,0)}
    idx.push(base,base+2,base+1,base,base+3,base+2)
   }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g.toNonIndexed()
 }

 const lapelGeos=[],hwGeos=[],zipTeethGeos=[],stitchGeos=[]
 // Standing leather collar wrapping back/sides of neck cleanly above bright white crew-neck tee
 lapelGeos.push(surfPatch(26,8,(u,v)=>{
  const ang=-PI*.22+u*(PI*1.44)
  const y=1.452+v*.052
  return [y,ang,.0005+v*.002,.0075+v*.0045]
 },true))

 // Wide notched folded biker lapels with silver peak & collar snaps + front edge facings + shoulder epaulettes
 const lapelProf=(v)=>{
  const pts=[[0,.016],[.25,.16],[.55,.39],[.61,.46],[.67,.19],[.72,.45],[.95,.29],[1,.13]]
  for(let i=0;i<pts.length-1;i++){
   if(v>=pts[i][0]&&v<=pts[i+1][0]){
    const t=(v-pts[i][0])/(pts[i+1][0]-pts[i][0])
    return pts[i][1]+(pts[i+1][1]-pts[i][1])*t
   }
  }
  return .22
 }
 for(const s of [-1,1]){
  const edgeAng=-PI*.5+s*(s<0?.39:.37)
  // Wide notched folded lapel panel conforming tightly to upper chest
  lapelGeos.push(surfPatch(8,18,(u,v)=>{
   const y=1.212+v*.256
   const w=lapelProf(v)
   const ang=edgeAng+s*(.15*v+u*w-.04*sin(v*PI))
   const lift=.0015+.003*sin(u*PI)+v*.006*u
   const thick=.0078+.0018*(1-u)
   return [y,ang,lift,lift+thick]
  },true))
  // Silver lapel outer-peak snap & upper collar-tip snap
  hwGeos.push(surfSnap(1.356,edgeAng+s*.395,.0144,.0062,.0034))
  hwGeos.push(surfSnap(1.408,edgeAng+s*.362,.0159,.0057,.0034))
  // Front vertical placket facing framing the white crew-neck tee
  lapelGeos.push(surfPatch(2,6,(u,v)=>{
   const y=.950+v*.262
   const ang=edgeAng+s*(u*.13)
   return [y,ang,.0004,.0062]
  }))
  // Flush contoured shoulder epaulettes + silver snap buttons
  lapelGeos.push(staticGeo(new T.BoxGeometry(.094,.010,.034),s*.156,1.454,.004,0,0,-s*.24))
  hwGeos.push(staticGeo(new T.CylinderGeometry(.0058,.0058,.006,10),s*.120,1.462,-.002))
  // Front waist tabs with leather keeper loop & silver snap stud
  lapelGeos.push(surfPatch(6,2,(u,v)=>{
   const y=.956+v*.030*(.82+.18*u)
   const ang=edgeAng+s*(.01+u*.36)
   return [y,ang,.0005,.0070]
  }))
  lapelGeos.push(surfPatch(2,2,(u,v)=>{
   const y=.954+v*.034
   const ang=edgeAng+s*(.25+u*.05)
   return [y,ang,.0065,.0096]
  }))
  hwGeos.push(surfSnap(.971,edgeAng+s*.055,.0075,.0050,.0032))
  // Angled lower double zipped pockets (welt + brass zipper teeth + silver pull)
  const lowerPockets=[
   [1.012,edgeAng+s*.15,1.098,edgeAng+s*.54],
   [1.058,edgeAng+s*.19,1.142,edgeAng+s*.56]
  ]
  for(const [py0,pa0,py1,pa1] of lowerPockets){
   const dy=py1-py0,da=pa1-pa0
   const pM=torsoSurf((py0+py1)*.5,(pa0+pa1)*.5,.004)
   const rM=sqrt(pM[0]*pM[0]+pM[2]*pM[2])||.16
   const L=sqrt(dy*dy+(da*rM)*(da*rM))||.08
   const ny=-(da*rM)/L,na=dy/L/rM
   lapelGeos.push(surfPatch(2,5,(u,v)=>{
    const w=(u-.5)*.017
    return [py0+dy*v+ny*w,pa0+da*v+na*w,.0004,.0046]
   }))
   zipTeethGeos.push(zipRow(py0+dy*.05,pa0+da*.05,py1-dy*.05,pa1-da*.05,14,.0053,.0064,.0027))
   hwGeos.push(...zipPull(py0+dy*.10,pa0+da*.10,.0068))
  }
 }

 // Asymmetrical main front brass zipper tooth rows (both open halves) + silver slider & pull
 zipTeethGeos.push(zipRow(.960,-PI*.5-.382,1.212,-PI*.5-.402,37,.0065,.0078,.0027))
 zipTeethGeos.push(zipRow(.960,-PI*.5+.362,1.212,-PI*.5+.382,37,.0065,.0078,.0027))
 hwGeos.push(...zipPull(.976,-PI*.5-.384,.0084))

 // Diagonal chest zip pocket (hero's right chest) with leather welt, brass zipper teeth & silver pull
 {
  const cy0=1.225,ca0=-PI*.5-.544,cy1=1.319,ca1=-PI*.5-.98
  const dy=cy1-cy0,da=ca1-ca0
  const pM=torsoSurf((cy0+cy1)*.5,(ca0+ca1)*.5,.004)
  const rM=sqrt(pM[0]*pM[0]+pM[2]*pM[2])||.17
  const L=sqrt(dy*dy+(da*rM)*(da*rM))||.08
  const ny=-(da*rM)/L,na=dy/L/rM
  lapelGeos.push(surfPatch(2,5,(u,v)=>{
   const w=(u-.5)*.018
   return [cy0+dy*v+ny*w,ca0+da*v+na*w,.0004,.0048]
  }))
  zipTeethGeos.push(zipRow(cy0+dy*.05,ca0+da*.05,cy1-dy*.05,ca1-da*.05,16,.0061,.0070,.0029))
  hwGeos.push(...zipPull(cy0+dy*.10,ca0+da*.10,.0070))
 }

 // Tailored rear shoulder yoke with visible double stitching + vertical fitted back seams
 lapelGeos.push(surfPatch(20,3,(u,v)=>{
  const ang=.12+u*(PI-.24)
  const yBot=1.368-.030*sin(u*PI)
  const yTop=1.428-.008*sin(u*PI)
  return [yBot+(yTop-yBot)*v,ang,.0004,.0050]
 }))
 stitchGeos.push(doubleStitchArc(1.371,.15,PI-.15,-.030,22,.0060,.0055))
 for(const angS of [.44,PI-.44]){
  lapelGeos.push(surfPatch(2,7,(u,v)=>{
   const y=1.016+v*.336
   const ang=angS+(u-.5)*.032
   return [y,ang,.0004,.0034]
  }))
 }

 // Structured rear waist belt panel with side-back keepers & visible top/bottom double stitching
 lapelGeos.push(surfPatch(18,3,(u,v)=>{
  const ang=.14+u*(PI-.28)
  const dip=-.007*sin(u*PI)
  const y=.952+dip+v*(.066-dip*.5)
  return [y,ang,.0004,.0060]
 }))
 for(const angK of [.42,PI-.42]){
  lapelGeos.push(surfPatch(2,2,(u,v)=>{
   const y=.950+v*.070
   const ang=angK+(u-.5)*.055
   return [y,ang,.0058,.0088]
  }))
 }
 stitchGeos.push(doubleStitchArc(.956,.17,PI-.17,-.007,20,.0070,.0048))
 stitchGeos.push(doubleStitchArc(1.008,.17,PI-.17,-.003,20,.0070,.0048))

 jacketLayer(lapelGeos,leatherMat)
 jacketLayer(hwGeos,metalMat)
 jacketLayer(zipTeethGeos,zipToothMat)
 jacketLayer(stitchGeos,stitchMat)

 for(const s of [-1,1]){
  const cz=new T.Mesh(mergeGeometries([
   staticGeo(new T.BoxGeometry(.006,.068,.006),0,0,0),
   staticGeo(new T.BoxGeometry(.0045,.014,.003),s*.002,-.038,.003)
  ]),metalMat)
  cz.position.set(s*.047,-.233,.008)
  ;(s>0?forearmR:forearmL).add(cz)
 }

 // 3. Black leather belt & silver rectangular buckle
 const belt=new T.Mesh(new T.CylinderGeometry(.167,.172,.042,24),beltMat)
 belt.scale.set(1,1,.72)
 belt.position.set(0,.032,0)
 hips.add(belt)
 const buckle=new T.Mesh(new T.BoxGeometry(.056,.038,.012),metalMat)
 buckle.position.set(0,.032,-.124)
 hips.add(buckle)
 const bInner=new T.Mesh(new T.BoxGeometry(.038,.022,.014),beltMat)
 bInner.position.set(0,.032,-.125)
 hips.add(bInner)

 // 4. Seamless dark charcoal trousers
 const pelvisGeo=skinnedTube([
  {y:.787,rx:.116,rz:.084,cz:.014,fold:.01},
  {y:.823,rx:.161,rz:.115,cz:.011,fold:.012},
  {y:.88,rx:.174,rz:.124,fold:.012},
  {y:.95,rx:.166,rz:.118}
 ],22,()=>[0,1,0,0,0,0,0,0],{capBottom:true,uvU:1,uvV:.5})
 const legGeos=[pelvisGeo]
 for(const s of [-1,1]){
  const cx=s*.102
  legGeos.push(skinnedTube([
   {y:.115,cx,rx:.059,rz:.066,fold:.012},
   {y:.133,cx,rx:.062,rz:.068,fold:.017},
   {y:.146,cx,rx:.058,rz:.064,fold:.018},
   {y:.168,cx,rx:.064,rz:.067,fold:.025},
   {y:.21,cx,rx:.059,rz:.063,cz:.004,fold:.011},
   {y:.32,cx,rx:.071,rz:.081,cz:.018,fold:.012},
   {y:.369,cx,rx:.073,rz:.078,cz:.014,fold:.010},
   {y:.414,cx,rx:.067,rz:.072,cz:.004,fold:.018},
   {y:.447,cx,rx:.070,rz:.079,cz:-.005,fold:.026},
   {y:.475,cx,rx:.073,rz:.083,cz:-.009,fold:.015},
   {y:.51,cx,rx:.071,rz:.076,cz:-.006,fold:.024},
   {y:.55,cx,rx:.074,rz:.079,fold:.016},
   {y:.65,cx,rx:.084,rz:.092,cz:-.007,fold:.012},
   {y:.76,cx,rx:.099,rz:.107,fold:.015},
   {y:.83,cx:s*.095,rx:.099,rz:.119,cz:.005,fold:.011},
   {y:.875,cx:s*.086,rx:.096,rz:.117,cz:.006},
   {y:.924,cx:s*.078,rx:.094,rz:.107}
  ],22,legWeights(s>0),{uvU:1,uvV:1.6,capTop:true,
    deform:(x,y,z,a)=>{
     const fold=smooth(.36,.45,y)*smooth(.593,.496,y)*smooth(-.6,.72,sin(a))
     const stack=smooth(.13,.16,y)*smooth(.255,.18,y)
     const ridge=.0022*Math.pow(abs(cos(a)),22)+.0052*(fold+stack)*sin(119*y+2.3*cos(a))
     return [cos(a)*ridge,sin(a)*ridge]
    }}))
 }
 bindSkinned(mergeGeometries(legGeos),trouserMat)

 // 5. Boots & Anatomical Hands
 footL.add(buildBootGroup(-1,bootMat,soleMat,metalMat))
 footR.add(buildBootGroup(1,bootMat,soleMat,metalMat))
 const {scalp:hairGroup,face}=dressHuman(head,handL,handR,bindSkinned)
 head.scale.setScalar(.945)
 const frame=metalMat.clone()
 frame.color.setHex(0xc7a675)
 frame.metalness=.77
 const glassesGroup=buildGlassesGroup(frame,lensMat)
 const helmetGroup=buildHelmetGroup(helmetMat,visorMat,metalMat)
 helmetGroup.visible=false
 head.add(glassesGroup,helmetGroup)

 // 8. Props attachments
 const carry=new T.Group()
 handL.add(carry)
 const grip=new T.Group()
 grip.position.set(0,-.045,-.01)
 handR.add(grip)
 const guns=buildGuns(grip)

 function pose(t,phase,speed,ride,gun,aim,kick,jump,turn=0){
  const walk=min(1,speed/1.7),run=min(1,max(0,speed-2.2)/2.5)
  const breath=sin(t*2.1)*.006
  hips.quaternion.identity()
  hips.position.x=0
  spine.rotation.z=neck.rotation.y=head.rotation.z=0
  for(const limb of [thighL,shinL,footL,thighR,shinR,footR,forearmL,forearmR])limb.quaternion.identity()
  hips.position.y=ride?.88:.93-.044*walk*abs(sin(phase))+breath
  hips.position.z=ride?.14:0
  spine.rotation.x=ride?-.09:-run*.12-.024*walk+breath*1.2
  chest.rotation.x=ride?-.10:-run*.11-.024*walk-.035*jump+breath
  chest.rotation.y=ride?turn*.12:gun&&aim?.25:-.14*walk*cos(phase)
  spine.rotation.y=ride?turn*.05:gun&&aim?.10:-.06*walk*cos(phase)
  chest.rotation.z=ride?turn*.13:.028*walk*sin(phase)
  neck.rotation.x=-(chest.rotation.x+spine.rotation.x)*.45
  head.rotation.x=-(chest.rotation.x+spine.rotation.x)*.34
  head.rotation.y=-(chest.rotation.y+spine.rotation.y)+.055*sin(t*1.65)*(1-walk)
  // Smooth periodic blink from calm resting gaze
  const blinkCycle=t%4.1
  const blink=blinkCycle<.15?sin(blinkCycle/.15*PI):0
  face.morphTargetInfluences[0]=blink
  helmetGroup.visible=!!ride
  hairGroup.visible=!ride
  glassesGroup.visible=!ride
  shoulderL.rotation.set(0,0,0)
  shoulderR.rotation.set(0,0,0)
  for(const [hip,knee,ankle,s] of [[thighL,shinL,footL,-1],[thighR,shinR,footR,1]]){
   const st=sin(phase)*s
   const lift=max(0,cos(phase)*s)
   const bend=(.08+lift*(.66+.62*run))*walk
   hip.rotation.x=ride?1.30:(st*(.42+.30*run)+.10)*walk+.42*bend+jump*(s>0?.80:.18)
   knee.rotation.x=ride?-1.56:-bend-.62*jump
   ankle.rotation.x=-(hip.rotation.x+knee.rotation.x)*.85-.20*lift*walk
   hip.rotation.z=ride?s*.135:s*(.028+.02*walk)
  }
  for(const [sh,el,hd,s] of [[upperArmL,forearmL,handL,-1],[upperArmR,forearmR,handR,1]]){
   const armed=gun&&(s>0||aim||gun>1)
   sh.rotation.z=s*.14
   sh.rotation.y=0
   sh.rotation.x=-s*sin(phase)*(.40+.24*run)*walk-.06-.32*run
   el.rotation.x=.18+.66*run
   if(ride&&!(s>0&&armed&&aim)){
    sh.rotation.x=.54
    el.rotation.x=.96
    sh.rotation.z=s*.18
   }else if(armed){
    sh.rotation.x=(aim?1.24:.12)+kick*.18
    el.rotation.x=aim?.46:.82
    sh.rotation.y=s>0?-.22:-.68
    if(!aim&&s>0)sh.rotation.z=.32
    if(s<0)el.rotation.x+=.42
   }else if(kick>0&&s>0){
    sh.rotation.x=kick*1.62
    el.rotation.x=.38
   }
   hd.rotation.set(0,0,0)
  }
  grip.rotation.x=-upperArmR.rotation.x-forearmR.rotation.x+(aim?.04:-.63)+kick*.1
  grip.rotation.y=aim?-.045:0
  guns.forEach((g,i)=>g.visible=(!ride||aim)&&i+1===gun)
 }

 function carryPose(kind,eat){
  const bag=kind==='bag'
  upperArmL.rotation.x=bag?.06:.38+eat*.52
  upperArmL.rotation.z=-.24+eat*.18
  upperArmL.rotation.y=.22+eat*.21
  forearmL.rotation.x=bag?.08:1.12+eat*.78
  carry.rotation.set(-upperArmL.rotation.x-forearmL.rotation.x+eat*.45,0,-upperArmL.rotation.z)
  carry.position.set(-.018,-.048,-.020)
 }

 function posture(fall,flinch,windup,speaking,alert=0){
  root.rotation.x=fall*1.53
  chest.rotation.x+=flinch*.42-windup*.15
  chest.rotation.y+=windup*.52
  if(speaking)head.rotation.x+=.08*sin(speaking*12)
  if(fall>0){
   hips.position.y-=.72*fall
   hips.position.z=-.17*fall
   chest.rotation.x-=.17*fall
   head.rotation.x+=.23*fall
   for(const [hip,knee,s] of [[thighL,shinL,-1],[thighR,shinR,1]]){
    hip.rotation.z+=s*.17*fall
    hip.rotation.x+=(s<0?.44:.17)*fall
    knee.rotation.x-=(s<0?.76:.25)*fall
   }
   for(const [sh,el,s] of [[upperArmL,forearmL,-1],[upperArmR,forearmR,1]]){
    sh.rotation.z+=s*(s>0?.65:1.1)*fall
    sh.rotation.x=.08
    el.rotation.x=.33*fall
   }
  }else if(windup>0||flinch>0){
   for(const [sh,el,s] of [[upperArmL,forearmL,-1],[upperArmR,forearmR,1]]){
    sh.rotation.x+=(s>0?.21:.85)*windup+.32*flinch
    el.rotation.x+=1.42*windup+.77*flinch
   }
  }else if(alert>0){
   chest.rotation.x-=.1*alert
   chest.rotation.y+=.28*alert
   for(const [sh,el,s] of [[upperArmL,forearmL,-1],[upperArmR,forearmR,1]]){
    sh.rotation.x+=(s>0?.95:.78)*alert
    el.rotation.x+=(s>0?1.15:1.05)*alert
    sh.rotation.y+=s*-.22*alert
   }
  }
 }

 function dye(hex){
  leatherMat.color.setHex(hex||0x22242a)
 }

 // Match the rod to the same hand bones as other held items.
 function fishPose(f,time){
  const wave=Math.sin(time*2.6)*.025
  const cast=f.phase==='cast'?Math.sin(Math.min(1,f.elapsed/.51)*Math.PI):0
  const reel=f.phase==='reel'
  const pull=reel?.29+f.tension*.4+Math.sin(time*6)*.045:f.phase==='caught'?.38:0
  const wind=reel&&f.holding?Math.sin(time*12)*.17:0
  chest.rotation.set(-.1+.17*pull+.08*cast,.035,0)
  head.rotation.set(-.14+.04*Math.sin(time*2.7),.03,0)
  upperArmR.rotation.set(.63+wave+pull*.4+cast*.8,.12,.08)
  forearmR.rotation.set(.96+pull*.45+cast*.6,.16,0)
  upperArmL.rotation.set(.58+wind*.7+wave+pull*.35+cast*.48,-.48,-.08)
  forearmL.rotation.set(.93+pull*.51+wind+cast*.48,-.2,0)
 }
 const skatingRig={hips,spine,chest,neck,head,upperArmL,forearmL,upperArmR,forearmR,thighL,shinL,footL,thighR,shinR,footR}
 function skate(v,time,gun=0,aim=false,kick=0){
  helmetGroup.visible=false
  glassesGroup.visible=hairGroup.visible=true
  skatePose(skatingRig,v,time)
  if(gun){
   // Aim or carry weapon cleanly while riding the skateboard!
   upperArmR.rotation.set((aim?1.24:.26)+kick*.18,-.22,.22)
   forearmR.rotation.set(aim?.42:.82,0,0)
   if(aim||gun>1){
    upperArmL.rotation.set(aim?1.12:.36,-.52,-.12)
    forearmL.rotation.set(aim?.58:1.12,0,0)
   }
   grip.rotation.x=-upperArmR.rotation.x-forearmR.rotation.x+(aim?.04:-.45)+kick*.1
   grip.rotation.y=aim?-.045:0
  }
  guns.forEach((g,i)=>g.visible=i+1===gun)
 }
 return motionRig({root,pose,skate,fishPose,grip,head,guns,posture,carry,carryPose,dye},hips,spine,
  [chest,upperArmL,forearmL,upperArmR,forearmR,thighL,shinL,footL,thighR,shinR,footR])
}
