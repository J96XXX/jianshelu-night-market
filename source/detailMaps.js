// Small linear, mipmapped surfaces shared by all instances of a prop.
// RGB carries the diffuse multiplier. The second texture packs elevation
// in R and roughness in G. No canvas readback, network or game RNG.
import * as T from 'three'

const maps=new Map()
const tau=2*Math.PI
const clamp=x=>Math.min(1,Math.max(0,x))
function hash(x,y,seed){
  let v=Math.imul(x,0x9e3779b1)^Math.imul(y,0x85ebca6b)^seed
  v=Math.imul(v^(v>>>16),0x7feb352d)
  v=Math.imul(v^(v>>>15),0x846ca68b)
  return ((v^(v>>>16))>>>0)/4294967296
}
const mix=(a,b,t)=>a+(b-a)*t
function noise(u,v,w,h,seed=1){
  let x=u*w,y=v*h
  const i=Math.floor(x),j=Math.floor(y)
  x-=i;y-=j
  x*=x*(3-2*x);y*=y*(3-2*y)
  const a=(i+w)%w,b=(j+h)%h,c=(a+1)%w,d=(b+1)%h
  return mix(mix(hash(a,b,seed),hash(c,b,seed),x),mix(hash(a,d,seed),hash(c,d,seed),x),y)
}
// Distance in radii to a droplet, pore or blister. Vary each cell's size
// and centre without crossing cell boundaries at the cylindrical seam.
function spot(u,v,w,h,seed){
  const x=u*w,y=v*h,i=Math.floor(x),j=Math.floor(y)
  const radius=.075+.253*hash(i,j,seed)
  const a=x-i-.34-.32*hash(i,j,seed+1),b=y-j-.34-.32*hash(i,j,seed+2)
  return Math.sqrt(a*a+b*b)/radius
}
function texture(bytes,w,h,format=T.RGBAFormat){
  const t=new T.DataTexture(bytes,w,h,format)
  t.wrapS=T.RepeatWrapping
  t.magFilter=T.LinearFilter
  t.minFilter=T.LinearMipmapLinearFilter
  t.generateMipmaps=true
  t.needsUpdate=true
  return t
}
const relief={dew:.0015,kraft:.00039,bag:.00075,char:.0009,broth:.00065,
  crepe:.0011,stone:.016,paint:.003,post:.004}

// Warm during the existing street decode so the first purchase never
// triggers a CPU texture bake. Use the city's existing device tier.
export async function prepareDetails(compact){
  for(const kind of ['lamp',...Object.keys(relief)]){
    await new Promise(resolve=>setTimeout(resolve,0))
    detailMaps(kind,compact)
  }
}

export function detailMaps(kind,compact=false){
  if(maps.has(kind))return maps.get(kind)
  const h=compact?80:128,w=['lamp','dew','stone'].includes(kind)?2*h:h
  const color=new Uint8Array(w*h*4)
  const data=kind==='lamp'?null:new Uint8Array(w*h*2)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=(x+.5)/w,v=(y+.5)/h
    const fine=hash(x,y,33)-.5
    const cloud=noise(u,v,8,7,57)
    let r=1,g=1,b=1,a=1,height=.5,rough=.9
    switch(kind){
      case 'dew': {
        const d=Math.min(spot(u,v,23,12,130),spot(u,v,48,26,307))
        const cap=Math.sqrt(Math.max(0,1-d*d))
        const lip=clamp(1-Math.abs(d-1)*4)
        r=.74+.25*cap;g=.87+.12*cap
        a=.25+.56*cap+.17*lip
        rough=.79-.55*cap
        height=.04+.9*cap+.06*lip
        break
      }
      case 'bag':
      case 'kraft': {
        const bag=kind==='bag'
        const warp=noise(u,v,11,91,58)-.5
        const strands=noise(u,v+.04*Math.sin(u*tau),44,90,95)
        const fiber=.24*warp+.22*fine-.23*clamp(6*(strands-.77))
        const fold=bag?clamp(1-Math.abs(Math.abs(u-.5)-.444)*93):0
        const edge=clamp(1-Math.abs(Math.abs(v-.5)-.446)*116)
        r=.9+fiber+.09*(cloud-.5)-.21*fold-.15*edge
        g=r-.045;b=g-.047
        height=.52+.58*fiber-.27*fold+.19*edge
        rough=.88+.14*warp
        break
      }
      case 'char': {
        const grain=noise(u,v,22,18,42)
        const sear=Math.abs(Math.sin((3*v+.21*Math.sin(tau*u)+.09*cloud)*Math.PI))
        const grill=clamp((.39-sear)*3.6)*(.65+.35*grain)
        const burnt=clamp(3.1*(Math.abs(v-.5)-.23)+.6*(cloud-.45)+.62*grill)
        const spice=clamp(8*(grain+.22*fine-.83))
        r=.98-.77*burnt+.32*spice+.13*fine
        g=.91-.74*burnt-.18*spice;b=.78-.62*burnt
        height=.42+.32*grain-.26*grill+.12*fine
        rough=.51+.44*burnt+.13*grain
        break
      }
      case 'broth': {
        const rho=Math.hypot(u-.5,v-.5)
        const d=spot(u,v,21,21,482)
        const bubble=clamp(1-Math.abs(d-.78)*3.4)*clamp(17*(rho-.34)+cloud)
        const pool=clamp((.96-spot(u,v,12,12,18)+.42*(cloud-.5))*5)
        const chili=clamp(4.5*(noise(u,v,28,25,80)-.73))
        r=.82+.16*pool+.14*cloud+.39*bubble
        g=.72+.21*pool-.49*chili+.35*bubble
        b=.56-.24*pool+.58*bubble-.17*chili
        height=.3+.53*bubble+.11*pool+.14*cloud
        rough=.69-.44*pool+.28*bubble
        break
      }
      case 'crepe': {
        const d=spot(u,v,12,10,195)
        const blister=clamp(1-d*d)
        const toast=clamp((.62-cloud)*1.85+.62*blister+.15*fine)
        const flake=clamp(6*(noise(u,v,42,34,118)-.72))
        r=1-.34*toast+.15*fine-.16*flake
        g=.98-.62*toast-.25*flake;b=.92-.72*toast-.17*flake
        height=.44+.33*blister+.19*fine+.12*cloud
        rough=.91-.26*toast
        break
      }
      case 'lamp': {
        const glow=Math.pow(Math.sin(v*Math.PI),1.48)
        const thread=noise(u,v,43,103,17)-.5
        const rib=clamp((Math.cos(u*tau*24)-.91)*12)
        const paper=.95+.19*thread+.115*fine+.093*(cloud-.5)-.16*rib
        // Repeating gilt diamonds above and below the rice-paper belly.
        const band=Math.abs(v-.5)
        const diamond=Math.abs((u*16)%1-.5)+Math.abs(band-.26)*7.6
        const gilt=.83*clamp(1-Math.abs(diamond-.39)*15)+.62*clamp(1-Math.abs(band-.323)*180)
        r=(.26+.72*glow)*paper+.22*gilt
        g=(.042+.55*glow*glow)*paper+.52*gilt
        b=(.021+.25*glow*glow)*paper+.28*gilt
        break
      }
      case 'stone': {
        const row=Math.floor(v*2)
        const j=(u*5+row*.5)%1,k=v*2%1
        const gap=Math.min(j,1-j,k,1-k)+.013*fine
        const mortar=clamp((.043-gap)*38)
        const bevel=clamp(1-Math.abs(gap-.057)*38)
        const block=hash(Math.floor(u*5+row*.5)%5,row,65)
        const pit=clamp((noise(u,v,91,53,11)-.77)*6)
        r=.71+.15*block+.12*cloud+.19*fine-.34*mortar+.095*bevel-.2*pit
        g=r*.955;b=r*.89
        rough=.83+.14*mortar+.06*fine
        height=.69-.52*mortar+.12*fine-.16*pit
        break
      }
      case 'post':
      case 'paint': {
        const post=kind==='post'
        const streak=noise(u,v,post?41:19,4,23)
        const foot=clamp(1-4.5*v)
        const chip=clamp((.53*cloud+.31*streak+.27*fine+.18*foot-.635)*14)
        const rust=clamp(.84*streak+.37*foot+.18*fine)
        const finish=.44+.12*cloud+.12*streak-.15*foot
        r=mix(finish,1,chip)
        g=mix(finish,.94-.53*rust,chip)
        b=mix(finish,.85-.61*rust,chip)
        height=.69+.14*fine-.35*chip
        rough=mix(.65,.48+.48*rust,chip)+.09*foot
        break
      }
      default: throw new Error('Unknown finish '+kind)
    }
    const i=(y*w+x)*4
    color[i]=Math.round(clamp(r)*255)
    color[i+1]=Math.round(clamp(g)*255)
    color[i+2]=Math.round(clamp(b)*255)
    color[i+3]=Math.round(clamp(a)*255)
    if(data){
      data[i>>1]=Math.round(clamp(height)*255)
      data[(i>>1)+1]=Math.round(clamp(rough)*255)
    }
  }
  const result={map:texture(color,w,h)}
  if(data){
    result.bumpMap=result.roughnessMap=texture(data,w,h,T.RGFormat)
    result.bumpScale=relief[kind]
  }
  if(kind==='stone')for(const t of [result.map,result.bumpMap])if(t)t.wrapT=T.RepeatWrapping
  maps.set(kind,result)
  return result
}
