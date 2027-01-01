import { RoomClient } from './client-net.js'
import { createGame, advance, substitute, GAMES, STEP } from './minigames.js'
import { parts } from './inventory.js'

export const DEFAULT_RELAY = 'wss://minigames-relay.prong-jackrabbit.workers.dev'
export const INTERVAL = 84
const round = v => Math.round((v || 0) * 100) / 100 || 0
const neutral = () => ({ x:0, z:0, edge:0, push:false })

// Only public state crosses the wire. Positions are rounded to centimetres.
// Actor columns: x,z,bot,out,place,coins,hp,shield,push cooldown,action,score.
export function project(s) {
  return {
    phase:s.phase, elapsed:s.elapsed, wait:s.wait, round:s.round||0, fuse:s.fuse||0,
    holder:(s.holder??-1)+1, taken:s.coins?.reduce((mask,c,i)=>mask | (+c.taken<<i),0)||0,
    waves:s.waves?.map(w=>[w.id,round(w.z),w.lanes.reduce((m,x)=>m|(1<<(x+1)),0)])||[],
    actors:s.actors.map(a=>[round(a.x),round(a.z),!!a.ai,a.out,a.place||0,a.coins||0,
      a.hearts||0,a.shield||0,a.cooldown||0,
      a.out?'fall':a.until>s.elapsed?a.action:a.moving?'run':'idle',
      a.result?[a.result.reason,a.result.rank||0,a.result.coins]:null])
  }
}

export function award(state, result) {
  const value = result[2]
  if (!value) return '本局无奖励'
  const item = state.pack.add(parts)
  const money = value + (item ? 0 : parts.cost)
  state.money += money
  const saved = state.pack.save()
  return '奖金 +¥'+money+(item?'　保养零件 ×1 已入包':'　背包已满，零件已折现')+(saved?'':'　仅本次有效')
}

// One Match per room. Only the owner (or a solo player) holds a simulation.
// seq numbers survive reconnect. Seat indices remain stable until the lobby.
export class Match {
  constructor({kind='bomb', onChange=()=>{}, onSocial=()=>{}, onResult=()=>{}, ...options}={}) {
    Object.assign(this,{kind,onChange,onSocial,onResult})
    this.net=new RoomClient({...options,onStatus:e=>this.status(e),onEvent:e=>this.receive(e)})
    this.seats=[]
    this.n=this.match=this.paid=this.time=0
    this.last=-1
    this.sent=-Infinity
    this.confirmed=0
    this.returning=false
    this.since=0
    this.controls=[]
    this.view=this.sim=null
    this.reset()
  }
  get host(){return this.solo || !!this.net.id && this.net.id===this.net.owner}
  get me(){return this.solo ? 0 : this.seats.indexOf(this.net.id)}
  get online(){return this.net.status==='online'}
  get frozen(){
    if(this.solo)return false
    if(!this.online)return true
    if(this.host)return false
    // Active games stream at ~12 Hz. Quiet lobbies and results heartbeat every 2.5 s.
    return this.waiting || !this.net.peers.has(this.net.owner) ||
      this.since>(this.view && this.view.phase!=='finished'?1500:6500)
  }
  get present(){
    return this.online && this.seats.filter(id=>id===this.net.id||this.net.peers.has(id)).length===this.seats.length
  }
  push(){
    if(!this.local.push)this.pushZ=this.local.z
    this.local.push=true
  }
  releaseLocal(){
    this.pushZ=this.blockedAt=null
    this.local=neutral()
    const s=this.sim
    if(!s||s.result)return
    s.pending[0]={}
    if(s.holder===0){s.queued=0;s.skip=false}
  }
  reset(){
    this.releaseLocal()
    this.prev=''
    this.controls=[]
    const s=this.sim
    if(s&&!s.result){
      s.pending=[]
      if(s.kind==='bomb'){s.queued=0;s.skip=false}
    }
  }
  visibilityChanged(){
    // A guest's RAF can stop before the next neutral sample. Send a
    // single release only if a direction was actually sent to this host.
    if(!this.host&&!this.frozen&&this.view&&this.view.phase!=='finished'&&this.prev&&this.prev!=='0,0'){
      if(this.net.sendGame({type:'input',n:++this.n,match:this.match,...neutral()}))this.sent=this.time
    }
    // RAF stops in the background while WebSocket events can still arrive.
    // Drop those controls on both edges of a tab switch.
    this.reset()
    this.history=null
    if(this.host)this.dirty=true
  }
  status(e){
    this.reset()
    // Reconnect is a transport event. A guest can only resume controls after a
    // fresh snapshot from this host, even if the welcome contains the same ids.
    this.waiting=!this.host
    this.history=null
    if(this.online){
      this.since=0
      this.sent=-Infinity
      if(this.host) this.sync()
    }
    this.onChange(e)
  }
  sync(){
    if(!this.sim){
      const ids=[this.net.id,...this.net.peers]
      this.seats=[...this.seats.filter(id=>ids.includes(id)),...ids.filter(id=>!this.seats.includes(id))]
    }else if(!this.sim.result)this.seats.forEach((id,i)=>{
      if(i>0 && !!this.sim.actors[i].ai===this.net.peers.has(id)){
        substitute(this.sim,i,!this.net.peers.has(id))
        this.controls[i]=null
      }
    })
    this.dirty=true
  }
  receive(e){
    if(e.type==='settled'){
      if(!this.host||e.match!==this.match||!this.sim?.result)return
      this.confirmed=e.match
      if(this.returning)this.lobby()
      else this.onChange({type:'settled'})
    }else if(e.type==='join'||e.type==='leave'){
      if(this.host) this.sync()
      if(e.id===this.net.owner){
        this.waiting=true
        this.since=0
        this.reset()
      }
      this.onChange(e)
    }else if(e.type==='input'){
      const i=this.seats.indexOf(e.id)
      if(!this.host||!this.sim||this.sim.result||i<1||e.match!==this.match||!this.net.peers.has(e.id)) return
      const old=this.controls[i]
      if(old&&e.n<=old.n) return
      // A newer direction must not revive a tap which expired before
      // a simulation step consumed it. Preserve same-step edge merging.
      const live=old&&this.time-old.at<=650?old:null
      this.controls[i]={...e,edge:e.edge||live?.edge||0,push:e.push||!!live?.push,
        guard:live?.push?live.guard:e.z<0,at:this.time}
    }else if(e.type==='state'){
      if(this.host||e.id!==this.net.owner||e.n<=this.last||e.match<this.match) return
      if(!e.seats.includes(this.net.id)){
        if(e.view){this.onChange({reason:'playing'});this.net.leave()}
        return
      }
      this.last=e.n
      const stale=this.frozen
      this.waiting=false
      this.since=0
      const change=stale||this.match!==e.match||!!this.view!==!!e.view||this.kind!==e.kind||this.seats.join()!==e.seats.join()
      if(change) this.reset()
      this.history=change?null:this.view
      this.match=e.match
      this.kind=e.kind
      this.seats=e.seats
      this.view=e.view
      if(change) this.onChange(e)
      this.checkResult()
    }else if(e.type==='chat'||e.type==='emote') this.onSocial(e)
  }
  choose(kind){
    if(!GAMES.includes(kind)||this.sim||!this.host) return
    this.kind=kind
    this.dirty=true
  }
  start(seed=crypto.getRandomValues(new Uint32Array(1))[0],solo=false){
    if(this.sim||!GAMES.includes(this.kind)) return false
    if(solo){
      if(this.net.status!=='offline')return false
      this.solo=true
      this.seats=['local']
    }else if(!this.host||!this.online||this.seats.length<2) return false
    this.reset()
    this.match++
    this.sent=-Infinity
    this.sim=createGame(this.kind,{humans:this.seats.length,seed})
    this.view=project(this.sim)
    this.dirty=true
    this.onChange({type:'start'})
    return true
  }
  // Reuse the same seats. Never skip a pending final snapshot or consent
  // checks after somebody has left. There is no new relay packet type.
  canReplay(ready){
    return !this.solo&&this.host&&this.online&&!this.returning&&!!this.sim?.result&&
      this.confirmed===this.match&&this.seats.length>1&&this.seats.length===1+this.net.peers.size&&
      this.seats.every(id=>ready.has(id)&&(id===this.net.id||this.net.peers.has(id)))
  }
  replay(ready){
    if(!this.canReplay(ready))return false
    this.sim=this.view=null
    return this.start()
  }
  lobby(){
    if(!this.host||!this.sim?.result)return
    // Never replace a terminal snapshot with a lobby frame before the
    // relay has broadcast it, including when send() was backpressured.
    if(!this.solo&&this.confirmed!==this.match){
      this.returning=true
      return
    }
    this.returning=false
    this.sim=this.view=null
    this.reset()
    if(!this.solo)this.sync()
    this.onChange({type:'lobby'})
  }
  checkResult(){
    if(this.view?.phase!=='finished'||this.paid>=this.match) return
    this.paid=this.match
    const result=this.view.actors[this.me]?.[10]
    if(result) this.onResult(result)
    this.onChange({type:'result'})
  }
  tick(ms){
    this.time+=ms
    const playing=!this.frozen
    this.since+=ms
    if(this.frozen){
      if(playing)this.reset()
      // A background host may still be in the room. Its heartbeat is handled
      // by the relay, independently of animation frames.
      if(this.online&&!this.net.peers.has(this.net.owner)&&this.since>38500){this.onChange({reason:'dissolved'});this.net.leave()}
      return
    }
    const due=this.time-this.sent>=INTERVAL
    if(!this.host){
      if(!this.view||this.view.phase==='finished'||!due)return
      const c=this.local
      // Continuous directions are resampled. A blocked tap must not fire
      // much later in a different lane or on somebody else's bomb.
      if(this.blockedAt!==null&&this.time-this.blockedAt>=250){
        c.edge=0;c.push=false
        this.pushZ=this.blockedAt=null
      }
      const z=this.kind==='bridge'&&c.push?(this.pushZ??c.z):c.z
      const key=c.x+','+z
      if(!c.edge&&!c.push&&key===this.prev&&(!(c.x||c.z)||this.time-this.sent<250))return
      if(this.net.sendGame({type:'input',n:++this.n,match:this.match,...c,z})){
        this.pushZ=null
        this.prev=key
        this.blockedAt=null
        c.edge=0;c.push=false
        this.sent=this.time
      }else if((c.edge||c.push)&&this.blockedAt===null)this.blockedAt=this.time
      return
    }
    if(this.sim&&!this.sim.result){
      this.controls[0]=this.local
      const inputs=this.seats.map((_,i)=>{
        const c=this.controls[i]
        if(!c)return {}
        if(i&&this.time-c.at>650){
          if(c.edge||c.push||this.sim.pending[i]?.push||this.sim.pending[i]?.lane||this.sim.pending[i]?.pass){
            c.edge=0;c.push=false
            this.sim.pending[i]={}
          }
          return {}
        }
        const input={x:c.x,z:c.z,pass:c.edge,lane:c.edge,push:c.push}
        if(c.push&&this.kind==='bridge')input.guard=i?c.guard:(this.pushZ??c.z)<0
        if(!i)this.pushZ=null
        c.edge=0;c.push=false
        return input
      })
      const stepped=this.sim.carry+ms>=STEP
      advance(this.sim,inputs,Math.min(ms,200))
      if(stepped){
        this.view=project(this.sim)
        this.dirty=true
        this.checkResult()
      }
    }
    const unconfirmed=this.sim?.result&&this.confirmed!==this.match
    if(!this.solo&&(due||unconfirmed&&this.dirty)&&(this.dirty||this.time-this.sent>=(unconfirmed?500:2500))){
      if(this.net.sendGame({type:'state',n:++this.n,match:this.match,kind:this.kind,seats:this.seats,view:this.view})){
        this.dirty=false
        this.sent=this.time
      }
    }
  }
  close(){this.net.leave()}
}
