import * as T from 'three'
import {CAST_DURATION,rodLift} from './anglingRules.js'
import {waveHeight} from './harborWaves.js'
const {sin,cos,PI}=Math
const yAxis=new T.Vector3(0,1,0)
const v=()=>new T.Vector3()
// Small tiled material samples. Use the same linear values for albedo
// modulation and the handle's bump map. No per-frame texture uploads.
function rigMaps(){
  let seed=84918
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function sample(w,h,pixel){
    const bytes=new Uint8Array(w*h*4)
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const a=(w*y+x)*4
      const v=Math.max(0,Math.min(255,pixel(x,y)))
      bytes[a]=bytes[a+1]=bytes[a+2]=v
      bytes[a+3]=255
    }
    const tex=new T.DataTexture(bytes,w,h)
    tex.generateMipmaps=true
    tex.minFilter=T.LinearMipmapLinearFilter
    tex.magFilter=T.LinearFilter
    tex.wrapS=tex.wrapT=T.RepeatWrapping
    tex.needsUpdate=true
    return tex
  }
  const pores=new Uint8Array(128*256)
  for(let i=0;i<540;i++){
    const k=Math.floor(random()*pores.length)
    pores.fill(35+random()*92,k,k+1+Math.floor(random()*9))
  }
  const cork=sample(128,256,(x,y)=>201+random()*49-pores[y*128+x]-(y%24===0?58:0)+sin(.5*y)*8)
  const carbon=sample(64,128,(x,y)=>{
    const u=x+y, v=x-y+128
    const over=((u>>3)+(v>>3))%2
    const strand=over?u:v
    const border=y<3||y>124
    return border?245:126+over*38+61*sin((strand%8)*PI/8)+13*(strand%2)
  })
  const metal=sample(64,128,(x,y)=>218+random()*22+12*sin(y*PI*.5)-((y+4)%116<2?85:0))
  const stripe=sample(8,128,(x,y)=>y>52&&y<60||y>92&&y<98?24:244)
  return {cork,carbon,metal,stripe}
}


export function createAnglingRig(scene,waterOrigin,waterX,openWater){
  const root=new T.Group()
  root.name='渔具'
  root.visible=false
  scene.add(root)
  const {cork,carbon,metal,stripe}=rigMaps()
  const anodized={map:metal,metalness:.68,roughness:.29}
  const enamel={metalness:.09,roughness:.19}
  const mesh=(parent,geometry,color,finish=anodized)=>{
    const o=new T.Mesh(geometry,new T.MeshStandardMaterial({color,...finish}))
    parent.add(o)
    return o
  }
  const handle=new T.Group()
  root.add(handle)
  mesh(handle,new T.CylinderGeometry(.024,.031,.52,12),0xc38f5d,
    {map:cork,bumpMap:cork,bumpScale:.0016,metalness:0,roughness:.89}).position.y=-.06
  for(const y of [-.31,-.11,.15]) mesh(handle,new T.CylinderGeometry(.033,.033,.026,12),0xf8b340).position.y=y
  const reel=mesh(handle,new T.CylinderGeometry(.082,.082,.087,20),0x1e323d)
  reel.position.set(.018,.022,.097)
  reel.rotation.z=PI/2
  const spool=mesh(reel,new T.CylinderGeometry(.063,.063,.101,18),0xe7b457)
  mesh(spool,new T.BoxGeometry(.02,.05,.018),0x302624).position.set(.04,.058,.017)
  const segments=13
  const pole=new T.InstancedMesh(new T.CylinderGeometry(.94,1,1,8),new T.MeshStandardMaterial({map:carbon,metalness:.28,roughness:.31}),segments)
  pole.frustumCulled=false
  for(let i=0;i<segments;i++)pole.setColorAt(i,new T.Color(i%4===0?0xffbc51:0x1e3945))
  root.add(pole)
  const bobber=new T.Group()
  root.add(bobber)
  const bulb=mesh(bobber,new T.SphereGeometry(.091,16,12),0xff3814,{...enamel,map:stripe,emissiveMap:stripe})
  bulb.scale.y=1.28
  bulb.material.emissive.setRGB(2,.09,.015)
  const collar=mesh(bobber,new T.CylinderGeometry(.085,.06,.11,12),0xfbffed,enamel)
  collar.position.y=-.07
  collar.material.emissive.setRGB(.52,.54,.48)
  const stem=mesh(bobber,new T.CylinderGeometry(.014,.021,.19,10),0xffeb96,enamel)
  stem.position.y=.166
  stem.material.emissive.setRGB(1.8,1.2,.35)
  const lineGeom=new T.BufferGeometry()
  const path=new T.BufferAttribute(new Float32Array(3*29),3)
  lineGeom.setAttribute('position',path)
  const line=new T.Line(lineGeom,new T.LineBasicMaterial({color:0xfff6cf,transparent:true,depthWrite:false,opacity:.72}))
  line.frustumCulled=false
  root.add(line)
  const rings=[0,1,2].map(()=>{
    const ring=new T.Mesh(new T.RingGeometry(.95,1,54),new T.MeshBasicMaterial({
      color:0xfff6d7,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true
    }))
    root.add(ring)
    ring.geometry.rotateX(-PI*.5)
    ring.geometry.attributes.position.setUsage(T.DynamicDrawUsage)
    ring.frustumCulled=false
    return ring
  })
  const drops=new T.InstancedMesh(new T.SphereGeometry(.025,5,4),new T.MeshBasicMaterial({color:0xd9fbff}),14)
  drops.frustumCulled=false
  root.add(drops)
  const point=v(),end=v(),delta=v(),tip=v(),dir=v(),dest=v(),temp=new T.Object3D()
  function update(f,hand,p,t,rain,night,aim){
    root.visible=!!f
    if(!f)return
    const cast=f.phase==='cast',bite=f.phase==='bite',nibble=f.phase==='nibble',reel=f.phase==='reel'
    const done=f.phase==='caught'||f.phase==='miss'
    const ready=f.phase==='ready'||f.phase==='charge'
    const fight=reel?f.tension:0
    const a=cast?Math.max(0,Math.min(1,(f.elapsed-.16)/(CAST_DURATION-.16))):1
    // On a high quay the new ready-to-cast grip starts lower. Lift the tip
    // progressively as the lip approaches the float, including bite troughs.
    const clearance=p.y>1?Math.min(.27,Math.max(0,(aim.stop-3.5)*.16)):0
    const angle=aim.loft?.056+.13*rodLift(f)+.012*sin(t*2.2)+(reel?.028+fight*.044:0):(aim.bridge?.5:.32)+clearance+.03*sin(t*2.2)+.97*rodLift(f)+
      (reel?.26+fight*.32+.04*sin(t*6):done?.38:0)
    const {dx,dz,edge}=aim
    dir.set(dx*cos(angle)-(aim.loft?.021:.12)*dz,sin(angle),dz*cos(angle)+.12*dx).normalize()
    handle.position.copy(hand)
    handle.quaternion.setFromUnitVectors(yAxis,dir)
    if(reel&&f.holding)spool.rotation.y=t*12
    const bend=.08+fight*.65+(bite?.26:0)+.26*sin(PI*a)
    for(let i=0;i<=segments;i++){
      const u=i/segments
      end.copy(hand).addScaledVector(dir,.18+(aim.loft?12.6:2.27)*u)
      end.y-=bend*u*u
      if(i){
        delta.subVectors(end,point)
        temp.position.lerpVectors(point,end,.5)
        temp.scale.set(.022-.014*u,delta.length()+.005,.022-.014*u)
        temp.quaternion.setFromUnitVectors(yAxis,delta.normalize())
        temp.updateMatrix()
        pole.setMatrixAt(i-1,temp.matrix)
      }
      point.copy(end)
    }
    pole.instanceMatrix.needsUpdate=true
    tip.copy(end)
    const travel=Math.max(0,((f.progress||0)-.24)/.76)
    const reach=f.distance??6.5
    const distance=reach-(reach-Math.min(reach,aim.stop??Math.max(edge+.65,1.8)))*travel
    const drift=aim.narrow?0:(.18*sin(t)+(reel?.58*sin(t*4):0))*(1-travel)
    dest.set(p.x+dx*distance+dz*drift,0,p.z+dz*distance-dx*drift)
    // Along a quay, lateral drift can cross an adjacent deck even on a clear ray.
    if(openWater&&!openWater(dest.x,dest.z)){
      const safe=Math.round(distance*4)/4
      dest.set(p.x+dx*safe,0,p.z+dz*safe)
    }
    const h=waveHeight(dest.x-waterX,dest.z-waterOrigin,t,rain)
    bulb.material.emissiveIntensity=night?.82:.22
    collar.material.emissiveIntensity=night?.8:.18
    stem.material.emissiveIntensity=night?1:.36
    const dip=bite?.245+.055*sin(t*18):nibble?.11*Math.abs(sin(f.elapsed*15)):0
    dest.y=h+.109-dip
    bobber.position.lerpVectors(tip,dest,a)
    bobber.position.y+=sin(PI*a)*2.55-(cast?.55*(1-a):0)
    if(done||ready)bobber.position.copy(tip).addScaledVector(yAxis,-.55)
    bobber.rotation.z=(reel?.47:.11)*sin(t*3)
    for(let i=0;i<path.count;i++){
      const u=i/(path.count-1)
      delta.lerpVectors(tip,bobber.position,u)
      delta.y-=4*u*(1-u)*(done||ready?0:reel?.045:.24)
      path.setXYZ(i,delta.x,delta.y,delta.z)
    }
    path.needsUpdate=true
    rings.forEach((ring,i)=>{
      ring.visible=!cast&&!done&&!ready
      const u=(t*(bite||reel?1.7:.68)+i/3)%1
      if(!ring.visible)return
      const radius=.1+u*(reel||bite?1.11:.67)
      ring.position.set(dest.x,h+.018,dest.z)
      ring.scale.set(radius,1,radius)
      const vertices=ring.geometry.attributes.position
      // Keep the inner and outer rim at their own local water heights.
      for(let j=0;j<vertices.count;j++){
        const x=dest.x+radius*vertices.getX(j),z=dest.z+radius*vertices.getZ(j)
        vertices.setY(j,waveHeight(x-waterX,z-waterOrigin,t,rain)-h)
      }
      vertices.needsUpdate=true
      ring.material.opacity=(1-u)*(bite||reel?.8:.46)
    })
    const splash=(f.phase==='wait'&&f.elapsed<=.38)||bite||reel
    temp.quaternion.identity()
    drops.visible=splash
    if(splash)for(let i=0;i<drops.count;i++){
      const u=(f.elapsed*2.1+i*.133)%1
      const r=u*(.26+.43*(i%3)/2)
      const s=1-u
      const x=dest.x+r*cos(i*5),z=dest.z+r*sin(i*5)
      temp.position.set(x,waveHeight(x-waterX,z-waterOrigin,t,rain)+1.6*u*(1-u)+.03,z)
      temp.scale.set(s,s*1.45,s)
      temp.updateMatrix()
      drops.setMatrixAt(i,temp.matrix)
    }
    if(splash)drops.instanceMatrix.needsUpdate=true
  }
  return {root,bobber,update}
}
