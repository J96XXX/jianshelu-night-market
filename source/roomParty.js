// Public room information only. Never persist chat, socket ids or resume tokens.
export function networkLine(m){
  const n=m.net
  if(!m.online){
    if(n.status!=='reconnecting')return '正在连入中继…'
    return '重连中 · 约剩 '+Math.ceil(n.retryMs/1000)+' 秒'
  }
  if(!m.host&&!n.peers.has(n.owner))return '房主掉线 · 等待返回'
  if(m.frozen)return m.waiting?'正在同步房间…':'画面暂停 · 等待房主数据'
  if(m.returning||m.sim?.result&&m.confirmed!==m.match)return '等待中继确认成绩…'
  if(n.rtt===null)return '已连接'
  return (n.rtt>=250?'延迟较高 · ':'中继 ')+n.rtt+' ms'
}

export function seatName(m,i){
  if(i<0)return '同房玩家'
  if(i>=m.seats.length)return '电脑 '+(i+1)
  return (i===m.me?'我':i===0?'房主':'玩家')+' '+(i+1)
}

export function summary(kind,a){
  const score=a[10]
  if(!score)return ''
  const detail=kind==='bridge'?'拾币 '+a[5]:kind==='cars'?Math.floor(a[1])+' m · ♥ '+a[6]:''
  return (detail?detail+'　':'')+'¥'+score[2]
}

// The old relay already understands chat. Re-announce only our own consent
// on a membership change. Never replay unrelated chat, even after a drop.
export class Runback {
  ready=new Set()
  pending=false
  reset(){
    this.ready.clear()
    this.pending=false
  }
  canInvite(m){
    // A vote sent before the terminal snapshot would arrive as ordinary chat.
    return m?.online && !m.frozen && !m.returning && m.view?.phase==='finished' &&
      (!m.host || m.confirmed===m.match)
  }
  receive(m,id){
    if(m.view?.phase!=='finished'||!m.seats.includes(id)||this.ready.has(id))return false
    this.ready.add(id)
    return true
  }
  refresh(m,event){
    if(event.type==='lobby'||!m.view||m.view.phase!=='finished')this.reset()
    else if((event.type==='join'||event.status==='online')&&this.ready.has(m.net.id))this.pending=true
  }
  repeat(m,text){
    if(!this.pending||!this.canInvite(m)||m.net.cooldown||
      !m.net.peers.size||!this.ready.has(m.net.id))return false
    if(!m.net.chat(text))return false
    this.pending=false
    return true
  }
}

// Smooth only longitudinal motion between snapshots. An 84 ms ceiling limits
// drift to one send interval. Collision, lane, rank and payout use the raw view.
export function leadTime(m){
  const v=m.view,p=m.history
  if(!p||m.frozen||v.phase!=='playing'||p.phase!=='playing'||m.kind==='bomb')return 0
  const span=v.elapsed-p.elapsed
  return span>=20&&span<=200?Math.min(84,m.since):0
}
export function trackZ(m,i,ms){
  const v=m.view,a=v.actors[i],z=a[1]
  if(!ms||a[3]||a[10])return z
  const p=m.history,old=p.actors[i]
  if(a[2]!==old[2]||a[7]>old[7])return z
  const bridge=m.kind==='bridge',limit=bridge?.0025:.0075
  const speed=Math.max(-limit,Math.min(limit,(z-old[1])/(v.elapsed-p.elapsed)))
  return Math.max(-2,Math.min(bridge?24:120,z+ms*speed))
}
