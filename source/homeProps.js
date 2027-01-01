import * as T from 'three'
import {batch} from './batches.js'
import {cooler,sofa} from './homeLayout.js'
import {pageAngle} from './leisure.js'
const {smoothstep:e}=T.MathUtils
const ink=0x183745,cream=0xffedc7,mint=0x4ca99b,gold=0xf2b354,mahogany=0x753c29,red=0xc43830
const cylinder=(r,h,b=r)=>new T.CylinderGeometry(r,b,h,14)
function tray(b,x,y,z){
 b.box(x,y,z,.774,.033,.387,mahogany)
 b.box(x,y+.017,z,.751,.008,.365,gold)
 for(let i=-5;i<=5;i++)b.box(x+i*.066,y+.023,z,.061,.007,.33,0x99542f)
 for(const s of [-1,1])b.box(x+s*.36,y+.04,z,.018,.047,.35,mahogany)
}
function pot(b,x,y,z){
 b.add(new T.SphereGeometry(1,16,10).scale(.104,.098,.102),x,y,z,mint)
 b.add(cylinder(.078,.02),x,y-.079,z,ink)
 b.add(cylinder(.048,.026,.085),x,y+.083,z,cream)
 b.add(cylinder(.022,.026),x,y+.108,z,gold)
 b.add(cylinder(.016,.163,.047),x-.127,y+.028,z,mint,0,0,.96)
 b.add(new T.TorusGeometry(.067,.014,6,14),x+.104,y,z,ink)
}
function cup(b,x,y,z){
 b.add(cylinder(.066,.091,.04),x,y,z,cream)
 b.add(cylinder(.067,.009),x,y+.044,z,gold)
 b.add(cylinder(.061,.002),x,y+.049,z,0xbb5020)
 b.add(cylinder(.046,.01),x,y-.045,z,ink)
 for(let i=0;i<8;i++)b.box(x+.053*Math.cos(.785*i),y,z+.053*Math.sin(.785*i),.012,.026,.012,mint)
}
const spineX=-6.183,spineY=1.391,spineZ=-.426
function closed(b,x,y,z){
 b.box(x,y,z,.053,.295,.192,cream)
 for(const s of [-1,1])b.box(x+s*.029,y,z,.007,.31,.206,red)
 b.box(x,y,z+.099,.067,.308,.012,red)
 for(const h of [-.093,.093])b.box(x,y+h,z+.107,.064,.019,.005,gold)
}
function openBook(b){
 for(const s of [-1,1]){
   b.box(.103*s,-.027,0,.209,.012,.29,red)
   b.box(.101*s,-.01,0,.194,.024,.281,cream)
   b.box(.098*s,.003,-.109,.142,.002,.009,red)
   for(let i=0;i<10;i++)b.box(.097*s,.003,-.073+i*.019,i===9?.074:.135,.002,.004,mahogany)
 }
 b.box(.026,.006,.092,.016,.003,.174,red)
 b.box(0,-.004,0,.009,.014,.286,mahogany)
}
function leaf(b){
 b.box(.098,0,0,.196,.003,.28,cream)
 for(const s of [-1,1])for(let i=0;i<7;i++)b.box(.09,.002*s,-.063+i*.024,.142,.002,.004,mahogany)
}

// Book first, tea set last. Either end can be trimmed independently
// without hiding the other prop or adding a draw call to the idle room.
export function shelfBook(shell){
 closed(shell,spineX,spineY,spineZ)
 return shell.count
}
export function loungeProps(root,shell,bay){
 const beforeTea=shell.count
 tray(shell,sofa.x,.472,sofa.z-1.5)
 pot(shell,sofa.x+.207,.588,sofa.z-1.5)
 cup(shell,sofa.x-.083,.549,sofa.z-1.5)
 let tea,book,bath,jet,water
 const heldItems=new Map()
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.54})
 function part(parent,draw){
   const b=batch()
   draw(b,0,0,0)
   const mesh=new T.Mesh(b.merge(),material)
   parent.add(mesh)
   return mesh
 }
 function teaSet(){
   const group=new T.Group()
   group.position.set(sofa.x,.012,sofa.z)
   root.add(group)
   const deck=part(group,tray),kettle=part(group,pot),bowl=part(group,cup)
   const support=part(group,b=>{
     for(const s of [-1,1])b.box(.313*s,.5,0,.024,1,.024,gold)
   })
   const stream=part(group,b=>b.add(cylinder(.007,1,.011),0,.5,0,0xfead4d))
   const mist=new T.InstancedMesh(new T.SphereGeometry(1,7,4),
     new T.MeshBasicMaterial({color:0xfffbed,transparent:true,opacity:.14,depthWrite:false}),12)
   mist.frustumCulled=false
   group.add(mist)
   const puff=new T.Object3D()
   return {group,update(a,spot=sofa,compact){
     group.position.set(spot.x,.012,spot.z)
     support.visible=!a.table
     deck.position.set(0,a.trayY-.012,a.z)
     support.position.set(0,.45,-1.36)
     support.rotation.x=Math.atan2(a.z+1.36,a.trayY-.47)
     support.scale.y=Math.hypot(a.z+1.36,a.trayY-.47)
     kettle.position.set(a.potX,a.potY-.012,a.z)
     kettle.rotation.z=a.tilt
     bowl.position.set(a.cupX,a.cupY-.012,a.cupZ)
     bowl.rotation.x=.54*a.sip
     stream.visible=a.tilt>.67
     // Start at the moving lip of the spout, even during the tilt.
     if(stream.visible){
       const c=Math.cos(a.tilt),s=Math.sin(a.tilt)
       stream.position.set(a.potX-.194*c-.075*s,bowl.position.y+.04,a.z)
       stream.scale.y=kettle.position.y-.194*s+.075*c-stream.position.y
     }
     mist.visible=a.time>2
     if(!mist.visible)return
     mist.count=compact?6:12
     for(let i=0;i<mist.count;i++){
       const t=(i*2/mist.count+a.time*.92)%1
       const r=.012+.034*t
       puff.scale.set(r,r*1.6,r).multiplyScalar(Math.sin(Math.PI*t)**.51)
       puff.position.copy(bowl.position)
       puff.position.x+=(i*2<mist.count?-.021:.021)+.028*Math.sin(t*7+i*.44+a.time)
       puff.position.y+=.046+.285*t
       puff.position.z+=.012*Math.sin(9*t+i)
       puff.updateMatrix()
       mist.setMatrixAt(i,puff.matrix)
     }
     mist.instanceMatrix.needsUpdate=true
   }}
 }
 function bookSet(hero){
   const group=new T.Group(),inHand=part(group,closed),spread=part(group,openBook),page=part(spread,leaf)
   const palm=hero.skin.model.getObjectByName('Bip01_L_Hand')
   const held=new T.Vector3(),start=new T.Vector3(spineX,spineY,spineZ)
   root.add(group)
   spread.rotation.x=.58
   page.position.y=.007
   return {group,update(w){
     const a=w.leisure
     const spot=w.place||sofa
     spread.position.set(spot.x,w.place?1.045:.934,spot.z-.438)
     const open=a?e(a.time,0,.46):0
     inHand.visible=open<1
     if(inHand.visible){
       held.set(.074,0,0)
       root.worldToLocal(palm.localToWorld(held))
       const take=e(w.take??1,.43,.86)
       inHand.position.lerpVectors(start,held,take).lerp(spread.position,open)
       if(w.place)inHand.position.copy(spread.position)
       const swing=e(take,.42,1)
       inHand.rotation.set(.42*swing,1.26*swing,open*1.42)
       inHand.scale.x=1-open
     }
     spread.visible=open>0
     spread.scale.x=open
     page.visible=!!a?.flip
     page.rotation.z=pageAngle(a?.flip||0)
   }}
 }
 // A single dynamic instance buffer includes spray from the nozzle and
 // low ricochets from the tiles. No per-particle meshes or timers.
 function shower(){
   const count=64,dummy=new T.Object3D()
   const spray=new T.InstancedMesh(new T.SphereGeometry(1,5,3),
     new T.MeshBasicMaterial({color:0xb2efff,transparent:true,opacity:.66,depthWrite:false}),count)
   spray.name='花洒水流'
   spray.frustumCulled=false
   root.add(spray)
   const jets=Array.from({length:count},(_,i)=>[Math.sin(i*2.4),Math.cos(i*2.4)])
   return {spray,update(a,compact){
     spray.count=compact?32:count
     spray.visible=a.spray>0
     if(!spray.visible)return
     for(let i=0;i<spray.count;i++){
       const t=(a.time*(1.43+.033*(i%6))+i*.618)%1
       // Short jets end at the crown. Runoff fans round the shoulders and
       // accelerates down the sides, followed by a low arc off the tiles.
       const [dx,dz]=jets[i],splash=i%4===3,jet=i%4===0
       const radius=splash?.34+.12*t:jet?.039+.112*(i%9)/8:.124+.354*t*(2-t)
       const h=splash?.052+.4*t*(1-t):jet?2.11-.335*t:1.81-.39*t-1.33*t*t
       const tilt=splash||jet?0:Math.atan(.708*(1-t)/(.39+2.66*t))
       dummy.position.set(-6.08+dx*radius,h,-4.02+dz*radius)
       dummy.scale.set(.007,splash?.013:jet?.046:.032+t*.06,.007).multiplyScalar(a.spray)
       dummy.rotation.set(-dz*tilt,0,dx*tilt)
       dummy.updateMatrix()
       spray.setMatrixAt(i,dummy.matrix)
     }
     spray.instanceMatrix.needsUpdate=true
   }}
 }
 const palm=new T.Vector3()
 function carried(a,hero){
   const k=a.kind
   if(!heldItems.has(k)){
     const item=part(root,b=>{
       if(k==='shower'){
         for(let i=-3;i<=3;i++)b.box(i*.025,0,.022*Math.cos(i),.028,.18,.042,i===2?mint:cream)
       }else if(k==='fruit'){
         b.add(new T.SphereGeometry(.059,12,8),0,0,0,0xf99021)
         b.box(.012,.055,0,.044,.008,.022,0x5d973b,0,0,-.25)
       }else if(k==='fridge'){
         // Open enamel tumbler. The inner wall stays visible after a sip.
         const profile=[[0,-.072],[.041,-.072],[.053,.071],[.048,.071],[.037,-.065],[0,-.065]]
         b.add(new T.LatheGeometry(profile.map(q=>new T.Vector2(...q)),18),0,0,0,0x69baca)
         b.add(new T.TorusGeometry(.051,.003,5,18),0,.071,0,cream,Math.PI/2)
         b.add(cylinder(.043,.01),0,-.042,0,ink)
       }else{
         b.add(cylinder(.141,.106,.084),0,0,0,mint)
         b.add(cylinder(.136,.011),0,.052,0,0xcf7036)
         for(let i=0;i<6;i++)b.add(new T.TorusGeometry(.061,.006,5,12),
           .033*Math.sin(i),.063,.036*Math.cos(i),cream,1.53)
         for(let i=-1;i<2;i++)b.box(.054*i,.071,0,.034,.019,.046,i?0x64a83c:red)
       }
     })
     item.name=k
     if(k==='fridge'){
       jet=part(root,b=>b.add(cylinder(.004,1,.006),0,.5,0,0xa7ecff))
       jet.name='冰箱出水'
       water=part(item,b=>b.add(cylinder(.046,.006),0,0,0,0x96efff))
       water.name='杯中水面'
     }
     heldItems.set(k,item)
   }
   const item=heldItems.get(k)
   item.visible=true
   const towel=k==='shower',cup=k==='fridge'
   const hand=towel?hero.grip.parent:hero.carry.parent
   root.worldToLocal(hand.getWorldPosition(palm))
   item.position.copy(palm)
   if(!cup&&!towel){
     root.worldToLocal(hero.grip.parent.getWorldPosition(palm))
     item.position.lerp(palm,.5)
   }
   const yaw=hero.root.rotation.y
   item.rotation.set((a.lift||0)*(cup?.68:.25),yaw,towel?.42:0,'YXZ')
   item.translateZ(towel?-.025:-.085)
   if(cup){
     item.translateX(.045)
     const {x,z,spout,cup:base}=cooler
     // Ease between the dock and the actual rig so a different avatar
     // height cannot pull the stream away from the rim.
     const grip=a.draw||0
     item.position.set(x+(item.position.x-x)*grip,base+(item.position.y-base)*grip,z+(item.position.z-z)*grip)
     jet.visible=a.flow>0
     const level=-.058+.111*(a.water||0)
     water.visible=a.water>0
     water.position.y=level
     water.scale.x=water.scale.z=.81+.19*(a.water||0)
     water.rotation.x=-item.rotation.x
     if(jet.visible){
       jet.position.set(x,base+level,z)
       jet.scale.set(a.flow,spout-base-level,a.flow)
     }
   }
 }
 bay.relax=(w,hero,compact=false)=>{
   const a=w?.phase==='seated'&&w.leisure
   const brewing=a?.kind==='tea'
   for(const item of heldItems.values())item.visible=false
   if(bath)bath.spray.visible=false
   if(jet)jet.visible=false
   if(a?.kind==='shower'){
     bath??=shower()
     bath.update(a,compact)
   }
   if(a&&(a.wipe>0||a.kind==='fruit'||a.kind==='stove'||a.kind==='fridge'))carried(a,hero)
   const carrying=w?.take>0&&!w.leisure&&w.phase!=='rising'
   const reading=w?.activity==='book'&&(carrying||w.phase==='seated')
   if(brewing&&!tea)tea=teaSet()
   if(reading&&!book)book=bookSet(hero)
   if(tea)tea.group.visible=!!brewing
   if(book)book.group.visible=!!reading
   if(brewing)tea.update(a,w.place,compact)
   if(reading){book.spreadFromShelf=!w.place;book.update(w)}
   if(brewing)tea.lounge=!w.place
 }
 return (geometry,afterBook,outer)=>{
   const start=(outer||book?.group.visible&&book.spreadFromShelf)?afterBook:0
   const end=outer||(tea?.group.visible&&tea.lounge?beforeTea:Infinity)
   geometry.setDrawRange(start,end-start)
 }
}
