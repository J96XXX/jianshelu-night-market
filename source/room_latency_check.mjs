// Reproducible ordered queues on each side of both WebSockets.
// This is simulated link jitter, not a benchmark of a public deployment.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Match,DEFAULT_RELAY} from './match.js'
import {matchLoop} from './matchLoop.mjs'
import {leadTime,trackZ} from './roomParty.js'

for(const kind of ['bomb','bridge','cars'])test('双向延迟抖动、按序突发与跨局隔离 '+kind,t=>{
  t.mock.timers.enable({apis:['Date','setTimeout'],now:100000})
  const {WS,flush,stats}=matchLoop()
  let seed=7349,high=0,down=0,maxBytes=0
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>16)
  const cost=[],rtt=[],age=[]
  class Link extends WS{
    constructor(url){
      super(url)
      this.up=[]
      this.down=[]
      const raw=this.peer.send
      this.peer.send=packet=>{
        const size=Buffer.byteLength(packet)
        down+=size;maxBytes=Math.max(maxBytes,size)
        this.enqueue(this.down,()=>raw(packet))
      }
      links.push(this)
    }
    enqueue(q,fn){
      const delay=20+(rng()%8)*20
      const due=Math.max(q.at(-1)?.due||0,Date.now()+delay)
      q.push({due,fn})
      high=Math.max(high,q.length)
    }
    send(data){this.enqueue(this.up,()=>super.send(data))}
    drain(){
      for(const q of [this.up,this.down])while(q[0]?.due<=Date.now())q.shift().fn()
    }
  }
  const links=[]
  function make(){
    const prizes=[],social=[],offline=[]
    const p=new Match({kind,endpoint:DEFAULT_RELAY,now:Date.now,WebSocketImpl:Link,
      onChange:e=>{if(e.status==='offline')offline.push(e.reason)},
      onSocial:e=>social.push(e.name||e.text),onResult:r=>prizes.push(r)})
    return Object.assign(p,{prizes,social,offline})
  }
  const a=make(),b=make()
  function step(){
    t.mock.timers.tick(20)
    for(const s of links)s.drain()
    flush()
    const before=performance.now()
    a.tick(20);b.tick(20)
    if(b.view&&b.view.phase==='playing'){
      const lead=leadTime(b)
      for(let i=0;i<b.view.actors.length;i++)assert.ok(Number.isFinite(trackZ(b,i,lead)))
      if(a.view?.phase==='playing')age.push(a.view.elapsed-b.view.elapsed)
    }
    cost.push(performance.now()-before)
    flush()
    if(a.net.rtt!=null&&a.net.rtt!==rtt.at(-1))rtt.push(a.net.rtt)
  }
  function run(ms){for(let t=0;t<ms;t+=20)step()}
  a.net.host('XYZ456');run(500)
  b.net.join('XYZ456');run(1000)
  assert.equal(b.me,1)
  const seats=[a.net.id,b.net.id]
  for(let cycle=1;cycle<=4;cycle++){
    assert.ok(a.start(67+cycle))
    for(let t=0;t<45000;t+=20){
      if(t===1600)assert.ok(a.net.emote('cheer'))
      if(t===2100)assert.ok(b.net.chat('冲！'))
      if(t>=3400&&b.view?.phase==='playing'){
        assert.ok(!b.frozen)
        if(kind==='bomb'&&t%180===0){a.local.edge=1;b.local.edge=-1}
        if(kind==='bridge'){a.local.z=1;b.local.z=1;if(t%1500===0)b.push()}
        if(kind==='cars'){b.local.z=1;if(t%1200===0)b.local.edge=t%2400?1:-1}
      }
      step()
      if(a.confirmed===cycle&&b.paid===cycle)break
    }
    assert.equal(a.confirmed,cycle)
    assert.equal(a.paid,cycle)
    assert.equal(b.paid,cycle)
    assert.deepEqual(a.view,b.view)
    assert.deepEqual(a.seats,seats)
    assert.deepEqual(b.seats,seats)
    assert.equal(a.prizes.length,cycle);assert.equal(b.prizes.length,cycle)
    assert.equal(a.social.length,cycle);assert.equal(b.social.length,cycle)
    a.lobby();run(1100)
    assert.equal(b.view,null)
    assert.deepEqual(b.offline,[]);assert.deepEqual(a.offline,[])
  }
  function percentiles(x){
    x.sort((a,b)=>a-b)
    return {samples:x.length,p50:+x[Math.floor(x.length*.5)].toFixed(4),p99:+x[Math.floor(x.length*.99)].toFixed(4),max:+x.at(-1).toFixed(4)}
  }
  assert.ok(rtt.length&&high<=10&&stats.max<1024&&maxBytes<1024)
  console.log(JSON.stringify({kind,up:stats,down,maxBytes,high,hostRTT:percentiles(rtt),snapshotAge:percentiles(age),stepCost:percentiles(cost)}))
})
