import * as T from 'three'
import {rise} from './armory.js'
import {glass as viewGlass} from './seaWindow.js'
import {buildStair,makeArmory} from './armoryMesh.js'
import {batch,finish} from './batches.js'
import {mountTelevision} from './tvScreen.js'
import {loungeProps,shelfBook} from './homeProps.js'
import {cooler,pendants,yard,sofa,porchPosts} from './homeLayout.js'
import {offsetX,offsetZ,rampDepth,rampHeight,doorHalf} from './portGround.js'

// Small radiused edges for upholstery, enamel and pillows. Stay indexed so
// soft and hard surfaces can share the same draw and grain texture.
function rounded(w,h,d,r){
 const g=new T.BoxGeometry(w,h,d,3,3,3)
 const p=g.attributes.position,n=g.attributes.normal,v=new T.Vector3()
 const half=new T.Vector3(w,h,d).multiplyScalar(.5)
 r=Math.min(r,w*.48,h*.48,d*.48)
 const core=half.clone().addScalar(-r),limit=core.clone().negate(),c=new T.Vector3()
 for(let i=0;i<p.count;i++){
   v.fromBufferAttribute(p,i)
   for(const k of ['x','y','z'])if(Math.abs(v[k])<half[k]*.85)v[k]=Math.sign(v[k])*core[k]
   c.copy(v).clamp(limit,core)
   v.sub(c).normalize()
   n.setXYZ(i,v.x,v.y,v.z)
   v.multiplyScalar(r).add(c)
   p.setXYZ(i,v.x,v.y,v.z)
 }
 return g
}
export function makeHome(group,bay,cover){
 const root=new T.Group()
 root.name='恶搞之家'
 root.position.set(bay.x,bay.y,bay.z)
 group.add(root)
 const shell=batch(),lit=batch(),outside=batch()
 const afterBook=shelfBook(shell)
 const {box:B,add}=shell
 const {PI}=Math,oak=0xb97446,walnut=0x70432e,pale=0xe9bb80,ivory=0xffedc8,
   linen=0xf7e6c9,mint=0x86b4a6,deep=0x16404a,sea=0x266573,clay=0xc15135,
   ink=0x1d2b32,brass=0xe3aa4d,milk=0xf5f3e6,iron=0x384b52,glass=0x7bc2ca
 const C=(x,y,z,r,h,color,r2=r,rx=0,rz=0,b=shell)=>b.add(new T.CylinderGeometry(r,r2,h,12),x,y,z,color,rx,0,rz)
 const S=(x,y,z,w,h,d,color,rz=0,ry=0,rx=0,b=shell)=>b.add(new T.SphereGeometry(1,10,6).scale(w/2,h/2,d/2),x,y,z,color,rx,ry,rz)
 const R=(x,y,z,w,h,d,color,r=.06,rx=0,rz=0)=>add(rounded(w,h,d,r),x,y,z,color,rx,0,rz)
 const signs=[-1,1],{w,d}=bay
 function feet(x,z,a,l,h,r=.066){
   for(const i of signs)for(const j of signs)B(x+i*a,h/2,z+j*l,r,h,r,walnut)
 }
 function pot(x,y,z,s){
   C(x,y+.14*s,z,.21*s,.28*s,clay,.145*s)
   C(x,y+.271*s,z,.224*s,.06*s,pale)
   C(x,y+.304*s,z,.19*s,.015*s,walnut)
   for(let i=0;i<8;i++){
     const a=i*PI/4,r=i%2?.15:.09
     S(x+Math.cos(a)*r*s,y+(i%2?.47:.61)*s,z+Math.sin(a)*r*s,.12*s,(i%2?.55:.72)*s,.18*s,[0x35865c,0x82a75b,0x1f6050][i%3],0,-a,0)
   }
 }
 function lamp(x,y,z){
   C(x,y+.03,z,.137,.05,brass)
   C(x,y+.23,z,.023,.38,walnut)
   C(x,y+.4,z,.13,.24,ivory,.22,0,0,lit)
   C(x,y+.277,z,.224,.02,brass)
 }
 function books(x,y,z,n){
   for(let j=0;j<n;j++){
     const h=.22+.027*(j*3%5)
     B(x+j*.065,y+h/2,z,.061,h,.215,[sea,clay,pale,mint,walnut][j%5])
     B(x+j*.065,y+.061,z+.11,.053,.016,.01,ivory)
   }
 }
 function mat(x,z,a,l,col,border,y=.016){
   B(x,y,z,a,.012,l,col)
   for(const k of signs){
     B(x+k*(a*.5-.09),y+.008,z,.034,.006,l-.13,border)
     B(x,y+.008,z+k*(l*.5-.09),a-.13,.006,.034,border)
   }
 }
 // Reclaimed planks and whitewashed panels within the original metal shell.
 B(0,-.062,0,w,.12,d,walnut)
 for(let i=0;i<37;i++){
   const a=w/37
   B(-w/2+(i+.5)*a,0,0,a-.007,.014,d,[0xb77f55,0xc99063,0xb7805c,0xc78e62,0xc1895b][i%5])
   for(let j=-1;j<=1;j++)B(-w/2+(i+.5)*a,.007,3.1*j+(i%4-2)*.67,a,.002,.011,walnut)
 }
 buildStair(shell,lit,w,d)
 for(const s of signs){
   const end=s*(d/2-.105)
   B(s*(w/2-.12),1.83,0,.2,3.66,d,linen)
   B(s*(w/2-.24),.46,0,.06,.92,d,sea)
   B(s*(w/2-.24),.95,0,.09,.06,d,oak)
   B(0,3.12,end,w,1.06,.18,linen)
   B(0,2.62,end,4.06,.16,.35,walnut)
   for(const k of signs){
     B(k*(w/4+.89),1.35,end,w/2-1.78,2.7,.2,linen)
     B(k*(w/4+.89),.37,end-s*.12,w/2-1.78,.74,.08,sea)
     B(k*(w/4+.89),.78,end-s*.12,w/2-1.78,.066,.12,oak)
     B(k*1.8,1.31,s*4.52,.34,2.62,.55,walnut)
     B(k*1.8,1.19,s*4.223,.146,.215,.058,milk)
     lit.box(k*1.8,1.22,s*4.19,.081,.073,.014,0x79ffb3)
     // Paired pocket doors, left open on their industrial rails.
     B(k*2.4,1.27,end+s*.21,1.37,2.52,.11,deep)
     for(let j=0;j<5;j++)B(k*(1.86+j*.26),1.27,end+s*.28,.203,2.41,.044,sea)
     B(k*1.92,1.14,end+s*.34,.055,.38,.061,brass)
   }
   const ramp=new T.PlaneGeometry(2*doorHalf,rampDepth,8).rotateX(-PI/2),p=ramp.attributes.position
   for(let j=0;j<p.count;j++)p.setY(j,rampHeight(bay,bay.x+p.getX(j),s,.5+s*p.getZ(j)/rampDepth)-bay.y+.007)
   ramp.computeVertexNormals()
   add(ramp,0,0,s*(d+rampDepth)/2,iron)
   mat(0,s*3.78,2.4,1.05,deep,brass)
   // Glazed wood sashes with separate indoor and outdoor reveals.
   for(const k of signs)for(const face of signs){
     const x=k*4.59,z=end+face*.27
     B(x,1.41,z,2.67,1.29,.15,walnut)
     for(let j=-1;j<=1;j++){
       lit.box(x+j*.835,1.41,z+face*.084,.773,1.1,.022,0xffdfa2)
       B(x+j*.835,1.54,z+face*.116,.8,.048,.077,walnut)
     }
     B(x,.78,z,2.84,.09,.47,oak)
     B(x,2.06,z,2.87,.102,.39,oak)
     if(face===-s)for(const l of signs)for(let j=0;j<4;j++)
       B(x+l*(1.13+.088*j),1.39,z+face*(.16+.034*(j%2)),.103,1.38,.093,j%2?ivory:pale)
   }
 }
 for(const [x,z] of pendants){
   C(x,3.56,z,.018,1.2,ink)
   C(x,3.01,z,.12,.3,deep,.424)
   C(x,2.85,z,.43,.04,brass)
   C(x,2.815,z,.395,.035,0xffecb3,.32,0,0,lit)
 }
 // Front garden, kept short of the waterfront traffic lane.
 for(const [x,z,a,l] of yard){
   B(x,.112,z,a,.565,l,walnut)
   B(x,.37,z,a+.05,.07,l+.05,oak)
   const n=a>1?10:2
   for(let i=0;i<n;i++){
     const u=x+a*((i+.5)/n-.5),v=z+l*((i+.5)/n-.5)
     S(u,.48,v,.44,.32,.42,i%2?0x3b7755:0x729442)
     S(u,.611,v,.123,.118,.128,i%3?0xf18a52:ivory)
   }
 }
 for(const s of signs){
   const x=s*2.55,z=5.5
   C(x,2.63,z,.016,.39,ink)
   S(x,2.16,z,.53,.6,.53,0xfb4126,0,0,0,outside)
   for(let i=-2;i<=2;i++)C(x,2.16+i*.086,z,.267-i*i*.01,.014,0xd2722c)
   for(const k of signs)C(x,2.16+k*.28,z,.148,.061,brass)
   C(x,1.74,z,.035,.24,clay,.062)
   for(let j=0;j<3;j++)B(s*4.42,.096,5.31+j*.129,3.31,.04,.12,oak)
   for(const k of signs)B(s*4.42+k*1.38,-.04,5.44,.129,.29,.33,walnut)
   pot(s*3.66,.84,5.17,.73)
   pot(s*5.02,.84,5.17,.54)
 }
 // Timber porch with a shingled brow, a laundry line and a herb rack.
 // The end posts and trellises sit inside the planter edges.
 for(const [x,z,w,d,h] of porchPosts){
   B(x,h/2,z,w,h,d,walnut)
   for(const y of [.23,2.64])B(x,y,z,w+.045,.094,d+.043,brass)
   B(x,2.77,5.41,.15,.17,1.09,oak)
   B(x*.916,2.62,z,.103,.69,.124,oak,0,0,-Math.sign(x)*.76)
 }
 B(0,2.9,5.78,12.85,.15,.19,walnut)
 for(let j=0;j<40;j++)B((j-19.5)*.32,3,5.51,.312,.067,1.21,j%2?deep:sea,.12)
 for(const s of signs){
   B(s*6.24,1.42,5.7,.11,2.84,.1,oak)
   B(s*4.42,2.52,5.7,3.67,.031,.035,brass)
   for(let j=0;j<4;j++){
     const x=s*(3.24+.767*j)
     if(s<0){
       const h=j%2?.63:.84
       B(x,2.51-h/2,5.697,.52,h,.046,[ivory,clay,mint,pale][j],.025)
       for(const k of signs){
         B(x+k*.185,2.51,5.74,.034,.124,.039,oak)
         B(x,2.51-h+.12+k*.04,5.734,.518,.034,.024,sea)
         if(j%2)B(x+k*.32,2.32,5.7,.18,.244,.049,j===1?clay:pale,0,0,k*.19)
       }
     }else{
       for(const k of signs)B(x+k*.103,2.19,5.71,.012,.66,.017,walnut)
       pot(x,1.68,5.71,.65)
     }
   }
 }
 // A warm lamp over each threshold, with no panels or lettering.
 for(const s of signs){
   B(0,2.69,s*5.22,.74,.08,.28,walnut)
   outside.box(0,2.625,s*5.22,.65,.063,.21,0xffc777)
 }
 const exterior=shell.count
 // Partitions and casework all start at the collidable footprint.
 for(const [x,z,a,l,h,id] of bay.fittings){
   switch(id){
   case 'bedwall':case 'bathwall':case 'jamb':
     B(x,h/2,z,a,h,l,id==='bedwall'?0x96afa0:0xc4d6ce)
     for(const y of [.09,h-.06])B(x,y,z,a+.042,.126,l+.045,walnut)
     if(id==='bedwall'){
       // A three-panel print on the bedroom side, with a single setting sun.
       for(let i=-1;i<=1;i++){
         const u=x+i*.81
         B(u,1.68,z-.1,.744,1.26,.068,walnut)
         B(u,1.68,z-.14,.698,1.214,.02,ivory)
         B(u,1.68,z-.156,.622,1.114,.014,pale)
         if(i===0)C(u,1.908,z-.17,.18,.014,clay,.18,PI/2)
         for(let j=0;j<4;j++){
           const h=.086+.043*Math.cos(i+j*1.71)
           B(u,1.21+j*.099,z-.18+.003*j,.622,h,.015,[deep,sea,mint,0x6d989a][j])
         }
       }
       for(let i=-9;i<=9;i++)B(x+i*.27,.46,z-.09,.254,.704,.042,sea)
       B(x,.84,z-.12,a,.058,.083,oak)
     }
     break
   case 'screen':
     for(let i=-7;i<=7;i++)B(x,h/2,z+i*.154,a,h,.083,oak)
     B(x,h,z,a+.044,.12,l,walnut)
     break
   case 'bed':
     mat(x,z+.61,3.36,3.25,deep,pale)
     B(x,.19,z,a-.135,.34,l-.096,walnut)
     R(x,.428,z,a,.27,l,linen,.089)
     R(x,.563,z+.26,a+.025,.059,l-.56,sea,.028)
     for(let i=0;i<5;i++)B(x,.596,z+.66+i*.07,a,.008,i%2?.039:.019,i===2?clay:brass)
     for(const s of signs){
       R(x+s*.461,.601,z-.79,.916,.094,.422,milk,.046,-.069)
       B(x+s*.925,.601,z+.22,.019,.008,l-.62,mint)
     }
     break
   case 'headboard':
     B(x,h/2,z,a,h,l,walnut)
     for(let i=-3;i<=3;i++)R(x+i*.282,.94,z+.093,.274,.627,.124,0xb67747)
     break
   case 'lamp':
     B(x,.293,z,a,.55,l,oak);B(x,.562,z,a+.05,.062,l+.04,walnut)
     B(x,.37,z+.35,.53,.246,.03,pale);C(x,.366,z+.39,.031,.07,brass,.03,PI/2)
     lamp(x,.59,z)
     break
   case 'robe':
     B(x,h/2,z,a,h,l,walnut)
     for(const s of signs){
       B(x-.302,1.28,z+s*.515,.055,2.31,1.005,oak)
       B(x-.342,1.53,z+s*.515,.04,1.554,.79,pale)
       B(x-.394,1.08,z+s*.128,.069,.339,.034,brass)
       for(let j=0;j<4;j++)B(x-.352,.27+j*.082,z+s*.515,.045,.036,.743,walnut)
     }
     break
   case 'desk':
     feet(x,z,.82,.256,.74)
     B(x,.787,z,a,.101,l,oak)
     books(x-.53,.84,z-.146,9);lamp(x-.784,.841,z)
     for(const s of signs)B(x+.362+s*.122,.861,z+.092,.245,.021,.288,milk,0,0,s*.064)
     for(let i=0;i<4;i++)B(x+.48,.886,z+i*.041,.154,.005,.009,iron)
     B(x,1.59,z-.245,a,.072,.35,walnut);books(x-.73,1.627,z-.24,13);pot(x+.658,1.627,z-.26,.58)
     break
   case 'chair':case 'stool':{
     const stool=id==='stool',seat=z+(stool?.075:.108)
     feet(x,seat,.219,.157,.42,.054)
     R(x,.461,seat,a,.118,stool?.43:.39,stool?oak:sea)
     if(!stool)B(x,.683,z+.247,a,.434,.077,walnut)
     break
   }
   case 'tv':
     B(x,.287,z,a,.404,l,walnut)
     for(const s of signs){
       B(x+s*.954,.295,z+.277,.832,.31,.036,oak)
       B(x+s*.954,.36,z+.307,.17,.028,.04,brass)
       B(x+s*.665,.555,z,.12,.167,.21,ink)
     }
     B(x,.269,z+.284,.737,.091,.037,ink)
     // Slatted oak and inset brass trim behind the screen.
     B(x-.17,1.372,z-.294,2.69,2.12,.038,walnut)
     for(let i=0;i<29;i++)B(x-1.46+i*.092,1.372,z-.262,.074,2.11,.04,i%3?0x9d6145:0xaf7151)
     B(x-.17,2.426,z-.246,2.71,.027,.06,brass)
     B(x,1.267,z,2.37,1.346,.135,0x10191e)
     B(x,.617,z+.069,.105,.009,.006,brass)
     B(x,1.265,z+.071,2.29,1.259,.012,0x13202a)
     pot(x+1.285,.5,z,.63)
     break
   case 'shelf':
     B(x,.82,z-.07,a,1.64,.56,walnut)
     for(let i=0;i<4;i++){
       B(x,.23+.39*i,z+.28,.46,.34,.032,ink)
       books(x-.17,.059+.39*i,z+.31,i===3?5:6)
       B(x,.048+.39*i,z+.262,.544,.03,.244,oak)
     }
     break
   case 'side':
     B(x,.33,z,a,.66,l,sea)
     B(x,.67,z,a+.015,.051,l,oak)
     pot(x,.7,z-.61,.57)
     break
   case 'console':
     B(x,h/2,z,a,h,l,oak)
     B(x,h-.025,z,a+.03,.064,l+.027,walnut)
     books(x-.97,h+.008,z,7)
     lamp(x+1.14,h+.008,z)
     // Double picture frame behind the couch.
     for(const s of signs){
       B(x+s*.173,h+.172,z,.28,.33,.05,brass)
       B(x+s*.173,h+.172,z-.027,.245,.288,.012,sea)
       S(x+s*.173,h+.226,z-.039,.088,.088,.014,ivory)
     }
     break
   case 'sofa':
     feet(x,z,1.37,.31,.176)
     R(x,.24,z,a,.20,l,deep)
     for(let i=-1;i<=1;i++){
       R(x+i*.94,sofa.top-.106,z-.108,.928,.212,.79,0x377a7a,.089)
       R(x+i*.94,.756,z+.319,.929,.667,.266,0x2c6b6c,.103,.124)
     }
     for(const s of signs){
       R(x+s*1.53,.508,z,.26,.593,1,deep,.108)
       R(x+s*1.141,.699,z+.057,.443,.435,.16,s===1?clay:brass,.075,.19,.18*s)
     }
     break
   case 'tea':
     mat(x,z+.077,4.11,3.129,0x983f2c,pale)
     for(const k of signs)for(let i=-4;i<=4;i++)B(x+i*.38,.025,z+.077+k*1.236,.153,.005,.153,i%2?oak:ivory,0,PI/4)
     feet(x,z,.732,.289,.38)
     B(x,.16,z,a-.26,.05,l-.15,walnut)
     R(x,.411,z,a,.094,l,oak)
     for(let i=0;i<3;i++)B(x-.43,.205+i*.05,z,.39,.047,.31,[mint,clay,deep][i],0,i*.12)
     // A bamboo tea caddy and a small side dish.
     C(x+.62,.55,z-.19,.076,.18,sea)
     C(x+.62,.649,z-.19,.08,.028,brass)
     C(x+.586,.479,z+.123,.128,.038,milk,.088)
     for(let i=0;i<3;i++)C(x+.58+i*.022,.513+i*.027,z+.123,.061,.027,pale)
     break
   case 'catch':
     B(x-.074,1.69,z,.149,1.68,l,walnut)
     B(x+.02,1.69,z,.081,1.535,l-.14,deep)
     for(let i=-1;i<=1;i++){
       const k=i===0?1:.63,u=x+.173,y=1.665+i*.466,c=[0xca703c,0x73b2ad,0xffc768][i+1]
       S(u,y,z,.149,.41*k,1.39*k,c)
       S(u+.04,y-.061*k,z,.104,.239*k,1.25*k,ivory)
       add(new T.ConeGeometry(.24*k,.44*k,3).scale(.3,1,1),u,y,z-.791*k,c,PI/2)
       S(u+.064,y+.041*k,z+.5*k,.071,.079,.076,ink)
       S(u+.085,y-.056*k,z-.166*k,.072,.146*k,.391*k,c,0,0,.36)
     }
     break
   case 'trophy':
     B(x,1.31,z,a,1.776,.22,deep)
     for(const y of [.62,1.39,2.18])B(x,y,z,a,.074,l+.126,oak)
     books(x-1.23,.66,z+.119,12)
     for(let i=-1;i<=1;i++){
       const u=x+i*.805,y=1.427,r=i===0?.205:.157,c=i===-1?0xc3ced0:i===0?brass:0xd67b47
       B(u,y+.048,z+.104,.387,.096,.237,walnut)
       B(u,y+.048,z+.235,.205,.058,.019,brass)
       C(u,y+.189,z+.1,.046,.196,c,.099)
       C(u,y+.286+r*.67,z+.1,r,r*1.4,c,.054)
       for(const s of signs)add(new T.TorusGeometry(.09,.02,5,12),u+s*r*.892,y+.4,z+.104,c)
     }
     pot(x+1,.66,z+.107,.64)
     break
   case 'fridge':
     R(x,1.03,z,a-.06,2.06,l,milk)
     for(const k of [0,1]){
       R(x-.449,.56+k*.996,z,.164,.978,l-.042,0xc8d5ce)
       B(x-.566,.8+k*.549,z+.336,.083,.31,.059,ink)
     }
     for(let i=0;i<3;i++)B(x-.54,1.73-i*.165,z-.195,.026,.125,.204,i%2?clay:brass,(i-1)*.16)
     // Door-mounted water dispenser. The socket, grate and spout are
     // batched into the room, and share the moving cup's docking point.
     {
       const {x:u,z:v,spout,cup}=cooler
       R(u+.134,cup+.031,v,.047,.331,.238,iron,.016)
       R(u+.102,cup+.031,v,.019,.281,.203,deep,.009)
       R(u+.052,spout+.04,v,.196,.048,.219,sea,.012)
       C(u,spout+.012,v,.021,.032,iron)
       C(u,spout,v,.022,.009,brass)
       R(u+.05,cup-.085,v,.213,.024,.225,ink,.009)
       for(let j=-4;j<=4;j++)B(u+.037,cup-.074,v+j*.023,.176,.004,.01,iron)
       B(u-.047,spout+.042,v,.005,.009,.062,glass)
     }
     break
   case 'stove':
     B(x,.457,z,a-.1,.857,l,deep)
     B(x,.911,z,a,.071,l,ivory)
     for(let i=-2;i<=2;i++){
       const v=z+i*.605
       B(x-.404,.48,v,.06,.723,.57,sea)
       B(x-.453,.732,v,.044,.039,.256,brass)
       B(x+.213,2.165,v,.428,.83,.598,oak)
       B(x-.029,1.887,v,.05,.034,.236,brass)
     }
     B(x, .962,z-.59,.75,.047,1.23,ink)
     for(const i of [-1,1])C(x,.998,z-.59+i*.289,.212,.036,iron)
     C(x,1.118,z-.301,.218,.224,clay)
     C(x,1.245,z-.301,.214,.05,iron)
     C(x,1.299,z-.301,.038,.071,ink)
     B(x,.951,z+.852,.681,.037,.922,iron)
     B(x,.974,z+.852,.587,.021,.814,glass)
     C(x+.338,1.117,z+.852,.028,.376,iron)
     B(x+.235,1.307,z+.852,.233,.049,.044,iron)
     break
   case 'table':
     feet(x,z,.785,.402,.758,.088)
     R(x,.782,z,a,.097,l,pale)
     B(x,.836,z,.484,.012,l,clay)
     C(x,.884,z-.264,.181,.092,sea,.122)
     for(let j=0;j<4;j++)S(x+.094*Math.cos(1.57*j),.958,z-.264+.094*Math.sin(1.57*j),.134,.128,.119,j%2?0xec7523:brass)
     for(const k of signs){C(x+k*.592,.858,z,.174,.046,milk,.13);C(x+k*.592,.907,z-.287,.057,.148,mint)}
     break
   case 'sink':
     B(x,.46,z,a,.854,l,sea)
     B(x,.873,z,a+.026,.076,l+.047,milk)
     S(x,.957,z,.748,.142,.502,milk);C(x,1.051,z,.202,.008,glass)
     B(x,1.059,z+.237,.068,.275,.075,iron)
     B(x,1.19,z+.178,.068,.045,.183,iron)
     B(x,1.765,z+.271,1.04,.932,.093,brass)
     B(x,1.765,z+.218,.974,.852,.027,glass)
     break
   case 'wc':
     C(x,.211,z,.24,.388,milk,.169)
     S(x,.398,z+.03,.558,.226,.513,milk)
     R(x,.534,z+.03,.552,.056,.448,linen)
     R(x,.658,z-.276,.619,.683,.237,milk)
     C(x-.16,1.008,z-.206,.045,.017,iron)
     break
   case 'shower':
     B(x-.376,1.17,z,.097,2.12,.076,iron)
     B(x-.138,2.23,z,.54,.076,.072,iron)
     C(x+.06,2.182,z,.183,.069,iron)
     B(x-.376,1.214,z-.161,.056,.056,.356,iron)
     C(x-.298,1.214,z-.32,.081,.19,brass,.09,0,PI/2)
     for(let j=-1;j<=1;j++)B(x+.06,.03,z+j*.255,.851,.039,.22,mint)
     break
   case 'plant':pot(x,0,z,1.38);break
   }
 }
 for(let i=0;i<7;i++)for(let j=0;j<7;j++)B(-6.452+i*.416,.012,-4.446+j*.43,.409,.014,.422,(i+j)%2?0x87b2ab:milk)
 const setRange=loungeProps(root,shell,bay)
 const tv=mountTelevision(root,bay)
 const basic=new T.MeshBasicMaterial({vertexColors:true})
 const timber=finish(),room=new T.Group(),loft=makeArmory(room,timber,lit)
 // One continuous glass sheet and a polished bronze cap. Only the
 // exposed part is drawn above the sill.
 const {half,z:plane,h}=viewGlass
 const pane=new T.Mesh(new T.PlaneGeometry(2*half,h).translate(0,h/2,0),
   new T.MeshStandardMaterial({color:0x93cdd4,roughness:.105,metalness:.27,opacity:.22,
     transparent:true,side:T.DoubleSide,depthWrite:false}))
 pane.material.forceSinglePass=true
 pane.name='海景升降窗'
 pane.position.set(0,rise,plane)
 const cap=new T.Mesh(new T.BoxGeometry(2*half,.046,.084),new T.MeshStandardMaterial({color:brass,metalness:.68,roughness:.29}))
 cap.position.set(0,rise+h,plane)
 const house=new T.Mesh(shell.merge(),timber),bulbs=new T.Mesh(lit.merge(),basic.clone()),lanterns=new T.Mesh(outside.merge(),basic.clone())
 house.receiveShadow=true
 house.add(room)
 if(cover){
   const deck=room.children[0]
   cover.pane={root,bay,plane,half,h,rise}
   cover.push({mesh:house,root,offset:root.position},
     {mesh:deck,root,offset:root.position.clone().add(deck.position)})
 }
 room.add(pane,cap)
 root.add(house,bulbs,lanterns,tv.glass,tv.led)
 return (p,level,time,eye=p)=>{
   const dist=Math.hypot(bay.x+offsetX-p.x,bay.z+offsetZ-p.z)
   root.visible=dist<46
   if(!root.visible)return
   pane.visible=cap.visible=dist<30&&bay.window!==1
   pane.scale.y=1-(bay.window||0)
   cap.position.y=rise+h*pane.scale.y
   loft(dist,eye.y===undefined?4:eye.y-bay.y)
   house.castShadow=dist<18
   // From beyond a solid side wall, both recessed doorways are occluded.
   // Keep the entire shadow caster, and the full range for either door view.
   const dx=Math.abs(eye.x-offsetX-bay.x),dz=Math.abs(eye.z-offsetZ-bay.z)
   const hidden=!house.castShadow&&dx>7.5&&dx-2>6*(dz-4.65)
   setRange(house.geometry,afterBook,hidden?exterior:0)
   house.material.color.setScalar(bay.lit?1.12:1-level*.58)
   bulbs.material.color.setScalar(bay.lit?1.28:.07+.37*(1-level))
   lanterns.material.color.setScalar(.92+level*1.38)
   tv.show(hidden)
 }
}
