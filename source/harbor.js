import {loadPackedModel} from './packedModel.js'
import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {houseAtlas,makeHouses,removeOldHouses,packPort} from './hillHouses.js'
import {wayfinding} from './wayfinding.js'
import {makeCoast} from './coast.js'
import {loop,gateFoot,removedCargo} from './harborRoad.js'
import {clearApproach,openDoors,furnish} from './warehouses.js'
import {cargoShift, portHeight, offsetX, offsetZ, gateZ, streetGate, hillside, harbor} from './portGround.js'
import {ramps} from './portSurface.js'
import {harborWater} from './sea.js'
import {addPierFolk} from './pierFolk.js'
import {addDistantShore} from './distantShore.js'
import {addBoats} from './harborBoats.js'
import {wetLight} from './mainStreetGLSL.js'
import {quayFronts,quayReflections,pierCentres} from './quayFronts.js'
import {streetHalos} from './streetDecor.js'
import {addQuaySigns} from './quaySigns.js'
import {makeGate} from './gates.js'
import {areaLighting,surfaceLighting} from './lightingGLSL.js'
import {harborAtlas,harborPanels} from './harborFinish.js'
import {MAT} from './surfaceMaps.js'
import {portLayers} from './surfaceRegions.js'
import {surfaceVertex, surfaceFragment, inspectSurface} from './surfaceGLSL.js'

// A transparent road overlay also carries baked contact shadows. Only the
// ground receives this projection, so it follows the original sloping mesh.
function pavement() {
  const canvas = document.createElement('canvas')
  canvas.width=2304
  canvas.height=1024
  const ctx=canvas.getContext('2d')
  ctx.scale(16,16)
  ctx.translate(72,64)
  ctx.fillStyle='#354454'
  ctx.strokeStyle='#354454'
  ctx.lineJoin='round'
  ctx.lineCap='round'
  const route=new Path2D()
  const {west,east,north,south,width,quay}=loop
  route.moveTo(west,gateZ)
  route.lineTo(west,north+8)
  route.arcTo(west,north,west+8,north,8)
  route.lineTo(east-8,north)
  route.arcTo(east,north,east,north+8,8)
  route.lineTo(east,south-3)
  for(const [size,color] of [[width,'#424a54'],[width-.48,'#c2c1b0'],[width-.74,'#33404d']]){
    ctx.lineWidth=size
    ctx.strokeStyle=color
    ctx.stroke(route)
  }
  ctx.setLineDash([2.1,2.3])
  ctx.lineWidth=.13
  ctx.strokeStyle='#fdb852'
  ctx.stroke(route)
  ctx.setLineDash([])
  ctx.lineCap='butt'
  ctx.strokeStyle='#3b4652'
  ctx.lineWidth=quay
  ctx.beginPath()
  ctx.moveTo(-51,gateZ)
  ctx.lineTo(west,south)
  ctx.lineTo(70,south)
  ctx.stroke()
  ctx.fillStyle='#384350'
  ctx.fillRect(5,-6,11,6)
  ctx.setLineDash([1.6,1.1])
  ctx.lineWidth=.11
  ctx.strokeStyle='#fdd890'
  for(const [a,b] of [[west,5],[16,east]]){
    ctx.beginPath()
    ctx.moveTo(a,south);ctx.lineTo(b,south);ctx.stroke()
  }
  ctx.setLineDash([])
  ctx.fillStyle='#e4d8b7'
  for(const side of [-1,1]){
    ctx.fillRect(10.5+side*3.89,-3.9,.12,4)
    for(const [a,b] of [[-32,5],[16,56]])ctx.fillRect(a,south+side*3.33,b-a,.09)
    for(let i=0;i<8;i++)ctx.fillRect(10.5+side*(.36+i*.43),-1.8,.22,.64)
  }
  ctx.fillStyle='#dfad52'
  for(const x of [-25,-6,13,30,49])
    for(let i=-4;i<=4;i++)ctx.fillRect(x+i*.75,-21.5,.35,.4)
  ctx.fillStyle='#00102380'
  ctx.shadowColor='#000b'
  ctx.shadowBlur=26
  for(const [x,,z,w,,d,yaw] of harbor.boxes.filter((b,i)=>i>=5&&!removedCargo(i))){
    if (z>0 || w>30 || d>30)continue
    ctx.save()
    ctx.translate(x,z)
    ctx.rotate(-yaw)
    ctx.fillRect(-w/2,-d/2,w,d)
    ctx.restore()
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.flipY=false
  map.anisotropy=4
  return map
}

export function portMaterial(uniforms,overlay=pavement(),panels=null){
  return new T.ShaderMaterial({
    uniforms:{beaconDir:{value:new T.Vector2(0,1)}, ...uniforms, panelMap:{value:panels},road:{value:overlay}, origin:{value:offsetZ}},
    vertexShader:`
      ${surfaceVertex}
      attribute vec3 pigment;
      attribute float surface;
      varying vec2 vPanel;
      varying vec3 vColor, pos, norm;
      varying float part;
      void main(){
        vLayer=int(surfaceId);
        vColor=pigment;
        vPanel=uv;
        pos=position;
        norm=normal;
        part=surface;
        if(surface==3.){
          // The port exporter splits each face and uses distinct pigments
          // for stems and leaves. Keep foliage out of the masonry layers.
          if(pigment.r>pigment.g){
            part=5.;
            vColor*=vec3(.87,.82,.76);
          }else{
            float crown=clamp(.48+.34*normal.y+.18*sin(dot(position,vec3(2.1,1.3,.8))),0.,1.);
            vColor*=mix(vec3(.60,.71,.82),vec3(1.36,1.29,.92),crown);
          }
        }
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      ${surfaceFragment}
      ${surfaceLighting}
      ${areaLighting}
      ${wetLight}
      ${quayReflections}
      uniform vec3 mist;
      uniform vec4 beam;
      uniform float airborne, night, rain, time, origin, wetness, fogLevel, lampLevel, cloudCover;
      uniform sampler2D road,panelMap;
      uniform vec2 beaconDir;
      varying vec2 vPanel;
      varying vec3 vColor,pos,norm;
      varying float part;
      float glow(vec2 delta, float k){return 1./(1.+dot(delta,delta)*k);}
      void main(){
        vec3 wp=pos+vec3(${offsetX}.0,0.,origin);
        vec3 viewDir=cameraPosition-wp;
        vec3 n=normalize(norm);
        vec3 base=vColor;
        bool ground=part>.5 && part<1.5;
        bool litPane=part>1.5 && part<2.5 && base.b>base.r*1.65 && base.b>.07;
        bool bark=part>4.5;
        bool rock=part>3.5&&part<4.5;
        int layer=bark?MAT_WOOD:vLayer;
        // Derivatives are evaluated before any nonuniform ground branches.
        vec2 groundPixel=max(fwidth(pos.xz),vec2(.001));
        float paintMask=0.;
        if(ground && abs(pos.x)<72. && pos.z<0. && pos.z>-64.){
          vec4 paint=texture2D(road,(pos.xz+vec2(72.,64.))/vec2(144.,64.));
          base=mix(base,paint.rgb,paint.a);
          // An opaque stroke is pavement. The shadow-only parts of the
          // canvas must not turn bare concrete into asphalt.
          if(paint.a>.96)layer=MAT_ASPHALT;
          paintMask=smoothstep(.18,.45,paint.r)*paint.a;
        }
        // Face-local UVs use the same atlas on the moored and moving launches.
        vec2 dx=dFdx(vPanel),dy=dFdy(vPanel);
        vec3 tint=vec3(1.);
        if(vPanel.x>0.)tint=textureGrad(panelMap,vPanel,dx,dy).rgb*2.;
        base*=tint;
        vec3 painted=base;
        int scan=(rock||bark)?layer:materialMap(layer);
        Finish finishInfo=applyMappedSurface(layer,scan,pos,length(viewDir),base,n);
        base=mix(base,painted,paintMask*.8);
        if(ground && layer==MAT_ASPHALT && paintMask>0. && surfaceDetail>.5){
          // Only the bright lane strokes lose pigment. Keep baked shadows,
          // asphalt and the original route underneath the chipped paint.
          float missing=smoothstep(.27,.65,finishInfo.wear+.55*abs(finishInfo.height-.5));
          float loss=paintMask*finishInfo.amount*missing*.68;
          base=mix(base,vec3(.034,.051,.075),loss);
          finishInfo.rough=mix(.48,finishInfo.rough,.38+.62*missing);
        }
        // Local metre grid on the apron, cap of the seawall and east mole.
        // Never stamp lines on ramp markings, bridge timber or warehouse roofs.
        bool apronSlab=ground && pos.z<0. && pos.z> -27. && pos.x> -36. && pos.x<63.;
        bool wallSlab=abs(pos.y-1.90)<.025 && abs(pos.z+.6)<.71 && abs(pos.x-17.)<53.01;
        bool moleSlab=abs(pos.y-1.50)<.025 && abs(pos.x-62.)<2.26 && pos.z>0. && pos.z<44.01;
        if((apronSlab||wallSlab||moleSlab) && layer==MAT_CONCRETE && norm.y>.96 && finishInfo.amount>0.){
          vec2 span=moleSlab?vec2(4.5,4.):vec2(4.,3.);
          vec2 corner=moleSlab?vec2(59.75,0.):vec2(-36.,.10);
          vec2 edge=abs(fract((pos.xz-corner)/span+.5)-.5)*span;
          if(wallSlab)edge.y=10.;
          float aa=.65*(edge.x<edge.y?groundPixel.x:groundPixel.y);
          float dist=min(edge.x,edge.y);
          float reach=finishInfo.amount*(1.-smoothstep(.025,.13,aa));
          float width=.011+.007*finishInfo.wear;
          float seam=(1.-smoothstep(max(0.,width-aa),width+aa,dist))*min(1.,width/aa);
          float lip=1.-smoothstep(.002,.011+aa,abs(dist-width-.009));
          base*=1.+reach*(.14*lip-.62*seam);
          finishInfo.rough=mix(finishInfo.rough,.92,seam*reach);
        }
        if(bark){
          float ridge=sin(dot(pos.xz,vec2(61.,37.))+sin(pos.y*2.2));
          base*=1.+(.12*ridge-.09)*finishInfo.amount;
          finishInfo.rough=.91;
        }
        vec3 across=vec3(norm.z,0.,-norm.x);
        across*=inversesqrt(max(dot(across,across),.001));
        float pitch=dot(across,pos)*3.4;
        float ribFade=1.-smoothstep(.16,.5,fwidth(pitch));
        float wear=finishInfo.wear, h=finishInfo.height;
        float tileFilter=1.-smoothstep(.11,.36,fwidth(pitch)*1.307+fwidth(pos.y)*5.1);
        if(part< -4.5){
          // Overlapping clay pans in the direction of the roof slope. Filter
          // both the rolled lip and the course joints at subpixel distances.
          float pan=pitch*(1./(.225*3.4));
          float row=pos.y*5.1;
          float relief=(1.-smoothstep(11.,32.,length(viewDir)))*tileFilter;
          float rim=cos(pan*6.283185);
          float overlap=smoothstep(.72,.99,fract(row));
          float kiln=fract(sin(dot(floor(vec2(pan+.5,row)),vec2(13.,71.)))*412.72);
          base*=1.+(.20*rim-.37*overlap+.17*(kiln-.5))*relief;
          n=normalize(n+.31*across*sin(pan*6.283185)*relief);
        }else if(layer==MAT_ROOF&&abs(norm.y)<.99){
          // Standing ribs run down the pitch, even on the rotated hip roofs.
          float rib=fract(pitch)-.5;
          float relief=smoothstep(.04,.13,abs(rib));
          float slope=4.*relief*(1.-relief)*sign(rib);
          n=normalize(n+across*slope*.38*ribFade);
          base*=1.+ribFade*(.19*slope-.18*(1.-relief));
          base=mix(base,vec3(.24,.105,.049),smoothstep(.62,.94,wear)*.52);
        }
        if(!rock&&(layer==MAT_STUCCO||layer==MAT_BRICK||layer==MAT_CONCRETE)&&abs(norm.y)<.35){
          float run=smoothstep(.35,.72,h+.27*wear);
          float crust=1.-smoothstep(.08,1.14,abs(pos.y-1.92)-run*.42);
          // Overlapping passes of the roller and chalky salt at the plinth.
          float lap=fract((pos.y+.032*(h-.5))*2.24);
          float stroke=(.47-h)*.11-.045*smoothstep(.88,.99,lap);
          base*=1.-.22*crust+stroke*finishInfo.amount;
          base=mix(base,vec3(.64,.59,.49),(.13*crust+.09*wear)*run*finishInfo.amount);
        }
        float salt=(1.-smoothstep(.2,1.55,abs(pos.y)))*step(.0,pos.z);
        if(!bark&&(layer==MAT_WOOD||layer==MAT_CONCRETE)){
          base*=1.-salt*(.19+.24*finishInfo.wear)*finishInfo.amount;
        }
        float damp=max(bark?0.:salt*.75,wetness*max(n.y,0.)*.81);
        if(rock){
          float fissure=1.-smoothstep(.012,.065,abs(h-.44));
          base*=1.-(.24*fissure+.12*wear)*finishInfo.amount;
          damp=max(damp,1.-smoothstep(.18,1.4,abs(pos.y)));
        }
        if(!bark&&layer==MAT_WOOD&&pos.z>0.&&pos.z<26.1){
          if(pos.y<1.46&&abs(norm.y)<.3){
            float tidal=1.-smoothstep(.05,.54,abs(pos.y-.05)-.28*(h-.5));
            base=mix(base,vec3(.029,.073,.031),tidal*(.53+.36*wear));
            damp=max(damp,tidal);
          }else if(abs(pos.y-1.64)<.01){
            float edge=abs(mod(pos.z-.05,.55)-.25);
            damp=max(damp,smoothstep(.17,.25,edge+.035*wear)*.91);
          }
        }
        bool deck=layer==MAT_WOOD&&!bark&&abs(pos.y-1.64)<.011&&pos.z>0.&&pos.z<26.2;
        bool roadBed=ground&&(layer==MAT_ASPHALT||layer==MAT_CONCRETE)&&pos.z<0.&&pos.y<3.2;
        bool receiving=norm.y>.88&&(roadBed||deck||wallSlab||moleSlab);
        if(receiving){
          float basin=.5+.25*sin(pos.x*.84+pos.z*.66)+.25*sin(pos.z*1.74-pos.x*.29);
          float pools=smoothstep(.21,.85,basin+.36*(.5-h));
          damp=max(damp,(deck?.66:1.)*(.29+.38*pools+.31*wetness)*(.55+.45*night));
        }
        dampen(finishInfo,damp,base);
        ${inspectSurface}
        float visibility=keyVisibility(wp,norm);
        float key=max(dot(n,keyDirection),0.)*visibility;
        vec3 daylight=vec3(.465,.46,.47)*(1.-.24*cloudCover);
        vec3 moon=vec3(.053,.161,.192);
        vec3 lighting=mix(daylight,moon,night)+skyDiffuse(n)*.42;
        lighting+=key*keyTint*mix(1.,.69,night);
        if(length(viewDir)<18.)lighting+=nearbyLight(wp,n,false)*(1.-smoothstep(10.,18.,length(viewDir)));
        float lampX=mod(pos.x+24.+10.5,21.)-10.5;
        vec3 toLamp=vec3(-lampX,5.62-pos.y,1.02-pos.z);
        float apron=glow(vec2(lampX,pos.z+.24),.125)*(1.-smoothstep(11.,15.,abs(pos.x-18.)-42.));
        apron*=.24+.76*max(0.,dot(n,normalize(toLamp)));
        float street=glow(vec2(mod(pos.x+40.,16.)-8.,pos.z+27.95),.1);
        float pierOffset=pos.x-(pos.x< -10.?-22.:pos.x<15.?2.:28.);
        float pierX=abs(pierOffset);
        float pier=glow(vec2(pierX-1.5,pos.z-25.4),.52);
        vec3 workLamp=vec3(2.18,1.48,.81);
        lighting+=(workLamp*(apron+pier)+vec3(1.37,.82,.5)*street)*lampLevel;
        vec2 ray=wp.xz-beam.xy;
        float along=dot(ray,beam.zw);
        float side=abs(dot(ray,vec2(-beam.w,beam.z)));
        float cone=smoothstep(.15,1.8,along)*(1.-smoothstep(6.,17.,along));
        cone*=1.-smoothstep(.8,1.45+max(0.,along)*.33,side);
        lighting+=cone*vec3(2.35,2.29,2.17)*max(0.,1.-abs(pos.y-2.)*.24);
        vec3 col=base*lighting;
        vec3 eye=normalize(viewDir);
        col+=keyTint*visibility*surfaceSpec(finishInfo,n,eye,keyDirection,layer);
        col+=workLamp*pier*surfaceSpec(finishInfo,n,eye,normalize(vec3(sign(pierOffset)*(1.5-pierX),2.19-pos.y,25.4-pos.z)),layer);
        col+=workLamp*apron*surfaceSpec(finishInfo,n,eye,normalize(toLamp),layer);
        col+=skySpecular(finishInfo,layer,n,eye,base,1.);
        if(part<-.5&&part> -1.5)col+=vColor*(.08+4.02*lampLevel);
        if(receiving&&length(viewDir)<42.){
          float fade=1.-smoothstep(22.,42.,length(viewDir));
          col+=quayShine(wp,pos,eye,finishInfo,origin,lampLevel,wetness)*fade*(1.-.69*paintMask);
        }
        if(ground){
          col*=1.-wetness*.11;
          col+=wetness*lampLevel*(vec3(.24,.22,.2)*apron+vec3(.23,.14,.08)*street);
        }
        if(part< -3.5&&part> -4.5)col+=base*vec3(.69,.41,.2)*lampLevel;
        if(part< -1.5&&part> -2.5){
          float warm=.52+.17*sin(floor(pos.x*.36)*4.2);
          col+=vec3(1.44,.78,.315)*warm*lampLevel*tint.g;
        }else if(part>-.5&&(litPane||(layer==MAT_GLASS&&pos.z<0.))){
          col+=vec3(1.52,.83,.34)*(.52+.18*cos(floor(pos.x*.45)*4.))*night*smoothstep(.36,1.18,tint.b);
        }
        if(pos.z>46.9&&pos.x>60.9&&pos.y>13.74&&pos.y<14.96){
          vec2 radial=normalize(pos.xz-vec2(62.,48.));
          float lens=smoothstep(.55,.997,dot(radial,beaconDir));
          float rings=.9+.1*cos(57.*pos.y);
          col=col*.22+vec3(2.65,1.65,.65)*(.26+1.55*lens)*rings*lampLevel;
        }
        float fog=heightFog(wp.y,dot(viewDir,viewDir)*(mix(.000105,.00021,rain)+.0015*fogLevel),airborne);
        gl_FragColor=vec4(mix(col,mix(mist,vec3(.023,.097,.132),.54*night*(1.-fogLevel)),fog),1.);
      }`
  })
}

async function harborMesh(uniforms,compact) {
  const node=document.getElementById('portData')
  const model=loadPackedModel(node.textContent)
  node.remove()
  const gltf=await model
  clearApproach(gltf.scene)
  const port=packPort(removeOldHouses(mergeHarbor(gltf.scene)))
  const mesh=new T.Mesh(openDoors(port),portMaterial(uniforms,pavement(),harborAtlas(compact)))
  mesh.name='SphereX Harbor'
  mesh.castShadow=true
  let count
  mesh.onBeforeShadow=()=>{
    count=mesh.geometry.drawRange.count
    mesh.geometry.drawRange.count=mesh.geometry.userData.structureCount
  }
  mesh.onAfterShadow=()=>{mesh.geometry.drawRange.count=count}
  return mesh
}

export function mergeHarbor(scene) {
  const pieces=[]
  let prefix=0,done=false
  const color=new T.Color()
  scene.updateMatrixWorld(true)
  scene.traverse(mesh=>{
    if(!mesh.isMesh)return
    const g=mesh.geometry
    if(!/^(Build|Detail|Facade)/.test(mesh.name))done=true
    if(!done)prefix+=g.index.count
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',g.attributes.position.clone())
    geometry.setAttribute('normal',g.attributes.normal.clone())
    geometry.setIndex(g.index)
    geometry.applyMatrix4(mesh.matrixWorld)
    const count=g.attributes.position.count
    if(mesh.name.startsWith('Detail')){
      const pos=geometry.attributes.position
      for(let i=0;i<count;i++)pos.setZ(i,pos.getZ(i)+cargoShift(pos.getX(i),pos.getZ(i)))
    }
    const pigment=new Float32Array(count*3)
    // SphereX's Godot StandardMaterial treats the vertex colors as sRGB.
    for(let i=0;i<count;i++){
      color.fromBufferAttribute(g.attributes.color,i).convertSRGBToLinear().multiply(mesh.material.color)
      color.toArray(pigment,i*3)
    }
    const type=mesh.name.startsWith('Ground')?1:mesh.name.startsWith('Facade')?2:
      /^(Bush|Pine|Round)/.test(mesh.name)?3:mesh.name.startsWith('Rock')?4:0
    geometry.setAttribute('pigment',new T.BufferAttribute(pigment,3))
    geometry.setAttribute('surface',new T.BufferAttribute(new Float32Array(count).fill(type),1))
    geometry.setAttribute('surfaceId',new T.BufferAttribute(portLayers(mesh.name,geometry,pigment),1))
    harborPanels(mesh.name,geometry,harbor,MAT)
    pieces.push(geometry)
  })
  // The current GLB stores buildings, cargo and facades first. Keep
  // the full index order for the main camera and the boat extraction.
  const merged=mergeGeometries(pieces)
  merged.userData.structureCount=prefix
  return merged
}

export function lights(group,axis,uniforms,glows) {
  const glowCanvas=document.createElement('canvas')
  glowCanvas.width=glowCanvas.height=96
  const c=glowCanvas.getContext('2d')
  const g=c.createRadialGradient(48,48,0,48,48,48)
  g.addColorStop(0,'#fff')
  g.addColorStop(.11,'#fff9')
  g.addColorStop(.33,'#fff3')
  g.addColorStop(1,'#fff0')
  c.fillStyle=g
  c.fillRect(0,0,96,96)
  const halo=new T.SpriteMaterial({map:new T.CanvasTexture(glowCanvas),color:0xffad50,
    transparent:true,depthWrite:false,blending:T.AdditiveBlending})
  const warm=new T.MeshBasicMaterial({color:new T.Color(4,2.5,1)})
  const work=new T.MeshBasicMaterial({color:new T.Color(4.61,2.77,1.21)})
  const bulb=new T.SphereGeometry(1,10,7)
  const bulbs=new T.InstancedMesh(bulb,work,11)
  const placement=new T.Matrix4()
  let next=0
  group.add(bulbs)
  function light(x,y,z,r,beacon=false) {
    if(beacon){
      const glow=new T.Sprite(halo)
      const point=new T.Mesh(bulb,warm)
      point.scale.setScalar(r)
      point.position.set(x,y,z)
      glow.scale.setScalar(23)
      point.add(glow)
      group.add(point)
      return point
    }
    bulbs.setMatrixAt(next++,placement.makeScale(r,r,r).setPosition(x,y,z))
    glows.push([x,y,z,21*r,0xffb867])
  }
  for(let i=0;i<5;i++)light(-24+i*21,5.62,1.02,.14)
  for(const x of pierCentres)for(const s of [-1,1])light(x+s*1.5,2.19,25.4,.105)
  const lamp=light(62,14.2,48,.84,true)
  const updateGlows=streetHalos(group,glows,halo.map,uniforms.surfaceDetail)
  const beam=new T.Mesh(new T.CylinderGeometry(.36,3.6,50,16,1,true),new T.MeshBasicMaterial({
    color:0xffdf9a,transparent:true,opacity:.055,blending:T.AdditiveBlending,depthWrite:false
  }))
  beam.geometry.translate(0,-25,0)
  beam.geometry.rotateX(-Math.PI/2)
  beam.position.copy(lamp.position)
  beam.rotation.order='YXZ'
  beam.rotation.x=Math.atan2(14.2,38)
  group.add(beam)
  return (time,z)=>{
    const level=uniforms.lampLevel?.value??uniforms.night.value
    updateGlows(z,level,uniforms.rain.value)
    work.color.setRGB(4.61,2.77,1.21).multiplyScalar(.07+.93*level)
    lamp.visible=beam.visible=level>.002
    warm.color.setRGB(4,2.5,1).multiplyScalar(level)
    beam.material.opacity=.055*level
    halo.opacity=level
    axis.set(Math.sin(time*.55),Math.cos(time*.55))
    lamp.scale.setScalar(.84+.055*Math.cos(time*2))
    beam.rotation.y=time*.55
  }
}

// One batch for the four short threshold ramps. Endpoints and elevations
// are shared with the collision surface. Raised anti-slip strips run across.
export function makeQuayRamps(){
  const pieces=[]
  for(const [x,half,y] of ramps){
    const angle=Math.atan2(1.9-y,1.2),length=Math.hypot(1.2,1.9-y)
    function plate(width,h,d,u,v,w,hex){
      const g=new T.BoxGeometry(width,h,d)
      g.translate(u,v,w).rotateX(angle).translate(x,(1.9+y)/2,.7)
      const tone=new T.Color(hex),colors=new Float32Array(g.attributes.position.count*3)
      for(let i=0;i<colors.length;i+=3)tone.toArray(colors,i)
      g.setAttribute('color',new T.BufferAttribute(colors,3))
      pieces.push(g)
    }
    plate(2*half,.064,length,0,-.029,0,0x546170)
    for(const sign of [-1,1])plate(.062,.012,length,(half-.06)*sign,.008,0,0xe1b95c)
    for(let i=1;i<10;i++)plate(half*2-.22,.009,.023,0,.007,length*(i/10-.5),0xa7afab)
  }
  const mesh=new T.Mesh(mergeGeometries(pieces),new T.MeshStandardMaterial({
    vertexColors:true,metalness:.36,roughness:.64
  }))
  mesh.name='栈桥与防波堤防滑坡板'
  return mesh
}

// Enter on the original sight line. Retreat six metres before hiding
// the exterior again. The terrain seam and physical port stay unchanged.
export function portVisible(wasVisible,active,x,z){
  const margin=wasVisible?6:0
  return z<365+margin&&(active||x>12-margin&&z>35-margin)
}

export async function createHarbor(city,world,immediate=[]) {
  const approach=[]
  const group=new T.Group()
  group.name='丰城港'
  group.position.set(offsetX,0,offsetZ)
  group.visible=false
  const axis=new T.Vector2(0,1)
  const wakes=Array.from({length:4},()=>new T.Vector4())
  const speeds=new T.Vector4()
  const uniforms={...city.uniforms,shoreFade:{value:1},beaconDir:{value:axis},wakes:{value:wakes},wakeSpeed:{value:speeds}}
  const source=await harborMesh(uniforms,city.compact||uniforms.surfaceDetail.value<.5)
  const water=harborWater(uniforms,city.compact)
  group.add(source,makeQuayRamps())
  water.position.copy(group.position)
  city.scene.add(water)
  const coast=makeCoast(city.scene)
  city.coastExterior=coast.exterior
  const houses=makeHouses(group,hillside,portMaterial(uniforms,source.material.uniforms.road.value,houseAtlas()))
  // The quay, ramps and hillside are baked in port coordinates. Freeze the
  // list here, before the moving boats, animated residents and lights.
  city.harborCover={group,meshes:group.children.slice(),home:[]}
  // Only the exterior batches visible from the approach. Do not visit the
  // interior sets, nearby house details, residents or their skeletons.
  approach.push(water,...coast.exterior,...group.children.filter(o=>o.visible))
  const interiors=furnish(group,city.harborCover.home,approach)
  const exteriorStart=group.children.length
  const boats=addBoats(group,source,harbor.boxes.slice(44,51),wakes,speeds)
  const skyline=addDistantShore(group,uniforms,water.material.uniforms.shoreMap)
  const glows=[]
  const front=quayFronts(group,source.material,glows)
  const animate=lights(group,axis,uniforms,glows)
  const guides=wayfinding(group)
  const signLights=addQuaySigns(group,uniforms)
  approach.push(...group.children.slice(exteriorStart))
  const residents=addPierFolk(group,city.lighting,world,offsetZ,offsetX,portHeight,approach)
  const street=makeGate(true,uniforms)
  street.position.set(0,.018,streetGate)
  const exit=makeGate(false,uniforms)
  exit.rotation.y=-Math.PI/2
  exit.position.set(gateFoot,portHeight(gateFoot+offsetX,gateZ+offsetZ),gateZ)
  group.add(exit)
  approach.push(exit)
  // Only the street gate belongs to the startup batch. The exterior
  // and representative costumes are borrowed by entranceWarmup later.
  immediate.push(street)
  const pier=world?.extras?.filter(p=>p.job==='pier')??[]
  city.harborCover.approach=approach
  city.harborCover.actors=[pier[0],pier.at(-1)].filter(Boolean).map(p=>p.actor.root)
  city.scene.add(group,street)
  return (active,time,player,state)=>{
    const z=player.z
    // Fade the old panorama, its lights and reflection as one.
    uniforms.shoreFade.value=1-T.MathUtils.smoothstep(z,88,156)
    coast(player,uniforms.lampLevel.value)
    group.visible=portVisible(group.visible,active,player.x,z)
    street.visible=z<290&&player.x<82&&player.z> -18
    water.visible=player.z>12||active
    if(water.visible)water.userData.updateGrid(player)
    if(group.visible){
      signLights(uniforms.lampLevel.value)
      houses(player.x-offsetX,player.z-offsetZ,uniforms.surfaceDetail.value<.5)
      guides(uniforms.lampLevel.value)
      interiors(player,uniforms.lampLevel.value,time,city.camera.position)
      front.mesh.geometry.drawRange.count=uniforms.surfaceDetail.value<.5?front.medium:Infinity
      animate(time,player.z);boats(time);skyline(time)
    }
    residents(time,player.x-offsetX,player.z-offsetZ,state)
  }
}
