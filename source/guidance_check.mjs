import assert from 'node:assert/strict'
import {nearestStall} from './wish.js'
import {menuFor} from './goods.js'
export function review({sim,frame,get,tap,pick,options,clickListeners}){
 const {world,state,move}=sim
 const p=state.player,pad=get('pad'),way=()=>get('waypoint').textContent
 const shop=()=>get('shopTitle').textContent
 const go=name=>get('places').children.find(b=>(b.textContent||b.innerHTML).includes(name))
 const run=n=>{for(let i=0;i<n;i++)frame()}
 // Smaller landscape layout, a second pointer and loss of capture.
 move(0,52,0)
 for(const w of [80,112]){
   pad.getBoundingClientRect=()=>({left:20,top:40,width:w,height:w})
   const middle={pointerId:14,clientX:20+w/2,clientY:40+w/2}
   const push={...middle,clientY:40}
   pad.onpointerdown(middle)
   pad.onpointerdown({...push,pointerId:15})
   run(5)
   assert.ok(Math.abs(p.x)<.001&&Math.abs(p.z-52)<.001,'joystick drift')
   pad.onpointermove(push)
   pad.onlostpointercapture({pointerId:15})
   run(6)
   assert.ok(state.sprinting&&p.z<51.9&&Math.abs(p.x)<.001,'straight sprint')
   pad.onpointercancel(push);frame()
   assert.ok(!state.sprinting)
   pad.onpointerdown(push);frame()
   clickListeners.blur();pad.onpointermove(push);frame()
   assert.ok(!state.sprinting)
   assert.equal(get('stick').style.transform,'')
   move(0,52,0)
   pad.onpointerdown(push);sim.press('KeyW');sim.press('ShiftLeft')
   frame();assert.ok(state.sprinting)
   document.hidden=true;document.visibilitychange()
   document.hidden=false;document.visibilitychange()
   pad.onpointermove(push);frame()
   assert.ok(!state.sprinting)
   assert.equal(get('stick').style.transform,'')
   sim.release('KeyW');sim.release('ShiftLeft')
   move(0,52,0)
 }
 console.log('hide and restore, stick at 80/112 px, centre, sprint, second finger, cancel and blur OK')
 move(85,42,0);frame();tap('KeyM')
 assert.match(go('街口花拱门').innerHTML,/85 m/)
 go('街口花拱门').click();frame()
 assert.match(way(),/街口花拱门.*85 m/)
 move(0,42,0);frame();assert.equal(way(),'')
 assert.match(get('toast').textContent,/已到达.*街口花拱门/)
 move(168,101,0);frame();tap('KeyP');frame()
 assert.match(way(),/^↑.*建设路街口/)
 tap('KeyM');go('西栈桥').click();frame()
 assert.match(way(),/^↑.*西栈桥/)
 move(168,76,0);frame()
 assert.match(way(),/^←.*西栈桥/)
 console.log('85 m false arrival, return and pier transfer bearings OK')
 move(0,50,0);frame()
 assert.ok(get('streetGoal').hidden)
 tap('KeyM');get('tasteRoute').click();frame()
 assert.match(way(),/¥.*起/)
 tap('KeyM');go('周叔').click();frame()
 assert.match(way(),/周叔/)
 tap('KeyM');go('取消导航').click();frame()
 assert.equal(way(),'')
 // The former coordinates led to the octopus stand, 5.35 m off.
 const squid=world.stalls.find(s=>s.name.trim().startsWith('铁板鱿鱼'))
 assert.ok(squid)
 move(0,-12.6,0);frame();tap('KeyM')
 const entry=go('铁板鱿鱼')
 assert.ok(entry.innerHTML.includes(Math.round(Math.hypot(squid.x,squid.z+12.6))+' m'))
 entry.click();frame();assert.match(way(),/铁板鱿鱼/)
 move(1.75,squid.z,Math.PI/2);frame()
 assert.equal(way(),'')
 tap('KeyE');assert.equal(shop(),squid.name)
 tap('Escape')
 const zhou=state.hosts.find(h=>h.storyId==='zhou')
 assert.equal(world.blocked(zhou.x,zhou.z,.30),false)
 move(0,50,0);frame()
 const balance=state.money
 tap('KeyM');get('tasteRoute').click();frame()
 let cost=0
 for(let i=0;i<75;i++){
   const s=nearestStall(world,state)
   assert.ok(way().includes(s.name.trim()),[i,s.name,way()].join(' '))
   const sign=Math.sign(s.x)
   move(sign*1.75,s.z,sign*Math.PI/2);frame()
   assert.ok(way().includes(s.name.trim()),'pinned '+s.name)
   tap('KeyE')
   assert.ok(state.modal,[i,s.name,s.x,s.z,get('prompt').innerHTML].join(' '))
   if(shop()!==s.name)pick(s.name)
   assert.equal(shop(),s.name)
   const goods=menuFor(s),price=Math.min(...goods.map(g=>g.cost))
   assert.ok(way().includes('¥'+price+' 起'))
   options()[goods.findIndex(g=>g.cost===price)].click();frame()
   const item=state.pack.bag.find(g=>g.hp)
   if(item){
     state.hp=state.stamina=10
     sim.social.use(item)
     assert.ok(!state.pack.bag.includes(item))
   }
   cost+=price
   assert.ok(state.tasted.has(s.id),[i,s.name,get('lead').textContent].join(' '))
   assert.equal(state.money,balance-cost+Math.floor((i+1)/5)*30)
 }
 assert.equal(cost,317)
 assert.equal(way(),'')
 assert.equal(get('score').textContent,'全部完成')
 tap('KeyM');assert.ok(get('tasteRoute').hidden)
 console.log('squid stall, Zhou clearance, override, cancel, 75 individual stalls, ¥'+cost+' spent, ¥450 rewards, wallet ¥'+state.money+' OK')
 get('resume').click();frame()
 const chen=world.people.find(a=>a.storyId==='chen')
 const tea=world.doors.find(d=>d.name==='茶百道')
 const visit=()=>{move(-.9,chen.z,-Math.PI/2);frame();tap('KeyQ')}
 visit();pick('记下心愿');frame()
 assert.match(way(),/茶百道/)
 move(-4.4,tea.z,-Math.PI/2);frame()
 assert.doesNotMatch(way(),/就在附近/)
 move(-6.17,tea.z,-Math.PI/2);frame()
 assert.match(get('prompt').innerHTML,/茶百道/)
 tap('KeyE');frame()
 assert.equal(state.inside?.name,'茶百道')
 function buyTea(){
   tap('KeyE');pick('茉莉奶茶');frame()
   assert.match(way(),/老陈 · 可交付/)
 }
 buyTea()
 tap('KeyB');pick('茉莉奶茶');frame()
 assert.match(way(),/茶百道/)
 buyTea()
 tap('KeyX');frame()
 assert.ok(!state.inside)
 const funds=state.money
 visit();pick('交付心愿');frame()
 assert.equal(state.money,funds+40)
 assert.equal(state.stories.chen,'done')
 assert.equal(way(),'')
 assert.ok(!sim.social.bag.some(g=>g.name==='茉莉奶茶'))
 console.log('Chen store prompt, tea purchase, consumption, re-purchase, delivery and reward OK')

}
