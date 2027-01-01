import {Lobby} from './relay/worker.js'

// Deterministic WebSocket transport for tests. All relay decisions are
// executed by the production Lobby handlers, without an external endpoint.
export function matchLoop(){
  const sockets=[],queue=[],db=new Map(),stats={count:0,bytes:0,max:0}
  const ctx={
    getWebSockets:room=>sockets.filter(s=>!room||s.room===room),
    storage:{kv:{get:k=>structuredClone(db.get(k)),put:(k,v)=>db.set(k,structuredClone(v)),delete:k=>db.delete(k)},setAlarm(){}},
    waitUntil(){}
  }
  const relay=new Lobby(ctx,{DAILY_UNITS:'80000',PAUSED:'0'})
  class WS{
    constructor(url){
      this.readyState=1
      const room=url.slice(-6)
      this.peer={room,last:Date.now(),readyState:1,
        serializeAttachment:v=>this.peer.data=structuredClone(v),
        deserializeAttachment:()=>structuredClone(this.peer.data),
        send:v=>queue.push(()=>this.onmessage?.({data:v})),
        close:code=>{
          this.peer.readyState=this.readyState=3
          queue.push(()=>this.onclose?.({code}))
        }}
      this.peer.serializeAttachment({room,last:Date.now()})
      sockets.push(this.peer)
      queue.push(()=>this.onopen())
    }
    send(v){
      stats.count++;stats.bytes+=Buffer.byteLength(v);stats.max=Math.max(stats.max,Buffer.byteLength(v))
      queue.push(()=>relay.webSocketMessage(this.peer,v))
    }
    close(){queue.push(()=>relay.webSocketClose(this.peer))}
  }
  function flush(){while(queue.length)queue.shift()()}
  return {sockets,stats,relay,WS,flush}
}
