import * as T from 'three'
import {PART} from './vehicleSurface.js'

// city2 stores world-space batches. Undo the parking transform once, before
// the player can move a vehicle. Preserve the original LOD index prefixes.
export function parkedBike(geo,[x0,y0,z0,angle]){
  const {position,pigment,finish}=geo.attributes
  const cs=Math.cos(angle),sn=Math.sin(angle)
  const local=new Int16Array(position.count*4)
  const paint=new T.Color(0,0,0)
  let samples=0
  // Components sharing a clear coat include the body, lamp, mirrors, wheel
  // centres and rain canopy. Give each connected shell one finish.
  const parent=new Uint16Array(position.count)
  for(let i=0;i<parent.length;i++)parent[i]=i
  function root(i){
    while(i!==parent[i])i=parent[i]=parent[parent[i]]
    return i
  }
  const idx=geo.index.array
  for(let i=0;i<idx.length;i+=3){
    const a=root(idx[i])
    parent[root(idx[i+1])]=a
    parent[root(idx[i+2])]=a
  }
  const shells=new Map()
  for(let i=0;i<position.count;i++){
    const dx=position.getX(i)-x0,dz=position.getZ(i)-z0
    const x=dx*cs-dz*sn,y=position.getY(i)-y0,z=dx*sn+dz*cs
    const a=root(i),gloss=finish.array[4*i+3]
    let shell=shells.get(a)
    if(!shell){
      shell={gloss,x:0,y:0,z:0,n:0}
      shells.set(a,shell)
    }
    shell.x+=Math.abs(x)
    shell.y+=y
    shell.z+=z
    shell.n++
    if(gloss===181&&y>.26&&y<.875&&z<-.335&&Math.abs(x)>.095){
      // The street shader squares these bytes. Average in linear space.
      paint.r+=pigment.getX(i)**2
      paint.g+=pigment.getY(i)**2
      paint.b+=pigment.getZ(i)**2
      samples++
    }
    local[4*i]=Math.round(x*10000)
    local[4*i+1]=Math.round(y*10000)
    local[4*i+2]=Math.round(z*10000)
  }
  for(const s of shells.values()){
    const x=s.x/s.n,y=s.y/s.n,z=s.z/s.n
    if(s.gloss===25)s.id=y>.6?PART.seat:x<.061&&Math.abs(z)>.38?PART.tire:PART.trim
    else if(s.gloss===168)s.id=y<.4&&x<.07?PART.rim:PART.chrome
    else if(y>1.4)s.id=PART.trim
    else if(y>1.11&&x>.24)s.id=PART.glass
    else if(y>.9&&z<-.47)s.id=PART.lens
    else if(y<.29&&x<.07)s.id=PART.metal
    else s.id=PART.paint
  }
  for(let i=0;i<position.count;i++){
    const k=i*4,id=shells.get(root(i)).id
    if(id===PART.tire){
      local[k+1]-=2340
      local[k+2]-=local[k+2]<0?-6260:5420
    }
    local[k+3]=id
  }
  geo.setAttribute('bikeLocal',new T.BufferAttribute(local,4))
  return samples?paint.multiplyScalar(1/samples):null
}
