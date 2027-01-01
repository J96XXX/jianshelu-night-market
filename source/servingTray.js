import * as T from 'three'

// A single indexed mesh for the service end of a cart. Local -X points
// out of the cart. All dimensions are metres, relative to the steel lip.
export function servingSet(){
 const xyz=[],rgb=[],indices=[]
 const color=new T.Color()
 function point(x,y,z,hex,light=1){
   xyz.push(x,y,z)
   color.setHex(hex).multiplyScalar(light)
   rgb.push(color.r,color.g,color.b)
 }
 function join(a,b,c,d){indices.push(a,b,d,b,c,d)}
 // Lathe from the bottom up and back down inside the open rim.
 function turn(cx,cz,n,profile,leanX=0,leanZ=0){
   for(let i=0;i<profile.length;i++){
     const [radius,y,tint]=profile[i],base=xyz.length/3
     for(let j=0;j<n;j++){
       const theta=j*Math.PI*2/n
       point(cx+Math.sin(theta)*radius+leanX*y,y,cz+Math.cos(theta)*radius+leanZ*y,tint,.91+.09*Math.sin(3*theta+.4))
       if(i){
         const a=base+j,b=base+(j+1)%n
         join(a-n,b-n,b,a)
       }
     }
   }
 }
 // Draped indigo cloth with two narrow unbleached selvage stripes.
 const folds=[[.152,.009],[.041,.009],[.002,.01],[-.011,.006],[-.016,-.015],[-.017,-.065],[-.023,-.132],[-.024,-.139]]
 for(let i=0;i<folds.length;i++){
   const [x,y]=folds[i]
   for(let j=0;j<=20;j++){
     const u=j/20,d=(u-.5)*.46
     const shade=.83+.137*Math.cos(32*u)+.03*Math.sin(232*u+7*i)
     // Contact shading is baked into the cloth colours and travels with it.
     const rim=Math.min(Math.abs(d+.123),Math.abs(d-.032),Math.abs(d-.161))
     const shadow=i<3?1-.47*Math.exp(-((x-.083)**2+rim*rim)/.005):1
     const band=[1,3,17,19].includes(j)||i===6
     const q=xyz.length/3
     point(x+Math.max(0,-y)*.055*Math.sin(u*32),y+Math.min(0,y)*.043*Math.sin(u*18),(u-.5)*.46,band?0xe5d2ac:0x255269,shade*shadow)
     if(i&&j)join(q-22,q-1,q,q-21)
   }
 }
 // Rolled steel rim, dark open interior and a fan of bamboo chopsticks.
 turn(.085,-.123,10,[[.046,.009,0x65584d],[.053,.019,0xb59c75],[.053,.115,0xebe1cc],
   [.054,.133,0x928676],[.058,.138,0xf9f2d2],[.057,.143,0xc2ae95],[.05,.143,0xfff1cc],
   [.048,.128,0x736552],[0,.118,0x352619]])
 for(let i=0;i<10;i++){
   const a=i*2.4,h=.247+.057*Math.sin(i*4.21)**2
   const wood=i%3?0xe6ae60:0xffdc8b
   turn(.085,-.123,4,[[.0035,.117,0x764725],[.005,h-.012,wood],[.005,h,wood],[0,h,0xffedbb]],
     .26*Math.cos(a)*(i%2?.51:1),.25*Math.sin(a)*(i%3?.91:.4))
 }
 // Covered enamel condiment pots. A spoon peeks through each lid notch.
 for(let j=0;j<2;j++){
   const z=.032+j*.129,glaze=j?0xf2dcab:0x9b3419
   turn(.083,z,9,[[.039,.009,0x482b20],[.055,.024,glaze],[.057,.074,glaze],
     [.059,.081,0xfcdb9f],[.054,.085,0x451e0f],[.052,.09,0xd6c8ae],[.016,.104,0xf1e1c8],
     [.012,.119,0x65381c],[0,.123,0x4e2517]])
   turn(.083,z,5,[[.004,.078,0x97673c],[.008,.163,0xd79242],[0,.166,0xffcc86]],-.42,.1)
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 g.setIndex(indices)
 g.computeVertexNormals()
 return g
}

export function serveCarts(scene,rows){
 const spots=[]
 for(const {top,plate,z} of rows){
   if(!top||!plate)continue
   const {yaw,w,l,x,y}=top
   // The original cylindrical dispenser occupies the last 65 cm.
   // Keep the set in the clear strip between the griddle and the rolled lip.
   const a=-w*.5,b=l*(.15+.042*Math.sin(z*8.3))
   const c=Math.cos(yaw),s=Math.sin(yaw)
   const pose=new T.Matrix4().makeRotationY(yaw)
   pose.scale(new T.Vector3(1,.96+.081*Math.sin(z),1))
   pose.setPosition(x+a*c+b*s,y,top.z-a*s+b*c)
   spots.push({x:pose.elements[12],z:pose.elements[14],pose})
 }
 if(!spots.length)return ()=>{}
 const mesh=new T.InstancedMesh(servingSet(),new T.MeshStandardMaterial({
   vertexColors:true,metalness:.18,roughness:.41
 }),8)
 mesh.name='蓝印台布、筷笼与搪瓷罐'
 mesh.userData.skipReflection=true
 mesh.frustumCulled=mesh.visible=false
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
 scene.add(mesh)
 const last=[]
 return (x,z,fine)=>{
   const reach=fine?9:5
   let count=0,changed=false
   for(const p of spots){
     if(Math.abs(p.z-z)>reach||(p.x-x)**2+(p.z-z)**2>reach*reach)continue
     if(last[count]!==p){
       last[count]=p
       mesh.setMatrixAt(count,p.pose)
       changed=true
     }
     if(++count===(fine?8:5))break
   }
   mesh.count=count
   mesh.visible=count>0
   if(changed)mesh.instanceMatrix.needsUpdate=true
 }
}
