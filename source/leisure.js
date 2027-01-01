import {MathUtils} from 'three'
const {smoothstep:e,lerp}=MathUtils

export const pages=[
 '码头的猫收了三条鱼当定金，答应替我看船。回来时船还在，鱼少了四条。',
 '阿婆说海雾里要听雾笛。我跟着一声长鸣走了半里，找到了卖热豆浆的大叔。',
 '今晚试钓月亮。刚有一点咬钩的意思，隔壁船一开，碎成了满港的银鳞。',
 '失物招领处挂着一只左脚拖鞋。第二天，右脚那只自己漂来报案了。'
]
const pulse=(t,a,b,c,d)=>e(t,a,b)-e(t,c,d)
// The last quarter releases the page and brings the hand back.
export const pageAngle=flip=>Math.PI*e(flip,.03,.76)
export function beginLeisure(kind){
 return {kind,time:0,page:0,flip:0,stage:-1,paid:false,turn:0}
}
export function nextLeisure(a){
 if(a.kind==='tea'){
   if(a.time<6)return false
   a.time=.95;a.stage=-1;a.paid=false;a.drop=-1
 }else{
   if(a.turn||a.time<.65)return false
   a.turn=a.time
 }
 return true
}

// Advance only while actually seated. A blocked stand can return to this
// same page or cup, so completing a sip cannot pay out twice.
export function advanceLeisure(a,dt,state,note){
 a.time+=dt
 const t=a.time
 if(a.kind==='book'){
   if(!a.turn&&t>=7)a.turn=t
   a.flip=a.turn?e(t-a.turn,0,.91):0
   if(a.flip===1){
     a.page=(a.page+1)%(a.pages||pages).length
     a.time=.7;a.turn=a.flip=0
   }
   const stage=a.turn?1:0
   if(a.stage!==stage){
     a.stage=stage
     note(2950,980,.19,.073,'noise')
     note(1110,3180,.15,.037,'noise',.14)
     if(!stage)a.caption=(a.pages||pages)[a.page]
   }
   return
 }
 // Schedule one short water accent at a time. No long queue of
 // delayed voices left behind if the player stands during the pour.
 if(t>=1.85&&t<3.25){
   const i=Math.floor((t-1.85)/.29)
   if(i<4&&a.drop!==i){
     note(390+i*51,780+i*42,.099,.043)
     a.drop=i
   }
 }
 const stage=t<1?0:t<1.85?1:t<3.25?2:t<4.1?3:t<5.12?4:t<6?5:6
 if(stage===a.stage)return
 a.stage=stage
 switch(stage){
   case 0:a.caption='温杯，醒茶。窗外的风正好。';note(1230,1070,.18,.064);break
   case 1:a.caption='茶香出来了，慢慢提壶。';note(1840,1750,.12,.055);break
   case 2:a.caption='茶倒七分，余下三分留给海风。'
     note(1530,2230,1.32,.093,'noise')
     break
   case 3:a.caption='等一等……有点烫。';note(990,710,.1,.061,'triangle',.48);break
   case 4:a.caption='吹开浮叶，趁热抿一口。';note(2460,1090,.35,.044,'noise',.46);break
   case 5:{
     if(a.paid)break
     a.paid=true
     const gain=Math.min(12,Math.max(0,100-state.hp))
     state.hp+=gain
     state.buffs.warmth=Math.max(30,state.buffs.warmth)
     a.caption='回甘了！　'+(gain?'生命 +'+Number(gain.toFixed(1)):'生命已满')+'　·　暖身 30 秒'
     note(540,290,.17,.046,'triangle')
     break
   }
   case 6:note(1540,1390,.22,.056);break
 }
}

// All hand and prop targets are local to the sitting actor, in metres.
// The cantilever tray brings the pot within arm's reach before lifting.
export function teaPose(a){
 const t=a.time
 const slide=e(t,0,.95),lift=pulse(t,1.03,1.78,3.32,4),pour=pulse(t,1.55,2,3.16,3.56)
 const sip=pulse(t,4.1,4.96,5.36,6.03)
 a.slide=slide
 a.trayY=a.table?.865:.472+.249*slide
 a.z=a.table?lerp(-.68,-.547,slide):lerp(-1.5,-.525,slide)
 a.potX=.207-.11*lift
 a.potY=a.trayY+.116+.244*lift
 a.tilt=pour*.82
 a.cupX=-.083+.06*sip
 a.cupY=a.trayY+.077+(a.table?.34:.444)*sip
 a.cupZ=a.z+(a.table?.244:.222)*sip
 a.sip=sip
 a.grip=pulse(t,.42,1,3.92,4.44)
 a.hold=pulse(t,3.54,4.13,6,6.57)
}
