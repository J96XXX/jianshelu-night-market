import * as T from 'three'
import {MAT} from './surfaceMaps.js'

export const dark=0x24323b, steel=0x657985, trim=0x98a5a1
export const pink=0xff218a, aqua=0x24efff, gold=0xffaf52

// Coordinates relative to the selected wall. -X faces out, Z runs along it.
// Keep one indexed mesh per region, ordered from silhouettes to small fittings.
export function facadeKit(scene,material,port=false){
  const cube=new T.BoxGeometry(),fan=new T.CylinderGeometry(.5,.5,1,12)
  const m=new T.Matrix4(),q=new T.Quaternion(),turn=new T.Euler(),pt=new T.Vector3(),n=new T.Vector3()
  const bins=new Map()
  let bin,side,z,originX
  const yaw=new T.Quaternion(),up=new T.Vector3(0,1,0)
  function align(id,x,depth,angle=0,direction=1){
    if(!bins.has(id))bins.set(id,{position:[],normal:[],pigment:[],finish:[],surfaceId:[],indices:[[],[],[]]})
    bin=bins.get(id)
    side=direction
    originX=x
    z=depth
    yaw.setFromAxisAngle(up,angle)
  }
  function piece(lod,x,y,dz,depth,h,w,rgb,layer=MAT.metal,light=0,roll=0,pitch=0,shape=cube){
    const {position,normal,pigment,finish,surfaceId,indices}=bin
    const start=surfaceId.length
    q.setFromEuler(turn.set(pitch,0,side*roll))
    q.premultiply(yaw)
    pt.set(side*x,y,dz).applyQuaternion(yaw)
    m.makeRotationFromQuaternion(q)
    m.setPosition(originX+pt.x,pt.y,z+pt.z)
    ptScale.set(depth,h,w)
    const p=shape.attributes.position,ns=shape.attributes.normal
    for(let i=0;i<p.count;i++){
      pt.fromBufferAttribute(p,i).multiply(ptScale).applyMatrix4(m)
      n.fromBufferAttribute(ns,i).applyQuaternion(q)
      position.push(pt.x,pt.y,pt.z)
      normal.push(Math.round(n.x*127),Math.round(n.y*127),Math.round(n.z*127))
      if(port){
        // The harbor shader accepts linear pigment and a surface class.
        // Negative class denotes only the recessed neon tubes.
        const col=light||rgb
        pigment.push(((col>>16)/255)**2,(((col>>8)&255)/255)**2,((col&255)/255)**2)
        finish.push(light?-1:0)
      }else{
        pigment.push(rgb>>16,(rgb>>8)&255,rgb&255)
        finish.push(light>>16,(light>>8)&255,light&255,42)
      }
      surfaceId.push(layer)
    }
    for(const i of shape.index.array)indices[lod].push(start+i)
  }
  const ptScale=new T.Vector3()
  function condenser(x,y,dz,top){
    // Brackets, enamel case, dark recessed fan, grille and louvres.
    for(const s of [-1,1])piece(1,x-.1,y-.34,dz+s*.38,.71,.06,.065,steel)
    piece(1,x-.19,y,dz,.43,.61,1.06,0xc0c1ae)
    piece(2,x-.42,y,dz-.15,.51,.038,.51,dark,MAT.metal,0,Math.PI/2,0,fan)
    piece(2,x-.45,y,dz-.15,.13,.036,.13,steel,MAT.metal,0,Math.PI/2,0,fan)
    for(let i=-2;i<=2;i++){
      piece(2,x-.475,y+i*.084,dz-.15,.025,.022,i*i===4?.37:.48,trim)
      piece(2,x-.41,y+i*.069,dz+.31,.025,.033,.233,steel)
    }
    piece(2,x-.41,y+.226,dz+.3,.02,.055,.19,0x3395a1)
    piece(1,x-.16,y-.1,dz+.68,.09,.085,.36,steel)
    piece(1,x-.16,(y+top)/2-.05,dz+.85,.084,y-top+.11,.084,steel)
    piece(2,x-.16,top+.18,dz+.85,.114,.11,.114,dark)
  }

  function windowFrame(width,bottom,top,dz=0){
    const h=top-bottom,mid=(top+bottom)/2
    piece(1,-.045,bottom-.026,dz,.21,.083,width+.11,steel)
    piece(1,-.045,top+.015,dz,.144,.07,width+.11,dark)
    for(const s of [-1,1])piece(1,-.04,mid,dz+s*width/2,.095,h,.049,dark)
    piece(2,-.043,mid,dz,.058,h,.031,trim)
  }
  function canopy(y,width,depth,color,light,dz=0){
    const pitch=.165
    piece(0,-depth/2,y,dz,depth+.08,.085,width,color,MAT.metal,0,pitch)
    const bottom=y-depth*.084-.075
    piece(0,-depth,bottom,dz,.094,.18,width,dark)
    piece(0,-depth-.053,bottom,dz,.024,.047,width-.08,dark,MAT.metal,light)
    const n=Math.ceil(width/1.12)
    for(let i=0;i<=n;i++){
      const at=dz+(width-.13)*(i/n-.5)
      piece(1,-depth/2,y+.052,at,depth,.029,.038,steel,MAT.metal,0,pitch)
      if(i===0||i===n)piece(1,-depth*.46,y-.235,at,depth,.055,.053,steel,MAT.metal,0,-.32)
    }
  }
  function drain(dz,base,top){
    piece(0,-.098,(top+base)*.5,dz,.12,top-base,.12,steel)
    for(let y=base+.32;y<top;y+=1.56)piece(2,-.073,y,dz,.214,.098,.18,dark)
    piece(1,-.176,base,dz,.32,.127,.13,steel,MAT.metal,0,.45)
  }
  function finish(){
    const result=[]
    for(const [id,b] of bins){
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(b.position,3))
      g.setAttribute('normal',new T.Int8BufferAttribute(b.normal,3,true))
      if(port){
        g.setAttribute('pigment',new T.Float32BufferAttribute(b.pigment,3))
        g.setAttribute('surface',new T.Int8BufferAttribute(b.finish,1))
        g.setAttribute('uv',new T.BufferAttribute(new Float32Array(b.surfaceId.length*2),2))
      }else{
        g.setAttribute('pigment',new T.Uint8BufferAttribute(b.pigment,3,true))
        g.setAttribute('finish',new T.Uint8BufferAttribute(b.finish,4,true))
      }
      g.setAttribute('surfaceId',new T.Uint8BufferAttribute(b.surfaceId,1))
      const [far,mid,close]=b.indices
      g.setIndex(far.concat(mid,close))
      g.computeBoundingBox()
      g.computeBoundingSphere()
      const mesh=new T.Mesh(g,material)
      mesh.name=port?'港区仓库与栈桥灯带':'建设路立面 '+id
      mesh.matrixAutoUpdate=false
      scene.add(mesh)
      result.push({kind:'solid',facade:true,texture:-1,bike:-1,mesh,box:g.boundingBox,
        large:far.length,medium:far.length+mid.length})
    }
    cube.dispose()
    fan.dispose()
    return result
  }
  return {align,piece,condenser,canopy,windowFrame,drain,finish}
}
