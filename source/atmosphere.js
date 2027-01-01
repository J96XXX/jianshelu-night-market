import {counterLighting} from './stallLights.js'
import {hours} from './trading.js'
export {makeSound} from './sound.js'
import {serveCarts} from './servingTray.js'
import {streetSteam} from './streetHeat.js'
import {cooker,stallLight} from './marketRhythm.js'
import {scanFixture} from './fixtureScans.js'
import * as T from 'three'
import {wireStart,wireEnd,wireStep} from './mainStreetGLSL.js'
import {cartFittings,addCartDetails} from './stallDetails.js'
import {bindEnvironment} from './lighting.js'
import evening from './evening.js'
import {unpackDeltas} from './bytes.js'
import {detailMaps} from './detailMaps.js'
import {laminatedSign,streetHalos,gradientGeometry,tintInstances} from './streetDecor.js'
const {PI,sin,cos}=Math
function gradientTexture(colors){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=128
 const ctx=canvas.getContext('2d')
 const gradient=ctx.createRadialGradient(64,64,0,64,64,64)
 for(const [offset,alpha] of colors)gradient.addColorStop(offset,'rgba(255,255,255,'+alpha+')')
 ctx.fillStyle=gradient
 ctx.fillRect(0,0,128,128)
 return new T.CanvasTexture(canvas)
}
const shadowTexture=gradientTexture([[0,.97],[.38,.73],[1,0]])
const haloTexture=gradientTexture([[0,1],[.08,.72],[.25,.29],[.6,.072],[1,0]])
const shade=new T.MeshBasicMaterial({map:shadowTexture,color:0x02020a,transparent:true,depthWrite:false})
export function makeShadow(scene,w,d){
 const blob=new T.Mesh(new T.PlaneGeometry(w,d),shade)
 blob.rotation.x=-PI/2
 blob.renderOrder=2
 scene.add(blob)
 return blob
}
function scatter(scene,geometry,material,entries){
 const mesh=new T.InstancedMesh(geometry,material,entries.length)
 const pose=new T.Object3D()
 entries.forEach(([x,y,z,rx=1,ry=1,rz=1],i)=>{
   pose.position.set(x,y,z)
   pose.scale.set(rx,ry,rz)
   pose.updateMatrix()
   mesh.setMatrixAt(i,pose.matrix)
 })
 scene.add(mesh)
 return mesh
}
// Lathe profiles in mm. Keep the hoops in the paper surface so the fine
// bands neither float off the shoulders nor fight the paper at a distance.
function lanternShape(paper){
 const rings=[],gold=0xffc35e,lacquer=0x731713
 if(paper){
   for(let j=-7;j<=7;j++){
     const fold=j%2===0
     rings.push([(fold?312:320)*Math.sqrt(1-(.13*j)**2),36*j,fold?0xd7ced4:0xffffff])
   }
 }else{
   // Flared silk, knot, rolled collars and cord through the wire bulb.
   const cap=[[112,287,lacquer],[142,277,gold],[142,269,lacquer],[149,253,lacquer],[149,247,gold]]
   rings.push([0,-465,lacquer],[44,-484,0xb6150b],[21,-368,0xff4819],[23,-355,gold],
     [31,-336,0xdb2411],[13,-313,lacquer],[13,-294,gold],
     ...cap.map(([r,y,c])=>[r,-y,c]),...cap.reverse(),[8,294,lacquer],[6,461,0x391e15],[0,462,0x391e15])
 }
 const g=new T.LatheGeometry(rings.map(([r,y])=>new T.Vector2(r/1000,y/1000)),paper?24:10)
 const {uv,position}=g.attributes,color=new T.Color(),rgb=new Float32Array(3*uv.count)
 for(let i=0;i<uv.count;i++){
   const j=i%rings.length,[,y,tint]=rings[j]
   color.setHex(tint)
   if(paper){
     uv.setY(i,.5+Math.asin(y/277)/PI)
     if(tint===0xffffff)color.multiplyScalar(1.16)
   }else if(j===1&&Math.floor(i/rings.length)%2){
     position.setY(i,-.469)
     color.multiplyScalar(.49)
   }
   color.toArray(rgb,i*3)
 }
 return g.setAttribute('color',new T.BufferAttribute(rgb,3))
}
function streetEnds(scene,uniforms){
 const stone=new T.MeshStandardMaterial({color:0x766f69,roughness:1,...detailMaps('stone')})
 const rail=new T.MeshStandardMaterial({color:0x495060,metalness:.56,roughness:.81,...detailMaps('paint')})
 const post=new T.MeshStandardMaterial({color:0x716c61,metalness:.62,roughness:.93,...detailMaps('post')})
 scanFixture(stone,uniforms,'concrete')
 scanFixture(rail,uniforms)
 scanFixture(post,uniforms)
 const trim=new T.MeshBasicMaterial({color:new T.Color(2.35,1.17,.39)})
 const shrubs=new T.MeshStandardMaterial({color:0x557842,roughness:.84,flatShading:true,vertexColors:true})
 const poles=[],boxes=[],crowns=[],strips=[],caps=[],rails=[],posts=[]
 for(const z of [-195.35]){
   rails.push([0,.61,z,12.06,.057,.086],[0,.29,z,12.06,.044,.071])
   for(let i=-6;i<=6;i++){
     posts.push([i,.064,z,.16,.125,.16])
     poles.push([i,.43,z,.065,.85,.065])
     caps.push([i,.74,z,.068,.042,.068])
   }
   for(const x of [-5,-2.5,2.5,5]){
     boxes.push([x,.26,z-.1,2.24,.53,.85])
     strips.push([x,.42,z-.1,2.26,.027,.875])
     for(let j=0;j<17;j++)crowns.push([x-1+j*.123,.58+.034*sin(j*31),z-.1+.1*cos(j),.26,.245+.096*cos(j*92),.29])
   }
 }
 scatter(scene,new T.CylinderGeometry(1,1,1,12),rail,poles)
 scatter(scene,new T.CylinderGeometry(1,1,1,12),trim,caps)
 scatter(scene,new T.BoxGeometry(),stone,boxes)
 scatter(scene,new T.BoxGeometry(),trim,strips)
 const foliage=gradientGeometry(new T.IcosahedronGeometry(1,1),true)
 tintInstances(scatter(scene,foliage,shrubs,crowns),crowns.map(([x,y,z])=>{
   const tone=sin(x*17+z*5)
   return [1+.23*tone,.97+.15*tone,.90-.17*tone]
 }))
 for(const x of [-6.84,7.34]){
   posts.push([x,2.25,-199.02,.17,4.5,.22],[x,.24,-199.01,.32,.48,.34])
 }
 scatter(scene,new T.BoxGeometry(),post,posts)
 scatter(scene,new T.BoxGeometry(),rail,rails)
 const canvas=document.createElement('canvas')
 canvas.width=2048;canvas.height=512
 const ctx=canvas.getContext('2d')
 const gradient=ctx.createLinearGradient(0,0,2048,240)
 gradient.addColorStop(0,'#122c41');gradient.addColorStop(.5,'#115050');gradient.addColorStop(1,'#0c2436')
 ctx.fillStyle=gradient;ctx.fillRect(0,0,2048,512)
 ctx.lineWidth=3
 for(let j=0;j<20;j++){
   ctx.beginPath()
   ctx.strokeStyle='rgba(242,197,97,'+(.15+j*.023)+')'
   for(let x=0;x<=2048;x+=8){
     ctx.lineTo(x,402+j*8+sin(x*.009+j*.08)*48+cos(x*.017+j*.19)*27)
   }
   ctx.stroke()
 }
 ctx.fillStyle='#ffecc1'
 ctx.font='bold 124px KaiTi,serif';ctx.textAlign='center'
 ctx.fillText('城 市 烟 火 气    ·    最 抚 老 城 味',1024,264,1820)
 ctx.font='bold 39px Microsoft YaHei'
 ctx.fillText('丰 城     /     建 设 路 夜 市',1024,367)
 const tex=new T.CanvasTexture(canvas)
 tex.colorSpace=T.SRGBColorSpace
 const board=new T.Mesh(new T.PlaneGeometry(14.4,3.6),laminatedSign(tex))
 board.position.set(.25,2.54,-199.11)
 scene.add(board)
 scatter(scene,new T.BoxGeometry(),rail,[[.25,2.24,-199.36,14.71,4.48,.45]])
 scatter(scene,new T.BoxGeometry(),trim,[[.25,4.39,-199.08,14.53,.054,.074],[.25,.68,-199.08,14.53,.046,.074]])
}
export function decorate({scene,stalls,renderer,uniforms,chunks,camera,lighting,signGlows=[]}){
 const rows=cartFittings(chunks||[],stalls)
 lighting?.alignCounters(rows)
 const switchLamps=counterLighting(chunks||[],stalls)
 const trays=serveCarts(scene,rows)
 const carts=addCartDetails(scene,chunks,stalls,rows)
 streetEnds(scene,uniforms)
 const w=256,h=128,n=w*h
 const raw=unpackDeltas(evening,4)
 const ext=renderer?.extensions
 const isGL2=renderer?.capabilities?.isWebGL2
 const halfOk=!renderer||!!ext?.has('EXT_color_buffer_float')
 let envTex
 if(halfOk){
  const data=new Uint16Array(n*4)
  const one=T.DataUtils.toHalfFloat(1)
  for(let i=0;i<n;i++){
   const o=i*4,e=raw[o+3]
   if(e){
    const s=Math.pow(2,e-136)
    data[o]=T.DataUtils.toHalfFloat(raw[o]*s)
    data[o+1]=T.DataUtils.toHalfFloat(raw[o+1]*s)
    data[o+2]=T.DataUtils.toHalfFloat(raw[o+2]*s)
   }
   data[o+3]=one
  }
  envTex=new T.DataTexture(data,w,h,T.RGBAFormat,T.HalfFloatType)
  envTex.colorSpace=T.LinearSRGBColorSpace
 }else{
  const data=new Uint8Array(n*4)
  for(let i=0;i<n;i++){
   const o=i*4,e=raw[o+3]
   if(e){
    const s=Math.pow(2,e-136)
    for(let c=0;c<3;c++){
     const v=raw[o+c]*s
     data[o+c]=Math.min(255,Math.round((v/(1+v))**(1/2.2)*255))
    }
   }
   data[o+3]=255
  }
  envTex=new T.DataTexture(data,w,h,T.RGBAFormat,T.UnsignedByteType)
  envTex.colorSpace=T.SRGBColorSpace
 }
 const filter=halfOk&&renderer&&!isGL2&&ext&&!ext.has('OES_texture_half_float_linear')?T.NearestFilter:T.LinearFilter
 envTex.mapping=T.EquirectangularReflectionMapping
 envTex.wrapS=T.RepeatWrapping
 envTex.magFilter=filter
 envTex.minFilter=filter
 envTex.flipY=false
 envTex.needsUpdate=true
 if(renderer&&halfOk){
  const pmrem=new T.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()
  scene.environment=pmrem.fromEquirectangular(envTex).texture
  pmrem.dispose()
  envTex.dispose()
 }else{
  // Assigning an equirectangular map to scene.environment would trigger a half-float PMREM.
  scene.environment=renderer?null:envTex
 }
 bindEnvironment(uniforms,raw,w,h,scene.environment||envTex)
 scene.environmentIntensity=.96
 const bulbs=[],strings=[],lanterns=[]
 const halos=[...signGlows],bulbColors=[],paperColors=[]
 function halo(x,y,z,size,rgb=0xff8d31){halos.push([x,y,z,size,rgb])}
 for(let z=wireStart;z>=wireEnd;z-=wireStep){
   const wire=x=>new T.Vector3(x,4.49+.023*x*x,z+.16*x)
   for(let i=0;i<48;i++)strings.push(wire((i-24)*.3),wire((i-23)*.3))
   if(z< -168){
     // Longer runs terminate on the two curved corners and the side blocks.
     const east=z< -180?wire(8.86):new T.Vector3(9.48,6.12,-167.86)
     strings.push(wire(-7.2),wire(z< -180?-8.4:-14.6),wire(7.2),east)
   }
   for(let i=-9;i<=9;i++){
    const {x,y,z:depth}=wire(i*.71)
    bulbs.push([x,y-.049,depth])
    const cool=(i+9+(36-z)/wireStep)%5===0
    bulbColors.push(i===-3?[5.8,.22,1.92]:i===3?[.2,4.66,5.95]:cool?[2.56,3.97,5.68]:i%2?[5.86,3.58,1.43]:[5.27,2.53,.94])
    if(i%3===0)halo(x,y-.069,depth,Math.abs(i)===3?1.46:.72,i===-3?0xff268e:i===3?0x24efff:cool?0x88cfff:0xffa544)
    if(Math.abs(i)!==5)continue
    const cy=y-.46
    lanterns.push([x,cy,depth])
    paperColors.push(i<0?[1,.89,.92]:[.97,1.12,1.03])
    halo(x,cy,depth,3.04,0xff8d29)
   }
 }
 const glass=gradientGeometry(new T.SphereGeometry(1,8,6),false).scale(.042,.042,.042)
 const wireBulbs=new T.MeshBasicMaterial({vertexColors:true})
 tintInstances(scatter(scene,glass,wireBulbs,bulbs),bulbColors)
 const lanternPaper=new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(3.72,.61,.084),...detailMaps('lamp')})
 tintInstances(scatter(scene,lanternShape(true),lanternPaper,lanterns),paperColors)
 scatter(scene,lanternShape(false),new T.MeshStandardMaterial({vertexColors:true,metalness:.27,roughness:.47}),lanterns)
 scene.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(strings),new T.LineBasicMaterial({color:0x17131a})))
 for(const side of [-1,1]){
   for(let a=0;a<=22;a++){
     const angle=a/22*PI/2
     halo(side*(1.9+2.485*cos(angle)),2.48+2.48*sin(angle),42.16,.34)
   }
 }
 for(const {x,z,name,lamp,strip} of rows){
   halos.push([lamp?.x??x-Math.sign(x)*.66,lamp?.y??1.82,lamp?.z??z,strip?1.37:.89,
     stallLight(cooker(name)),hours(name,true)])
 }
 const steam=streetSteam(scene,rows,uniforms)
 // Backdrop beyond the surveyed entrance, visible when turning back.
 const apron=new T.PlaneGeometry(78,94)
 const texcoords=apron.attributes.uv
 for(let i=0;i<texcoords.count;i++)texcoords.setXY(i,texcoords.getX(i)*13,texcoords.getY(i)*31)
 const ground=new T.Mesh(apron,new T.MeshStandardMaterial({color:0x454450,...detailMaps('stone')}))
 scanFixture(ground.material,uniforms,'concrete')
 ground.position.set(0,-.02,112)
 ground.rotation.x=-PI/2
 scene.add(ground)
 const setGlows=streetHalos(scene,halos,haloTexture,uniforms.surfaceDetail)
 const towers=[],towerTones=[],windows=[],windowColors=[]
 for(let i=-5;i<=5;i++){
   const h=12+sin(i*87)*8
   const x=i*8,z=89+sin(i)*2
   // Keep parapets, lift houses and exhaust stacks in the building batch.
   function mass(dx,base,dz,w,height,depth,tone){
     towers.push([x+dx,base+height/2,z+dz,w,height,depth])
     towerTones.push([tone,tone,tone])
   }
   mass(0,0,0,7.99,h,9,1)
   for(const side of [-1,1]){
     mass(0,h,side*4.41,7.99,.38,.18,.83)
     mass(side*3.9,h,0,.18,.38,8.64,.83)
   }
   const offset=i%2?-1.52:1.52, lift=1.15+.29*((i+5)%4)
   mass(offset,h,.5,3.14,lift,3.2,.86)
   mass(offset,h+lift,.5,3.32,.14,3.38,1.25)
   if(i%3===0){
     mass(offset,h+lift+.14,.5,.074,2.32,.074,.59)
     for(const y of [1.64,2.12])mass(offset,h+lift+y,.5,1.28,.057,.057,.59)
   }else{
     for(const dz of [-1.6,-.4]){
       mass(-offset,h,dz,.46,1.03,.46,.61)
       mass(-offset,h+1.03,dz,.63,.12,.63,1.18)
     }
   }
   for(let y=2;y<h-1;y+=3.1)for(let j=-2;j<=2;j++){
     const on=sin(i*327+j*91+y*72)>.12
     const cool=cos(18*i+3*j+y*17)>.38
     const power=.84+.51*sin(i*19+j*41+y*13)
     windows.push([i*8+1.42*j,y,84.45+sin(i)*2,1.12,1.45,.11])
     windowColors.push(!on?[.023,.033,.065]:cool?[power*.53,power*.74,power]:[power*1.5,power*.82,power*.38])
   }
 }
 const skyline=scatter(scene,new T.BoxGeometry(),new T.MeshStandardMaterial({color:0x4d4e60}),towers)
 scanFixture(skyline.material,uniforms,'stucco')
 skyline.name='入口远楼与屋顶'
 tintInstances(skyline,towerTones)
 const panes=new T.MeshBasicMaterial()
 tintInstances(scatter(scene,new T.BoxGeometry(),panes,windows),windowColors)
 return (t,z,hour=20)=>{
   const level=uniforms.lampLevel?.value??uniforms.night.value
   wireBulbs.color.setScalar(.065+.935*level)
   panes.color.setScalar(.095+.905*level)
   lanternPaper.color.setRGB(3.72,.61,.084).multiplyScalar(.17+.83*level)
   shade.opacity=1-.22*uniforms.sunFilter.value.w
   switchLamps(hour)
   setGlows(z,level,uniforms.rain.value,hour)
   const eye=camera?.position,fine=uniforms.surfaceDetail?.value!==0
   steam(t,eye?.z??z,hour,eye?.x??0)
   trays(eye?.x??0,eye?.z??z,fine)
   carts(eye?.z??z,fine,eye?.x??0)
 }
}
