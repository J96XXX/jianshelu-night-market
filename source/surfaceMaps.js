import {decodeBytes} from './bytes.js'
// Each layer has a physical repeat size in metres, dry roughness and normal gain.
// RGB stores a neutral, multiplicative colour (linear 0.5 = unchanged).
import * as T from 'three'

// Shared with the standard materials' onBeforeCompile hooks.
export const materialDetail={value:1}

export const SURFACES = [
  // name        width height rough gain
  ['asphalt',    2.4,  2.4,  .80, 1.25],
  ['tile',       2.4,  2.4,  .63, 1.35],
  ['stucco',     2.8,  2.8,  .86,  .95],
  ['brick',      1.6,  1.28, .79, 1.55],
  ['concrete',   3.2,  3.2,  .76, 1.15],
  ['roof',       2.4,  2.4,  .56, 1.65],
  ['metal',      1.1,  1.1,  .34,  .58],
  ['wood',       3.6,  2.2,  .64, 1.05],
  ['glass',      1.8,  2.4,  .14,  .42],
  ['plastic',     .7,   .7,  .47,  .48],
]
export const MAT = Object.fromEntries(SURFACES.map(([name], i) => [name, i]))
export const UNTREATED = 255
const SEED = 0x9517ced9
const tau = 2*Math.PI
const {floor, abs, min, max, sin, sqrt} = Math
const frac = x => x - floor(x)
const clamp = v => min(1,max(0,v))
const smooth = v => v*v*(3-2*v)
const ridge = (d,w) => smooth(clamp(1-abs(d)/w))
const edge = x => .5-abs(frac(x)-.5)

// Integer lattice, independent of Math.random and of layer generation order.
function cell(x,y,seed) {
  let h = Math.imul(x,0x1f123bb5) ^ Math.imul(y,0x5f356495) ^ seed
  h = Math.imul(h ^ (h>>>16),0x7feb352d)
  h = Math.imul(h ^ (h>>>15),0x846ca68b)
  return ((h ^ (h>>>16))>>>0) / 4294967296
}
function noise(u,v,w,h,seed) {
  const x=u*w,y=v*h, dx=smooth(frac(x)),dy=smooth(frac(y))
  // Warped coordinates stay within one tile of [0,1).
  let ix=floor(x),iy=floor(y)
  if(ix<0)ix+=w
  else if(ix>=w)ix-=w
  if(iy<0)iy+=h
  else if(iy>=h)iy-=h
  const jx=ix+1===w?0:ix+1,jy=iy+1===h?0:iy+1
  const a=cell(ix,iy,seed),b=cell(jx,iy,seed),c=cell(ix,jy,seed),d=cell(jx,jy,seed)
  return a+(b-a)*dx+(c-a+(a-b-c+d)*dx)*dy
}

// Sample the same periodic field for pigment, height, roughness and wear.
// u,v increase in the two projection directions. No lighting is baked into RGB.
export function surfaceSample(layer,u,v,seed,out) {
  u=frac(u); v=frac(v)
  const s=seed^Math.imul(layer+1,0x6d2b79f5)
  const broad=noise(u,v,5,5,s)-.5
  const patch=noise(u,v,16,16,s+1)-.5
  const grain=noise(u,v,105,105,s+2)-.5
  const grit=noise(u,v,219,219,s+3)-.5
  let tint=0, value=1, height=.5, rough=SURFACES[layer][3], wear=0
  switch(layer) {
    case MAT.asphalt: {
      const aggregate=grain*.68+grit*.32
      const chip=smooth(clamp((aggregate-.19)*5))
      const fracture=ridge(noise(u,v+patch*.06,4,4,s+4)-.5,.023)*clamp(.38+patch*2)
      const tar=smooth(clamp((broad+.22*patch-.10)*4))
      wear=clamp(.17+chip*.52+fracture*.68+patch*.34)
      value+=aggregate*.57+chip*.21-tar*.17-fracture*.33+broad*.10
      height+=aggregate*.48+chip*.10-fracture*.27-tar*.08
      rough+=grain*.16-tar*.19+fracture*.07
      tint=chip*.037-tar*.025
      break
    }
    case MAT.tile:
    case MAT.brick: {
      // Four 60 cm paving slabs or staggered brickwork, six bricks across.
      const brick=layer===MAT.brick, cols=brick?6:4,rows=brick?12:4
      const y=v*rows,x=u*cols+(brick?(floor(y)%2)*.5:0)
      const seam=min(edge(x)/cols,edge(y)/rows)
      const joint=ridge(seam,(brick?.008:.006)+.002*grain)
      const lot=(cell(floor(x)%cols,floor(y),s+5)-.5)*(1-joint)
      const lip=ridge(seam,.017)
      const spall=lip*clamp(grain*3+patch)
      wear=clamp(.11+lip*.42+spall+patch*.48)
      value+=lot*(brick?.29:.17)+broad*.11+grain*(brick?.24:.10)+grit*.10
      value+=joint*(brick?.32:-.38)-lip*.09-spall*.23
      height+=lot*.045+grain*(brick?.086:.04)-joint*.21-lip*.11-spall*.12
      rough+=lot*.13+grain*.11+lip*.17
      tint=brick?.035+lot*.09-joint*.05:lot*.06
      break
    }
    case MAT.stucco: {
      const streak=noise(u,v,52,3,s+4)-.5
      const flake=smooth(clamp((patch+broad*.46+grain*.19-.30)*7))
      wear=clamp(.17+streak*.38+flake*.63+patch*.23)
      value+=broad*.13+grain*.22+grit*.1-streak*.12-flake*.17
      height+=grain*.17+grit*.10-flake*.12
      rough+=.13*grain+.06*flake
      tint=.035*patch+.028*flake
      break
    }
    case MAT.concrete: {
      const pit=smooth(clamp((-grain-.27+grit*.33)*8))
      const vein=ridge(noise(u+grain*.006,v,6,5,s+4)-.55,.014)*clamp(patch*2)
      wear=clamp(.24+patch*.48+pit*.48+vein*.42)
      value+=.23*broad+.15*patch+.15*grit-.25*pit-.25*vein
      height+=.08*patch+.10*grain+.065*grit-.22*pit-.18*vein
      rough+=.13*patch+.11*pit
      tint=.03*broad
      break
    }
    case MAT.roof: {
      const rib=ridge(edge(u*10),.17), lap=ridge(edge(v*2),.018)
      const rust=clamp((patch+.4*broad+.28*rib-.29)*3)
      wear=clamp(.12+.26*rib+.4*lap+.78*rust)
      value+=.1*broad+.07*grain-.16*lap-.18*rust
      height+=.29*rib-.12*lap+.037*grain
      rough+=.22*rust+.12*patch
      tint=rust*.14
      break
    }
    case MAT.metal: {
      const brush=noise(u,v,5,198,s+4)-.5
      const scratch=ridge(edge(v*9+u*2+.08*broad),.049)*clamp(patch*2)
      wear=clamp(.15+.34*broad+.18*patch+.63*scratch)
      value+=.14*brush+.055*grit-.12*wear+.12*scratch
      height+=.093*brush+.04*grain-.105*scratch
      rough+=.21*brush+.16*wear+.09*patch
      tint=wear*.032
      break
    }
    case MAT.wood: {
      // Grain follows U. Knots bend the fibres, without drawing new joints
      // across the physical 0.50 m planks / 0.55 m pitch of the piers.
      const knotX=frac(u+.17)-.5,knotY=frac(v+.21)-.5
      const ring=sqrt(knotX*knotX+2.7*knotY*knotY)
      const knot=ridge(ring,.068)
      const bend=v+.038*broad+.004*patch+.039*knot
      const fibres=noise(u,bend,7,120,s+4)-.5
      const growth=sin(tau*(bend*36+fibres*.46))
      const split=ridge(fibres+.31,.048)*clamp(patch+.48)
      wear=clamp(.23+.46*broad+.65*split+.17*growth)
      value+=.43*fibres+.12*growth+.17*broad+.09*grit-.37*knot-.3*split
      height+=.2*fibres+.074*growth-.09*knot-.11*split
      rough+=.17*fibres+.15*split
      tint=.05+.046*growth-.12*wear
      break
    }
    case MAT.glass: {
      const run=noise(u+.003*patch,v,106,5,s+4)
      const speck=smooth(clamp((grain+.3*patch-.32)*8))
      wear=clamp(.12+.26*broad+.4*max(0,run-.64)+.09*grit+.28*speck)
      value+=.037*patch-.13*wear
      height+=.09*run+.015*grain+.08*speck
      rough+=.43*wear+.02*grit
      tint=-.012
      break
    }
    case MAT.plastic: {
      const scuff=smooth(clamp((patch+.67*broad-.29)*5))
      wear=clamp(.12+.25*grain+.72*scuff)
      value+=.075*grain+.07*grit+.095*scuff
      height+=.09*grain+.036*grit-.031*scuff
      rough+=.17*scuff+.09*patch
      break
    }
  }
  out[0]=value+tint; out[1]=value; out[2]=value-tint
  out[3]=clamp(height); out[4]=clamp(rough); out[5]=clamp(wear)
  return out
}

const byte = v => Math.round(clamp(v)*255)
const srgb = Uint8Array.from({length:1025},(_,i)=>{
  const c=i/1024
  return byte(c<=.0031308 ? 12.92*c : 1.055*c**(1/2.4)-.055)
})

export async function bakeSurfaces(size,seed=SEED,yieldFrame) {
  const pixels=size*size, count=SURFACES.length
  const color=new Uint8Array(pixels*count*4), data=new Uint8Array(color.length)
  const heights=new Float32Array(pixels), v=new Float64Array(6)
  for(let layer=0;layer<count;layer++){
    if(yieldFrame)await yieldFrame()
    const start=layer*pixels
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const k=y*size+x,i=(start+k)*4
      surfaceSample(layer,(x+.5)/size,(y+.5)/size,seed,v)
      for(let j=0;j<3;j++)color[i+j]=srgb[Math.round(clamp(v[j]*.5)*1024)]
      color[i+3]=byte(v[3])
      heights[k]=v[3]
      data[i+2]=byte(v[4]); data[i+3]=byte(v[5])
    }
    // Wrapped central difference, with a physical texel size correction.
    const [,w,h,,gain]=SURFACES[layer]
    const dx=gain*size/256,dy=dx*w/h
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const k=y*size+x,i=(start+k)*4
      const a=(heights[y*size+(x+size-1)%size]-heights[y*size+(x+1)%size])*dx
      const b=(heights[((y+size-1)%size)*size+x]-heights[((y+1)%size)*size+x])*dy
      const inv=.5/sqrt(1+a*a+b*b)
      data[i]=byte(.5+a*inv); data[i+1]=byte(.5+b*inv)
    }
  }
  return {color,data}
}

// One shared set of five calibrated scans for the market, entrances and port.
// Keep the underlying material ID for surface-specific shading and debugging.
export const STREET_LAYERS=['asphalt','concrete','stucco','wood','metal']
export const STREET_FIRST=SURFACES.length
export const SCAN=Object.fromEntries(STREET_LAYERS.map((name,i)=>[name,STREET_FIRST+i]))
export const scanIndices=SURFACES.map(([name],i)=>{
  const alias={tile:'concrete',brick:'stucco',roof:'metal'}
  return SCAN[alias[name]||name]??i
})

export async function readStreetScans(size){
  const tag=document.getElementById('streetScans')
  const bytes=decodeBytes(tag.textContent)
  tag.remove()
  const image=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}),{colorSpaceConversion:'none'})
  const canvas=document.createElement('canvas')
  canvas.width=3*size
  canvas.height=STREET_LAYERS.length*size
  const ctx=canvas.getContext('2d',{alpha:false})
  ctx.drawImage(image,0,0,canvas.width,canvas.height)
  image.close()
  return ctx.getImageData(0,0,canvas.width,canvas.height).data
}

export function appendStreetScans(size,original,atlas){
  const row=4*size, start=original.color.length
  const length=STREET_LAYERS.length*size*row
  if(atlas.length!==length*3)throw Error('Invalid street scan dimensions')
  const color=new Uint8Array(start+length),data=new Uint8Array(start+length)
  color.set(original.color)
  data.set(original.data)
  for(let i=0;i<length;i+=row){
    const at=start+i
    color.set(atlas.subarray(i*3,i*3+row),at)
    data.set(atlas.subarray(i*3+row,i*3+2*row),at)
    for(let j=0;j<row;j+=4){
      const h=atlas[i*3+2*row+j]
      color[at+j+3]=h
      data[at+j+3]=Math.max(0,160-h)
    }
  }
  return {color,data}
}

export async function surfaceUniforms(size,scans=null) {
  const [original,atlas]=await Promise.all([
    bakeSurfaces(size,SEED,()=>new Promise(resolve=>setTimeout(resolve,0))),scans
  ])
  const {color,data}=atlas?appendStreetScans(size,original,atlas):original
  const depth=color.length/(4*size*size)
  function array(bytes,space) {
    const t=new T.DataArrayTexture(bytes,size,size,depth)
    t.colorSpace=space
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.generateMipmaps=true
    t.minFilter=T.LinearMipmapLinearFilter
    t.magFilter=T.LinearFilter
    // Preserve road grain at grazing angles. Filter the normal layer less.
    t.anisotropy=(size>=256?2:1)*(space===T.SRGBColorSpace?2:1)
    t.needsUpdate=true
    return {value:t}
  }
  return {
    surfaceColor:array(color,T.SRGBColorSpace),
    surfaceData:array(data,T.NoColorSpace),
    surfaceScale:{value:SURFACES.map(([,w,h,r])=>new T.Vector3(1/w,1/h,r))},
    surfaceDetail:{value:1}
  }
}
