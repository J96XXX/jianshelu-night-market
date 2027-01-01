import * as T from 'three'

// One linear, mipmapped modulation atlas. Tiles have a two-pixel inset and
// padding for filtering. Planks span four cells, half a cell high.
const shutter=48, windowPane=50, sideCabin=51, aftCabin=52, gunwale=53,
  pile=54, door=55, hull=58, windscreen=60, neutral=62, endGrain=63
const steelSide=42, timberSide=43, lid=44, drum=45, drumRim=46, pileCap=47
const metalCases=new Set([0,2,6,10,13,15,19,21,24])

export function harborAtlas(compact=false){
  const canvas=document.createElement('canvas')
  const size=compact?768:1024
  canvas.width=canvas.height=size
  const c=canvas.getContext('2d')
  c.scale(size/1024,size/1024)
  let seed=71853
  function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  function rect(x,y,w,h,color){
    c.fillStyle=color
    c.fillRect(x,y,w,h)
  }
  function stripe(x,y,w,h,stops,across=false){
    const g=c.createLinearGradient(x,y,across?x+w:x,across?y:y+h)
    stops.forEach((s,i)=>g.addColorStop(i/(stops.length-1),s))
    rect(x,y,w,h,g)
  }
  function oval(x,y,w,h,color){
    c.beginPath()
    c.ellipse(x,y,w,h,0,0,Math.PI*2)
    c.fillStyle=color
    c.fill()
  }
  function bolt(x,y,r){
    oval(x,y+1,r+1,r+1,'#241d1b')
    oval(x,y,r,r,'#69645d')
    oval(x-.4*r,y-.4*r,r*.53,r*.46,'#ecdcb8')
  }
  function flakes(w,h,count,metal=false){
    for(let i=0;i<count;i++){
      const x=rand()*w,y=rand()*h
      const edge=Math.min(x,w-x,y,h-y)<8
      const rust=metal&&edge&&rand()<.45
      rect(x,y,rand()*3+1,rand()*1.65+.35,rust?'#9f4527c0':rand()<.5?'#fff1ca39':'#2a151538')
      if(rust)rect(x,y,1,rand()*17,'#8c382650')
    }
  }
  function tile(id,draw,w=128,h=128,offset=0){
    c.save()
    c.translate((id%8)*128,Math.floor(id/8)*128+offset)
    c.beginPath()
    c.rect(0,0,w,h)
    c.clip()
    rect(0,0,w,h,'#808080')
    draw(w,h)
    c.restore()
  }
  function fibres(w,h,count){
    for(let i=0;i<count;i++)rect(rand()*w,rand()*h,rand()*w*.42,.45+rand(),rand()<.5?'#532a1326':'#fff1c226')
  }
  for(let row=0;row<8;row++){
    tile((row%2)*4+Math.floor(row/4)*8,()=>{
      const seam=[156,350,227,305,134,270,393,209][row]
      stripe(0,0,512,64,['#332825','#76695b','#948778','#8f8174','#81786b','#786d5e','#43352e'])
      rect(0,0,seam,64,row%2?'#ffdeb51c':'#21150c22')
      fibres(512,64,320)
      const x=60+rand()*380,y=15+rand()*33
      for(let i=6;i>0;i--)oval(x,y,i*3.2,i*1.1,i%2?'#30180bb0':'#c89a6877')
      for(let i=0;i<21;i++){
        const right=rand()>.5
        rect(right?512:0,rand()*64,(right?-1:1)*rand()*56,.9,'#1e14158c')
      }
      for(const sx of [3,seam,508]){
        rect(sx-4,0,9,64,'#30231944')
        rect(sx,0,2,64,'#261d1b')
        rect(sx+2,0,1,64,'#d9bd92')
      }
      for(const sx of [15,seam-9,seam+10,496])for(const sy of [13,51])bolt(sx,sy,1.65)
      flakes(512,64,140)
    },512,64,(Math.floor(row/2)%2)*64)
  }
  function boxFace(steel,front,id){
    if(steel){
      rect(0,0,128,128,'#8b9192')
      for(let x=8;x<118;x+=12){
        stripe(x,8,12,112,['#42484b','#464e52','#c1c8c9','#8f999e','#929fa4','#505557'],true)
      }
      for(const x of [3,119])stripe(x,3,6,122,['#d2c9ae','#868579','#3c4040'],true)
      for(const y of [3,118])stripe(3,y,122,7,['#d8c6a2','#787c77','#333b3d'])
      if(front){
        rect(61,5,7,118,'#20272b')
        rect(62,5,2,118,'#cdb591')
        for(const x of [21,52,76,107]){
          rect(x-3,5,8,117,'#12202590')
          stripe(x-3,5,5,117,['#535b5c','#ded5b2','#898b7c','#414a50'],true)
          for(const y of [10,36,83,114])rect(x-4,y,8,4,'#383f43')
          if(x===52||x===76)stripe(x===52?29:76,76,23,6,['#d6c39e','#8a8072','#212125'])
        }
      }
    }else{
      for(let y=0;y<128;y+=24)stripe(0,y,128,24,['#3b2619','#968772','#837462','#887b6a','#584638'])
      fibres(128,128,215)
      for(const x of [5,109])stripe(x,1,14,126,['#51331f','#c1a47f','#a18768','#654531'],true)
      for(const y of [4,112])rect(4,y,120,12,'#9f8565')
    }
    for(const x of [10,117])for(const y of [10,118])bolt(x,y,2.15)
    if(front){
      const x=steel?24:33
      rect(x,20,steel?24:62,14,'#d9c99f')
      c.fillStyle='#202b32'
      c.font='bold 12px monospace'
      c.fillText((steel?'':'FC-')+String(id+1).padStart(2,'0'),x+3,31,steel?18:56)
      if(!steel){
        c.font='bold 21px sans-serif'
        c.fillText('↑↑',46,101)
      }
    }
    flakes(128,128,360,steel)
  }
  for(let i=0;i<26;i++)tile(16+i,()=>boxFace(metalCases.has(i),true,i))
  tile(steelSide,()=>boxFace(true,false))
  tile(timberSide,()=>boxFace(false,false))
  tile(lid,()=>{
    stripe(0,0,128,128,['#514335','#c6c1a5','#646862','#393c3d','#423a31'])
    for(const x of [13,115])bolt(x,65,8)
    flakes(128,128,380,true)
  })
  tile(drum,()=>{
    stripe(0,0,128,128,['#4a4341','#909594','#7d8485','#8a8b81','#736457','#534536'])
    for(const y of [2,23,102,120]){
      stripe(0,y,128,6,['#373536','#d6d0ba','#877e6d','#282829'])
    }
    rect(0,44,128,22,'#c7b892')
    c.fillStyle='#382f2c'
    c.font='bold 16px monospace'
    c.fillText('FC  •  200 L',12,61)
    flakes(128,128,380,true)
  })
  tile(drumRim,()=>{
    for(let r=62;r>0;r-=4)oval(64,64,r,r,r>54?'#443c30':'#797774')
    bolt(94,40,9)
    flakes(128,128,240,true)
  })
  for(const id of [endGrain,pileCap])tile(id,()=>{
    for(let i=22;i>0;i--)oval(54,61,5*i,(id===pileCap?5:8)*i,i%2?'#625142':'#91816d')
    fibres(128,128,105)
    flakes(128,128,125)
  })
  tile(pile,()=>{
    c.translate(128,0)
    c.rotate(Math.PI/2)
    fibres(128,128,490)
    for(let i=0;i<80;i++)rect(rand()*128,rand()*128,rand()*39,.7,'#2b190f70')
  })
  tile(shutter,()=>{
    for(let i=0;i<256;i+=8)stripe(0,i,256,8,['#323637','#a6aead','#8e9696','#7e8788','#515456'])
    for(const x of [2,244])stripe(x,0,10,256,['#282827','#a09f95','#5a5c58','#23282a'],true)
    for(let i=0;i<65;i++)rect(rand()*256,256,1+rand()*3,-rand()*60,'#87422760')
    stripe(0,236,256,16,['#353636','#bfbbb0','#6c6f6c','#252223'])
    for(const x of [21,232])bolt(x,244,3)
    flakes(256,256,1050,true)
  },256,256)
  function glazing(x,y,w,h,cols,cross){
    rect(x-2,y-2,w+4,h+4,'#282723')
    stripe(x,y,w,h,['#242b33','#667477','#a4b5bb','#6f848c','#374851'])
    c.fillStyle='#cee4ee47'
    c.beginPath()
    c.moveTo(x+w*.1,y+h);c.lineTo(x+w*.5,y);c.lineTo(x+w*.72,y);c.lineTo(x+w*.32,y+h);c.fill()
    for(let i=0;i<=cols;i++)stripe(x+i*(w-6)/cols,y,6,h,['#211f20','#908574','#242427'],true)
    for(const v of cross?[y,y+h*.34,y+h-5]:[y,y+h-5])stripe(x,v,w,5,['#221e19','#c0b69c','#383531'])
  }
  for(const id of [windowPane,windscreen,sideCabin,aftCabin])tile(id,()=>{
    if(id===sideCabin||id===aftCabin){
      rect(0,0,128,128,'#858078')
      glazing(9,23,110,54,id===aftCabin?2:3,false)
      rect(4,112,120,5,'#383934')
      for(let i=0;i<12;i++)rect(rand()*128,80,1,rand()*33,'#9351274d')
    }else glazing(2,2,124,124,id===windowPane?2:3,id===windowPane)
    flakes(128,128,105,true)
  })
  tile(door,()=>{
    for(let x=0;x<128;x+=16)stripe(x,0,16,128,['#332420','#938372','#7e6c5c'],true)
    for(const y of [9,112])rect(0,y,128,6,'#504139')
    bolt(104,71,5)
    fibres(128,128,150)
  })
  tile(gunwale,()=>{
    stripe(0,0,128,128,['#494443','#ad9e83','#8e8271','#6d655a','#2b2d2f'])
    for(let i=0;i<128;i+=32)bolt(i+14,62,4)
    flakes(128,128,380,true)
  })
  tile(hull,()=>{
    // Water is at y = 0, row 90 of the hull strip.
    stripe(0,0,256,128,['#423e39','#949493','#838782','#727a72','#4b5944','#1b2e28','#313c32'])
    rect(0,72,256,5,'#bcb59a')
    for(let i=0;i<320;i++){
      const x=rand()*256
      rect(x,83+rand()*14,rand()*6,rand()*24,rand()<.5?'#586532a8':'#263a30ad')
      if(i%8===0)rect(x,22+rand()*13,rand()*2,rand()*45,'#ac522382')
    }
    flakes(256,128,560,true)
  },256,128)
  tile(neutral,()=>{})
  const map=new T.CanvasTexture(canvas)
  map.flipY=false
  map.anisotropy=compact?1:2
  return map
}

// Use the shifted collision transforms for local coordinates, including the
// raised bands on the boxes. The GLB's vertices, indices and draw order stay put.
export function harborPanels(name,g,harbor,mat){
  const {position:p,normal:n,surfaceId:layer,pigment:rgb}=g.attributes
  const uv=new T.BufferAttribute(new Uint16Array(p.count*2),2,true)
  g.setAttribute('uv',uv)
  const family=name.split('_')[0]
  if(!['Build','Facade','Detail'].includes(family))return
  const boxes=harbor.boxes
  const ids=g.index.array
  const clamp=t=>Math.max(0,Math.min(1,t))
  function paint(i,id,u,v,w=128,h=128,dy=0){
    const x=(id%8)*128,y=Math.floor(id/8)*128+dy
    uv.setXY(i,(x+3+(w-6)*clamp(u))/1024,(y+3+(h-6)*clamp(v))/1024)
  }
  function panel(id,a,b,c,w=128,h=128){
    const nx=n.getX(a),nz=n.getZ(a)
    const u=j=>p.getX(j)*nz-p.getZ(j)*nx
    const left=Math.min(u(a),u(b),u(c)),right=Math.max(u(a),u(b),u(c))
    const top=Math.max(p.getY(a),p.getY(b),p.getY(c)),bottom=Math.min(p.getY(a),p.getY(b),p.getY(c))
    if(top-bottom<.15||right-left<.25)return
    for(const j of [a,b,c])paint(j,id,(u(j)-left)/(right-left),(top-p.getY(j))/(top-bottom),w,h)
  }
  function cargo(a,b,c,x,y,z){
    // Choose by distance to the surface, not centre. A few stacks touch.
    let best=.065,bay=-1
    for(let k=10;k<36;k++){
      const [cx,cy,cz,w,h,d,yaw]=boxes[k]
      if(Math.abs(cx-x)>.9||Math.abs(cz-z)>.9||Math.abs(cy-y)>.57)continue
      const cs=Math.cos(yaw),sn=Math.sin(yaw)
      const side=Math.abs((x-cx)*cs-(z-cz)*sn)-w/2
      const end=Math.abs((x-cx)*sn+(z-cz)*cs)-d/2
      const bandTop=Math.abs(n.getY(a))>.9&&Math.abs(Math.abs(y-cy)/h-.07)<.001
      const dist=bandTop?Math.max(0,side,end):Math.abs(Math.max(side,end,Math.abs(y-cy)-h/2))
      if(dist<best){best=dist;bay=k}
    }
    if(bay<0)return false
    const [cx,cy,cz,w,h,d,yaw]=boxes[bay],cs=Math.cos(yaw),sn=Math.sin(yaw)
    const front=n.getX(a)*sn+n.getZ(a)*cs
    const side=n.getX(a)*cs-n.getZ(a)*sn
    const top=Math.abs(n.getY(a))>.9, steel=metalCases.has(bay-10)
    const strap=Math.abs(y-cy)<h*.09
    const id=strap?lid:front>.9?16+bay-10:steel?steelSide:timberSide
    for(const j of [a,b,c]){
      const dx=p.getX(j)-cx,dz=p.getZ(j)-cz
      const u=(dx*cs-dz*sn)/w,v=(dz*cs+dx*sn)/d
      const height=(cy-p.getY(j))/h
      paint(j,id,.5+(top?u:front*u-side*v),.5+(top?v:strap?height/.14:height))
      if(steel||strap){
        layer.setX(j,mat.metal)
        if(steel)rgb.setXYZ(j,...(bay%3===0?[.09,.31,.34]:bay%3===1?[.45,.14,.064]:[.17,.27,.37]))
        if(strap)rgb.setXYZ(j,steel?.26:.24,steel?.29:.2,steel?.29:.15)
      }else layer.setX(j,mat.wood)
    }
    return true
  }
  function barrel(a,b,c,x,y,z){
    for(const [cx,,cz] of harbor.drums){
      if(Math.hypot(x-cx,z-cz)>.413)continue
      const angle=j=>Math.atan2(p.getX(j)-cx,p.getZ(j)-cz)/Math.PI
      const ref=angle(a)
      const unwrap=j=>angle(j)-2*Math.round((angle(j)-ref)/2)
      const mid=Math.floor((ref+unwrap(b)+unwrap(c))/3)
      for(const j of [a,b,c]){
        const dy=p.getY(j)
        // Twice around the drum, unwrapping across the last facet.
        const u=unwrap(j)
        if(Math.abs(n.getY(a))>.9)paint(j,drumRim,.5+(p.getX(j)-cx)/.8,.5+(p.getZ(j)-cz)/.8)
        else paint(j,drum,u-mid,2.8-dy)
      }
      return true
    }
    return false
  }
  function boat(a,b,c,x,z){
    for(let k=44;k<51;k++){
      const [cx,,cz,w,,d,yaw]=boxes[k]
      if(Math.abs(x-cx)>2.7||Math.abs(z-cz)>4.6)continue
      const cs=Math.cos(yaw),sn=Math.sin(yaw)
      const u=((x-cx)*cs-(z-cz)*sn)/w,v=((x-cx)*sn+(z-cz)*cs)/d
      if(Math.abs(u)>.52||Math.abs(v)>.52)continue
      const ny=n.getY(a),h=Math.max(p.getY(a),p.getY(b),p.getY(c))
      const height=h-Math.min(p.getY(a),p.getY(b),p.getY(c))
      const side=Math.abs(n.getX(a)*cs-n.getZ(a)*sn)>.65
      if(Math.abs(ny)<.1&&height>.35&&h<2){
        panel(height<1?windscreen:side?sideCabin:aftCabin,a,b,c)
      }else if(Math.abs(ny)<.8&&h<1){
        for(const j of [a,b,c]){
          const dx=p.getX(j)-cx,dz=p.getZ(j)-cz
          const s=side?(dx*sn+dz*cs)/d:(dx*cs-dz*sn)/w
          if(height>.5)paint(j,hull,s+.5,(.95-p.getY(j))/1.3,256)
          else paint(j,gunwale,s+.5,(h-p.getY(j))/height)
        }
      }
      return true
    }
    return false
  }
  for(let i=0;i<ids.length;i+=3){
    const a=ids[i],b=ids[i+1],c=ids[i+2]
    const x=(p.getX(a)+p.getX(b)+p.getX(c))/3
    const y=(p.getY(a)+p.getY(b)+p.getY(c))/3
    const z=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3
    const vertical=Math.abs(n.getY(a))<.05
    if(family==='Detail'){
      if(z< -2.75&&z> -10.5&&y>=1.79&&y<3.9){
        if(y<2.81&&barrel(a,b,c,x,y,z))continue
        cargo(a,b,c,x,y,z)
      }
    }else if(family==='Facade'){
      if(vertical&&layer.getX(a)===mat.glass)panel(windowPane,a,b,c)
    }else if(z>0){
      const px=x< -10?-22:x<15?2:28
      if(Math.abs(x-px)<2&&layer.getX(a)===mat.wood){
        const row=Math.round((z-.3)/.55)
        const variant=(row*3+(px===2?0:px===28?3:5))%8
        const post=Math.min(p.getY(a),p.getY(b),p.getY(c))<0||y>1.8||Math.abs(y-1.5)<.001
        for(const j of [a,b,c]){
          const dx=p.getX(j)-px,dz=p.getZ(j)-.05-row*.55
          if(post){
            const u=(dx-Math.sign(dx)*1.75)/.36,v=(p.getZ(j)-.6)/3
            if(vertical)paint(j,pile,.5+u*n.getZ(a)-(v-Math.round(v))*3/.36*n.getX(a),(1.95-p.getY(j))/4.4)
            else paint(j,pileCap,.5+u,.5+(v-Math.round(v))*3/.36)
          }else if(Math.abs(n.getX(a))>.9)paint(j,endGrain,dz/.5,(1.64-p.getY(j))/.18)
          else paint(j,variant%2*4+Math.floor(variant/4)*8,.5+dx/3.6,vertical?(1.64-p.getY(j))/.18:dz/.5,512,64,Math.floor(variant/2)%2*64)
        }
      }else if(y<2.1&&z>5&&z<27)boat(a,b,c,x,z)
    }else if(vertical){
      const h=Math.max(p.getY(a),p.getY(b),p.getY(c))-Math.min(p.getY(a),p.getY(b),p.getY(c))
      if(Math.abs(h-4)<.01&&Math.abs(z+9.9)<.02){
        panel(shutter,a,b,c,256,256)
        for(const j of [a,b,c])layer.setX(j,mat.metal)
      }else if(z< -30&&Math.abs(h-2.1)<.01){
        panel(door,a,b,c)
        for(const j of [a,b,c])layer.setX(j,mat.wood)
      }else if(h>.7&&h<1.3&&rgb.getZ(a)>rgb.getX(a)*1.65){
        panel(windowPane,a,b,c)
        for(const j of [a,b,c])layer.setX(j,mat.glass)
      }
    }
  }
}
