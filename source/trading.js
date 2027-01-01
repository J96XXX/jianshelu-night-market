// Doors stay walkable throughout the day, including when a shop closes around a player.
export function hours(name,stall){
 if(!stall){
   if(/银行/.test(name))return [0,24] // self-service lobby
   if(/台球|烤肉|炸鸡|卤味/.test(name))return [11,1]
   if(/酥|文具|百货/.test(name))return [8,22]
   return [9,22]
 }
 if(/饼|面包|鸡蛋|粉|面|麻糍/.test(name))return [6,23]
 if(/果|瓜|糖水|冰|凉|栗|烤鸭|卤味/.test(name))return [10,23]
 return [16,2]
}

export function trading([start,end],hour){
 return start<end?hour>=start&&hour<end:hour>=start||hour<end
}

// Use exactly the same counter for model selection and trade. Spawn data
// is still an array until initWorld has built the interactive site objects.
export function nearestCounter(sites,x,z,shop){
 let best=Infinity,site
 for(const s of sites){
   if(shop&&x*s.side<=0)continue
   const d=shop?Math.abs(z-(s.centre??s.z)):Math.hypot(x-s.x,z-s.z)
   if(d<best){best=d;site=s}
 }
 return site
}
export function setupTrading(world){
 const sites=[...world.stalls,...world.doors]
 for(const s of sites){
   s.hours=hours(s.name,s.id!==undefined)
   s.schedule=s.hours.map(h=>String(h).padStart(2,'0')+':00').join('–')
 }
 // Assign counters once. A nudge must not change which cook serves an order.
 const vendors=world.vendors=new Map()
 for(const p of world.people){
   const shop=p.job==='shop'
   if(!shop&&p.job!=='buy'&&p.job!=='cook')continue
   p.site=nearestCounter(shop?world.doors:world.stalls,p.x,p.z,shop)
   if(shop&&p.site)(world.clerks??=new Map()).set(p.site,p)
   if(p.job==='cook'&&p.site){
     p.stall=p.site
     vendors.set(p.stall,p)
   }
 }
 let last=-1
 return hour=>{
   if(Math.floor(hour)===last)return
   last=Math.floor(hour)
   for(const s of sites)s.closed=!trading(s.hours,hour)
 }
}
