// The renderer and both speech paths consume the same immutable casting call.
// Body class controls silhouette and small within-register variations only.
export const registers=Object.freeze({
 M:['male','adult',130], F:['female','adult',209], Y:['male','young',158],
 G:['female','young',239], O:['male','elder',111], C:['female','child',310]
})
const everyday=['Female_Adult_02','Male_Adult_07','Business_Female_01','Construction_Male_02','Female_Adult_16']
const male=everyday[1],female=everyday[0]
const parts={
 cook:['Chef_Female_01','F'],grill:[male,'M'],tea:[female,'G'],
 rider:['Delivery_Male_01','M'],patrol:['Police_Male_05','M'],
 chen:[male,'O'],zhou:[male,'O'],linwan:[everyday[2],'G'],ajie:[male,'Y'],
 hai:[everyday[4],'F'],dou:['Female_Child_02','C'],
 angler:[male,'M'],visitor:[female,'F'],clerk:[everyday[2],'F'],sales:[male,'M']
}
export function counterRole(job,site,i){
 if(job==='cook'){
   // Hot grill, wok and braise counters have a different uniform and register.
   return /烤串|烧烤|生蚝|鱿鱼|锡纸|铁板|丰城小吃|卤|牛杂|烤鸭|烤面筋|烤翅|烤红薯|鸡排|烤冷面/.test(site?.name)?'grill':'cook'
 }
 if(job==='shop')return /点点|奶茶|茶百道|古茗|蜜雪|益禾|烧仙草|沪上/.test(site?.name)?'tea':i%3?'clerk':'sales'
 return job==='rider'?'rider':''
}
export function castFor(index,role=''){
 const [model,register]=parts[role]||[everyday[Math.abs(index)%5]]
 const sex=model.includes('Female')?'female':'male'
 const code=register||(sex==='male'?'M':'F')
 const [gender,age]=registers[code]
 if(gender!==sex||(age==='child')!==model.includes('_Child_'))throw Error('模型与声部不符 '+model)
 const body=age==='child'?'儿童':age==='elder'?'清瘦':age==='young'?'轻捷':
  ['grill','patrol'].includes(role)||model.includes('Construction')?'壮实':index%3===0?'高挑':'匀称'
 const width=({'壮实':1.066,'清瘦':.96,'轻捷':.968,'高挑':.976})[body]||1
 const pitch=(body==='壮实'?.966:1)+((index*7)%5-2)*.009
 return Object.freeze({role,model,code,gender,age,body,width,pitch,voice:sex==='male'?'Kangkang':'Yaoyao'})
}
export function bindCast(p,index,role){
 const a=p.actor,c=a.cast||castFor(index,role)
 if(a.model&&a.model.name!=='Rocketbox_'+c.model)throw Error('角色模板不一致 '+p.name)
 Object.assign(p,{cast:c,voice:c.voice,pitch:c.pitch,ageGroup:c.age})
 if(a.root?.scale){
   a.root.scale.x*=c.width
   a.root.scale.z*=c.width
 }
 return p
}
export function castKey(p,id){
 const c=p?.cast
 if(!c)return id
 const [gender,age]=registers[c.code]
 if(c.gender!==gender||c.age!==age||p.voice!==c.voice||p.ageGroup!==c.age||
    p.actor?.cast&&p.actor.cast!==c||p.actor?.model&&p.actor.model.name!=='Rocketbox_'+c.model||
    c.model.includes('Female')!==(gender==='female')||c.model.includes('_Child_')!==(age==='child')||
    c.voice!==(gender==='female'?'Yaoyao':'Kangkang')||parts[c.role]&&parts[c.role][1]!==c.code)
   throw Error('角色声部已改变 '+p.name)
 return c.code+'/'+id
}
