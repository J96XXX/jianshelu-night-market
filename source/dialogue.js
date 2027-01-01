import {castKey} from './voiceCast.js'
import {cue,streetCue} from './voiceCues.js'
import {surrenderLines,surrenderDeck,tourist} from './surrender.js'
import {catalogFor,menuFor} from './goods.js'
import {stallBlocked} from './audioScene.js'

// Exact recording scripts, keyed by the basename under audio/voices/.
// Only two of the pier visitors can use the two translated recordings.
export const lines={
 'hawking-01':'来来来，新鲜的烤串咯！刚出炉的，十块钱三串，不好吃不要钱！',
 'hawking-02':'炒粉炒面炒年糕，现炒现卖，锅气十足，来一份不？',
 'hawking-03':'冰镇绿豆汤，清凉解暑，一块钱一碗，走过路过不要错过！',
 'hawking-04':'新鲜的鱼，刚从码头拉回来的，看看这鳞片，亮不亮？',
 'dispute-01':'哎，你撞到我了！走路看着点行不行？算了算了，下次注意点。',
 'dispute-02':'挤什么挤，排队懂不懂？大家都等着呢。',
 'dispute-03':'哎哟我的脚！你这人怎么横冲直撞的。',
 'greeting-01':'哟，回来啦？今天钓着鱼没有？晚上来我摊上吃点热乎的。',
 'greeting-02':'好久不见啊，最近忙什么呢？坐下喝杯茶再走。',
 'greeting-03':'这不是咱们建设路的名人嘛，今天想吃点啥？',
 'fishing-01':'哇，这么大一条！你这手气可以啊，教教我呗。',
 'fishing-02':'码头那边鱼多，傍晚去准没错，我昨天钓了三条。',
 'patrol-01':'都散了都散了，别围着了，有事好好说。',
 'home-01':'到家啦，累了一天，沙发上躺会儿看看电视吧。',
 'weather-01':'这雨说下就下，快把棚子支起来，别淋着客人。',
 'english-01':'Excuse me, where is the night market? It smells amazing here!',
 'english-03':'Sorry, sorry! I was not looking. Are you okay?',
}
const captions={
 'report-01':'喂，出事了！',
 'english-01':'请问，夜市在哪儿？这里闻起来真香！',
 'english-03':'对不起，对不起！我刚才没看路。你没事吧？'
}
const priority={english:0,reminder:1,hawking:1,weather:1,greeting:2,home:3,fishing:3,dispute:4,reconcile:4,surrender:5,patrol:6,report:6}
const distance2=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2
const free=p=>!p.offDuty&&!p.stun&&!p.down&&!p.reaction&&!p.focus&&!p.fear&&!p.anger&&!p.social&&!p.talking
// The recorded offers include prices and quantities. Use a local caption
// for any counter which cannot actually fulfil one of those offers.
export function offerClip(site){
 const items=menuFor(site)
 if(items.some(g=>g.cost===10&&g.kind==='skewer'&&g.name.endsWith('三串')))return 'hawking-01'
 if(['炒粉','炒面','炒年糕'].every(dish=>items.some(g=>g.name.includes(dish))))return 'hawking-02'
 if(items.some(g=>g.name==='冰镇绿豆汤'&&g.cost===1))return 'hawking-03'
 if(items.some(g=>g.name==='新鲜海鱼'))return 'hawking-04'
 if(catalogFor(site))return 'hawking-menu'
}

export function createDialogue(state,world,sound,home,random=Math.random){
 const {player}=state,regular=new WeakSet(),visitors=new WeakSet()
 const deck=surrenderDeck(world,random)
 const cast=world.people.some(p=>p.cast)
 const pick=(kind,p,...ids)=>cue(kind,p,ids,random)
 let focus,due,caller
 let near=new WeakSet(),cool=new WeakMap(),conflicts=new WeakMap(),current=null,scan=0,atHome,raining,armed=false
 let nextStreet=0,nextEnglish=0,nextCatch=0,nextHome=0
 function stop(kind,p){
   if(kind&&current?.kind!==kind||p&&current?.p!==p)return
   const old=current
   current=null
   old?.cancel?.()
 }
 function insideHome(){
   return Math.abs(player.x-home.x)<6.72&&Math.abs(player.z-home.z)<4.8&&player.y<5
 }
 function canUseEnglish(p){
   const hour=state.climate?.sky?.hour
   return hour>=6&&hour<19&&!visitors.has(p)&&state.time>=nextEnglish
 }
 function reserved(){
   return sound.conversing||state.social?.speaking||state.speech&&!state.dispute||caller?.reaction?.kind==='call_police'
 }
 function valid(s){
   const {kind,p}=s
   if(state.down||state.watching||state.sleep||state.modal)return false
   if(s.clock?s.clock.elapsed>s.clock.duration+.25:state.time>=s.end)return false
   if(s.point!==p?.point||s.cast!==p?.cast)return false
   if(p&&(p.offDuty||p.down||p.stun||distance2(p,player)>324))return false
   if(kind==='report')return p.reaction===s.round&&!state.fishing
   if(kind==='surrender'){
     if(state.fishing||reserved())return false
     if(s.pending)return focus===s.round&&p.reaction===focus&&state.aim&&state.gun&&!state.reload&&!state.seat
     return p.reaction===s.round||s.round.retreat&&(!p.reaction||p.reaction===s.round.retreat)
   }
   if(p?.stall?.closed||p?.site?.closed||p?.islandSite?.closed)return false
   if(p&&(kind==='hawking'||kind==='greeting'||kind==='weather')){
     if(p.islandSite!==s.islandSite||p.sit||p.bump||p.snackKind||p.outing||p.resume||p.routine)return false
     // The source may have moved behind a corner while decoding. Check at
     // onset and on the existing low-rate scan, never once per crowd member.
     if(s.pending||state.time>=scan){
       if(p.stall?stallBlocked(world,player,p.stall):world.clear?.(player,p)===false)return false
     }
   }
   if(kind==='weather'&&!state.raining)return false
   if(kind==='fishing'){
     if(state.fishing?.phase!=='caught')return false
     if(!p)return true
     if(!free(p)||p.bump||p.returning||p.resume||p.actor?.root?.visible===false||distance2(p,player)>64)return false
     // Recheck on audio onset, including a late caption fallback. Limit
     // continuous checks during playback to the street scanning cadence.
     if(s.pending||state.time>=scan)return world.clear?.(player,p)!==false
     return true
   }
   if(state.fishing)return false
   if(kind==='home')return insideHome()
   if(kind==='english'){
     const hour=state.climate.sky.hour
     if(state.heat||state.time<(state.nextReport||0)||state.dispute||state.ride||state.seat||
        state.inside||hour<6||hour>=19||distance2(p,player)>36)return false
     return p.i===6?free(p):!p.reaction||['duck','flee'].includes(p.reaction.kind)
   }
   return !p?.reaction&&!p?.fear&&!p?.anger
 }
 function speak(id,p,name){
   if(!id)return false
   const take=typeof id==='object'?id:null
   if(take)id=take.id
   const plea=typeof id==='number',kind=take?.kind||(plea?'surrender':id.split('-')[0]),t=state.time
   const critical=kind==='patrol'||kind==='dispute',report=kind==='report'
   if(sound.conversing||state.sleep||state.modal||state.watching||state.down||
      current&&priority[current.kind]>=priority[kind]||
      p&&!plea&&!report&&(critical?conflicts:cool).get(p)>t)return false
   stop()
   const s=current={p,name,kind,pending:true,end:t+2,round:p?.reaction,point:p?.point,cast:p?.cast,islandSite:p?.islandSite}
   if(p&&!plea&&!report){
     if(critical)conflicts.set(p,t+8)
     cool.set(p,Math.max(cool.get(p)||0,t+(critical?8:32)))
   }
   // Geometry and the crowd around an officer can change during a cold
   // decode. A timeout or a missing file must pass the same check as audio.
   function canStart(){
     return valid(s)&&(!plea||p.actor?.root?.visible!==false&&distance2(p,player)<=144&&
       world.clear?.(player,p)!==false&&deck.eligible(p,id))
   }
   // Only the line that actually starts (or its silent caption) owns history.
   function show(seconds,clock){
     if(current!==s||!s.pending)return
     if(!(seconds?valid(s):canStart()))return stop()
     if(id===20&&!seconds){
       id=deck.draw(p)
       // Never let two cold requests outlive the original event.
       if(s.end-state.time>=1.2)return request()
       s.text=surrenderLines[id].text
     }
     s.pending=false
     s.start=state.time
     s.clock=clock
     // A contact creates a fallback line synchronously. The voiced
     // response owns this line from onset, including a short release.
     if(state.speech?.p===p&&p&&['dispute','patrol','reconcile'].includes(kind)){
       s.delta=state.speech.delta
       state.speech=null
     }
     if(plea){
       deck.commit(p,id,s.start)
       s.end=s.start+(seconds?Math.max(1.8,seconds+.2):2.4)
     }else s.end=s.start+(seconds?seconds+.15:Math.min(6,1.2+s.text.length*.15))
     if(seconds&&(kind==='english'||id===20)){
       if(kind==='english'&&!take)s.text=lines[id]+'　'+captions[id]
       nextEnglish=state.time+300
       visitors.add(p)
     }
   }
   function request(){
     const key=id,line=plea?surrenderLines[key]:null
     const live=()=>current===s&&key===id
     if(key==='hawking-menu'){
       s.text=catalogFor(p.stall||p.islandSite||p.site).offer
       show()
       return
     }
     s.text=take?.text||line?.text||captions[key]||lines[key]
     let clip=line?.id||key
     if(report&&p?.cast){
       // This local exclamation precedes the existing radio report.
       clip='voice-reaction-01'
       s.text='哎呀！　'+captions[key]
     }
     s.clip=p?.cast?castKey(p,clip):cast&&!p?'M/'+clip:clip
     const cancel=sound.line(s.clip,p,(seconds,clock)=>{
       if(live())show(seconds,clock)
     },reason=>{
       if(!live())return
       if(reason==='missing'||reason==='cancel'&&key===20&&s.pending&&!canUseEnglish(p))show()
       else if(reason==='cancel')current=null
       else if(s.clock){
         s.clock=null
         s.ended=true
         s.end=plea?Math.max(s.start+1.8,state.time+.2):state.time+.15
       }else if(plea)s.end=Math.max(s.start+1.8,state.time+.2)
       else s.end=Math.min(s.end,state.time+.15)
     },()=>live()&&canStart()&&(key!==20||canUseEnglish(p)),plea||critical||report)
     if(!live())return
     s.cancel=cancel
     if(!cancel)show()
   }
   request()
   return true
 }
 // A reaction is unique to one hands-up episode. The ray refreshes its age,
 // but never the speech deadline. Losing the target aborts a pending decode.
 function aimed(p){
   const r=p?.reaction
   if(focus!==r){
     if(current?.kind==='surrender'&&current.pending)stop()
     focus=r
     due=state.time+.2
     if(r&&!deck.cooled(p,state.time))r.tried=true
   }
   if(r?.kind!=='cower'||r.tried||state.time<due)return
   r.tried=true
   if(!deck.ready(p,state.time)||reserved()||current&&priority[current.kind]>=priority.surrender)return
   const id=tourist(p,6)&&canUseEnglish(p)&&random()<.03?20:deck.draw(p)
   if(id)speak(id,p)
 }
 function report(p){
   caller=p
   if(current?.kind==='surrender')stop()
   if(!state.social?.speaking&&!state.fishing)speak('report-01',p)
 }
 function quiet(){
   return !current&&!sound.conversing&&!state.dispute&&!state.speech&&!state.down&&!state.fishing&&
     !state.ride&&!state.seat&&!state.inside&&!state.watching&&!state.sleep&&!state.modal&&!state.aim&&!state.heat
 }
 function english(p,i){
   if(!tourist(p,i)||!quiet()||!canUseEnglish(p)||
      state.time<(state.nextReport||0)||cool.get(p)>state.time)return
   if(random()>=(i===6?.03:.02))return
   const id=i===6?(p.cast&&random()<.8?pick('english',p,'english-01','english-02','english-03','english-04'):'english-01'):'english-03'
   if(speak(id,p))nextStreet=state.time+12
 }
 function startled(p){
   if(tourist(p,4)&&['duck','flee'].includes(p.reaction?.kind)&&distance2(p,player)<=36)english(p,4)
 }
 // Hysteresis: staying within range (including a failed draw) never rerolls.
 function entered(p,d,range){
   if(d>36)near.delete(p)
   if(d>range||near.has(p))return false
   near.add(p)
   return true
 }
 function update(){
   const t=state.time
   if(current&&!valid(current))stop()
   if(t<scan)return
   scan=t+.2
   const inside=insideHome()
   const hour=state.climate?.sky?.hour
   if(inside&&atHome===false&&t>=nextHome){
     const id=!cast||random()<.2?'home-01':state.raining?pick('home',null,'home-03','home-05'):
       hour>=21||hour<5?pick('home',null,'home-02','home-04'):pick('home',null,'home-01')
     if(speak(id,null,'你'))nextHome=t+60
   }
   atHome=inside
   const rain=state.raining&&!raining&&raining!==undefined
   raining=state.raining
   const idle=quiet()&&t>=nextStreet&&!inside
   for(const p of world.extras){
     if(p.cast&&(p.job==='patrol'||p.cast.role==='angler')){
       if(!p.returning&&entered(p,distance2(player,p),12)&&idle&&!current&&free(p)&&world.clear(player,p)&&random()<.24&&
          speak(streetCue(p,hour,false,false,random),p))nextStreet=t+12
       continue
     }
     if(!tourist(p,6))continue
     const d=distance2(player,p)
     if(d>36)armed=true
     else if(d<=9&&armed&&!p.returning&&!(p.evacuation>t)&&!p.activity){
       armed=false
       if(idle&&free(p)&&world.clear(player,p))english(p,6)
     }
     if(!cast)break
   }
   for(const p of world.people){
     const shop=p.job==='shop'&&p.site
     const vendor=p.job==='cook'&&p.stall
     if(!vendor&&!shop&&p.job!=='local'&&p.job!=='buy'&&!regular.has(p)&&!(p.cast&&(!p.job||p.job==='story')))continue
     const d=distance2(vendor||p,player)
     // A passing cyclist, a diner taking a turn, or someone framing a
     // shot cannot greet us. Only arm their approach once hands are free.
     if(p.offDuty||p.outing||p.resume||p.sit||p.routine||p.activity&&p.activity!=='fish'||p.bump||p.snackKind){
       if(d>36||p.offDuty)near.delete(p)
       continue
     }
     const entry=entered(p,d,vendor?16:7)
     if(!idle||current||!entry&&!(rain&&vendor&&d<16)||!free(p)||p.site?.closed||cool.get(p)>t)continue
     if(vendor?stallBlocked(world,player,vendor):!world.clear(player,p))continue
     let id
     if(p.cast){
       const known=regular.has(p)
       if(rain&&vendor||random()<(p.job==='story'?.58:known?.35:.2)){
         id=streetCue(p,hour,rain,known,random)
         if(!id&&(vendor||shop||p.islandSite))id=offerClip(vendor||shop||p.islandSite)
         if(vendor&&rain&&random()<.18)id='weather-01'
       }
     }else if(vendor&&rain)id='weather-01'
     else if(shop){
       if(random()<.2)id=offerClip(shop)
     }else if(regular.has(p)||!vendor){
       if(random()<.35){
         if(!vendor)id='greeting-02'
         else if(['tea','cold'].includes(catalogFor(vendor)?.form))id='hawking-menu'
         else id=random()<.5?'greeting-01':'greeting-03'
       }
     }else if(random()<.2)id=offerClip(vendor)
     if(id&&speak(id,p))nextStreet=t+12
   }
 }
 // Stage 2's customer handover can also start a vendor sample. A vendor
 // gets one cooldown whichever path spoke first.
 function canCall(p){
   return quiet()&&state.time>=nextStreet&&!(cool.get(p)>state.time)
 }
 function called(p){
   cool.set(p,state.time+32)
   nextStreet=state.time+12
 }
 function dispute(p,shove,fast){
   if(current&&priority[current.kind]>priority.dispute)return
   if(current&&(current.kind!=='dispute'||shove)){
     if(shove&&current.pending&&current.p===p)conflicts.delete(p)
     stop()
   }
   if(p.job==='patrol'||p.storyDef?.id==='dou')return
   // Leave some light warnings text-only. A follow-up shove can then speak
   // without playing two lines from the same person in quick succession.
   if(!fast&&!shove&&random()>=.5)return
   const old=shove?'dispute-03':fast?'dispute-01':'dispute-02'
   const id=!p.cast||'MF'.includes(p.cast.code)&&random()<.22?old:
     p.cast.code==='O'?pick('dispute',p,'dispute-03','reaction-01'):
     shove?pick('dispute',p,'dispute-04','dispute-05'):pick('dispute',p,'dispute-01','reaction-01')
   speak(id,p)
 }
 function caught(fish){
   if(state.time<nextCatch)return
   let friend
   let nearest=64
   for(const list of [world.extras,world.people])for(const p of list){
     if(!(p.job==='pier'&&p.name==='钓友'||p.islandRole==='angler'&&p.cast?.code==='M')||!free(p)||p.bump||p.returning||p.resume)continue
     const d=distance2(player,p)
     if(d<nearest&&p.actor?.root?.visible!==false&&world.clear?.(player,p)!==false){friend=p;nearest=d}
   }
   const id=!cast||random()<.24?(fish.kg>=1?'fishing-01':'fishing-02'):
     fish.kg>=1.5?pick('fishing',friend,'reaction-03','fishing-05','fishing-04'):pick('fishing',friend,'fishing-01','fishing-02','fishing-04')
   if(speak(id,friend,'钓友'))nextCatch=state.time+15
 }
 function reset(){
   stop()
   focus=caller=null
   near=new WeakSet();cool=new WeakMap();conflicts=new WeakMap();armed=false
   atHome=raining=undefined
   scan=nextStreet=nextHome=nextCatch=0
 }
 function call(p){
   if(!canCall(p)||p.site?.closed||p.reaction||p.down||p.offDuty)return
   const id=streetCue(p,state.climate?.sky?.hour,false,regular.has(p),random)||offerClip(p.stall||p.site)
   if(speak(id,p))called(p)
 }
 return {cast,update,stop,reset,aimed,report,caught,dispute,startled,canCall,called,call,meet:p=>regular.add(p),
   reconcile(p){
     if(!p.cast)return
     cool.delete(p)
     speak(pick('reconcile',p,'reconcile-01','reconcile-02'),p)
   },
   sample(p){
     if(current||!quiet())return
     cool.delete(p)
     conflicts.delete(p)
     if(speak(streetCue(p,19,false,false,()=>0),p))nextStreet=state.time+12
   },
   mediate(p){stop();if(p)speak('patrol-01',p)},
   get waitingFor(){return current?.pending||current?.clock?.elapsed<0?current.p:null},
   get bubble(){return current?.pending||current?.clock?.elapsed<0?null:current}}
}
