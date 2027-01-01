import {unpackBytes} from './bytes.js'
import {createFilmGrade,compactDisplay} from './air/pipeline/index.js'
import {frameBudget,streetWindows} from './frameBudget.js'
import {MarketScene,groupShadows,reflectWorld} from './frameWork.js'
import {arcadePath} from './arcadePath.js'
import {makeFronts} from './streetFronts.js'
import {streetWeight,wetLight,streetReflections} from './mainStreetGLSL.js'
import {parkedBike} from './parkedBikes.js'
import {motorMap,motorVaryings,motorFragment} from './vehicleSurface.js'
import * as T from 'three'
import {makeLighting, lightingUniforms} from './lighting.js'
import {skyLighting, areaLighting, surfaceLighting} from './lightingGLSL.js'
import {onCoast} from './portGround.js'
import {Reflector} from 'three/examples/jsm/objects/Reflector.js'
import {materialDetail, surfaceUniforms, readStreetScans, SCAN, SURFACES, MAT} from './surfaceMaps.js'
import {prepareDetails} from './detailMaps.js'
import {panelDimensions} from './marketRegions.js'
import {panelVertex,panelFragment,marketVertex,marketFragment} from './marketGLSL.js'
import {streetLayers} from './surfaceRegions.js'
import {surfaceVertex, surfaceFragment, roadMoisture, inspectSurface} from './surfaceGLSL.js'

const haze = new T.Color(0x4b4d6b)
const uniforms = {
  ...lightingUniforms(),
  airborne:{value:0},streetLook:{value:0}, time:{value:0}, mist:{value:haze}, beam:{value:new T.Vector4()},
  flash:{value:new T.Vector4()}, night:{value:1}, rain:{value:0},
  wetness:{value:0},fogLevel:{value:0},cloudCover:{value:0},
  sunDir:{value:new T.Vector3()},warmth:{value:0},lampLevel:{value:1}
}
const noise = `
float hash(vec2 p){
 vec3 p3=fract(vec3(p.xyx)*.1031);
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
 vec2 u=fract(p); u=u*u*(3.-2.*u); p=floor(p);
 return mix(mix(hash(p),hash(p+vec2(1,0)),u.x),mix(hash(p+vec2(0,1)),hash(p+1.),u.x),u.y);
}`
export function cityMaterial(texture,kind,crowd,detail,fixtures=!texture&&kind==='solid'&&!crowd,parked=false){
 const print=kind==='solid'&&texture&&!detail
 const shadow=kind==='shadow', glass=kind==='glass'
 return new T.ShaderMaterial({
  uniforms:{...uniforms,atlas:{value:texture},...(parked?{motorGrain:{value:motorMap()}}:{})},
  defines:{[kind.toUpperCase()+'_SURFACE']:1,...(texture?{SURFACE_MAP:1}:{}),
    ...(detail?{DETAIL_SURFACE:1}:{}),...(crowd?{MARKET_CROWD:1}:{})},
  transparent:shadow||glass,depthWrite:!(shadow||glass),
  side:kind==='leaf'||glass ? T.DoubleSide:T.FrontSide,forceSinglePass:true,
  vertexShader:`
   ${detail?surfaceVertex:''}
   ${parked?'attribute vec4 bikeLocal;'+motorVaryings:''}
   ${print?panelVertex:fixtures?marketVertex:''}
   varying vec3 wp,wn,albedo;
   varying vec2 tc;
   varying vec4 params;
   attribute vec3 pigment;
   attribute vec4 finish;
   uniform float time;
   void main(){
    #ifdef DETAIL_SURFACE
     vLayer=int(surfaceId);
    #endif
    ${print?'vPanel=panelSize;':fixtures?'locatePart(position);':''}
    ${parked?'motorPos=bikeLocal.xyz*.0001; motorID=bikeLocal.w;':''}
    albedo=pigment*pigment;
    params=vec4(finish.rgb*finish.rgb,finish.a);
    tc=uv;
    wp=position;
    #ifdef LEAF_SURFACE
     // Some red and white hanging decorations share these batches.
     // Tint green clusters in rest space so the original wind carries them.
     float green=smoothstep(.008,.068,pigment.g-max(pigment.r,pigment.b));
     float cluster=.5+.25*sin(dot(position,vec3(2.4,1.1,1.35)))+.25*cos(position.z*3.2-position.x);
     float crown=clamp(.47*smoothstep(3.9,8.7,position.y)+.38*cluster+.15*normal.y,.0,1.);
     vec3 foliage=mix(vec3(.61,.77,1.09),vec3(1.47,1.32,.83),crown);
     albedo*=mix(vec3(1.),foliage,green);
     wp.x+=.069*sin(wp.z*1.3+time*1.35+wp.y)*smoothstep(3.,6.,wp.y);
    #endif
    #ifdef MARKET_CROWD
     float shift=sin(time*1.87+floor(position.z*.25)*3.);
     wp.x+=shift*.019*smoothstep(.46,1.6,position.y);
     wp.y+=sin(time*2.33+position.x*.51)*.007*smoothstep(.82,1.7,position.y);
    #endif
    wn=normal;
    gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
   }`,
  fragmentShader:noise+`
   ${detail?surfaceFragment+surfaceLighting+wetLight:skyLighting}
   ${areaLighting}
   ${parked?motorFragment:''}
   ${print?panelFragment:fixtures?marketFragment:''}
   ${kind==='road'?roadMoisture+streetReflections:''}
   uniform vec3 mist;
   uniform sampler2D atlas;
   uniform vec4 beam,flash;
   uniform float airborne, night, rain, streetLook, wetness, fogLevel, lampLevel, cloudCover;
   varying vec2 tc;
   varying vec3 wp,wn,albedo;
   varying vec4 params;
   void main(){
    vec4 sampleColor=vec4(albedo,1.);
    #ifdef SURFACE_MAP
     sampleColor*=texture2D(atlas,tc);
    #endif
    #ifdef SHADOW_SURFACE
     gl_FragColor=vec4(vec3(.003,.002,.01),sampleColor.a*(.84-.17*sunFilter.w));
     return;
    #endif
    vec3 n=normalize(wn);
    #ifdef LEAF_SURFACE
     float leaf=smoothstep(.0015,.022,albedo.g-max(albedo.r,albedo.b));
     if(!gl_FrontFacing&&leaf>.0)n=-n;
    #endif
    vec3 eye=cameraPosition-wp;
    float d=length(eye);
    vec3 v=eye/d;
    float side=abs(wp.x);
    float height=wp.y;
    float street=streetLook*night;
    #ifdef DETAIL_SURFACE
     int layer=${fixtures?'marketLayer(vLayer)':'vLayer'};
     ${parked?`float metal=0.;
     Finish finishInfo=Finish(.4,0.,.5,0.,1.-smoothstep(13.,23.,d));
     vec3 lensGlow=vec3(0.);
     motorFinish(sampleColor.rgb,finishInfo.rough,metal,lensGlow,n,wp,
                 surfaceDetail*(1.-smoothstep(8.,16.,d)));
     if(metal>.6)layer=MAT_METAL;
     else if(metal>.1)layer=MAT_GLASS;`:
     `${fixtures?`if(vPart==PART_CABINET&&side<4.18){
       vec2 edge=min(vLocal,1.-vLocal)*vec2(1.08,.48);
       if(min(edge.x,edge.y)>.039){
         layer=MAT_WOOD;
         sampleColor.rgb=vec3(.32,.129,.046)*(.71+.35*albedo.r);
       }
     }`:''}
     int mapIndex=materialMap(layer);
     ${fixtures?'if(vPart==PART_BARK)mapIndex=layer;':''}
     Finish finishInfo=applyMappedSurface(layer,mapIndex,wp,d,sampleColor.rgb,n);`}
     ${fixtures?`vec3 sheen;
     dressMarket(finishInfo,sampleColor.rgb,n,wp,v,d,sheen);`:''}
     #ifdef ROAD_SURFACE
      float pools=roadPools(wp.xz,wetness,finishInfo.height);
      float film=.09+.91*wetness;
      dampen(finishInfo,mix(film*pools,.27+.49*pools+.31*wetness,street),sampleColor.rgb);
     #else
      float outdoors=wp.z< -168.?1.:1.-smoothstep(5.8,6.18,side);
      float exposed=layer==MAT_ROOF?1.:outdoors;
      float moisture=wetness*exposed*max(n.y,0.)*.74;
      // Thin films on the pavement and just inside the arcade threshold.
      // Merchandise, tabletops and deeper indoor floors stay dry.
      if(wn.y>.96&&height<.23&&(layer==MAT_TILE||layer==MAT_CONCRETE)){
        float threshold=wp.z< -168.?1.:1.-smoothstep(7.38,8.65,side);
        moisture=max(moisture,threshold*(.27+.23*finishInfo.height+.25*wetness)*street);
      }
      dampen(finishInfo,moisture,sampleColor.rgb);
      if(layer==MAT_STUCCO||layer==MAT_BRICK){
       float dampBase=1.-smoothstep(.18,1.1,height);
       float dirt=noise(vec2((wp.x+wp.z)*1.8,height*.52));
       sampleColor.rgb*=1.-finishInfo.amount*(dampBase*.23+.09)*dirt;
      }
     #endif
     ${inspectSurface}
    #endif
    float above=smoothstep(3.,8.,height);
    float visibility=keyVisibility(wp,wn);
    float direct=max(0.,dot(n,keyDirection))*visibility;
    float shelter=smoothstep(6.6,8.2,side)*(1.-smoothstep(3.,4.3,height))*step(-168.,wp.z);
    vec3 ambient=vec3(.077,.099,.202)+skyDiffuse(n)*(.43-.28*shelter);
    ambient=mix(ambient,ambient*vec3(.61,1.17,1.02)+vec3(.0,.025,.018),street);
    vec3 light=(ambient+keyTint*(.53+.34*(1.-night))*direct)*(1.0-.28*above);
    light+=vec3(.34,.335,.325)*(1.-night)*(1.-.32*cloudCover);
    float window=exp(-abs(height-1.9)*.5)*smoothstep(1.,7.4,side);
    light+=vec3(.91,.61,.43)*window*(.15+.85*lampLevel)*(.72+.22*cos(wp.z*1.28));
    if(d<18.)light+=nearbyLight(wp,n,true)*(1.-smoothstep(10.,18.,d));
    vec3 dl=vec3(sign(wp.x)*2.5-wp.x,3.6-height,mod(4.-wp.z,9.)-4.5);
    vec3 lampDir=normalize(dl);
    float local=max(.0,dot(lampDir,n));
    float falloff=lampLevel/(1.+.54*dot(dl,dl));
    light+=vec3(3.45,1.53,.59)*falloff*(.3+.7*local)*(1.-.73*shelter);
    vec3 col=sampleColor.rgb*light;
    #ifdef LEAF_SURFACE
     float through=clamp(dot(-n,keyDirection),0.,1.);
     col+=leaf*sampleColor.rgb*(vec3(.115,.156,.059)+keyTint*through*.44*visibility);
    #endif
    #ifdef DETAIL_SURFACE
     #ifndef ROAD_SURFACE
      if(finishInfo.wet>.02&&height<.23&&wn.y>.96&&street>0.){
        for(int j=0;j<2;j++){
          float band=wetStreak(wp,lampPos[j].xyz,finishInfo.height-.5,.17);
          col+=lampRGB[j]*band*finishInfo.wet*.125*street;
        }
      }
     #endif
     float glint=surfaceSpec(finishInfo,n,v,lampDir,layer);
     col+=vec3(2.1,1.21,.70)*glint*falloff;
     col+=keyTint*.67*visibility*surfaceSpec(finishInfo,n,v,keyDirection,layer);
     // Resolve the actual moving pool of light on scuffed steel, glazed
     // dishes and wet surfaces with the same two lights as the actors.
     if(d<12.&&surfaceDetail>.5&&finishInfo.rough<.69&&shelter<.96){
       for(int i=0;i<2;i++){
         vec3 ray=lampPos[i].xyz-wp;
         float r2=max(dot(ray,ray),.001);
         float fade=max(0.,1.-r2*lampPos[i].w);
         float gloss=surfaceSpec(finishInfo,n,v,ray*inversesqrt(r2),layer);
         col+=lampRGB[i]*gloss*(.6*fade*fade/(.65+r2))*(1.-smoothstep(7.,12.,d));
       }
     }
     col+=skySpecular(finishInfo,layer,n,v,sampleColor.rgb,0.)*(1.-.7*shelter);
    #endif
    vec3 radiance=params.rgb*lampLevel;
    #ifdef SURFACE_MAP
     radiance*=sampleColor.rgb;
     // Saturated neon benefits from more headroom than white lettering.
     float chroma=max(max(radiance.r,radiance.g),radiance.b)-min(min(radiance.r,radiance.g),radiance.b);
     radiance*=1.+.46*night*smoothstep(.08,.65,chroma);
    #endif
    // Keep printed strokes and logos intact. The new thin neon tubes have
    // their own emissive finish in the opaque facade batch.
    ${detail&&!texture&&!fixtures&&!parked&&kind==='solid'?'radiance*=1.+street*1.63;':''}
    col+=radiance*(1.25+night*.68);
    ${print?'col=lightbox(col,radiance,n,v,tc,wp,d,night);':fixtures?'col+=sheen;':''}
    float rim=pow(1.-min(1.,abs(dot(n,v))),3.);
    col+=vec3(.12,.17,.27)*params.a*rim;
    #ifdef PANE_SURFACE
     float id=hash(floor(vec2(wp.z*.52+wp.x*.22,wp.y*.309)));
     // Parallax through the glazing. Project the view onto a blind
     // behind the window. The glass highlights stay at the actual facade.
     vec3 behind=wp-v*(.22/max(.32,abs(dot(v,n))));
     float across=abs(n.x)>.6?behind.z:behind.x;
     float fold=across*15.+id*5.;
     float curtain=.61+(.18*cos(fold)+.09*cos(2.*fold+.45))*(1.-smoothstep(18.,46.,d));
     float blind=sin(behind.y*39.+id*6.);
     curtain*=1.-step(.52,id)*.25*smoothstep(.38,.78,blind)*(1.-smoothstep(10.,24.,d));
     if(wp.z< -199.){
       // Align a single value to each room in the seven-storey end facade.
       float unit=wp.x<0.?(wp.x+10.69)/2.22:(wp.x-2.87)/2.25+7.;
       vec2 room=floor(vec2(unit+.5,(wp.y-.59)/3.04));
       float pick=hash(room+vec2(15.,4.));
       vec3 tone=mix(vec3(1.46,.81,.35),vec3(.48,.69,.94),step(.74,hash(room+9.)));
       float power=mix(.035,.47+pick*.49,smoothstep(.46,.57,pick));
       col+=tone*power*curtain*lampLevel;
     }else col+=smoothstep(4.,6.,wp.y)*step(.76,id)*curtain*lampLevel*vec3(1.46,.81,.35);
     col+=vec3(.08,.14,.27)*rim;
    #endif
    #ifdef GLASS_SURFACE
     vec3 reflected=reflect(-v,n);
     float fresnel=.046+.72*rim;
     vec3 sceneLight=skyDiffuse(reflected);
     if(d<17.)sceneLight=mix(skyRadiance(reflected,.24),sceneLight,smoothstep(9.,17.,d));
     col=mix(col,sceneLight+vec3(.041,.066,.114),fresnel);
     sampleColor.a=.14+.18*rim;
    #endif
    #ifdef ROAD_SURFACE
     float patches=noise(wp.xz*vec2(.8,.35));
     col*=vec3(.77,.82,.93)*(.72+.46*patches)*(1.-wetness*.19);
     col+=vec3(.066,.072,.093)*(1.+wetness*.85)*rim;
     if(street>0.&&side<(wp.z< -168.?6.38:4.24)){
       col=mix(col,col*vec3(.58,.87,.91),street);
       col+=street*wireReflections(wp,finishInfo.height,finishInfo.rough,finishInfo.wet);
     }
    #endif
    vec2 axis=beam.zw;
    vec2 rel=wp.xz-beam.xy;
    float dist=dot(axis,rel);
    float lateral=abs(dot(vec2(axis.y,-axis.x),rel));
    float cone=(1.-smoothstep(.4,1.,lateral/(.61+.29*max(0.,dist)))) * smoothstep(.2,2.,dist)*(1.-smoothstep(5.,20.,dist));
    col+=sampleColor.rgb*vec3(2.35,2.29,2.17)*cone*(1.-smoothstep(1.,3.,height));
    col+=vec3(1.,.44,.13)*flash.w*sampleColor.rgb/(.36+dot(wp-flash.xyz,wp-flash.xyz));
    float fog=heightFog(height,(mix(.00038809,.00054,rain)+.0023*fogLevel)*d*d,airborne);
    float roof=smoothstep(3.,14.,height)*(1.-fogLevel);
    vec3 air=mix(mist,vec3(.018,.09,.114),.78*street*(1.-fogLevel));
    col=mix(col,mix(air,mist,roof*.61),fog);
    gl_FragColor=vec4(col,sampleColor.a);
   }`
 })
}
async function unpack(scene){
 const tag=document.getElementById('asset')
 const str=tag.textContent
 tag.remove()
 const raw=unpackBytes(str)
 const size=new DataView(raw.buffer,raw.byteOffset,raw.byteLength).getUint32(0,true)
 const meta=JSON.parse(new TextDecoder().decode(raw.subarray(4,4+size)))
 const read=(Type,[offset,len])=>new Type(raw.buffer,raw.byteOffset+4+size+offset,len/Type.BYTES_PER_ELEMENT)
 const compact=matchMedia('(pointer: coarse)').matches || (navigator.deviceMemory||8)<=4
 const sizePx=compact?128:256
 const maps=surfaceUniforms(sizePx,readStreetScans(sizePx))
 const details=prepareDetails(compact)
 const textures=await Promise.all(meta.textures.map(async ref=>{
   const bitmap=await createImageBitmap(new Blob([read(Uint8Array,ref)]))
   const tex=new T.Texture(bitmap)
   tex.flipY=false
   tex.colorSpace=T.SRGBColorSpace
   tex.wrapS=tex.wrapT=T.RepeatWrapping
   tex.anisotropy=4
   tex.needsUpdate=true
   return tex
 }))
 Object.assign(uniforms,await maps,{surfaceDetail:materialDetail})
 await details
 if(typeof CHECK_GAME!=='undefined'&&CHECK_GAME)uniforms.surfaceDebug={value:0}
 const bikePaints=[]
 const chunks=makeStreetChunks(scene,meta.chunks,read,textures,meta.bikes,bikePaints)
 const signGlows=[]
 chunks.push(...makeFronts(scene,chunks,meta.shops,cityMaterial(null,'solid',false,true,false),signGlows))
 scene.add(arcadePath())
 return {chunks,compact,signGlows,bikePaints,stalls:meta.stalls,doors:meta.doors,staff:meta.staff,shops:meta.shops,bikes:meta.bikes}
}

export function makeStreetChunks(scene,records,read,textures,bikes=[],bikePaints=[]){
 const materials=new Map()
 return records.map(chunk=>{
   const {attrs,origin,unit,texture,kind}=chunk
   const geo=new T.BufferGeometry()
   const points=read(Int16Array,attrs[0])
   const positions=new Float32Array(points.length)
   for(let j=0;j<points.length;j++)positions[j]=origin[j%3]+points[j]*unit[j%3]
   geo.setAttribute('position',new T.BufferAttribute(positions,3))
   geo.setAttribute('normal',new T.BufferAttribute(read(Int8Array,attrs[1]),3,true))
   geo.setAttribute('pigment',new T.BufferAttribute(read(Uint8Array,attrs[2]),3,true))
   geo.setAttribute('finish',new T.BufferAttribute(read(Uint8Array,attrs[3]),4,true))
   geo.setIndex(new T.BufferAttribute(read(points.length<196608?Uint16Array:Uint32Array,attrs[4]),1))
   if(attrs[5])geo.setAttribute('uv',new T.BufferAttribute(read(Float32Array,attrs[5]),2))
   const {normal,pigment,finish}=geo.attributes
   const parked=kind==='solid'&&chunk.bike>=0&&!!bikes[chunk.bike]
   if(parked)bikePaints[chunk.bike]=parkedBike(geo,bikes[chunk.bike])
   const fixtures=kind==='solid'&&texture<0&&chunk.bike<0&&!chunk.crowd
   const parts=fixtures?new Uint8Array(positions.length/3):null
   const layers=streetLayers(chunk,positions,normal.array,pigment.array,finish.array,geo.index.array,parts)
   if(parts)geo.setAttribute('marketId',new T.BufferAttribute(parts,1))
   if(kind==='solid'&&texture>=0&&!layers)
     geo.setAttribute('panelSize',new T.BufferAttribute(panelDimensions(positions,texture),2))
   if(layers)geo.setAttribute('surfaceId',new T.BufferAttribute(layers,1))
   geo.computeBoundingBox()
   geo.computeBoundingSphere()
   const key=texture+'-'+kind+'-'+chunk.crowd+'-'+!!layers+'-'+fixtures+'-'+parked
   if(!materials.has(key))materials.set(key,cityMaterial(textures[texture],kind,chunk.crowd,!!layers,fixtures,parked))
   const mesh=new T.Mesh(geo,materials.get(key))
   if(kind==='shadow')mesh.renderOrder=-1
   mesh.matrixAutoUpdate=false
   scene.add(mesh)
   return {...chunk,mesh,box:geo.boundingBox}
 })
}

// A shared horizon colour for built-in fog, custom city shaders and the sea.
// All colour interpolation is in linear space.
const horizon=new T.Color(0xadd7ef),midnight=new T.Color(0x4b4d6b)
const sunset=new T.Color(0xf7a16f),heavy=new T.Color(0x394260),cloudGrey=new T.Color(0xb0bcc9)
const fogDay=new T.Color(0xc3cbd1),fogNight=new T.Color(0x626f87),blend=new T.Color()
export function setSkyUniforms(s){
 uniforms.night.value=s.night
 uniforms.lampLevel.value=s.lamps
 uniforms.warmth.value=s.warm
 uniforms.cloudCover.value=s.clouds
 uniforms.fogLevel.value=s.fog
 uniforms.rain.value=s.rain
 uniforms.wetness.value=s.wet
 uniforms.sunDir.value.set(s.sunX,s.sunY,s.sunZ)
 uniforms.keyDirection.value.set(s.keyX,s.keyY,s.keyZ).normalize()
 haze.copy(horizon).lerp(midnight,s.night).lerp(sunset,s.warm*.74)
   .lerp(blend.copy(cloudGrey).lerp(heavy,s.night),s.clouds*.82)
   .lerp(blend.copy(fogDay).lerp(fogNight,s.night),s.fog)
}
export function makeSky(scene){
 const sky=new T.Mesh(new T.SphereGeometry(154,40,20),new T.ShaderMaterial({
   side:T.BackSide,depthWrite:false,uniforms,
   vertexShader:`varying vec3 dir;
    void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:noise+`
    varying vec3 dir;
    uniform vec3 mist,sunDir;
    uniform float time,night,cloudCover,warmth,fogLevel;
    void main(){
     vec3 d=normalize(dir);
     float h=max(0.,d.y);
     vec2 uv=d.xz/(h+.12)+vec2(time*.002,time*.0006);
     float cloud=noise(uv*2.)*.55+noise(uv*5.)*.3+noise(uv*13.)*.15;
     float veil=smoothstep(.73-.55*cloudCover,.92-.49*cloudCover,cloud);
     vec3 zenith=mix(vec3(.093,.33,.71),vec3(.008,.018,.078),night);
     zenith=mix(zenith,vec3(.14,.115,.22),.68*warmth);
     vec3 col=mix(mist,zenith,1.-exp(-3.5*h));
     float sun=length(d-sunDir),moon=length(d+sunDir);
     float above=smoothstep(-.025,.035,d.y);
     vec3 solar=mix(vec3(1.,.94,.8),vec3(1.,.47,.16),warmth);
     col+=above*solar*(.037/(.035+sun)+4.*(1.-smoothstep(.021,.024,sun)))*smoothstep(-.10,.03,sunDir.y);
     col+=above*vec3(.69,.81,1.)*(.009/(.055+moon)+1.9*(1.-smoothstep(.023,.026,moon)))*smoothstep(-.10,.03,-sunDir.y);
     vec3 cloudTint=mix(vec3(.82,.85,.89),vec3(.077,.067,.144),night);
     cloudTint=mix(cloudTint,vec3(.94,.45,.25),warmth*(1.-smoothstep(.0,1.48,sun)));
     col=mix(col,cloudTint*(.52+.57*cloud-.36*cloudCover),veil*smoothstep(.01,.25,h));
     col=mix(col,mist,1.-(1.-.91*fogLevel)*smoothstep(-.022,.04,d.y));
     gl_FragColor=vec4(col,1.);
    }`
 }))
 sky.renderOrder=-8
 scene.add(sky)
 return sky
}

export function wetRoad(scene,type){
 const water=new Reflector(new T.PlaneGeometry(12.74,270.8),{
  textureWidth:576,textureHeight:324,multisample:0,clipBias:.001,
  shader:{uniforms:Reflector.ReflectorShader.uniforms,
   vertexShader:`uniform mat4 textureMatrix; varying vec4 tc; varying vec3 wp;
    void main(){
      tc=textureMatrix*vec4(position,1.);
      wp=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
   fragmentShader:noise+`
    ${roadMoisture}
    uniform highp sampler2DArray surfaceColor;
    uniform sampler2D tDiffuse;
    uniform float rain, time, streetLook, night, wetness;
    varying vec4 tc;
    varying vec3 wp;
    float rippleLayer(vec2 p, float t){
     vec2 cell=floor(p);
     vec2 f=fract(p)-.5;
     float h=hash(cell);
     float ph=fract(t+h);
     float r=length(f);
     float ring=sin((r-ph*.48)*44.)*exp(-r*6.5)*(1.-ph);
     return ring*(1.-smoothstep(.06,.48,r));
    }
    void main(){
     float grit=hash(floor(wp.xz*109.));
     float focus=streetLook*night;
     float layer=float(${SCAN.asphalt});
     float h=texture(surfaceColor,vec3(wp.xz/${SURFACES[MAT.asphalt][1]},layer)).a;
     float water=roadPools(wp.xz,wetness,h);
     vec2 uv=tc.xy/tc.w;
     float distortion=.012+.062*(1.-water);
     distortion=mix(distortion,.008+.024*(1.-water)+.032*abs(h-.5),focus);
     uv+=vec2(noise(wp.xz*41.)-.5,grit-.5)*vec2(.23,1.)*distortion;
     float rip=0.;
     if(rain>.01){
      float r1=rippleLayer(wp.xz*1.85,time*1.35);
      float r2=rippleLayer(wp.xz*2.75+vec2(3.7,1.9),time*1.6+0.42);
      rip=(r1+r2*.7)*rain;
      uv+=vec2(rip*.016,rip*.012);
     }
     vec3 c=vec3(0.);
     for(int i=-3;i<=3;i++){
       float f=float(i);
       vec2 tap=vec2(.038*sin(2.*f+grit),.15*f)*distortion;
       tap.y+=focus*f*(.009+.009*water+.004*grit);
       vec3 sampleLight=texture2D(tDiffuse,clamp(uv+tap,.001,.999)).rgb;
       float peak=max(max(sampleLight.r,sampleLight.g),sampleLight.b);
       c+=sampleLight*(1.+focus*.56*smoothstep(.31,1.32,peak));
     }
     float fresnel=1.-abs(normalize(cameraPosition-wp).y);
     float shine=(.08+.32*fresnel*fresnel)*(.38+water*.79)*(.72+.43*grit)*(1.+wetness*.38);
     vec3 refl=min(c/7.,vec3(4.))+vec3(.55,.68,.92)*max(0.,rip)*.16;
     shine+=focus*(.052+.116*fresnel)*(.52+.48*water);
     float curb=wp.z< -168.?6.37:4.20;
     shine*=max(night,smoothstep(.005,.33,wetness));
     gl_FragColor=vec4(refl,min(.92,shine)*(1.-smoothstep(curb-.07,curb,abs(wp.x))));
    }`
  }
 })
 // Reflector defaults to half float. Match the scene target before the first GPU allocation.
 water.getRenderTarget().texture.type=type
 // Reflector clones its inputs. Bind live weather and the shared array afterwards.
 Object.assign(water.material.uniforms,{wetness:uniforms.wetness,rain:uniforms.rain,time:uniforms.time,night:uniforms.night,streetLook:uniforms.streetLook,surfaceColor:uniforms.surfaceColor})
 water.position.set(0,.004,-69.5)
 water.rotation.x=-Math.PI/2
 water.material.transparent=true
 water.material.depthWrite=false
 water.renderOrder=-.5
 scene.add(water)
 return water
}
// Physical buffers change only with the display. Quality and DRS select
// a subrectangle of that allocation, including when returning from air.
const ratios=[.72,.80,.90,1]
export function displaySize(w,h,dpr,mobile){
 const ratio=Math.min(mobile?1.5:2,dpr||1,Math.sqrt(1296000/(w*h)))
 return [Math.max(1,Math.floor(w*ratio)),Math.max(1,Math.floor(h*ratio))]
}
export function film(renderer,camera,mobile){
 const frameArea=new T.Vector4(1,1,1,1)
 const grade=createFilmGrade()
 const hdr=renderer.extensions.has('EXT_color_buffer_float')
 const target=new T.WebGLRenderTarget(1,1,{type:hdr?T.HalfFloatType:T.UnsignedByteType,
   samples:mobile?0:2,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
 const depth=new T.DepthTexture(1,1)
 target.depthTexture=depth
 // Current centred perspective, including the live zoom and portrait aspect.
 const projectionInfo=new T.Vector4()
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  uniforms:{frameArea:{value:frameArea},projectionInfo:{value:projectionInfo},frame:{value:target.texture},zMap:{value:depth},dof:{value:0},grain:{value:0},...uniforms,...grade.uniforms},
  vertexShader:`varying vec2 tc; void main(){tc=uv; gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:noise+`
   ${grade.header}
   uniform sampler2D frame,zMap;
   uniform float night,rain,dof,time,grain,surfaceDetail,streetLook,lampLevel;
   // xy = UV scale, zw = live texels. UVs used for projection stay local.
   uniform vec4 projectionInfo,frameArea;
   vec2 liveUV(vec2 uv){
     // Allow a small rounding margin at the last bilinear footprint.
     vec2 halfPixel=min(vec2(.5),.501/frameArea.zw);
     return clamp(uv,halfPixel,1.-halfPixel);
   }
   vec3 colorAt(vec2 uv){
     return textureLod(frame,liveUV(uv)*frameArea.xy,0.).rgb;
   }
   vec3 glowAt(vec2 uv,int level){
     // Mip generation covers the entire allocation. Skip the partly
     // written cell and one filter footprint on each cropped axis.
     if(min(frameArea.z,frameArea.w)<float(3<<level))return colorAt(uv);
     vec2 size=vec2(textureSize(frame,level));
     vec2 end=floor(frameArea.xy*size)-.5-(1.-step(vec2(1.),frameArea.xy));
     return textureLod(frame,clamp(uv*frameArea.xy,.5/size,end/size),float(level)).rgb;
   }
   float peak(vec3 c){return max(c.r,max(c.g,c.b));}
   vec3 spill(vec3 c,float threshold){
     float p=peak(c);
     return c*(smoothstep(threshold*.68,threshold*1.32,p)/(1.+.65*p));
   }
   vec3 eyePosition(vec2 uv){
     uv=liveUV(uv);
     float d=textureLod(zMap,uv*frameArea.xy,0.).r;
     float z=projectionInfo.w/(2.*d-1.+projectionInfo.z);
     return vec3((2.*uv-1.)*projectionInfo.xy*z,-z);
   }
   float contact(vec2 uv,out float viewZ){
     vec2 pixel=1./frameArea.zw;
     uv=(floor(uv/pixel)+.5)*pixel;
     vec3 p=eyePosition(uv);
     viewZ=-p.z;
     if(viewZ>30.)return 1.;
     vec2 side=1.-2.*step(1.-pixel,uv);
     vec3 dx=(eyePosition(uv+vec2(side.x*pixel.x,0.))-p)*side.x;
     vec3 dy=(eyePosition(uv+vec2(0.,side.y*pixel.y))-p)*side.y;
     int taps=surfaceDetail>.5?14:7;
     vec3 n=cross(dx,dy);
     n/=max(length(n),1.e-15);
     vec2 res=frameArea.zw;
     float occ=0.;
     float angle=hash(floor(gl_FragCoord.xy))*.64;
     vec2 dir=vec2(cos(angle),sin(angle));
     float radius=.306*res.y/(viewZ*projectionInfo.y);
     for(int i=1;i<=taps;i++){
       dir=mat2(-.737,-.675,.675,-.737)*dir;
       float s=float(i)/float(taps);
       vec2 offset=dir*(1.6+s*s*radius)/res;
       vec3 v=eyePosition(uv+round(offset/pixel)*pixel)-p;
       float r=length(v);
       occ+=max(0.,(dot(n,v)-.004)/max(.001,r)-.12)*(1.-smoothstep(.08,.67,r));
     }
     return clamp(1.-occ*(2.59/float(taps)),.36,1.);
   }
   varying vec2 tc;
   void main(){
    vec3 center=colorAt(tc),col=center;
    vec3 closeGlow=glowAt(tc,2);
    vec3 midGlow=glowAt(tc,4);
    vec3 wideGlow=glowAt(tc,6);
    float viewZ,source=peak(col);
    float ao=contact(tc,viewZ);
    // Reuse the finest halo mip behind the subject. Keep depth edges and lit lettering sharp.
    if(dof>0.){
      float blur=dof*smoothstep(8.,36.,viewZ);
      blur*=1.-smoothstep(.04,.22,fwidth(viewZ)/viewZ);
      blur*=1.-smoothstep(.36,.86,max(source,peak(closeGlow)));
      col=mix(col,closeGlow,blur);
    }
    float market=streetLook*night;
    float threshold=(1.16-.16*night-.14*rain-.16*market)*${hdr?'1.':'.90'};
    vec3 bloom=spill(closeGlow,.74*threshold)*.38+spill(midGlow,.55*threshold)*.42+spill(wideGlow,.43*threshold)*.20;
    bloom*=.14+.22*night+.11*rain+.24*market;
    // Let saturated signs bleed further without lifting neutral lettering.
    float chroma=peak(midGlow)-min(midGlow.r,min(midGlow.g,midGlow.b));
    bloom+=market*smoothstep(.07,.51,chroma)*.24*spill(midGlow,.27);
    // Compact lamp edges only. Leave flat lights and lettering cores alone.
    if(laneGrade.y>0.&&lampLevel>0.){
      float edge=smoothstep(.08,.5,peak(closeGlow)-peak(midGlow));
      float halo=edge*smoothstep(.6,2.,viewZ)*(1.-smoothstep(.14,.85,source));
      bloom+=spill(closeGlow,.54*threshold)*halo*lampLevel*(.135+.065*rain+.10*fogLevel);
    }
    ${grade.compose}
    // Roll off bright cores and cap the light added to dark strokes without shifting hue.
    col=col*ao+bloom/(1.+1.6*source+peak(bloom)/(.065+.24*source+.07*market));
    col*=.92-.44*dot(tc-.5,tc-.5);
    // Warm dusk, indigo night, cooler rain. Keep the filmic shoulder below display white.
    float wet=night*rain;
    vec3 light=mix(vec3(1.075,1.,.91),vec3(1.015,1.,1.035),night);
    light=mix(light,vec3(.965,1.025,1.075),wet);
    vec3 black=mix(vec3(.0038,.0027,.0023),vec3(.0022,.0028,.0046),night);
    black=mix(black,vec3(.0021,.0039,.0049),wet);
    // Split the night palette by exposure before the filmic shoulder.
    // Cool shadows, warm highlights, protect saturated pink and cyan tubes.
    float level=dot(col,vec3(.2126,.7152,.0722));
    float deep=1.-smoothstep(.045,.38,level);
    float warm=smoothstep(.18,.98,level)*(1.-smoothstep(.22,.94,peak(col)-level));
    light*=vec3(1.)+market*(deep*vec3(-.27,.132,.046)+warm*vec3(.18,.012,-.15));
    black+=market*vec3(-.0008,.0026,.0011);
    col=max(col*light,vec3(0.));
    col=laneTone(col);
    float luma=dot(col,vec3(.2126,.7152,.0722));
    col=mix(vec3(luma),col,.94+.025*night-.045*wet+.092*market);
    col+=black*(1.-smoothstep(0.,.24,luma));
    gl_FragColor=vec4(clamp(col,0.,1.),1.);
    #include <colorspace_fragment>
    if(grain>0.){
      float dust=hash(gl_FragCoord.xy+mod(floor(time*18.),251.))-.5;
      gl_FragColor.rgb+=dust*grain*(.32+2.72*luma*(1.-luma));
    }
    ${grade.presentation}
   }`,depthTest:false,depthWrite:false
 }))
 quad.frustumCulled=false
 const cam=new T.Camera()
 return {target,grade,region(quality,scale,stats){
   const ratio=quality===0?ratios[scale]:quality===1?1:.72
   const w=Math.ceil(target.width*ratio),h=Math.ceil(target.height*ratio)
   target.viewport.set(0,0,w,h)
   target.scissor.copy(target.viewport)
   target.scissorTest=w<target.width||h<target.height
   frameArea.set(w/target.width,h/target.height,w,h)
   stats.renderPixels=w*h
   stats.bufferPixels=target.width*target.height
   stats.renderScale=ratio
   stats.automatic=quality===0
 },show(dof,grain){
   const p=camera.projectionMatrix.elements
   projectionInfo.set(1/p[0],1/p[5],p[10],p[14])
   quad.material.uniforms.dof.value=dof
   quad.material.uniforms.grain.value=grain
   renderer.setRenderTarget(null)
   renderer.render(quad,cam)
 }}
}

export async function buildCity(canvas){
 const scene=new MarketScene(), camera=new T.PerspectiveCamera(61,1,.038,220)
 let renderer,compatibilityFallback=false
 try{renderer=new T.WebGLRenderer({canvas,powerPreference:'high-performance',alpha:false})}
 catch(err){
  // Some integrated/older browsers reject the high-performance context. A
  // low-power retry keeps the offline build usable before surfacing a hard
  // WebGL failure to the loading screen.
  compatibilityFallback=true
  renderer=new T.WebGLRenderer({canvas,powerPreference:'low-power',alpha:false})
 }
 scene.fog=new T.FogExp2(haze,.0197)
 const city=await unpack(scene)
 const mobile=compactDisplay(city)
 const post=film(renderer,camera,mobile)
 const sky=makeSky(scene), water=wetRoad(scene,post.target.texture.type)
 const lighting=makeLighting(scene,renderer,uniforms,city,city.compact)
 const removed=new Set()
 let scale=3,quality=0
 const street=streetWindows(city.chunks,removed)
 let candidates=city.chunks
 const budget=frameBudget(city.compact)
 const performanceStats={frames:0,drawCalls:0,triangles:0,points:0,lines:0,budget:budget.stats}
 const ownStatic=new Set([sky,water,...lighting.objects])
 const chunkSet=new Set(city.chunks.map(c=>c.mesh))
 const origReflect=water.onBeforeRender.bind(water)
 let reflReady=false, reflDirty=true, reflSkips=0, reflLastTime=0, curTime=0
 let lastAspect=0, lastFov=0
 const lastCamPos=new T.Vector3(), curCamPos=new T.Vector3()
 const lastCamQuat=new T.Quaternion(), curCamQuat=new T.Quaternion()
 const tmpVec=new T.Vector3(), tmpBox=new T.Box3(), tmpInv=new T.Matrix4()
 let shadows
 const hiddenObjs=[]
 const entityMeta=new WeakMap()

 function maxAxisScale(m){
  const e=m.elements
  const sx=e[0]*e[0]+e[1]*e[1]+e[2]*e[2]
  const sy=e[4]*e[4]+e[5]*e[5]+e[6]*e[6]
  const sz=e[8]*e[8]+e[9]*e[9]+e[10]*e[10]
  return Math.sqrt(Math.max(sx,sy,sz))||1
 }
 function hasBrightMaterial(mat){
  if(!mat)return false
  if(Array.isArray(mat)){
    for(let i=0;i<mat.length;i++)if(hasBrightMaterial(mat[i]))return true
    return false
  }
  if(mat.emissive&&(mat.emissiveIntensity===undefined||mat.emissiveIntensity>0)){
    const e=mat.emissive
    if(e.r+e.g+e.b>.25)return true
  }
  if(mat.isMeshBasicMaterial&&mat.color){
    const c=mat.color
    if(c.r+c.g+c.b>1.6)return true
  }
  return false
 }
 function isContainerGroup(obj){
  if(obj.isMesh||obj.isPoints||obj.isLine||obj.isSprite||obj.isBone||obj.isLight)return false
  const ch=obj.children, n=ch.length
  if(n===0)return false
  let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity
  let farFromOrigin=false
  const limit=Math.min(n,32)
  for(let i=0;i<limit;i++){
    const c=ch[i]
    if(c.isBone||c.isSkinnedMesh)return false
    const p=c.position
    let px=p.x,py=p.y,pz=p.z
    if(px===0&&py===0&&pz===0&&c.isMesh&&c.geometry){
      if(!c.geometry.boundingSphere)c.geometry.computeBoundingSphere()
      const bs=c.geometry.boundingSphere
      if(bs){px=bs.center.x;py=bs.center.y;pz=bs.center.z}
    }
    if(px*px+py*py+pz*pz>36)farFromOrigin=true
    if(px<minX)minX=px;if(py<minY)minY=py;if(pz<minZ)minZ=pz
    if(px>maxX)maxX=px;if(py>maxY)maxY=py;if(pz>maxZ)maxZ=pz
  }
  const dx=maxX-minX,dy=maxY-minY,dz=maxZ-minZ
  if(n>1&&dx*dx+dy*dy+dz*dz>64)return true
  const op=obj.position
  return op.x*op.x+op.y*op.y+op.z*op.z<1e-4&&farFromOrigin
 }
 function inspectNode(obj,depth){
  if(depth<2&&isContainerGroup(obj))return {isContainer:true,childCount:obj.children.length}
  const rootScale=maxAxisScale(obj.matrixWorld)
  const single=obj.children.length===0
  if(!single){
    if(Math.abs(obj.matrixWorld.determinant())<1e-10)return null
    tmpInv.copy(obj.matrixWorld).invert()
  }
  tmpBox.makeEmpty()
  let meshCount=0, hasSkinned=false, hasEmissive=false, isParticle=false, visited=0
  const stack=[obj]
  while(stack.length&&visited<64){
    const node=stack.pop()
    visited++
    if(node.isBone||node.isSkinnedMesh)hasSkinned=true
    if(node.isPoints||node.isLine||node.isLineSegments)isParticle=true
    if(node.isMesh||node.isPoints||node.isLine||node.isLineSegments){
      meshCount++
      if(!hasEmissive&&hasBrightMaterial(node.material))hasEmissive=true
      const g=node.geometry
      if(g){
        if(!g.boundingSphere)g.computeBoundingSphere()
        const bs=g.boundingSphere
        if(bs&&Number.isFinite(bs.radius)){
          if(single){
            tmpVec.copy(bs.center)
            const r=bs.radius
            tmpBox.min.set(tmpVec.x-r,tmpVec.y-r,tmpVec.z-r)
            tmpBox.max.set(tmpVec.x+r,tmpVec.y+r,tmpVec.z+r)
          }else{
            tmpVec.copy(bs.center).applyMatrix4(node.matrixWorld).applyMatrix4(tmpInv)
            const r=bs.radius*(maxAxisScale(node.matrixWorld)/rootScale)
            tmpBox.min.x=Math.min(tmpBox.min.x,tmpVec.x-r)
            tmpBox.min.y=Math.min(tmpBox.min.y,tmpVec.y-r)
            tmpBox.min.z=Math.min(tmpBox.min.z,tmpVec.z-r)
            tmpBox.max.x=Math.max(tmpBox.max.x,tmpVec.x+r)
            tmpBox.max.y=Math.max(tmpBox.max.y,tmpVec.y+r)
            tmpBox.max.z=Math.max(tmpBox.max.z,tmpVec.z+r)
          }
        }
      }
    }
    const ch=node.children
    for(let i=0;i<ch.length;i++)stack.push(ch[i])
  }
  const localCenter=tmpBox.isEmpty()?new T.Vector3():tmpBox.getCenter(new T.Vector3())
  let radius=.5
  if(!tmpBox.isEmpty()){
    tmpBox.getSize(tmpVec)
    radius=Math.max(tmpVec.x,tmpVec.y,tmpVec.z)*.5*rootScale
  }
  return {isContainer:false,childCount:obj.children.length,meshCount,hasSkinned,hasEmissive,isParticle,localCenter,radius}
 }
 function cullDynamicList(list,camPos,isFine,autoTight,depth){
  for(let i=0;i<list.length;i++){
    const obj=list[i]
    if(obj.visible&&obj.userData.skipReflection){
       obj.visible=false
       hiddenObjs.push(obj)
       continue
     }
     if(!obj.visible||obj.isLight||ownStatic.has(obj)||chunkSet.has(obj)||obj.isInstancedMesh)continue
    let info=entityMeta.get(obj)
    if(!info||(info.isContainer&&obj.children.length!==info.childCount)||(!info.isContainer&&info.meshCount===0&&obj.children.length!==info.childCount)){
      info=inspectNode(obj,depth)
      if(info)entityMeta.set(obj,info)
    }
    if(!info)continue
    if(info.isContainer){
      if(depth<2)cullDynamicList(obj.children,camPos,isFine,autoTight,depth+1)
      continue
    }
    tmpVec.copy(info.localCenter).applyMatrix4(obj.matrixWorld)
    const dist=Math.max(0,tmpVec.distanceTo(camPos)-info.radius)
    let hide=false
    if(info.isParticle){
      hide=!isFine&&!info.hasEmissive&&(info.radius<.5||dist>12*autoTight)
    }else if(info.radius<.45&&!info.hasEmissive&&!info.hasSkinned&&info.meshCount<=3){
      hide=isFine?dist>14:(info.radius<.28||dist>6*autoTight)
    }else if(info.hasSkinned||(info.meshCount>=4&&info.radius<1.85)){
      hide=dist>(isFine?28:18*autoTight)
    }else if(info.radius>=8){
      hide=dist>(isFine?80:60*autoTight)
    }else if(info.radius>=1.85||(info.hasEmissive&&info.radius>=.8)){
      const carLimit=info.hasEmissive?(isFine?58:44):(isFine?52:36)
      hide=dist>carLimit*autoTight
    }else{
      const medLimit=info.hasEmissive?(isFine?50:34):(isFine?30:18)
      hide=dist>medLimit*autoTight
    }
    if(hide){
      obj.visible=false
      hiddenObjs.push(obj)
    }
  }
 }
 water.onBeforeRender=function(r,s,cam,geo,mat,grp){
  if(cam===water.camera)return
  cam.getWorldPosition(curCamPos)
  cam.getWorldQuaternion(curCamQuat)
  const isFine=quality===1
  if(!isFine&&reflReady&&!reflDirty){
    const movedSq=curCamPos.distanceToSquared(lastCamPos)
    const turned=curCamQuat.angleTo(lastCamQuat)
    const timeDelta=Math.abs(curTime-reflLastTime)
    const projChanged=Math.abs(cam.aspect-lastAspect)>1e-4||Math.abs(cam.fov-lastFov)>1e-3
    const maxSkips=scale<=1?2:1
    if(reflSkips<maxSkips&&timeDelta<.065&&movedSq<.36&&turned<.06&&!projChanged){
      reflSkips++
      return
    }
  }
  const z=curCamPos.z
  const autoTight=!isFine&&scale<=2?.85:1
  const bldgLimit=(isFine?68:50)*autoTight
  const crowdLimit=(isFine?26:18)*autoTight
  const bikeLimit=(isFine?30:22)*autoTight
  const leafLimit=(isFine?48:32)*autoTight
  const glassLimit=(isFine?54:36)*autoTight
  hiddenObjs.length=0
  try{
    for(let i=0;i<candidates.length;i++){
      const c=candidates[i]
      if(!c.mesh.visible)continue
      if(c.kind==='shadow'||c.kind==='road'){
        c.mesh.visible=false
        hiddenObjs.push(c.mesh)
        continue
      }
      const d=Math.max(c.box.min.z-z,z-c.box.max.z,0)
      const limit=c.crowd?crowdLimit:c.bike>=0?bikeLimit:c.kind==='leaf'?leafLimit:c.kind==='glass'?glassLimit:bldgLimit
      if(d>=limit){
        c.mesh.visible=false
        hiddenObjs.push(c.mesh)
      }
    }
    cullDynamicList(s.children,curCamPos,isFine,autoTight,0)
    if(shadows){
      shadows.mirror(true)
      cullDynamicList(shadows.originals.children,curCamPos,isFine,autoTight,1)
    }
    reflectWorld(s,()=>origReflect(r,s,cam,geo,mat,grp))
    reflReady=true
    reflDirty=false
    reflSkips=0
    reflLastTime=curTime
    lastCamPos.copy(curCamPos)
    lastCamQuat.copy(curCamQuat)
    lastAspect=cam.aspect
    lastFov=cam.fov
  }finally{
    shadows?.mirror(false)
    for(let i=0;i<hiddenObjs.length;i++)hiddenObjs[i].visible=true
    hiddenObjs.length=0
  }
 }
 function applyTier(){
   reflDirty=true
   lighting.quality(quality,scale)
   uniforms.surfaceDetail.value=quality===2||(!quality&&scale<=1)?0:1
   post.region(quality,scale,performanceStats)
 }
 function resize(){
   if(!innerWidth||!innerHeight)return
   const [w,h]=displaySize(innerWidth,innerHeight,devicePixelRatio,mobile)
   camera.aspect=innerWidth/innerHeight
   camera.updateProjectionMatrix()
   if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h,false)
   if(post.target.width!==w||post.target.height!==h)post.target.setSize(w,h)
   applyTier()
 }
 addEventListener('resize',resize)
 resize()
 // The shot and the main render must see the same visibility and LOD,
 // including on the first frame after a move or a vehicle pickup.
 function prepareStreet(){
   candidates=street.update(camera.position,uniforms.surfaceDetail.value<.5)
   performanceStats.streetCandidates=candidates.length
 }
 function render(time,dt,allowDof=true,inside=false,busy=false){
   uniforms.streetLook.value=streetWeight(camera.position,inside)
   curTime=time
   uniforms.time.value=time
   scene.fog.color.copy(haze)
   sky.position.copy(camera.position)
   const z=camera.position.z
   const dock=onCoast(camera.position.x,z)
   scene.fog.density=Math.sqrt((dock?.000105*(1+uniforms.rain.value):.00038809+.00015191*uniforms.rain.value)+uniforms.fogLevel.value*(dock?.0015:.0023))
   const low=uniforms.surfaceDetail.value<.5
   lighting.update(camera,dock,dt,skyState)
   const reflect=!dock&&!low&&!uniforms.surfaceDebug?.value&&(uniforms.night.value>.002||uniforms.wetness.value>.005)
   if(reflect&&!water.visible)reflDirty=true
   water.visible=reflect
   renderer.setRenderTarget(post.target)
   shadows?.update(camera)
   renderer.render(scene,camera)
   performanceStats.frames++
   performanceStats.drawCalls=renderer.info.render.calls
   performanceStats.triangles=renderer.info.render.triangles
   performanceStats.points=renderer.info.render.points
   performanceStats.lines=renderer.info.render.lines
   const dof=quality===1 ? .52 : quality===0&&scale>=3 ? .36 : 0
   post.show(allowDof ? dof : 0,uniforms.surfaceDetail.value*.011)
   if(budget.sample(dt,quality===0,busy)){
     scale=budget.stats.scale
     applyTier()
   }
 }
 // The flight scene shares the calibrated HDR target, presentation and
 // automatic scale. Its far plane and sky belong to the air camera.
 function renderFlight(root,dt){
   uniforms.streetLook.value=0
   renderer.setRenderTarget(post.target)
   uniforms.airborne.value=1
   try{
     lighting.update(camera,true,dt,skyState)
     renderer.render(root,camera)
   }finally{uniforms.airborne.value=0}
   performanceStats.frames++
   performanceStats.drawCalls=renderer.info.render.calls
   performanceStats.triangles=renderer.info.render.triangles
   post.show(0,uniforms.surfaceDetail.value*.013)
   if(budget.sample(dt,quality===0,false)){
     scale=budget.stats.scale
     applyTier()
   }
 }
 let skyState
 return {...city,scene,camera,renderer,film:post,render,renderFlight,prepareStreet,removed,uniforms,lighting,compatibilityFallback,performanceStats,
   warmTarget:new T.WebGLRenderTarget(2,2,{type:post.target.texture.type,depthBuffer:false}),
   batchCrowd(people){shadows=groupShadows(scene,people)},
   get quality(){return quality},
   setQuality(q){quality=q;budget.reset();applyTier()},
   applySky(s){skyState=s;setSkyUniforms(s)}}
}

