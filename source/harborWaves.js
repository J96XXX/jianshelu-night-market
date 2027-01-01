// Port-local coordinates, in metres. One set of phases drives the mesh,
// the float and every point of the splash rings.
const trains=[
  [.17, .11, 1.15, .11],
  [-.13, .23, 1.45, .08],
  [.31,-.27, 1.90, .045]
]

export function waveHeight(x,z,t,rain){
  let h=0
  for(let i=0;i<trains.length;i++){
    const k=trains[i]
    h+=Math.sin(x*k[0]+z*k[1]+t*k[2])*k[3]
  }
  const d=Math.min(1,Math.max(0,(z-48)/88))
  return h*(1+rain*.45)*(1-.86*d*d*(3-2*d))
}

const terms=trains.map(([x,z,s,a])=>{
  const dir=`vec2(${x},${z})`
  const phase=`(dot(p,${dir})+t*${s})*${a}`
  return {height:'sin'+phase,gradient:dir+'*cos'+phase}
})
const envelope='(1.+rain*.45)*(1.-.86*smoothstep(48.,136.,p.y))'
export const swellGLSL=`
float swell(vec2 p,float t,float rain){
  return (${terms.map(v=>v.height).join('+')})*${envelope};
}`
export const slopeGLSL=`
vec2 waveSlope(vec2 p,float t,float rain){
  return (${terms.map(v=>v.gradient).join('+')})*${envelope};
}`
