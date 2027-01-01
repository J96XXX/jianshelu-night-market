import * as T from 'three'
import {cycleGeometry} from './islandGear.js'
import {island} from './island.js'
const {sin,cos,min,max,PI,hypot,atan2}=Math
const spots=[[-44.3,1092.2],[-51,1101.4],[-40.15,1085.2],[-2.3,1089.6],[4.87,1083.2],
 [44.9,1080.7],[84.4,833.4],[249.6,1246.7],[120,1083.7],[176,846.1]]
export function reptiles(){
 return spots.map(([x,z],i)=>({x,z,cx:x,cz:z,angle:2.7*i,until:0,run:0,phase:i,pace:0}))
}
// Small bursts back to cover, with a bounded home range. No navmesh search.
export function skitter(l,p,dt,t,blocked){
 const dx=p.x-l.x,dz=p.z-l.z,d=hypot(dx,dz)
 const home=hypot(l.cx-l.x,l.cz-l.z)
 if(d<1.85&&l.run<t){
   l.angle=atan2(dx,dz)
   l.run=t+.66;l.until=t+2.3
 }else if(t>=l.until){
   l.angle=home>1?atan2(l.x-l.cx,l.z-l.cz):l.phase*2.37
   l.run=t+.48;l.until=t+2.8+1.25*sin(t+l.cx)
 }
 l.pace=t<l.run?(d<2?2.35:.79):0
 if(!l.pace)return
 const step=dt*l.pace
 const x=l.x-sin(l.angle)*step,z=l.z-cos(l.angle)*step
 if(hypot(x-l.cx,z-l.cz)>2.5||blocked(x,z,.14)){
   l.angle=atan2(l.x-l.cx,l.z-l.cz)
   l.run=t+.36
   l.pace=0
 }else{l.phase+=step*15;l.x=x;l.z=z}
}

// Test the dog footprint and the leash at four points. On a crowded corner
// try a shorter lead, then the other side, before keeping the dog at heel.
const leadSides=[1,.69,-.76,-1]
export function lead(p,player,t,blocked,ride,dog,dt){
 const c=cos(p.angle),s=sin(p.angle)
 const close=hypot(p.x-player.x,p.z-player.z)<(ride?5:2.2)
 const reach=close?.53:.94+.13*sin(t*2.1)
 const ahead=close?.15:.61+.19*cos(1.72*t)
 const clear=(x,z)=>{
   if(blocked(x,z,.203)||hypot(x-player.x,z-player.z)<.47)return false
   for(let j=1;j<4;j++)if(blocked(p.x+(x-p.x)*.25*j,p.z+(z-p.z)*.25*j,.046))return false
   return true
 }
 for(const k of leadSides){
   const u=reach*k,w=ahead*Math.abs(k)
   const x=p.x+c*u-s*w,z=p.z-s*u-c*w
   if(!clear(x,z))continue
   const dx=x-dog.x,dz=z-dog.z,dist=hypot(dx,dz)
   const alpha=dist>1.42?1:min(1,dt*(close?13:8))
   const a=dog.x+alpha*dx,b=dog.z+alpha*dz
   if(hypot(a-p.x,b-p.z)<1.6&&clear(a,b)){dog.x=a;dog.z=b}
   else{dog.x=x;dog.z=z}
   dog.walk=min(1,dist*5)
   dog.phase+=min(dist*alpha,.14)*12.6
   const look=dist>.12&&dist<1.42?atan2(-dx,-dz):p.angle+.28*sin(t*3)
   dog.angle+=atan2(sin(look-dog.angle),cos(look-dog.angle))*min(1,dt*6)
   return true
 }
 return false
}

// A shared articulated instance stream for the dog, reptiles, lines and
// bicycle crank. Distances and update rates are independent of the crowd.
export function islandFauna(scene,people,blocked,compact,makeShadow){
 const slots=people.filter(a=>a.islander),lizards=reptiles()
 const material=new T.MeshStandardMaterial({roughness:.76})
 const parts=new T.InstancedMesh(new T.SphereGeometry(1,8,5),material,128)
 const [frame,rim]=cycleGeometry(),paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.58})
 const bike=new T.Mesh(frame,paint),wheels=new T.InstancedMesh(rim,paint,2)
 const batches=[parts,bike,wheels]
 parts.name='西礁 · 伴行犬、蜥蜴与细部'
 bike.name='杜瓦尔 · 载货单车'
 wheels.name='单车轮组'
 for(const obj of batches){
   obj.visible=false;obj.receiveShadow=true;obj.castShadow=obj!==parts
   if(obj.isInstancedMesh){
     obj.boundingSphere=new T.Sphere()
     obj.instanceMatrix.setUsage(T.DynamicDrawUsage)
   }
   scene.add(obj)
 }
 const shade=makeShadow(scene,.74,1.06),stone=makeShadow(scene,.42,.69)
 shade.visible=stone.visible=false
 const pose=new T.Object3D(),base=new T.Object3D(),position=new T.Vector3(),tip=new T.Vector3()
 const colour=new T.Color(),up=new T.Vector3(0,1,0),axis=new T.Vector3()
 parts.setColorAt(0,colour)
 parts.instanceColor.setUsage(T.DynamicDrawUsage)
 // Use world-space bounds for the identity-transform instance streams.
 // The sphere for each group includes all of its articulated parts.
 const groupSphere=new T.Sphere()
 function include(x,y,z,r){
   groupSphere.center.set(x,y,z)
   groupSphere.radius=r
   parts.boundingSphere.union(groupSphere)
 }
 let n=0
 function origin(x,y,z,angle){
   base.position.set(x,y,z)
   base.rotation.set(0,angle,0)
   base.scale.setScalar(1)
   base.updateMatrix()
 }
 function store(c){
   pose.updateMatrix()
   parts.setMatrixAt(n,pose.matrix.premultiply(base.matrix))
   parts.setColorAt(n++,colour.setHex(c))
 }
 function ball(x,y,z,w,h,d,c,tilt=0){
   pose.position.set(x,y,z)
   pose.scale.set(w,h,d)
   pose.rotation.set(tilt,0,0)
   store(c)
 }
 function link(x,y,z,u,v,w,r,c){
   axis.set(u-x,v-y,w-z)
   pose.position.set((x+u)*.5,(y+v)*.5,(z+w)*.5)
   pose.scale.set(r,axis.length()*.56,r)
   pose.quaternion.setFromUnitVectors(up,axis.normalize())
   store(c)
 }
 function cord(a,b,sag,r,ink){
   base.matrix.identity()
   let x=a.x,y=a.y,z=a.z
   for(let j=1;j<=5;j++){
     const u=j*.2
     const X=a.x+(b.x-a.x)*u,Y=a.y+(b.y-a.y)*u-sag*4*u*(1-u),Z=a.z+(b.z-a.z)*u
     link(x,y,z,X,Y,Z,r,ink)
     x=X;y=Y;z=Z
   }
 }
 function terrier(p,t,dt,player,ride){
   const dog=p.routine.dog??={x:p.x,z:p.z,angle:p.angle,phase:0}
   if(!lead(p,player,t,blocked,ride,dog,dt))return
   const {x,z,angle,phase,walk}=dog,y=island.height(x,z)
   const h=.348+.015*walk*cos(phase*2)
   const cream=0xffebcf,tan=0xca792f,dark=0x382820,red=0xd54139
   const down=p.routine.sniff?.194:.018*sin(4*t)
   origin(x,y,z,angle)
   include(x,y+.42,z,1.05)
   shade.visible=true;shade.position.set(x,y+.013,z);shade.rotation.order='YXZ';shade.rotation.y=angle
   ball(0,h,0,.139,.145,.321,cream)
   ball(0,h+.04,.098,.143,.126,.23,tan)
   ball(0,h+.092,.095,.118,.082,.172,dark)
   ball(0,h+.082-down*.43,-.208,.124,.188,.141,tan,.58)
   const H=h+.19-down,Z=-.335-.099*down
   ball(0,H,Z,.155,.141,.158,tan)
   ball(0,H-.049,Z-.125,.096,.076,.115,cream)
   ball(0,H-.021,Z-.223,.047,.035,.028,dark)
   ball(0,H+.064,Z-.121,.035,.091,.04,cream,.33)
   ball(0,H-.12,Z-.166,.039,.05,.023,0xd86f73)
   ball(0,h+.118-down*.64,-.249,.139,.037,.137,red,.51)
   for(const s of [-1,1]){
     ball(s*.115,H+.11,Z+.006,.063,.099,.058,dark,-.32)
     ball(s*.071,H+.017,Z-.138,.021,.027,.019,0x1e1714)
     for(const k of [-1,1]){
       const f=s*k*walk,step=.112*f*sin(phase),lift=.073*max(0,f*cos(phase))
       const a=.089*s,b=.182*k
       ball(a,h-.083,b,.057,.114,.074,k<0?cream:tan)
       link(a,h-.104,b,a,.059+lift,b+step,.04,cream)
       ball(a,.039+lift,b+step-.019,.051,.039,.073,cream)
     }
   }
   const wag=.122*sin(10*t)
   link(0,h,.252,wag,h+.167,.429,.054,tan)
   link(wag,h+.167,.429,1.2*wag,h+.224,.47,.038,cream)
   tip.set(0,h+.175-down*.58,-.179).applyMatrix4(base.matrix)
   p.actor.grip.getWorldPosition(position)
   include(position.x,position.y,position.z,.2)
   cord(position,tip,.114,.01,red)
 }
 function reptile(l,t,detail){
   const {x,z,angle,phase,pace}=l,y=island.height(x,z),leaf=0x71953b,dark=0x364f26
   origin(x,y,z,angle)
   include(x,y+.08,z,.68)
   if(!stone.visible){
     stone.visible=true;stone.position.set(x,y+.009,z);stone.rotation.order='YXZ';stone.rotation.y=angle
   }
   const h=.085+.011*sin(4*t+phase)
   ball(0,.067,0,.062,.054,.163,leaf)
   ball(0,h,-.171,.064,.051,.081,leaf)
   ball(0,h-.028,-.193,.052,.025,.066,0xd2b54a)
   let a=0,b=.09
   for(let j=0;j<6;j++){
     const u=.018*(j+1)*sin(phase*.6-j*.46)
     link(a,.057-.006*j,b,u,.051-.006*j,b+.082,.041-.006*j,j%2?dark:leaf)
     a=u;b+=.082
   }
   for(const s of [-1,1]){
     if(detail)ball(.053*s,h+.014,-.204,.011,.012,.011,0x201b0d)
     for(const k of [-1,1]){
       const w=k*.083,f=k*s*(pace?.049*sin(phase):0)
       link(.036*s,.071,w,.112*s,.054,w+f,.022,leaf)
       link(.112*s,.054,w+f,.138*s,.014,w+f-.042,.015,dark)
     }
   }
   if(detail)for(let i=0;i<6;i++)ball(0,.121-.002*i,-.11+i*.044,.011,.036-.004*i,.021,dark,.33)
 }
 function bicycle(p){
   const {root}=p.actor,r=p.routine
   bike.visible=wheels.visible=true
   bike.position.copy(root.position);bike.quaternion.copy(root.quaternion);bike.scale.copy(root.scale)
   bike.updateMatrix()
   wheels.boundingSphere.center.copy(root.position)
   wheels.boundingSphere.center.y+=.342*root.scale.y
   wheels.boundingSphere.radius=1.04*max(root.scale.x,root.scale.y,root.scale.z)
   include(root.position.x,root.position.y+.31,root.position.z,.51)
   base.matrix.copy(bike.matrix)
   for(const s of [-1,1]){
     pose.position.set(0,.342,s*.59)
     pose.rotation.set(-r.spin,s<0?r.turn:0,0,'YXZ')
     pose.scale.setScalar(1);pose.updateMatrix()
     wheels.setMatrixAt(s>0?0:1,pose.matrix.premultiply(base.matrix))
     const h=.314+.152*s*cos(r.crank),z=-.056+.152*s*sin(r.crank)
     link(.101*s,.314,-.056,.101*s,h,z,.016,0xa6acab)
     ball(.162*s,h,z,.074,.018,.047,0x332925)
   }
   wheels.instanceMatrix.needsUpdate=true
 }
 // Never carry an old wheel or line into a new activity, even on a
 // display running faster than the compact 30 Hz motion update.
 let last=-1,active=false,next=0,prevMask=-1,lastX=0,lastZ=0
 function draw(state){
   const t=state.time,player=state.player
   if(player.z<770&&!active)return
   const dt=min(.12,max(0,t-last))
   let mask=0
   for(const p of slots)if(!p.offDuty&&p.actor.root.visible){
     mask|=p.activity==='cycle'?1:p.activity==='dog'?2:p.activity==='fish'?4:0
   }
   const same=mask===prevMask&&Math.abs(player.x-lastX)<2&&Math.abs(player.z-lastZ)<2
   if(same&&active&&t+1e-6<next&&t>=last&&player.z>=770)return
   prevMask=mask;lastX=player.x;lastZ=player.z
   const tick=1/(compact?30:60)
   next=same&&active&&t>=next-1e-6&&t-next<tick?next+tick:t+tick
   last=t;active=player.z>=770
   bike.visible=wheels.visible=shade.visible=stone.visible=parts.visible=false
   n=0
   parts.boundingSphere.makeEmpty()
   if(!active){parts.count=0;return}
   for(const p of slots){
     if(p.offDuty||!p.actor.root.visible)continue
     const d=hypot(p.x-player.x,p.z-player.z)
     if(d>(compact?20:27)&&p.activity!=='cycle')continue
     if(p.activity==='cycle')bicycle(p)
     if(p.activity==='dog')terrier(p,t,dt,player,state.ride)
     if(p.activity==='fish'&&p.actor.activityProp?.visible){
       position.set(0,.941,-2.041)
       p.actor.activityProp.localToWorld(position)
       // The south fishing post is four metres behind the lip. Leave
       // enough horizontal run for a sloping line to clear the planks.
       const reach=8.3+.18*cos(.75*t+p.i)
       tip.set(p.x-sin(p.angle)*reach,.088+.046*sin(2*t),p.z-cos(p.angle)*reach)
       include(position.x,position.y,position.z,.32)
       include(tip.x,tip.y,tip.z,.32)
       cord(position,tip,.13,.006,0xb3c5a9)
       ball(tip.x,tip.y,tip.z,.041,.084,.041,0xf66d31)
     }
   }
   const hour=state.climate?.sky?.hour??12
   if(hour>=6&&hour<20){
     // The first spot in the list can be eight metres behind the player.
     // Pick the closest one or two in a single pass, without sorting.
     let nearest,second
     let firstD=compact?64:121,secondD=firstD
     for(const l of lizards){
       const d=(player.x-l.x)**2+(player.z-l.z)**2
       if(d<firstD){
         second=nearest;secondD=firstD
         nearest=l;firstD=d
       }else if(!compact&&d<secondD){second=l;secondD=d}
     }
     if(nearest){skitter(nearest,player,dt,t,blocked);reptile(nearest,t,firstD<25)}
     if(!compact&&second){skitter(second,player,dt,t,blocked);reptile(second,t,secondD<25)}
   }
   parts.count=n
   parts.visible=n>0
   if(n)for(const attr of [parts.instanceMatrix,parts.instanceColor]){
     attr.clearUpdateRanges()
     attr.addUpdateRange(0,n*attr.itemSize)
     attr.needsUpdate=true
   }
 }
 return Object.assign(draw,{batches,lizards})
}
