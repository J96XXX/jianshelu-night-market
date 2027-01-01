import * as T from 'three'
import {shell} from '../../islandDraw.js'
import {hash} from '../../islandArchitecture.js'

// Attach a face-local chart to the original shell. No edits to its triangle
// stream. Both halves of a split gable use the same wall origin and pitch.
export function house(cell,b,plan,level,index){
 const {p,h,shop}=b,floors=h>=6?2:1
 let longest=0,dx=1,dz=0
 const edges=p.map(([x,z],j)=>{
   const [u,v]=p[(j+1)%p.length]
   const l=Math.hypot(u-x,v-z)
   if(l>longest){longest=l;dx=(u-x)/l;dz=(v-z)/l}
   // Match the streamed block, including odd front bays and blank returns.
   const count=j?Math.max(1,Math.min(6,Math.floor(l/3.5))):Math.max(3,Math.min(7,2*Math.floor((l+.8)/7)+1))
   const scale=count/Math.max(.001,l*l)
   // 14 occupancy bits, 2 door bits (0 = none), 3 for distant light.
   // Sign marks shops. Use half-integers so interpolation preserves bits.
   const entry=!j&&l>=3.06?count>>1:0
   let mask=entry<<14,lit=0
   for(let r=0;r<floors;r++)for(let k=0;k<count;k++){
     if(!r&&entry&&k===entry)lit+=.4
     else if(!r&&!j&&shop)lit++
     else if(hash(index*29+r*3+j*7+k)>.36){mask|=1<<(r*7+k);lit++}
   }
   if(lit)mask|=Math.max(1,Math.round(7*lit/(count*floors)))<<16
   const code=l<2.42?0:(mask+.5)*(shop?-1:1)
   // Keep panel at four floats. Pitch in 1/64 m, storey in the remainder.
   const size=floors+(Math.min(511,Math.round(l/count*64))+h/floors/8)/512
   return {x,z,s:(u-x)*scale,t:(v-z)*scale,code,size}
 })
 let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity
 for(const [x,z] of p){
   const u=x*dx+z*dz,v=z*dx-x*dz
   x0=Math.min(x0,u);x1=Math.max(x1,u);z0=Math.min(z0,v);z1=Math.max(z1,v)
 }
 const cx=(x0+x1)*.5,cz=(z0+z1)*.5
 let edge=edges[0],next=0
 const {g,chart}=cell
 function face(pts,c){
   if(c===plan.roof){
     for(const [x,,z] of pts)chart.push(x*dx+z*dz-cx,z*dx-x*dz-cz,x1-cx,-Math.max(.001,z1-cz))
   }else{
     if(next<edges.length&&edges[next].x===pts[0][0]&&edges[next].z===pts[0][2])edge=edges[next++]
     for(const [x,y,z] of pts)chart.push((x-edge.x)*edge.s+(z-edge.z)*edge.t,y-level,edge.code,edge.size)
   }
   g.face(pts,c)
 }
 shell({face,triangles:g.triangles},{...b,style:'conch',color:plan.color},level,plan.roof)
}

export function houseGeometry({g,chart}){
 const geo=g.geo()
 geo.setAttribute('panel',new T.Float32BufferAttribute(chart,4))
 return geo
}

// Thin roof trim loses coverage as the pixel grows, even at grazing angles.
export const facade=/* glsl */`
varying vec4 panelUV;
float strip(float d,float w,float px){
 return clamp(.5+(w-d)/px,0.,min(1.,w/px));
}
void main(){
 vec4 q=panelUV;
 vec2 px=max(fwidth(q.xy),vec2(.002));
 vec3 n=faceNormal(),v=unitVector(cameraPosition-world);
 vec3 base=paint,emit=vec3(0.);
 float shine=.09;
 if(q.w<0.){
   vec2 edge=vec2(q.z,-q.w)-abs(q.xy);
   float eave=strip(edge.y,.32,px.y);
   float trim=max(strip(edge.x,.14,px.x),max(strip(abs(q.y),.2,px.y),strip(edge.y,.09,px.y)));
   float sheet=abs(fract(q.x*.38)-.5)*2.;
   float panel=mix(sheet,.5,smoothstep(.44,2.2,px.x));
   base*=(.88+.15*panel)*(1.-.32*eave);
   base=mix(base,vec3(.67,.71,.64),.64*trim);
   shine=.44+.28*trim;
   if(detail>.5){
     float rib=abs(fract(q.x*2.25+.5)-.5);
     float fine=1.-smoothstep(.04,.21,px.x);
     base*=1.+fine*(.21*(1.-smoothstep(.02,.09,rib))-.19*(1.-smoothstep(.03,.15,abs(rib-.13))));
     base=mix(base,vec3(.34,.145,.074),.32*eave*smoothstep(.62,.98,panel));
   }
 }else{
   float dim=fract(q.w)*512.,pitch=floor(dim)/64.,rise=fract(dim)*8.;
   float lip=floor(q.w)*rise-q.y;
   base*=.64+.36*smoothstep(.03,1.48,q.y);
   base*=.64+.36*smoothstep(.05,1.12+px.y,lip);
   if(detail>.5&&px.y<.105){
     float seam=abs(fract(q.y*5.8+.5)-.5);
     base*=1.-.16*(1.-smoothstep(.03,.105,px.y))*(1.-smoothstep(.02,.14,seam));
   }
   base=mix(base,vec3(.78,.75,.65),.74*strip(abs(lip),.14,px.y));
   if(q.z!=0.&&q.y>=0.&&lip>0.){
     highp int bits=int(abs(q.z)),entry=(bits>>14)&3;
     vec2 bay=vec2(q.x,q.y/rise);
     int col=int(bay.x),row=int(bay.y);
     bool door=row==0&&entry>0&&col==entry;
     bool shop=q.z<0.,front=shop&&entry>0,store=front&&row==0&&!door;
     float deck=shop?0.:.46;
     float sill=door?.025+deck:store?.39:row==0?.79+deck*.59:front?.98:.79;
     vec2 size=door?vec2(min(1.42,pitch*.86),2.52-deck*.54):
       store?vec2(min(3.45,pitch*.88),2.07):vec2(min(1.52,pitch*.64),min(1.83,rise-sill-.38));
     vec2 uv=(fract(bay)*vec2(pitch,rise)-vec2(.5*pitch,sill))/size-vec2(0.,.5);
     vec2 aa=min(vec2(.48),.5*vec2(px.x*pitch,px.y)/size);
     float resolve=1.-smoothstep(.27,.96,max(px.x,px.y/rise));
     vec2 d=abs(uv)-.45;
     vec2 pane=1.-smoothstep(-aa,aa,d);
     vec2 frame=1.-smoothstep(-aa,aa,d-.05);
     vec3 trim=door?vec3(.052,.21,.19):store?vec3(.062,.076,.066):vec3(.82,.76,.62);
     base=mix(base,trim,frame.x*frame.y*resolve);
     float hole=pane.x*pane.y;
     if(door)hole*=smoothstep(-.12-aa.y,-.07+aa.y,uv.y);
     if(detail>.5){
       vec2 bar=1.-smoothstep(vec2(.009),.027+aa,abs(uv-vec2(0.,store?.24:door?-.1:0.)));
       hole*=1.-max(door?0.:bar.x,bar.y)*(1.-smoothstep(.02,.15,max(aa.x,aa.y)));
     }
     float area=min(1.52/pitch,.64)*1.48/rise;
     float glass=mix(area,hole,resolve);
     float rim=1.-clamp(dot(n,v),0.,1.);
     float sky=.12+.36*rim*rim+.2*resolve*clamp(uv.y,-.5,.5);
     base=mix(base,vec3(.037,.079,.094)+haze*sky,glass);
     float on=float((bits>>(row*7+col))&1);
     float lamp=store?.71:door?.42:on*.74;
     float mean=area*float(bits>>16)*(.74/7.);
     emit=vec3(1.,.532,.208)*night*mix(mean,hole*lamp,resolve);
     shine+=.55*glass;
   }
 }
 gl_FragColor=vec4(finishPaint(base,n,v,shine,emit),1.);
}`
