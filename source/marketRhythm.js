// Counter identity and rhythm shared by the street, the cooks and Web Audio.
// Keep this module independent of Three and the browser for the simulation.
const ramp=(a,b,x)=>{
 const u=Math.min(1,Math.max(0,(x-a)/(b-a)))
 return u*u*(3-2*u)
}
export function cooker(name){
 if(/冰粉|面包|冰凉|奶茶|水果|凉皮|凉面|凉拌|果汁|钵钵鸡|麻糍/.test(name))return
 if(/烤鸭|卤味/.test(name))return 'cleaver'
 if(/牛杂|土豆粉|卤串|串串香|汤锅/.test(name))return 'broth'
 if(/铁板|炒|煎|炸|锅贴|手抓饼|鸡蛋饼|鸡排|臭豆腐|章鱼小丸子|烤冷面|鸡蛋肉汉堡/.test(name))return 'wok'
 if(/烧烤|烤|炭火|锡纸烧|生蚝|羊肉串|牛肉串|一元一串/.test(name))return 'grill'
}
export function stallLight(kind){
 return kind==='grill'?0xff9145:kind==='wok'?0xffb15e:kind==='broth'?0xffcd82:kind==='cleaver'?0xffb185:0xffdfb1
}
// A quick flare followed by a long decay. The plume and sizzle read the
// same simulation clock, so opening a menu cannot desynchronise them.
export function stovePulse(t,z){
 const seed=z*1.618
 const wave=t*(.197+.048*Math.sin(seed))+seed
 const a=wave-Math.floor(wave)
 return ramp(0,.066,a)*(1-ramp(.066,.39,a))
}
export function footTraffic(hour=20,rain=0){
 const lunch=ramp(10.5,12,hour)*(1-ramp(12.5,14.5,hour))
 const supper=ramp(15.75,19,hour)*(1-ramp(21,23.5,hour))
 const day=ramp(5.5,8,hour)*(1-ramp(22,24,hour))
 return (.08+.22*day+.32*lunch+.70*supper)*(1-.56*rain)
}
// Narrow groups arrive at neighbouring blocks in sequence. No respawning
// or time-of-day teleport. Agents return to their trip after the sale.
export function streetPace(i,t,z,crowd){
 return crowd*(.75+.25*Math.sin(.177*t+.17*z+.42*(i%3)))
}
// Both sides of the counter can be occupied independently. Check the
// nearer spot, a little farther along the same counter, then the other side.
export function atCounter(x,z,player){
 return (player.x-x)**2+(player.z-z)**2<.68**2
}
export function counterSlot(stall,mask,person,player,clear){
 if(mask===3)return
 const side=Math.sign(stall.x)||1
 const x=side*Math.min(2.18,Math.max(.9,Math.abs(stall.x)-1.38))
 const near=Math.abs(player.x-x)<.92&&Math.abs(player.z-stall.z)<1.28
 const first=near?player.z>stall.z?1:2:person.z<stall.z?1:2
 for(let pass=0;pass<2;pass++){
   const slot=pass?3-first:first
   if(mask&slot)continue
   for(let j=0;j<2;j++){
     const z=stall.z+(slot===1?-1:1)*(j?.91:.51)
     if(!atCounter(x,z,player)&&(!clear||clear(x,z)))return {x,z,slot}
   }
 }
}
