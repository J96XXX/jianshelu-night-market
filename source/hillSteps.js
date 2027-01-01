// In house space +u goes up the stairs, +v faces the bay, v=0 is the front wall.
// The port export has 16 pairs of body and footing boxes after the moorings.
export const face=1.55, eave=.38
export function terraces(boxes,ground){
 const plans=[]
 for(let i=51;i<83;i+=2){
   const [x,cy,z,w,h,d,a]=boxes[i],c=Math.cos(a),s=Math.sin(a)
   const id=plans.length,side=id%3===1||id%5===2?-1:1
   const y=cy-h/2,half=w/2,start=-half+.12,end=half-1.66
   const at=(u,v)=>[x+side*u*c+(d/2+v)*s,z-side*u*s+(d/2+v)*c]
   const grade=(u,v)=>ground(...at(u,v))
   const ridge=h+1.64+(id%4)*.21,hip=id%3===0?0:id%3===1?half-.9:half+eave
   let bottom=grade(start,.84)
   const steps=Math.ceil((y-bottom)/.196),run=(end-start)/steps
   // Every tread must clear the uphill edge of the terrain, not just its centre.
   for(let j=0;j<steps-1;j++){
     const t=(j+1)/steps
     for(let k=0;k<=2;k++){
       const peak=grade(start+(j+k*.5)*run,.15)+.018
       bottom=Math.max(bottom,(peak-t*y)/(1-t))
     }
   }
   bottom=Math.max(bottom,y-.18*steps)
   const rise=(y-bottom)/steps
   const garden=id===0?null:{left:-.58,right:half-.16,back:face,front:face+.68}
   // Stone apron. Each row starts at u=start-1.2 and shares the diagonal
   // used below. Continue the downhill fill around the end of the handrail.
   const rows=id===11?9:12,path=[]
   for(let j=0;j<=rows;j++){
     const v=face+(j-4)*(j<4?.35:.33)
     for(let k=0;k<=(j<4?4:8);k++){
       const u=start+(k-4)*.3
       const stone=grade(u,v)+.029
       const lift=Math.max(0,bottom-.54*Math.max(0,v-face)-stone)
       const weight=Math.max(0,Math.min(1,(1.2-Math.abs(u-start))/.92))
       path[j*9+k]=[u,stone+lift*weight-y,v]
     }
   }
   plans.push({x,y,z,w,h,d,a,c,s,id,side,half,start,end,at,grade,bottom,steps,rise,run,garden,ridge,hip,path,rows})
 }
 return plans
}

function paving(b,u,v){
 const x=(u-b.start)/.3+4,z=(v-face)/(v<face?.35:.33)+4
 if(z<0||z>=b.rows||x<0||x>=(z<4?4:8))return
 const i=Math.floor(x),j=Math.floor(z),p=i+9*j,a=x-i,c=z-j
 const g=b.path,h=g[p+9][1],t=g[p+1][1]
 return b.y+(a+c<1?h*c+t*a+g[p][1]*(1-a-c):h*(1-a)+t*(1-c)+g[p+10][1]*(a+c-1))
}

// A query without a radius returns visual support height. Collision queries
// return true for solids, false for the clear stair lane, undefined elsewhere
// so the original terrain atlas and trees still apply.
export function porch(plans,x,z,r,eye){
 const radius=r??0,camera=eye!==undefined
 for(const b of plans){
   const dx=x-b.x,dz=z-b.z
   if(Math.abs(dx)>6+radius||Math.abs(dz)>8+radius)continue
   const v=dx*b.s+dz*b.c-b.d/2,u=b.side*(dx*b.c-dz*b.s)
   if(r===undefined){
     if(u>=b.start&&u<=b.half&&v>=.15&&v<=face)return stepY(b,u)
     const y=paving(b,u,v)
     if(y!==undefined)return y
     continue
   }
   if(camera){
     const path=paving(b,u,v)
     if(path!==undefined&&eye<path+r)return true
     const Y=eye-b.y,U=Math.abs(u),V=Math.abs(v+b.d/2)
     if(Y>b.h-.26-r&&U<=b.half+.45+r&&V<=b.d/2+.45+r){
       const run=b.half+eave-b.hip
       const t=Math.max(0,(V-r)/(b.d/2+eave),run>0?(U-b.hip-r)/run:0)
       if(Y<b.ridge-(b.ridge-b.h+.08)*t+.18+r)return true
     }
     if(b.id%3!==2&&Math.abs(u+1)<.32+r&&Math.abs(v+b.d*.56)<.32+r&&
       Y>b.ridge-1.21-r&&Y<b.ridge+.87+r)return true
     if(Math.abs(u-b.half+.82)<.88+r&&v>0&&v<.97+r&&Y>2.31-r&&Y<2.48+r)return true
     if(Math.abs(u-b.half+.82)<.16+r&&Math.abs(v-.716)<.16+r&&Y>1.97-r&&Y<2.37+r)return true
   }
   if(v< -b.d-.15-r||v>face+.68+r)continue
   if(v<.15+r&&Math.abs(u)<b.half+.15+r){
     if(!camera||eye<b.y+b.h+r)return true
     continue
   }
   if(b.garden&&v>face&&v<b.garden.front+r&&u>b.garden.left-r&&u<b.garden.right+r){
     if(!camera||eye<b.grade(u,v)+.84+r)return true
     continue
   }
   if(v>face+r||u<b.start-r||u>b.half+r)continue
   if(u>b.half-.48-r&&v>1.036-r&&(!camera||eye<b.y+.7+r))return true
   const rail=u>b.half-.105-r||v>face-.088-r
   return camera?eye<stepY(b,u)+(rail?.96:.04)+r:rail||r>.57
 }
}

function stepY(b,u){
 const i=Math.max(0,Math.min(b.steps,Math.floor((u-b.start)/b.run+1e-7)+1))
 return b.bottom+i*b.rise
}
