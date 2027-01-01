// The first letter of a prompt is a shortcut only for an actual action.
// Preserve place names and plain directions, including the home marker.
const keys={E:'互动',F:'上车',M:'菜单',B:'背包',P:'导航'}
export function promptText(line,touch){
 if(!line)return ''
 const key=line[0]
 if(!keys[key]&&key!=='Y')return touch?line.replace('E 反向升窗','点互动反向升窗').replace('E 升降','点互动升降'):line
 if(!touch)return '<kbd>'+key+'</kbd>'+line.slice(1).replace(/　([EFBT0]) /g,'　<kbd>$1</kbd>')
 if(key==='E'&&line.includes('0 超长海钓竿')){
   return '<kbd>互动</kbd>'+line.slice(1).replace('0 超长海钓竿，按住开火抛竿','选钓竿，按住蓄力抛竿')
 }
 if(key==='P'&&line.includes('装备钓竿'))return '<kbd>导航</kbd>'+(line.includes('返街')?'返回建设路':'前往丰城港')+' · 装备栏选钓竿'
 if(key==='Y'||key==='P')return '<kbd>导航</kbd>'+(key==='Y'?'返回建设路':'前往丰城港')+' · 靠近水边点互动抛竿'
 if(key==='B')return '<kbd>背包</kbd>开吃　·　点互动起身'
 const text=line.slice(1).replace(/^上车　·　/,'').replace('　F 出门','　<kbd>出门</kbd>').replace('　B 背包用餐','　<kbd>背包</kbd>用餐').replace('　X 出门','　点出门').replace('　T 挑衅','　可挑衅').replace('·　E ','·　互动 ').replace('　E ','　点互动 ')
 return '<kbd>'+keys[key]+'</kbd>'+text
}

export function touchAction(line,coast,inside){
 if(inside&&line.includes('X 出门'))return 'KeyX'
 if(line.includes('T 挑衅'))return 'KeyT'
 return coast?'KeyP':''
}
