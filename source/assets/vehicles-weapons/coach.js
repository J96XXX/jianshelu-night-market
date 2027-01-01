// Near LOD only. All parts join the existing coloured body or hinged panel.
import {trim,bright,alloy,red,white,amber} from '../../coachGeometry.js'

export function coachDetails(p,b,door){
 const {W,L,B,R,post,hinge,sport,boxVan,truck,trail,cart,seat,paint}=p
 const work=truck||trail||boxVan
 const tail=B-.173
 // Recessed tailgate latch, segmented stop strip and two reversing lamps.
 b.box(trim,0,tail-.071,L+.021,.292,.076,.053)
 b.box(bright,0,tail-.06,L+.05,.224,.013,.009)
 b.box(trim,0,B-.065,L+.008,.461,.056,.032)
 for(let i=-2;i<=2;i++)b.box(red,i*.082,B-.065,L+.026,.076,.019,.009)
 for(const s of [-1,1]){
  const x=s*(W-.377)
  b.box(white,x,tail-.04,L+.037,.117,.022,.019)
  // Brushed side scuff plates, tabs and the short heel pads on the step.
  b.box(alloy,s*(W-.126),R-.068,-.097,.074,.017,.678)
  for(let j=-2;j<=2;j++)b.box(trim,s*(W-.126),R-.058,j*.101-.097,.059,.005,.023)
  if(work){
   b.box(trim,s*(W-.13),R+.019,L+.063,.141,.078,.036)
   b.box(amber,s*(W-.13),R+.02,L+.083,.075,.024,.01)
   b.bar(alloy,[s*.62,R-.046,L+.036],[s*.49,R-.119,L-.012],.025,6)
  }else if(sport){
   b.bar(bright,[s*.37,R+.067,L+.063],[s*.61,R+.047,L+.067],.009,5)
   for(let j=1;j<=3;j++)b.box(trim,s*.103*j,R-.069,L-.025,.018,.09,.19)
  }else{
   b.box(paint,s*(W-.196),R+.006,L+.068,.232,.04,.015)
   b.box(bright,s*(W-.196),R+.024,L+.078,.21,.009,.009)
  }
 }
 if(!cart){
  // Built once on the driver's side, then reflected around the other hinge.
  const x=-W+.116
  door.box(seat,x,B-.176,(hinge+post)/2,.028,.134,.668)
  door.box(trim,x+.033,B-.227,-.071,.085,.051,.463)
  door.bar(bright,[x+.038,B-.211,-.19],[x+.03,B-.133,-.282],.012,6)
  door.box(bright,x+.018,B-.117,.121,.014,.017,.108)
 }
}
