import * as T from 'three'

// Age the existing artwork in place, keeping the centre free of heavy
// deposits. Shared by the gate panels and the twenty wayfinding panels.
export function finishSign(c,[x,y,w,h]){
  c.save()
  c.translate(x,y)
  c.beginPath()
  c.rect(0,0,w,h)
  c.clip()
  let seed=718+w*9+x*17+y
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const film=c.createLinearGradient(0,h,w,h*.2)
  for(const [v,color] of [[0,'#10222324'],[.23,'#fffbd61c'],[.4,'#fffbd604'],[.66,'#d8f6ff24'],[1,'#00183126']])film.addColorStop(v,color)
  c.fillStyle=film
  c.fillRect(0,0,w,h)
  for(let i=0;i<(w+h)*.48;i++){
    const u=rand()*w,v=rand()*h
    c.fillStyle=rand()>.65?'#eaebd572':'#a7b9ac33'
    c.fillRect(u,rand()<.6?h-2-rand()**3*19:rand()**3*12,1+rand()*5,.8+rand()*1.6)
    c.fillRect(rand()<.5?rand()**3*9:w-rand()**3*9,v,1,1+rand()*5)
  }
  const r=Math.max(3,Math.min(w,h)*.017)
  for(const a of [r*2,w-r*2])for(const b of [r*2,h-r*2]){
    c.fillStyle='#8c452954'
    c.fillRect(a-r*.5,b,r,r*4)
    for(const [dx,dy,d,col] of [[0,1,1.35,'#071828'],[0,0,1,'#89918c'],[-.32,-.32,.58,'#eff2dc']]){
      c.fillStyle=col
      c.beginPath()
      c.arc(a+dx*r,b+dy*r,d*r,0,Math.PI*2)
      c.fill()
    }
    c.fillStyle='#243440'
    c.fillRect(a-r*.6,b,r*1.2,1.5)
  }
  c.restore()
}

// Small reusable enamel modulation for the box and pole UVs.
let enamel
export function oldPaint(){
  if(enamel)return enamel
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=128
  const c=canvas.getContext('2d')
  const g=c.createLinearGradient(0,0,0,128)
  for(const [t,col] of [[0,'#7e7668'],[.045,'#fff5df'],[.23,'#dcded5'],[.9,'#d2d6d3'],[1,'#867765']])g.addColorStop(t,col)
  c.fillStyle=g
  c.fillRect(0,0,128,128)
  finishSign(c,[0,0,128,128])
  for(let i=0;i<100;i++){
    const x=(i*77)%127,y=(i*i*61)%127
    c.fillStyle=i%3?'#9a442588':'#eceddbdc'
    c.fillRect(x,i%2?y*.03:127-y*.04,1+i%4,1+(i%5)*.28)
  }
  enamel=new T.CanvasTexture(canvas)
  return enamel
}

export function reflectiveSign(map,intensity){
  const material=new T.MeshStandardMaterial({
    map,emissiveMap:map,emissive:0xfff2d7,emissiveIntensity:intensity,roughness:.39,metalness:.12
  })
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      float alignment=max(0.,dot(normal,normalize(vViewPosition)));
      totalEmissiveRadiance*=.84+.42*pow(alignment,5.);
    `)
  }
  return material
}
