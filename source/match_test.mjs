import test from 'node:test'
import assert from 'node:assert/strict'
import {matchLoop} from './matchLoop.mjs'
import {DailyBudget} from './relay/worker.js'
import {Match, award, project} from './match.js'
import {createGame, advance, stepGame, GAMES, CAR_REACH, BRIDGE_SCALE, runnerX} from './minigames.js'
import {normalizeRoom,roomCode,encode,decode,CLOSE} from './protocol.js'
import {inventory,parts} from './inventory.js'
import {weapons} from './equipment.js'

// In-memory, asynchronous WebSocket pairs. Exercise the actual DO handlers,
// client heartbeats and exponential reconnect without live credentials.
function loop(t){
  t.mock.timers.enable({apis:['Date','setTimeout'],now:1000000})
  const {sockets,stats,relay,WS,flush}=matchLoop()
  const games=[]
  function client(kind){
    const results=[],events=[],messages=[]
    const m=new Match({kind,endpoint:'ws://localhost:8787',WebSocketImpl:WS,now:()=>Date.now(),
      onChange:e=>events.push(e),onResult:r=>results.push(r),onSocial:e=>messages.push(e)})
    games.push(m)
    return Object.assign(m,{events,results,messages})
  }
  function run(ms){
    for(let i=0;i<ms;i+=20){
      t.mock.timers.tick(20)
      flush()
      for(const g of games)g.tick(20)
      flush()
    }
  }
  const socket=g=>sockets.find(s=>s.data.id===g.net.id)
  function drop(g){relay.webSocketError(socket(g));flush()}
  function pair(kind,seed=1){
    const a=client(kind),b=client()
    a.net.host('ABC234');flush()
    b.net.join('abc234');run(120)
    assert.equal(b.me,1)
    assert.ok(!b.start())
    assert.ok(a.start(seed))
    run(3100)
    return [a,b]
  }
  return {relay,client,run,flush,pair,drop,socket,stats}
}

test('协议按角色与字段校验，包括恶意冒名、超长、畸形输入和非法结算',()=>{
  const id='a'.repeat(16),input={type:'input',n:1,match:1,x:1,z:0,edge:-1,push:false}
  assert.equal(normalizeRoom(' abcd23 '),'ABCD23')
  assert.throws(()=>normalizeRoom('../ABC'))
  assert.equal(normalizeRoom(roomCode()).length,6)
  assert.deepEqual(decode(encode(input)),input)
  assert.deepEqual(decode(encode({...input,id},'server'),'server'),{...input,id})
  for(const m of [{...input,x:2},{...input,id},{...input,n:-1},{...input,z:null},{...input,push:1},
    {type:'chat',text:'\n'},{type:'chat',text:'字'.repeat(81)},{type:'emote',name:'fake'}]){
    assert.equal(decode(JSON.stringify(m)),null)
  }
  for(const value of ['{',''.padEnd(2100),null,{},new Uint8Array()]) assert.equal(decode(value),null)
  const m={type:'state',seats:[id],match:1,n:2,kind:'bomb',view:project(createGame('bomb'))}
  assert.deepEqual(decode(encode(m)),m)
  m.view.actors[0][10]=['last',1,999]
  assert.throws(()=>encode(m))
  assert.throws(()=>new Match({endpoint:'ws://remote.example'}))
})
test('单人及四席倒计时与固定步长一致，三局均能结算，快照有界',()=>{
  let max=0
  for(const kind of GAMES)for(const humans of [1,2,3,4])for(let seed=0;seed<12;seed++){
    const state=createGame(kind,{humans,seed}),c=[{z:1},{z:1},{},{}]
    assert.equal(state.actors.filter(a=>!a.ai).length,humans)
    const before=stepGame(state,c,3000)
    assert.equal(state.wait,3000)
    for(let t=0;t<3000;t+=10)advance(state,c,10)
    assert.deepEqual(project(before),project(state))
    for(let t=0;t<44000&&!state.result;t+=200){
      advance(state,c,200)
      const view=project(state)
      const seats=Array.from({length:humans},(_,i)=>String(i).repeat(16))
      const wire=encode({type:'state',kind,view,match:1,n:t,seats,id:seats[0]},'server')
      max=Math.max(max,wire.length)
    }
    assert.equal(state.phase,'finished')
    assert.ok(state.result.every(Boolean))
  }
  assert.ok(max<1024)
  console.log('144 场最大实测快照',max,'B')
})
test('击鼓传炸弹双向真人传递，首先淘汰房主仍可比赛，结算只发一次',t=>{
  const {pair,run,stats}=loop(t)
  const [a,b]=pair('bomb',1)
  assert.equal(a.sim.holder,2)
  a.sim.holder=0;a.sim.held=400
  a.local.edge=1
  run(200)
  assert.equal(b.view.holder,2)
  b.local.edge=-1
  run(400)
  assert.equal(b.view.holder,1)
  assert.equal(a.sim.holder,0)
  a.sim.fuse=20
  run(200)
  assert.equal(b.view.actors[0][3],true)
  assert.equal(a.sim.phase,'intermission')
  run(32000)
  assert.deepEqual(b.view,a.view)
  assert.equal(a.results.length,1)
  assert.equal(b.results.length,1)
  assert.notDeepEqual(a.results,b.results)
  assert.ok(stats.max<1024)
  a.lobby();run(200)
  assert.equal(b.view,null)
  a.choose('cars');run(200);assert.equal(b.kind,'cars')
  assert.ok(a.start());run(200);assert.equal(b.match,2)
})
test('独木桥双向推力、落水、真人抢币和过桥同步',t=>{
  const {pair,run}=loop(t)
  const [a,b]=pair('bridge')
  a.local.z=b.local.z=1
  run(1000)
  b.local.push=true;run(20);a.local.push=true
  run(500)
  assert.ok(b.view.actors[0][0]<-.36)
  assert.ok(b.view.actors[1][0]>.36)
  run(500)
  assert.deepEqual(b.view,a.view)
  assert.equal(a.results[0][0],'water')
  assert.equal(b.results[0][0],'water')
  a.lobby();run(100);a.start();run(3100)
  a.local.z=b.local.z=1
  b.local.x=1;run(200);b.local.x=0;run(800)
  assert.equal(b.view.actors[1][5],1)
  assert.equal(b.view.taken,1)
  run(13000)
  assert.equal(b.results[1][0],'crossed')
  assert.deepEqual(a.view,b.view)
})
test('同一车流，客机切线加速、房主受撞、分开排名和终局同步',t=>{
  const {pair,run,stats}=loop(t)
  const [a,b]=pair('cars')
  b.local.edge=1;b.local.z=1;run(600)
  assert.equal(a.sim.actors[1].lane,0)
  assert.ok(b.view.actors[1][1]>b.view.actors[0][1])
  assert.equal(a.view.waves[0][2],b.view.waves[0][2])
  for(let i=0;i<330&&!a.sim.result;i++){
    const p=b.view.actors[1],w=b.view.waves.find(w=>w[1]>=p[1]-CAR_REACH)
    if(w&&Math.abs(p[0]%1)<.01&&(w[2]&(1<<(p[0]+1)))){
      const safe=[-1,0,1].find(x=>!(w[2]&(1<<(x+1))))
      b.local.edge=Math.sign(safe-p[0])
    }
    run(100)
  }
  run(500)
  assert.deepEqual(a.view,b.view)
  assert.equal(b.results[0][0],'summit')
  assert.equal(b.results[0][1],1)
  assert.ok(b.view.actors[0][6]<3)
  console.log('竞速两端上行合计',stats)
})
test('断线 NPC 接手，令牌重连原位，房主短断冻结，主动退出解散',t=>{
  const {pair,run,drop,flush}=loop(t)
  const [a,b]=pair('cars')
  const ids=[a.net.id,b.net.id]
  drop(b);run(300)
  assert.ok(a.sim.actors[1].ai)
  run(500)
  assert.equal(b.net.id,ids[1])
  assert.equal(a.sim.actors[1].ai,null)
  assert.equal(b.me,1)
  const elapsed=a.sim.elapsed
  drop(a);run(300)
  assert.ok(b.frozen)
  assert.equal(elapsed,a.sim.elapsed)
  run(500)
  assert.equal(a.net.id,ids[0]);assert.ok(!b.frozen)
  assert.ok(b.view.elapsed>elapsed)
  a.close();flush()
  assert.equal(b.events.at(-1).reason,'dissolved')
})
test('聊天表情、4人封顶、锁局、客机不能发布状态或冒领房主',t=>{
  const {client,run,flush,relay,socket}=loop(t)
  const a=client(),b=client(),c=client(),d=client(),e=client()
  a.net.host('ABC234');flush()
  assert.equal(a.start(),false)
  for(const p of [b,c,d,e])p.net.join('ABC234')
  run(200)
  assert.equal(e.events.at(-1).reason,'full')
  assert.equal(a.seats.length,4)
  assert.equal(b.net.chat('进桥！'),true)
  assert.equal(b.net.emote('gg'),false)
  run(1000);b.net.emote('gg');flush()
  assert.equal(a.messages[0].text,'进桥！')
  assert.equal(c.messages.at(-1).name,'gg')
  assert.ok(a.start());run(200)
  e.net.join('ABC234');flush()
  assert.equal(e.events.at(-1).reason,'playing')
  const fake=encode({type:'state',n:9,match:2,kind:'bomb',view:null,seats:[b.net.id]})
  relay.webSocketMessage(socket(b),fake);flush()
  assert.equal(b.events.at(-1).reason,'invalid')
  assert.equal(a.match,1)
  assert.equal(d.me,3)
})
test('房主超过 30 秒未回，中继清空房间；未配置时可单机',t=>{
  const {pair,relay,socket,flush,client}=loop(t)
  const [a,b]=pair('bomb')
  relay.webSocketError(socket(a));flush()
  relay.prune(Date.now()+30001);flush()
  assert.equal(b.events.at(-1).reason,'dissolved')
  const c=client()
  c.net.join('ABC234');flush()
  assert.equal(c.events.at(-1).reason,'missing')
  const m=new Match()
  m.net.host();assert.equal(m.net.status,'offline')
  assert.ok(m.start(1,true))
  assert.equal(m.sim.humans,1)
})
test('保养零件与奖金可读档，满包折现，零分无奖励',()=>{
  const db=new Map(),storage=()=>({getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)})
  function fresh(){
    const s={money:108,ammo:weapons.map(w=>w.capacity),arrows:12,tasted:new Set()}
    s.pack=inventory(s,weapons,storage)
    return s
  }
  const s=fresh()
  award(s,['last',1,16])
  const after=fresh()
  assert.equal(after.money,124)
  assert.ok(after.pack.bag.some(i=>i.name===parts.name))
  while(s.pack.add({name:'满包',kind:'book'})){}
  s.pack.bag.find(i=>i.name===parts.name).qty=20
  award(s,['last',1,16])
  award(s,['water',0,0])
  assert.equal(s.money,140+parts.cost)
})
test('中继按日限额，耗尽后次日恢复',()=>{
  const storage=new Map(),budget=new DailyBudget({get:k=>storage.get(k),put:(k,v)=>storage.set(k,v)},'256')
  assert.ok(budget.take(0,256))
  assert.ok(!budget.take(0,1))
  assert.ok(budget.take(86400000,1))
})
test('同一拍过桥并列，四名真人同起跑线同冷却',()=>{
  const s=createGame('bridge',{humans:4})
  assert.ok(s.actors.every(a=>a.z===0&&a.cooldown===800))
  advance(s,[{z:1},{z:1},{z:1},{z:1}],14000)
  assert.ok(s.result.every(r=>r.rank===1))
  assert.equal(s.actors.reduce((n,a)=>n+a.coins,0),8)
})
test('真实中继入口校验路径、协议和来源，只转发允许的 WebSocket',async()=>{
  const worker=(await import('./relay/worker.js')).default
  const path='https://test.invalid/room/ABCD23'
  const env={ALLOWED_ORIGINS:'https://night.invalid',PAUSED:'0',LOBBY:{
    idFromName:x=>x,get:()=>({fetch:()=>new Response('ok')})}}
  const call=(url,headers={})=>worker.fetch(new Request(url,{headers}),env)
  const headers={Origin:'https://night.invalid',Upgrade:'websocket'}
  assert.equal((await call(path+'/hack',headers)).status,404)
  assert.equal((await call(path)).status,426)
  assert.equal((await call(path,{...headers,Origin:'null'})).status,403)
  assert.equal(await (await call(path,headers)).text(),'ok')
})
test('退房、过期输入、空白帧都不能更改下一局，持续方向会超时归零',t=>{
  const {pair,run}=loop(t)
  const [a,b]=pair('bridge')
  a.receive({type:'input',id:b.net.id,match:a.match-1,n:1,x:1,z:1,edge:0,push:false})
  run(200)
  assert.equal(a.sim.actors[1].z,0)
  a.receive({type:'input',id:b.net.id,match:a.match,n:2,x:0,z:1,edge:0,push:false})
  run(800)
  const z=a.sim.actors[1].z
  assert.ok(z>0&&z<1.6)
  run(200);assert.equal(a.sim.actors[1].z,z)
})
test('终局反压时，房主立即返回也要等中继确认，断线补发只领一次',t=>{
  const {pair,run,drop}=loop(t)
  const [a,b]=pair('bridge')
  const send=a.net.sendGame.bind(a.net)
  let blocked=true
  a.net.sendGame=msg=>blocked&&msg.view?.phase==='finished'?false:send(msg)
  a.sim.elapsed=a.sim.limit-20
  a.sim.actors[1].z=23.99
  a.controls[1]={x:0,z:1,at:a.time}
  run(20)
  assert.ok(a.sim.result)
  assert.equal(b.results.length,0)
  a.lobby()
  assert.equal(a.view.phase,'finished')
  drop(b)
  blocked=false
  run(250)
  assert.equal(a.view,null)
  run(600)
  assert.equal(b.online,true)
  assert.equal(b.view,null)
  assert.equal(b.results[0][0],'crossed')
  drop(b);run(800)
  assert.equal(b.results.length,1)
  assert.equal(a.results.length,1)
})
test('房主短断时客机不会本地判胜，连回后继续同局',t=>{
  const {pair,run,drop}=loop(t)
  const [a,b]=pair('bridge')
  a.local.z=b.local.z=1
  run(700)
  const elapsed=b.view.elapsed
  drop(a);run(400)
  assert.ok(b.frozen)
  assert.equal(b.view.elapsed,elapsed)
  assert.equal(b.results.length,0)
  run(600)
  assert.ok(b.view.elapsed>elapsed)
  assert.equal(b.match,1)
  assert.deepEqual(a.seats,b.seats)
})
test('四真人共用一局，输入分席，换道、动作、结算均同步',t=>{
  const {client,run,stats}=loop(t)
  const team=[client('cars'),client(),client(),client()]
  const [a,b,c,d]=team
  a.net.host('BCD234')
  for(const g of team.slice(1))g.net.join('BCD234')
  run(200)
  assert.ok(a.start(12));run(3200)
  b.local.z=1;c.local.edge=-1;d.local.edge=1
  run(200)
  assert.equal(c.view.actors[2][9],'dodge')
  assert.equal(b.view.actors[3][9],'dodge')
  run(600)
  assert.deepEqual(a.sim.actors.map(x=>x.lane),[0,-1,0,1])
  assert.ok(c.view.actors[1][1]>c.view.actors[0][1])
  run(34000)
  assert.ok(team.every(g=>g.online&&g.results.length===1))
  for(const g of team)assert.deepEqual(g.view,a.view)
  assert.ok(stats.max<1024)
})
test('桥上相向、追尾和主动靠拢不会叠人，三人后推同一目标仍可编码',()=>{
  const s=createGame('bridge',{humans:4})
  advance(s,[],3000)
  for(let i=0;i<100;i++){
    advance(s,[{x:1,z:1},{x:-1,z:1},{x:1,z:1},{x:-1,z:1}])
    for(const a of s.actors)for(const b of s.actors){
      if(a===b)continue
      assert.ok(Math.hypot((a.x-b.x)*BRIDGE_SCALE,a.z-b.z)>.56)
      assert.ok(!a.out&&!b.out)
    }
  }
  const seats=Array.from({length:4},(_,i)=>String(i).repeat(16))
  for(let i=0;i<50;i++){
    advance(s,Array(4).fill({push:true}))
    assert.ok(encode({type:'state',seats,n:i,match:1,kind:'bridge',view:project(s)}))
  }
})
test('四人同车道有独立身位，车轮和车顶翻滚时不穿入路面',async()=>{
  const {carSupport}=await import('./matchScene.js')
  const {buildCoach,carProfile}=await import('./car.js')
  const car=buildCoach(carProfile('taxi'),true).center(),support=carSupport(car)
  for(const lane of [-1,0,1]){
    const x=[0,1,2,3].map(i=>runnerX(lane,i)).sort((a,b)=>a-b)
    assert.ok(x.slice(1).every((v,i)=>v-x[i]>.54))
  }
  const pos=car.attributes.position
  let min=1,max=0
  for(let i=0;i<360;i++){
    const angle=i*Math.PI/180, c=Math.cos(angle),s=Math.sin(angle)
    let floor=Infinity
    for(let j=0;j<pos.count;j++)floor=Math.min(floor,c*pos.getY(j)-s*pos.getZ(j))
    const gap=support(angle)+floor
    min=Math.min(min,gap)
    max=Math.max(max,gap)
  }
  console.log('滚车 360° 最低接地点间隙 mm',Math.round(min*1000),Math.round(max*1000))
  assert.ok(min>=0&&max<.03)
})
test('滚车以车身范围判定，掠过相邻车道安全，同一波只扣一心',()=>{
  const s=createGame('cars',{humans:4})
  advance(s,[],3000)
  s.nextWave=20000
  s.waves=[{id:1,z:CAR_REACH+.2,lanes:[0],hit:[]}]
  advance(s,[],20)
  assert.deepEqual(s.actors.map(p=>p.hearts),[2,3,3,2])
  advance(s,[],800)
  assert.deepEqual(s.actors.map(p=>p.hearts),[2,3,3,2])
  assert.equal(s.actors[1].dodged,1)
  assert.equal(s.actors[0].dodged,0)
})
test('房主没收到终局确认时会重发，不能重复派奖',t=>{
  const {pair,run,socket}=loop(t)
  const [a,b]=pair('bridge')
  const master=socket(a),deliver=master.send
  let lost=true
  master.send=v=>{
    if(lost&&JSON.parse(v).type==='settled'){lost=false;return}
    deliver(v)
  }
  a.sim.elapsed=a.sim.limit-20
  run(40);a.lobby()
  assert.ok(a.returning)
  run(700)
  assert.ok(!a.returning)
  assert.equal(b.view,null)
  assert.equal(a.results.length,1)
  assert.equal(b.results.length,1)
})

test('four seats replay every venue after a short outage, once-only wallets and fresh inputs',t=>{
 const {client,run,flush,drop,stats}=loop(t)
 const all=[client('bridge'),client(),client(),client()]
 const [a,b,c,d]=all
 a.net.host('BCD234');flush()
 for(const g of all.slice(1)){g.net.join('BCD234');run(120)}
 const seats=all.map(g=>g.net.id),ready=new Set(seats)
 let paid=0
 for(const kind of ['bridge','bomb','cars']){
   a.choose(kind)
   assert.ok(a.start(203))
   run(3300)
   // Joining the lobby again may reorder the peers. Freeze the assignment
   // from this start across the outage and the immediate same-game replay.
   const assigned=[...a.seats],seat=assigned.indexOf(seats[2])
   assert.deepEqual([...assigned].sort(),[...seats].sort())
   console.log('assigned C',kind,seat)
   assert.equal(c.me,seat)
   drop(c);run(200)
   assert.ok(a.sim.actors[seat].ai)
   assert.equal(a.replay(ready),false)
   run(1000)
   assert.equal(c.net.id,seats[2])
   assert.equal(c.me,seat)
   assert.ok(!a.sim.actors[seat].ai)
   for(let round=0;round<2;round++){
     if(round){
       assert.equal(a.replay(new Set(seats.slice(0,3))),false)
       assert.equal(c.replay(ready),false)
       assert.equal(a.replay(ready),true)
       assert.equal(a.replay(ready),false)
       run(3100)
     }
     assert.equal(a.kind,kind)
     for(const [i,g] of all.entries()){
       assert.equal(g.me,assigned.indexOf(seats[i]))
       assert.equal(g.match,paid+1)
       assert.equal(g.view.phase,'playing')
       assert.deepEqual(g.seats,assigned)
       assert.equal(g.local.push,false)
     }
     if(kind==='bridge'){a.local.z=-1;a.push();b.push()}
     if(kind==='cars'){c.local.edge=-1;d.local.z=1;a.push()}
     if(kind==='bomb')all.forEach(g=>g.push())
     for(let i=0;i<380&&a.view.phase!=='finished';i++)run(100)
     run(400)
     paid++
     assert.equal(a.view.phase,'finished')
     assert.equal(a.confirmed,a.match)
     for(const g of all){
       assert.deepEqual(g.view,a.view)
       g.checkResult()
       assert.equal(g.results.length,paid)
     }
   }
   a.lobby();run(250)
   for(const g of all)assert.equal(g.view,null)
 }
 assert.equal(paid,6)
 console.log('four seats, six games, 24 individual results, max B',stats.max)
 assert.ok(stats.max<1024)
 a.close();flush()
})
