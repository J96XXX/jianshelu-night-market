import {handling,refillQuote,initialReserve,reserveLimit,clearReload,clearRecoil} from './fireControl.js'
import {readLanterns} from './lanterns.js'
import {wearable,coats,shoes,product,wardrobeSize,stallCount} from './goods.js'
import {saleValue,species} from './anglingRules.js'

export const packKey='jl.harbor.inventory'
export const limits={bag:18,vault:48}
export const parts=product('保养零件')
export const gameMeat={kind:'skewer',name:'林野烤肉',hp:22,cost:9}
export const pelt={kind:'pelt',name:'兽皮',cost:16}
const trophy=g=>g.kind==='pelt'?pelt:g.kind===gameMeat.kind&&g.name===gameMeat.name?gameMeat:null
export const huntPrice=g=>trophy(g)?.cost||0
const stackLimit=g=>g.kind==='ammo'?24:g.hp||g.kind==='pelt'||g.kind==='material'||['清凉急救包','丰城纪念袋'].includes(g.name)?20:1
export const category=g=>g.gun?'武器':g.kind==='fish'?'鱼获':g.kind==='pelt'||g.kind==='material'||g.kind==='ammo'?'材料':g.hp?'食物':'用品'
const whole=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max
export function inventory(state,weapons,storage=()=>localStorage){
 state.reserve??=initialReserve()
 const weapon=gun=>({kind:'gun',gun,name:weapons[gun].name,qty:1})
 const bag=[weapon(1)],vault=weapons.flatMap((w,i)=>i>=2&&!w.fixed?[weapon(i)]:[])
 vault.push({...parts,qty:3})
 // A game state with an arrow count receives a real stack in the backpack.
 // Older fixtures omit the field and keep their original one-gun layout.
 if(Number.isSafeInteger(state.arrows)&&state.arrows>0)
   bag.push({kind:'ammo',ammo:'arrow',name:'箭矢',qty:Math.min(24,state.arrows)})
 const closet=[],bins={bag,vault,closet},fish={count:0,value:0}
 let restoredCloset=false
 let equipped=0,available=true,protectedSave=false,balance=state.money,coins=state.coinsCollected
 let ammoDue=Infinity,revision=0
 // Inventory changes save immediately. Automatic fire and reloads share
 // one delayed write instead of serializing the two bags on every shot.
 function scheduleSave(){
   if(ammoDue===Infinity)ammoDue=(state.time||0)+1
 }
 const worn=g=>wearable(g)&&(state.wornCoat===g.name||state.wornShoe===g.name)
 function applyOutfit(coat,shoe){
   state.wornCoat=coat||null;state.wornShoe=shoe||null
   state.armor=coat ? .85 : 1
   state.sprint=shoes[shoe]||1
   state.applyOutfit?.()
 }
 function wear(g){
   if(g==null)applyOutfit(null,null)
   else{
     if(!wearable(g)||!bag.includes(g)&&!closet.includes(g))return false
     const item=worn(g)?null:g.name
     if(coats[g.name])applyOutfit(item,state.wornShoe)
     else applyOutfit(state.wornCoat,item)
   }
   save()
   return true
 }
 function owns(name){return [bag,vault,closet].some(list=>list.some(g=>g.name===name))}
 function shelve(from,g){
   const src=bins[from],dest=from==='closet'?bag:closet
   if(!wearable(g)||!src?.includes(g)||dest===src||dest===bag&&bag.length>=limits.bag)return false
   src.splice(src.indexOf(g),1)
   dest.push(g)
   save()
   return true
 }
 const has=k=>k===0||!!weapons[k]?.fixed||bag.some(g=>g.gun===k)
 function next(dir,canUse=()=>true){
   let k=state.gun
   for(let i=0;i<weapons.length;i++){
     k=(k+dir+weapons.length)%weapons.length
     if(has(k)&&canUse(k))return k
   }
   return state.gun
 }
 function recount(){
   fish.count=fish.value=0
   for(const g of bag)if(g.kind==='fish'){fish.count++;fish.value+=g.value}
 }
 function syncArrows(){
   const g=bag.find(x=>x.kind==='ammo'&&x.ammo==='arrow')
   if(Number.isSafeInteger(state.arrows))state.arrows=g?.qty||0
 }
 // Keep old home checkpoints, price history and records in their own keys.
 // A saved empty box is intentional. Never respawn discarded/stored gear.
 function restore(){
   let saved
   try{saved=JSON.parse(storage().getItem(packKey)||'null')}catch(e){
     if(!(e instanceof SyntaxError)){available=false;protectedSave=true}
     return
   }
   if(saved?.version>2){available=false;protectedSave=true;return}
   if(![1,2].includes(saved?.version)||!Array.isArray(saved.bag)||!Array.isArray(saved.vault))return
   const guns=new Set()
   for(const key of ['bag','vault']){
     const dest=bins[key]
     dest.length=0
     for(const g of saved[key].slice(0,limits[key])){
       if(!g||!whole(g.qty,24)||!g.qty)continue
       if(g.kind==='gun'){
         if(g.gun&&whole(g.gun,weapons.length-1)&&!weapons[g.gun].fixed&&!guns.has(g.gun)){
           dest.push(weapon(g.gun));guns.add(g.gun)
         }
       }else if(g.kind==='fish'){
         const sp=species.find(s=>s.id===g.id)
         if(sp&&g.kg>0&&Number.isFinite(g.kg)&&g.kg<=4&&whole(g.grade,2)&&g.value&&whole(g.value,127))
           dest.push({kind:'fish',id:sp.id,name:sp.name,kg:g.kg,grade:g.grade,value:g.value,qty:1,
             extra:['宝箱','海草'].includes(g.extra)?g.extra:''})
       }else if(trophy(g)&&g.qty<=20)dest.push({...trophy(g),qty:g.qty})
       else if(g.kind==='material'&&g.qty<=20){
         const supply=product(g.name)
         if(supply?.kind==='material')dest.push({...supply,qty:g.qty})
       }
       else if(g.kind==='ammo'&&g.ammo==='arrow'&&g.qty<=24)dest.push({kind:'ammo',ammo:'arrow',name:'箭矢',qty:g.qty})
       else if(['tea','skewer','bowl','wrap','bag'].includes(g.kind)&&typeof g.name==='string'&&
         g.name.length>0&&g.name.length<=48&&whole(g.hp??0,100)&&g.qty<=stackLimit(g)){
         if(wearable(g)&&owns(g.name))continue
         const sku=product(g.name)
         if(sku?.kind===g.kind)dest.push({...sku,qty:g.qty})
         else dest.push({kind:g.kind,name:g.name,hp:g.hp||0,qty:g.qty,cost:whole(g.cost)?g.cost:0})
       }
     }
   }
   if(Array.isArray(saved.closet)){
     restoredCloset=true
     for(const name of saved.closet.slice(0,wardrobeSize)){
       const g=product(name)
       if(wearable(g)&&!owns(name))closet.push({...g,qty:1})
     }
   }
   const outfit=(name,palette)=>[bag,closet].some(list=>list.some(g=>wearable(g)&&g.name===name&&palette[name]))?name:null
   applyOutfit(outfit(saved.wornCoat,coats),outfit(saved.wornShoe,shoes))
   // Keep the five-stall rebate and its stamps in the same transaction.
   if(state.tasted&&Array.isArray(saved.tasted))
     for(const id of saved.tasted.slice(0,stallCount))if(whole(id,stallCount-1))state.tasted.add(id)
   if(saved.lanterns)state.lanterns=readLanterns(saved.lanterns)
   if(whole(saved.money))state.money=balance=saved.money
   if(whole(saved.coins))state.coinsCollected=coins=saved.coins
   if(whole(saved.equipped)&&has(saved.equipped))state.gun=equipped=saved.equipped
   if(Array.isArray(saved.ammo))weapons.forEach((w,i)=>{
     if(whole(saved.ammo[i],w.capacity))state.ammo[i]=saved.ammo[i]
   })
   if(Array.isArray(saved.reserve))weapons.forEach((w,i)=>{
     if(whole(saved.reserve[i],reserveLimit(i)))state.reserve[i]=saved.reserve[i]
   })
   syncArrows()
   recount()
 }
 function save(){
   syncArrows()
   balance=state.money;coins=state.coinsCollected
   ammoDue=Infinity
   if(protectedSave)return false
   try{
     storage().setItem(packKey,JSON.stringify({version:2,bag,vault,lanterns:state.lanterns,closet:closet.map(g=>g.name),wornCoat:state.wornCoat,wornShoe:state.wornShoe,equipped,money:balance,coins,tasted:state.tasted&&[...state.tasted],ammo:state.ammo,reserve:state.reserve}))
     return available=true
   }catch{
     // Retry a transient full/locked store on the existing deferred timer.
     // A protected or unreadable save still exits before any write attempt.
     ammoDue=(state.time||0)+5
     return available=false
   }
 }
 function settle(){
   if(balance!==state.money||coins!==state.coinsCollected||state.time>=ammoDue)save()
 }
 function select(k,temporary=false){
   if(!whole(k,weapons.length-1)||!has(k))return false
   if(k!==state.gun)clearRecoil(state)
   state.gun=k
   state.kick=0
   clearReload(state)
   if(!k)state.aim=false
   if(!temporary&&equipped!==k){equipped=k;save()}
   return true
 }
 // The courier quotes sellable servings, including partially filled stacks.
 function canTakeFood(item){
   return !!item.hp&&(bag.length<limits.bag||bag.some(g=>g.kind===item.kind&&g.name===item.name&&g.qty<stackLimit(item)))
 }
 function insert(key,item){
   const dest=bins[key]
   const max=stackLimit(item)
   // The HUD and bow share one quiver. Never create an invisible overflow stack.
   if(key==='bag'&&item.kind==='ammo'&&state.arrows>=max)return false
   if(max>1){
     const g=dest.find(g=>g.kind===item.kind&&g.name===item.name&&g.qty<max)
     if(g){
       g.qty+=Math.max(1,Math.min(max-g.qty,item.qty||1))
       return true
     }
   }
   if(dest.length>=limits[key])return false
   dest.push({...item,qty:Math.max(1,Math.min(max,item.qty||1))})
   return true
 }
 function add(item,toCloset=false){
   if(!item||item.gun||wearable(item)&&owns(item.name))return false
   if(toCloset){
     if(!wearable(item))return false
     closet.push({...item,qty:1})
     return true
   }
   if(!insert('bag',item))return false
   if(item.kind==='fish')recount()
   if(item.kind==='ammo')syncArrows()
   return true
 }
 function remove(list,g){
   if(g.gun)revision++
   if(!--g.qty)list.splice(list.indexOf(g),1)
   if(g.gun&&list===bag){
     // A temporary selection can differ from the slot restored on load.
     if(g.gun===equipped)equipped=0
     if(g.gun===state.gun){
       clearReload(state);clearRecoil(state)
       state.gun=state.kick=state.meleeSwing=0
       state.aim=false
       state.clearUse?.()
     }
   }
   if(g.kind==='fish')recount()
   if(g.kind==='ammo')syncArrows()
   save()
 }
 function transfer(from,g){
   const src=bins[from],to=from==='bag'?'vault':'bag'
   if(from==='closet'||worn(g)||!src.includes(g)||!insert(to,{...g,qty:1}))return false
   remove(src,g)
   return true
 }
 function discard(g){
   if(!bag.includes(g)||worn(g))return false
   remove(bag,g)
   return true
 }
 function credit(value){
   state.money+=value
   if(state.journal)state.journal.cash.fish+=value
 }
 function land(f){
   const value=saleValue(f)
   const kept=add({kind:'fish',id:f.id,name:f.name,grade:f.grade,kg:f.kg,value,extra:f.bonus?.name||''})
   if(!kept)credit(value)
   save()
   return kept
 }
 function sell(item){
   if(item&&huntPrice(item)&&bag.includes(item)){
     const price=huntPrice(item)
     state.money+=price
     const cash=state.journal?.cash
     if(cash)cash.hunting=(cash.hunting||0)+price
     remove(bag,item)
     return price
   }
   let total=0
   for(let i=bag.length-1;i>=0;i--){
     const g=bag[i]
     if(g.kind==='fish'&&(!item||item===g)){total+=g.value;bag.splice(i,1)}
   }
   if(total){credit(total);recount();save()}
   return total
 }
 // A field pickup accompanies an existing coin, with no extra mesh
 // or bag slot. Prefer the equipped weapon, then another carried gun.
 function scavenge(){
   const eligible=k=>handling[k]&&state.reserve[k]<reserveLimit(k)&&has(k)
   const k=eligible(state.gun)?state.gun:bag.find(g=>eligible(g.gun))?.gun
   if(!k)return ''
   const count=Math.min(reserveLimit(k)-state.reserve[k],Math.ceil(weapons[k].capacity/12))
   state.reserve[k]+=count
   scheduleSave()
   return weapons[k].name+' +'+count
 }
 function restock(){
   const k=state.gun,quote=refillQuote(state)
   if(!quote||!has(k)||state.money<quote.cost)return
   const {n,cost}=quote
   state.money-=cost
   if(state.journal)state.journal.cash.shopping=(state.journal.cash.shopping||0)+cost
   state.reserve[k]+=n
   save()
   return n
 }
 function service(g){
   const k=state.gun
   if(!bag.includes(g)||g.kind!=='material'||!weapons[k].capacity||state.ammo[k]===weapons[k].capacity)return false
   clearReload(state);state.ammo[k]=weapons[k].capacity
   remove(bag,g)
   return true
 }
 function consumeArrow(count=1){
   if(!Number.isSafeInteger(state.arrows)||state.arrows<count)return false
   const g=bag.find(x=>x.kind==='ammo'&&x.ammo==='arrow')
   if(!g)return false
   g.qty-=count
   if(!g.qty)bag.splice(bag.indexOf(g),1)
   syncArrows()
   scheduleSave()
   return true
 }
 function recoverArrow(count=1){
   if(!Number.isSafeInteger(state.arrows)||count<1||state.arrows+count>24)return false
   const ok=insert('bag',{kind:'ammo',ammo:'arrow',name:'箭矢',qty:count})
   if(!ok)return false
   syncArrows();scheduleSave();return true
 }
 function replace(k){
   if(!k||!whole(k,weapons.length-1)||has(k)||vault.some(g=>g.gun===k)||state.money<30||!insert('vault',weapon(k)))return false
   state.money-=30
   if(state.journal)state.journal.cash.shopping=(state.journal.cash.shopping||0)+30
   save()
   return true
 }
 restore()
 if(!owns('海风运动衫')&&!restoredCloset)closet.push({...product('海风运动衫'),qty:1})
 return {bag,vault,closet,shelve,wear,worn,fish,add,canTakeFood,transfer,discard,has,next,select,service,scavenge,restock,land,sell,replace,save,settle,ammoChanged:scheduleSave,scheduleSave,consumeArrow,recoverArrow,
   get arrows(){return state.arrows||0},get revision(){return revision},get available(){return available}}
}
