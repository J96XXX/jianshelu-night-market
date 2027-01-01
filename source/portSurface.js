// Leave the GLB intact. Move the original cargo stacks clear of the driving
// lane in the game. Each band contains whole objects in SphereX Harbor 1.0.0.
export function cargoShift(x,z) {
  if(z <= -9.8 || z >= -3.5) return 0
  if(x > -19 && x < -16.4) return -2.55
  if(x >= -16.4 && x < -8 && z < -5.9) return -1.85
  if(x > -2 && x < 0 && z < -5) return -3.1
  if(x > 0 && x < 3 && z < -5) return -1.8
  if(x > 5 && x < 9) return z < -6.7 ? -1 : 1.55
  if(x > 10 && x < 11.75 && z < -7) return -.52
  if(x > 31 && x < 34) return 1.6
  if(x > 34 && x < 37) return -2
  if(x >= 37 && x < 40 && z < -5) return -2.55
  return 0
}

export const pierCentres=[-22,2,28]
export const ramps=[...pierCentres.map(x=>[x,1.8,1.64]),[62,2.25,1.5]]

// The terrain is the same triangulated height field used by the GLB.
export function terrainSurface(samples){
// The GLB alternates diagonals. Match the north slope above the -30 m
// grid line while preserving the baked road, quay and water profiles.
function land(x, z) {
  const u = Math.min(55.999, Math.max(0, (x + 70) / 2.5))
  const v = Math.min(55.999, Math.max(0, (z + 70) / 2.5))
  const column = Math.floor(u), row = Math.floor(v)
  const i = column + row * 57
  const a = u - column, b = v - row
  if(row<16&&((column+row)&1)){
    const h=a+b<1
      ? samples[i]*(1-a-b)+samples[i+1]*a+samples[i+57]*b
      : samples[i+58]*(a+b-1)+samples[i+1]*(1-b)+samples[i+57]*(1-a)
    return h*.001
  }
  const h = a > b
    ? samples[i] * (1 - a) + samples[i+1] * (a-b) + samples[i+58] * b
    : samples[i] * (1 - b) + samples[i+57] * (b-a) + samples[i+58] * a
  return h * .001
}


 return (x,z)=>{
   if(Math.abs(x)>70||z< -70||z>52)return -Infinity
   if(z<=.1&&z>=-1.3&&x>=-36)return Math.max(1.9,land(x,z))
   if(z<=0)return land(x,z)
   if(x< -36){
     // On the western beach the exposed sand slopes gently into the sea.
     // Stay above the waterline and off the steep submerged quay face.
     const h=land(x,z)
     if(h>.1&&land(x,z-.1)-h<.09)return h
   }
   for(const [cx,half,h] of ramps){
     if(Math.abs(x-cx)<=half&&z<=(cx===62?45:25.85)){
       const u=Math.min(1,Math.max(0,(z-.1)/1.2))
       return 1.9+(h-1.9)*u
     }
   }
   // The light stands on a twelve-sided concrete apron, not a round wall.
   const a=Math.abs(x-62),b=Math.abs(z-48)
   if(a<=4&&b<=4&&Math.max(a,b)+Math.min(a,b)*Math.tan(Math.PI/12)<=4)return 1.5
   return -Infinity
 }
}
