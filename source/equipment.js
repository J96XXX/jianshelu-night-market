// Slot numbers are also the persisted IDs. Keep the original six in place.
export const BOW=7, CLUB=8, ROD=9, LIGHT=10, MACHETE=11
export const weapons=[
 {name:'徒手',rate:.38,capacity:0,range:2.25},
 {name:'半自动手枪',rate:.24,capacity:12,range:62},
 {name:'冲锋枪',rate:.084,capacity:32,range:46},
 {name:'霰弹枪',rate:.74,capacity:6,range:28},
 {name:'战术步枪',rate:.14,capacity:24,range:78,kenney:true},
 {name:'脉冲卡宾',rate:.26,capacity:16,range:64,energy:true,kenney:true},
 {name:'震荡冲击炮',rate:.92,capacity:4,range:42,shockwave:2.8,kenney:true},
 {name:'反曲弓',fixed:true,rate:.58,capacity:0,range:55,use:'拉弓',bow:true,arrowCost:1},
 {name:'木短棍',fixed:true,rate:.48,capacity:0,range:2.7,use:'挥击',melee:true,combo:true,arc:1.12,stamina:14,knockback:2.6},
 {name:'海钓竿',extension:'超长海钓竿',fixed:true,capacity:0,tool:true,use:'蓄力'},
 {name:'手电筒',fixed:true,capacity:0,tool:true,use:'开灯'},
 {name:'砍刀',rate:.56,capacity:0,range:2.95,use:'挥砍',melee:true,combo:true,arc:1.32,stamina:19,knockback:3.7}
]
export const keys='1234567890-='
const codes=Array.from(keys,k=>({
  '-':'Minus','=':'Equal'
}[k]||'Digit'+k))
export const slotFor=code=>codes.indexOf(code)
export const codeFor=k=>codes[k]
// A blade can swing on the skateboard. A seated driver has no melee
// attack, so keep that slot out of the wheel and touch cycle in vehicles.
export const allowed=(slot,ride)=>!ride||!weapons[slot].fixed&&(!weapons[slot].melee||!!ride.skate)
export function drawDrop(state){
 const age=state.time-state.equipAt
 if(!(age>=0&&age<.26))return 0
 return (1-age/.26)**2
}
export const bowPower=state=>state.drawAt==null?0:Math.min(1,(state.time-state.drawAt)/.86)

// These helpers keep the combat math deterministic so the runtime and the
// regression tests use the same charge curve and projectile integration.
export const bowDamage=power=>Math.round(18+62*Math.min(1,Math.max(0,power))**1.35)
export const arrowSpeed=power=>18+30*Math.min(1,Math.max(0,power))
export const arrowPosition=(origin,velocity,age,gravity=-9.8)=>({
 x:origin.x+velocity.x*age,
 y:origin.y+velocity.y*age+.5*gravity*age*age,
 z:origin.z+velocity.z*age
})

// A single trackpad swipe can emit more than 100 subpixel wheel events.
// Preserve discrete mouse notches and start each new gesture immediately.
export function wheelStep(){
 let last=-Infinity,next=0,sign=0,pixels=0
 return ({deltaX=0,deltaY:y,deltaMode=0,timeStamp:t,ctrlKey})=>{
   if(ctrlKey||!y||Math.abs(deltaX)>Math.abs(y))return 0
   const dir=Math.sign(y)
   if(deltaMode||!Number.isFinite(t))return dir
   const first=sign!==dir||t-last>160||t<last
   sign=dir;last=t;pixels+=Math.abs(y)
   if(!first&&(t<next||pixels<36))return 0
   pixels=0
   next=t+65
   return dir
 }
}
