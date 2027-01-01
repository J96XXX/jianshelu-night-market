// One optional itinerary. Only the current marker owns progress. Selecting
// another destination suspends the trip without changing orders or stock.
import {roadZ,approachX} from './crossing.js'
import {bridgeStart,bridgeEnd,portals,spawn,portalAt} from './island.js'
import {arrivedAt} from './guidance.js'

const town=spawn('town'),gate=portals[0]
const legs=[
 ['花拱门 · 建设路夜市',42,0],
 ['丰城港 · 门架',roadZ,approachX],
 ['群岛大桥 · 港端',gate.z,gate.x],
 ['西礁岛 · 杜瓦尔街',town.z,town.x]
]
const notes=['到夜市了 · 逛摊后沿金线去丰城港','穿过门架，沿码头往东上桥',
 '直走过桥，或在光圈内快速通行','抵达杜瓦尔街 · 逛完沿金线回家','夜游五站到齐 · 菜单查看票根']
export function nightTrip(home){
 const route=[...legs,home],stamps=[]
 function step(d,p,ride,time,inside){
   if(!d?.tour||d.tour!==stamps.length+1)return
   // The player can catch the gate at its very edge, drive past it in
   // the outer lane, or commit a jump before the next HUD refresh.
   let arrived
   if(d.home)arrived=inside&&!ride
   else if(d.tour===2)arrived=Math.abs(p.x-approachX)<3&&Math.abs(p.z-roadZ)<4.5
   else if(d.tour===3)arrived=p.z>=bridgeEnd||p.z>=gate.z&&Math.abs(p.x-gate.x)<6||portalAt(p)===gate
   else arrived=arrivedAt(d,p,ride)
   if(!arrived)return
   stamps.push(time)
   return notes[stamps.length-1]
 }
 return {step,get next(){return route[stamps.length]},get number(){return stamps.length+1},
   get ticket(){return stamps.map((t,i)=>route[i][0].split(' · ')[0]+' '+t).join('　')}}
}

// Bridge bearings depend on the selected destination, then the actual
// traveller's heading. Turning the camera alone should not reverse them.
export function toHarbor(p,d){
 return d?d.z<p.z:Math.cos(p.a)>0
}
export function bridgeDistance(p,d){
 const back=toHarbor(p,d)
 const meters=Math.round(back?p.z-bridgeStart:bridgeEnd-p.z)
 return '跨海段 · '+meters+(back?' m 到港':' m 到岛')
}
export function travelPrompt(line,p,d,ride,touch){
 const gate=portalAt(p)
 if(gate){
   const reverse=d&&(gate.to==='arrival'?d.z<gate.z:d.z>gate.z)
   if(ride?.skate&&!ride.lift&&!ride.vy&&!line)return reverse?'沿金线直行过桥':(touch?'点收板，再点互动快速通行':'按 K 收板，再按 E 快速通行')
   if(reverse&&line){
     const back=gate.to==='arrival'?'去西礁岛':'去丰城港'
     if(line.startsWith('E快速通行'))return 'E反向快返 · '+back
     if(line.includes('　E 快速通行'))return line.replace('　E 快速通行','　E 反向快返'+back)
   }
 }
 // Do not advertise a competing route over a selected pin. Keep real
 // interactions, including a nearby car, shop, pier and the cancel key.
 if(d&&line&&(line.startsWith('P')||line.startsWith('左转前往')||line.startsWith('出街口左转')||line.startsWith('西礁岛 · 靠近店门')))return ''
 return line
}
export function tripHint(stage,p,ride,touch){
 if(p.deck)return '沿木梯下楼，穿过客厅到码头'
 // Resuming a trip can put the player on the wrong side of the
 // crossing. A pier is also south of the quay, but is not on the bridge.
 const map=touch?'菜单':'M'
 const island=p.z>=bridgeEnd
 const onBridge=p.z>=bridgeStart&&!island&&Math.abs(p.x-gate.x)<7
 if(stage>=1&&stage<=3&&(island||onBridge))return '先沿金线返港，再去'+['','花拱门','港口门架','港端光圈'][stage]
 if(stage&&p.z>=bridgeStart&&!island&&!onBridge)return '先沿栈桥退回码头，再跟金线走'
 switch(stage){
  case 1:return p.x>120?(p.z<roadZ-3?'从临海一侧出门，沿码头向西走':'沿码头向西，穿过门架回建设路'):p.x>12?'沿海滨路回街口，找花拱门':'走到花拱门下，路边可选购小吃'
  case 2:return p.x>approachX?'沿码头向西回到港口门架':'沿海滨路去港口 · 途中可到林间小径找野兽'
  case 3:return p.x>gate.x+2?'沿码头向西，转上群岛大桥':p.x<approachX-4?'沿海滨路回港，再上群岛大桥':'沿码头向东，转上群岛大桥'
  case 4:
   if(!island&&!onBridge)return '跟金线回港上桥，桥头光圈可快速通行'
   if(p.z<gate.z+7)return ride?.skate?'直行过桥 · 收板后可快速通行':'直行过桥 · 光圈内可快速通行'
   if(p.z<bridgeEnd)return '过桥后在第一个路口右转'
   return '沿金线进老城，杜瓦尔街可逛店'
  case 5:
   if(p.z>=bridgeEnd)return Math.abs(p.x-gate.x)<6&&p.z<portals[1].z-portals[1].r?'沿大桥直行返港':'沿金线回桥头 · 可快速返港'
   if(onBridge)return '下桥沿码头向东去恶搞之家'
   if(p.x<approachX-4)return '沿海滨路回港，沿码头往东走'
   return ride?'在门外'+(ride.skate?'收板':'下车')+'，步行进屋':'走进恶搞之家，收好夜游票根'
  default:return '木梯上二楼 · '+map+'可选夜游五站'
 }
}
