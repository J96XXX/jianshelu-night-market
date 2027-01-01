import {test} from 'node:test'
import assert from 'node:assert/strict'
import {point,tasting,refresh,nextTurn,walkGuide,arrivedAt} from './guidance.js'
import {wish,route} from './wish.js'

function sample(){
 const world={stalls:[
   {name:'  果汁 ',id:0,x:3,z:1,schedule:'10:00–23:00'},
   {name:'铁板烧烤',id:1,x:-3,z:22,schedule:'16:00–02:00'},
   {name:'鸡蛋饼',id:2,x:3,z:49,schedule:'06:00–23:00'}
 ],doors:[{name:'茶百道',z:-119.5,side:-1,closed:false,schedule:'09:00–22:00'}]}
 const state={tasted:new Set(),player:{x:0,z:0},climate:{sky:{hour:20}}}
 const bag=[]
 state.social={wishLabel:()=>wish(state.tracked.id,state,bag),wishRoute:()=>route(state.tracked,state,bag,world)}
 return {state,world,bag}
}

test('centre-line tips preserve east-west distance, signed coordinates and the home flag',()=>{
 const a=point(['街口花拱门',42])
 assert.equal(Math.hypot(a.x-85,a.z-42),85)
 assert.equal(point(['摊',1,-3]).x,-3)
 assert.equal(point(['住宅',1,2,true]).home,true)
 assert.equal(nextTurn({x:13,z:-55},a),a,'east-side shop is not the coast')
})
test('outbound and return legs reach the destination without circling at the bend',()=>{
 for(const [start,d] of [[{x:0,z:-70},{x:125,z:76}],[{x:168,z:101},{x:-2.45,z:37.5}],
                         [{x:180,z:51},{x:0,z:-177}],[{x:168,z:101},{x:144,z:107.6}]]){
   const p={...start}
   for(let i=0;i<4000&&Math.hypot(p.x-d.x,p.z-d.z)>.2;i++){
     const q=nextTurn(p,d)
     const step=.16/Math.hypot(q.x-p.x,q.z-p.z)
     assert.ok(Number.isFinite(step),'no coincident intermediate stop')
     p.x+=step*(q.x-p.x);p.z+=step*(q.z-p.z)
   }
   assert.ok(Math.hypot(p.x-d.x,p.z-d.z)<.21,JSON.stringify(p))
 }
})
test('stay on the pier until shore, align with the next pier, then turn seaward',()=>{
 const west={x:144,z:107.6}
 assert.deepEqual(nextTurn({x:168,z:99},west),{x:168,z:76})
 assert.deepEqual(nextTurn({x:168,z:76},west),{x:144,z:76})
 assert.equal(nextTurn({x:144,z:76},west),west)
 assert.deepEqual(nextTurn({x:168,z:99},{x:0,z:62}),{x:168,z:76})
})
test('pin the selected stop until progress, then advance and retire after the final one',()=>{
 const {world,state}=sample()
 let d=refresh({follow:'food'},world,state)
 assert.equal(d.name,'果汁 · ¥6 起')
 state.player.z=24
 assert.equal(refresh(d,world,state),d)
 state.tasted.add(0)
 d=refresh(d,world,state)
 assert.equal(d.name,'铁板烧烤 · ¥1 起')
 state.tasted.add(1);state.tasted.add(2)
 assert.equal(refresh(d,world,state),null)
 assert.equal(tasting(world,state),undefined)
})
test('hourly changes prefer open stalls and give opening times at night',()=>{
 const {world,state}=sample()
 let d=refresh({follow:'food'},world,state)
 world.stalls[0].closed=world.stalls[2].closed=true
 state.climate.sky.hour=23
 d=refresh(d,world,state)
 assert.equal(d.x,-3)
 world.stalls[1].closed=true
 state.climate.sky.hour=3
 assert.match(refresh(d,world,state).name,/10:00–23:00/)
})
test('tea pickup, consumption and delivery change the route, manual choices win',()=>{
 const {world,state,bag}=sample()
 state.tracked={id:'chen',name:'老陈',x:-2.45,z:37.5}
 let d=refresh({follow:state.tracked},world,state)
 assert.equal(d.x,-6.17)
 bag.push({name:'茉莉奶茶',qty:1})
 d=refresh(d,world,state)
 assert.match(d.name,/老陈 · 可交付/)
 bag.pop()
 d=refresh(d,world,state)
 assert.match(d.name,/茶百道/)
 const other=point(['我的目的地',10,-5])
 state.tracked=null
 assert.equal(refresh(d,world,state),null)
 assert.equal(refresh(other,world,state),other)
 assert.equal(refresh(null,world,state),null)
})
test('Lin Wan progresses to hand-in and drops the pin on a change of story',()=>{
 const {world,state}=sample()
 state.tracked={id:'linwan',name:'林晚',x:-2.35,z:-66}
 let d=refresh({follow:state.tracked},world,state)
 for(const s of world.stalls){
   assert.equal(d.z,s.z)
   state.tasted.add(s.id)
   d=refresh(d,world,state)
 }
 assert.equal(d.name,'林晚 · 可交付')
 state.tracked={id:'zhou'}
 assert.equal(refresh(d,world,state),null)
})
test('hour boundary preserves an open pin, closing it changes the pin',()=>{
 const {state,world}=sample()
 const d=refresh({follow:'food'},world,state)
 state.player.z=22
 state.climate.sky.hour=21
 assert.equal(refresh(d,world,state),d)
 world.stalls[0].closed=true
 state.climate.sky.hour=23
 assert.equal(refresh(d,world,state).z,22)
})
test('a shop pin keeps guiding until the door prompt is actually in range',()=>{
 const tea=point(['茶百道',-119.5,-6.17])
 assert.equal(arrivedAt(tea,{x:-4.4,z:-119.5}),false)
 assert.equal(arrivedAt(tea,{x:-6,z:-121.1}),false)
 assert.equal(arrivedAt(tea,{x:-5,z:-119.4}),true)
 assert.equal(arrivedAt(tea,{x:6,z:-119.5}),false)
})
test('blocked approach stops guidance, waits before retrying and can recover',()=>{
 let closed=true,calls=0
 const guide=walkGuide({blocked(){calls++;return closed}},{x:0,z:25})
 const p={x:0,z:28}
 assert.equal(guide(p,0),false)
 const before=calls
 assert.equal(guide(p,.9),false)
 assert.equal(calls,before)
 closed=false
 assert.equal(guide(p,1.1).z,25)
})
test('a warp away discards the old leg, then walks back along the correct road',()=>{
 const guide=walkGuide({blocked:()=>false},{x:0,z:42})
 assert.equal(guide({x:168,z:100}).x,168)
 assert.equal(guide({x:80,z:76}).z,76)
 assert.ok(guide({x:80,z:76}).x<80)
})

test('standing still does not cache a blocked walk direction forever',()=>{
 let obstacle=false
 const p={x:0,z:21},next=walkGuide({blocked:()=>obstacle},{x:0,z:25})
 assert.ok(next(p,0))
 obstacle=true
 assert.equal(next(p,.7),false)
 obstacle=false
 assert.equal(next(p,1.4),false)
 assert.equal(next(p,1.8).z,25)
})

test('a solid endpoint is checked once per search, while an obstructed edge may be approached from the side',async()=>{
 const {footpath}=await import('./footpath.js')
 let hits=0
 const world={blocked(x,z){
   if(Math.hypot(x-.44,z)<.01)hits++
   return Math.hypot(x-.44,z)<.125||Math.hypot(x-.15,z+.15)<.075
 }}
 const {access,begin,clear}=footpath(world)
 const origin={x:0,z:0},goal={x:1.32,z:0}
 const gen=access(origin,0,goal)
 let result=gen.next()
 for(let k=0;!result.done&&k<50;k++){begin();result=gen.next()}
 assert.ok(result.done&&result.value.length>1)
 assert.equal(hits,1)
 let p=origin
 for(const q of result.value.reverse()){
   assert.ok(clear(p,q));p=q
 }
 assert.ok(Math.hypot(goal.x-p.x,goal.z-p.z)<.33)
})

test('free challenge follows two closing times, holds a still-open choice, never reactivates after cancel',async()=>{
 const {games}=await import('./streetGames.js')
 const {gamePin}=await import('./guidance.js')
 const hosts=['dou','hai','linwan','zhou'].map((id,i)=>({game:games[id],storyDef:{name:id,x:i+2,z:0}}))
 const state={hosts,player:{x:0,z:0},climate:{sky:{hour:21}}}
 const tick=(pin,hour)=>{state.climate.sky.hour=hour;return refresh(pin,{},state)}
 let pin=gamePin(hosts[0],21,true)
 pin.guide=()=>false
 assert.equal(tick(pin,21.99),pin)
 pin=tick(pin,22)
 assert.equal(pin.host,hosts[1])
 assert.equal(pin.guide,undefined)
 state.player.x=5
 assert.equal(tick(pin,22.6),pin)
 assert.equal(tick(pin,23).host,hosts[3])
 assert.equal(tick(null,3),null)
 state.hosts=[]
 assert.equal(tick(pin,23),null)
})

test('manual game destinations update opening hours without replacing the chosen game',async()=>{
 const {gamePin}=await import('./guidance.js')
 const {games}=await import('./streetGames.js')
 const host={game:games.dou,storyDef:{name:'豆豆',x:-1.94,z:22.68}}
 const d=gamePin(host,20)
 const at=(pin,hour)=>refresh(pin,{}, {climate:{sky:{hour}}})
 const closed=at(d,22)
 assert.equal(closed.host,host)
 assert.match(closed.name,/五子棋.*16:00–22:00/)
 assert.equal(at(closed,16).name,d.name)
})

test('skateboard directions match controls on both HUD and route and clear on completion',()=>{
 const {world,state,bag}=sample(),def={id:'ajie',name:'阿杰',x:2.35,z:8.5}
 for(const touch of [true,false]){
   const hint=wish(def.id,state,bag,touch)
   assert.match(hint,touch?/点滑板.*点跳跃/:/K .*空格/)
   assert.ok(route(def,state,bag,world,touch)[0].endsWith(hint))
 }
 state.skateJumps=1
 assert.equal(route(def,state,bag,world,true)[0],'阿杰 · 可交付')
})

test('a ticket pin is retired after mounting or relocating that vehicle only',()=>{
 const {world,state}=sample()
 const v={x:1,z:20,a:0}
 const d={vehicle:v,x:1.88,z:20,vx:1,vz:20,va:0,precise:true}
 state.ride={x:4,z:30}
 assert.equal(refresh(d,world,state),d)
 state.ride=v
 assert.equal(refresh(d,world,state),null)
 state.ride=null
 v.z=4
 assert.equal(refresh(d,world,state),null)
 v.z=20;v.a=1
 assert.equal(refresh(d,world,state),null)
})
test('a manually selected budget stall keeps its position and reports closing and reopening',()=>{
 const {state,world}=sample(),s=world.stalls[0]
 const d={...point([s.name,s.z,s.x]),openStall:s}
 assert.equal(refresh(d,world,state),d)
 s.closed=true
 const closed=refresh(d,world,state)
 assert.equal(closed.openStall,s)
 assert.ok(closed.name.includes(s.schedule))
 assert.equal(refresh(closed,world,state),closed)
 s.closed=false
 assert.equal(refresh(closed,world,state).name,s.name)
})
