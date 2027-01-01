// Architectural additions follow the packed signboards and actual pane edges.
// Keep a single opaque mesh per stretch, with coarse indices first for the
// existing shadow, reflection and distance passes.
import * as T from 'three'
import {facadeKit,dark,steel,pink,aqua,gold} from './facadeKit.js'
import {MAT} from './surfaceMaps.js'

const fabrics=[0x963432,0x266970,0xb2472c,0x234852,0x78404b,0x326758]

function frontage(chunks,shops){
  const fronts=shops.map(([x,z,,width])=>({side:Math.sign(x),z,width,top:0,windows:[]}))
  for(const c of chunks){
    const pane=c.kind==='pane'
    if(!pane&&(c.kind!=='solid'||c.texture>=0||c.bike>=0||c.crowd))continue
    const g=c.mesh.geometry,p=g.attributes.position.array,idx=g.index.array
    const end=pane?idx.length:c.large
    for(let i=0;i<end;i+=3){
      const a=idx[i]*3,b=idx[i+1]*3,d=idx[i+2]*3
      const x=p[a],ax=Math.abs(x)
      if(ax<6.65||ax>7.7||Math.abs(x-p[b])>.003||Math.abs(x-p[d])>.003)continue
      const y=Math.min(p[a+1],p[b+1],p[d+1]),high=Math.max(p[a+1],p[b+1],p[d+1])
      if(pane ? y<5.6||y>10.6||high-y<1.2 : Math.abs(y-3.02)>.015||high<5.25||ax>7.05)continue
      const lo=Math.min(p[a+2],p[b+2],p[d+2]),hi=Math.max(p[a+2],p[b+2],p[d+2])
      if(hi-lo<(pane?.36:2.5))continue
      const z=(hi+lo)/2
      const bay=fronts.find(f=>f.side*x>0&&Math.abs(f.z-z)<f.width*.5)
      if(!bay)continue
      if(!pane){
        if(Math.abs(bay.width-hi+lo)<.04)bay.top=high
      }else if(ax<6.82||ax>7.2){
        // Adjacent lights of the same sash share one surround.
        const run=bay.windows.find(w=>Math.abs(y-w.y)<.02&&Math.abs(ax-w.x)<.03&&hi>w.lo-.13&&lo<w.hi+.13)
        if(run){
          run.lo=Math.min(run.lo,lo)
          run.hi=Math.max(run.hi,hi)
        }else bay.windows.push({x:ax,y,high,lo,hi})
      }
    }
  }
  return fronts.filter(f=>f.top>0)
}

export function makeFronts(scene,chunks,shops,material,glows=[]){
  const kit=facadeKit(scene,material)
  const {align,piece,condenser}=kit
  const fronts=frontage(chunks,shops)
  for(const [i,f] of fronts.entries()){
    const {side,z}=f
    align(Math.floor((z+168)/27),0,z,0,side)
    const seed=Math.abs(Math.round(z*11)+side*5)
    const tint=seed%3===0?pink:seed%3===1?aqua:gold
    const half=f.width*.5-.08,top=f.top
    // A deep return behind the channel, with a hairline of neon above the text.
    for(const y of [3.045,top-.045])
      piece(0,6.76,y,0,.46,.103,half*2,dark)
    for(const s of [-1,1])
      piece(0,6.76,(3.04+top)/2,half*s,.46,top-3,.095,steel)
    piece(0,6.51,top-.05,0,.048,.048,half*2-.08,dark,MAT.metal,tint)

    // Sloped, stitched awnings stop above the walkable opening.
    if(seed%5!==0){
      const width=Math.min(8.4,f.width-.38)
      const cloth=fabrics[seed%fabrics.length],count=Math.ceil(width/.58)
      const shade=seed%2?0xe2ba86:0xe1d8b9
      const reach=1.23+.12*(seed%4)
      const pitch=Math.atan(.31/reach)
      const cx=7.31-reach/2,edge=7.31-reach
      piece(0,cx,2.80,0,Math.hypot(reach,.31),.067,width,cloth,MAT.plastic,0,pitch)
      piece(0,edge,2.55,0,.06,.19,width,cloth,MAT.plastic)
      piece(1,edge+.07,2.636,0,.065,.046,width-.14,dark,MAT.metal,0xffbd73)
      for(let j=0;j<count;j++){
        const dz=width*((j+.5)/count-.5)
        const tape=seed%3===1?.115:.042
        piece(1,cx,2.84,dz,Math.hypot(reach,.31),.022,tape,shade,MAT.plastic,0,pitch)
        piece(1,edge-.034,2.55,dz,.014,.185,tape,shade,MAT.plastic)
      }
      // Bound hem and brass end caps, sized to the actual pack opening.
      piece(1,edge-.044,2.466,0,.026,.032,width+.035,shade,MAT.plastic)
      for(const s of [-1,1]){
        piece(2,edge,2.557,s*(width/2),.094,.216,.049,0xc29153)
        piece(2,edge+.12,2.655,s*(width/2-.105),.25,.071,.078,dark)
      }
      for(const s of [-1,1])
        piece(1,cx,2.52,s*(width/2-.1),reach,.047,.047,steel,MAT.metal,0,-.15)
    }

    // Two-sided projecting lightboxes read along the axis of the street.
    if(i%3!==1){
      const dz=half-.25,h=Math.min(1.76,top-3.45),cy=top-h/2-.26
      // Match enamel trim to the cloth, with a warmer third accent on hatch bays.
      const neon=seed%3===2?gold:seed%2?0xff6288:0x51dfd1
      glows.push([side*5.49,cy,z+dz,2.38,neon])
      for(const s of [-1,1]){
        piece(0,6.35,cy+s*h*.34,dz,.78,.074,.09,dark)
        piece(0,5.92,cy+s*h*.47,dz,.81,.049,.196,steel,MAT.metal,neon)
      }
      piece(0,5.92,cy,dz,.82,h,.155,0x182639)
      for(const s of [-1,1]){
        piece(0,5.92+s*.381,cy,dz,.046,h,.19,dark,MAT.metal,neon)
        // Open diamond motif and suspended gold stroke on both faces.
        for(const a of [-1,1])for(const b of [-1,1])
          piece(1,5.92+a*.121,cy+.18+b*.121,dz+s*.092,.35,.052,.037,dark,MAT.metal,neon,-a*b*.7854)
        piece(1,5.92,cy-.31,dz+s*.092,.065,.28,.032,dark,MAT.metal,gold)
      }
    }
    const frames=f.windows.sort((a,b)=>a.y-b.y||a.lo-b.lo)
    for(const w of frames){
      const dz=(w.lo+w.hi)/2-z,width=w.hi-w.lo
      piece(1,w.x-.05,w.y-.042,dz,.27,.097,width+.15,steel)
      piece(1,w.x-.045,w.high+.018,dz,.18,.09,width+.12,dark)
      for(const s of [-1,1])
        piece(1,w.x-.041,(w.y+w.high)*.5,dz+s*width*.5,.118,w.high-w.y,.075,dark)
    }
    if(frames.length){
      const w=frames[seed%frames.length]
      const dz=T.MathUtils.clamp((w.lo+w.hi)*.5-z,-half+.62,half-.97)
      const y=w.y-top>.78?w.y-.44:w.y+.53
      if(seed%4!==0)condenser(w.x,y,dz,top)
      const rise=Math.min(5.86,Math.max(...frames.map(p=>p.high))-top)
      const x=frames[0].x-.075
      piece(1,x,top+rise*.5,-half+.11,.11,rise,.11,steel)
      for(let j=1;j<rise;j+=1.37)piece(2,x,top+j,-half+.11,.15,.09,.15,dark)
    }
  }

  streetEnds(kit,chunks,glows)
  return kit.finish()
}

// Work from each outward pane of the curved corners and the two blocks
// behind the market sign. Back faces are offset copies in the city pack.
function streetEnds({align,piece,canopy,windowFrame,condenser,drain},chunks,glows){
  for(const {kind,mesh,box} of chunks){
    if(kind!=='pane'||box.min.z>=-168)continue
    const {position:p,normal:n}=mesh.geometry.attributes
    const idx=mesh.geometry.index.array
    for(let j=0;j<idx.length;j+=3){
      const a=idx[j],b=idx[j+1],c=idx[j+2]
      const y=Math.min(p.getY(a),p.getY(b),p.getY(c))
      const high=Math.max(p.getY(a),p.getY(b),p.getY(c))
      if(y<3.4||y>10.6||high-y<1.5)continue
      // Exactly one triangle of a quad has two lower corners.
      const base=[a,b,c].filter(i=>p.getY(i)===y)
      if(base.length!==2)continue
      const [l,r]=base,x=(p.getX(l)+p.getX(r))/2,z=(p.getZ(l)+p.getZ(r))/2
      if(z> -168||Math.abs(x)>18)continue
      const width=Math.hypot(p.getX(l)-p.getX(r),p.getZ(l)-p.getZ(r))
      if(width<.72||width>1.6)continue
      const nx=n.getX(a),nz=n.getZ(a)
      const corner=z> -195&&x<0
      if(corner ? nx<.085 : z< -199 ? nz<.99 : nx>-.99&&nz<.99)continue
      align('尾',x,z,Math.atan2(nz,-nx))
      windowFrame(width,y,high)
      if(corner&&y<4){
        const hue=z> -177?aqua:pink
        // Short returns cover the wedge between neighbouring curved panels.
        canopy(3.33,width+.065,.79,0x264655,hue)
        if(nx>.975&&nz>0)glows.push([x+.91,3.2,z,2.8,hue])
      }
    }
  }
  // Side street and the two end walls. Keep the text panel at z=-199.11 clear.
  for(const [x,z,angle,w,light] of [
    [8.76,-188,0,12.62,aqua],[14.06,-181.05,Math.PI/2,9.94,pink],
    [-6.25,-199.67,Math.PI/2,10.32,pink],[7.37,-200.53,Math.PI/2,10.35,aqua]
  ]){
    align('尾',x,z,angle)
    const end=z< -199
    const y=end?6.58:3.62
    canopy(y,w,1.18,0x315360,light)
    drain(-w/2+.085,3.12,12.25)
    condenser(0,end?9.77:6.55,w/2-1.46,y+.09)
    for(const sign of [-1,1]){
      const dz=sign*(w/2-.38)
      piece(0,-.135,y+1.37,dz,.29,2.24,.3,0x263647)
      piece(0,-.294,y+1.37,dz,.034,2.08,.062,dark,MAT.metal,light)
    }
    glows.push([x-1.32*Math.cos(angle),y-.18,z+1.32*Math.sin(angle),3.82,light])
  }
  // Gate-side skyline matches the existing tower centres and lit windows.
  for(let i=-5;i<=5;i++){
    const x=i*8,z=84.45+Math.sin(i)*2,h=12+Math.sin(i*87)*8
    align('口',x,z,-Math.PI/2)
    for(let y=2;y<h-1;y+=3.1)for(let j=-2;j<=2;j++)windowFrame(1.12,y-.725,y+.725,1.42*j)
    canopy(3.32,7.84,.93,0x233747,i%2?pink:aqua)
    drain(3.69,2.82,h-.18)
    if(h>8.5)condenser(0,6.6,-2.17,3.45)
  }
}
