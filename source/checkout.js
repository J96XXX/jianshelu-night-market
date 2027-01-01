import {menuFor,wearable,buffFor,staminaFor} from './goods.js'

// Shop rows retain their catalog object, never accept a price supplied by UI.
// Reject first, insert once, then save the goods and the net balance together.
export function purchase(state,site,item,sendHome=true){
 const {pack,tasted}=state
 if(site.closed)return {error:'closed'}
 if(!menuFor(site).includes(item))return {error:'unlisted'}
 const single=!item.hp&&item.kind!=='material'&&!['清凉急救包','丰城纪念袋'].includes(item.name)
 if(single)for(const bin of ['bag','closet','vault']){
   if(pack[bin].some(x=>x.name===item.name))return {error:bin}
 }
 if(state.money<item.cost)return {error:'poor'}
 const closet=sendHome&&wearable(item)
 if(!pack.add(item,closet))return {error:'full'}
 let reward=0
 if(site.id!=null&&!tasted.has(site.id)){
   tasted.add(site.id)
   if(tasted.size%5===0)reward=30
 }
 state.money+=reward-item.cost
 state.festival?.purchase(site,item.cost)
 pack.save()
 state.journal?.purchase(site,item.cost,reward)
 return {closet,reward}
}

export function eat(state,item){
 if(!item.hp||!state.pack.discard(item))return
 state.journal?.meal()
 const mult=state.seat?1.5:1
 const hp=Math.min(100-state.hp,Math.round(item.hp*mult))
 const stamina=Math.min(100-(state.stamina??100),Math.round(staminaFor(item)*mult))
 state.hp+=hp
 state.stamina=(state.stamina??100)+stamina
 const buff=buffFor(item)
 if(state.lanterns?.gear&2)buff.dur*=1.5
 state.buffs??={}
 state.buffs[buff.key]=Math.max(state.buffs[buff.key]||0,Math.round(buff.dur*mult))
 return {hp,stamina,buff}
}
