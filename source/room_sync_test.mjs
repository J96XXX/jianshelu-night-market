import test from 'node:test'
import assert from 'node:assert/strict'
import {Match,DEFAULT_RELAY,INTERVAL} from './match.js'
import {RoomClient} from './client-net.js'
import {matchLoop} from './matchLoop.mjs'
import {Runback,leadTime,trackZ,networkLine,summary,seatName} from './roomParty.js'

function room(t,kind='bridge',start=true){
  t.mock.timers.enable({apis:['Date','setTimeout'],now:100000})
  const {relay,WS,flush,stats}=matchLoop()
  function player(){
    const votes=new Runback(),prizes=[],chat=[],statuses=[]
    let socket
    const m=new Match({kind,endpoint:DEFAULT_RELAY,now:Date.now,WebSocketImpl:class extends WS{
      constructor(url){
        super(url)
        assert.equal(url,'wss://minigames-relay.prong-jackrabbit.workers.dev/room/ABC234')
        socket=this
      }
    },onResult:r=>prizes.push(r),onChange:e=>{
      votes.refresh(m,e)
      if(e.status)statuses.push(e.status)
    },onSocial:e=>{
      if(e.text==='again')votes.receive(m,e.id)
      else chat.push(e)
    }})
    return Object.assign(m,{prizes,chat,statuses,votes,socket:()=>socket})
  }
  const a=player(),b=player()
  const run=(ms)=>{
    for(let i=0;i<ms;i+=20){
      t.mock.timers.tick(20);flush()
      for(const x of [a,b]){
        x.tick(20)
        x.votes.repeat(x,'again')
      }
      flush()
    }
  }
  a.net.host('ABC234');flush()
  b.net.join('abc234');run(200)
  if(start){assert.ok(a.start(203));run(3200)}
  function drop(x){relay.webSocketError(x.socket().peer);flush()}
  function finish(){
    assert.equal(a.kind,'bridge')
    a.sim.elapsed=a.sim.limit-20
    run(200)
    assert.equal(a.confirmed,a.match)
  }
  return {a,b,run,drop,finish,flush,stats}
}

test('客机握手不等于恢复控制，过期帧和旧连接在恢复前不能解冻',t=>{
  const {a,b,run,drop}=room(t)
  const old=b.socket(),id=b.net.id,send=a.net.sendGame.bind(a.net)
  const stale={type:'state',n:b.last,match:b.match,id:a.net.id,view:b.view,seats:b.seats,kind:b.kind}
  drop(b)
  assert.match(networkLine(b),/重连中.*30/)
  a.net.sendGame=()=>false
  run(620)
  assert.ok(b.online&&b.frozen)
  assert.match(networkLine(b),/同步/)
  old.onclose({code:4004});old.onmessage({data:'bad'})
  b.receive(stale)
  assert.ok(b.frozen&&b.net.id===id)
  b.local.x=1;b.push();run(80)
  assert.ok(!a.controls[1])
  a.net.sendGame=send
  run(120)
  assert.ok(!b.frozen)
  assert.equal(b.local.x,0);assert.equal(b.local.push,false)
  assert.equal(a.sim.actors[1].ai,null)
})

test('房主断线与静默均暂停，原子清空方向与短帧未消费动作',t=>{
  const {a,b,run,drop}=room(t,'cars')
  b.local.z=1;run(120)
  a.local.edge=1;a.tick(2)
  assert.equal(a.sim.pending[0].lane,1)
  drop(a)
  assert.equal(a.sim.pending.length,0)
  assert.match(networkLine(b),/房主掉线/)
  const send=a.net.sendGame.bind(a.net)
  a.net.sendGame=()=>false
  run(600)
  assert.ok(a.online&&b.frozen)
  a.net.sendGame=send
  run(140)
  assert.equal(a.sim.actors[0].lane,0)
  assert.equal(b.local.z,0)
  assert.equal(b.frozen,false)
  a.net.sendGame=()=>false
  b.local.z=1
  run(1640)
  assert.equal(b.frozen,true)
  assert.match(networkLine(b),/画面暂停/)
  assert.equal(b.local.z,0)
  a.net.sendGame=send;run(160)
  assert.equal(b.frozen,false)
})

test('大厅低频心跳不误判，延迟显示的是中继往返，聊天与表情共用冷却',t=>{
  const {a,b,run,flush}=room(t,'bomb',false)
  const peer=b.socket().peer,send=peer.send
  peer.send=v=>JSON.parse(v).type==='pong'?setTimeout(()=>send(v),280):send(v)
  run(3200)
  assert.equal(b.frozen,false)
  assert.match(networkLine(b),/延迟较高 · 280 ms/)
  assert.match(networkLine(a),/中继 0 ms/)
  assert.equal(b.net.chat('下一局'),true)
  assert.equal(b.net.cooldown,900)
  assert.equal(b.net.emote('sad'),false)
  // First flush takes 20 ms, then the delayed pong takes 280 ms. The
  // normal 900 ms floor cannot by itself establish a 700 ms relay gap.
  run(900)
  assert.equal(b.net.emote('sad'),false)
  assert.equal(b.net.cooldown,100)
  run(100)
  assert.equal(b.net.emote('sad'),true);flush()
  assert.deepEqual(a.chat.map(x=>x.text||x.name),['下一局','sad'])
  assert.equal(seatName(b,0),'房主 1')
  assert.equal(seatName(b,1),'我 2')
  assert.equal(seatName(b,2),'电脑 3')
  assert.equal(seatName(b,-1),'同房玩家')
})

test('短暂反压保留单击，长堵塞丢弃旧动作，连续三次堵塞后原位重连',t=>{
  const {a,b,run}=room(t,'cars')
  const socket=b.socket(),id=b.net.id
  socket.bufferedAmount=20000
  b.local.edge=1;run(120)
  socket.bufferedAmount=0;run(180)
  assert.equal(a.sim.actors[1].lane,0)
  socket.bufferedAmount=20000
  b.local.edge=1;b.push();run(460)
  socket.bufferedAmount=0;run(120)
  assert.equal(a.sim.actors[1].lane,0)
  assert.ok(!b.local.push&&!b.local.edge)
  socket.bufferedAmount=20000;run(3800)
  assert.notEqual(b.socket(),socket)
  assert.equal(b.net.id,id)
  assert.ok(!b.frozen&&b.online)
  assert.equal(b.statuses.filter(x=>x==='online').length,2)
})

test('握手挂起的最后一次退避也不越过 30 秒窗口，主动离开取消所有旧计时器',t=>{
  t.mock.timers.enable({apis:['Date','setTimeout'],now:100000})
  let count=0
  const log=[]
  class Silent{constructor(){count++}close(){}}
  const net=new RoomClient({endpoint:DEFAULT_RELAY,WebSocketImpl:Silent,now:Date.now,onStatus:e=>log.push([Date.now(),e.reason])})
  net.join('ABC234')
  for(let i=0;i<360;i++)t.mock.timers.tick(100)
  assert.equal(log.at(-1)[1],'disconnected')
  assert.ok(log.at(-1)[0]-log[1][0]<=30000)
  assert.ok(count>=4&&count<10)
  net.join('ABC234');t.mock.timers.tick(5000)
  assert.equal(net.status,'reconnecting')
  net.leave()
  const before=count
  t.mock.timers.tick(30000)
  assert.equal(count,before)
  assert.equal(net.status,'offline')
})

test('同房双端错过再战意向后补齐，不重发普通聊天，终局掉线不重复领钱',t=>{
  const {a,b,drop,run,finish,flush}=room(t)
  finish()
  assert.ok(b.net.chat('好局！'));flush()
  drop(b)
  assert.equal(a.present,false)
  assert.ok(a.net.chat('again'));a.votes.receive(a,a.net.id);flush()
  assert.equal(b.votes.ready.size,0)
  run(1300)
  assert.equal(b.votes.ready.size,1)
  assert.equal(a.chat.filter(e=>e.text==='好局！').length,1)
  assert.ok(b.net.chat('again'));b.votes.receive(b,b.net.id);flush()
  drop(a);run(1300)
  assert.equal(a.present,true)
  for(const m of [a,b]){
    assert.equal(m.votes.ready.size,2)
    assert.equal(m.prizes.length,1)
    assert.equal(m.votes.pending,false)
    assert.equal(m.votes.receive(m,'not-a-seat'),false)
    assert.equal(m.votes.receive(m,m.net.id),false)
  }
  assert.ok(a.replay(a.votes.ready));run(3200)
  for(const m of [a,b]){
    assert.equal(m.match,2)
    assert.equal(m.votes.ready.size,0)
  }
  finish()
  assert.equal(a.prizes.length,2)
  assert.equal(b.prizes.length,2)
  assert.equal(a.chat.length,1)
})

test('弱网补间只影响绘制，限制一帧网络间隔，冲撞与结束不越界',t=>{
  const {a,b,run}=room(t,'cars')
  run(60)
  b.since=640
  assert.equal(leadTime(b),INTERVAL)
  const old=structuredClone(b.view),z=old.actors[1][1]
  assert.ok(trackZ(b,1,84)>z&&trackZ(b,1,84)<z+.64)
  assert.deepEqual(old,b.view)
  assert.equal(leadTime(a),0)
  b.view.actors[1][7]=1000
  assert.equal(trackZ(b,1,84),z)
  b.view.actors[1][7]=0
  b.view.actors[1][1]=119.99
  assert.equal(trackZ(b,1,84),120)
  b.view.phase='finished'
  assert.equal(leadTime(b),0)
  b.view.actors[1][10]=['summit',1,14]
  assert.match(summary('cars',b.view.actors[1]),/119 m.*♥.*¥14/)
  assert.match(summary('bridge',b.view.actors[1]),/拾币 0/)
})

for(const kind of ['bomb','bridge','cars'])test('双客户端反复换线与结算一致 · '+kind,t=>{
  const {a,b,drop,run,stats}=room(t,kind)
  for(const x of [a,b,b,a]){
    const id=x.net.id
    drop(x);run(700)
    assert.equal(x.net.id,id)
    assert.deepEqual(a.seats,b.seats)
    assert.ok(!b.frozen)
  }
  for(let i=0;i<400&&a.view.phase!=='finished';i++){
    if(kind==='bomb')for(const x of [a,b])x.local.edge=i%2?1:-1
    if(kind==='bridge')a.local.z=b.local.z=1
    if(kind==='cars'&&i%12===0)b.local.edge=i%24?1:-1
    run(100)
  }
  run(800)
  assert.equal(a.confirmed,1)
  assert.deepEqual(a.view,b.view)
  for(const x of [a,b]){
    assert.equal(x.prizes.length,1)
    assert.deepEqual(x.prizes[0],a.view.actors[x.me][10])
  }
  console.log(kind,stats)
  assert.ok(stats.max<1024)
})

test('房主暂停出帧 42 秒但中继心跳仍在，客机保留原席并在下一帧恢复',t=>{
  const {a,b,run,flush}=room(t)
  const seat=b.net.id,elapsed=b.view.elapsed
  for(let i=0;i<420;i++){
    t.mock.timers.tick(100);flush()
    b.tick(100);flush()
  }
  assert.ok(b.online&&a.online,'a quiet host is not a dissolved room')
  assert.ok(b.frozen)
  assert.equal(b.view.elapsed,elapsed)
  assert.equal(b.prizes.length,0)
  run(200)
  assert.ok(!b.frozen)
  assert.equal(b.net.id,seat)
  assert.ok(b.view.elapsed>elapsed)
})

test('上行堵住 400 毫秒后连发表情不会让中继限速解散整房',t=>{
  const {a,b,run,flush}=room(t,'bomb',false)
  const sock=a.socket(),send=sock.send.bind(sock),release=Date.now()+400
  sock.send=v=>{
    const delay=release-Date.now()
    if(delay>0)setTimeout(()=>send(v),delay)
    else send(v)
  }
  assert.ok(a.net.chat('集合'))
  run(900)
  const immediate=a.net.emote('cheer')
  flush()
  assert.ok(a.online&&b.online,'rate close after the first delayed chat')
  assert.equal(immediate,false)
  assert.ok(a.net.cooldown>0)
  run(240)
  assert.ok(a.net.emote('cheer'));flush()
  assert.deepEqual(b.chat.map(x=>x.text||x.name),['集合','cheer'])
})

test('主机重连清空 300 毫秒接弹期间的缓冲飞传，保留本轮大招',t=>{
  const {a,b,drop,run}=room(t,'bomb')
  Object.assign(a.sim,{holder:0,held:0,queued:0,skip:false,fuse:3000})
  a.local.edge=1;a.push();run(80)
  assert.ok(a.sim.skip)
  drop(a);run(920)
  assert.equal(a.sim.holder,0)
  assert.equal(a.sim.actors[0].cooldown||0,0)
  assert.equal(b.view.holder,1)
  a.local.edge=-1;run(180)
  assert.equal(a.sim.holder,5)
})

test('小于固定步长的渲染帧复用快照，下次物理步仍接收点按',t=>{
  const {a}=room(t,'cars')
  const before=a.view
  a.local.edge=1
  a.tick(6)
  assert.equal(a.view===before,true)
  a.tick(14)
  assert.notEqual(a.view,before)
  assert.equal(a.sim.actors[0].lane,1)
  a.tick(40)
  assert.equal(a.sim.actors[0].lane,1)
})

test('低延迟客机保持 900 ms 聊天节奏，不提前解锁',t=>{
  const {a,b,run,flush}=room(t,'cars')
  assert.ok(b.net.emote('hi'));flush()
  run(880)
  assert.equal(b.net.chat('到了'),false)
  run(20)
  assert.ok(b.net.chat('到了'));flush()
  assert.equal(a.chat.length,2)
})

test('心跳先于聊天发出，旧心跳回包不能解锁社交冷却',t=>{
  const {a,b,run,flush}=room(t,'bomb',false)
  const peer=b.socket().peer,send=peer.send
  const waiting=[]
  peer.send=v=>JSON.parse(v).type==='pong'?waiting.push(v):send(v)
  run(820)
  assert.equal(waiting.length,1)
  assert.ok(b.net.chat('收到'));flush()
  assert.equal(waiting.length,2)
  run(920)
  send(waiting.shift());flush()
  assert.equal(b.net.awaitingChat,true)
  assert.equal(b.net.emote('hi'),false)
  send(waiting.shift());flush()
  assert.equal(b.net.awaitingChat,false)
  assert.equal(b.net.cooldown,700)
  run(700)
  assert.ok(b.net.emote('hi'));flush()
  assert.equal(a.chat.length,2)
})

test('房主没收到终局回执前不发再战，补发完成后开放，不能跨局',t=>{
  const {a,b,run}=room(t)
  const server=a.socket().peer,send=server.send
  let skip=true
  server.send=v=>{
    if(skip&&JSON.parse(v).type==='settled'){skip=false;return}
    send(v)
  }
  a.sim.elapsed=a.sim.limit-20
  run(100)
  assert.equal(a.votes.canInvite(a),false)
  assert.equal(a.votes.canInvite(b),true)
  a.votes.receive(a,a.net.id)
  a.votes.pending=true
  run(340)
  assert.equal(b.votes.ready.size,0)
  run(300)
  assert.ok(a.votes.canInvite(a))
  assert.equal(b.votes.ready.size,1)
  a.lobby();run(200)
  for(const p of [a,b]){
    assert.equal(p.votes.ready.size,0)
    assert.equal(p.votes.canInvite(p),false)
    assert.equal(p.prizes.length,1)
  }
})

test('房主从后台返回时丢弃隐藏期间积压的换道，随后客机仍能操作',t=>{
  const {a,b,run,flush}=room(t,'cars')
  const lane=a.sim.actors[1].lane
  a.visibilityChanged()
  b.local.edge=1;b.tick(100);flush()
  assert.equal(a.controls[1].edge,1)
  a.visibilityChanged()
  run(200)
  assert.equal(a.sim.actors[1].lane,lane)
  b.local.edge=1;run(200)
  assert.equal(a.sim.actors[1].lane,lane+1)
})

test('失焦撤销未执行的本地短帧架招，不取消同帧客机输入',t=>{
  const {a,b,run,flush}=room(t,'bridge')
  run(900)
  a.local.z=-1;a.push()
  b.local.z=-1;b.push();b.tick(100);flush()
  a.tick(5)
  a.releaseLocal()
  a.tick(15)
  assert.equal(a.sim.actors[0].cooldown,0)
  assert.equal(a.sim.actors[1].action,'wave')
})

test('四席桥面插值保持间距及桥面边界，不影响原始位置和判定',async()=>{
  const {separateDrawn}=await import('./matchScene.js')
  const {createGame,BRIDGE_SCALE}=await import('./minigames.js')
  const {project}=await import('./match.js')
  const actors=project(createGame('bridge',{humans:4})).actors
  const before=structuredClone(actors)
  const p=[{drawX:1.77,drawZ:-1},{drawX:1.76,drawZ:-1.24},
    {drawX:-1.78,drawZ:1},{drawX:-1.72,drawZ:1.34}]
  separateDrawn(p,actors,true)
  for(const a of p){
    assert.ok(Math.abs(a.drawX)<=BRIDGE_SCALE&&a.drawZ>=-24&&a.drawZ<=2)
    for(const b of p)if(a!==b)assert.ok(Math.hypot(a.drawX-b.drawX,a.drawZ-b.drawZ)>.56)
  }
  assert.deepEqual(actors,before)
})

test('滚车同道交叉只调整显示纵深，已淘汰者不挤占道路',async()=>{
  const {separateDrawn}=await import('./matchScene.js')
  const {createGame}=await import('./minigames.js')
  const {project}=await import('./match.js')
  const actors=project(createGame('cars',{humans:4})).actors
  const p=[{drawX:0,drawZ:-30},{drawX:0,drawZ:-30},{drawX:2,drawZ:-30},{drawX:2,drawZ:-30}]
  actors[3][3]=true
  separateDrawn(p,actors,false)
  assert.deepEqual(p.map(v=>v.drawX),[0,0,2,2])
  assert.ok(Math.abs(p[0].drawZ-p[1].drawZ)>.53)
  assert.equal(p[2].drawZ,p[3].drawZ)
})

test('观战优先跟随在场真人，其余真人离线时跟随托管席位',async()=>{
  const {followedSeat}=await import('./matchScene.js')
  const {createGame}=await import('./minigames.js')
  const {project}=await import('./match.js')
  const m={view:project(createGame('bridge',{humans:3})),me:0,seats:['a','b','c']}
  assert.equal(followedSeat(m),0)
  m.view.actors[0][10]=['water',0,0]
  m.view.actors[1][2]=true
  assert.equal(followedSeat(m),2)
  m.view.actors[2][10]=['water',0,0]
  assert.equal(followedSeat(m),1)
  m.view.actors[1][10]=['timeout',0,0]
  assert.equal(followedSeat(m),0)
})

test('复用远景车不移动街道原件，滚车包络与逐顶点计算 192 个采样完全等价',async()=>{
  const {rollingTaxi}=await import('./matchScene.js')
  const {distantTaxi}=await import('./car.js')
  const original=distantTaxi(),before=original.attributes.position.array.slice()
  const body=rollingTaxi(),other=rollingTaxi()
  assert.notEqual(body.attributes.position.array,original.attributes.position.array)
  assert.notEqual(body,other)
  assert.equal(body.userData.height,other.userData.height)
  const p=body.attributes.position
  for(let k=0;k<192;k++){
    const angle=k*2*Math.PI/192,c=Math.cos(angle),s=Math.sin(angle)
    let h=0
    for(let i=0;i<p.count;i++)h=Math.max(h,s*p.getZ(i)-c*p.getY(i))
    assert.ok(Math.abs(body.userData.height(angle)-.001-Math.fround(h))<1e-10)
  }
  body.dispose();other.dispose()
  assert.deepEqual(original.attributes.position.array,before)
})

test('客机切后台即使不再出帧也向房主释放移动，客机静止时不重复发包',t=>{
  const {a,b,run,flush,stats}=room(t)
  b.local.x=-1
  run(180)
  assert.equal(a.controls[1].x,-1)
  const before=stats.count
  b.visibilityChanged();flush()
  assert.equal(a.controls[1].x,0)
  assert.equal(a.controls[1].z,0)
  assert.equal(stats.count,before+1)
  b.visibilityChanged();flush()
  assert.equal(stats.count,before+1)
  run(160);b.local.x=1;run(120)
  assert.equal(a.controls[1].x,1)
})

test('过期推人或换道不被下一份移动续期，短帧未执行的按键也会清除',t=>{
  const {a,b}=room(t,'cars')
  const send=(n,edge,push)=>a.receive({type:'input',id:b.net.id,n,match:a.match,x:0,z:1,edge,push})
  send(400,1,true)
  a.tick(670)
  send(401,0,false)
  assert.ok(!a.controls[1].push&&!a.controls[1].edge)
  send(402,-1,true);a.tick(1)
  assert.ok(a.sim.pending[1].push)
  const lane=a.sim.actors[1].lane
  a.tick(680)
  assert.equal(a.sim.actors[1].lane,lane)
  assert.ok(!a.sim.pending[1].push&&!a.sim.pending[1].lane)
})
