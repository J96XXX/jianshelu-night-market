import * as T from 'three'

// Opaque finishes use vertex RGB for tint and A for the roughness multiplier.
// Three still applies morph targets, skinning, tangent-space normals and IBL.
export function vertexFinish(material){
  material.vertexColors=true
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor *= vColor.a;
        diffuseColor.a = 1.0;
      `)
      .replace('#include <lights_physical_fragment>',`
        #include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoatRoughness *= mix(1.0, vColor.a, 0.65);
        #endif
      `)
  }
  return material
}

// Integer lattice periods avoid a discontinuity in both height and slope.
export function tileNoise(w,h,seed){
  const a=new Float32Array(w*h)
  for(let i=0;i<a.length;i++){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    a[i]=seed/4294967296
  }
  return (u,v)=>{
    const x=(u-Math.floor(u))*w,y=(v-Math.floor(v))*h
    const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy
    const a0=iy*w,a1=((iy+1)%h)*w,j=(ix+1)%w
    const tx=fx*fx*(3-2*fx),ty=fy*fy*(3-2*fy)
    return (a[a0+ix]*(1-tx)+a[a0+j]*tx)*(1-ty)+(a[a1+ix]*(1-tx)+a[a1+j]*tx)*ty
  }
}

export function repeatMap(bytes,size,srgb=false,repeat=1){
  const tex=new T.DataTexture(bytes,size,size,T.RGBAFormat)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.repeat.setScalar(repeat)
  tex.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace
  tex.generateMipmaps=true
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.magFilter=T.LinearFilter
  tex.anisotropy=2
  tex.needsUpdate=true
  return tex
}

export function normalTile(h,size,strength,repeat=1){
  const bytes=new Uint8Array(size*size*4)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const dx=(h[y*size+(x+size-1)%size]-h[y*size+(x+1)%size])*strength
    const dy=(h[((y+size-1)%size)*size+x]-h[((y+1)%size)*size+x])*strength
    const f=127.5/Math.sqrt(1+dx*dx+dy*dy),i=4*(y*size+x)
    bytes[i]=Math.round(127.5+dx*f)
    bytes[i+1]=Math.round(127.5+dy*f)
    bytes[i+2]=Math.round(127.5+f)
    bytes[i+3]=255
  }
  return repeatMap(bytes,size,false,repeat)
}

let pores
export function skinNormal(){
  if(pores)return pores
  const size=128,h=new Float32Array(size*size)
  const tissue=tileNoise(24,28,7321),grain=tileNoise(96,96,177)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size,v=y/size,p=grain(u,v)
    h[y*size+x]=tissue(u,v)*.45 + p*.35 - Math.max(0,.32-p)*1.6
  }
  return pores=normalTile(h,size,1,6)
}
