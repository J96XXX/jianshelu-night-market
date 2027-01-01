import * as T from 'three'
import {road,roadEnd,roadZ,seam,streetLights,signPosts,trees,parasols,trail,coastHeight,bank} from './portGround.js'
import {batch,finish} from './batches.js'
const {abs,sin,cos,PI}=Math

// A continuous ribbon follows the same turn used by riders and the minimap.
function surfaces(){
 const points=[],colors=[],uv=[],indices=[],rgb=new T.Color()
 function grid(nx,nz,vertex){
   for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
     const [x,z,c,lift=0,u=x,v=z]=vertex(i,j)
     const n=points.length/3
     points.push(x,coastHeight(x,z)+lift,z)
     rgb.set(c).toArray(colors,3*n);uv.push(u*.4,v*.4)
     if(i&&j)indices.push(n-nx-2,n-1,n,n-nx-2,n,n-nx-1)
   }
 }
 function land(x,z){
   const path=abs(z-trail(x))<1.08||z>trail(x)&&(abs(x-48)<1.06||abs(x-84)<1.06)
   const sand=z+.45*sin(x*.54)+.19*sin(x*1.86)+.21*cos(x*.22)
   const pool=cos(.43*x+.16*z)+sin(.71*z-.32*x)
   const tone=z<70&&x>=17?(path?(pool>.7?0xc7ac7e:0xb7a075):(pool<-.65?0x3c6047:pool>.66?0x768249:0x53734a)):
     sand>95?0x806c57:sand>93?0xa38969:sand>91?0xc4a777:
     sand>83?(pool>.71?0xefdaa8:0xe2c899):z>79?0xbcb090:0x84916e
   return [x,z,bank(x,z)>0?0x786851:tone]
 }
 grid(120,38,(i,j)=>land(i-24,j+64))
 grid(78,30,(i,j)=>land(i+18,j+34))
 const strip=(lo,hi,c,lift,from=-2,end=roadEnd+116)=>{
   const n=Math.ceil((end-from)*2)
   grid(n,Math.max(1,Math.ceil(hi-lo)),(i,j)=>{
     const s=from+i/n*(end-from),lane=lo+(hi-lo)*j/Math.max(1,Math.ceil(hi-lo))
     const {x,z}=road(s,lane)
     return [x,z,c,lift,s,lane]
   })
 }
 strip(-3.75,3.75,0x484e56,.029)
 for(const side of [-1,1]){
   const lane=side*3.39
   strip(lane-.065,lane+.065,0xd8dbd2,.045)
   const edge=side*4.17
   strip(edge-.42,edge+.42,0x98938b,.024,-1,roadEnd+110)
 }
 for(let i=0;i<128;i+=5)strip(-.075,.075,0xffce5f,.049,i,i+2.75)
 // Short transverse rumble lines at the start and end of the beach.
 for(const s of [20,112])for(let i=0;i<4;i++)strip(-3.22,3.22,0xc4c8bd,.048,s+i*.56,s+i*.56+.13)
 const g=new T.BufferGeometry()
 for(const [name,a,d] of [['position',points,3],['color',colors,3],['uv',uv,2]])g.setAttribute(name,new T.Float32BufferAttribute(a,d))
 g.setIndex(indices);g.computeVertexNormals()
 const m=new T.Mesh(g,finish())
 m.name='海滨路 · 沙滩与林间步道';m.receiveShadow=true
 return m
}

// Small opaque leaves and tide debris share one draw, culled away from shore.
function verge(){
 const p=[],rgb=[],color=new T.Color()
 function blade(x,z,w,h,a,c){
   const dx=w*cos(a),dz=w*sin(a),y=coastHeight(x,z)
   p.push(x-dx,y-.034,z-dz,x+dx,y-.034,z+dz,x+dz*2,y+h,z-dx*2)
   color.set(c).multiplyScalar(.52)
   for(const k of [1,1,2.4])rgb.push(k*color.r,k*color.g,k*color.b)
 }
 for(const [x,z,s,f] of trees){
   for(let i=0;i<12;i++){
     const a=2.4*i+f,r=(.18+i*.054)*s
     if(z+r*sin(a)>70.68)continue
     blade(x+r*cos(a),z+r*sin(a),.105*s,.13+.24*f,a,i%3===2?0x859650:0x467447)
   }
 }
 for(let i=0;i<252;i++){
   const x=-7+i*.404,z=92.55+.58*sin(.41*x)+.34*sin(7.82*x)
   if(i%7<3)blade(x,z,.054+.031*sin(i),.052,i*2.4,i%3?0x997148:0xf5ddb2)
   if(i%5===0)for(let j=0;j<7;j++){
     const a=2.4*j+i
     blade(x+.25*cos(a),82+.49*sin(x*.52)+.17*sin(a),.052,.15+.09*cos(a),a,0xa39856)
   }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(p,3))
 g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 g.computeVertexNormals()
 const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.91}))
 mesh.receiveShadow=true;mesh.name='林下蕨叶与潮线'
 return mesh
}

// The five scaffold branches meet the centres of the lower leaf clusters.
// Bend the middle of each limb away from the leader. Both ends are buried.
function timber(){
 const trunk=batch(),v=new T.Vector3()
 trunk.add(new T.CylinderGeometry(.112,.19,5.7,10,2,true),0,2.72,0,0x805d40)
 for(let i=0;i<5;i++){
   const rise=1+i*.2,length=Math.hypot(rise,1.1)
   const g=new T.CylinderGeometry(.041,.092,length,5,2,true)
   const {position:p,normal:n}=g.attributes,a=i*2.4
   for(let j=0;j<p.count;j++){
     const t=2*p.getY(j)/length
     p.setZ(j,p.getZ(j)+.12*(1-t*t))
     v.fromBufferAttribute(n,j)
     v.y+=.48*t*v.z/length
     v.normalize().toArray(n.array,3*j)
   }
   trunk.add(g,.55*sin(a),3.36+.25*i,.55*cos(a),0x705338,Math.atan2(1.1,rise),a)
 }
 const g=trunk.merge(),{position:p,color:c}=g.attributes
 for(let j=0;j<p.count;j++){
   const k=.88+.16*sin(p.getX(j)*37+p.getZ(j)*18)+.12*sin(p.getY(j)-.5)
   c.setXYZ(j,k*c.getX(j),k*c.getY(j),k*c.getZ(j))
 }
 return g
}

// Indexed tufts share a shaded underside and warm young growth. Keep the
// same height ramp and per-tree tints on the distant 20-triangle envelope.
function foliage(far){
 const xyz=[],rgb=[],uv=[],idx=[],c=new T.Color(),shade=new T.Color(0x214f40),sun=new T.Color(0x87b557)
 function point(x,y,z,t){
   const light=T.MathUtils.clamp((y-2.8)*.19+.11+.12*t+.065*sin(23*x+17*z),0,1)
   c.copy(shade).lerp(sun,light*light).toArray(rgb,xyz.length)
   xyz.push(x,y,z)
   if(!far)uv.push(x*.5+.25*z,y*.6-.37*z)
 }
 function join(base,n,rings){
   for(let j=0;j<rings;j++)for(let k=0;k<n;k++){
     const b=base+1+j*n+k,d=k+1===n?b+1-n:b+1
     if(j)idx.push(b-n,d-n,b,b,d-n,d)
     else idx.push(base,d,b)
     if(j===rings-1)idx.push(b,d,base+1+rings*n)
   }
 }
 function tuft(x,y,z,r,h,n,rings,phase){
   join(xyz.length/3,n,rings)
   point(x,y-h,z,-1)
   for(let j=0;j<rings;j++)for(let k=0;k<n;k++){
     const a=phase+(k+.43*j)*2*PI/n,t=(j-(rings-1)*.5)*.58
     const w=r*(1-.64*t*t)*(.94+.06*cos(k*2.87+phase+j))
     point(x+w*sin(a),y+h*(t+.098*sin(3*a+phase+j)),z+w*cos(a),t)
   }
   point(x,y+h,z,1)
 }
 if(far){
   // Fit the two rings and poles to the inclined crown, in centimetres.
   join(0,5,2)
   for(const [x,y,z] of [[-37,280,158],[69,377,237],[215,363,-70],[89,373,-205],[-221,425,-93],
     [-129,369,202],[230,525,63],[128,534,-169],[-86,587,-211],[-221,492,94],[50,604,159],[0,714,0]])
     point(x/100,y/100,z/100,0)
   // Keep the distant grove rooted, within the same opaque batch.
   for(let i=0;i<3;i++){
     const a=i*2*PI/3,b=12+i*2,d=12+(i+1)%3*2
     for(const y of [-.13,4.6]){
       const r=y<0?.19:.13
       xyz.push(r*sin(a),y,r*cos(a))
       c.setHex(0x725138).toArray(rgb,rgb.length)
     }
     idx.push(b,d,b+1,b+1,d,d+1)
   }
 }else for(let i=0;i<6;i++){
   const a=2.4*i,top=i===5,x=top?0:1.1*sin(a),z=top?0:1.1*cos(a),y=top?5.78:3.86+i*.35
   tuft(x,y,z,1.37-.034*i,top?1.36:1.06,8,3,a)
   for(const s of [-1,1]){
     const b=a+s*.88
     tuft(x+sin(b),y+.24*s,z+cos(b),.52,.58,5,1,b)
   }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 if(!far)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setIndex(idx);g.computeVertexNormals()
 // Area weighting biases the three-sided stem toward one diagonal.
 if(far)for(let i=12;i<18;i++){
   const a=Math.floor((i-12)/2)*2*PI/3
   g.attributes.normal.setXYZ(i,sin(a),0,cos(a))
 }
 return g
}

export function makeCoast(scene){
 const coast=new T.Group(),props=batch(),lamps=batch()
 const sand=surfaces()
 coast.add(sand)
 const {box,add}=props
 for(const x of streetLights){
   const y=coastHeight(x,roadZ-4.55),z=roadZ-4.55
   add(new T.CylinderGeometry(.069,.128,4.62,8),x,y+2.31,z,0x4b6874)
   box(x,y+.29,z,.32,.58,.32,0x334352)
   if(signPosts.includes(x)){
     // Mount both printed faces to a single solid frame on the lamp standard.
     box(x,y+3.18,z,.26,.565,2.17,0x203e47)
     for(const s of [-1,1])box(x,y+3.18+.303*s,z,.209,.056,.28,0xbfa164)
   }
   box(x,y+4.59,z+.71,.12,.12,1.56,0x738795)
   box(x,y+4.52,z+1.45,.72,.14,.46,0x28495e)
   lamps.box(x,y+4.438,z+1.45,.64,.037,.39,0xffdea1)
   for(let j=0;j<3;j++)box(x,y+.33+j*.29,z,.33,.118,.33,0xffbb48)
 }
 for(const [i,[x,z]] of parasols.entries()){
   const y=coastHeight(x,z),c=[0xe45333,0x258fac,0xeeb744][i%3]
   add(new T.CylinderGeometry(.042,.054,2.55,10),x,y+1.17,z,0xb7996e)
   for(let k=0;k<12;k++){
     const mat=k%2?0xfff1ce:c
     add(new T.CylinderGeometry(.03,1.67,.68,1,1,false,k*PI/6,PI/6),x,y+2.2,z,mat)
     add(new T.CylinderGeometry(1.67,1.71,.14,1,1,false,k*PI/6,PI/6),x,y+1.79,z,mat)
   }
   // Match the beach's 12% grade, including the rotated stripe centres.
   const pitch=Math.atan(.12),matY=t=>y+.029-.12*t
   box(x+.78,matY(.25),z+.25,.98,.026,2.06,c,pitch)
   for(const side of [-1,1])for(let k=0;k<3;k++){
     const t=.25+side*(.925-k*.095)
     box(x+.78,matY(t)+.017,z+t,.982,.01,k===1?.027:.056,0xffefd0,pitch)
   }
   add(new T.CylinderGeometry(.087,.083,.79,8),x+.78,matY(-.6)+.1,z-.6,0xeee0bd,0,0,PI/2)
 }
 const fittings=new T.Mesh(props.merge(),finish())
 fittings.material.side=T.DoubleSide;fittings.receiveShadow=true
 const glass=new T.MeshBasicMaterial({vertexColors:true})
 coast.add(fittings,new T.Mesh(lamps.merge(),glass))
 const wood=new T.InstancedMesh(timber(),finish(),trees.length)
 const crown=new T.InstancedMesh(foliage(false),finish(),trees.length)
 // Fold the mean grain and the reduced crown's colour bias into the far tint.
 const distant=new T.MeshStandardMaterial({vertexColors:true,roughness:.77,color:new T.Color(.82,.84,.86)})
 const reduced=new T.InstancedMesh(foliage(true),distant,trees.length)
 const transform=new T.Object3D()
 trees.forEach(([x,z,s,f],i)=>{
   transform.position.set(x,coastHeight(x,z)-.08,z);transform.scale.setScalar(s)
   transform.rotation.y=f*2*PI;transform.updateMatrix()
   for(const m of [wood,crown,reduced])m.setMatrixAt(i,transform.matrix)
   const tint=new T.Color(.68+.31*f,.78+.2*f,.72+.24*f)
   crown.setColorAt(i,tint)
   reduced.setColorAt(i,tint)
 })
 const undergrowth=verge()
 coast.add(wood,crown,reduced,undergrowth)
 scene.add(coast)
 function update(p,level=1){
   glass.color.setScalar(.12+.88*level)
   coast.visible=p.z<315&&p.z> -18&&p.x<209
   const near=p.z>17&&p.x<140
   crown.castShadow=wood.castShadow=fittings.castShadow=near&&p.x<seam&&p.z>42
   wood.visible=crown.visible=undergrowth.visible=near
   reduced.visible=!near
 }
 update.exterior=[sand,fittings,wood,crown]
 return update
}
