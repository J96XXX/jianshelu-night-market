// World metres. The outer margin leaves turning room beyond every pier.
export const airspace={west:-220,east:580,north:-320,south:1440}
const {west,east,north,south}=airspace
const step=4,cols=(east-west)/step+1,rows=(south-north)/step+1
const drop=.29*step,diag=drop*Math.SQRT2

// Sweep the maximum permitted descent backwards from obstacles in all
// directions. At 78 m/s even the diagonal gradient needs <25 m/s of climb.
// A sudden turn cannot invalidate a single forward-looking terrain probe.
export function clearance(positions){
 const field=new Float32Array(cols*rows)
 field.fill(4.5)
 function mark(x,z,h){
   const i=Math.round((x-west)/step),j=Math.round((z-north)/step)
   if(i<0||i>=cols||j<0||j>=rows)return
   const k=j*cols+i
   field[k]=Math.max(field[k],h)
 }
 for(let i=0;i<positions.length;i+=3){
   if(positions[i+1]>0)mark(positions[i],positions[i+2],positions[i+1]+18)
 }
 // Include camera arm, treetops, lamps, bridge crown and both lighthouses.
 function area(x0,z0,x1,z1,h){
   for(let x=x0;x<=x1;x+=step)for(let z=z0;z<=z1;z+=step)mark(x,z,h)
 }
 area(-20,-208,20,68,34)
 area(-24,36,96,96,21)
 area(96,12,236,88,33)
 area(220,116,236,136,28)
 area(168,84,184,804,30)
 area(168,404,184,484,48)
 area(-76,804,424,1292,29)
 area(68,816,84,828,46)
 area(-112,940,464,1164,23)
 area(240,1240,260,1324,23)
 for(const d of [1,-1]){
   for(let j=d>0?0:rows-1;j>=0&&j<rows;j+=d){
     for(let i=d>0?0:cols-1;i>=0&&i<cols;i+=d){
       const k=j*cols+i,prev=k-d*cols
       let h=field[k]
       if(i-d>=0&&i-d<cols)h=Math.max(h,field[k-d]-drop)
       if(prev>=0&&prev<field.length){
         h=Math.max(h,field[prev]-drop)
         if(i)h=Math.max(h,field[prev-1]-diag)
         if(i<cols-1)h=Math.max(h,field[prev+1]-diag)
       }
       field[k]=h
     }
   }
 }
 return (x,z)=>{
   const u=Math.min(cols-1,Math.max(0,(x-west)/step)),v=Math.min(rows-1,Math.max(0,(z-north)/step))
   const i=Math.min(cols-2,Math.floor(u)),j=Math.min(rows-2,Math.floor(v))
   const a=u-i,b=v-j,k=j*cols+i
   return (1-b)*((1-a)*field[k]+a*field[k+1])+b*((1-a)*field[k+cols]+a*field[k+cols+1])
 }
}
