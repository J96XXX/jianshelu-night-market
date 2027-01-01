// Body profiles use the existing driving capsule. Variations are in metres,
// including the seated avatar offset above the reference driving pose.
import * as T from 'three'
import {coachDetails} from './assets/vehicles-weapons/coach.js'
import {Batch,surface,trim,bright,alloy,pane,red,white,amber} from './coachGeometry.js'

// finish, half-length, half-track at the belt, tyre radius, seat lift, rear
// glass base, rear header, windshield header, roof rise, upholstery
const shapes={
 city:     [0x50b8ac,1.65,.772,.296,.12,1.28,.86,-.44,0,0x947360],
 sports:   [0xb92336,1.73,.803,.312,.09,1.38,.65,-.36,0,0x563541],
 taxi:     [0xffb518,1.72,.784,.302,.13,1.23,.81,-.45,.01,0x454559],
 police:   [0xf1f5fc,1.75,.794,.316,.14,1.23,.79,-.44,.01,0x333f50],
 pickup:   [0x2f7796,1.79,.798,.341,.19,.46,.42,-.53,.06,0x735340],
 delivery: [0xf5e6d5,1.79,.794,.322,.17,1.68,1.62,-.59,.27,0x455769],
 ambulance:[0xf3fcff,1.79,.807,.331,.18,1.68,1.62,-.58,.29,0x487285],
 harborVan:[0x92c1d3,1.77,.794,.32,.17,1.64,1.55,-.56,.17,0x8a6041],
 roadster: [0xff5223,1.71,.808,.318,.09,.54,.47,-.354,-.14,0xba6331],
 trail:    [0x426c58,1.78,.799,.354,.21,1.52,1.32,-.51,.09,0xb57a48],
 tour:     [0x0baba5,1.57,.719,.257,.165,1.38,1.26,-.59,.19,0xe6bb88]
}
const sides=[-1,1],mix=T.MathUtils.lerp
const black=surface('paint',0x1b273a),ivory=surface('paint',0xfff6dc)
const cobalt=surface('paint',0x194cad),vermilion=surface('paint',0xe52b2c)
const mint=surface('lens',0x43decf)
export function carProfile(kind){
 const [color,L,W,R,lift,end,back,front,rise,seat]=shapes[kind]
 const trail=kind==='trail',sport=kind==='sports'||kind==='roadster'
 const corner=.27
 return {kind,L,W,R,lift,end,back,front,corner,side:W-corner,bumper:L+.07-corner,seat:surface('seat',seat),paint:surface('paint',color),
  A:L-.616,H:1.49+lift+rise,B:.82+lift,U:W-(sport?.155:rise>.15?.077:.121),
  nose:rise>.14?-.853:-.922,hinge:-.57,post:.335,
  trail,sport,cart:kind==='tour',open:kind==='roadster',truck:kind==='pickup',
  boxVan:kind==='ambulance'||kind==='delivery',rescue:kind==='ambulance'||kind==='police',
  style:trail||kind==='pickup'?'trail':sport?'sport':'city'}
}

// A closed car is symmetric at the two front doors. Build the left once,
// then reflect its solid and transparent buffers at the opposite hinge.
const reflected={patch(){},bar(){},box(){}}
const sidePart=(s,b,door)=>s<0?door:door===b?b:reflected

// A pair of bent side skins, open at all four wheel wells. Each arch lifts
// the lower edge, rolls the shoulder outwards and exposes a dark return lip.
function shell(p,b,door,far){
 const {A,B,L,W,R,paint,hinge,post,nose,end,cart,sport,trail,truck}=p
 const r=R+.042,base=R-.077
 const cuts=[-L,-L+.045,-L+.125,nose,hinge,post,end,L-.125,L-.045,L]
 if(cart)cuts.push(hinge+.069,.584,.678)
 const segments=far?6:14
 for(const side of sides){
  for(let i=0;i<=segments;i++)cuts.push(side*A+r*Math.cos(i*Math.PI/segments))
  cuts.push(side*(A+r+.059),side*(A-r-.058))
 }
 const stops=cuts.sort((a,b)=>a-b).filter((z,i,a)=>!i||z-a[i-1]>.0001)
 function section(z){
  const q=Math.abs(Math.abs(z)-A),f=Math.max(0,1-q/(r+.08))
  const corner=Math.max(0,1-(L-Math.abs(z))/.164)
  const bow=Math.max(0,(nose-z)/(L+nose)),tail=Math.max(0,(z-end)/(L-end))
  const h=B-(sport?.177:.119)*bow*bow-.045*tail*tail+.019*f
  const width=W+.021*f-.091*corner*corner
  const low=q<r+.00001?R+Math.sqrt(Math.max(0,r*r-q*q)):base
  const belt=cart&&z>hinge&&z<.60?Math.max(low+.026,.34):h
  return {z,h:belt,w:width,low}
 }
 const sections=stops.map(section)
 const sill=(s,{w,low,h,z})=>{
  const d=h-low
  return [[s*(w-.05),low,z],[s*(w-.012),low+d*.13,z],[s*(w-.014),low+d*.51,z],
    [s*w,low+d*.79,z],[s*(w-.009),low+d*.926,z],[s*(w-.048),h,z]]
 }
 for(const s of sides){
  const ds=sidePart(s,b,door)
  const runs=[[-L,hinge,b],[hinge,post,ds],[post,L,b]]
  for(const [a,c,target] of runs){
   const patch=sections.filter(t=>t.z>=a&&t.z<=c)
   const profiles=patch.map(t=>sill(s,t))
   target.patch(paint,profiles,s>0)
   target.patch(trim,patch.map(({z,w,low},i)=>[[s*(w-.207),low-.015,z],profiles[i][0]]),s>0)
   if(far)continue
   // Recessed inner panel, window ledge and reveals at both door jambs.
   if(a===hinge||c===hinge||a===post){
    target.patch(trim,patch.map(t=>[[s*(t.w-.048),t.h,t.z],[s*(t.w-.109),t.h-.02,t.z],
      [s*(t.w-.112),t.low,t.z]]),s>0)
    for(const i of [0,profiles.length-1]){
     const t=patch[i]
     if(t.z!==hinge&&t.z!==post)continue
     target.patch(trim,profiles[i].map(([x,y,z])=>[[x,y,z],[s*(t.w-.11),y,z]]),s<0)
    }
   }
  }
  for(const axle of [-A,A]){
   const arch=sections.filter(t=>Math.abs(t.z-axle)<r+.001)
   const lip=arch.map(({w,z,low})=>[[s*(w-.052),low,z],[s*(w-.002),low+.009,z],
     [s*(w+.003),low+.025,z],[s*(w-.007),low+.044,z]])
   b.patch(trail||truck?trim:paint,lip,s>0)
  }
  b.box(trim,s*(W-.034),base-.011,0,.094,.085,2*(A-r-.04),.022)
  if(!far){
   b.box(trail||truck?alloy:bright,s*(W+.012),base-.015,0,.02,trail?.047:.014,2*(A-r-.074))
   if(!cart){
    for(const z of [hinge,post]){
     const t=section(z),pts=sill(s,t)
     for(let j=1;j<pts.length;j++)b.bar(trim,pts[j-1],pts[j],.005,4)
    }
    ds.box(trim,s*W,B-.119,.176,.021,.044,.168,.01)
    ds.box(bright,s*(W+.013),B-.111,.176,.02,.022,.138)
   }
  }
 }
 // A shallow crown on the bonnet and rear deck catches the PMREM horizon.
 const crown=({w,h,z})=>[-1,-.86,-.61,0,.61,.86,1].map(k=>[k*(w-.048),h+.031*(1-k*k),z])
 const hood=sections.filter(t=>t.z<=nose)
 b.patch(paint,hood.map(crown))
 if(!truck)b.patch(paint,sections.filter(t=>t.z>=end).map(crown))
 if(sport){
  for(const s of sides){
   const line=hood.map(({w,h,z})=>[s*.59*(w-.048),h+.023,z])
   for(let j=1;j<line.length;j++)b.bar(paint,line[j-1],line[j],.012)
  }
 }
 for(const s of sides){
  const t=section(s*L),edge=crown(t)
  // Close the rounded ends against the exact six shoulder contours.
  const rim=sill(1,t)
  b.patch(paint,rim.map(([w,y,z],i)=>i===rim.length-1?edge:
    edge.map(([x])=>[w*x/(t.w-.048),y,z])),s>0)
 }
 b.box(trim,0,base-.014,0,2*W-.414,.091,2*L-.14,far?0:.04)
 if(!far){
  // Inboard wheel well liners and the floor between the axles.
  for(const s of sides)for(const axle of [-A,A]){
   b.box(trim,s*(W-.205),R+.095,axle,.029,2*R-.078,2*r)
  }
  b.box(trim,0,base-.018,0,W*2-.157,.039,2*(A-r))
 }
}

function greenhouse(p,b,door,glass,doorGlass,far){
 const {kind,W,U,B,H,front,back,nose,end,hinge,post,paint,cart,open,boxVan,trail,sport}=p
 const V=W-.054
 const low=(s,z)=>[s*V,B-.004,z],high=(s,z)=>[s*U,H,z]
 // Panoramic one-piece bowed windscreen with matched perimeter seal.
 for(const s of sides){
  if(s>0&&(cart||open||boxVan))continue
  const wind=s<0,a=wind?nose:end,c=wind?front:back
  const lines=[0,.52,1].map(t=>[-1,-.68,0,.68,1].map(k=>[
   k*mix(V,U,t),mix(B+.006,H,t)+.027*(1-k*k),mix(a,c,t)+s*.049*(1-k*k)]))
  glass.patch(pane,lines,!wind)
  for(const row of [lines[0],lines[2]])for(let i=1;i<row.length;i++)
   b.bar(trim,row[i-1],row[i],wind&&open?.023:.016)
 }
 for(const s of sides){
  const moving=sidePart(s,b,door),window=sidePart(s,glass,doorGlass)
  b.bar(cart?bright:paint,low(s,nose),high(s,front),cart?.026:.045)
  if(!cart&&!open){
   const cut=high(s,front)
   // Quarter light is fixed. The leading edge of the front glass follows
   // the A-pillar when the hood is long enough for a raked windscreen.
   const mid=low(s,hinge),split=low(s,post),top=high(s,post)
   glass.triangle(pane,low(s,nose),s>0?cut:mid,s>0?mid:cut)
   window.patch(pane,[[mid,cut],[split,top]],s>0)
   moving.bar(trim,mid,cut,.014)
   b.bar(trim,split,top,.047)
   b.bar(bright,low(s,nose),mid,.014)
   moving.bar(bright,mid,split,.015)
   const aft=low(s,end),peak=high(s,back)
   const solid=boxVan||p.truck
   ;(solid?b:glass).patch(solid?paint:pane,[[split,top],[aft,peak]],s>0)
   b.bar(paint,split,aft,.024)
   b.bar(paint,aft,peak,.068)
   b.bar(paint,high(s,front),peak,.039)
   if(!far&&!solid&&back>.96)b.bar(trim,low(s,.94),high(s,.94),.027)
  }else if(cart){
   b.bar(bright,low(s,end),high(s,back),.029)
   b.bar(trim,[s*(W-.1),B-.17,.33],high(s,.33),.024)
   b.bar(bright,[s*(W-.086),B-.18,.33],[s*(W-.085),B-.18,.95],.026)
  }else{
   moving.bar(trim,low(s,hinge),low(s,post),.024)
   const loop=Array.from({length:11},(_,j)=>[
    s*.342+.164*Math.cos(j*Math.PI/10),B+.151+.152*Math.sin(j*Math.PI/10),.486])
   for(let j=1;j<loop.length;j++)b.bar(bright,loop[j-1],loop[j],.026)
   for(const [x,y,z] of [loop[0],loop[loop.length-1]])b.bar(bright,[x,B,z],[x,y,z],.026)
   b.box(trim,s*.342,B+.017,.493,.412,.073,.145,.035)
  }
  if(!far){
   if(open){
    const x=s*(W+.008)
    b.box(trim,x,B-.324,.512,.039,.26,.214,.019)
    for(let j=-1;j<=1;j++)b.box(alloy,x+s*.02,B-.317+.054*j,.51,.01,.012,.173)
   }
   const z=hinge+.041
   moving.bar(trim,[s*V,B,z],[s*(W+.109),B+.065,z-.037],.028)
   moving.box(sport?black:paint,s*(W+.116),B+.08,z-.042,.186,.109,.165,.048)
   moving.box(bright,s*(W+.116),B+.083,z+.031,.153,.074,.021,.01)
  }
 }
 if(open)return
 const roof=cart?ivory:trail||sport?black:paint
 const a=front-(cart?.29:.028),c=back+(cart?.12:.032),w=U+(cart?.103:.043)
 const rows=[0,.055,.29,.7,.95,1].map(t=>[-1,-.96,-.82,-.55,0,.55,.82,.96,1].map(k=>[
  k*w,H+.067-.07*k**6+.027*Math.sin(t*Math.PI),mix(a,c,t)]))
 b.patch(roof,rows)
 b.box(roof,0,H-.002,(a+c)*.5,2*w,.074,c-a,.036)
 if(trail||kind==='harborVan'){
  for(const s of sides){
   b.bar(alloy,[s*.557,H+.158,a+.17],[s*.557,H+.158,c-.17],.025)
   for(const z of [a+.19,c-.19])b.box(trim,s*.557,H+.109,z,.076,.108,.136,.023)
  }
  if(trail){
   for(const z of [.04,.88])b.bar(trim,[-.63,H+.18,z],[.63,H+.18,z],.022)
   b.box(trim,0,H+.221,.046,1.01,.094,.104,.036)
   for(let j=-4;j<=4;j++)b.box(white,j*.105,H+.226,-.01,.082,.038,.012)
   for(const s of sides)b.box(alloy,s*.829,.234,0,.133,.059,1.355,.029)
  }
 }
}

function cabin(p,b){
 const {B,W,lift,seat,cart,open,boxVan,truck,sport,nose}=p
 // Steering centre and seat cushion align to the hero's wrist / hip sockets.
 b.box(trim,0,B-.082,nose+.17,2*W-.15,.193,.412,.059)
 b.box(trim,-.33,.793+lift,-.51,.083,.071,.271)
 b.box(trim,-.33,.879+lift,-.592,.41,.166,.114,.047)
 b.box(mint,-.33,.882+lift,-.529,.269,.045,.012)
 b.box(trim,.06,.825+lift,-.559,.279,.177,.067,.019)
 b.box(mint,.06,.836+lift,-.519,.226,.097,.014)
 b.box(trim,0,.338+lift,-.18,.164,.212,.714)
 b.bar(alloy,[0,.447+lift,-.19],[0,.541+lift,-.15],.015)
 b.box(trim,0,.54+lift,-.15,.056,.043,.075,.017)
 const rows=cart?[.095,.927]:boxVan||open||truck||sport?[.095]:[.095,.745]
 for(const s of sides)for(const z of rows){
  const x=s*.331
  b.box(seat,x,.318+lift,z-.133,.506,.137,.47,.066)
  b.box(seat,x,.622+lift,z+.177,.474,.566,.137,.064,.114)
  b.box(seat,x,.997+lift,z+.225,.273,.22,.132,.052)
  for(const a of sides){
   b.bar(alloy,[x+a*.074,.875+lift,z+.201],[x+a*.074,.939+lift,z+.209],.01)
   b.box(sport?trim:seat,x+a*.197,.607+lift,z+.127,.087,.464,.118,.043,.114)
  }
 }
}

function fascia(p,b,far){
 const {W,B,L,trail,truck,cart,open,sport,paint,R}=p
 const f=-L,h=B-(sport?.296:.253),eye=W-.277,tail=B-.173
 const grille=trail||truck
 b.box(trim,0,h-.091,f,grille?.72:.674,grille?.282:.141,.066,.03)
 b.box(trim,0,R+.017,f+.019,2*W-.207,.127,.162,.048)
 b.box(trim,0,R+.021,L-.015,2*W-.185,.156,.165,.049)
 b.box(trim,0,tail,L,2*W-.275,.144,.071,.031)
 b.box(red,0,tail+.019,L+.037,2*eye,.023,.013)
 for(const s of sides){
  const x=s*eye
  b.box(trim,x,h,f,.344,.147,.086,.041)
  b.box(white,x,h+.027,f-.044,.291,sport?.028:.044,.018)
  b.box(white,x+s*.125,h-.012,f-.046,.033,.081,.019)
  b.box(red,x,tail+.004,L+.038,.304,.055,.021)
  b.box(red,x+s*.131,tail-.014,L+.038,.037,.086,.022)
  if(far)continue
  b.box(white,x-s*.054,h-.025,f-.044,.086,.033,.018)
  b.box(amber,x+s*.152,h+.014,f-.042,.021,.069,.02)
  b.box(amber,x+s*.05,tail-.04,L+.037,.145,.019,.017)
  b.box(trim,x,h-.183,f-.015,.194,.115,.068,.022)
  for(let j=0;j<3;j++)b.box(alloy,x,h-.219+j*.034,f-.052,.143,.008,.012)
  b.box(red,x,R+.06,L+.07,.134,.021,.014)
  if(sport){
   b.add(bright,new T.CylinderGeometry(.065,.065,.148,16).rotateX(Math.PI/2).translate(x,.274,L+.02))
   b.add(trim,new T.CylinderGeometry(.049,.049,.15,16).rotateX(Math.PI/2).translate(x,.274,L+.021))
  }
 }
 if(far)return
 for(let j=-3;j<=3;j++){
  if(grille)b.box(alloy,j*.095,h-.091,f-.04,.027,.248,.015)
  else b.box(alloy,0,h-.092+j*.017,f-.034,.58,.006,.012)
 }
 b.box(bright,0,h+.022,f-.026,.098,.038,.021,.008)
 b.box(trail?alloy:black,0,R-.03,f-.06,1.126,.056,.092,.018)
 const plate=surface('paint',p.kind==='city'?0x24b78a:0x23539e)
 for(const s of sides){
  const y=s<0?R+.053:tail-.174
  b.box(plate,0,y,s*(L+.073),.411,.119,.024,.01)
  for(let j=-3;j<=3;j++)b.box(ivory,.049*j,y,s*(L+.087),.017,j%2?.064:.043,.006)
 }
 if(p.kind==='sports'){
  for(const s of sides)b.bar(trim,[s*.45,B-.02,L-.211],[s*.45,B+.136,L-.139],.025)
  b.box(black,0,B+.151,L-.149,1.456,.055,.208,.027)
 }else if(open){
  b.box(black,0,B-.012,L-.065,1.27,.062,.128,.03)
  for(let j=-4;j<=4;j++)b.box(trim,j*.112,R-.052,L-.012,.017,.089,.226)
  b.box(black,0,R-.081,-L-.04,2*W-.18,.03,.153,.014)
 }
}

// Markings are small solids in the same vertex-colour batch as the coachwork.
function equipment(p,b,door,far){
 const {kind,boxVan,L,H,B,U,W,end,back,paint,truck,cart}=p
 const aid=kind==='ambulance',police=kind==='police',taxi=kind==='taxi'
 if(truck){
  b.box(trim,0,.685,1.033,1.453,.089,1.179,.024)
  b.box(paint,0,B-.111,L-.063,W*1.82,.228,.13,.038)
  for(const s of sides){
   b.box(paint,s*(W-.099),B-.125,1.085,.121,.25,1.278,.042)
   b.bar(alloy,[s*.624,B,.514],[s*.624,H-.011,.482],.038)
  }
  b.bar(alloy,[-.624,H-.011,.482],[.624,H-.011,.482],.038)
  if(!far)for(let j=-5;j<=5;j++)b.box(trim,j*.11,.739,1.13,.049,.04,1.113)
 }
 if(cart){
  b.box(trim,0,.28,.08,1.54,.087,1.292,.042)
  b.box(ivory,0,.676,.997,1.286,.093,.359,.046)
  for(const s of sides){
   b.box(trim,s*.337,.435,.914,.566,.384,.43,.043)
   b.box(ivory,s*(W+.004),.785,1.066,.014,.089,.496)
   b.bar(bright,[s*.65,.601,.26],[s*.65,.876,.26],.022)
   b.bar(bright,[s*.65,.876,.26],[s*.65,.876,-.164],.022)
  }
  for(const s of sides)b.box(bright,s*.714,.309,.069,.107,.009,1.19)
 }
 if(boxVan){
  const z=(back+end)*.5
  b.box(paint,0,(B+H)*.5,z-.022,U*2,H-B+.04,.122,.054)
  b.box(trim,0,(B+H)*.5,z+.043,.014,H-B,.012)
  for(const s of sides){
   b.box(trim,s*.316,H-.289,z+.044,.515,.369,.03,.014)
   b.box(bright,s*.067,B+.117,z+.052,.025,.191,.034)
   if(aid){
    const x=s*(W-.078),y=B+.424
    // Follow the inward rake of the upper panel.
    for(const [h,d] of [[.369,.115],[.115,.369]]){
     const cross=new T.BoxGeometry(.023,h,d).rotateZ(s*Math.atan((W-.054-U)/(H-B)))
     b.add(vermilion,cross.translate(x+s*.02,y,.972))
    }
   }else{
    for(let i=0;i<3;i++)b.box(cobalt,s*(W-.059),B+.203+i*.084,.875,.015,.047,.636-i*.116)
   }
  }
 }
 if(taxi){
  b.box(trim,0,H+.115,.197,.574,.079,.251,.034)
  b.box(amber,0,H+.2,.197,.507,.148,.202,.041)
  if(!far)for(const s of sides){
   const z=.197+s*.104
   for(const [x,y,w,h] of [[-.155,.033,.072,.014],[-.155,0,.014,.076],[-.064,.033,.067,.014],
    [-.091,0,.013,.08],[-.037,0,.013,.08],[-.064,0,.056,.014],[.145,0,.017,.081]])
     b.box(trim,x*s,H+.2+y,z,w,h,.007)
   for(const k of sides)b.bar(trim,[.019*s,H+.2+k*.037,z],[.087*s,H+.2-k*.037,z],.008,4)
  }
 }
 if(p.rescue)b.box(trim,0,H+.108,.109,1.035,.066,.252,.029)
 if(far||!(taxi||police||aid))return
 for(const s of sides){
  const moving=sidePart(s,b,door)
  const x=s*(W+.003),y=B-.184
  for(let j=-7;j<=7;j++){
   const target=j>=-5&&j<=2?moving:b,z=j*.111
   if(taxi){
    for(const k of [-1,1])target.box((j+(k>0?1:0))%2?black:ivory,x,y+.027*k,z,.016,.054,.11)
   }else target.box(aid?vermilion:cobalt,x,y,z,.02,.103,.112)
  }
  if(police){
   moving.box(cobalt,x+s*.012,y-.051,-.132,.019,.238,.208,.009)
   moving.box(bright,x+s*.024,y-.029,-.132,.01,.119,.105)
  }
 }
}

// The fleet owns the unmodified LOD. The rolling arena clones it before
// centring or disposing it, so neither its transforms nor its lifetime leak.
let taxiLOD
export function distantTaxi(){
 return taxiLOD??=buildCoach(carProfile('taxi'),true)
}

export function buildCoach(p,far=false){
 const body=new Batch(far),glass=far?body:new Batch()
 const door=far||p.cart?body:new Batch(),doorGlass=far||p.cart?glass:new Batch()
 shell(p,body,door,far)
 greenhouse(p,body,door,glass,doorGlass,far)
 equipment(p,body,door,far)
 fascia(p,body,far)
 if(far){
  for(const s of sides)for(const z of [-p.A,p.A]){
   const x=s*(p.W-.066)
   body.add(trim,new T.CylinderGeometry(p.R,p.R,.202,14).rotateZ(Math.PI/2).translate(x,p.R,z))
   body.add(alloy,new T.CylinderGeometry(p.R*.63,p.R*.63,.012,12).rotateZ(Math.PI/2).translate(x+s*.106,p.R,z))
  }
  return body.geometry()
 }
 cabin(p,body)
 coachDetails(p,body,door)
 return {body:body.geometry(),glass:glass.geometry(),
  door:door!==body?door.geometry():null,
  doorGlass:doorGlass!==glass&&doorGlass.roles.length?doorGlass.geometry():null}
}
