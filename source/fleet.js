import {wheelAngle} from './streetDrive.js'
import * as T from 'three'
import {motorMaterial,signalLens} from './vehicleSurface.js'
import {buildWheel,helm} from './coachGeometry.js'
import {carProfile,buildCoach,distantTaxi} from './car.js'

export function pulseBeacons(model,t,active){
 const beacons=model?.root?.userData?.beacons
 if(!beacons)return
 const [l,r,glowL,glowR]=beacons
 if(!active){
  l.material.color.setRGB(.22,.05,.05)
  r.material.color.setRGB(model.root.userData.isPolice?.04:.18,model.root.userData.isPolice?.08:.18,model.root.userData.isPolice?.24:.18)
  if(glowL)glowL.visible=false
  if(glowR)glowR.visible=false
  return
 }
 const phase=Math.sin(t*13.5)>0
 if(model.root.userData.isPolice){
  if(phase){
   l.material.color.setRGB(3.6,.22,.22)
   r.material.color.setRGB(.06,.12,.38)
  }else{
   l.material.color.setRGB(.38,.06,.06)
   r.material.color.setRGB(.22,.92,3.8)
  }
 }else{
  if(phase){
   l.material.color.setRGB(3.6,.24,.20)
   r.material.color.setRGB(.32,.30,.26)
  }else{
   l.material.color.setRGB(.35,.06,.06)
   r.material.color.setRGB(3.2,3.0,2.5)
  }
 }
 if(glowL)glowL.visible=phase
 if(glowR)glowR.visible=!phase
}

// Entry apron, north warehouse bays and the passenger quay respectively.
// Coordinates are harbour-local, leaving both through lanes unobstructed.
export const arrivals=[
 {series:'roadster',label:'流火敞篷跑车',x:-61,z:-10.12,a:Math.PI/2,maxSpeed:23,accel:10.4,turnRate:.48,brake:21,hornFreq:560},
 {series:'trail',label:'山隼越野车',x:40,z:-32.5,a:Math.PI,maxSpeed:16.4,accel:6.8,turnRate:.365,brake:15,hornFreq:262},
 {series:'tour',label:'海风观光车',x:-65.85,z:-10.12,a:-Math.PI/2,maxSpeed:9.4,accel:4.35,turnRate:.61,brake:10.5,hornFreq:735}
]
const frames=new Map(),tyres=new Map()
const origin=new T.Vector3()
function finish(opts){
 return motorMaterial(new T.MeshStandardMaterial({vertexColors:true}),null,{origin,...opts})
}
const detail=finish()
const windows=motorMaterial(new T.MeshStandardMaterial({
 color:0x568aad,opacity:.34,transparent:true,depthWrite:false,side:T.DoubleSide
}),'glass')
windows.forceSinglePass=true
const hub=helm()

function prepare(kind){
 if(frames.has(kind))return frames.get(kind)
 const profile=carProfile(kind),{style,R}=profile
 const key=style+R
 if(!tyres.has(key))tyres.set(key,buildWheel(R,style))
 const frame={profile,...buildCoach(profile),wheel:tyres.get(key),far:kind==='taxi'?distantTaxi():buildCoach(profile,true)}
 frames.set(kind,frame)
 return frame
}

// Soft additive halos. One point batch for the headlamps and tail lamps,
// two independent, phase-locked roof sprites for responding vehicles.
function radialTexture(){
 const n=64,buf=new Uint8Array(4*n*n)
 for(let i=0;i<n*n;i++){
  const r=Math.hypot(i%n-31.5,Math.floor(i/n)-31.5)/32
  buf.fill(255,4*i,4*i+3)
  buf[4*i+3]=Math.round(255*Math.max(0,1-r)**3/(1+9*r))
 }
 const map=new T.DataTexture(buf,n,n)
 map.magFilter=T.LinearFilter
 map.needsUpdate=true
 return map
}
const glow={map:radialTexture(),depthWrite:false,transparent:true,blending:T.AdditiveBlending}
function lamps(root,p){
 const {W,L,B,sport}=p,eye=W-.277
 const geometry=new T.BufferGeometry()
 const pos=[],colors=[]
 for(const s of [-1,1]){
  pos.push(s*eye,B-(sport?.269:.226),-L-.085,s*eye,B-.165,L+.091)
  colors.push(.83,.959,1,.92,.054,.018)
 }
 geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 const mat=new T.PointsMaterial({...glow,size:1.13,vertexColors:true})
 const halo=new T.Points(geometry,mat)
 halo.name='灯晕'
 root.add(halo)
 if(p.rescue){
  const police=p.kind==='police',bar=new T.BoxGeometry(.471,.113,.204)
  const pair=[],flares=[]
  for(const s of [-1,1]){
   const lamp=new T.Mesh(bar,signalLens(new T.Color(.3,.06,.06)))
   lamp.position.set(s*.244,p.H+.194,.109)
   const flare=new T.Sprite(new T.SpriteMaterial({...glow,color:s<0?0xff2633:police?0x3099ff:0xffefcf}))
   flare.scale.setScalar(1.38)
   flare.position.copy(lamp.position)
   flare.position.y+=.063
   pair.push(lamp)
   flares.push(flare)
   root.add(lamp,flare)
  }
  root.userData.isPolice=police
  root.userData.beacons=[...pair,...flares]
  pulseBeacons({root},0,false)
 }
 return halo
}

export function makeFleetCar(kind){
 const frame=prepare(kind),p=frame.profile
 const root=new T.Group(),near=new T.Group(),wheels=[],knuckles=[]
 const brake={value:0},reverse={value:0},door=new T.Group(),passenger=new T.Group()
 const tape=p.kind==='police'?2:p.kind==='ambulance'?3:p.boxVan||p.truck?1:0
 const finishBody=finish({brake,reverse,axle:[-p.A,p.A,p.R],doors:[p.hinge,p.post,p.end,tape]})
 root.name='car_'+kind
 root.add(near)
 function part(parent,g,mat,name){
  const mesh=new T.Mesh(g,mat)
  mesh.name=name
  mesh.receiveShadow=!mat.transparent
  parent.add(mesh)
  return mesh
 }
 part(near,frame.body,finishBody,'车身与内饰')
 part(near,frame.glass,windows,'曲面玻璃')
 const far=part(root,frame.far,finishBody,'远景合批')
 far.visible=false
 if(frame.door)for(const pivot of [door,passenger]){
  const left=pivot===door
  pivot.position.set(left?-p.W:p.W,0,p.hinge)
  pivot.scale.x=left?1:-1
  near.add(pivot)
  part(pivot,frame.door,finishBody,left?'驾驶门':'副驾门').position.set(p.W,0,-p.hinge)
  if(frame.doorGlass)part(pivot,frame.doorGlass,windows,'门窗').position.set(p.W,0,-p.hinge)
 }
 const column=new T.Group()
 column.position.set(-.33,.79+p.lift,-.367)
 column.rotation.x=-.37
 near.add(column)
 const wheel=part(column,hub,detail,'方向盘')
 // Four independent axle transforms, one indexed draw. Keep the local
 // tyre coordinates for the tread shader even when the wheels are turned.
 const tyres=new T.InstancedMesh(frame.wheel,detail,4)
 tyres.name='轮胎与轮毂'
 tyres.receiveShadow=true
 tyres.boundingSphere=new T.Sphere(new T.Vector3(0,p.R,0),p.L+.42)
 tyres.instanceMatrix.setUsage(T.DynamicDrawUsage)
 near.add(tyres)
 const track=p.W-.065
 for(const z of [-p.A,p.A])for(const s of [-1,1]){
  const knuckle=new T.Group()
  knuckle.position.set(s*track,p.R,z)
  near.add(knuckle)
  if(z<0)knuckles.push(knuckle)
  const rolling=new T.Group()
  knuckle.add(rolling)
  rolling.rotation.y=s<0?Math.PI:0
  wheels.push(rolling)
 }
 // Separate pivot for each front wheel, so steering never translates an axle.
 function turn(input,rack=.43*input){
  knuckles[0].rotation.y=-wheelAngle(rack,2*p.A,track,-1)
  knuckles[1].rotation.y=-wheelAngle(rack,2*p.A,track,1)
  wheel.rotation.z=-.68*input
 }
 const matrix=new T.Matrix4(),point=new T.Vector3()
 function syncWheels(){
  for(let i=0;i<4;i++){
   const w=wheels[i]
   w.parent.updateMatrix()
   w.updateMatrix()
   tyres.setMatrixAt(i,matrix.multiplyMatrices(w.parent.matrix,w.matrix))
  }
  tyres.instanceMatrix.needsUpdate=true
 }
 syncWheels()
 const levels=new Float64Array(4)
 let lastX,lastZ,lastAngle,lastRoll,lastSpin,lastSteer,lastPitch,lastRack
 function place(v,height,active){
  const {x,z,a,shadow}=v,lean=active?v.bodyRoll||0:0
  const dive=active?v.bodyPitch||0:0
  if(lastX===x&&lastZ===z&&lastAngle===a&&lastRoll===lean&&lastSpin===wheels[0].rotation.x&&lastSteer===v.steer&&lastPitch===dive&&lastRack===v.rack)return
  lastPitch=dive;lastRack=v.rack
  lastX=x;lastZ=z;lastAngle=a;lastRoll=lean
  lastSpin=wheels[0].rotation.x;lastSteer=v.steer
  const c=Math.cos(a),s=Math.sin(a)
  for(let i=0;i<4;i++){
   const k=wheels[i].parent.position
   levels[i]=height(x+c*k.x-s*k.z,z+s*k.x+c*k.z)
  }
  const [fl,fr,rl,rr]=levels
  const pitch=Math.atan2(fl+fr-rl-rr,4*p.A)
  const bank=Math.atan2(fr+rr-fl-rl,4*track)
  root.position.set(x,(fl+fr+rl+rr)*.25,z)
  root.rotation.set(pitch+dive,-a,bank+lean,'YXZ')
  root.updateMatrix()
  // Follow the wheel contact plane. Limit suspension travel at sharp kerbs
  // so a single bad support sample cannot pull a wheel through its arch.
  for(const w of wheels){
   const k=w.parent.position
   point.set(k.x,p.R,k.z).applyMatrix4(root.matrix)
   const dz=(height(point.x,point.z)+p.R-point.y)/root.matrix.elements[5]
   k.y=p.R+T.MathUtils.clamp(dz,-.078,.036)
  }
  syncWheels()
  shadow.position.copy(root.position)
  shadow.position.y+=.012
  shadow.rotation.set(pitch,-a,bank,'YXZ')
  shadow.rotateX(-Math.PI/2)
 }
 const halo=lamps(root,p)
 function show(distance,active){
  near.visible=active||distance<(near.visible?17:15)
  far.visible=!near.visible
  halo.visible=distance<32
  halo.material.opacity=active?.86:.36
  if(!active)brake.value=reverse.value=0
 }
 return {root,wheels,tyres,place,knuckles,steering:knuckles[0],turn,door,passenger,brake,reverse,show,near,far,halo,profile:p}
}

// A single ground plane combines the underbody penumbra and tyre footprints.
// It also works in low-power mode when directional shadows are disabled.
export function groundShade(scene,p){
 const frame=frames.get(p.kind),w=2*p.W+1.08,d=2*p.L+1.18
 if(!frame.shade){
  const n=96,buf=new Uint8Array(n*n*4)
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const x=Math.abs((i/(n-1)-.5)*w),z=Math.abs((j/(n-1)-.5)*d)
   const contact=Math.exp(-(((x-p.W+.065)/.159)**2+((z-p.A)/.185)**2))
   const under=Math.exp(-((x/(p.W+.04))**4+(z/(p.L+.03))**6))
   const k=(i+j*n)*4
   buf[k+2]=6
   buf[k+3]=Math.round(248*Math.min(1,.9*under+.85*contact))
  }
  const map=new T.DataTexture(buf,n,n)
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  frame.shade=new T.MeshBasicMaterial({transparent:true,map,depthWrite:false})
 }
 const shadow=new T.Mesh(new T.PlaneGeometry(w,d),frame.shade)
 shadow.rotation.x=-Math.PI/2
 shadow.renderOrder=2
 scene.add(shadow)
 return shadow
}
