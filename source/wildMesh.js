import * as T from 'three'

const {PI,sin,cos,min,max,abs}=Math
// Hand-shaped elliptical sections. Local +Z points towards the snout.
// Keep rigid skin islands together so an animated joint costs one matrix.
function sculpt(type,low=false){
 const pos=[],colors=[],index=[],bones=[]
 const paint=new T.Color()
 let part
 function bone(name,x=0,y=0,z=0,parent=0){
   part={name,x,y,z,parent,begin:pos.length,end:pos.length}
   return bones.push(part)-1
 }
 function loft(rows,coat,belly=coat,vertical=false,n=low?5:8){
   const first=pos.length/3
   for(let j=0;j<rows.length;j++){
     const [x,y,z,w,h,tint]=rows[j]
     for(let i=0;i<n;i++){
       const a=i*PI*2/n,u=cos(a),v=sin(a)
       pos.push(x+w*u,y+(vertical?0:h*v),z-(vertical?h*v:0))
       paint.set(tint||(!vertical&&v<-.42?belly:coat))
       paint.multiplyScalar((.91+.08*cos(2.7*i+1.7*j))*(vertical?1:1+.15*v))
       colors.push(paint.r,paint.g,paint.b)
       if(j){
         const k=first+(j-1)*n+i,l=first+(j-1)*n+(i+1)%n
         index.push(k,l,k+n,l,l+n,k+n)
       }
     }
   }
   const last=pos.length/3-n
   for(let i=1;i<n-1;i++)index.push(first,first+i+1,first+i,last,last+i,last+i+1)
   part.end=pos.length
 }
 const upright=(rows,c,n)=>loft(rows,c,c,true,n)
 function oval(x,y,z,w,h,d,c,under=c,n){
   loft([[x,y,z-d,w*.28,h*.29],[x,y,z,w,h],[x,y,z+d,w*.3,h*.35]],c,under,false,n)
 }
 const boar=type==='boar',wolf=type==='wolf',hare=type==='hare'
 const dark=0x251d21,ivory=0xffebc0
 const coat=boar?0x88533a:wolf?0x78808a:0xc79868
 const back=boar?0x50322b:wolf?0x424756:0x926848
 const light=boar?0xb57a51:wolf?0xeee0c9:0xffe6bf
 bone('body')
 if(type==='pelt'){
   loft([[0,0,-.195,.116,.09],[0,0,-.14,.094,.075],[0,0,.14,.097,.08],[0,0,.19,.12,.098]],0xad6230)
   oval(0,0,.193,.077,.059,.009,ivory)
   oval(0,0,.205,.04,.035,.006,back)
   for(const z of [-.102,.102])loft([[0,0,z-.017,.109,.09],[0,0,z+.017,.109,.09]],0x52352c)
 }else if(type==='meat'){
   loft([[0,0,-.14,.036,.036],[0,0,.19,.036,.036]],ivory)
   for(const s of [-1,1])oval(s*.032,0,.2,.047,.052,.05,ivory)
   loft([[0,0,-.19,.081,.06],[0,0,-.09,.145,.126],[0,0,.045,.114,.09],[0,0,.11,.053,.047]],0xd66237,0xffb669)
 }else{
   const y=hare?.246:boar?.642:.68
   if(boar){
     loft([[0,.61,-.74,.12,.15],[0,.61,-.56,.34,.332],[0,.64,-.19,.386,.362],
       [0,.69,.29,.39,.434],[0,.7,.55,.315,.356],[0,.61,.74,.21,.223]],coat,0x58352a)
     loft([[0,.91,-.46,.07,.036],[0,1.014,.03,.165,.116],[0,1.071,.32,.135,.114],[0,.96,.59,.074,.034]],back)
     if(!low)for(let i=0;i<7;i++){
       const z=.54-i*.108,h=1.05-max(0,i-3)*.036
       upright([[0,h-.075,z,.123,.105],[0,h+.147,z-.127,.012,.017]],i%2?0x3f2c28:0x53352d,5)
     }
   }else if(wolf){
     loft([[0,.677,-.683,.089,.115],[0,.675,-.506,.213,.258],[0,.694,-.11,.189,.207],
       [0,.663,.302,.258,.317],[0,.742,.488,.233,.32],[0,.837,.624,.137,.18]],coat,light)
     loft([[0,.812,-.6,.035,.023],[0,.85,-.34,.14,.071],[0,.886,.115,.146,.075],[0,.955,.415,.182,.127],[0,.956,.58,.054,.05]],back)
     upright([[0,.402,.49,.03,.02],[0,.708,.513,.207,.18],[0,1.022,.6,.205,.197],[0,1.104,.66,.126,.154]],light)
   }else{
     loft([[0,.24,-.345,.064,.068],[0,.257,-.2,.176,.213],[0,.242,.01,.171,.157],
       [0,.25,.181,.125,.15],[0,.31,.25,.087,.105]],coat,light)
   }
   const neck=hare?.165:boar?.486:.51
   const head=bone('head',0,y,neck)
   if(boar){
     loft([[0,.725,.465,.252,.275],[0,.706,.695,.291,.305],[0,.624,.883,.223,.208],
       [0,.523,1.072,.141,.105],[0,.528,1.142,.135,.098]],coat,back)
     loft([[0,.531,1.114,.142,.095],[0,.554,1.187,.153,.109]],0xb67565)
   }else if(wolf){
     loft([[0,.94,.505,.195,.211],[0,1.004,.693,.239,.24],[0,.986,.861,.187,.188],
       [0,.939,.953,.115,.116]],coat,light)
     loft([[0,.924,.815,.154,.123],[0,.917,1.049,.083,.079],[0,.935,1.13,.081,.054]],0xbac0bd,light)
     oval(0,.972,1.129,.083,.057,.06,dark)
   }else{
     loft([[0,.39,.15,.069,.1],[0,.421,.28,.148,.152],[0,.392,.388,.12,.121],[0,.36,.478,.048,.052]],coat,light)
     oval(0,.376,.476,.034,.025,.018,0x744437)
   }
   for(const s of [-1,1]){
     if(!low){
       const x=s*(hare?.119:boar?.224:.165),ey=hare?.445:boar?.774:1.039,ez=hare?.35:boar?.843:.902
       oval(x,ey,ez,.032,.033,.037,dark,dark,6)
       oval(x+s*.015,ey+.003,ez+.027,.016,.016,.014,wolf?0xffbd43:ivory,ivory,5)
       if(boar){
         oval(.068*s,.576,1.19,.028,.032,.014,0x361f24)
         upright([[s*.131,.443,.97,.052,.056],[s*.19,.526,1.02,.041,.04],[s*.229,.622,1.039,.007,.007]],ivory)
       }else if(wolf){
         loft([[s*.185,.82,.4,.03,.067],[s*.187,.92,.649,.114,.159],[s*.142,.93,.904,.062,.047]],coat,light)
         loft([[s*.078,.889,.94,.029,.012],[s*.067,.892,1.104,.015,.009]],dark)
       }
     }
     bone('ear',s*.1,hare?.501:boar?.9:1.117,neck+.13,head)
     const ear=hare?[[.055,.482,.24,.05,.05],[.095,.696,.17,.066,.046],[.141,.852,.109,.033,.03],[.143,.881,.105,.012,.012,dark]]:
       boar?[[.142,.838,.627,.12,.104],[.247,.99,.595,.113,.065],[.294,1.075,.514,.01,.016]]:
       [[.119,1.096,.68,.119,.086],[.138,1.237,.671,.09,.064],[.184,1.402,.638,.012,.014]]
     upright(ear.map(([x,y,z,...r])=>[s*x,y,z,...r]),back,low?4:7)
     if(!low)upright(ear.slice(0,3).map(([x,y,z,w,d],i)=>[s*x,y+(i===0?.044:-.021),z+d*.92,w*(i===1?.6:.32),d*.17]),hare?0xe39d8c:0xab7770,5)
   }
   bone('tail',0,y,hare?-.29:-.54)
   if(wolf)loft([[0,.22,-1.154,.031,.036,light],[0,.26,-1.052,.101,.116],[0,.419,-.831,.138,.144],[0,.713,-.582,.083,.098]],back,0xadafa6)
   if(boar)loft([[0,.496,-.842,.043,.049],[0,.542,-.805,.026,.03],[0,.732,-.761,.024,.026],[0,.736,-.626,.046,.05]],back)
   if(hare)oval(0,.282,-.36,.078,.079,.076,light)
   for(const s of [-1,1])for(const f of [-1,1]){
     const x=s*(hare?.108:boar?.21:.144),z=f*(hare?.164:boar?.404:.429),w=hare?.06:boar?.108:.077
     const k=y*.47,d=f>0?-w*.33:w*.67
     const upper=bone('leg',x,y,z)
     upright([[x,k-.022,z+d,w*.66,w*.71],[x,y*.69,z,w*1.13,w*1.29],[x,y,z,w*1.25,w*1.47]],coat)
     bone('shin',x,k,z+d,upper)
     const foot=boar?dark:light
     upright([[x,.034,z,w*.57,w*.62,foot],[x,k*.62,z+(f<0?-w*.66:0),w*.55,w*.58],[x,k,z+d,w*.68,w*.78]],boar?back:coat)
     oval(x,hare?.031:.051,z+w*.38,w*.8,hare?.032:.058,w*(hare?1.65:1.08),foot,foot,low?4:6)
   }
 }
 return {pos:new Float32Array(pos),colors:new Float32Array(colors),index:new Uint16Array(index),bones}
}

// One indexed stream for every visible animal and drop. The low tier omits
// face details. Reuse all buffers, including joint transforms, across frames.
export function wildlifeView(scene,state,animals,height,compact=false){
 const models={}
 const geometry=new T.BufferGeometry()
 const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.91}))
 const shade=new T.InstancedMesh(new T.CircleGeometry(1,14).rotateX(-PI/2),
   new T.MeshBasicMaterial({color:0x171223,transparent:true,opacity:.31,depthWrite:false}),animals.length)
 const halo=new T.InstancedMesh(new T.RingGeometry(.365,.397,28).rotateX(-PI/2),
   new T.MeshBasicMaterial({color:0xffd276,transparent:true,opacity:.92,depthWrite:false}),animals.length)
 mesh.name='海滨林地 · 野兽与猎获'
 const batches=[mesh,shade,halo]
 for(const o of batches){
   o.visible=false;o.frustumCulled=false;o.userData.skipReflection=true;scene.add(o)
 }
 const joints=[],root=new T.Matrix4(),tmp=new T.Matrix4(),euler=new T.Euler()
 const {player}=state
 const layout=[],tints=[]
 let n,k,last=-10,slot,topology,repaint
 // Build the fixed set while loading. First visibility on the bend used
 // to sculpt all eight templates and allocate all three streams in draw().
 let vertices=0,faces=0
 for(const type of ['meat','pelt',...new Set(animals.map(a=>a.type))]){
   const m=models[type]=sculpt(type)
   if(type!=='meat'&&type!=='pelt')models[type+'Low']=sculpt(type,true)
   vertices=max(vertices,m.pos.length);faces=max(faces,m.index.length)
   while(joints.length<m.bones.length)joints.push(new T.Matrix4())
 }
 // Both pickups can coexist with a fallen body in every slot.
 vertices+=models.pelt.pos.length+models.meat.pos.length
 faces+=models.pelt.index.length+models.meat.index.length
 const reserve=(field,size,components,ArrayType=Float32Array)=>{
   const a=new T.BufferAttribute(new ArrayType(size*animals.length),components).setUsage(T.DynamicDrawUsage)
   if(field)geometry.setAttribute(field,a)
   else geometry.setIndex(a)
   return a.array
 }
 const out=reserve('position',vertices,3)
 const rgb=reserve('color',vertices,3)
 const indices=reserve(null,faces,1,Uint16Array)
 function emit(model,a,t,fall=0,hurt=0,slopeX=0,slopeZ=0){
   const {pos,colors,index,bones}=model,run=min(1,a.pace/4),stride=min(1,a.pace*1.5),cycle=a.phase
   const hare=a.type==='hare',alert=a.mode==='alert',bite=a.mode==='windup'
   // Repack only when a visible slot or its LOD changes. On an ordinary
   // animation frame only the position stream is sent to the GPU.
   const first=n,offset=n/3
   if(layout[slot]!==model)topology=true
   if(topology){
     layout[slot]=model
     for(let i=0;i<index.length;i++)indices[k+i]=offset+index[i]
   }
   k+=index.length
   if(topology||tints[slot]!==hurt){
     repaint=true;tints[slot]=hurt
     rgb.set(colors,n)
     if(hurt)for(let i=n;i<n+colors.length;i+=3){rgb[i]+=hurt*.49;rgb[i+1]+=hurt*.08}
   }
   slot++
   let gap=Infinity
   for(let i=0;i<bones.length;i++){
     const {name,x,y,z,begin,end,parent}=bones[i],m=joints[i]
     if(!i)m.copy(root)
     else{
       const side=x>0?1:-1,front=z>0?1:-1
       const q=cycle+(hare?0:side*front>0?PI:0)
       let pitch=0,yaw=0,roll=0
       if(name==='leg')pitch=(hare?front:1)*sin(q)*stride*(.35+run*.39)-fall*front*.48
       if(name==='shin')pitch=front*max(0,-cos(q))*stride*(.44+run*.31)+fall*front*.63
       if(name==='head'){
         pitch=(alert?-.16:bite?.31:a.mode==='recover'?-.21:.084+.117*sin(t*2.2+a.x))-.39*hurt+.27*fall
         yaw=.082*sin(t*2+a.z)*(1-run)
       }
       if(name==='ear')pitch=side*.115*max(0,sin(t*5+a.z))-(run+fall)*.35
       if(name==='tail')yaw=(.22+.23*run)*sin(t*4+a.z)
       m.makeRotationFromEuler(euler.set(pitch,yaw,roll)).setPosition(x,y,z)
       m.multiply(tmp.makeTranslation(-x,-y,-z)).premultiply(joints[parent])
     }
     const r=m.elements
     for(let j=begin;j<end;j+=3){
       const x=pos[j],y=pos[j+1],z=pos[j+2]
       out[n]=r[0]*x+r[4]*y+r[8]*z+r[12]
       out[n+1]=r[1]*x+r[5]*y+r[9]*z+r[13]
       out[n+2]=r[2]*x+r[6]*y+r[10]*z+r[14]
       if(out[n+1]<a.y+.55)gap=min(gap,out[n+1]-a.y+slopeX*(out[n]-a.x)+slopeZ*(out[n+2]-a.z))
       n+=3
     }
   }
   // Anchor the lowest hoof to the local tangent plane without flattening
   // a hop, a flinch or the articulated pose of a fallen animal.
   if(bones.length>1&&gap<Infinity){
     const air=(1-fall)*((hare?.125*max(0,sin(cycle)):.034*run*abs(sin(cycle)))*stride+.055*hurt)
     const correction=.006+air-gap
     for(let i=first+1;i<n;i+=3)out[i]+=correction
   }
 }
 function draw(){
   const t=state.time
   if(t-last<(compact?1/30:1/60)-.001&&last<=t)return
   last=t
   topology=repaint=false
   slot=n=k=shade.count=halo.count=0
   if(player.x>=12||player.z>=64)for(const a of animals){
     const dx=a.x-player.x,dz=a.z-player.z,d2=dx*dx+dz*dz
     if(d2>(compact?38:52)**2||a.mode==='gone'&&!a.items.length)continue
     const {x,y,z,angle,breed:b}=a
     if(a.mode!=='gone'){
       const low=d2>(compact?13:21)**2
       const fall=a.hp?0:min(1,(t-a.death)*2.1)**1.5,hurt=max(0,(a.hurt-t)/.23)
       const slopeX=(height(x-.4,z)-height(x+.4,z))*1.25,slopeZ=(height(x,z-.4)-height(x,z+.4))*1.25
       const slope=slopeX*sin(angle)+slopeZ*cos(angle)
       const roll=1.54*fall+.22*hurt+slopeZ*sin(angle)-slopeX*cos(angle)
       root.makeRotationFromEuler(euler.set(slope,angle,roll,'YXZ'))
       root.setPosition(x,y+b.h*(1-fall)+b.r*.78*fall,z)
       root.multiply(tmp.makeTranslation(0,-b.h,0))
       emit(models[low?a.type+'Low':a.type],a,t,fall,hurt,slopeX,slopeZ)
       root.makeRotationFromEuler(euler.set(slopeZ,0,-slopeX)).setPosition(x,y+.046,z)
       root.multiply(tmp.makeRotationY(angle)).multiply(tmp.makeScale(b.r*1.27,1,b.r*2.25))
       shade.setMatrixAt(shade.count++,root)
     }
     if(a.items.length&&t-a.death>.43){
       const y0=y+.79+.064*sin(3*t)
       for(let j=0;j<a.items.length;j++){
         root.makeRotationFromEuler(euler.set(.26,1.1*t+.4,.4,'YXZ')).setPosition(x,y0+j*.26,z)
         emit(models[a.items[j].kind==='pelt'?'pelt':'meat'],a,t)
       }
       root.makeTranslation(x,y0-.19,z)
       halo.setMatrixAt(halo.count++,root)
     }
   }
   layout.length=tints.length=slot
   mesh.visible=k>0
   for(const o of [shade,halo]){
     o.visible=o.count>0
     if(o.visible)o.instanceMatrix.needsUpdate=true
   }
   if(!k)return
   geometry.setDrawRange(0,k)
   for(const attr of [geometry.attributes.position,geometry.attributes.color,geometry.index]){
     if(attr===geometry.index&&!topology||attr===geometry.attributes.color&&!repaint)continue
     attr.clearUpdateRanges()
     attr.addUpdateRange(0,attr===geometry.index?k:n)
     attr.needsUpdate=true
   }
 }
 // Compile the hidden batches against the same lights and target as play.
 draw.batches=batches
 return draw
}

// Kept for standalone diagnostics which only exercise the wildlife batches.
export {warmBatches as warmWildlife} from './frameWork.js'
