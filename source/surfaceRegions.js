// Classification runs once when the existing batches are decoded. Layer IDs
// are bytes, never written over pigment, UVs, finish, surface or LOD indices.
import {marketParts} from './marketRegions.js'
import { MAT, UNTREATED } from './surfaceMaps.js'

// One connected patch can span several height bands or include a shaded
// corner. Fall back to fine concrete on disputed faces instead of splitting
// a quad diagonally. Hard-edged faces in the pack have separate vertices.
function reconcile(ids,indices,finish,parts) {
  const links=new Uint32Array(ids.length)
  function root(i) {
    while(links[i]){
      const parent=links[i]-1
      if(links[parent])links[i]=links[parent]
      i=parent
    }
    return i
  }
  for(let j=0;j<indices.length;j+=3){
    const gloss=finish[indices[j]*4+3]
    if(!parts&&gloss!==38&&gloss!==181)continue
    const a=root(indices[j])
    for(let k=j+1;k<=j+2;k++){
      const b=root(indices[k])
      if(a===b)continue
      links[b]=a+1
      if((gloss===38||gloss===181)&&ids[a]!==ids[b])ids[a]=gloss===181?MAT.plastic:MAT.concrete
      // A connected patch crossing a region boundary keeps the base
      // material. Compare only the part, retaining each corner's UV bits.
      if(parts&&(parts[a]>>2)!==(parts[b]>>2))parts[a]=0
    }
  }
  for(let i=0;i<ids.length;i++)if(links[i]){
    const a=root(i)
    if(finish[i*4+3]===38||finish[i*4+3]===181)ids[i]=ids[a]
    if(parts&&!parts[a])parts[i]=0
  }
}

export function streetLayers(chunk, positions, normals, pigment, finish, indices, parts=null) {
  const {kind,texture,bike}=chunk
  if(kind==='leaf'||kind==='shadow'||chunk.crowd)return null
  const count=positions.length/3
  if(kind==='road')return new Uint8Array(count).fill(MAT.asphalt)
  if(kind==='pane'||kind==='glass')return new Uint8Array(count).fill(MAT.glass)
  // In city2.gz only the repeating upper facades (11) and sidewalk (12)
  // are non-emissive solid maps. Unknown images and all lettering bypass
  // the detail shader altogether, even when the atlas happens to be dark.
  if(kind!=='solid'||(texture>=0&&texture!==11&&texture!==12))return null
  const ids=new Uint8Array(count)
  for(let i=0;i<count;i++){
    const k=i*3, f=i*4, y=positions[k+1], ny=normals[k+1]
    const side=Math.abs(positions[k]), gloss=finish[f+3]
    if(texture>=0){
      if(finish[f]||finish[f+1]||finish[f+2])return null
      if(texture===12){
        if(ny<125||y<.12||y>.15)return null
        ids[i]=MAT.tile
      }else{
        if(Math.abs(ny)>3||y<5)return null
        ids[i]=side<7.1?MAT.brick:MAT.stucco
      }
    }else if(bike>=0){
      ids[i]=gloss===168?MAT.metal:MAT.plastic
    }else if(gloss===145){
      // The only luminous geometry to detail is the indoor floor itself.
      ids[i]=ny>125&&side>7.2&&y>.213&&y<.224?MAT.tile:UNTREATED
    }else if(gloss===38){
      if(ny>120&&y>5.25)ids[i]=MAT.roof
      else if(ny>120&&y>.12&&y<.15)ids[i]=MAT.tile
      else if(y<.04&&ny>120)ids[i]=UNTREATED // road markings
      else if(pigment[k]>pigment[k+2]*1.9&&y<1.7&&side>7.5)ids[i]=MAT.wood
      else if(Math.abs(ny)<12&&side>6.4)ids[i]=MAT.stucco
      else ids[i]=MAT.concrete
    }else if(gloss===168)ids[i]=MAT.metal
    else if(gloss===181){
      // The varnished plinths, shelves and counters share a gloss code
      // with outdoor plastic. Only use grain on warm shop-interior panels.
      const r=pigment[k],g=pigment[k+1],b=pigment[k+2]
      ids[i]=side>7.35&&side<12&&y>.2&&y<2.4&&positions[k+2]>-168&&
        r>1.25*g&&g>1.43*b&&r<2.25*g?MAT.wood:MAT.plastic
    }else if(gloss===25)ids[i]=MAT.plastic
    else ids[i]=UNTREATED
  }
  if(texture<0&&bike<0){
    if(parts)marketParts(positions,normals,pigment,finish,indices,chunk.large,ids,parts)
    reconcile(ids,indices,finish,parts)
  }
  return ids
}

// Use the post-cargoShift positions in harbour-local metres. Each Build node
// can hold both buildings and unrelated objects. A colour test alone would
// also mark the sand underneath the piers or the quay wall as timber.
export function portLayers(name,geometry,pigment) {
  const family=name.split('_')[0]
  const {position,normal}=geometry.attributes, indices=geometry.index.array
  const ids=new Uint8Array(position.count).fill(UNTREATED)
  if(family==='Rock')return ids.fill(MAT.concrete)
  if(!['Build','Detail','Ground','Facade'].includes(family))return ids
  const p=position.array
  for(let j=0;j<indices.length;j+=3){
    const a=indices[j],b=indices[j+1],c=indices[j+2]
    const i=a*3,k=b*3,l=c*3
    const x=(p[i]+p[k]+p[l])/3, y=(p[i+1]+p[k+1]+p[l+1])/3
    const z=(p[i+2]+p[k+2]+p[l+2])/3, ny=normal.getY(a)
    const r=pigment[i],g=pigment[i+1],blue=pigment[i+2]
    let id=UNTREATED
    if(family==='Ground'){
      // The road paint mask refines this to asphalt in the fragment shader.
      if(z<=0 && y>.5 && g<r*1.45 && r<blue*1.8)id=MAT.concrete
    }else if(family==='Facade'){
      id=blue>r*1.65&&blue>.07?MAT.glass:r>blue*2?MAT.wood:MAT.metal
    }else if(family==='Detail'){
      // The eastern breakwater shares Detail with the cargo and pier lights.
      if(x>57&&z>0&&y<1.2)id=MAT.concrete
      else id=z<0 && r>blue*2.5 && r>g*1.35?MAT.wood:MAT.metal
    }else if(z>0 && z<26.3 && y<2 && r>blue*1.8 &&
             Math.min(Math.abs(x+22),Math.abs(x-2),Math.abs(x-28))<2.05){
      id=MAT.wood
    }else if(x>42.6&&x<47.4&&z>7.5&&z<16.5&&y>-.8){
      if(ny>.9&&y<.8&&r>blue*2)id=MAT.wood
      else id=blue>g&&blue>r*1.65&&y>1.26?MAT.glass:MAT.metal
    }else if(z>-.5||y<2.1)id=MAT.concrete
    else if(ny>.65&&y>4.5)id=MAT.roof
    else if(Math.abs(ny)<.25)id=r>g*1.9?MAT.brick:MAT.stucco
    else id=MAT.concrete
    ids[a]=ids[b]=ids[c]=id
  }
  return ids
}
