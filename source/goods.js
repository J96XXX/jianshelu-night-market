import {doorStock,stallStock} from './streetCatalog.js'
import {islandStock} from './islandStock.js'

// Compile once. The journal, quest guide, dialogue and checkout read the same
// frozen items. A name is also the persistent stack key in inventory v1/v2.
const products=new Map(),doors=new Map(),stalls=[],island=new Map(),bySign=new Map()
const chilled=new Set()
export const coats=Object.create(null),shoes=Object.create(null),shoeColors=Object.create(null)
const clean=s=>s.replace(/\s/g,'')
function register(spec,form){
 const [,name,yuan,hex]=spec.match(/^(.+?)(\d+)(?:\/([\da-f]{6}))?$/)
 const cost=Number(yuan)
 const kind=({coat:'bag',shoe:'bag',cold:'bowl'})[form]||form
 if(form==='coat')coats[name]=parseInt(hex,16)
 if(form==='shoe'){
   shoeColors[name]=parseInt(hex,16)
   shoes[name]=1+Math.min(22,Math.max(6,cost-16))/100
 }
 if(form==='cold')chilled.add(name)
 const hp=kind==='bag'||kind==='material'?0:Math.min(42,Math.round(cost*(kind==='tea'?2.625:2.4)))
 const item=Object.freeze({name,cost,kind,hp})
 if(products.has(name))throw Error('Duplicate stock: '+name)
 products.set(name,item)
 return item
}
function load(stock,index){
 for(const row of stock.trim().split('\n')){
   const [key,sign,type,form,tip,list]=row.split('|')
   const goods=Object.freeze(list.split(' ').map(spec=>register(spec,form)))
   const first=goods[0]
   const offer=first.name+' ¥'+first.cost+'，'+tip
   const entry=Object.freeze({sign,type,form,goods,offer})
   if(index===stalls)stalls[Number(key)-1]=entry
   else index.set(index===doors?key+'|'+sign:Number(key),entry)
   if(index!==island&&!bySign.has(clean(sign)))bySign.set(clean(sign),entry)
 }
}
load(doorStock,doors)
load(stallStock,stalls)
load(islandStock,island)
export const product=name=>products.get(name)
export const stallCount=stalls.length
export const wardrobeSize=Object.keys(coats).length+Object.keys(shoes).length
export const wearable=g=>g?.kind==='bag'&&!g.hp&&!!(coats[g.name]||shoes[g.name])
export function catalogFor(s){
 if(s.building!=null){
   const entry=island.get(s.building)
   return entry?.sign===s.type?entry:undefined
 }
 if(s.id!=null){
   const entry=stalls[s.id]
   return entry&&entry.sign===clean(s.name)?entry:undefined
 }else if(s.z!=null){
   const entry=doors.get(s.z+'|'+s.name)
   if(entry||s.side!=null)return entry
 }
 // Unlocated references (e.g. a sign on the map) use the first branch.
 return bySign.get(clean(s.name))
}
// Name-only legacy references have no door coordinates. Do not guess apparel
// for unknown counters. New sites must have a row in the corresponding table.
const legacy={
 奶茶:['茉莉奶茶','冰镇西瓜汁','柠檬冰茶','杨枝甘露'],
 服装店:['靛蓝夹克','松绿夹克','赤陶夹克'],鞋店:['轻便跑鞋','复古帆布鞋'],
 果汁:['冰镇西瓜汁'],铁板烧烤:['香辣小串'],鸡蛋饼:['葱花鸡蛋饼'],
 糖水铺:['冰粉糖水'],烤串:['香辣小串'],香辣烧烤:['香辣肉串三串']
}
export function menuFor(s){
 const entry=catalogFor(s)
 if(entry)return entry.goods
 const sign=clean(s.name)
 const single=product(sign)
 if(single)return [single]
 const names=legacy[sign]
 return Array.isArray(names)?names.map(product):[]
}
export function foodTone({name}){
 if(/西瓜|草莓|红糖|麻辣|香辣|酸辣|酱香|炭烤|卤|赤陶/.test(name))return 1
 if(/柠檬|甘露|桂花|蒜蓉|甜|鲜|加蛋|孜然|松绿/.test(name))return 2
 return 0
}
export function buffFor(g){
 if(!g?.hp)return null
 if(g.kind==='tea'||chilled.has(g.name)||/冰粉|凉虾|糖水|水果|青芒/.test(g.name))return {key:'refresh',label:'清爽加速',dur:60}
 if(g.kind==='skewer')return {key:'focus',label:'撸串提神',dur:45}
 return {key:'warmth',label:'热食回元',dur:40}
}
export const staminaFor=g=>g.hp?Math.min(40,Math.ceil(g.hp*(buffFor(g).key==='refresh'?1.5:.75))):0
