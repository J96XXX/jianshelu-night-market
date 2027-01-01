// Metric, Y up, facing local -Z. All shapes for a pose share one indexed
// vertex-colour buffer. Close pedestrian portraits still use the actor rigs.
import * as T from 'three'
import {Batch,pane} from './coachGeometry.js'
const cloth=new T.MeshStandardMaterial({vertexColors:true,roughness:.82,emissive:0x12100e})
const colours=[0xedb779,0x4c9faf,0xe77953,0x7da976,0xf3ded5,0x977cb6]
const skin=[0xd88e62,0xf4b88d,0xaa6745,0xffc19d]
const axis=new T.Vector3(0,1,0),dir=new T.Vector3(),turn=new T.Quaternion()
function sculpt(low=false){
 const b=new Batch(),N=low?6:10
 const oval=(c,x,y,z,w,h,d)=>b.add([0,c],new T.SphereGeometry(1,N,low?4:7).scale(w,h,d).translate(x,y,z))
 function link(c,from,to,r,R=r){
   const [a,h,k]=from,[x,y,z]=to
   dir.set(x-a,y-h,z-k)
   const g=new T.CylinderGeometry(R,r,dir.length(),N)
   g.applyQuaternion(turn.setFromUnitVectors(axis,dir.normalize()))
   b.add([0,c],g.translate((x+a)/2,(y+h)/2,(z+k)/2))
 }
 return {b,oval,link}
}
function portrait({oval,link},y,k,low){
 const tone=skin[k%4],hair=k%3===1?0x663c2c:0x251f28
 link(tone,[0,y-.19,.02],[0,y-.064,0],.065)
 oval(tone,0,y,0,.104,.139,.114)
 oval(hair,0,y+.066,.024,.113,.097,.119)
 oval(hair,0,y+.006,.074,.106,.101,.061)
 if(k%3===2){
   oval(0x335477,0,y+.11,0,.116,.073,.124)
   oval(0x436a8f,0,y+.093,-.113,.113,.014,.091)
 }
 if(low)return
 oval(tone,0,y-.059,-.054,.079,.079,.065)
 oval(tone,0,y-.01,-.109,.017,.028,.019)
 oval(0x944e42,0,y-.055,-.119,.028,.005,.004)
 for(const s of [-1,1]){
   oval(tone,s*.101,y-.013,0,.017,.031,.023)
   oval(hair,s*.043,y+.038,-.105,.027,.006,.007)
   oval(0xfbe7d5,s*.043,y+.014,-.106,.019,.008,.005)
   oval(hair,s*.043,y+.014,-.11,.008,.009,.005)
 }
}
const seats=new Map(),clearShell=new Map()
function seated(k,passenger){
 const key=k*2+Number(passenger)
 if(seats.has(key))return seats.get(key)
 const parts=sculpt(),{oval,link,b}=parts,shirt=colours[k],tone=skin[k%4],denim=0x30415b
 portrait(parts,1.147,k,false)
 oval(shirt,0,.742,.039,.193,.302,.127)
 oval(shirt,0,.89,.024,.22,.106,.122)
 oval(denim,0,.494,.035,.18,.104,.119)
 for(const s of [-1,1]){
   link(denim,[s*.086,.47,.04],[s*.112,.48,-.338],.095,.074)
   link(denim,[s*.112,.48,-.338],[s*.117,.22,-.48],.074,.046)
   oval(0x212633,s*.117,.2,-.512,.058,.046,.11)
   const elbow=[s*.218,.702,-.104],hand=passenger?[s*.11,.564,-.239]:[s*.143,.836,-.363]
   link(shirt,[s*.164,.892,0],elbow,.078,.058)
   oval(shirt,...elbow,.057,.058,.06)
   link(tone,elbow,hand,.049,.034)
   oval(tone,...hand,.042,.05,.048)
   link(0xf6ebda,[s*.074,.969,-.031],[s*.014,.913,-.109],.016)
 }
 // Diagonal shoulder webbing, with a separate lap section.
 link(0x33313a,[-.16,.954,-.071],[.135,.53,-.096],.018)
 link(0x33313a,[-.14,.535,-.095],[.135,.53,-.096],.017)
 const g=b.geometry()
 seats.set(key,g)
 return g
}
// The stock fleet's distant body bakes in opaque glass. Separate just the
// glazing indices for commuters, retaining the shared wheel/body vertices.
function glaze(model){
 const far=model.far,original=far.geometry
 let pair=clearShell.get(original)
 if(!pair){
   const parts=original.getAttribute('motorPart'),a=[],b=[],ix=original.index.array
   for(let i=0;i<ix.length;i+=3)(parts.getX(ix[i])===pane[0]?b:a).push(ix[i],ix[i+1],ix[i+2])
   pair=[a,b].map(indices=>{
     const g=new T.BufferGeometry()
     for(const [name,attr] of Object.entries(original.attributes))g.setAttribute(name,attr)
     g.setIndex(indices)
     return g
   })
   clearShell.set(original,pair)
 }
 far.geometry=pair[0]
 const glass=new T.Mesh(pair[1],model.near.getObjectByName('曲面玻璃').material)
 glass.name='通勤车远窗'
 far.add(glass)
}
export function driver(model,index){
 glaze(model)
 const k=index%colours.length,drive=seated(k,false),rest=seated(k,true)
 const body=new T.Mesh(drive,cloth)
 body.name='跨海司机'
 model.root.add(body)
 let amount=0
 function sit(value){
   amount=value
   body.geometry=value<.16?drive:rest
   body.position.set(-.33+.66*value,model.profile.lift-.053*Math.sin(Math.PI*value),.026)
   body.rotation.y=-.46*Math.sin(Math.PI*value)+.19*value
 }
 sit(0)
 return {body,reset(){sit(0)},yieldSeat(dt){if(amount<1)sit(Math.min(1,amount+dt*3.7))}}
}
export function promenade(scene,locals,compact,height,blocked){
 const cap=compact?22:36,parts=sculpt(true),arm=sculpt(true),leg=sculpt(true)
 const {oval,link}=parts
 portrait(parts,1.57,2,true)
 oval(0xfff5e7,0,1.19,0,.204,.313,.135)
 oval(0x364965,0,.914,0,.18,.123,.129)
 link(0xe1bc8a,[-.16,1.38,-.079],[.141,.94,-.106],.021)
 oval(0x9b5331,.165,1,.018,.066,.124,.153)
 arm.link(0xfff4ed,[0,0,0],[0,-.234,0],.082,.056)
 arm.link(0xeaa477,[0,-.231,0],[0,-.495,-.061],.056,.033)
 arm.oval(0xd88e62,0,-.524,-.068,.042,.067,.04)
 leg.link(0x344059,[0,0,0],[0,-.432,-.023],.096,.069)
 leg.link(0x364966,[0,-.424,-.023],[0,-.803,0],.069,.041)
 leg.oval(0xf5e7d4,0,-.831,-.044,.058,.048,.114)
 // Instance tint belongs on fabric. In the old LOD it also dyed skin,
 // hair and hands the colour of the T-shirt.
 const fabric=cloth.clone()
 fabric.onBeforeCompile=shader=>{
   shader.vertexShader='attribute float garment;\n'+shader.vertexShader.replace(
     '#include <color_vertex>',
     '#include <color_vertex>\n vColor.rgb = mix(color.rgb, vColor.rgb, garment);')
 }
 const meshes=[parts,arm,leg].map(({b},i)=>{
   const geometry=b.geometry()
   if(i<2){
     const color=geometry.getAttribute('color')
     const shirt=Uint8Array.from({length:color.count},(_,j)=>Number(color.getX(j)>.98&&color.getY(j)>.88))
     geometry.setAttribute('garment',new T.BufferAttribute(shirt,1))
   }
   const mesh=new T.InstancedMesh(geometry,i<2?fabric:cloth,i?cap*2:cap)
   mesh.name=['沿街行人','摆臂','步态'][i]
   if(i<2)mesh.setColorAt(0,new T.Color())
   mesh.count=0;mesh.visible=false;mesh.frustumCulled=false
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
   scene.add(mesh)
   return mesh
 })
 const [body,sleeve,trouser]=meshes,m=new T.Object3D(),offset=new T.Object3D()
 const tone=new T.Color(),near=[],shown=[]
 let next=0,lastX=Infinity,lastZ=Infinity
 function display(p,t){
   if(p.z<745&&!body.visible)return
   if(t<next&&Math.abs(lastZ-p.z)+Math.abs(lastX-p.x)<1.2&&!shown.some(q=>q.actor?.actor.root.visible))return
   lastX=p.x;lastZ=p.z;next=t+1/(compact?15:24)
   let n=0
   near.length=shown.length=0
   const radius=compact?52:69
   for(const q of locals){
     if(q.actor?.actor.root.visible||Math.abs(q.z-p.z)>radius)continue
     q.dist=(q.x-p.x)**2+(q.z-p.z)**2
     if(q.dist<radius**2&&q.dist>2.25)near.push(q)
   }
   near.sort((a,b)=>a.dist-b.dist)
   for(const q of near){
     if(n>=cap)break
     if(blocked(q.x,q.z,.23))continue
     const step=q.pause?0:Math.sin(t*6.1*q.pace+q.id)
     m.position.set(q.x,height(q.x,q.z)+.024*step*step,q.z)
     m.rotation.y=q.angle
     m.scale.setScalar(.942+q.id%11*.01)
     m.updateMatrix()
     body.setMatrixAt(n,m.matrix)
     tone.set(colours[q.id%colours.length])
     body.setColorAt(n,tone)
     for(let i=0;i<2;i++){
       const s=i?1:-1
       offset.position.set(s*.201,1.365,0)
       offset.rotation.x=-s*.33*step
       offset.updateMatrix()
       sleeve.setMatrixAt(n*2+i,offset.matrix.premultiply(m.matrix))
       sleeve.setColorAt(n*2+i,tone)
       offset.position.set(s*.092,.881,0)
       offset.rotation.x=s*.406*step
       offset.updateMatrix()
       trouser.setMatrixAt(n*2+i,offset.matrix.premultiply(m.matrix))
     }
     shown.push(q)
     n++
   }
   for(const mesh of meshes){
     mesh.visible=n>0;mesh.count=mesh===body?n:2*n
     if(!n)continue
     mesh.instanceMatrix.needsUpdate=true
     if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
   }
 }
 return {display,meshes,cap}
}
