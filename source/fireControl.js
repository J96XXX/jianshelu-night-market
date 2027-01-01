import {weapons} from './equipment.js'
const {abs,atan2,cos,exp,max,min,PI,sin,sqrt,tan}=Math
const deg=PI/180
// Half-angles and recoil in degrees. Slot IDs are also save IDs.
export const handling=[
 null,
 {hip:1.45,ads:.23,rise:1.26,side:.34,bloom:.56,seconds:.92,price:5},
 {hip:2.15,ads:.48,rise:.78,side:.38,bloom:.49,seconds:1.08,price:9},
 {hip:3.35,ads:1.27,rise:3.1,side:.6,bloom:1.1,seconds:1.42,price:8},
 {hip:1.78,ads:.19,rise:1.13,side:.29,bloom:.42,seconds:1.16,price:10},
 {hip:1.2,ads:.16,rise:.96,side:.23,bloom:.32,seconds:.98,price:9},
 {hip:2.3,ads:.64,rise:3.8,side:.78,bloom:1.5,seconds:1.65,price:12}
]
export const reserveLimit=k=>4*(weapons[k]?.capacity||0)
export const initialReserve=()=>weapons.map(w=>w.capacity*2)

export function refillQuote(s){
 const k=s.gun,p=handling[k]
 if(!p||s.reserve[k]>=reserveLimit(k))return
 const cap=weapons[k].capacity,n=min(cap,reserveLimit(k)-s.reserve[k])
 return {n,cost:Math.ceil(p.price*n/cap)}
}

export function clearReload(s){
 s.reload=s.reloadGun=s.reloadDuration=0
 s.reloadPhase='idle'
}
export function beginReload(s){
 const k=s.gun,p=handling[k]
 if(!p||s.seat||s.fishing||s.down||s.boarding||s.reload||s.ammo[k]>=weapons[k].capacity||!(s.reserve[k]>0))return false
 s.reloadGun=k
 s.reload=s.reloadDuration=p.seconds*(s.buffs?.focus>0?.85:1)
 s.reloadPhase='extract'
 return true
}
// No resources change hands until the magazine locks in. A newly pressed
// trigger may interrupt extraction only if the current mag can fire.
export function bufferTap(s,pressed,remaining){
 return !!(pressed&&remaining>0&&remaining<=.075&&weapons[s.gun]?.capacity&&s.ammo[s.gun]>0&&
   !s.reload&&!s.boarding&&!s.seat&&!s.down&&!s.fishing)
}
export function triggerReady(s,pressed){
 if(!s.reload)return true
 if(!pressed||s.reloadPhase!=='extract'||!s.ammo[s.gun])return false
 clearReload(s)
 return true
}
export function tickReload(s,dt){
 const k=s.reloadGun
 if(!k)return 0
 if(!s.reload||k!==s.gun||s.down||s.boarding||s.fishing||s.seat){
   clearReload(s)
   return 0
 }
 s.reload=max(0,s.reload-dt)
 if(s.reload>1e-8){
   if(s.reload<=s.reloadDuration*.32)s.reloadPhase='seat'
   return 0
 }
 const n=min(weapons[k].capacity-s.ammo[k],s.reserve[k])
 s.reserve[k]-=n
 s.ammo[k]+=n
 clearReload(s)
 return n
}
export function spread(s){
 const p=handling[s.gun]
 if(!p)return 0
 const motion=min(1.5,abs(s.ride?.speed??s.footSpeed??0)/(s.ride?10:4))
 return deg*((s.ads?p.ads:p.hip)+(motion*1.05+(s.bloom||0))*(s.ads?.56:1))
}
export function conePixels(angle,fov,height){
 return max(4,min(84,Math.round(tan(angle)*height*.5/tan(fov*deg*.5))))
}
// Uniform area on the tangent disc. Use camera axes so vertical shots
// have the same distribution and a camera roll cannot skew the spread.
export function coneRay(dir,matrix,halfAngle,u,v){
 const r=sqrt(u)*tan(halfAngle),x=r*cos(v*2*PI),y=r*sin(v*2*PI)
 const e=matrix.elements
 return dir.set(dir.x+x*e[0]+y*e[4],dir.y+x*e[1]+y*e[5],dir.z+x*e[2]+y*e[6]).normalize()
}
export function clearRecoil(s){
 s.riseLeft=s.sideLeft=s.bloom=s.recoverDelay=0
}
export function kickGun(s,random){
 const p=handling[s.gun]
 const gain=deg*(s.ads?.72:1)
 const up=min(p.rise*gain,.16-(s.riseLeft||0),max(0,(s.pitch||0)+1.35))
 const side=p.side*gain*(2*random-1)
 s.pitch=(s.pitch||0)-up
 s.yaw=(s.yaw||0)+side
 s.riseLeft=(s.riseLeft||0)+up
 s.sideLeft=(s.sideLeft||0)+side
 s.lastPitch=s.pitch;s.lastYaw=s.yaw
 s.recoverDelay=.115
 s.bloom=min(3.6,(s.bloom||0)+p.bloom)
}
// Player correction spends the outstanding recoil. Do not pull the camera
// below the original line when the player has already compensated.
export function recoverGun(s,dt){
 if(!s.bloom&&!s.riseLeft&&!s.sideLeft)return
 s.bloom=max(0,s.bloom-2.75*dt)
 s.riseLeft=max(0,s.riseLeft-max(0,s.pitch-s.lastPitch))
 const dx=s.yaw-s.lastYaw
 if(dx*s.sideLeft<0)s.sideLeft=Math.sign(s.sideLeft)*max(0,abs(s.sideLeft)-abs(dx))
 const elapsed=max(0,dt-s.recoverDelay)
 s.recoverDelay=max(0,s.recoverDelay-dt)
 const decay=exp(-12*elapsed)
 const up=s.riseLeft<.00005?0:s.riseLeft*decay
 const side=abs(s.sideLeft)<.00005?0:s.sideLeft*decay
 s.pitch=min(1.35,s.pitch+s.riseLeft-up)
 s.yaw-=s.sideLeft-side
 s.riseLeft=up;s.sideLeft=side
 s.lastPitch=s.pitch;s.lastYaw=s.yaw
}
export function incomingHit(s,p){
 s.damageFrom=atan2(p.x-s.player.x,s.player.z-p.z)
 s.damageUntil=s.time+.84
}
