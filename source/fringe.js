import * as T from 'three'

// A parted fringe in front of the fitted short01 cap. Each ribbon follows
// a shoulder of the wave. Width, lift and colour vary continuously to the tip.
export function fringe(){
 let seed=731
 function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 const pos=[],cols=[],idx=[]
 for(const s of [-1,1]){
   const split=-.009
   // Neighbouring locks leave the part together and fan out over the temples.
   let layer,arc
   for(let j=0;j<116;j++){
     if(j%4===0){layer=rand();arc=rand()}
     const fly=j%6===0
     const t=fly?rand():layer*.89+.11*rand(),b=arc*.78+.22*rand()
     const x=split+s*(.002+rand()*.008)
     const y=.148+t*.018+rand()*.005
     const z=-.100+.029*t+.003*rand()
     const outside=.074+rand()*.013
     const lift=(s===1?.015:0)+rand()*.009
     const points=[
       [x,y-.006,z+.031],
       [x+s*.002,y+.017+lift*.4,z+.003],
       [x+s*(s===1?.022:.021),.172+t*.028+lift,z-.002],
       [s*(.050+.013*b),.160+t*.034+lift*.54,z+.011+.013*t],
       [s*(outside-.004),.125+t*.048,z+.029+.025*t],
       [s*(outside+.003),.108+t*.037,z+.052+.033*t],
       [s*(.068+.018*b),.083+t*.053,z+.092+.050*t]]
     const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
     const w=fly?.00031:.00125+rand()*.00265
     const twist=(rand()-.5)*.58,tip=fly?.74+.26*rand():.88+.12*rand()
     const shade=(.004+rand()*.008)*(fly?1.6:1)
     const n=16
     for(let k=0;k<=n;k++){
       const a=k/n,o=path.getPoint(a*tip),dir=path.getTangent(a*tip)
       const normal=new T.Vector3(o.x*1.3,o.y-.095,o.z-.015).normalize()
       const across=new T.Vector3().crossVectors(dir,normal).normalize()
       across.applyAxisAngle(dir,twist*a)
       const taper=w*(.20+.80*T.MathUtils.smoothstep(a,0,.22))*
         (.012+.988*(1-T.MathUtils.smoothstep(a,.43,1)))
       const tone=shade*(.57+.58*T.MathUtils.smoothstep(a,.06,.64))
       const start=pos.length/3
       for(const side of [-1,0,1]){
         const p=o.clone().addScaledVector(across,taper*side).addScaledVector(normal,(1-side*side)*taper*.28)
         pos.push(p.x,p.y,p.z)
         const c=tone*(side===0?1:side<0?.61:.77)
         cols.push(c,c*.89,c*.83)
       }
       if(k)for(const i of [start,start+1])idx.push(i-3,i-2,i,i-2,i+1,i)
     }
   }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('color',new T.Float32BufferAttribute(cols,3))
 g.setIndex(idx);g.computeVertexNormals()
 const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.48,envMapIntensity:.36,side:T.DoubleSide})
 return new T.Mesh(g,m)
}
