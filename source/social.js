import {incomingHit} from './fireControl.js'
import {castFor,counterRole,castKey} from './voiceCast.js'
import {counterCues,cue} from './voiceCues.js'
import {packView} from './packView.js'
import {purchase,eat} from './checkout.js'
import {weapons} from './actors.js'
import {available} from './streetGames.js'
import {createArcade} from './arcade.js'
import {nearestStall,route,wish} from './wish.js'
import {bystanders,impactPerson,startle,clearReaction} from './reactions.js'
import {id} from './hud.js'
import {distance,cos,sin,abs,PI} from './world.js'
import {catalogFor,menuFor,coats,shoes,shoeColors,wearable,buffFor,foodTone,staminaFor} from './goods.js'
import {makeFood} from './food.js'
import {STORY_DEFS,storyTalk} from './stories.js'
import lines from './lines.json' with {type:'json'}

export function socialLife(world,state,hero,hud,sound,modal,move,action,camera,scene,loot,dance){
 const {player}=state
 state.applyOutfit=()=>hero.dye(coats[state.wornCoat]||null,shoeColors[state.wornShoe]||null,
   ({'靛蓝夹克':1,'松绿夹克':2,'赤陶夹克':3,'海风运动衫':4})[state.wornCoat]||1+(coats[state.wornCoat]%4||0))
 if(state.wornCoat||state.wornShoe)state.applyOutfit()
 const bag=state.pack?.bag||[],props=new Map()
 const arcade=createArcade(state,sound,modal,hud)
 let playPrompt=false
 function wishRoute(){return route(state.tracked,state,bag,world,hud.touch)}
 function wishLabel(){
   const d=state.tracked
   if(!d)return ''
   return d.name+' · '+(wish(d.id,state,bag,hud.touch)||'可交付 +¥'+d.rewardMoney)
 }
 const pane=id('sheet'),rows=id('options'),caption=id('caption')
 let current=null,stay=0,eating=0,echo=null,who=null,count=0,last=-1,tableProp=null,tablePropStay=0,regenAcc=0
 const shopkeepers=new Map(),narrator={name:'你',cast:castFor(1)}
 narrator.voice=narrator.cast.voice
 narrator.ageGroup=narrator.cast.age
 let conversation=null
 function endConversation(){
   conversation=null
   caption.hidden=true
 }
 // Cancel the actual previous owner (including a pending decode) before
 // the contact system starts the next line, without muting other buses.
 function interruptConversation(){
   const previous=conversation
   endConversation()
   echo=null
   previous?.cancel?.()
 }
 function canSpeak(s){
   const p=s.p
   if(state.watching||state.sleep||state.fishing||state.down||s.counter?.closed)return false
   if(!p)return !s.counter||state.modal||distance(s.counter,player)<=18
   if(s.counter&&(p.stall||p.islandSite||p.site)!==s.counter)return false
   return !p.offDuty&&p.point===s.point&&p.cast===s.cast&&
     (state.modal||distance(p,player)<=18)&&
     (s.kind==='ouch'||!p.down&&!p.stun&&!p.reaction)
 }
 function updateConversation(){
   const s=conversation
   if(!s)return null
   // A new surrender, impact or island assignment supersedes the previous
   // interaction even if its audio is still being decoded.
   if(!canSpeak(s)){
     endConversation()
     s.cancel?.()
     return null
   }
   if(s.pending)return null
   if(!s.clock)s.elapsed=(performance.now()-s.began)/1000
   if(s.clock?s.clock.elapsed>s.clock.duration+.15:s.elapsed>=s.end-s.start){
     endConversation()
     s.cancel?.()
     return null
   }
   if(s.clock?.elapsed<0)return null
   caption.hidden=!(state.modal&&!arcade.active)
   return s
 }
 function say(p,group,i){
   if(!p)return
   const set=lines[group],hour=state.climate?.sky?.hour??20
   // A daytime shopper should never be greeted with “晚上好”. Remember
   // the last choice per speaker even if other voices intervened.
   const start=group==='hello'&&hour>=5&&hour<18?1:0
   let idx=i??start+count++%(set.length-start)
   if(i==null&&p.lastLine===group+idx)idx=start+(idx-start+1)%(set.length-start)
   if(i==null)p.lastLine=group+idx
   const site=p.stall||p.islandSite||p.site
   const take=(group==='stall'||group==='shop')&&site&&
     cue('hawking',p,counterCues(site,true))
   const line=take?.text||set[idx]
   last=state.time
   p.talking=Math.min(3.7,.85+line.length*.145)
   who=p
   state.dialogue?.stop()
   sound.silence?.()
   echo=null
   caption.hidden=true
   const key=castKey(p,take?.id||group+'-'+idx)
   const counter=group==='shop'||group==='stall'||group==='poor'||group==='thanks'?site:null
   const s=conversation={p:p.actor?p:null,point:p.point,cast:p.cast,counter,name:p.name,text:line,kind:take?.kind||group,pending:true,clip:key}
   function begin(seconds,clock){
     if(s!==conversation||!s.pending)return
     if(!canSpeak(s)){endConversation();return}
     s.pending=false
     s.start=state.time
     s.clock=clock
     const length=seconds||p.talking
     s.end=s.start+length
     s.began=performance.now()
     p.talking=length
     id('speaker').textContent=p.name
     id('sentence').textContent=line
     updateConversation()
   }
   if(!state.muted)s.cancel=sound.line?.(key,s.p,begin,reason=>{
     if(s!==conversation)return
     if(reason==='missing')begin()
     else endConversation()
   },()=>s===conversation&&canSpeak(s),false,true)
   if(!s.cancel)begin()
   return line
 }
 function close(){
   if(!state.modal)return
   view.hide()
   pane.hidden=true
   modal(false)
 }
 function show(tag,title,lead,buttons){
   pane.classList.remove('shopping')
   view.hide()
   modal(true)
   caption.hidden=true
   id('shopTitle').textContent=title
   id('tag').textContent=tag
   id('lead').textContent=lead
   id('balance').textContent='¥ '+state.money
   rows.replaceChildren()
   buttons.forEach(([name,detail,fn],i)=>{
     const btn=document.createElement('button')
     const number=document.createElement('kbd'),txt=document.createElement('span'),hint=document.createElement('b')
     number.textContent=i<9?i+1:'·'
     txt.textContent=name
     hint.textContent=detail
     btn.append(number,txt,hint)
     if(name.startsWith('小游戏 ·'))btn.className='playLink'
     // A queued second tap can belong to a hidden or replaced menu.
     btn.onclick=()=>{if(state.modal&&!pane.hidden&&rows.children[i]===btn)fn()}
     rows.append(btn)
   })
   rows.scrollTop=0
   pane.hidden=false
 }
 id('dismiss').onclick=close
 pane.onclick=e=>{if(e.target===pane)close()}
 function hotkey(code){
   if(arcade.active){arcade.press(code);return}
   if(view.hotkey(code))return
   if(/^Digit[1-9]$/.test(code))rows.children[+code.slice(-1)-1]?.click()
   else if(['Escape','KeyE','KeyB','KeyQ','KeyM'].includes(code))close()
 }
 function face(p){
   p.social=4.5;p.fear=0
   p.angle=Math.atan2(p.x-player.x,p.z-player.z)
   p.actor.root.rotation.y=p.angle
 }
 function target(range=2.75,melee=false){
   let best=null,score=Infinity
   for(const p of bystanders(world)){
     if(!melee&&(p.reaction||p.post))continue
     if(p.down||abs(p.z-player.z)>range)continue
     const d=distance(p,player)
     if(d>range)continue
     const dot=((p.x-player.x)*sin(state.yaw)-(p.z-player.z)*cos(state.yaw))/Math.max(.01,d)
     if(dot<(melee?.26:-.3)&&d>.56)continue
     let value=d-dot*(melee?.85:1.1)
     if(p.storyId&&!melee)value-=.45
     if(value<score&&world.clear(player,p)){best=p;score=value}
   }
   return best
 }
 function tableNear(){
   if(state.inside||state.ride||!world.tables)return null
   let best=null,bestDist=2.15
   for(const tb of world.tables){
     const d=distance(player,tb)
     if(d<bestDist){best=tb;bestDist=d}
   }
   return best
 }
 function clearTableProp(){
   if(tableProp){tableProp.removeFromParent();tableProp=null}
   tablePropStay=0
 }
 function sitDown(tb){
   if(!tb||state.seat)return
   const seats=tb.stools.slice().sort((a,b)=>distance(player,a)-distance(player,b))
   const free=q=>!state.contacts||state.contacts.free(q.x,q.z)
   const take=q=>state.ecology?.vacateStool?.(q)!==false&&free(q)
   // Prefer sitting together. A seated diner need only move at a full table.
   const s=seats.find(q=>free(q)&&take(q))||seats.find(take)
   if(!s){hud.toast('两边都有人，等个空位吧');return}
   state.seat={table:tb,x:s.x,z:s.z,yaw:s.yaw}
   state.portrait=state.dancing=false
   if(state.gun)action.equip(0)
   move(s.x,s.z,s.yaw)
   hud.toast(hud.touch?'点背包吃喝享 1.5 倍加成 · 点互动起身':'已入座　·　按 B 在桌边吃喝享 1.5 倍加成　·　E / WASD 起身')
 }
 function standUp(auto=false){
   if(!state.seat||auto&&state.seat.retry>state.time)return
   const {table,x,z,yaw}=state.seat
   const side=table.x<0?1:-1
   let ox,oz
   for(const [dx,dz] of [[side*.85,0],[side*1.1,.25],[side*1.1,-.25],[0,z>table.z?.65:-.65],[side*.9,.8],[side*.9,-.8],[side*1.6,0]]){
     if(world.blocked(x+dx,z+dz))continue
     if(state.contacts&&!state.contacts.free(x+dx,z+dz))continue
     ox=x+dx;oz=z+dz
     break
   }
   if(ox===undefined){
     state.seat.retry=state.time+.16
     if(!auto||!(state.seat.warn>state.time))hud.toast('桌边被挡住了，请稍等一下再起身')
     if(!(state.seat.warn>state.time))state.seat.warn=state.time+1.5
     return
   }
   state.seat=null
   clearTableProp()
   move(ox,oz,yaw)
   hud.toast('已起身')
 }
 function taunt(p=target(3.4)){
   if(!p){hud.toast('面对附近的路人再按 T');return}
   if(p.down||p.stun)return
   face(p)
   p.insults++
   say(narrator,'reply')
   const angry=p.brave&&p.job!=='cook'&&p.job!=='story'
   echo={at:state.time+1.05,p,point:p.point,cast:p.cast,group:angry?'fight':p.insults>1?'back':'retort',angry}
 }
 function calm(p){
   p.anger=p.swing=p.insults=p.fear=0
   p.cool=2.5
   face(p)
   say(p,'sorry')
 }
 function host(){
   if(state.ride||state.down||state.seat||state.inside)return
   return state.hosts?.find(p=>!p.offDuty&&available(p.game,state.climate?.sky.hour??20)&&!p.reaction&&!p.down&&!p.stun&&!p.anger&&
     distance(p,player)<=2.65&&world.clear(player,p))
 }
 function talk(p=target(),stall=null){
   if(!p){hud.toast('走近并面对一位路人');return}
   if(p.stun)return
   face(p)
   if(p.game){
     const play=()=>{
       pane.hidden=caption.hidden=true
       arcade.open(p)
     }
     const extras=[['小游戏 · '+p.game.title,'开局',play]]
     if(hud.touch&&dance&&p.storyId==='zhou'&&!state.dancedAtZhou&&state.hits<3)
       extras.push(['跳舞给周叔看','街头舞步',()=>{close();dance()}])
     if(stall)extras.push([stall.name,stall.closed?stall.schedule:'选购',()=>store(stall)])
     const tb=tableNear()
     if(tb)extras.push(['桌边就座','歇脚',()=>{close();sitDown(tb)}])
     if(p.storyId)storyTalk(p,state,bag,hud,sound,show,close,say,taunt,calm,extras)
     else if(extras.length===1)play()
     else show(p.storyDef.role,p.storyDef.name,p.game.invite,extras)
     return
   }
   if(p.storyId){
     storyTalk(p,state,bag,hud,sound,show,close,say,taunt,calm)
     return
   }
   const angry=p.anger>0
   if(!angry)state.dialogue?.meet(p)
   hud.toast('')
   const hello=say(p,angry?'fight':'hello')
   const site=p.stall||p.islandSite||(p.job==='shop'&&p.site)
   const text=!angry&&site?(site.closed?rest(site):catalogFor(site)?.offer||hello):hello
   const buttons=[
     ['问问附近有什么','问路',()=>{
       close()
       const k=p.i%4
       say(p,'tip',k)
       hud.navigate([['煎饼摊',25.65],['茶饮街',-119.5],['步行广场',-177],['自选糖水铺',-117.04]][k])
     }],
     ['你瞅什么呢？','挑衅',()=>{close();taunt(p)}],
     [angry||p.insults?'刚才对不住了':'打扰了，回见',angry||p.insults?'道歉':'告别',()=>{close();if(angry||p.insults)calm(p);else p.social=.4}]
   ]
   if(angry)buttons.shift()
   show(p.job==='rider'?'外送骑手':p.job==='cook'?'夜市摊主':'街坊闲聊',p.name,text,buttons)
 }
 function hit(p,strong=false,speed=0,source=player){
   const ko=strong||p.hurt>0
   if(!impactPerson(p,source,ko,speed))return
   if(speed&&state.ride)state.contacts?.traffic(p,speed)
   p.cool=.68
   hud.toast('')
   if(ko){
     p.hurt=0
     sound.note(125,41,.32,.55,'triangle',.27)
     // Drop 3 spinning gold coins on knockdown (cooldown 15s per NPC)
     if(loot&&(state.time-(p.lootAt??-99))>15){
       p.lootAt=state.time
       loot.drop(p.x,p.z,3,4)
     }
     // Non-gore patrol heat (unarmed single KO stays at 0 stars!) & delayed ambulance rescue
     if(state.patrol){
       const armedOrCar=!!(state.gun||state.ride)
       state.patrol.addHeat(armedOrCar?26:12,armedOrCar?'街头动武':'发生冲突')
       if(!p.courier)state.patrol.notifyDown(p)
     }
   }else{
     p.hurt=3.6
   }
   if(state.time-last>.48||who!==p)say(p,'ouch')
   if(!strong||speed||!state.gun)startle(world,state,p,p)
 }
 function struck(p,base=34){
   if(state.down||state.immune>0)return
   const dmg=Math.round(base*(state.armor||1))
   incomingHit(state,p)
   state.hp=Math.max(0,state.hp-dmg)
   state.immune=.72
   state.shock=.4
   sound.note(351,54,.22,.6,'noise')
   sound.note(121,41,.29,.54,'triangle')
   if(!state.hp){
     state.down=3.9
     player.a=Math.atan2(p.x-player.x,player.z-p.z)
     state.reload=0
     state.kick=0
     action.equip(0)
     hud.toast('倒地了，稍后自动起身')
   }
 }
 function doorNear(inside){
   if(player.z< -168||player.z>=64||abs(player.x)>18||abs(player.x)<(inside?7.34:4.75))return
   let best=null,dist=Infinity
   for(const d of world.doors){
     if(d.side*player.x<=0)continue
     const off=abs((inside?d.centre:d.z)-player.z)
     if(off<(inside?d.width/2:1.52)&&off<dist){best=d;dist=off}
   }
   return best
 }
 function pass(d,out){
   // Some attendants stand directly in front of the usual exit. Try
   // the vestibule first if that lane is occupied, keeping the whole
   // threshold clear of people, parked scooters and the actual door frame.
   for(const edge of [6.17,6.96,6.57,7.16])for(const dz of [0,.1,-.1,.2,-.2,.35,-.35,.5,-.5,.67,-.67]){
     const z=d.z+dz,lane={x:edge*d.side,z}
     const span=d.depth-edge
     if(world.blocked(lane.x,z))continue
     if(state.contacts){
       const steps=Math.ceil(span/.12)
       let open=true
       for(let i=0;i<=steps;i++)if(!state.contacts.free((edge+span*i/steps)*d.side,z)){open=false;break}
       if(!open)continue
     }
     world.walk(lane,span*d.side,0)
     if(Math.abs(lane.x-d.depth*d.side)>.001||Math.abs(lane.z-z)>.001)continue
     move((out?edge:d.depth)*d.side,z,d.side*(out?-1:1)*PI/2)
     if(!out)state.journal?.shops.add(d)
     hud.toast(out?'已回到街边':'已进入 '+d.name)
     return
   }
   hud.toast('门边有人或车辆挡路，试试步行通过')
 }
 function vendor(s){
   const cook=world.vendors?.get(s)||world.clerks?.get(s)||
     (s.building!=null&&world.people.find(p=>p.islander&&!p.offDuty&&p.islandSite===s))
   if(cook)return cook
   if(!shopkeepers.has(s)){
     const job=s.id===undefined?'shop':'cook'
     const role=counterRole(job,s,s.id??s.building??world.doors.indexOf(s))
     const cast=castFor(1,role)
     shopkeepers.set(s,{site:s,job,cast,name:role==='tea'?'奶茶妹':job==='shop'?'店员':'摊主',
       ageGroup:cast.age,voice:cast.voice,pitch:cast.pitch})
   }
   return shopkeepers.get(s)
 }
 function hold(item,use=false){
   if(current)current.removeFromParent()
   const tone=foodTone(item),propKey=item.kind+'-'+tone
   if(!props.has(propKey))props.set(propKey,makeFood(item.kind,tone))
   const model=props.get(propKey)
   hero.carry.add(model)
   current=model
   state.inHand=item
   stay=use?1.82:5.5
   eating=use?1.82:0
   if(state.gun)action.equip(0)
 }
 function detail(g){
   if(g.kind==='material')return '保养一次 · 补满弹匣'
   if(g.hp){
     const bf=buffFor(g)
     return '生命+'+g.hp+' 体力+'+staminaFor(g)+' · '+bf.label
   }
   if(g.name==='清凉急救包')return '生命 +45 · 免疫5s'
   if(g.name==='手绘夜市明信片')return '导航最近气球'
   if(g.name==='剑邑随身笔记本')return '夜市手账'
   if(g.name==='丰城纪念袋')return '可赠NPC消气'
   if(g.name==='限量夜市胶片')return '故事纪念'
   if(shoes[g.name])return (state.wornShoe===g.name?'已穿戴 · ':'')+'跑速+'+Math.round(100*(shoes[g.name]-1))+'%'
   if(coats[g.name])return (state.wornCoat===g.name?'已穿戴 · ':'')+'护体减伤15%'
   return '收藏 · 可存放'
 }
 function rest(s){return s.name+' · 休息中　'+s.schedule}
 function buy(s,g,sendHome){
   const seller=vendor(s)
   const {error,reward,closet}=purchase(state,s,g,sendHome)
   if(error){
     if(error==='closed'){close();hud.toast(rest(s));return}
     id('lead').textContent=error==='poor'?say(seller,'poor')+' 还差 ¥'+(g.cost-state.money)+'。关闭后'+(hud.touch?'点菜单':'按 M')+'找免费小游戏、卖鱼，或击破金星气球赚钱。':({
       bag:'已经买过啦，可在随身物品里使用。',
       closet:'这件已挂在卧室衣柜，可回家换装。',
       vault:'已存放在家中二楼武器库，回家即可取用。',
       full:'背包已满，请先使用物品或到家中二楼存放。',
       unlisted:'商品已下架，请重新选购。'
     })[error]
     return
   }
   state.dialogue?.meet(seller)
   close()
   say(seller,'thanks')
   seller.serviceYaw=null
   seller.served=state.time
   sound.serve(s,seller,false)
   sound.click()
   sound.note(1040,1520,.23,.14)
   if(wearable(g)){hud.toast(g.name+'　−¥'+g.cost+(closet?'　已送到卧室衣柜':'　已入背包 · 可立即穿戴'));return}
   if(g.kind!=='material')hold(g)
   hud.toast(g.name+'　−¥'+g.cost+(reward?'　五摊返现 +¥30':hud.touch?'　点背包使用':'　按 B 使用'))
 }
 function store(s,sendHome=true){
   if(s.closed){close();hud.toast(rest(s));return}
   const seller=vendor(s)
   if(seller.down||seller.fear||seller.stun||seller.reaction){close();hud.toast('摊主正在缓一缓，稍后再来吧');return}
   const entry=catalogFor(s),goods=menuFor(s)
   const job=state.festival?.job
   const pickup=job?.s===s&&job.until==null
   const items=goods.map(g=>[g.name,(pickup&&g===job.goods?'接单推荐 · ':'')+detail(g)+'　¥'+g.cost,()=>buy(s,g,sendHome)])
   const retail=s.id===undefined
   if(goods.some(wearable))items.push([sendHome?'送到卧室衣柜':'放进随身背包','切换收货方式 ⇄',()=>store(s,!sendHome)])
   if(retail&&s.building==null)items.push(['回到店外','出门',()=>{close();pass(s,true)}])
   const greeting=say(seller,retail?'shop':'stall')
   const tag=s.building!=null?'西礁岛':retail?'店内选购':'夜市小摊'
   const lead=pickup?'外送到'+job.drop.name+' · 任选一份开表，'+job.seconds+' 秒内可得 ¥'+(job.base+job.tip):entry?.offer||greeting
   show(entry?tag+' · '+entry.type:tag,s.name,lead,items)
   pane.classList.add('shopping')
 }
 function nextUntasted(){
   return nearestStall(world,state)
 }
 function openNotebook(){
   const done=Object.values(state.stories||{}).filter(v=>v==='done').length
   const lead=`故事 ${done}/4 · 首购 ${state.tasted.size}/${world.stalls.length} · 气球 ${state.hits}/${state.targets.length} · 金币 ¥${state.coinsCollected||0}`
   const buttons=STORY_DEFS.map(d=>[
     d.name+' · '+d.role,
     state.stories?.[d.id]==='done'?'已完成':wish(d.id,state,bag,hud.touch)||'可交付 +¥'+d.rewardMoney,
     ()=>{close();hud.navigate([d.name+' · '+d.role,d.z,d.x]);hud.toast('已导航至 '+d.name)}
   ])
   show('夜市手账','剑邑随身笔记本',lead,buttons)
 }
 function use(g){
   if(g.kind==='ammo'){
     hud.toast('箭矢已在背包中　·　当前 '+(state.arrows||0)+' 支')
     return
   }
   if(g.name==='剑邑随身笔记本'){openNotebook();return}
   close()
   if(g.name==='手绘夜市明信片'){
     let best=null,bd=Infinity
     for(const t of state.targets)if(!t.done){const d=distance(player,t);if(d<bd){bd=d;best=t}}
     if(best){hud.navigate(['金星气球',best.z,best.x]);hud.toast('明信片已标出最近金星气球（'+Math.round(bd)+' m）')}
     else{
       const st=nextUntasted()
       if(st){hud.navigate([st.name,st.z,st.x]);hud.toast('气球已全破！已标出未消费摊位 '+st.name)}
       else hud.toast('所有气球与摊位均已完成！')
     }
     sound.click();sound.note(660,980,.18,.14);return
   }
   if(g.kind==='material'){
     hud.toast(state.pack.service(g)?'保养完成 · 当前弹匣已满':'请先装备弹匣未满的武器');return
   }
   if(g.name==='清凉急救包'){
     const add=Math.min(100-state.hp,45)
     state.hp+=add;state.shock=0;state.immune=5
     state.pack.discard(g)
     hud.toast('使用了清凉急救包　生命 +'+add+' · 免疫 5s')
     sound.click();sound.note(720,1240,.25,.16);return
   }
   if(g.name==='丰城纪念袋'){
     const p=target(3.5)
     if(p){
       state.pack.discard(g)
       calm(p)
       const tip=nextUntasted()
       if(tip)hud.navigate([tip.name,tip.z,tip.x])
       hud.toast('将纪念袋送给了 '+p.name+(tip?' · 对方推荐了'+tip.name:''))
       sound.click();sound.note(820,1380,.22,.14)
       return
     }
     hud.toast('拿着丰城纪念袋，靠近路人'+(hud.touch?'点背包':'按 B')+'可赠送消气')
     hold(g,false);return
   }
   if(g.hp){
     const meal=eat(state,g)
     if(!meal)return
     const {hp:add,stamina,buff:bf}=meal
     if(state.seat&&scene){
       clearTableProp()
       const tb=state.seat.table
       tableProp=makeFood(g.kind,foodTone(g))
       tableProp.position.set(tb.x,tb.topY,tb.z)
       scene.add(tableProp)
       tablePropStay=6.0
     }
     const tag=state.lanterns?.gear&2?'（保温袋 · '+Math.round(bf.dur*(state.seat?1.5:1))+'秒）':state.seat?'（桌边1.5倍加成）':''
     hud.toast((g.kind==='tea'?'喝了':'吃了')+g.name+'　'+(add?'生命 +'+add:'生命已满')+(stamina?' 体力 +'+Math.ceil(stamina):'')+' · '+bf.label+tag)
   }else{
     if(wearable(g)){
       putAway()
       if(state.pack.wear(g)){
         sound.note(1570,533,.29,.09,'noise')
         hud.toast((state.pack.worn(g)?'已换上':'已脱下')+g.name+(state.pack.available?'':' · 未能存档'))
       }
       return
     }
     hud.toast('拿出'+g.name)
   }
   sound.click();sound.note(660,980,.18,.14)
   hold(g,!!g.hp)
 }
 const view=packView({state,action,sound,show,close,detail,use,putAway,weapons,resetOutfit(){
   state.pack.wear(null)
 }})
 function nearby(stall){
   playPrompt=false
   state.inside=doorNear(true)
   if(state.down)return ''
   if(state.seat)return 'E起身　·　B 背包用餐'
   if(state.ride)return ''
   if(state.inside?.closed)return 'E'+rest(state.inside)+'　F 出门'
   if(state.inside)return 'E'+state.inside.name+' · 选购　F 出门'
   const d=doorNear(false)
   if(d)return 'E进入 '+(d.closed?rest(d):d.name)
   const guest=host()
   const finePrompt=state.patrol?.prompt?.()
   if(guest&&!finePrompt){
     playPrompt=true
     return 'E'+guest.storyDef.name+' · '+guest.game.title+(guest.storyId?' / 故事':'')+(stall?' / 摊位':'')
   }
   if(stall)return 'E'+(stall.closed?rest(stall):stall.name+' · 选购')
   if(finePrompt)return finePrompt
   const tb=tableNear()
   if(tb)return 'E坐下歇脚 · 吃东西（1.5倍加成）'
   const p=target()
   if(p)return 'E'+p.name+(p.storyId?' · 故事交谈':p.anger?' · 交涉':' · 交谈')+(state.dispute?'':'　T 挑衅')
   return ''
 }
 function key(code,stall){
   if(state.down||state.ride)return
   if(code==='KeyB'){view.open(false);return}
   if(state.seat){
     if(['KeyE','KeyX'].includes(code))standUp()
     return
   }
   const d=doorNear(true)
   if(code==='KeyQ')talk(host()||target(),stall)
   if(code==='KeyT')taunt()
   if((code==='KeyF'||code==='KeyX')&&d)pass(d,true)
   if(code!=='KeyE')return
   if(d)store(d)
   else if(doorNear(false))pass(doorNear(false),false)
   else if(playPrompt)talk(host(),stall)
   else if(stall)store(stall)
   else if(state.patrol?.tryPayFine?.())return
   else if(tableNear())sitDown(tableNear())
   else talk()
 }
 function advance(dt){
   // A brief interruption ends the exchange even if it clears before the reply.
   if(echo&&(!canSpeak(echo)||echo.p.fear||distance(echo.p,player)>=6))echo=null
   if(echo&&state.time>=echo.at){
     const {p,group,angry}=echo
     say(p,group)
     if(angry){p.anger=9;p.cool=.62;p.social=0}
     else if(p.insults>1){p.social=0;p.fear=2.55}
   }
   if(state.buffs){
     for(const k of ['refresh','focus','warmth','clean'])if(state.buffs[k]>0)state.buffs[k]=Math.max(0,state.buffs[k]-dt)
     if(state.buffs.warmth>0&&state.hp<100){
       regenAcc+=dt
       if(regenAcc>=2){regenAcc=0;state.hp=Math.min(100,state.hp+1)}
     }else regenAcc=0
   }
   if(tablePropStay>0){
     tablePropStay=Math.max(0,tablePropStay-dt)
     if(!tablePropStay)clearTableProp()
   }
   updateConversation()
   stay-=dt;eating=Math.max(0,eating-dt)
   state.immune=Math.max(0,state.immune-dt)
   state.shock=Math.max(0,state.shock-dt)
   if(state.down>0){
     state.down=Math.max(0,state.down-dt)
     if(!state.down){state.hp=60;state.immune=3;hud.toast('站起来了　'+(hud.touch?'点背包':'按 B')+'吃点东西恢复体力')}
   }
   if(current&&(stay<=0||(state.ride&&!state.ride.skate)||state.down||state.gun)){
     putAway()
   }
 }
 function putAway(){
   current?.removeFromParent()
   current=null;state.inHand=null;stay=eating=0
 }
 function display(fp){
   if(!current)return
   const g=state.inHand
   const eat=sin(eating*PI/1.82)**2
   const parent=fp?camera:hero.carry
   if(current.parent!==parent)parent.add(current)
   if(fp){
     current.position.set(-.205+eat*.16,(g.kind==='bag'?-.035:-.16)+eat*.09,-.48+eat*.27)
     current.rotation.set(eat*.29,.16,0)
   }else{
     current.position.set(0,0,0);current.rotation.set(0,0,0)
     hero.carryPose(g.kind,eat)
   }
 }
 function reset(){
   putAway()
   state.hp=100;state.immune=state.shock=state.down=0;state.seat=null
   state.buffs={refresh:0,focus:0,warmth:0}
   state.patrol?.reset?.()
   clearTableProp()
   endConversation();echo=null;sound.silence()
   state.nextReport=0
   // Vehicle impacts can also involve hosts excluded from combat targeting.
   for(const p of [...world.people,...(world.extras||[])]){
     clearReaction(p)
     p.anger=p.hurt=p.insults=p.stun=p.down=p.social=p.swing=p.fear=0
     p.lootAt=-99
     if(!p.courier&&!p.post)Object.assign(p,p.home)
   }
 }
 return {store,interruptConversation,openVault:()=>view.open(true),putAway,get speaking(){return !!conversation},get bubble(){return updateConversation()},get playPrompt(){return playPrompt},get playing(){return arcade.active},gameFrame:arcade.frame,wishLabel,wishRoute,hotkey,nearby,key,advance,display,reset,hit,struck,target,standUp,sitDown,bag,use,openNotebook}
}
