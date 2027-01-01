import {fittings} from './assets/vehicles-weapons/weapons.js'
import {wardrobeRig} from './peopleLod.js'
import {last} from './footwear.js'
import * as T from 'three'
import {outfit,portrait,tailor} from './style.js'
import {apparel as fabric,S,panel,makeCap,paperBag} from './apparel.js'
import {motionRig} from './motion.js'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {G,finishGear} from './gearSurface.js'
import {attachKenneyGuns} from './weapons_kit.js'
import {attachNpcHumanHead} from './human.js'
const {sin,cos,PI}=Math
export {weapons} from './equipment.js'
const hardware=finishGear(new T.MeshStandardMaterial({vertexColors:true}))

function bone(parent,x=0,y=0,z=0){
 const node=new T.Group()
 parent.add(node)
 node.position.set(x,y,z)
 return node
}
function parts(node,detailed,material=fabric){
 const list=[]
 let kind=material===hardware?G.polymer:S.cloth,baseCount=0
 function use(next){kind=next}
 function detail(){baseCount=list.reduce((n,g)=>n+g.index.count,0)}
 function add(geo,hex,x=0,y=0,z=0,angle=0){
   geo.rotateX(angle)
   geo.translate(x,y,z)
   if(material===hardware&&geo.index)geo=geo.toNonIndexed()
   list.push(panel(geo,hex,kind))
 }
 function oval(color,x,y,z,w,h,d,angle=0){
   add(new T.SphereGeometry(1,detailed?18:9,detailed?12:6).scale(w,h,d),color,x,y,z,angle)
 }
 function box(color,x,y,z,w,h,d,angle=0){
   const geometry=material===hardware&&Math.min(w,h,d)>.008?
    new RoundedBoxGeometry(w,h,d,1,.004):new T.BoxGeometry(w,h,d)
   add(geometry,color,x,y,z,angle)
 }
 // Tailored rings with small changes in tension at seams, elbows and knees.
 function form(color,rings,fold=0){
   const k=detailed?24:10
   const pts=[],idx=[]
   rings.forEach(([y,w,d,cz=0,cx=0],j)=>{
    for(let i=0;i<k;i++){
     const a=i/k*2*PI
     const r=1+fold*(sin(5*a+j*.7)+.52*cos(9*a-j*.18))
     pts.push(cx+cos(a)*w*r,y,cz+sin(a)*d*r)
     const q=j*k+i,l=j*k+(i+1)%k
     if(j)idx.push(q-k,q,l,l,l-k,q-k)
    }
   })
   const base=(rings.length-1)*k
   for(let i=1;i<k-1;i++)idx.push(0,i,i+1,base,base+i+1,base+i)
   const geom=new T.BufferGeometry()
   geom.setAttribute('position',new T.Float32BufferAttribute(pts,3))
   geom.setIndex(idx)
   geom.computeVertexNormals()
   add(geom,color)
 }
 function finish(){
   const mesh=new T.Mesh(mergeGeometries(list),material)
   node.add(mesh)
   return {mesh,baseCount}
 }
 return {oval,form,box,add,use,detail,finish}
}

function makeGuns(grip){
 const ink=0x191c24
 const guns=[]
 for(let k=1;k<=3;k++){
   const gun=bone(grip),p=parts(gun,true,hardware)
   const length=[0,.222,.43,.67][k]
   p.box(ink,0,0,0,.041,.142,.071,-.21)
   const long=k!==1
   const slide=long?0x3b4048:0x484d54
   p.box(0x23262b,0,.026,-length*.36,.05,.033,length)
   p.use(G.steel)
   p.box(slide,0,.059,-length*.36,.052,.042,length)
   p.box(0x14191e,0,.057,.14*length,.039,.034,.012)
   p.box(0x656971,0,.056,.14*length+.006,.026,.021,.005)
   p.box(0x282c2e,0,.083,.005,.046,.009,.029)
   for(const side of [-1,1]){
    p.box(0x1c1e22,side*.014,.092,.008,.014,.018,.018)
    p.use(G.paint)
    p.oval(0xb9eddb,side*.014,.094,.017,.0028,.0028,.001)
    p.use(G.steel)
    p.box(0x222735,side*.026,.041,-length*.35,.003,.006,length*.84)
    for(let j=0;j<7;j++)p.box(ink,side*.026,.061,.019-.006*j,.003,.029,.003,-.26)
    p.oval(0x64696e,side*.027,.027,-.019,.002,.005,.005)
   }
   p.box(0x27282a,0,.081,-.058,.034,.004,.062)
   p.box(0x77797d,.005,.083,-.057,.022,.002,.051)
   p.box(ink,0,.091,-length*.804,.008,.023,.017)
   p.use(G.paint)
   p.oval(0xebaa40,0,.095,-length*.802+.009,.002,.002,.001)
   if(long){
    p.use(G.steel)
    for(let j=0;j<13;j++)p.box(0x1f2328,0,.082,-.102-j*.016,.038,.01,.009)
    for(let j=0;j<8;j++)p.box(0x15171d,-.026,.059,-.134-j*.023,.004,.017,.012)
    p.box(0x4b4c4b,0,.101,-.103,.056,.026,.072)
    for(const s of [-1,1])p.box(ink,s*.027,.134,-.103,.009,.053,.026)
    p.box(ink,0,.161,-.103,.06,.009,.026)
   }
   if(k>1){
    p.use(k===3?G.wood:G.polymer)
    p.box(k===3?0x824232:ink,0,.015,.152,.062,.059,.205,-.12)
    p.use(G.steel)
    p.box(ink,0,.049,-length*.89,.041,.044,.143)
    p.use(k===2?G.polymer:G.wood)
    if(k===2)p.box(ink,0,-.035,-.146,.038,.189,.054)
    else p.box(0x8f4e30,0,.013,-.338,.073,.047,.198)
   }
   fittings(p,k)
   p.finish()
   guns.push(gun)
 }
 attachKenneyGuns(grip,guns)
 for(let k=4;k<=6;k++){
  const p=parts(guns[k-1],true,hardware)
  fittings(p,k)
  p.finish()
 }
 // Each handheld prop shares one material and one merged draw with its fittings.
 // Local -Z points along the sight line, +Y is up.
 const brass=0xeabc62,wood=0x884a2b,teal=0x297372,steel=0xaeb9bf
 function prop(build){
   const root=bone(grip),p=parts(root,false,hardware)
   const tube=(color,y,z,h,r,tip=r,tilt=0,x=0)=>{
     p.add(new T.CylinderGeometry(tip,r,h,10),color,x,y,z,tilt)
   }
   build(p,tube)
   p.finish()
   guns.push(root)
 }
 prop((p,tube)=>{
   p.use(G.wood)
   tube(wood,0,0,.35,.023)
   for(const s of [-1,1]){
     tube(brass,s*.153,0,.024,.025)
     tube(wood,s*.327,.055,.33,.019,.016,s*.34)
     tube(ink,s*.56,.129,.17,.014,.012,s*.22)
     tube(teal,s*.662,.137,.06,.011,.012,-s*.32)
   }
   tube(steel,0,.127,1.36,.0017)
   tube(brass,.045,-.23,.73,.004,.004,-PI/2,.026)
   tube(steel,.045,-.622,.058,.016,0,-PI/2,.026)
 })
 prop((p,tube)=>{
   p.use(G.wood)
   const tilt=.46
   for(const [y,h,r,t,c] of [[.27,.62,.018,.032,wood],[0,.18,.021,.021,ink],
       [-.107,.022,.025,.025,brass],[.11,.014,.023,.023,brass],[.55,.027,.033,.033,brass]]){
     tube(c,y*cos(tilt),-y*sin(tilt),h,r,t,-tilt)
   }
 })
 prop((p,tube)=>{
   const pole=(color,z,h,r,t=r)=>tube(color,z*.34,-z*.94,h,r,t,-1.224)
   pole(0xba8651,.012,.42,.021)
   pole(ink,.995,1.63,.014,.003)
   for(const z of [.18,.26,.54,1.12,1.55,1.79])pole(brass,z,.027,.018-z*.006)
   p.use(G.steel)
   tube(steel,-.025,-.117,.13,.007)
   p.add(new T.CylinderGeometry(.049,.049,.055,14).rotateZ(PI/2),teal,0,-.083,-.12)
   p.add(new T.CylinderGeometry(.036,.036,.059,14).rotateZ(PI/2),brass,0,-.083,-.12)
 })
 prop((p,tube)=>{
   p.use(G.steel)
   tube(ink,0,0,.225,.024,.024,-PI/2)
   for(const z of [.1,.082,.064,-.08])tube(teal,0,z,.008,.026,.026,-PI/2)
   tube(ink,0,-.139,.083,.024,.046,-PI/2)
   tube(brass,0,-.177,.014,.047,.047,-PI/2)
   p.use(G.paint)
   tube(0xfff5c4,0,-.186,.008,.041,.041,-PI/2)
 })
 // A compact programmatic machete keeps the extra melee weapon in the same
 // shared prop batch as the bow, club, rod and torch.
 prop((p,tube)=>{
   p.use(G.wood)
   tube(wood,0,0,.29,.025,.026,-PI/2)
   p.use(G.steel)
   p.add(new T.BoxGeometry(.055,.72,.018),steel,.0,.34,-.02,.18)
   p.add(new T.BoxGeometry(.11,.28,.026),0x53636a,.0,.68,-.02,-.12)
   p.use(G.paint)
   p.add(new T.BoxGeometry(.02,.44,.006),0xc88a48,-.014,.37,-.035,.18)
  })
 return guns
}
const looks=new Map()
const skip=()=>{}
let crowdSkinPool=null
// The runtime installs the optional Rocketbox pool after the hero bundle has
// decoded. Unit tests and older exports leave this unset and keep the proven
// procedural actor path unchanged.
export function setCrowdSkinPool(pool){crowdSkinPool=pool||null}
export function makeActor(index=0,role=''){
 if(index===0){
  const grip=new T.Group()
  const guns=makeGuns(grip)
  for(const gun of guns)gun.visible=false
  return {root:new T.Group(),grip,carry:new T.Group(),guns}
 }
 if(crowdSkinPool)return crowdSkinPool.create(index,role)
 if(typeof ALL_REALISTIC!=='undefined'&&ALL_REALISTIC)throw Error('写实人群模型未加载')
 else return makeSampleActor(index,role)
}
function makeSampleActor(index,role){
 // Share identical pieces across jobs and both legs. Only the torso needs
 // the full outfit ID. Independent mesh transforms stay on each actor.
 const details=[]
 function wardrobe(node,key,kind=S.cloth){
   if(looks.has(key)){
     const {near,far}=looks.get(key)
     return {box:skip,oval:skip,form:skip,add:skip,use:skip,detail:skip,cached:true,finish(){
       const mesh=new T.Mesh(near,fabric)
       node.add(mesh)
       if(far)details.push({mesh,near,far})
     }}
   }
   const p=parts(node,false),finish=p.finish
   p.use(kind)
   p.finish=()=>{
     const {mesh,baseCount}=finish(),near=mesh.geometry
     // The far view shares buffers, never a mutable draw range. Close trim
     // is appended at the end of the regular torso, sleeve or shoe batch.
     const far=baseCount?new T.BufferGeometry():null
     if(far){
       for(const [name,attr] of Object.entries(near.attributes))far.setAttribute(name,attr)
       far.setIndex(near.index)
       far.setDrawRange(0,baseCount)
       details.push({mesh,near,far})
     }
     looks.set(key,{near,far})
   }
   return p
 }
 const root=new T.Group()
 const pelvis=bone(root,0,.9,0)
 const chest=bone(pelvis)
 const head=bone(chest,0,.552,-.018)
 const legs=[],arms=[]
 const pick=list=>list[index%list.length]
 const skin=pick([0xc98862,0xc68d6d,0xf0b78f,0xdfa17a,0xd3936d])
 const hair=pick([0x211d1e,0x322425,0x201818,0x141419])
 const uniform=role==='patrol',rider=role==='rider'
 const hat=role!=='angler'&&!rider&&(uniform||role==='cook'||index%5===2)
 const coat=uniform?0x1b2845:rider?0xdb762a:pick([0x92291c,0x41706e,0xd4bd9e,0xefc246,0x59557a,0x212535,0xa24f33,0xcd7774,0x527898,0xded7d2,0x292829])
 const jeans=uniform?0x172335:pick([0x222936,0x303642,0x444655,0x39436a,0x563f36,0x6a859f])
 const ivory=0xffeccf, ink=0x191c24
 const torso=wardrobe(chest,'torso:'+index+':'+(role==='angler'?'':role))
 torso.form(coat,[[-.024,.173,.132],[.043,.196,.151],[.071,.197,.149],[.103,.184,.134],[.14,.191,.142],[.25,.20,.151],[.366,.217,.154],[.443,.224,.133],[.476,.204,.113],[.503,.155,.096],[.528,.084,.078]],.022)
 torso.form(ink,[[-.042,.185,.137],[.006,.195,.147]],.017)
 torso.use(S.skin)
 torso.oval(skin,0,.54,.001,.065,.098,.062)
 torso.use(S.cloth)
 if(index%4===2||rider){
  torso.use(S.pack)
  torso.oval(0x40362f,0,.235,.168,.176,.217,.094)
  torso.box(0x916646,0,.166,.243,.239,.141,.043)
  for(const s of [-1,1])torso.box(0x543d31,s*.117,.311,-.115,.036,.337,.035,.1)
 }else if(index%3===1){
  torso.form(jeans,[[-.495,.271,.197],[-.22,.224,.16],[.052,.202,.147]],.075)
 }else{
  torso.form(0xd1c5a5,[[.414,.223,.145],[.429,.221,.14]])
 }
 torso.use(S.denim)
 torso.oval(jeans,0,-.028,0,.182,.094,.128)
 torso.use(S.cloth)
 outfit(torso,index,coat,ink,ivory)
 tailor(torso,role,index,coat,ink,ivory)
 torso.finish()
 const capColor=role==='cook'?ivory:coat
 const face=wardrobe(head,'face:'+index+':'+coat+':'+(hat?capColor:0),S.skin)
 face.form(skin,[[.013,.035,.046,-.038],[.042,.06,.076,-.021],[.096,.076,.093,-.006],[.16,.081,.092],[.219,.061,.068],[.241,.016,.018]])
 face.use(S.hair)
 face.oval(hair,0,.169,.026,.087,.084,.092)
 face.oval(hair,0,.213,-.034,.089,.04,.064,.14)
 face.use(S.skin)
 face.oval(skin,0,.099,-.113,.016,.032,.019)
 face.box(0x844437,0,.054,-.113,.047,.006,.004)
 for(const s of [-1,1]){
  face.use(S.skin)
  face.oval(skin,.08*s,.116,.007,.013,.028,.017)
  face.oval(0xfff4e2,.037*s,.132,-.103,.015,.007,.006)
  face.oval(hair,.037*s,.132,-.109,.006,.006,.004)
  face.use(S.hair)
  face.oval(hair,.089*s,.174,-.017,.014,.059,.058)
 }
 if(hat){
   face.use(S.cloth)
   face.oval(capColor,0,.239,0,.118,.079,.131)
   face.oval(capColor,0,.207,-.127,.107,.013,.101)
 }else if(index%3===1){
   face.oval(hair,0,.077,.076,.109,.19,.072,-.12)
 }
 portrait(face,index,hair,skin,coat,hat)
 face.finish()
 const lowPolyFace=head.children.at(-1)
 const npcHead=attachNpcHumanHead(head,lowPolyFace,index,skin,hair,index%3===1)
 if(hat){
   const cap=makeCap(capColor,uniform)
   cap.position.y=-.035
   npcHead.group.add(cap)
 }else if(index%3===1&&role!=='angler'){
   const knot=wardrobe(npcHead.group,'knot:'+hair+':'+coat,S.hair)
   knot.oval(hair,0,.113,.111,.054,.056,.053,-.2)
   knot.oval(hair,0,.079,.119,.035,.052,.032,.27)
   knot.use(S.cloth)
   knot.oval(coat,0,.091,.124,.042,.009,.039)
   knot.finish()
 }
 const helmet=bone(head)
 helmet.visible=false
 if(index>=7&&index<12){
   const shell=wardrobe(helmet,'helmet',S.helmet)
   shell.oval(ink,0,.185,.002,.148,.162,.166)
   shell.oval(0xeadfcf,0,.196,.003,.147,.159,.167)
   shell.oval(ink,0,.203,-.137,.143,.022,.104)
   for(const s of [-1,1]){
     shell.oval(ink,s*.117,.117,.011,.033,.078,.063)
     shell.oval(0xa61b1a,s*.143,.164,.011,.011,.029,.029)
   }
   shell.box(0xaf251b,0,.19,.171,.075,.024,.005)
   shell.use(S.sole)
   shell.form(ink,[[.147,.143,.158,.002],[.155,.146,.164,.002]])
   shell.use(S.metal)
   for(const s of [-1,1])shell.box(0xc0c7c5,.07*s,.175,.151,.037,.014,.008)
   shell.finish()
 }
 for(const s of [-1,1]){
   const hip=bone(pelvis,s*.096,0,0)
   const knee=bone(hip,0,-.417,0)
   const foot=bone(knee,0,-.403,0)
   const thigh=wardrobe(hip,'thigh:'+jeans,S.denim)
   thigh.form(jeans,[[-.78,.059,.065],[-.76,.064,.07],[-.737,.059,.063],
    [-.706,.067,.069,.005],[-.65,.064,.068,.012],[-.558,.075,.084,.018],
    [-.496,.071,.077,.013],[-.45,.068,.074],[-.417,.073,.081,-.01],
    [-.39,.075,.079,-.006],[-.357,.072,.075],[-.314,.077,.086],
    [-.24,.085,.097,-.005],[-.133,.095,.114],[-.053,.101,.124],[.021,.093,.12],[.054,.08,.093]],.021)
   thigh.finish()
   const shoe=wardrobe(foot,'shoe:'+s,S.shoe)
   if(!shoe.cached){
     shoe.add(last(s),ivory)
     shoe.use(S.sole)
     shoe.add(last(s,true),0x363539)
   }
   shoe.detail()
   shoe.use(S.cloth)
   for(let j=0;j<3;j++)shoe.box(0xb1a799,0,.036-j*.015,-.049-j*.017,.053,.005,.007,-.6)
   shoe.finish()
   legs.push({hip,knee,foot,s})
   const shoulder=bone(chest,s*.201,.432,0)
   const elbow=bone(shoulder,0,-.302,0)
   const hand=bone(elbow,0,-.29,0)
   const upper=wardrobe(shoulder,'upper:'+coat+':'+(uniform||rider))
   upper.form(coat,[[-.572,.045,.046],[-.54,.051,.052],[-.484,.053,.054],
    [-.41,.064,.068,-.006],[-.359,.066,.07],[-.33,.062,.066,.005],
    [-.303,.064,.073,.009],[-.272,.067,.069,.004],[-.237,.062,.065],
    [-.166,.073,.08,-.006],[-.074,.076,.083],[0,.077,.085],[.032,.064,.067],
    [.053,.046,.047],[.062,.018,.021]],.021)
   if(uniform||rider)upper.form(uniform?0x96afc2:ivory,[[-.178,.076,.084],[-.155,.077,.084]])
   upper.form(ink,[[-.589,.042,.044],[-.547,.051,.054]])
   upper.detail()
   upper.form(0x77706a,[[-.555,.051,.055],[-.551,.052,.056]])
   upper.finish()
   const bag=index%4===3&&s===1&&index>11?(index%3?0xd6ad79:0x952929):0
   const fist=wardrobe(hand,'hand:'+s+':'+skin+':'+bag,S.skin)
   if(bag&&!fist.cached){
     fist.use(S.pack)
     for(const side of [-1,1]){
       const pts=[[-.1,-.20],[-.055,-.085],[0,-.037],[.055,-.085],[.1,-.20]].map(([z,y])=>
         new T.Vector3(side*(-y-.037)*.43,y,z))
       fist.add(new T.TubeGeometry(new T.CatmullRomCurve3(pts),10,.005,4),0x9a734c)
     }
     fist.use(S.paper)
     fist.add(paperBag(.153,.255,.26),bag,0,-.307,0)
     fist.box(0xc6a16b,0,-.419,0,.155,.031,.262)
     fist.box(ivory,.077,-.29,0,.003,.064,.081)
   }
   fist.use(S.skin)
   fist.form(skin,[[-.111,.014,.036,-.002,-s*.006],[-.086,.024,.043],[-.04,.026,.047],[.016,.029,.033]])
   fist.oval(skin,-s*.017,-.064,-.042,.015,.041,.016,.36)
   fist.detail()
   // Independent, tapered fingers with a relaxed inward curl.
   for(let k=0;k<4;k++){
     const z=-.03+k*.019,y=-.168+[.012,0,.006,.022][k]
     fist.form(skin,[[y,.006,.006,z,-s*.024],[y+.014,.01,.008,z,-s*.017],
       [-.11,.012,.009,z,-s*.005],[-.087,.013,.01,z]],0)
   }
   fist.finish()
   arms.push({shoulder,elbow,hand,s})
 }
 const dress=wardrobeRig(index+':'+role,root,pelvis,chest,head,legs,arms,details)
 let close=true,externalHelmet=false,ready=false
 function syncHead(){
   npcHead.setHeadLod(close,externalHelmet||helmet.visible)
   dress(close&&!externalHelmet&&!helmet.visible)
   lowPolyFace.visible=false
   ready=true
 }
 function setHeadLod(near,helm=false){
   if(ready&&close===!!near&&externalHelmet===!!helm)return
   if(close!==!!near){
     close=!!near
     for(const d of details)d.mesh.geometry=close?d.near:d.far
   }
   externalHelmet=!!helm
   syncHead()
 }
 const grip=bone(arms[1].hand)
 const guns=[]
 function pose(t,phase,speed,ride,gun,aim,kick,jump,turn=0){
  const walk=Math.min(1,speed/1.7),run=Math.min(1,Math.max(0,speed-2.2)/2.5)
  pelvis.position.y=ride?.87:.9-.047*walk*Math.abs(sin(phase))+.006*sin(3*t)
  pelvis.position.z=ride?.175:0
  chest.rotation.x=ride?-.19:-run*.23-.048*walk-.035*jump
  chest.rotation.y=ride?turn*.13:gun&&aim?.26:-.156*walk*cos(phase)
  chest.rotation.z=ride?turn*.15:.035*walk*sin(phase)
  head.rotation.x=-chest.rotation.x*.74
  head.rotation.y=-chest.rotation.y+.061*sin(t*1.8)*(1-walk)
  if(!ready||helmet.visible!==!!ride){helmet.visible=!!ride;syncHead()}
  npcHead.blink(t)
  for(const {hip,knee,foot,s} of legs){
    const step=sin(phase)*s
    const lift=Math.max(0,cos(phase)*s)
    const bend=(.1+lift*(.71+.66*run))*walk
    hip.rotation.x=ride?1.312:(step*(.44+.31*run)+.12)*walk+.46*bend+jump*(s>0?.83:.2)
    knee.rotation.x=ride?-1.605:-bend-.65*jump
    foot.rotation.x=-(hip.rotation.x+knee.rotation.x)*.87-.25*lift*walk
    hip.rotation.z=ride?s*.139:s*(.035+.026*walk)
  }
  for(const {shoulder,elbow,hand,s} of arms){
   const armed=gun&&(s>0||aim||gun>1)
   shoulder.rotation.z=s*(ride?.12:.127)
   shoulder.rotation.y=0
   shoulder.rotation.x=-s*sin(phase)*(.42+.23*run)*walk-.13-.35*run
   elbow.rotation.x=.23+.71*run
   if(ride&&!(s>0&&armed&&aim)){
     shoulder.rotation.x=.37
     elbow.rotation.x=1.16
   }else if(armed){
     shoulder.rotation.x=(aim?1.27:.11)+kick*.18
     elbow.rotation.x=aim?.43:.83
     shoulder.rotation.y=s>0?-.24:-.72
     if(!aim&&s>0)shoulder.rotation.z=.37
     if(s<0)elbow.rotation.x+=.43
   }else if(kick>0&&s>0){
     shoulder.rotation.x=kick*1.65
     elbow.rotation.x=.37
   }
   hand.rotation.set(0,0,0)
  }
  grip.rotation.x=-arms[1].shoulder.rotation.x-arms[1].elbow.rotation.x+(aim?.04:-.63)+kick*.1
  grip.rotation.y=aim?-.045:0
  guns.forEach((g,i)=>g.visible=(!ride||aim)&&i+1===gun)
 }
 root.rotation.order='YXZ'
 const carry=bone(arms[0].hand)
 function carryPose(kind,eat){
   const {shoulder,elbow}=arms[0]
   const bag=kind==='bag'
   shoulder.rotation.x=bag?.05:.36+eat*.53
   shoulder.rotation.z=-.24+eat*.18
   shoulder.rotation.y=.22+eat*.21
   elbow.rotation.x=bag?.06:1.16+eat*.82
   carry.rotation.set(-shoulder.rotation.x-elbow.rotation.x+eat*.45,0,-shoulder.rotation.z)
   carry.position.set(-.028,-.045,-.026)
 }
 function posture(fall,flinch,windup,speaking,alert=0){
   root.rotation.x=fall*1.53
   chest.rotation.x+=flinch*.42-windup*.15
   chest.rotation.y+=windup*.52
   if(speaking)head.rotation.x+=.08*sin(speaking*12)
   if(fall>0){
     pelvis.position.y-=.70*fall
     pelvis.position.z=-.17*fall
     chest.rotation.x-=.17*fall
     head.rotation.x+=.23*fall
     for(const {hip,knee,s} of legs){
       hip.rotation.z+=s*.17*fall
       hip.rotation.x+=(s<0?.44:.17)*fall
       knee.rotation.x-=(s<0?.76:.25)*fall
     }
     for(const {shoulder,elbow,s} of arms){
       shoulder.rotation.z+=s*(s>0?.67:1.12)*fall
       shoulder.rotation.x=.08
       elbow.rotation.x=.33*fall
     }
   }else if(windup>0||flinch>0){
     for(const {shoulder,elbow,s} of arms){
       shoulder.rotation.x+=(s>0?.21:.85)*windup+.32*flinch
       elbow.rotation.x+=1.42*windup+.77*flinch
     }
   }else if(alert>0){
     chest.rotation.x-=.1*alert
     chest.rotation.y+=.28*alert
     for(const {shoulder,elbow,s} of arms){
       shoulder.rotation.x+=(s>0?.95:.78)*alert
       elbow.rotation.x+=(s>0?1.15:1.05)*alert
       shoulder.rotation.y+=s*-.22*alert
     }
   }
 }
 return motionRig({root,pose,grip,head,guns,posture,carry,carryPose,dye:skip,setHeadLod},pelvis,null,
   [chest,...arms.flatMap(a=>[a.shoulder,a.elbow]),...legs.flatMap(l=>[l.hip,l.knee,l.foot])])
}
