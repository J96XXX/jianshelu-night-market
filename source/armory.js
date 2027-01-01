// Local metres relative to the finished floor of bay 05. The two passages
// at the north end overlap in plan: the writing desk is UNDER the landing.
import {makeWalker} from './groundMotion.js'
export const rise=3.66, stair={x:-2.04,w:1.98,base:1.36,start:.87,end:-2.88,n:20}
const {x:cx,w,start,end,n}=stair
export const tread=(start-end)/n,step=rise/n
// Keep the original lounge aisle clear below the first twelve treads.
 // The flight fans out towards the landing, on the side away from the safe.
export const rails=[cx+stair.base/2-w,cx+stair.base/2]
export const leftAt=z=>cx-stair.base/2-(w-stair.base)*Math.max(0,Math.min(1,(start-12*tread-z)/(8*tread)))
export const fittings=[
 [2.02,-4.48,5.64,.53,2.94,'wall'],
 [5.71,-4.01,1.39,1.24,2.24,'safe'],
 [2.02,-3.78,4.92,.98,1,'bench'],
 [-5.98,-.64,1.04,4.22,2.44,'rack'],
 [-5.44,2.87,2.03,.84,1.07,'cases'],
 [5.88,1.02,.93,2.48,1.21,'drawers']
]
export const loftLights=[[2.12,-2.79],[-4.24,-.76],[3.6,2.46],[-.57,2.76]]
const abs=Math.abs,baseEnd=start-14*tread
const hit=(x,z,a,b,width,depth,r)=>Math.max(0,abs(x-a)-width/2)**2+Math.max(0,abs(z-b)-depth/2)**2<r*r
export function armorySite(x,z){
 for(const [a,b,width,depth,,name] of fittings)
   if(hit(x,z,a,b,width,depth,1.47))return name
}
export function onFlight(x,z){
 return x>leftAt(z)&&x<rails[1]&&z>=end&&z<start
}
export function deckHeight(x,z){
 return onFlight(x,z)?Math.min(rise,(start-z)/tread*step):rise
}
// Smooth camera slope above individual solid treads used by feet and ray probes.
export function treadHeight(z){
 return step*Math.max(0,Math.min(n,Math.ceil((start-z)/tread)))
}
// At the upper and lower landings, bring the feet onto the first/last
// tread before the character centre passes the end of the flight.
export function stairPose(x,z,deck){
 if(x>leftAt(z)+.18&&x<rails[1]-.18&&(deck?z>=end-.48&&z<start:z>=start&&z<start+.53))return z
}
export function stairBase(x,z,r){
 // The exposed first tread is approached from the south. Vehicles and
 // pedestrians using the ground path cannot enter or spawn on the flight.
 return hit(x,z,cx,(baseEnd+start)/2,stair.base,start-baseEnd,r)
}
export function stairHeadroom(x,z){
 if(abs(x-cx)>w/2+.55||z> -1.8)return Infinity
 return Math.max(0,Math.min((start-z-.25)/tread*step-2.23,(-z-1.8)*.58)+Math.max(0,abs(x-cx)-w/2-.22)*2)
}
export function loftProbe(x,z,r,y){
 const hole=x>rails[0]&&x<rails[1]&&z>=end&&z<start,near=x>rails[0]-r&&x<rails[1]+r
 if(y>6.27-r)return true
 if(!hole&&y>rise-.19-r&&y<rise+r)return true
 if(near&&z<start+r&&z>end-r){
   const top=treadHeight(z-r)
   if(y<top+r&&(z>baseEnd||y>treadHeight(z+r)-.35-r))return true
   if(Math.min(abs(x-leftAt(z)),abs(x-rails[1]),abs(x-rails[0]))<r+.05&&y>treadHeight(z+r)-.15-r&&y<rise+1+r)return true
 }
 if(y<rise-r)return false
 if(abs(x)>6.56-r||abs(z)>4.62-r)return true
 if(near&&abs(z-start)<r+.05&&y<rise+1+r)return true
 return fittings.some(([a,b,u,v,h])=>y<rise+h+r&&hit(x,z,a,b,u,v,r))
}
// The handrails form a U around the opening on the upper floor. There is
// no shortcut from the side of the flight onto either floor.
export function loftBlocked(x,z,r=.24){
 if(abs(x)>6.56-r||abs(z)>4.62-r)return true
 for(const a of rails)if(hit(x,z,a,(start+end)/2,.088,start-end,r))return true
 if(z>=end&&z<start&&x>rails[0]&&x<leftAt(z)+r+.044)return true
 return hit(x,z,rails[1]-w/2,start,w,.09,r)||fittings.some(([a,b,u,v])=>hit(x,z,a,b,u,v,r))
}
export function homeWalk(walk,X,Z){
 const blocked=(x,z,r)=>loftBlocked(x-X,z-Z,r)
 const loft=makeWalker(blocked,blocked)
 return function walkHome(p,dx,dz,r=.24){
   const x=p.x-X,z=p.z-Z
   // Only the player has a deck field. Other walkers stay at street level.
   const low=leftAt(z)+r+.045,high=rails[1]-r-.045
   const inside=x>=low-.00101&&x<=high+.00101
   const next=z+dz
   // Once clear of the bottom step, lateral motion belongs to the normal
   // walker. Tiny negative dz from sin/cos at 90 degrees must not recapture it.
   if(!p.deck){
     if(p.deck!==false||!inside||z<start||Math.min(z,next)>=start+r-1e-8)
       return walk(p,dx,dz,r)
   }
   if(inside&&z>=end&&(!p.deck||z<start)){
     const target=Math.max(leftAt(next)+r+.045,Math.min(high,x+dx))
     p.x=X+target;p.z=Z+next
     p.deck=next<start
     return Math.hypot(target-x,dz)
   }
   return loft.walk(p,dx,dz,r)
 }
}
