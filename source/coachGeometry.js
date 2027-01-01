// Local metres, Y up, -Z forward. Index each smooth patch independently so
// the folds in the sheet metal stay crisp even with one draw per moving part.
import * as T from 'three'
import {PART} from './vehicleSurface.js'
const Y=new T.Vector3(0,1,0), tint=new T.Color()
export const surface=(role,color)=>[PART[role],color]
export const trim=surface('trim',0x161d29), bright=surface('chrome',0xdfe9f0),
 alloy=surface('rim',0xadb6c4), rubber=surface('tire',0x272833),
 pane=surface('glass',0xb5daed), red=surface('lens',0xff2222),
 white=surface('lens',0xe1f6ff), amber=surface('lens',0xff9924)
// Same rounded cuboid tessellation as the original per-part construction.
// Share vertices across the six faces of the continuous bevel. The 24
// vertices of a square-edged box must stay separate for flat shading.
function boxPattern(round){
 const n=round?3:1,source=new T.BoxGeometry(1,1,1,n,n,n)
 const {position,normal}=source.attributes,points=[],indices=[],ids=new Map()
 const p=new T.Vector3(),a=new T.Vector3()
 for(const i of source.index.array){
  p.fromBufferAttribute(position,i)
  const key=round?Math.round(p.x*3+1.5)+4*Math.round(p.y*3+1.5)+16*Math.round(p.z*3+1.5):i
  if(!ids.has(key)){
   ids.set(key,points.length)
   if(round){
    a.copy(p)
    for(const axis of ['x','y','z'])a[axis]=Math.abs(p[axis])>.4?Math.sign(p[axis]):0
    a.normalize()
   }else a.fromBufferAttribute(normal,i)
   points.push([Math.sign(p.x),Math.sign(p.y),Math.sign(p.z),a.x,a.y,a.z])
  }
  indices.push(ids.get(key))
 }
 return {points,indices}
}
const cube=boxPattern(false),bevel=boxPattern(true)

export class Batch{
 constructor(far=false){this.far=far}
 positions=[]
 colors=[]
 roles=[]
 normals=[]
 indices=[]
 add(mat,g){
  const {position,normal}=g.attributes,start=this.roles.length
  const [id,c]=mat
  tint.set(c)
  for(let i=0;i<position.count;i++){
   this.positions.push(position.getX(i),position.getY(i),position.getZ(i))
   this.normals.push(normal.getX(i),normal.getY(i),normal.getZ(i))
   this.colors.push(tint.r,tint.g,tint.b)
   this.roles.push(id)
  }
  if(g.index)for(const i of g.index.array)this.indices.push(start+i)
  else for(let i=0;i<position.count;i++)this.indices.push(start+i)
 }
 box(mat,x,y,z,w,h,d,r=0,tilt=0){
  r=this.far?0:Math.min(r,w*.5,h*.5,d*.5)
  const pattern=r?bevel:cube,start=this.roles.length,cos=Math.cos(tilt),sin=Math.sin(tilt)
  tint.set(mat[1])
  for(const [sx,sy,sz,nx,ny,nz] of pattern.points){
   const dy=sy*(h*.5-r)+r*ny,dz=sz*(d*.5-r)+r*nz
   this.positions.push(x+sx*(w*.5-r)+r*nx,y+cos*dy-sin*dz,z+sin*dy+cos*dz)
   this.normals.push(nx,cos*ny-sin*nz,sin*ny+cos*nz)
   this.colors.push(tint.r,tint.g,tint.b)
   this.roles.push(mat[0])
  }
  for(const i of pattern.indices)this.indices.push(start+i)
 }
 triangle(mat,a,b,c){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c],3))
  g.computeVertexNormals()
  this.add(mat,g)
 }
 bar(mat,a,b,r,sides=7){
  const v=new T.Vector3(...b).sub(new T.Vector3(...a)),len=v.length()
  const g=new T.CylinderGeometry(r,r,len,sides,1,true)
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(Y,v.normalize()))
  this.add(mat,g.translate(...a.map((x,i)=>(x+b[i])*.5)))
 }
 patch(mat,rows,reverse=false){
  const g=new T.BufferGeometry(),w=rows[0].length,ix=[]
  g.setAttribute('position',new T.Float32BufferAttribute(rows.flat(2),3))
  for(let y=1;y<rows.length;y++)for(let x=1;x<w;x++){
   const a=(y-1)*w+x-1,b=a+w
   ix.push(a,b,a+1,a+1,b,b+1)
  }
  g.setIndex(reverse?ix.reverse():ix)
  g.computeVertexNormals()
  this.add(mat,g)
 }
 geometry(){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
  g.setAttribute('normal',new T.BufferAttribute(Int16Array.from(this.normals,v=>Math.round(v*32767)),3,true))
  g.setAttribute('color',new T.BufferAttribute(Uint16Array.from(this.colors,v=>Math.round(v*65535)),3,true))
  g.setAttribute('motorPart',new T.Uint8BufferAttribute(this.roles,1))
  g.setIndex(this.indices)
  g.computeBoundingSphere()
  return g
 }
}

// Shoulder, sidewall and two circumferential tread grooves are revolved
// around X. Both sides of the vehicle reuse the same wheel, turned outwards.
export function buildWheel(r,style){
 const b=new Batch(),rim=r*(style==='trail'?.57:style==='sport'?.76:.67)
 function lathe(mat,profile){
  b.patch(mat,Array.from({length:25},(_,i)=>{
   const a=i*Math.PI/12
   return profile.map(([x,y])=>[x,y*Math.cos(a),y*Math.sin(a)])
  }))
 }
 lathe(rubber,[[-.098,rim],[-.105,r-.043],[-.097,r-.014],[-.077,r],
  [-.036,r],[-.031,r-.009],[-.026,r],[.026,r],[.031,r-.009],[.036,r],[.077,r],
  [.097,r-.014],[.106,r-.039],[.108,rim+.015],[.099,rim]])
 lathe(bright,[[.083,rim],[.104,rim+.005],[.106,rim-.014],[.091,rim-.02]])
 lathe(trim,[[.091,rim-.02],[.046,rim-.02]])
 b.add(trim,new T.CylinderGeometry(rim,rim,.13,24).rotateZ(Math.PI/2).translate(-.025,0,0))
 b.add(alloy,new T.CylinderGeometry(rim*.8,rim*.8,.009,24).rotateZ(Math.PI/2).translate(.058,0,0))
 if(style==='sport')b.box(surface('paint',0xd42e1b),.07,-.02,-rim*.7,.021,.126,.051,.009)
 const count=style==='sport'?5:style==='trail'?8:6
 for(let j=0;j<count;j++){
  const a=2*Math.PI*j/count
  for(const s of style==='sport'?[-1,1]:[0]){
   const k=s*.04, w=style==='trail'?.044:.028
   b.add(bright,new T.BoxGeometry(.024,rim*.84,w).rotateX(s*.19).translate(.09,rim*.54,k).rotateX(a))
  }
  b.add(trim,new T.CylinderGeometry(.006,.006,.013,5).rotateZ(Math.PI/2).translate(.115,.032,0).rotateX(a))
 }
 b.add(alloy,new T.CylinderGeometry(.052,.052,.035,16).rotateZ(Math.PI/2).translate(.101,0,0))
 b.add(trim,new T.CylinderGeometry(.019,.019,.006,12).rotateZ(Math.PI/2).translate(.121,0,0))
 return b.geometry()
}
export function helm(){
 const b=new Batch()
 b.add(trim,new T.TorusGeometry(.153,.017,7,28))
 for(const side of [-1,1])b.bar(alloy,[0,0,0],[side*.146,.023,0],.013)
 b.bar(alloy,[0,0,0],[0,-.15,0],.012)
 b.box(trim,0,0,0,.122,.089,.062,.024)
 b.box(bright,0,0,.033,.043,.012,.005)
 return b.geometry()
}
