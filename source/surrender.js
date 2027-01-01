import {pleas} from './voiceLibrary.js'
import {menuFor} from './goods.js'
import {bystanders} from './reactions.js'
import {onCoast} from './crossing.js'

// Stems under audio/voices/. Replace 01–19 in place for dialect recordings.
// 20 is English only. The captions below are the short Chinese bubble texts.
export const surrenderLines=[null,
 {id:'voice-surrender-01',text:'您看，两只手都举了！'},
 {id:'voice-surrender-02',text:'八块都给你！要不……七块五？'},
 {id:'voice-surrender-03',text:'饶了我吧，还没开张哩！'},
 {id:'voice-surrender-04',text:'别吓我！加俩蛋算我的！'},
 {id:'voice-surrender-05',text:'冰粉我请！碗要还啊……'},
 {id:'voice-surrender-06',text:'我就想借个道……我绕！'},
 {id:'voice-surrender-07',text:'我不动！眨个眼行吧？'},
 {id:'voice-surrender-08',text:'钱给你，留两块坐车嘛！'},
 {id:'voice-surrender-09',text:'我就出来买块冻米糖啊……'},
 {id:'voice-surrender-10',text:'我不慌，是腿自己抖！'},
 {id:'voice-surrender-11',text:'够高了吧？再举得踮脚喽！'},
 {id:'voice-surrender-12',text:'我修表的，手可抖不得呀！'},
 {id:'voice-surrender-13',text:'放我回去吧，家里等着吃粉呢！'},
 {id:'voice-surrender-14',text:'我不跑！滑板都戒了！'},
 {id:'voice-surrender-15',text:'别对着我！我就拍了个饼！'},
 {id:'voice-surrender-16',text:'我投降！别跟我妈说啊……'},
 {id:'voice-surrender-17',text:'我没哭……是辣椒呛的……'},
 {id:'voice-surrender-18',text:'先把枪放下！有话慢慢说。'},
 {id:'voice-surrender-19',text:'大伙儿让一让！把枪收了。'},
 {id:'voice-surrender-20',text:'求你别开枪！我就是来吃小吃的！'},
]

// The visitor also owns the daylight English greeting (048).
export const tourist=(p,i)=>p.job==='pier'&&p.post===true&&p.name==='游客'&&p.i===i
function crowdNear(p,world){
 for(const q of bystanders(world)){
   if(q!==p&&q.job!=='patrol'&&!q.down&&!q.offDuty&&q.actor?.root.visible&&
      (p.x-q.x)**2+(p.z-q.z)**2<=49&&world.clear(p,q))return true
 }
 return false
}
export function pleaOptions(p,world){
 const list=choices(p,world)
 return p.cast?list.filter(i=>pleas[i].includes(p.cast.code)):list
}
function choices(p,world){
 if(p.job==='patrol')return crowdNear(p,world)?[18,19]:[18]
 if(p.job==='cook'){
   const list=[1,2,3]
   if(p.stall?.name){
     const menu=menuFor(p.stall)
     if(menu.some(g=>/煎饼|加蛋手抓饼/.test(g.name)))list.unshift(4)
     if(menu.some(g=>g.name.includes('冰粉')))list.unshift(5)
   }
   return list
 }
 if(tourist(p,6))return [7,10]
 const market=p.job!=='pier'&&p.x>=-18&&p.z>=-205&&!onCoast(p.x,p.z)
 const youth=market?[16,17]:[16]
 if(p.storyId==='chen')return [12,11,13]
 if(p.storyId==='ajie')return [14,...youth]
 if(p.storyId==='linwan')return [15,...youth]
 if(p.ageGroup==='elder')return [11,13]
 if(p.ageGroup==='young')return youth
 return market?[6,7,8,9,10]:[6,7,8,10]
}

// Draw without replacement. A cancelled decode must not consume a turn,
// the character's first line, or either cooldown.
export function surrenderDeck(world,random){
 const history=new WeakMap(),recent=[]
 let next=0
 const cooled=(p,t)=>t>=(history.get(p)?.next??0)
 const ready=(p,t)=>t>=next&&cooled(p,t)
 function draw(p){
   const h=history.get(p),pool=pleaOptions(p,world)
   // A dish can be sold by several cooks in a row. Prefer the special
   // on first encounter unless the street just heard it.
   if(!h&&[4,5,12,14,15].includes(pool[0])&&!recent.includes(pool[0]))return pool[0]
   const eligible=pool.filter(n=>n!==h?.last)
   if(!eligible.length)return
   let left=eligible.filter(n=>!h?.used.has(n))
   if(!left.length)left=eligible
   const fresh=left.filter(n=>!recent.includes(n))
   const bag=fresh.length?fresh:left
   return bag[Math.floor(random()*bag.length)]
 }
 function commit(p,n,t){
   const used=history.get(p)?.used??new Set()
   if(used.has(n))used.clear()
   used.add(n)
   history.set(p,{last:n,next:t+20,used})
   next=t+2.5
   recent.unshift(n)
   if(recent.length>2)recent.pop()
 }
 // Revalidate only at onset, never reshuffle an in-flight line.
 function eligible(p,n){
   return n===20?tourist(p,6)&&(!p.cast||p.cast.code==='F'):pleaOptions(p,world).includes(n)
 }
 return {cooled,ready,draw,commit,eligible}
}
