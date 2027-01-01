import {scanFixture} from './fixtureScans.js'
import * as T from 'three'
import {batch} from './batches.js'

// Keep the 56 SphereX triangles, but instance paint separately so the four
// liveries don't tint the cabin, wood or glass. Remove the berth's heading.
function launches(group,source,berth,map){
  const {index,attributes:{position:p,pigment:rgb,uv}}=source.geometry
  const [x,,z,,,,yaw]=berth
  const inside=i=>Math.abs(p.getX(i)-x)<=2.35&&Math.abs(p.getZ(i)-z)<=4.5&&p.getY(i)>=-.8
  const streams=[[],[]]
  for(let t=0;t<index.count;t+=3){
    const a=index.getX(t)
    if(!inside(a))continue
    const b=index.getX(t+1),c=index.getX(t+2)
    if(!inside(b)||!inside(c))continue
    const green=rgb.getY(a)
    streams[green>1.65*rgb.getX(a)&&rgb.getZ(a)<.75*green?1:0].push(a,b,c)
  }
  const finish=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.48,
    map,color:new T.Color(2,2,2)})
  const [cabin,hull]=streams.map((indices,paint)=>{
    if(!indices.length)throw Error('Missing SphereX launch')
    const xyz=[],colors=[],tc=[]
    for(const i of indices){
      xyz.push(p.getX(i)-x,p.getY(i),p.getZ(i)-z)
      tc.push(uv.getX(i)||.8125,uv.getY(i)||.9375)
      if(paint){
        const shade=rgb.getY(i)/.26
        colors.push(shade,shade,shade)
      }else colors.push(rgb.getX(i),rgb.getY(i),rgb.getZ(i))
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(tc,2))
    g.rotateY(-yaw)
    g.computeVertexNormals()
    const mesh=new T.InstancedMesh(g,finish,4)
    mesh.frustumCulled=false
    mesh.name=paint?'港湾渔船 · 船漆':'港湾渔船 · 船舱'
    group.add(mesh)
    return mesh
  })
  hull.instanceMatrix=cabin.instanceMatrix
  const paint=[0x207551,0xb45035,0x286396,0xc17d2d]
  paint.forEach((hex,i)=>hull.setColorAt(i,new T.Color(hex)))
  return cabin
}

// Work in deck coordinates. Each mooring supplies the original beam,
// length and heading. The other four instances track the moving hulls.
function fittings(group,moorings,uniforms,hull){
  const metal=batch(),glass=batch()
  const zinc=0xa9aaa1, enamel=0x26404a, rubber=0x20272b, brass=0xad8154
  const up=new T.Vector3(0,1,0)
  function pipe(a,b,r,hex,segments=5,top=r){
    const from=new T.Vector3(...a),to=new T.Vector3(...b)
    const delta=to.clone().sub(from)
    const g=new T.CylinderGeometry(top,r,delta.length(),segments,1,true)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,delta.normalize()))
    metal.add(g,...from.lerp(to,.5).toArray(),hex)
  }
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.53,metalness:.27})
  // Atlas tiles 51/52 contain inset windows, 60 is all windscreen. Recess
  // the dark bevel through the cabin wall, including the thickest bow glass.
  function pane(x,z,yaw,w,tile,tint){
    const front=tile===60
    const h=front ? .46 : .54
    const g=new T.PlaneGeometry(w,h,3,3),{position:p,uv}=g.attributes
    for(let i=0;i<p.count;i++){
      const u=i%4,v=i>>2
      const dx=u===0||u===3,dy=v===0||v===3
      p.setXYZ(i,Math.sign(p.getX(i))*(w/2+.03*dx),Math.sign(p.getY(i))*(h/2+.03*dy),dx||dy?-.115:0)
      uv.setXY(i,(tile%8*128+64+(u<2?-1:1)*(front?61:57))/1024,
        ((front?960:818)+(v<2?-1:1)*(front?61:29))/1024)
    }
    g.computeVertexNormals()
    glass.add(g,x,1.5,z,tint,0,yaw)
    for(let i=0;i<p.count;i++)if(i<4||i>=12||i%4===0||i%4===3)g.attributes.color.setXYZ(i,.02,.02,.02)
  }
  function lens(x,y,r,color){
    const g=new T.SphereGeometry(r,6,3),uv=g.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setXY(i,.8125,.9375)
    glass.add(g,x,y,.12,new T.Color(...color))
  }
  scanFixture(material,uniforms)
  const light=new T.MeshBasicMaterial({map:uniforms.panelMap.value,vertexColors:true})
  function mount(name,count,matrix){
    const body=new T.InstancedMesh(metal.merge(),material,count)
    const glow=new T.InstancedMesh(glass.merge(),light,count)
    body.name=name
    glow.name=name+' · 灯光'
    body.geometry.deleteAttribute('uv')
    if(matrix)body.instanceMatrix=matrix
    body.instanceMatrix.setUsage(T.DynamicDrawUsage)
    glow.instanceMatrix=body.instanceMatrix
    body.frustumCulled=glow.frustumCulled=false
    group.add(body,glow)
    return body
  }
  // Only underway boats carry the illuminated signal mast. The berthed
  // boats keep their original silhouettes, four with a forward spar.
  pipe([0,2,.12],[0,3.73,.12],.067,enamel,6,.036)
  pipe([0,3.57,.12],[0,3.68,.12],.067,brass,8,.115)
  pipe([-.65,2.86,.12],[.65,2.86,.12],.042,zinc)
  lens(0,3.74,.116,[4,4,3])
  for(const s of [-1,1]){
    // +Z is the bow, so port is +X.
    const arm=s*.62
    pipe([0,2.37,.12],[arm,2.86,.12],.024,zinc)
    pipe([arm,2.81,.12],[arm,2.91,.12],.09,enamel,6)
    lens(arm,2.94,.085,s>0?[4,.12,.06]:[.06,5,1.4])
  }
  mount('航行桅杆',hull.count,hull.instanceMatrix)
  pane(0,.33,0,1.43,60,0xfff3da)
  pane(0,-2.145,Math.PI,1.67,52,0xc2d5db)
  metal.box(0,.72,-.93,1.86,.12,2.4,enamel)
  metal.box(0,1.93,-.93,1.88,.09,2.4,enamel)
  for(const s of [-1,1]){
    pane(s*.948,-.93,s*Math.PI/2,2.17,51,0xe6eeee)
    // Four ivory bindings on a vermilion life ring hung outside each rail.
    const step=Math.PI/6
    for(let k=0;k<12;k+=3)for(const n of [1,2]){
      const arc=new T.TorusGeometry(.25,.072,4,n,n*step)
      arc.rotateZ((k+(n===1?-.5:.5))*step)
      metal.add(arc,s*1.27,1.13,-2.29,n===1?0xffefd2:0xff5315,0,Math.PI/2)
    }
    for(const z of [-2.85,.65]){
      const x=1.33*s
      pipe([s*1.19,1.13,z],[x,.61,z],.019,brass)
      const fender=new T.LatheGeometry([[.04,.08],[.133,.16],[.133,.63],[.035,.71]].map(a=>new T.Vector2(...a)),6)
      metal.add(fender,x,0,z,rubber,0,Math.PI/2)
    }
    // The deck is at .67 m aft and rises from 1.163 m forward.
    const rail=[[1.19*s,.65,-3.73],[1.19*s,.65,-1.83],[1.19*s,.65,.54],[1.19*s,.65,1.09],[0,.84,3.76]]
    let last
    for(const [x,y,z] of rail){
      const cap=[x,x?1.13:1.33,z]
      if(x||s>0)pipe([x,y,z],cap,.025,z===1.09?brass:zinc)
      if(last)pipe(last,cap,.032,zinc)
      last=cap
    }
  }
  pipe([-1.19,1.13,-3.73],[1.19,1.13,-3.73],.032,zinc)
  const fleet=mount('护舷与舷栏',moorings.length+hull.count)
  const frame=new T.Object3D()
  moorings.forEach(([x,,z,w,,d,yaw],i)=>{
    frame.position.set(x,0,z)
    frame.scale.set(w/2.55781,1,d/7.75094)
    frame.rotation.y=yaw
    frame.updateMatrix()
    fleet.setMatrixAt(i,frame.matrix)
  })
  for(const px of [-22,2,28])for(const s of [-1,1]){
    const x=px+s*1.5,z=25.4
    pipe([x,2.04,z],[x,2.105,z],.183,brass,10)
    pipe([x,2.30,z],[x,2.39,z],.205,enamel,10,.03)
    for(const dx of [-.136,.136])pipe([x+dx,2.09,z],[x+dx,2.31,z],.013,zinc)
  }
  for(let i=0;i<12;i++){
    const at=(step,r,y)=>[62+Math.sin(step*Math.PI/6)*r,y,48+Math.cos(step*Math.PI/6)*r]
    pipe(at(i,1.64,13.72),at(i,1.64,14.49),.031,enamel)
    for(const y of [14.06,14.49])pipe(at(i,1.64,y),at(i+1,1.64,y),.027,zinc)
  }
  for(let i=0;i<8;i++){
    const x=62+Math.sin(i*Math.PI/4)*.952,z=48+Math.cos(i*Math.PI/4)*.952
    pipe([x,13.72,z],[x,14.97,z],.062,enamel)
  }
  for(const y of [13.76,14.88])pipe([62,y,48],[62,y+.084,48],1.035,brass,16)
  const fixed=new T.Mesh(metal.merge(),material)
  fixed.name='栈桥灯罩与灯塔围栏'
  group.add(fixed)
  return {fleet,light}
}

export function addBoats(group,source,moorings,wakes,speeds){
  const u=source.material.uniforms
  const hull=launches(group,source,moorings[6],u.panelMap.value)
  const {fleet,light}=fittings(group,moorings,u,hull)
  const routes=[[-53,55,1,1.04],[71,68,-1,.93],[78,85,-1,.95],[-55,79,1,.89]]
  const frame=new T.Object3D()
  frame.rotation.order='YXZ'
  return t=>{
    const level=u.lampLevel.value
    light.color.setRGB(.22+2*level,.4+.69*level,.6-.21*level)
    for(let i=0;i<routes.length;i++){
      const [x,z,dir,scale]=routes[i]
      const phase=t*(.023+i*.004),span=i%2?48:55
      const px=x+dir*span*Math.sin(phase)
      const going=Math.atan2(dir*span*Math.cos(phase),-3.6*Math.sin(phase))
      const swell=Math.sin(px*.17+z*.11+t*1.15)*.085+Math.sin(-px*.13+z*.23+t*1.45)*.07
      frame.position.set(px,swell-.04,z+3.6*Math.cos(phase))
      wakes[i].set(px,frame.position.z,Math.sin(going),Math.cos(going))
      speeds.setComponent(i,Math.hypot(span*Math.cos(phase),3.6*Math.sin(phase))/span)
      frame.rotation.set(.026*Math.sin(t*1.55+i),going,.039*Math.sin(t+i*3.81))
      frame.scale.setScalar(scale)
      frame.updateMatrix()
      hull.setMatrixAt(i,frame.matrix)
      fleet.setMatrixAt(moorings.length+i,frame.matrix)
    }
    hull.instanceMatrix.needsUpdate=true
    fleet.instanceMatrix.needsUpdate=true
  }
}
