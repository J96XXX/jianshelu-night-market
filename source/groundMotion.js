const {abs,cos,sin,hypot,PI}=Math
const deflections=[15,30,45,60,75].map(deg=>[cos(deg*PI/180),sin(deg*PI/180)])

// A bike or a seat transition may overlap the body. Search outwards, never
// crossing a solid partition to escape a vehicle or a narrow corner.
export function makeWalker(blocked,wall){
 function recover(p,r=.24){
   if(!blocked(p.x,p.z,r))return true
   const originInSolid=wall(p.x,p.z,.01)
   for(let d=.035;d<1.55;d+=d<.4?.035:.075){
     const count=Math.ceil(2*PI*d/.06)
     for(let i=0;i<count;i++){
       const angle=2*PI*i/count,dx=d*cos(angle),dz=d*sin(angle)
       const x=p.x+dx,z=p.z+dz
       if(blocked(x,z,r))continue
       let clear=true,inside=originInSolid
       for(let s=.025;s<d;s+=.025){
         if(!wall(p.x+dx*s/d,p.z+dz*s/d,.01))inside=false
         else if(!inside){clear=false;break}
       }
       if(clear){p.x=x;p.z=z;return true}
     }
   }
   return false
 }
 function step(p,dx,dz,r){
   const {x,z}=p
   if(!blocked(x+dx,z+dz,r)){
     p.x+=dx;p.z+=dz
     return
   }
   // Project onto the surface, prioritising straight walls and kerbs.
   if(dx&&dz){
     const firstX=abs(dx)>abs(dz)
     if(firstX&&!blocked(x+dx,z,r)){p.x+=dx;return}
     if(!blocked(x,z+dz,r)){p.z+=dz;return}
     if(!firstX&&!blocked(x+dx,z,r)){p.x+=dx;return}
   }
   for(const [c,s] of deflections){
     for(const sign of [1,-1]){
       const a=x+c*(dx*c-dz*s*sign),b=z+c*(dz*c+dx*s*sign)
       if(!blocked(a,b,r)){p.x=a;p.z=b;return}
     }
   }
 }
 // Apply to the actual position. Return travelled metres, excluding recovery.
 function walk(p,dx,dz,r=.24){
   const length=hypot(dx,dz)
   if(!length||!recover(p,r))return 0
   const n=Math.ceil(length/.055)
   let moved=0
   for(let i=0;i<n;i++){
     const {x,z}=p
     step(p,dx/n,dz/n,r)
     if(x===p.x&&z===p.z)break
     moved+=hypot(p.x-x,p.z-z)
   }
   return moved
 }
 return {walk,recover}
}
