import {menuFor} from './goods.js'
// The dialogue, HUD and notebook must agree even if the player fulfilled a
// request before meeting the character, or used the tea after accepting.
export function wish(id,state,bag,touch=false){
 switch(id){
  case 'chen':return bag.some(g=>g.name==='茉莉奶茶'&&g.qty>0)?'':'买茉莉奶茶 ¥9'
  case 'ajie':return state.skateJumps>=1?'':touch?'点滑板，再点跳跃':'上板再跳跃 · K + 空格'
  case 'linwan':return state.tasted.size>=3?'':'不同摊位消费 '+state.tasted.size+'/3'
  case 'zhou':return state.hits>=3||state.dancedAtZhou?'':'气球 '+state.hits+'/3 或在身旁跳舞'
 }
}
export function stallOffer(s,state){
 // Location-only markers have no SKU to quote.
 if(!s.name)return {cost:0,full:false}
 let cost=Infinity,min=Infinity
 for(const g of menuFor(s)){
   if(g.cost<min)min=g.cost
   if(g.cost<cost&&state.pack?.canTakeFood?.(g)!==false)cost=g.cost
 }
 return {cost:cost===Infinity?min:cost,full:cost===Infinity&&min!==Infinity}
}
export function nearestStall(world,state){
 let best,score=Infinity,priority=Infinity
 for(const s of world.stalls){
  if(state.tasted.has(s.id))continue
  const d=Math.hypot(s.x-state.player.x,s.z-state.player.z)
  const {cost,full}=stallOffer(s,state)
  const rank=s.closed?3:full?2:cost>state.money?1:0
  if(rank<priority||rank===priority&&d<score){best=s;score=d;priority=rank}
 }
 return best
}
export function route(def,state,bag,world,touch=false){
 const todo=wish(def.id,state,bag,touch)
 if(!todo)return [def.name+' · 可交付',def.z,def.x]
 if(def.id==='chen'){
  const tea=world.doors.find(d=>d.name.includes('茶百道'))
  if(tea)return ['茉莉奶茶 · '+tea.name+(tea.closed?' '+tea.schedule:''),tea.z,tea.side*6.17]
 }
 if(def.id==='linwan'){
  const stall=nearestStall(world,state)
  if(stall)return [stall.name.trim()+(stall.closed?' '+stall.schedule:''),stall.z,stall.x]
 }
 return [def.name+' · '+todo,def.z,def.x]
}
