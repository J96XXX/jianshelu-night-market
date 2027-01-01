// Spinning 3D gold coins dropped when NPCs are knocked down.
import * as T from 'three'
import {ringShape,ringMaterial} from './feedback.js'
import {repeatMap,normalTile} from './personSurface.js'
import {height,distance} from './world.js'

// Both faces share one die. Reserve the last 16 rows for the reeded edge.
// Bake the relief once instead of modelling every tooth on every drop.
function mintedGold(){
 const n=128,relief=new Float32Array(n*n),rgb=new Uint8ClampedArray(n*n*4)
 const smooth=T.MathUtils.smoothstep, sector=2*Math.PI/5
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=y*n+x,u=(x+.5-64)/52,v=(y+.5-56)/52
  let light
  if(y<112){
   const r=Math.hypot(u,v),a=Math.atan2(u,v)
   const angle=Math.abs(a-Math.round(a/sector)*sector)
   const d=r*(Math.cos(angle)+2.48*Math.sin(angle))
   const star=1-smooth(d,.5,.64)
   const groove=1-smooth(Math.abs(r-.685),.004,.033)
   const rim=1-smooth(Math.abs(r-.935),.012,.047)
   const bead=(1-smooth(Math.abs(r-.805),.012,.061))*smooth(Math.cos(36*a),-.4,.75)
   const brush=Math.sin(207*r+2*Math.sin(11*a))
   relief[i]=star*(.9-.48*d)+.42*bead+.66*rim-.39*groove+.024*brush
   light=.76+.15*star+.18*rim+.14*bead-.34*groove+.04*brush
  }else{
   const reed=Math.cos((x+.5)*Math.PI/4)
   relief[i]=.41*reed
   light=.77+.21*reed
  }
  rgb[i*4]=255*light
  rgb[i*4+1]=255*light**1.23
  rgb[i*4+2]=255*light**1.55
  rgb[i*4+3]=255
 }
 return new T.MeshStandardMaterial({
  color:0xffd45c,metalness:.9,roughness:.29,
  emissive:0xc47b00,emissiveIntensity:.24,
  map:repeatMap(new Uint8Array(rgb.buffer),n),
  normalMap:normalTile(relief,n,.88)
 })
}

function coinGeometry(){
 const geo=new T.CylinderGeometry(.125,.125,.026,32,3)
 const {position:p,normal,uv}=geo.attributes
 for(let i=0;i<p.count;i++){
  const x=p.getX(i)/.125,z=p.getZ(i)/.125,y=p.getY(i),sign=Math.sign(y)
  if(normal.getY(i)!==0){
   p.setXYZ(i,.118*x,y,.118*z)
   uv.setXY(i,(64+sign*52*x)/128,(56-52*z)/128)
  }else{
   const bevel=Math.abs(y)>.01,r=bevel?.118:.125
   const slope=bevel?.88:.16,radial=Math.sqrt(1-slope*slope)
   p.setXYZ(i,r*x,sign*(bevel?.013:.008),r*z)
   normal.setXYZ(i,radial*x,sign*slope,radial*z)
   uv.setXY(i,5*uv.getX(i),(120+sign*(bevel?6:4))/128)
  }
 }
 return geo.rotateX(Math.PI/2)
}

export const maxCoinDraw=48
export function createLoot(scene,state,hud,sound,world){
 const coinGeo=coinGeometry(),coinMat=mintedGold()
 const ringGeo=ringShape(.16,.24,18)
 ringGeo.rotateX(-Math.PI/2)
 const ringMat=ringMaterial(0xffe47a,.45)
 const coins=state.coins=[],visible=[]
 const coinBatch=new T.InstancedMesh(coinGeo,coinMat,maxCoinDraw)
 const glowBatch=new T.InstancedMesh(ringGeo,ringMat,maxCoinDraw)
 const matrix=new T.Matrix4()
 coinBatch.name='夜市金币'
 glowBatch.name='金币光圈'
 const batches=[coinBatch,glowBatch]
 for(const batch of batches){
   batch.frustumCulled=batch.visible=false
   batch.count=0
   batch.userData.skipReflection=true
   batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
   scene.add(batch)
 }

 function drop(x,z,count=3,value=4){
  const baseY=height(x,z)
  for(let i=0;i<count;i++){
   const ang=i*(Math.PI*2/count)+Math.random()*.8
   const spd=1.35+Math.random()*1.1
   coins.push({
    x,z,y:baseY+.95,
    vx:Math.sin(ang)*spd,
    vz:Math.cos(ang)*spd,
    vy:3.1+Math.random()*1.2,
    value,age:0,phase:Math.random()*Math.PI*2
   })
  }
 }

 function update(dt,st){
  if(!coins.length)return
  const p=st.player
  const groundP=height(p.x,p.z)
  for(let i=coins.length-1;i>=0;i--){
   const c=coins[i]
   c.age+=dt
   if(c.age>45){
    coins.splice(i,1)
    continue
   }
   const g=height(c.x,c.z)
   const floor=g+.20
   c.vy-=11.5*dt
   if(c.vx||c.vz){
    const x=c.x+c.vx*dt,z=c.z+c.vz*dt
    if(world?.wall(x,z,.06)||Math.abs(c.vx)+Math.abs(c.vz)<.025)c.vx=c.vz=0
    else {c.x=x;c.z=z}
   }
   c.y+=c.vy*dt
   c.vx*=Math.exp(-dt*3.2)
   c.vz*=Math.exp(-dt*3.2)
   if(c.y<floor){
    c.y=floor
    if(Math.abs(c.vy)>.6)c.vy*=-.42
    else c.vy=0
   }
   // The permanent clasp widens attraction, never the pickup contact.
   const d=p.deck?Infinity:distance(p,c)
   const radius=st.lanterns?.gear&1?3:1.85
   if(d>=radius||c.age<=.25||world&&!world.clear(p,c))continue
   {
    const pull=Math.min(d,(radius-d)*12*dt)
    const inv=1/Math.max(.05,d)
    c.x+=(p.x-c.x)*inv*pull
    c.z+=(p.z-c.z)*inv*pull
    c.y+=(groundP+.8-c.y)*Math.min(1,dt*8)
   }
   if(d<.58&&c.age>.25){
    st.money+=c.value
    st.coinsCollected=(st.coinsCollected||0)+c.value
    sound.coin()
    const rounds=st.pack?.scavenge?.()
    hud.toast('拾取金币 +¥'+c.value+(rounds?' · '+rounds:''))
    coins.splice(i,1)
    continue
   }
  }
 }

 // Submit at most two draws. Offscreen and over-budget drops keep their
 // own expiry and value. Transform uploads happen once per rendered frame.
 function draw(compact){
  if(!coins.length&&!coinBatch.visible)return
  const p=state.player,cap=compact?24:maxCoinDraw,range=compact?18:32
  visible.length=0
  for(const c of coins){
   const d2=(c.x-p.x)**2+(c.z-p.z)**2
   if(d2>range*range)continue
   c.d2=d2
   if(visible.length<cap)visible.push(c)
   else{
    let far=0
    for(let i=1;i<cap;i++)if(visible[i].d2>visible[far].d2)far=i
    if(d2<visible[far].d2)visible[far]=c
   }
  }
  const t=state.time
  for(let i=0;i<visible.length;i++){
   const c=visible[i]
   const bob=c.vy===0?Math.sin(t*4.5+c.phase)*.05:0
   matrix.makeRotationY(t*4.2+c.phase)
   matrix.setPosition(c.x,c.y+bob,c.z)
   coinBatch.setMatrixAt(i,matrix)
   const pulse=.85+.25*Math.sin(t*5+c.phase)
   matrix.makeScale(pulse,pulse,pulse)
   matrix.setPosition(c.x,height(c.x,c.z)+.02,c.z)
   glowBatch.setMatrixAt(i,matrix)
  }
  for(const batch of batches){
   batch.count=visible.length
   batch.visible=batch.count>0
   if(!batch.visible)continue
   batch.instanceMatrix.clearUpdateRanges()
   batch.instanceMatrix.addUpdateRange(0,batch.count*16)
   batch.instanceMatrix.needsUpdate=true
  }
 }
 function clear(){
  coins.length=visible.length=0
  for(const batch of batches){batch.visible=false;batch.count=0}
 }
 return {drop,update,draw,clear,coinBatch,glowBatch}
}
