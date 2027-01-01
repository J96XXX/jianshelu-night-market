import {leadTime,trackZ} from './roomParty.js'
import * as T from 'three'
import { BRIDGE_SCALE, LANE_WIDTH, runnerX } from './minigames.js'
import { makeActor } from './actors.js'
import { distantTaxi } from './car.js'

const {sin,cos,PI}=Math
const colors=[0xffc445,0x53edd8,0xff8098,0x90bcff,0xb492f8,0xefe7c6]
const temp=new T.Object3D(), tint=new T.Color()
function batch(parent,geo,material,items){
  const mesh=new T.InstancedMesh(geo,material,items.length)
  items.forEach(([x,y,z,w,h,d,color,rotation=0],i)=>{
    temp.position.set(x,y,z)
    temp.rotation.set(0,rotation,0)
    temp.scale.set(w,h,d)
    temp.updateMatrix()
    mesh.setMatrixAt(i,temp.matrix)
    mesh.setColorAt(i,tint.setHex(color))
  })
  parent.add(mesh)
  return mesh
}
function mesh(parent,g,color,light=false){
  const m=new T.Mesh(g,light?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color}))
  parent.add(m)
  return m
}
function banner(parent,x,y,z,text,angle=0,width=3){
  const cv=document.createElement('canvas')
  cv.width=512;cv.height=128
  const c=cv.getContext('2d')
  c.fillStyle='#872733';c.fillRect(0,0,512,128)
  c.lineWidth=4;c.strokeStyle='#ffc567';c.strokeRect(6,6,500,116)
  c.fillStyle='#ffebbb';c.font='bold 70px "Noto Serif CJK SC",serif'
  c.textAlign='center';c.fillText(text,256,87,456)
  const map=new T.CanvasTexture(cv)
  map.colorSpace=T.SRGBColorSpace
  const sign=mesh(parent,new T.PlaneGeometry(width,width/4),0xffffff,true)
  sign.material.map=map
  sign.position.set(x,y,z);sign.rotation.y=angle
}
// Support height of the tumbling taxi, sampled from its actual wheel,
// roof and bumper geometry once. Include a small bound between samples.
export function carSupport(body){
  const pos=body.attributes.position,steps=192
  // A support plane touches the YZ convex hull. The X coordinate is
  // irrelevant to rotation around X. Discard interior vertices exactly.
  const rows=new Map(),hull=[]
  for(let i=0;i<pos.count;i++){
    const z=pos.getZ(i),y=pos.getY(i),row=rows.get(z)
    if(row){row.lo=Math.min(row.lo,y);row.hi=Math.max(row.hi,y)}
    else rows.set(z,{z,lo:y,hi:y})
  }
  const sorted=[...rows.values()].sort((a,b)=>a.z-b.z)
  for(const side of [1,-1]){
    const base=hull.length
    for(const row of sorted){
      const {z}=row,y=side===1?row.lo:row.hi
      while(hull.length>=base+2){
        const a=hull[hull.length-2],b=hull[hull.length-1]
        if(side*((b.z-a.z)*(y-a.y)-(b.y-a.y)*(z-a.z))>0)break
        hull.pop()
      }
      hull.push({z,y})
    }
  }
  const heights=new Float32Array(steps)
  for(let k=0;k<steps;k++){
    const angle=k*2*PI/steps,c=cos(angle),s=sin(angle)
    let h=0
    for(const p of hull)h=Math.max(h,s*p.z-c*p.y)
    heights[k]=h
  }
  return angle=>{
    const t=((angle/(2*PI))%1+1)%1*steps
    const i=Math.floor(t)
    return (1-t+i)*heights[i%steps]+(t-i)*heights[(i+1)%steps]+.001
  }
}

let taxiHeight
export function rollingTaxi(){
  const body=distantTaxi().clone().center()
  body.userData.height=taxiHeight??=carSupport(body)
  return body
}

function grounds(kind,compact){
  const bomb=kind==='bomb',bridge=kind==='bridge',cars=kind==='cars'
  const scene=new T.Scene(),world=new T.Group()
  scene.add(world)
  const sky=document.createElement('canvas')
  sky.width=4;sky.height=256
  const ctx=sky.getContext('2d'),g=ctx.createLinearGradient(0,0,0,256)
  g.addColorStop(0,'#142345');g.addColorStop(.35,'#905e83');g.addColorStop(.55,'#e9a271');g.addColorStop(1,'#1d354a')
  ctx.fillStyle=g;ctx.fillRect(0,0,4,256)
  scene.background=new T.CanvasTexture(sky)
  scene.background.colorSpace=T.SRGBColorSpace
  scene.fog=new T.FogExp2(0x73597b,cars?.026:.031)
  const main=new T.DirectionalLight(0xffe6bf,2.15)
  main.position.set(-5,9,4)
  const rim=new T.DirectionalLight(0xff9679,1.6)
  rim.position.set(3,4,-6)
  scene.add(main,rim,new T.HemisphereLight(0xd5edff,0xffccbd,1.62))
  const boxes=[],lights=[],bulbs=[]
  const block=(...args)=>boxes.push(args)
  const lit=(...args)=>lights.push(args)
  function lamp(x,z,h=3.5){
    block(x,h/2,z,.095,h,.095,0x38273a)
    block(x,h-.52,z,.48,.08,.48,0x571f2a)
    block(x,h+.04,z,.56,.1,.56,0x49273a)
    bulbs.push([x,h-.25,z,.209,.275,.209,0xffb854])
    lit(x,h-.55,z,.065,.26,.065,0xe73525)
  }
  if(bomb){
    for(let i=-7;i<=7;i++)for(let j=-8;j<=6;j++)
      block(i,-.08,j,.982,.16,.982,((i+j)%2)?0x51516a:0x595b71)
    for(let i=0;i<72;i++){
      const a=i*PI/36
      lit(3.87*sin(a),.006,3.87*cos(a),.26,.012,.046,i%3?0xe6a359:0xffdc93,a)
    }
    for(let i=-1;i<=1;i++){
      const x=i*4.4
      block(x,1.35,-6.5,4.2,2.7,2.5,0x402735)
      lit(x,1.75,-5.23,3.9,1.42,.085,0xffae58)
      for(let k=-4;k<=4;k++)block(x+k*.44,1.7,-5.15,.045,1.5,.12,0x5d2738)
      block(x,.62,-5,4.18,1.12,.82,0xba4740)
      block(x,1.22,-5,4.3,.09,.9,0xffc382)
      for(let k=-5;k<=5;k++)block(x+k*.38,2.65,-5.1,.38,.29,1.35,k%2?0xb9393d:0xffd99b)
      banner(world,x,3.16,-5.15,['丰城小吃','建设路夜市','凉茶铺'][i+1])
    }
    for(let i=0;i<=20;i++){
      const x=i*.6-6
      bulbs.push([x,3.8+.024*x*x,-4.25,.085,.12,.085,i%2?0xffb944:0xff7352])
    }
    for(const side of [-1,1])for(let i=-1;i<=1;i++)lamp(side*4.55,i*3,2.92)
    for(const [r,y,h,col] of [[.7,.55,.92,0xb22d30],[.72,.94,.14,0x643937],[.72,.14,.14,0x583132],[.69,1.035,.06,0xffd396]]){
      mesh(world,new T.CylinderGeometry(r,r,h,32),col).position.y=y
    }
    for(let i=0;i<26;i++)bulbs.push([.712*sin(i*.242),.83,.712*cos(i*.242),.036,.036,.036,0xffdc80])
  }else if(bridge){
    block(0,-.95,-16,120,.2,100,0x124c69)
    for(let i=0;i<(compact?250:480);i++){
      const z=6-((i*19.71)%46),x=24*sin(i*324.13)
      lit(x,-.838,z,.08+Math.abs(sin(i))*.8,.01,.036,i%8?0x3e7889:0xf5a966)
    }
    for(let i=-10;i<88;i++)block(0,-.13,-i*.32,3.68,.26,.303,[0x995b39,0xa46d48,0x885236][(i+12)%3])
    for(const side of [-1,1]){
      lit(1.79*side,.005,-12,.045,.015,30,0xffce74)
      for(let i=-1;i<=6;i++){
        const z=-4*i
        lamp(2.45*side,z,2.65)
        block(2.45*side,-.37,z,.36,1.66,.36,0x583329)
        block(0,-.36,z,5.3,.24,.36,0x48302b)
      }
    }
    block(0,-.24,-28,11,.48,8,0xb77a58)
  }else{
    world.rotation.x=.12
    block(0,-.16,-62,8,.31,156,0x35384c)
    for(const side of [-1,1]){
      block(side*4.5,-.1,-64,1,.46,150,0x767387)
      lit(side*3.79,.012,-64,.07,.02,150,0xffae42)
      block(side*4.12,.67,-64,.15,.18,149,0x9396a2)
      for(let i=-3;i<=46;i++){
        const z=-i*3
        block(side*4.12,.35,z,.11,.7,.11,0x393447)
        lit(side*1.26,0,z,.08,.02,1.4,0xfadaaf)
        lit(side*4.02,.67,z,.06,.12,.48,0xff6c3a)
        if(i%3===0)lamp(side*4.65,z,4.1)
      }
    }
  }
  if(!bomb){
    const end=bridge?24:120
    for(let i=0;i<20;i++)for(let j=0;j<2;j++)block((i-9.5)*.38,.016,-end-j*.38,.38,.025,.38,(i+j)%2?0xffebba:0x232733)
    for(const side of [-1,1])block(side*(bridge?2.6:4),2.4,-end,.18,4.8,.18,0xb52d34)
    banner(world,0,4.25,-end,'丰 城  ·  终 点',0,bridge?5.3:7.9)
  }
  // Single batches for masonry, luminous windows and lanterns.
  for(const side of [-1,1])for(let i=0;i<(cars?26:12);i++){
    const z=6-i*6,x=side*((bridge?19:9)+1.2*sin(i)),h=7+4*sin(i*974)
    block(x,h*.5-1,z,5,h+2,5.7,[0x5d465c,0x37354f,0x674e5d][i%3])
    for(let j=0;j<Math.floor(h/1.65);j++)for(let k=-1;k<=1;k++){
      if((i-j+k)%4)lit(x-side*2.51,1.25+j*1.65,z+k*1.5,.07,.83,1.02,(i+j+k)%3?0xffb965:0xffe1a3)
    }
  }
  batch(world,new T.BoxGeometry(),new T.MeshLambertMaterial(),boxes)
  batch(world,new T.BoxGeometry(),new T.MeshBasicMaterial(),lights)
  batch(world,new T.SphereGeometry(1,10,7),new T.MeshBasicMaterial(),bulbs)
  const props=[]
  if(bridge)for(let i=0;i<8;i++){
    const coin=mesh(world,new T.CylinderGeometry(.22,.22,.067,18).rotateX(PI/2),0xffd235,true)
    const rim=mesh(coin,new T.TorusGeometry(.178,.022,5,20),0xda7b16)
    rim.position.z=.035
    coin.position.set(i%2?-1.28:1.28,.58,-2-i*3)
    props.push(coin)
  }
  if(cars){
    const body=rollingTaxi()
    const mat=new T.MeshLambertMaterial({vertexColors:true})
    for(let i=0;i<6;i++){
      const car=new T.Mesh(body,mat)
      world.add(car)
      props.push(car)
    }
  }
  if(bomb){
    const ball=mesh(world,new T.SphereGeometry(.31,20,14),0x292433)
    mesh(ball,new T.CylinderGeometry(.07,.08,.19,8),0xff9c45).position.y=.34
    const fire=mesh(ball,new T.SphereGeometry(.1,8,6),0xffd55a,true)
    fire.position.y=.51
    mesh(ball,new T.TorusGeometry(.296,.038,6,24),0xff4337,true).rotation.x=PI/2
    props.push(ball,fire)
  }
  return {scene,world,props}
}
function dispose({world,scene}){
  scene.background.dispose()
  const released=new Set()
  world.traverse(o=>{
    if(o.isInstancedMesh)o.dispose()
    for(const asset of [o.geometry,o.material?.map,o.material]){
      if(!asset||released.has(asset))continue
      asset.dispose()
      released.add(asset)
    }
  })
}

// Apply contact correction to the four rendered runners only. Smoothing
// and one-interval lead can close a gap that exists in both snapshots.
// Keep lane X exact on the road. Do not feed these positions back to play.
export function separateDrawn(people,actors,bridge){
  const gap=bridge?.57:.54
  for(let pass=0;pass<6;pass++){
    let moved=false
    for(let i=0;i<4;i++){
      if(actors[i][3]||actors[i][4])continue
      const a=people[i]
      for(let j=i+1;j<4;j++){
        if(actors[j][3]||actors[j][4])continue
        const b=people[j]
        const dx=a.drawX-b.drawX,dz=a.drawZ-b.drawZ
        if(Math.abs(dx)>=gap||Math.abs(dz)>=gap)continue
        const d2=dx*dx+dz*dz
        if(d2>=gap*gap-.0001)continue
        moved=true
        if(bridge){
          const d=Math.sqrt(d2),delta=(gap-d)/2
          const x=d?dx/d*delta:Math.sign(actors[i][0]-actors[j][0]||-1)*delta
          const z=d?dz/d*delta:0
          a.drawX=Math.min(BRIDGE_SCALE,Math.max(-BRIDGE_SCALE,a.drawX+x))
          b.drawX=Math.min(BRIDGE_SCALE,Math.max(-BRIDGE_SCALE,b.drawX-x))
          a.drawZ=Math.max(-24,Math.min(2,a.drawZ+z))
          b.drawZ=Math.max(-24,Math.min(2,b.drawZ-z))
        }else{
          const z=((dz>0?1:-1)*Math.sqrt(gap*gap-dx*dx)-dz)*.5
          a.drawZ=Math.max(-120,Math.min(0,a.drawZ+z))
          b.drawZ=Math.max(-120,Math.min(0,b.drawZ-z))
        }
      }
    }
    if(!moved)break
  }
}
export function followedSeat(m){
  if(!m.view.actors[m.me][10])return m.me
  let substitute=-1
  for(let i=0;i<m.seats.length;i++){
    const a=m.view.actors[i]
    if(a[10])continue
    if(!a[2])return i
    substitute=i
  }
  return substitute<0?m.me:substitute
}

// Uses the main WebGL context, capped to six shared crowd rigs, one venue.
// World, street AI, post-processing and traffic stay asleep during the round.
export function matchRenderer(city,labels){
  let highPass=false
  const camera=new T.PerspectiveCamera(49,1,.09,126)
  const people=[],pos=new T.Vector3()
  let arena,lastKind,focus=0,frame=0,oldView,shift=0,passedAt=-1
  const prevBall=new T.Vector3(),goal=new T.Vector3()
  function prepare(kind){
    if(arena&&kind!==lastKind)clear()
    if(!arena)arena=grounds(kind,city.compact)
    lastKind=kind
    const count=kind==='bomb'?6:4
    while(people.length<count){
      const i=people.length
      const actor=makeActor(16+i)
      const circle=mesh(actor.root,new T.RingGeometry(.325,.38,28).rotateX(-PI/2),colors[i],true)
      circle.position.y=.024
      const shadow=mesh(actor.root,new T.CircleGeometry(.47,16).rotateX(-PI/2),0x100f21)
      shadow.material.transparent=true
      shadow.material.opacity=.46
      shadow.position.y=.018
      people.push({actor,circle,x:0,z:0})
    }
    for(const p of people.slice(0,count))arena.world.add(p.actor.root)
    oldView=null
    passedAt=-1
    shift=0
    frame=0
  }
  function clear(){
    if(!arena)return
    for(const p of people)p.actor.root.removeFromParent()
    dispose(arena)
    arena=null
    labels.forEach(l=>l.hidden=true)
  }
  function draw(m,dt,now){
    const {kind,view:v,me}=m
    const {scene,props}=arena, t=now/1000
    const bomb=kind==='bomb',bridge=kind==='bridge',cars=kind==='cars'
    const aspect=camera.aspect=innerWidth/innerHeight
    const portrait=Math.max(1,1.12/aspect)
    const speed=frame===0?1:1-Math.exp(-dt*.025)
    frame++
    const lead=leadTime(m)
    focus+=(trackZ(m,followedSeat(m),lead)-focus)*speed
    const slope=cars?.12:0
    if(bomb){
      camera.position.set(0,.9+6.7*portrait,8*portrait)
      camera.lookAt(0,.83,0)
    }else{
      const mul=Math.max(1,(bridge?.62:.96)/aspect)
      camera.position.set(0,focus*sin(slope)+(bridge?6.7:4.75)*mul,-focus*cos(slope)+(bridge?4.45:5.6)*mul)
      camera.lookAt(0,focus*sin(slope)+(bridge?.36:1.05),-focus*cos(slope)-(bridge?1.8:5))
    }
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const step=city.compact?3:2
    for(let i=0;i<v.actors.length;i++){
      const a=v.actors[i],p=people[i],angle=i*PI/3
      const x=bomb?sin(angle)*2.83:bridge?a[0]*BRIDGE_SCALE:runnerX(a[0],i)
      const z=bomb?cos(angle)*2.83:-trackZ(m,i,lead)
      p.x+=(x-p.x)*speed;p.z+=(z-p.z)*speed
      p.targetX=x;p.drawX=p.x;p.drawZ=p.z
    }
    if(!bomb)separateDrawn(people,v.actors,bridge)
    for(let i=0;i<v.actors.length;i++){
      const a=v.actors[i],p=people[i],l=labels[i],angle=i*PI/3
      const {actor,circle,targetX:x}=p,r=actor.root
      const far=!bomb&&Math.abs(a[1]-focus)>11
      // Keep finished runners clear of the finish gate and the next runner.
      r.visible=!a[3]&&!a[4]&&(bomb||a[1]>focus-5&&a[1]<focus+27)
      l.hidden=!r.visible
      if(!r.visible)continue
      r.position.set(p.drawX,.012,p.drawZ)
      r.rotation.y=bomb?angle:Math.sign(p.x-x)*Math.min(.3,Math.abs(p.x-x)*.58)
      const guarding=a[9]==='wave'
      const run=!bomb&&a[9]==='run'&&!a[10]
      if(!far||frame%step===i%step||frame===1){
        actor.setHeadLod(!far)
        actor.pose(t,t*(cars?13:10),run?(cars?4:2.4):0)
        actor.posture(0,guarding?.64:0,!cars&&a[9]==='push'?1:guarding&&!cars?.46:0,false,bomb&&v.holder===i+1||a[9]==='pass'?1:0)
      }
      // Keep foot markers and shadows anchored on the plank during a parry.
      r.rotation.z=a[7]>550?.23:0
      if(a[7]>550)r.position.y+=.36*sin((1000-a[7])*PI/450)
      circle.scale.setScalar(i===me?1.23:1)
      pos.set(p.drawX,2.08,p.drawZ).applyAxisAngle(axis,slope).project(camera)
      l.hidden=pos.z>=1||Math.abs(pos.x)>1.07||Math.abs(pos.y)>1.05
      if(!l.hidden){
        const badge=(i===me?'我':a[2]?(i<m.seats.length?'托管':'电脑'):'玩家')+(i+1)+(a[4]?' · 第'+a[4]:guarding?(cars?' · 失速':' · 架招'):cars&&a[9]==='push'?' · 抢风':'')
        if(l.textContent!==badge)l.textContent=badge
        l.className=i===me?'mine':a[2]?'bot':''
        l.style.left=(50+pos.x*50)+'%'
        l.style.top=(50-pos.y*50)+'%'
      }
    }
    if(bomb){
      const [ball,fire]=props
      ball.visible=!!v.holder
      if(ball.visible){
        if(v.holder!==oldView?.holder){
          const prev=oldView?.holder-1
          highPass=prev>=0&&v.actors[prev][8]&&!oldView.actors[prev][8]
          shift=oldView?.holder?now:0
          prevBall.copy(ball.position)
        }
        const p=people[v.holder-1]
        goal.set(p.x*.71,1.44,p.z*.71)
        const f=shift?Math.min(1,(now-shift)/210):1
        ball.position.lerpVectors(prevBall,goal,f)
        ball.position.y+=sin(f*PI)*(highPass?2.05:1.05)
        fire.scale.setScalar(1.2+sin(t*32)*.47)
        ball.children[2].material.color.setHex(v.fuse<1200?0xff3111:0xff9e4c)
      }else{
        if(oldView?.holder)passedAt=now
        if(passedAt>=0&&now-passedAt<420){
          ball.visible=true
          ball.scale.setScalar(1+(now-passedAt)*.005)
          ball.material.emissive.setHex(0xfa4b18)
        }
      }
      if(v.holder){ball.scale.setScalar(1);ball.material.emissive.setHex(0)}
    }else if(bridge){
      props.forEach((c,i)=>{
        c.visible=!(v.taken&(1<<i))&&Math.abs(focus-2-i*3)<12
        c.rotation.y=sin(t*3+i)*1.3
      })
    }else{
      let count=0
      for(const [id,location,lanes] of v.waves){
        const z=location-.008*lead
        if(z<focus-5||z>focus+32)continue
        for(let i=0;i<3&&count<props.length;i++)if(lanes&(1<<i)){
          const car=props[count++]
          const key=id*3+i
          car.visible=true
          const posZ=car.userData.key===key?car.position.z+(-z-car.position.z)*speed:-z
          car.userData.key=key
          car.rotation.x=posZ*1.02
          const h=car.geometry.userData.height(car.rotation.x)
          car.position.set((i-1)*LANE_WIDTH,h,posZ)
        }
      }
      for(;count<props.length;count++)props[count].visible=false
    }
    oldView=v
    city.renderer.setRenderTarget(null)
    city.renderer.render(scene,camera)
  }
  const axis=new T.Vector3(1,0,0)
  return {draw,prepare,clear}
}
