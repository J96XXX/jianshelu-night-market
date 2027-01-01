import {bindCast} from './voiceCast.js'
// Four special story NPCs along Construction Road with distinct outfits, ground rings, and quests.
import {games,playmates} from './streetGames.js'
import {wish} from './wish.js'
import * as T from 'three'
import {ringShape,ringMaterial} from './feedback.js'
import {makeActor} from './actors.js'
import {makeShadow} from './atmosphere.js'
import {height} from './world.js'

export const STORY_DEFS=[
 {
  id:'chen',
  name:'老陈',
  role:'退休修表匠',
  x:-2.45,z:37.5,angle:1.2,look:14,
  ring:0xffcf65,
  intro:'我在建设路修了三十年表，从老砖房一路看到花拱门亮起灯。现在眼神不好了，就想喝口热乎的茉莉奶茶。',
  prompt:'能帮我去茶饮街带一杯「茉莉奶茶」吗？（报酬 ¥40）',
  doneLine:'这口茶香，跟三十年前店门口的桂花味一样甜。拿好，这是给你的茶钱。',
  epilogue:'夜市每天都在变，但人情味还在。慢点逛，年轻人。',
  goalLabel:'带 1 杯茉莉奶茶给老陈',
  rewardMoney:40
 },
 {
  id:'ajie',
  name:'阿杰',
  role:'街头滑板手',
  x:2.35,z:8.5,angle:-1.3,look:5,
  ring:0x5ce1e6,
  intro:'每晚十点我都会在服饰街练招。这条湿漉漉的沥青路滑起来特别带感，你也带板了吧？',
  prompt:'按 K 上板、空格跳一次给我看看，我教你调轮桥提速！（报酬 ¥35 + 滑板提速 15%）',
  doneLine:'漂亮！落点干脆！这把扳手给你调过桥了，以后滑得更快跳得更高。',
  epilogue:'记得滑板时也能掏装备练准头，建设路就是咱们的街场！',
  goalLabel:'完成 1 次滑板起跳（K + 空格）',
  rewardMoney:35
 },
 {
  id:'linwan',
  name:'林晚',
  role:'夜市摄影师',
  x:-2.35,z:-66.0,angle:1.35,look:16,
  ring:0xd79bff,
  intro:'我正在拍《丰城烟火志》纪录片，想记录建设路上最真实的烟火摊位和食客故事。',
  prompt:'帮我去 3 家不同的小吃摊尝尝味道，回来跟我聊聊心得吧！（报酬 ¥50 + 限量胶片）',
  doneLine:'太棒了，这些画面和味道正是我想留住的夜晚！这卷限量胶片送你作纪念。',
  epilogue:'下次路过记得抬头看霓虹灯牌，雨夜倒影是最好的取景框。',
  goalLabel:'在 3 家不同摊位消费',
  rewardMoney:50
 },
 {
  id:'zhou',
  name:'周叔',
  role:'广场吉他老炮',
  x:2.15,z:-173.5,angle:-1.4,look:11,
  ring:0xff8f70,
  intro:'当年我们在老广场搭台子演出，头顶挂满黄灯泡，就像现在街上飘着的那些金星气球。',
  prompt:'帮我击破 3 个金星气球，或者在我身边按 J 跳一段舞重温氛围吧！（报酬 ¥60 + 满血）',
  doneLine:'哈哈哈，就是这个劲儿！感觉自己又年轻了二十岁。来，歇口气回满体力！',
  epilogue:'生活就像逛夜市，吃好喝好，想跳就跳。',
  goalLabel:'击破 3 个金星气球，或在周叔旁按 J 跳舞',
  rewardMoney:60
 }
]

export function spawnStories(scene,people,state){
 state.stories=state.stories||{}
 const ringGeo=ringShape(.46,.58,32)
 ringGeo.rotateX(-Math.PI/2)
 state.hosts=[]
 for(const def of [...STORY_DEFS,...playmates]){
  const gameOnly=playmates.includes(def)
  if(!gameOnly)state.stories[def.id]=state.stories[def.id]||'open'
  const actor=makeActor(def.look,def.id)
  const child=actor.cast?.age==='child'
  actor.root.scale.setScalar(child?.94:def.scale??1.03)
  if(!child&&def.id==='dou'&&actor.head)actor.head.scale.multiplyScalar(1.16)
  scene.add(actor.root)
  const haloMat=ringMaterial(def.ring,.68)
  const ring=new T.Mesh(ringGeo,haloMat)
  ring.position.set(def.x,height(def.x,def.z)+.025,def.z)
  scene.add(ring)
  const p={
   i:people.length,
   game:games[def.id],gameOnly,storyId:gameOnly?null:def.id,
   storyDef:def,
   storyRing:ring,
   x:def.x,z:def.z,angle:def.angle,
   home:{x:def.x,z:def.z,angle:def.angle},
   actor,job:'story',courier:null,phase:0,dir:1,speed:0,
   name:def.name+' · '+def.role,
   fixed:true,brave:false,
   fear:0,stun:0,down:0,anger:0,social:0,swing:0,cool:0,hurt:0,talking:0,insults:0,
   shadow:makeShadow(scene,1.18,1.22)
  }
  bindCast(p,def.look,def.id)
  people.push(p)
  if(p.game)state.hosts.push(p)
 }
}

export function storyTalk(p,state,bag,hud,sound,show,close,say,taunt,calm,extras=[]){
 const def=p.storyDef
 const status=state.stories[def.id]
 const goal=hud.touch&&def.id==='ajie'?'点滑板，再点跳跃':
   hud.touch&&def.id==='zhou'?'击破 3 个气球，或在对话中点跳舞':def.goalLabel
 const prompt=hud.touch&&def.id==='ajie'?'点滑板，再点跳跃给我看看，我教你调轮桥提速！':
   hud.touch&&def.id==='zhou'?'帮我击破 3 个金星气球，或选「跳舞给周叔看」吧！':def.prompt
 if(status==='done'){
  say(p,'hello',0)
  show('人物故事 · 已完成',def.name+' · '+def.role,def.epilogue,[
   ['谢谢你，回头聊','告别',()=>{close();p.social=.4}],
   ['聊点附近的推荐','问路',()=>{close();hud.navigate(def.id==='chen'?['茶饮街',-119.5]:def.id==='ajie'?['步行广场',-177]:['煎饼摊',25.65])}],
   ...extras])
  return
 }
 // Check completion conditions
 const ready=!wish(def.id,state,bag)
 const buttons=[]
 if(ready){
  buttons.push(['交付心愿 · 领取报酬','+¥'+def.rewardMoney,()=>{
   if(def.id==='chen'){
    const t=bag.find(x=>x.name==='茉莉奶茶')
    if(t&&!--t.qty)bag.splice(bag.indexOf(t),1)
   }
   if(def.id==='ajie')state.skateBoost=1.15
   if(def.id==='linwan'){
    const film={name:'限量夜市胶片',cost:0,kind:'bag',qty:1,story:'linwan'}
    if(!bag.some(x=>x.name===film.name)&&!state.pack?.vault.some(x=>x.name===film.name)){
     if(!state.pack)bag.push(film)
     else if(!state.pack.add(film)){close();hud.toast('请先腾出一格背包领取胶片');return}
    }
   }
   if(def.id==='zhou')state.hp=100
   state.money+=def.rewardMoney
   state.pack?.save()
   state.stories[def.id]='done'
   if(state.tracked===def)state.tracked=null
   if(p.storyRing)p.storyRing.material.color.setHex(0x8effc2)
   close()
   say(p,'thanks',0)
   sound.note(880,1560,.32,.18,'sine')
   const extra=def.id==='ajie'?' · 滑板提速 +15%':def.id==='linwan'?' · 获得限量夜市胶片':def.id==='zhou'?' · 体力已回满':''
   hud.toast(def.name+'的故事已完成 +¥'+def.rewardMoney+extra)
  }])
 }else{
  buttons.push(['记下心愿',goal,()=>{
   close()
   say(p,'tip',def.id==='chen'?1:def.id==='ajie'?2:0)
   state.tracked=def
   if(def.id==='chen'||def.id==='linwan')hud.follow(def)
   hud.toast(goal+(hud.touch?' · 菜单追踪':' · M 追踪'))
  }])
 }
 buttons.push(['听听你的故事','闲聊',()=>{
  show('人物故事',def.name+' · '+def.role,def.intro+'\n\n'+prompt,[
   ['好，我去看看','返回',()=>{close();p.social=.6}]
  ])
 }])
 if(p.anger||p.insults)buttons.push(['刚才对不住了','道歉',()=>{close();calm(p)}])
 else buttons.push(['打扰了，待会儿见','告别',()=>{close();p.social=.4}])
 say(p,'hello',def.id==='linwan'?1:0)
 show('人物故事 · '+def.role,def.name,def.intro+'\n\n【'+goal+' · ¥'+def.rewardMoney+'】',[...buttons,...extras])
}
