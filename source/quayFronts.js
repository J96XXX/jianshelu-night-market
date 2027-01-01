// Share sign heights, warehouse footprints and light positions between the
// mesh, local point lights and the projected reflections on uneven terrain.
import {WAREHOUSES} from './quaySigns.js'
import {harbor,offsetX} from './portGround.js'
import {facadeKit,dark,aqua,pink,gold} from './facadeKit.js'
import {MAT} from './surfaceMaps.js'

import {pierCentres} from './portSurface.js'
export {pierCentres}
export const bays=WAREHOUSES.map((wh,i)=>{
  const [x,,z,w,,d]=harbor.boxes[5+i]
  return {x,z,w,d,front:z+d/2,back:z-d/2,wh,neon:i%2?pink:aqua}
})

export function quayFronts(group,material,glows){
  const {align,piece,canopy,windowFrame,condenser,drain,finish}=facadeKit(group,material,true)
  for(const {x,z,w,d,front,back,wh,neon} of bays){
    align(0,x,front,Math.PI/2)
    // Shade and raised trim stand out from the original sign planes. Keep
    // shutter numbers, the bay marker and the bilingual lettering exposed.
    canopy(wh.downY+(wh.home?.07:.4),wh.downW+.74,1.21,0x34596a,neon)
    const {main}=wh
    for(const s of [-1,1]){
      piece(0,-.231,main.y+s*(main.h/2+.107),0,.04,.036,main.w+.32,dark,MAT.metal,neon)
      piece(0,-.231,main.y,s*(main.w/2+.145),.04,main.h+.21,.036,dark,MAT.metal,neon)
      drain(s*(w/2-.24),2.19,wh.topY-.18)
    }
    glows.push([x,wh.downY+.22,front+1.34,4.1,neon])
    // The rear access road has double loading doors and illuminated headers.
    align(0,x,back,-Math.PI/2)
    canopy(5.32,6.36,1,0x344951,gold)
    for(const s of [-1,1]){
      piece(0,-.081,4.3,s*4.51,.18,1.37,.063,dark,MAT.metal,neon)
    }
    glows.push([x,5.16,back-1.11,3.55,gold])
    condenser(0,5.87,-w/2+1.32,3.54)
    for(const s of [-1,1]){
      align(0,x+s*(w/2+.074),z,s>0?Math.PI:0)
      for(const end of [-1,1])windowFrame(1.6,4.22,5.42,end*d*.25)
      drain(0,2.33,wh.topY-.19)
      piece(0,-.036,5.69,0,.095,.074,d-.45,dark,MAT.metal,neon)
    }
  }
  // These inset marker lights sit on existing timber pile caps. No new
  // obstacles on the three walkable decks or at the casting positions.
  for(const x of pierCentres)for(const side of [-1,1])for(let i=0;i<4;i++){
    const px=x+1.75*side,z=.6+6*i,light=side>0?gold:aqua
    align(0,px,z)
    piece(0,0,1.967,0,.273,.052,.247,dark)
    piece(0,0,2.009,0,.231,.05,.21,dark,MAT.metal,light)
    glows.push([px,2.06,z,1.03,light])
  }
  const [batch]=finish()
  return batch
}

// Reflect in the local tangent plane at the road or deck height. This uses
// the same real emitter coordinates in both quality tiers. No second harbor
// scene pass and no flat mirror plane cutting through the ramps.
export const quayReflections=`
  const vec4 bayLights[5]=vec4[5](
    ${bays.map(({x,front,back,wh})=>'vec4('+[x,wh.downY+.22,front+1.26,back-1.05].map(n=>n.toFixed(3)).join(',')+')').join(',\n')}
  );
  vec3 quayShine(vec3 p,vec3 local,vec3 view,Finish f,float origin,float night,float rain){
    vec2 ray=p.xz-cameraPosition.xz;
    float invEye=1./max(.28,cameraPosition.y-p.y);
    float grit=(f.height-.5)*2.5;
    if(surfaceDetail>.5)grit+=.23*sin(47.*local.x+sin(16.*local.z));
    vec3 light=vec3(0.);
    if(local.z<.15){
      // Select the awning reached by the reflected ray, not the one closest
      // to the player. The projected positions track the camera through turns.
      bool rear=local.z< -15.;
      float u=local.x+ray.x*invEye*max(.1,(rear?5.16:6.04)-p.y);
      float bay=clamp((u+25.09)/18.6,0.,4.);
      int index=int(floor(bay+.5));
      for(int k=-1;k<=1;k++){
        int j=index+k;
        if(j<0||j>4||(surfaceDetail<.5&&k!=0))continue;
        float gap=abs(float(j)-bay);
        float fade=surfaceDetail<.5?1.-smoothstep(.33,.5,gap):1.-smoothstep(.98,1.5,gap);
        vec4 b=bayLights[j];
        vec3 cyan=vec3(.038,.83,1.14),pink=vec3(1.32,.067,.46);
        vec3 neon=(j%2==0)?cyan:pink;
        vec3 lamp=vec3(b.x+${offsetX}.0,rear?5.16:b.y,origin+(rear?b.w:b.z));
        light+=fade*wetStreak(p,lamp,grit,.41)*(rear?vec3(1.32,.56,.152):neon);
        if(surfaceDetail>.5){
          float edge=rear?4.51:2.54;
          lamp.y=rear?4.3:4.98;
          if(!rear)lamp.z-=1.03;
          vec3 dx=vec3(edge,0.,0.);
          light+=fade*(wetStreak(p,lamp-dx,grit,.117)+wetStreak(p,lamp+dx,grit,.117))*neon*.68;
        }
      }
      if(!rear){
        float hit=local.x+ray.x*invEye*(5.62-p.y);
        float x=clamp(floor((hit+24.)/21.+.5),0.,4.)*21.-24.;
        light+=vec3(1.53,.87,.34)*wetStreak(p,vec3(x+${offsetX}.0,5.62,origin-1.94),grit,.14);
      }
    }else if(local.x<40.){
      float x=local.x< -10.?-22.:local.x<15.?2.:28.;
      float hit=local.z+ray.y*invEye*(2.01-p.y);
      float row=clamp(floor((hit-.6)/6.+.5),0.,3.);
      for(int j=0;j<2;j++){
        float side=j==0?-1.:1.;
        vec3 src=vec3(x+${offsetX}.0+side*1.75,2.01,origin+.6+6.*row);
        light+=wetStreak(p,src,grit,.095)*(j==0?vec3(.043,.59,.77):vec3(1.,.5,.18));
        light+=wetStreak(p,vec3(x+${offsetX}.0+side*1.5,2.19,origin+25.4),grit,.104)*vec3(1.28,.75,.29);
      }
    }else{
      light+=vec3(1.92,.86,.31)*wetStreak(p,vec3(62.+${offsetX}.0,14.2,origin+48.),grit,.29);
    }
    float sheen=.39+.57*pow(1.-min(1.,abs(view.y)),2.);
    return light*(night*.85+.15)*sheen*(.46+.7*f.wet+.12*rain)*(1.-.51*f.rough)
      *clamp(.72+grit*.72,.1,1.29);
  }
`
