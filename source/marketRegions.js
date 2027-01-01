import {MAT} from './surfaceMaps.js'

// These anchors are shared with the interaction code. The geometry has no
// object names left after baking and the two seats share the same pigment.
export const diningCenters=[
   [-3.251,28.89],[3.251,21.86],[-3.251,-10.18],
   [-3.251,-84.895],[3.251,-102.165],[-3.251,-137.87],[3.251,-160.56]
 ]

// One extra byte per static solid vertex. Two low bits locate the corner
// on rectangular panels. Seat numbers start at 32 (two per table).
export const PART={
  LETTER:1, TRIM:2, STEEL:3, WORKTOP:4, GRIDDLE:5, CABINET:6,
  TIMBER:7, SHELF:8, FROSTED:9, CANVAS:10, ROLL:11, TABLE:12,
  LIP:13, TUBE:14, BACKING:15, BARK:16, POST:17, SEAT:32
}

// A single batch can contain several different-sized prints. Retain the
// original UVs. The circular street emblems (14) have radial UVs instead.
export function panelDimensions(p,texture){
  const size=new Float32Array(p.length/3*2)
  if(texture===14)return size
  for(let k=0;k+11<p.length;k+=12){
    const w=Math.hypot(p[k+3]-p[k],p[k+4]-p[k+1],p[k+5]-p[k+2])
    const h=Math.hypot(p[k+6]-p[k+3],p[k+7]-p[k+4],p[k+8]-p[k+5])
    for(let j=0;j<8;j+=2){
      size[k/3*2+j]=w
      size[k/3*2+j+1]=h
    }
  }
  return size
}

function diningPart(x,y,z,ny,gloss,red,green){
  for(let j=0;j<diningCenters.length;j++){
    const center=diningCenters[j]
    const dx=x-center[0],dz=z-center[1],az=Math.abs(dz)
    if(Math.abs(dx)>.355||az>.95)continue
    if(az<.52){
      if(gloss===168&&y<.62)return PART.TUBE*4
      if(gloss===181&&Math.abs(dx)>.345&&az>.505&&y>.575&&y<.64)
        return ny>125?PART.TABLE*4+(dx>0?1:0)+(dz>0?2:0):PART.LIP*4
    }else if(gloss===181&&y<.345&&Math.abs(dx)<.175&&az>.59&&red>4*green){
      return (PART.SEAT+j*2+(dz>0?1:0))*4
    }
  }
  return 0
}

export function marketParts(p,n,r,f,index,large,layers,ids){
  for(let i=0;i<ids.length;i++){
    const k=i*3,x=p[k],s=Math.abs(x),y=p[k+1],z=p[k+2],gloss=f[i*4+3]
    // Street trees share the matte finish with concrete and signage.
    // Separate the brown trunk and branching crown from the grey poles.
    if(gloss===38&&z> -168&&y>.145&&y<8.7&&s<6.19&&s>(y>3.2?3.05:4.38)&&
       r[k]<104&&r[k]>1.46*r[k+2]&&r[k]<2.48*r[k+2]&&r[k]>1.12*r[k+1]){
      ids[i]=PART.BARK*4
      continue
    }
    if(gloss===168&&(z< -199.3||
       (s>4.39&&s<4.71&&z> -168&&y>.13&&y<5.92&&(y<1||y>5.7)))){
      ids[i]=PART.POST*4
      continue
    }
    if(y>5.6||s<1.85||s>11.2)continue
    if(s>6.22&&s<7.38&&y>=3){
      if(gloss===145)ids[i]=PART.LETTER*4
      else if(gloss===168||gloss===181)ids[i]=PART.TRIM*4
      continue
    }
    if(gloss===145||y>2.92)continue
    const cart=s<4.18&&z> -190&&z<65
    const shop=s>7.35&&z> -168&&y>.225
    if(!cart&&!shop)continue
    if(cart&&s>2.89&&s<3.61&&y<.65){
      const code=diningPart(x,y,z,n[k+1],gloss,r[k],r[k+1])
      if(code){ids[i]=code;continue}
    }
    let part=0
    if(gloss===168)part=PART.STEEL
    else if(cart&&y>2.28&&gloss===38&&r[k]>3*r[k+1])part=PART.ROLL
    else if(layers[i]===MAT.wood)part=PART.TIMBER
    else if(gloss===181||gloss===25)part=PART.FROSTED
    ids[i]=part*4
  }

  // In the large LOD prefix, box faces retain both consecutive triangles.
  // Only label complete pairs. Small, curved and shared faces keep their
  // underlying finish and never receive a synthetic rectangular outline.
  for(let j=0;j+5<large;j+=3){
    const a=index[j],b=index[j+1],c=index[j+2],d=index[j+5]
    if(a!==index[j+3]||c!==index[j+4]||b!==a+1||c!==a+2||d!==a+3)continue
    j+=3
    const k=a*3,m=c*3
    const s=Math.abs((p[k]+p[m])*.5),y=(p[k+1]+p[m+1])*.5,z=(p[k+2]+p[m+2])*.5
    if(s<1.85||s>11.15||y>5.6||y<.24)continue
    const gloss=f[4*a+3],ny=n[k+1],top=ny>125
    if(gloss===145||Math.abs(ny)>3&&!top)continue
    const u=top||Math.abs(n[k+2])>90?0:2,v=top?2:1
    const midU=(p[k+u]+p[m+u])*.5,midV=(p[k+v]+p[m+v])*.5
    const width=Math.abs(p[k+u]-p[m+u]),height=Math.abs(p[k+v]-p[m+v])
    let part=0
    if(s<4.18&&z> -190&&z<65){
      if(top&&gloss===168){
        if(y>2.25&&y<2.91&&width>.78&&height>1.45)part=PART.CANVAS
        else if(y>.82&&y<1.22&&width>.22&&height>.25){
          // Some cooker plates are wider than the smallest worktop.
          if(r[k]<110&&r[k+1]<105&&width>.42&&height>.5)part=PART.GRIDDLE
          else if(width>.83&&height>1.45)part=PART.WORKTOP
        }
      }else if(!top&&gloss===168&&y>.43&&y<.8&&height>.25&&height<.68&&width>.35){
        part=PART.CABINET
      }else if(gloss===38&&y>.31&&y<1.9&&width>.18&&height>.06&&r[k]>1.65*r[k+2]){
        part=PART.SHELF
      }
    }else if(s>7.35&&z> -168&&y<2.5&&width>.18&&height>.045){
      if(layers[a]===MAT.wood||(gloss===38&&r[k]>1.5*r[k+2]&&height<1.5))part=PART.SHELF
      else if(!top&&gloss===168&&height>.24&&height<1.25)part=PART.CABINET
    }else if(s>6.22&&s<7.38&&y>3&&gloss===181&&!top&&width>.48&&height>.28){
      part=PART.BACKING
    }
    if(part)for(let i=a;i<=d;i++)ids[i]=part*4+(p[3*i+u]>midU?1:0)+(p[3*i+v]>midV?2:0)
  }
}
