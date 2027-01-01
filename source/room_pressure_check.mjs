// Ordered, independent upstream/downstream jitter on four in-process clients.
// Do not dial the configured URL. Every WS event goes to the local Lobby.
import test from 'node:test'
import assert from 'node:assert/strict'
import {matchLoop} from './matchLoop.mjs'
import {Match,DEFAULT_RELAY} from './match.js'

test('四席同时聊天、表情和连续操控，400 毫秒上行抖动下逐发送人核对顺序与次数',t=>{
  t.mock.timers.enable({apis:['Date','setTimeout'],now:100000})
  const {WS,flush,stats,relay}=matchLoop(),links=[],closed=[]
  let seed=617,peak=0,maxDown=0
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>16)
  class Jitter extends WS{
    constructor(url){
      super(url)
      this.rx=[]
      this.tx=[]
      const deliver=this.peer.send
      this.peer.send=msg=>{
        maxDown=Math.max(maxDown,Buffer.byteLength(msg))
        this.defer(this.rx,140,()=>deliver(msg))
      }
      links.push(this)
    }
    defer(queue,cap,fn){
      const at=Math.max(Date.now()+(1+random()%(cap/20))*20,queue.at(-1)?.at||0)
      queue.push({at,fn})
      peak=Math.max(peak,queue.length)
    }
    send(v){this.defer(this.tx,400,()=>super.send(v))}
    drain(){
      for(const q of [this.tx,this.rx])while(q.length&&q[0].at<=Date.now())q.shift().fn()
    }
  }
  const faces=['hi','cheer','laugh','wow','gg','sad']
  const clients=Array.from({length:4},(_,i)=>{
    const heard=new Map(),sentChat=[],awards=[]
    const m=new Match({kind:'bridge',endpoint:DEFAULT_RELAY,WebSocketImpl:Jitter,now:Date.now,
      onResult:res=>awards.push(res),
      onChange:event=>{if(event.status==='offline')closed.push([i,event.reason])},
      onSocial:event=>{
        if(!heard.has(event.id))heard.set(event.id,[])
        heard.get(event.id).push(event.name||event.text)
      }})
    return Object.assign(m,{sentChat,heard,awards})
  })
  const [host,...guests]=clients
  function run(ms,active=false){
    for(let i=0;i<ms;i+=20){
      t.mock.timers.tick(20)
      for(const s of links)s.drain()
      flush()
      for(const c of clients){
        if(active&&c.online){
          const n=c.sentChat.length
          const line=(c.me+'号第'+n+'条').padEnd(80,'灯')
          const face=faces[Math.floor(n/2)%faces.length]
          if(n%2?c.net.emote(face):c.net.chat(line))c.sentChat.push(n%2?face:line)
          c.local.z=(Math.floor(i/600)+c.me)%2?1:-1
          if(i%1300===0)c.push()
        }
        c.tick(20)
      }
      flush()
      assert.deepEqual(closed,[])
    }
  }
  host.net.host('XYZ567');run(800)
  for(const guest of guests)guest.net.join('XYZ567')
  run(1800)
  const seats=[...host.seats]
  assert.equal(seats.length,4)
  for(let match=1;match<=2;match++){
    assert.ok(host.start(722+match))
    run(33500,true);run(1000)
    assert.equal(host.confirmed,match)
    for(const c of clients){
      assert.ok(c.online&&!c.frozen)
      assert.deepEqual(c.seats,seats)
      assert.equal(c.awards.length,match)
      assert.deepEqual(c.view,host.view)
      assert.equal(c.heard.size,3)
      for(const from of clients)if(from!==c)assert.deepEqual(c.heard.get(from.net.id),from.sentChat)
    }
    host.lobby();run(1200)
  }
  assert.equal(relay.held.length,0)
  assert.ok(clients.every(c=>c.sentChat.length>40))
  assert.ok(peak<=8&&maxDown<1024)
  const accepted=clients.reduce((n,c)=>n+c.sentChat.length,0)
  console.log(JSON.stringify({accepted,deliveries:accepted*3,peak,maxDown,stats}))
})
