import {MathUtils} from 'three'
import {beginLeisure,advanceLeisure,nextLeisure,pages} from './leisure.js'

const {smoothstep:e}=MathUtils
// Coordinates in bay space. Only the final weight transfer may enter the
// solid seat or shower tray. Safe approaches double as exit positions.
function spot(x,z,yaw,top,landings,eye,look,panel=false){
 return {x,z,yaw,top,sideSeat:top>0&&yaw===0,landings:landings.map(([x,z])=>({x,z})),eye,look,panel}
}
const east=Math.PI/2
export const stations={
 table:spot(3.63,3.50,0,.52,[[2.92,3.62],[4.34,3.62]],
   [2.19,1.95,2.38],[3.63,.92,3.32,53]),
 desk:spot(-2.06,-3.50,0,.52,[[-1.39,-3.45],[-2.74,-3.46]],
   [-.51,1.83,-3.92],[-2.06,.94,-3.71,54]),
 wc:spot(-5.05,-4.117,Math.PI,.562,[[-5.05,-3.38],[-4.75,-3.36]],
   [-6.27,1.7,-2.49],[-5.05,.84,-3.98,57]),
 shower:spot(-6.08,-4.02,2.79,0,[[-6.08,-3.2],[-5.81,-3.19]],
   [-5.4,1.62,-1.76],[-6.08,1.02,-4.02,63]),
 stove:spot(5.29,1.55,east,0,[[5.22,1.55],[5.25,1.89]],
   [4.56,1.96,3.42],[5.39,1.06,1.55,60]),
 fridge:spot(4.96,3.94,east,0,[[5.13,3.93],[4.96,3.74]],
   [4.73,1.95,1.93],[5.25,1.06,3.94,58]),
 robe:spot(5.32,-1.41,-east,0,[[5.28,-1.4],[5.25,-1.11]],
   [2.96,1.23,-.86],[5.32,.94,-1.41,50],true),
 catch:spot(-5.73,1.28,-east,0,[[-5.82,1.28],[-5.85,.91]],
   [-3.76,1.67,.67],[-5.99,1.11,1.28,59],true),
 trophy:spot(3.37,1.26,0,0,[[3.37,1.15],[3.04,1.18]],
   [2.12,1.61,3.19],[3.37,1.12,.9,53],true)
}

// Visibility graph limited to a few corners of the current furnishing.
// No pathfinding or room scans during play after the action starts.
export function approach(from,place,free){
 const via=place===stations.table?[[2.28,1.74],[4.99,1.74],[2.28,4.12],[4.98,4.12]]:
   place===stations.desk?[[-1.41,-2.78],[-2.79,-2.78]]:
   place===stations.wc?[[-4.33,-3.36]]:
   place===stations.trophy?[[1.55,1.21],[5.24,1.21]]:
   place===stations.catch?[[-5.85,.88],[-5.85,2.5]]:[]
 const nodes=[from,...place.landings,...via.map(([x,z])=>({x,z}))]
 const d=[0],done=[],prev=[]
 for(;;){
   let i=-1
   for(let k=0;k<nodes.length;k++)if(!done[k]&&d[k]!=null&&(i<0||d[k]<d[i]))i=k
   if(i<0)return
   if(i&&i<=place.landings.length){
     const path=[]
     for(;i;i=prev[i])path.unshift(nodes[i])
     return path
   }
   done[i]=true
   const a=nodes[i]
   for(let j=1;j<nodes.length;j++){
     if(done[j])continue
     const b=nodes[j],dx=b.x-a.x,dz=b.z-a.z,r=Math.hypot(dx,dz)
     if(d[j]<=d[i]+r)continue
     const n=Math.max(1,Math.ceil(r/.052))
     let k=n
     for(;k>0;k--)if(!free(a.x+dx*k/n,a.z+dz*k/n))break
     if(!k){d[j]=d[i]+r;prev[j]=i}
   }
 }
}
const titles={shower:'热水淋浴',wc:'卫生间',stove:'海鲜面',fridge:'冰水',fruit:'鲜橘'}
const verbs={tea:'续茶',book:'翻页',wc:'冲水',shower:'再洗一次',stove:'再来一碗',fridge:'再喝一杯',fruit:'再吃一颗'}
const notes=[
 '五月初三，沿防波堤往东。灯塔下水深，海鲈鱼会追着银亮的小鱼上浮。',
 '西栈桥，薄暮。风从渔船背后吹过来，浮漂抖了两下，提竿时正好撞见落日。',
 '雨落在铁皮顶上。把湿透的海图摊在书桌上，沿着旧折痕，画下回家的航线。'
]
export function beginHome(w,kind=w.activity){
 const a=w.leisure=beginLeisure(kind)
 a.table=w.place===stations.table
 a.desk=w.place===stations.desk
 a.pages=a.desk?notes:pages
 a.action=verbs[kind]
 return a
}
export function nextHome(w,fruit=false){
 const a=w.leisure
 if(fruit&&a.table){
   if(a.kind==='fruit'&&a.locked)return false
   beginHome(w,'fruit')
   return true
 }
 if(a.kind==='fruit'&&!fruit){
   if(a.locked)return false
   beginHome(w,'tea');return true
 }
 if(a.kind==='tea'||a.kind==='book')return nextLeisure(a)
 if(a.locked||w.place?.panel)return false
 beginHome(w)
 return true
}
export function flush(a,note){
 if(a.paid)return
 a.paid=true
 a.caption='哗啦——冲干净了。'
 note(340,115,.14,.13,'triangle')
 note(1850,320,1.16,.23,'noise',.06)
 note(408,134,.88,.18,'noise',.34)
}
function heal(state,n){
 const gain=Math.max(0,Math.min(n,100-state.hp))
 state.hp+=gain
 return gain?'生命 +'+Number(gain.toFixed(1)):'生命已满'
}
export function advanceHome(a,dt,state,note){
 const k=a.kind
 if(k==='tea'||k==='book'){
   advanceLeisure(a,dt,state,note)
   if(a.lastPage!==a.page){
     a.lastPage=a.page
     a.title=k==='tea'?(a.table?'餐桌 · 春茶':'港口春茶'):
       (a.desk?'《航海手记》':'《港湾闲话》')+'　'+(a.page+1)+' / '+a.pages.length
   }
   a.locked=k==='tea'?a.time<6:!!a.turn||a.time<.65
   return
 }
 const t=a.time+=dt
 a.title=titles[k]
 if(k==='shower'){
   a.locked=t<6
   // While the tap remains open alternate a rinse with towelling off.
   // Only an explicit new wash can grant another benefit.
   const phase=t%6.55
   a.spray=e(phase,0,.32)-e(phase,4.75,5.15)
   a.scrub=e(phase,.28,1)-e(phase,2.55,3.12)
   a.wipe=e(phase,2.69,3.4)-e(phase,5.44,6.32)
   // Overlap only two short bursts. The mixer owns teardown on exit.
   const i=Math.floor(t/.31)
   if(phase<4.94&&i!==a.drop){
     a.drop=i
     note(2450+260*Math.sin(i),1740,.65,.132,'noise')
     if(i%3===0)note(570,282,.28,.072,'noise')
   }
   if(t<2.78)a.caption='热水打开了，揉洗头发。'
   else if(t<5.01)a.caption='把肩膀和手臂擦一擦。'
   else if(!a.paid){
     a.paid=true
     state.stamina=Math.min(100,(state.stamina??100)+30)
     state.buffs.clean=Math.max(state.buffs.clean||0,90)
     state.buffs.warmth=Math.max(state.buffs.warmth||0,45)
     a.caption=heal(state,15)+' · 暖身 45 秒 · 清洁 90 秒，冲刺更省力'
     note(850,1460,.18,.06)
   }
 }else if(k==='wc'){
   a.locked=t<2.25
   a.press=e(t,.32,.88)-e(t,1.07,1.6)
   if(t<.89&&!a.paid)a.caption='坐稳，伸手按下水箱按钮。'
   else flush(a,note)
 }else if(k==='stove'||k==='fridge'||k==='fruit'){
   a.locked=t<3.2
   a.lift=e(t,.6,1.52)-e(t,2.14,3.09)
   if(k==='fridge'){
     // Fill only while the rim is under the nozzle. Clear the housing
     // horizontally before lifting and reverse the path when setting down.
     a.flow=e(t,.06,.13)-e(t,.47,.56)
     a.water=e(t,.08,.56)-e(t,1.64,2.12)
     a.draw=e(t,.58,.86)-e(t,2.83,3.13)
     a.lift=e(t,.83,1.52)-e(t,2.14,2.84)
     if(t>=.06&&!a.pouring){a.pouring=true;note(1640,970,.43,.067,'noise')}
     if(t>=3.1&&!a.docked){a.docked=true;note(1190,690,.075,.045,'triangle')}
   }
   if(t<1.53)a.caption=k==='stove'?'端起面碗，吹一吹热汤。':k==='fruit'?'剥开一颗橘子。':t<.56?'按下出水键，接一杯冰水。':'端起杯子，喝口凉的。'
   else if(!a.paid){
     a.paid=true
     note(k==='fruit'?3200:860,340,.37,.12,'noise')
     a.caption=(k==='stove'?'吃了一碗海鲜面':k==='fruit'?'吃了颗鲜橘':'冰水解渴')+'　'+heal(state,k==='stove'?25:k==='fruit'?8:5)
   }
 }
 if(a.stage<0){
   a.stage=0
   note(k==='wc'?176:840,311,.22,.069,k==='wc'||k==='robe'?'noise':'triangle')
 }
}
