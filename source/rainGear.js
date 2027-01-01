import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {detailMaps} from './detailMaps.js'
import {apparel,panel,S} from './apparel.js'

const covers=new Map()
let cloth,frame
const radius=.46,hinge=.32,elbow=.62
const arch=t=>.4-.18*t**2.45

function canopy(){
 const position=[],uv=[],color=[],index=[]
 const across=[0,.038,.5,.962,1]
 for(let section=0;section<12;section++){
  const light=section%2?.93:1.04,offset=section*.37,tip=position.length/3
  position.push(0,arch(0)-.3,0)
  uv.push(offset,.01)
  color.push(light,light,light)
  // Cut the 2:1 dew map along the seams, matching texel scale at the crown.
  for(const [t,band] of [[hinge,1],[elbow,1],[.9,.93],[.946,1.49],[1,.22]]){
   for(let col=0;col<across.length;col++){
    const u=across[col],a=(section+u)%12*Math.PI/6
    const mid=Math.sin(u*Math.PI),r=radius*t-.016*t*t*mid
    const y=arch(t)+mid*t*(.035*t-.024)
    const i=position.length/3
    position.push(Math.sin(a)*r,y-.3,Math.cos(a)*r)
    uv.push(offset+(u-.5)*.25*t,.01+.98*t)
    // Narrow piping, a light stripe and an ink-dark bound edge.
    const v=(u===0||u===1?.43:1.06-.08*mid)*light*band
    color.push(v,v,band>1?v*1.04:v)
    if(col){
     const prev=i-across.length
     if(prev<=tip)index.push(tip,i-1,i)
     else index.push(prev-1,i-1,i,prev-1,i,prev)
    }
   }
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(position,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setAttribute('color',new T.Float32BufferAttribute(color,3))
 g.setIndex(index)
 g.computeVertexNormals()
 return g
}

// Folded metal channels share the cloth's crown profile and the double-sided
// wardrobe material. Each short stretcher seats inside the runner on the shaft.
function ribs(){
 const position=[],index=[]
 for(let j=0;j<12;j++){
  const a=j*Math.PI/6,x=Math.sin(a),z=Math.cos(a)
  function channel(points,fold,width){
   for(const [k,[r,y]] of points.entries()){
    const i=position.length/3
    for(const d of [-width,0,width]){
     const s=r===radius&&d?r-.002:r
     position.push(x*s+z*d,d?y+fold:y,z*s-x*d)
    }
    if(k)for(let n=i;n<i+2;n++)index.push(n-3,n,n+1,n-3,n+1,n-2)
   }
  }
  channel([[.011,.393],[radius*hinge,arch(hinge)],[radius*elbow,arch(elbow)],[radius,arch(1)]],-.004,.003)
  channel([[.011,.346],[radius*hinge,arch(hinge)-.005]],.004,.0024)
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(position,3))
 g.setIndex(index)
 g.computeVertexNormals()
 return panel(g,0x859098,S.metal)
}

export function makeUmbrella(hex){
 if(!cloth){
  cloth=canopy()
  const shaft=[[8,-178],[8,338],[17,348],[8,358],[8,388],[20,395]]
  frame=mergeGeometries([
   ribs(),
   panel(new T.LatheGeometry(shaft.map(([r,y])=>new T.Vector2(r/1000,y/1000)),6),0x454859,S.metal),
   panel(new T.ConeGeometry(.02,.045,6,1,true).translate(0,.4175,0),0xd8b678,S.metal),
   panel(new T.CylinderGeometry(.013,.015,.099,6).translate(0,-.2205,0),0x312b26,S.grip)
  ])
  frame.normalizeNormals()
 }
 if(!covers.has(hex)){
  const {bumpMap,roughnessMap}=detailMaps('dew')
  covers.set(hex,new T.MeshStandardMaterial({color:hex,vertexColors:true,side:T.DoubleSide,
    roughness:.74,bumpMap,bumpScale:.0016,roughnessMap}))
 }
 const g=new T.Group()
 const cover=new T.Mesh(cloth,covers.get(hex))
 cover.position.y=.30
 cover.receiveShadow=true
 cover.userData.receiveOnly=true
 g.add(cover,new T.Mesh(frame,apparel))
 g.position.set(.14,1.46,-.04)
 g.rotation.set(.12,0,-.14)
 g.visible=false
 return g
}
