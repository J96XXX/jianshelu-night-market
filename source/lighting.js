import {hours,trading} from './trading.js'
import {cooker,stallLight} from './marketRhythm.js'
// Shared by the street, quay, sea and standard materials. All positions in
// this module (including shadow coordinates) are in world metres.
import {data as islandData,bridgeX,bridgeStart,islandZ,section,stores} from './island.js'
import * as T from 'three'
import {wireStart,wireEnd,wireStep} from './mainStreetGLSL.js'
import {loftLights,rise} from './armory.js'
import {pendants} from './homeLayout.js'
import {offsetX,offsetZ,roadZ,streetLights,sheds,homeBay} from './portGround.js'
import {bays} from './quayFronts.js'

const pair=make=>[make(),make()]

// A second, short index list for the depth pass. The original position
// buffer is shared. Work only on the pack's area-sorted large-face prefix.
function shadowIndex(g,limit,bike){
  const idx=g.index.array,p=g.attributes.position.array
  const minArea=bike ? .008 : .046, minCross2=4*minArea*minArea
  const keep=[]
  for(let j=0;j<limit;j+=3){
    const a=3*idx[j],b=3*idx[j+1],c=3*idx[j+2]
    if(Math.max(p[a+1],p[b+1],p[c+1])<.16)continue
    const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2]
    const vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2]
    const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx
    if(x*x+y*y+z*z>=minCross2)keep.push(idx[j],idx[j+1],idx[j+2])
  }
  return new T.BufferAttribute(new idx.constructor(keep),1)
}

// Compare in hardware on the same pass as r171's packed colour attachment.
// A disabled sampler2DShadow still needs a comparison texture on WebGL2.
function depthMap(size){
  const t=new T.DepthTexture(size,size)
  t.minFilter=t.magFilter=T.LinearFilter
  t.compareFunction=T.LessEqualCompare
  t.needsUpdate=true
  return t
}
export function lightingUniforms(){
  return {
    keyDirection:{value:new T.Vector3(-.38,.81,.43).normalize()},keyTint:{value:new T.Vector3()},
    skyLobes:{value:Array.from({length:4},()=>new T.Vector3())},
    skyMap:{value:null},skyLayout:{value:new T.Vector3()},skyTint:{value:new T.Vector3()},
    sunDepth:{value:depthMap(1)},sunMatrix:{value:new T.Matrix4()},sunFilter:{value:new T.Vector4()},
    lampPos:{value:pair(()=>new T.Vector4())},lampRGB:{value:pair(()=>new T.Vector3())}
  }
}

// First-order, cosine-convolved irradiance / pi. The embedded RGBE rows
// start at -Y. Integrate once, with latitude solid angle and linear radiance.
export function bindEnvironment(u,raw,w,h,texture){
  const terms=u.skyLobes.value
  for(const term of terms)term.setScalar(0)
  let weight=0
  const rgb=new T.Vector3()
  for(let y=0;y<h;y++){
    const lat=((y+.5)/h-.5)*Math.PI, area=Math.cos(lat)
    for(let x=0;x<w;x++){
      const phi=((x+.5)/w-.5)*2*Math.PI,i=4*(x+y*w)
      weight+=area
      const e=raw[i+3]
      if(!e)continue
      rgb.set(raw[i],raw[i+1],raw[i+2])
        .multiplyScalar(area*2**(e-136))
      terms[0].add(rgb)
      terms[1].addScaledVector(rgb,2*area*Math.cos(phi))
      terms[2].addScaledVector(rgb,2*Math.sin(lat))
      terms[3].addScaledVector(rgb,2*area*Math.sin(phi))
    }
  }
  for(const term of terms)term.divideScalar(weight)
  u.skyMap.value=texture
  const {width,height}=texture.image
  u.skyLayout.value.set(1/width,1/height,
    texture.mapping===T.CubeUVReflectionMapping?Math.log2(height/4):0)
}

// The two real point lights and the custom material uniforms use the same
// emitters. Anchor them to stall bulbs, shop fronts and quay fixtures.
function sources(stalls,shops){
  const market=[],pier=[]
  function add(list,x,y,z,hex,power,radius,shop=false){
    list.push({position:new T.Vector3(x,y,z),color:new T.Color(hex),power,radius,shop})
  }
  for(const [x,z,name] of stalls){
    add(market,x-Math.sign(x)*.66,1.82,z,stallLight(cooker(name)),7.4,4.4)
    market[market.length-1].shift=hours(name,true)
  }
  for(const [x,z] of shops)add(market,x*.965,2.73,z,0xffd5ae,10,5.8,true)
  for(let z=wireStart;z>=wireEnd;z-=wireStep)for(const x of [-3.55,3.55])
    add(market,x,4.32,z+.16*x,0xff912e,21,7.7)
  for(let i=0;i<5;i++)add(pier,-24+i*21,5.62,offsetZ-1.94,0xffc088,24,9)
  for(const x of [-22,2,28])for(const s of [-1,1])
    add(pier,x+s*1.58,2.14,offsetZ+25.4,0xffefd9,4.6,4)
  for(const {x,front,back,wh,neon} of bays){
    add(pier,x,wh.downY+.22,offsetZ+front+1.26,neon,16,8)
    add(pier,x,5.16,offsetZ+back-1.05,0xffb263,18,8.5)
  }
  for(const q of pier)q.position.x+=offsetX
  for(const x of streetLights)add(pier,x,5.96,roadZ-3.1,0xffce95,32,11)
  for(const b of sheds){
    if(b===homeBay){
      for(const [x,z] of loftLights){
        add(pier,b.x+offsetX+x,b.y+rise+2.49,b.z+offsetZ+z,0xffdfa5,22,5.6)
        pier.at(-1).home=b
        pier.at(-1).loft=true
      }
      for(const [x,z] of pendants){
        add(pier,b.x+offsetX+x,b.y+2.76,b.z+offsetZ+z,0xffd89c,18,5.4)
        pier.at(-1).home=b
      }
    }else for(const s of [-1,1])
      add(pier,b.x+offsetX,5.66,b.z+offsetZ+s*1.96,0xffdeb0,35,6.7)
  }
  const offshore=[]
  for(const [x,z] of islandData.lamps)add(offshore,x+bridgeX,islandData.level+4.29,z+islandZ,0xffc372,26,8)
  for(const s of stores)add(offshore,s.x,s.y+2.4,s.z,0xffd099,14,5.5)
  for(let s=36;s<720;s+=24)if(s<320||s>400){
    const {half,y}=section(s+bridgeStart)
    for(const side of [-1,1])add(offshore,bridgeX+(half-1.58)*side,y+6.12,s+bridgeStart,0xffc16e,64,12)
  }
  return {market,pier,offshore}
}

export function makeLighting(scene,renderer,u,city,compact){
  const hemi=new T.HemisphereLight(0xffebe0,0xac9fb4,1.03)
  const key=new T.DirectionalLight(),rim=new T.DirectionalLight(0x9bc5ff,1.14)
  rim.position.set(5,3,-3)
  const lamps=pair(()=>new T.PointLight(0xffffff,0,6))
  scene.add(hemi,key,key.target,rim,...lamps)
  const {market,pier,offshore}=sources(city.stalls,city.shops)
  const selected=[null,null],scores=[0,0]
  function nearest(p,dock,level,hour=20){
    const previousA=selected[0],previousB=selected[1]
    scores.fill(0)
    selected.fill(null)
    const inside=!dock&&Math.abs(p.x)>7.4&&p.z>-168
    for(const entry of p.z>148||p.z>106&&Math.abs(p.x-bridgeX)<6?offshore:dock?pier:market){
      if(entry.home&&(!entry.home.lit||!!entry.loft!==(p.y>entry.home.y+2.83)))continue
      const {position:q,power,radius,shop}=entry
      if(inside&&(!shop||q.x*p.x<0))continue
      const dz=q.z-p.z,dx=q.x-p.x
      if(Math.abs(dz)>radius||entry.shift&&!trading(entry.shift,hour))continue
      const dist2=dx*dx+dz*dz
      const gain=Math.max(0,1-dist2/(radius*radius))
      // Keep an incumbent through small movements near an equal-distance tie.
      const hold=entry===previousA||entry===previousB?1.15:1
      const score=hold*power*gain/(1+dist2+(q.y-p.y-1.15)**2)
      if(score<=scores[1])continue
      const i=score>scores[0]?0:1
      if(!i){scores[1]=scores[0];selected[1]=selected[0]}
      scores[i]=score
      selected[i]=entry
    }
    for(let i=0;i<2;i++){
      const lamp=lamps[i],entry=selected[i]
      lamp.intensity=0
      if(entry){
        const {position:q,color,power,radius}=entry
        lamp.position.copy(q)
        lamp.color.copy(color)
        lamp.distance=radius
        const edge=((q.z-p.z)**2+(q.x-p.x)**2)/(radius*radius)
        lamp.intensity=power*(entry.home ? .76+.24*level:level)*(1-T.MathUtils.smoothstep(edge,.4,1))
      }
      u.lampPos.value[i].set(lamp.position.x,lamp.position.y,lamp.position.z,1/lamp.distance**2)
      u.lampRGB.value[i].set(lamp.color.r,lamp.color.g,lamp.color.b).multiplyScalar(lamp.intensity/Math.PI)
    }
  }

  const direction=u.keyDirection.value,right=new T.Vector3(),up=new T.Vector3()
  const shadow=key.shadow
  shadow.autoUpdate=false
  let shadowAge=0,lastDock=null
  const anchor=new T.Vector3(),lastKey=new T.Vector3(),off=u.sunDepth.value
  u.sunMatrix.value=shadow.matrix
  renderer.shadowMap.type=T.PCFShadowMap
  // One active target. Retain both sizes across adaptive pauses.
  const shadowMaps=new Map()
  let size=0,span=0
  function quality(mode,scale){
    const automatic=mode===0&&!compact&&scale>=(size===512?2:3)
    const next=mode===1?1024:automatic?512:0
    if(size===next)return
    if(next&&!shadowMaps.has(next))shadowMaps.set(next,new T.WebGLRenderTarget(next,next,{
      minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthTexture:depthMap(next)
    }))
    shadow.map=shadowMaps.get(next)??null
    u.sunDepth.value=shadow.map?.depthTexture??off
    shadow.needsUpdate=!!next
    shadowAge=0
    size=next
    renderer.shadowMap.enabled=key.castShadow=!!size
    u.sunFilter.value.setScalar(0)
    clearCasters()
    if(!size)return
    span=size===1024?24:18
    shadow.mapSize.setScalar(size)
    const r=span/2
    Object.assign(shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:1,far:68})
    shadow.camera.updateProjectionMatrix()
    shadow.normalBias=span/size*.91
    shadow.bias=-.00029
  }

  // r171 binds the index in renderBufferDirect, between these hooks.
  // Restore the original for both the main view and the road reflection.
  const structures=city.chunks.filter(c=>c.kind==='solid'&&c.texture<0&&!c.crowd)
  for(const c of structures){
    const mesh=c.mesh,g=mesh.geometry,original=g.index
    let count,subset
    mesh.onBeforeShadow=()=>{
      subset??=shadowIndex(g,c.large,c.bike>=0)
      count=g.drawRange.count
      g.setIndex(subset)
      g.drawRange.count=Math.min(subset.count,count)
    }
    mesh.onAfterShadow=()=>{
      g.setIndex(original)
      g.drawRange.count=count
    }
  }
  let hero,world,skin,locals=[]
  const active=[],candidates=[],cache=new WeakMap()
  function clearCasters(){
    for(const obj of active)obj.castShadow=false
    active.length=0
  }
  function cast(mesh){
    mesh.castShadow=true
    active.push(mesh)
  }
  function addRoot(root,limit){
    if(!root?.visible)return
    let list=cache.get(root)
    if(!list){
      list=[]
      root.traverse(obj=>{
        if(!obj.isMesh||!obj.material.isMeshStandardMaterial||obj.material.transparent||obj.userData.receiveOnly)return
        obj.receiveShadow=true
        const g=obj.geometry
        if(!g.boundingSphere)g.computeBoundingSphere()
        const radius=g.boundingSphere.radius*Math.max(obj.scale.x,obj.scale.y,obj.scale.z)
        if(radius>.094)list.push({obj,radius})
      })
      list.sort((a,b)=>b.radius-a.radius)
      cache.set(root,list)
    }
    for(const {obj} of list){
      if(!obj.visible)continue
      cast(obj)
      if(--limit===0)break
    }
  }
  function selectCasters(p,dock){
    clearCasters()
    const fine=size===1024
    if(!dock)for(const c of structures){
      if(!c.mesh.visible)continue
      const distance=c.box.distanceToPoint(p)
      if(distance<(c.bike>=0?(fine?9:6):span*.85))cast(c.mesh)
    }
    if(hero?.visible)addRoot(skin?.activeRoot??hero,fine?24:15)
    candidates.length=0
    function consider(root,zOffset=0){
      if(!root?.visible)return
      const d=(root.position.x+(zOffset?offsetX:0)-p.x)**2+(root.position.z+zOffset-p.z)**2
      if(d<(fine?96:42))candidates.push({root,d})
    }
    for(const v of world?.vehicles??[])consider(v.model?.root)
    if(dock){
      for(const root of locals)consider(root,offsetZ)
      if(p.z>780)for(const q of world?.people??[])if(q.islander&&!q.offDuty)consider(q.actor.root)
    }else if(world){
      for(const person of world.people)consider(person.actor.root)
    }
    candidates.sort((a,b)=>a.d-b.d)
    for(let j=0;j<Math.min(candidates.length,fine?5:2);j++)addRoot(candidates[j].root,fine?10:7)
  }

  let twilight=1,coast=0
  function update(camera,dock,dt,sky){
    const p=hero?.position??camera.position
    const fade=1-Math.exp(-Math.min(.15,Math.max(0,dt||.016))*5)
    twilight=sky?sky.night:twilight+(u.night.value-twilight)*fade
    coast+=(Number(dock)-coast)*fade
    const rain=u.rain.value,day=1-twilight
    const clouds=sky?.clouds??0,fog=sky?.fog??0,warm=(sky?.warm??day)*(1-.65*clouds)
    const direct=sky?.direct??1
    const dim=1-.19*rain-.09*clouds
    scene.environmentIntensity=(.96+.18*day-.07*rain)*(1-.23*coast)*(1-.12*clouds)
    u.skyTint.value.set(.79+.39*day,.9+.21*day-.14*warm,1.12-.27*warm).multiplyScalar(dim)
    u.keyTint.value.set(1-.45*twilight+.35*warm,.97-.215*twilight-.24*warm,.91+.09*twilight-.55*warm)
      .multiplyScalar((.14+.86*direct)*(1-.57*clouds-.29*fog-.12*rain))
    key.color.setRGB(...u.keyTint.value)
    key.intensity=1.78-.55*twilight
    hemi.color.setRGB(.84+.16*day,.83+.12*day-.12*warm,.94-.29*warm)
    hemi.intensity=(1.1+.65*day)*dim
    rim.intensity=(.85+.29*twilight)*dim
    nearest(p,dock,sky?.lamps??(.56+.44*twilight),sky?.hour)
    key.target.position.copy(p)
    // The flight root borrows surfaces but never renders this light's map.
    if(size&&u.airborne?.value){
      shadow.needsUpdate=true
      u.sunFilter.value.setScalar(0)
    }else if(size){
      // Snap the light's two transverse axes, including the harbour offset.
      right.set(direction.z,0,-direction.x).normalize()
      up.crossVectors(direction,right)
      const step=span/size
      for(const axis of [right,up]){
        const proj=p.dot(axis)
        key.target.position.addScaledVector(axis,Math.round(proj/step)*step-proj)
      }
      shadow.intensity=(.66+.15*day-.23*rain)*direct*(1-.65*clouds)*(1-.9*fog)
      shadow.radius=size===1024?1+.32*twilight+.22*clouds+.18*(1-direction.y):1
      u.sunFilter.value.set(size===1024?shadow.radius/size:0,shadow.bias,shadow.normalBias,shadow.intensity)
      // Three retains the previous depth map and matrix until the next pass.
      // Refresh on a tier change, crossing, or rapid movement regardless of cadence.
      shadowAge+=Math.max(0,dt||0)
      const turned=direct>.05&&lastKey.dot(direction)<.99999
      if(shadow.needsUpdate||dock!==lastDock||anchor.distanceToSquared(p)>.36||turned||shadowAge+1e-8>=1/(size===1024?24:15)){
        shadow.needsUpdate=true
        shadowAge=0
        lastDock=dock
        anchor.copy(p)
        lastKey.copy(direction)
        selectCasters(p,dock)
      }
    }
    key.position.copy(key.target.position).addScaledVector(direction,38)
  }
  return {update,quality,objects:[hemi,key,key.target,rim,...lamps],
    alignCounters(rows){
      // Stall lights occupy the first city.stalls.length slots in sources().
      for(const {index,lamp,strip} of rows){
        if(!lamp)continue
        const light=market[index]
        light.position.copy(lamp)
        if(!strip)light.power=4.1
      }
    },
    track(actor,actors,appearance){hero=actor;world=actors;skin=appearance},
    trackPier(roots){locals=roots}}
}
