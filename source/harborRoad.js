// Local metres. The gate and the warehouse doors feed the inner lanes.
export const loop={west:-39.6,east:63.2,north:-27.95,south:-5.05,width:14,quay:7.2}
export const lampXs=[-24,-3,18,39,60]
export const lampZ=-.24
export const gateFoot=-48
export const removedCargo=i=>i>=10&&i<44
// Clear the obsolete crane, booths and freight cells on the apron. Do not
// erase sea, pier edges, hillside stairs, doors or the gate's actual feet.
export function apron(x,z,r){
 return x>=-47&&x<69.93-r&&z>=-32.65&&z<=.08-r
}
export function apronLight(x,z,r){
 if(Math.abs(z-lampZ)>=r+.16)return false
 const u=x+24
 return u>=-r-.16&&u<=84+r+.16&&(u-Math.round(u/21)*21)**2+(z-lampZ)**2<(r+.16)**2
}
// These ranges refer to the unshifted asset. Trim complete triangles from
// the GLB before packing: no fragments in shadow, ray or reflection passes.
export function rebuildApron(mesh){
 const detail=mesh.name.startsWith('Detail'),crane=mesh.name==='Build_0_-1'
 if(!detail&&!crane)return
 const g=mesh.geometry,p=g.attributes.position,src=g.index.array
 const m=mesh.matrixWorld.elements
 const x=i=>p.getX(i)*m[0]+p.getY(i)*m[4]+p.getZ(i)*m[8]+m[12]
 const z=i=>p.getX(i)*m[2]+p.getY(i)*m[6]+p.getZ(i)*m[10]+m[14]
 const keep=[],lamps=new Set()
 for(let k=0;k<src.length;k+=3){
   const a=src[k],b=src[k+1],c=src[k+2]
   const u=(x(a)+x(b)+x(c))/3,v=(z(a)+z(b)+z(c))/3
   if(crane){
     if(u>11.45&&u<16.6&&v> -9.72&&v<10)continue
   }else if(v<0&&v> -32.7){
     if(v< -3.49||v> -1.68||!lampXs.some(l=>Math.abs(l-u)<.25))continue
     lamps.add(a);lamps.add(b);lamps.add(c)
   }
   keep.push(a,b,c)
 }
 for(const i of lamps)p.setZ(i,p.getZ(i)+(lampZ+3.2)/m[10])
 g.setIndex(keep)
}
