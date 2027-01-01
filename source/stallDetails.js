import * as T from 'three'
import {PART} from './marketRegions.js'

// Measure the original faces, including the slight yaw of each cart. The
// display cubes and pots are baked into the street and vary independently.
export function cartFittings(chunks,stalls){
  const rows=stalls.map(([x,z,name],index)=>({x,z,name,index,metal:[],food:[],doors:0,tops:0,plates:0}))
  const bins=new Map(),vertex=new T.Vector3()
  for(const s of rows){
    for(let z=Math.floor(s.z-1.3);z<=Math.floor(s.z+1.3);z++)bins.set(2*z+(s.x>0),s)
  }
  function box(s,x,y,z,yaw,w,h,d,color){
    s.metal.push([x,y,z,yaw,w,h,d,color])
  }
  for(const {mesh} of chunks){
    const g=mesh.geometry, {marketId:id,position:p,normal:n,pigment:rgb}=g.attributes
    if(!id){
      // Open fruit carts use the lit sign behind the display, not a lamp
      // floating out over the aisle. Record its face nearest the customer.
      if(g.attributes.panelSize)for(let i=0;i+3<p.count;i+=4){
        const y=(p.getY(i)+p.getY(i+2))*.5
        if(y<1.41||y>1.92)continue
        const x=(p.getX(i)+p.getX(i+2))*.5,z=(p.getZ(i)+p.getZ(i+2))*.5
        const r=bins.get(2*Math.floor(z)+(x>0))
        if(r&&Math.abs(x-r.x)<.85&&Math.abs(z-r.z)<.16&&Math.abs(x)<Math.abs(r.sign?.x??9))
          r.sign={x,y,z}
      }
      continue
    }
    const idx=g.index.array
    for(let i=0;i<idx.length;i+=3){
      const a=idx[i],part=id.array[a]>>2,y=p.getY(a)
      if(y<.33||Math.abs(p.getX(a))>4.18)continue
      if(y>1.38){
        // The warm fixture on each covered cart hangs below the awning,
        // at a different height on every cart. Use its underside as a ceiling.
        if(y<2.5&&y>1.87&&rgb.array[3*a]===255&&rgb.array[3*a+1]===239&&rgb.array[3*a+2]===198){
          const x=p.getX(a),z=p.getZ(a)
          const row=bins.get(2*Math.floor(z)+(x>0))
          if(row&&Math.abs(row.x-x)<.53&&Math.abs(row.z-z)<1.59){
            row.ceiling=Math.min(row.ceiling??Infinity,y)
            if((x-row.x)*row.x<0){
              const b=row.strip??=new T.Box3()
              for(let j=i;j<i+3;j++){
                const k=idx[j]
                b.expandByPoint(vertex.fromBufferAttribute(p,k))
              }
            }
          }
        }
        continue
      }
      const b=idx[i+1],c=idx[i+2],d=idx[i+5]
      if(part===PART.WORKTOP||part===PART.GRIDDLE||part===PART.CABINET){
        if(a!==idx[i+3]||b!==a+1||c!==a+2||c!==idx[i+4]||d!==a+3)continue
        i+=3
        const x=(p.getX(a)+p.getX(c))/2,z=(p.getZ(a)+p.getZ(c))/2
        const s=bins.get(2*Math.floor(z)+(x>0))
        if(!s||Math.abs(s.x-x)>.81||Math.abs(s.z-z)>.78)continue
        if(part===PART.CABINET){
          if(n.getX(a)*x<1.8)continue
          const mid=(y+p.getY(c))/2
          const yaw=Math.atan2(-n.getZ(a),n.getX(a)),co=Math.cos(yaw),si=Math.sin(yaw)
          const along=Math.sign((s.z-z)*co)*.26
          // A recessed dark grip on two short brushed-steel brackets.
          for(const dir of [-1,1]){
            const u=along+dir*.079
            box(s,x+.022*co+u*si,mid-.013,z-.022*si+u*co,yaw,.047,.031,.025,0xbdb6ac)
          }
          box(s,x+.044*co+along*si,mid-.013,z-.044*si+along*co,yaw,.022,.026,.183,0x514946)
          s.doors++
        }else{
          const dx=p.getX(d)-p.getX(a),dz=p.getZ(d)-p.getZ(a)
          const w=Math.hypot(dx,dz),l=Math.hypot(p.getX(b)-p.getX(a),p.getZ(b)-p.getZ(a))
          if(w<.4||l<.5||n.getY(a)<.95)continue
          const hot=part===PART.GRIDDLE
          const yaw=Math.atan2(-dz,dx)
          s[hot?'plate':'top']={x,y,z,yaw,w,l}
          for(const side of [-1,1]){
            const inset=(w/2-.006)*side
            const ox=x+dx/w*inset,oz=z+dz/w*inset
            box(s,ox,y+(hot?.016:-.009),oz,yaw,.018,hot?.038:.027,l-.03,hot?0x736562:0xccc2b1)
            if(!hot)box(s,ox,y-.026,oz,yaw,.021,.008,l-.038,0x665854)
          }
          if(hot)s.plates++
          else s.tops++
        }
        continue
      }
      // Place small toppings on actual upward-facing food triangles. Skip
      // steel lids, empty tray bottoms, paper signs and the cart's fascia.
      if(y<1.065||n.getY(a)<.68)continue
      const red=rgb.array[3*a],green=rgb.array[3*a+1]
      const broth=part===PART.STEEL&&Math.abs(y-1.364)<.002&&red>green*1.5
      const crepe=part===0&&Math.abs(y-1.168)<.002&&red>195
      const topping=part===PART.FROSTED&&y<1.23&&Math.abs(y-1.129)>.004
      if(!broth&&!crepe&&!topping)continue
      const x=(p.getX(a)+p.getX(b)+p.getX(c))/3,z=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3
      const s=bins.get(2*Math.floor(z)+(x>0))
      if(!s||Math.abs(s.x-x)>.39||Math.abs(s.z-z)>.95||s.food.length>=14)continue
      // Keep garnishes off the bottle caps and containers at the right
      // end of each griddle, including carts facing the other way.
      const leaf=/水果|青芒|西瓜|蜜瓜/.test(s.name)
      if(y>1.145&&(z-s.z)*Math.sign(s.x)>.57&&!leaf&&!s.name.includes('毛栗'))continue
      const h=(y+p.getY(b)+p.getY(c))/3
      if(h<1.065||Math.abs(h-y)>.018)continue
      if(s.food.some(v=>(v[0]-x)**2+(v[2]-z)**2<.009))continue
      const k=s.food.length, yaw=(k*2.4+z)*1.3
      const sweet=/冰粉|糖水|甜|果汁|麻糍|面包|红薯|板栗|毛栗/.test(s.name)
      const color=leaf?(k%2?0x537529:0x879836):sweet?[0xa25022,0xffd279,0x833224][k%3]:
        [0x628526,0xd43217,0x93b541,0xe9ba65][k%4]
      s.food.push([x,h+.003,z,yaw,leaf?.034:sweet?.014:.018,sweet?.011:.007,leaf?.013:.008,color])
    }
  }
  for(const r of rows){
    // A small offset places the source just outside the diffuser. The same
    // coordinates drive the point light, halo and rain reflection.
    const lamp=r.strip?.getCenter(new T.Vector3())||r.sign
    if(lamp){
      lamp.x-=Math.sign(r.x)*.04
      if(r.strip)lamp.y=r.ceiling-.025
      r.lamp=lamp
    }
  }
  return rows.sort((a,b)=>a.z-b.z)
}

// The two opaque buffers change only when a cart enters or leaves the
// near range. Keep them out of the road reflection and shadow passes.
export function addCartDetails(scene,chunks,stalls,rows=cartFittings(chunks||[],stalls)){
  if(!chunks?.length)return ()=>{}
  const transform=new T.Matrix4(),tint=new T.Color(),scale=new T.Vector3()
  function batch(kind,geo,options,reach){
    // Sorted rows make any visible interval a single contiguous span. Pack
    // each piece once, then size the GPU pool to the busiest real interval.
    const offsets=new Uint32Array(rows.length+1)
    let capacity=0,left=0
    for(let i=0;i<rows.length;i++){
      offsets[i+1]=offsets[i]+rows[i][kind].length
      while(rows[i].z-rows[left].z>2*reach+1e-6)left++
      capacity=Math.max(capacity,offsets[i+1]-offsets[left])
    }
    const total=offsets[rows.length]
    const poses=new Float32Array(total*16),colors=new Float32Array(total*3)
    let k=0
    for(const row of rows)for(const [x,y,z,angle,w,h,l,color] of row[kind]){
      transform.makeRotationY(angle).scale(scale.set(w,h,l)).setPosition(x,y,z).toArray(poses,16*k)
      tint.setHex(color).toArray(colors,3*k++)
    }
    const mesh=new T.InstancedMesh(geo,new T.MeshStandardMaterial(options),capacity)
    mesh.name=kind==='metal'?'摊车折边与拉手':'摊位配料'
    mesh.userData.skipReflection=true
    mesh.frustumCulled=mesh.visible=false
    const matrices=mesh.instanceMatrix,paint=mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3)
    matrices.setUsage(T.DynamicDrawUsage)
    paint.setUsage(T.DynamicDrawUsage)
    scene.add(mesh)
    let first=-1,last=-1
    function upload(attr,src,from,to){
      const stride=attr.itemSize
      attr.array.set(src.subarray(from*stride,to*stride))
      attr.clearUpdateRanges()
      attr.addUpdateRange(0,(to-from)*stride)
      attr.needsUpdate=true
    }
    return (z,range)=>{
      let a=0,b=rows.length
      if(range<0)b=0
      while(a<b&&rows[a].z<z-range)a++
      while(b>a&&rows[b-1].z>z+range)b--
      if(a===first&&b===last)return
      first=a
      last=b
      const from=offsets[a],to=offsets[b]
      mesh.count=to-from
      mesh.visible=to>from
      if(mesh.visible){
        upload(matrices,poses,from,to)
        upload(paint,colors,from,to)
      }
    }
  }
  const metal=batch('metal',new T.BoxGeometry(),{metalness:.58,roughness:.39},14)
  const food=batch('food',new T.SphereGeometry(1,7,4),{roughness:.58},8)
  return (z,fine,x=0)=>{
    // The harbor and some interiors share the street's Z coordinates.
    const side=Math.abs(x)
    metal(z,side>(fine?18:12)?-1:fine?14:8)
    food(z,side>(fine?12:8.5)?-1:fine?8:4.5)
  }
}
