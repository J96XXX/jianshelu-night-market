import { CLOSE, decode, encode, MAX_PLAYERS, RESUME_MS } from '../protocol.js'

const MAX_SEATS = 32
const send = (ws, message) => ws.send(encode(message, 'server'))
const secret = () => crypto.randomUUID().replaceAll('-', '')

function upgrade(client) {
  return new Response(null, { status: 101, webSocket: client })
}

// 浏览器拿不到非 101 握手的 HTTP 状态。显式关闭码让客户端立刻停重试。
function reject(reason) {
  const [client, server] = Object.values(new WebSocketPair())
  server.accept()
  server.close(CLOSE[reason], reason)
  return upgrade(client)
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (request.method !== 'GET' || !/^\/room\/[A-HJ-NP-Z2-9]{6}$/.test(url.pathname))
      return new Response('Not found', { status: 404 })
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
      return new Response('WebSocket required', { status: 426 })
    const origin = request.headers.get('Origin')
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim())
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    if (origin ? !allowed.includes(origin) : !local) return new Response('Forbidden', { status: 403 })
    if (env.PAUSED !== '0') return reject('paused')
    const lobby = env.LOBBY.get(env.LOBBY.idFromName('night-games-v3'))
    try {
      return await lobby.fetch(request)
    } catch (error) {
      console.error('Relay unavailable', error.name)
      return reject('busy')
    }
  }
}

// 小规模共用一个 DO，按房间打 WebSocket 标签，共享每日预算。
// 以 256 单位为一批预扣。休眠/重启时放弃批内余量，绝不重发。
export class DailyBudget {
  constructor(kv, limit) {
    this.kv = kv
    this.limit = Number.isInteger(+limit) ? Math.max(0, Math.min(80000, +limit)) : 0
    this.remaining = 0
  }

  take(now, cost) {
    const day = Math.floor(now / 86400000)
    if (day !== this.day) {
      const old = this.kv.get('budget')
      this.day = day
      this.booked = old?.day === day ? old.booked : 0
      this.stopped = old?.day === day && old.stopped
      this.remaining = 0
    }
    if (this.stopped) return false
    if (this.remaining < cost) {
      const batch = Math.min(256, this.limit - this.booked)
      if (batch + this.remaining < cost) {
        this.stopped = true
        this.kv.put('budget', { day, booked: this.booked, stopped: true })
        console.error('Daily relay budget exhausted (UTC)', new Date(now).toISOString(), this.limit)
        return false
      }
      this.remaining += batch
      this.booked += batch
      this.kv.put('budget', { day, booked: this.booked })
    }
    this.remaining -= cost
    return true
  }
}

export class Lobby {
  constructor(ctx, env) {
    this.ctx = ctx
    this.kv = ctx.storage.kv
    this.budget = new DailyBudget(this.kv, env.DAILY_UNITS)
    this.paused = env.PAUSED !== '0'
    this.held = this.kv.get('held') || []
  }

  sockets(room) {
    return this.ctx.getWebSockets(room).filter(ws => !ws.deserializeAttachment().done)
  }

  broadcast(room, except, message) {
    const packet = encode(message, 'server')
    for (const ws of this.sockets(room)) {
      const peer = ws.deserializeAttachment()
      if (peer.id && peer.id !== except && ws.readyState === 1) {
        try { ws.send(packet) } catch { this.disconnect(ws,true,1011,'error') }
      }
    }
  }

  dissolve(room) {
    this.held = this.held.filter(h => h.room !== room)
    this.kv.put('held', this.held)
    for (const s of this.sockets(room)) {
      if (!s.deserializeAttachment().id) continue
      s.serializeAttachment({ done: true })
      s.close(CLOSE.dissolved, 'dissolved')
    }
  }

  prune(now) {
    for (const h of this.held) if (h.until <= now && h.host === h.id) this.dissolve(h.room)
    const live = this.held.filter(h => h.until > now)
    if (live.length !== this.held.length) {
      this.held = live
      this.kv.put('held', live)
    }
  }

  allowed(now, cost) {
    if (!this.paused && this.budget.take(now, cost)) return true
    const reason = this.paused ? 'paused' : 'quota'
    if (this.held.length) {
      this.held = []
      this.kv.delete('held')
    }
    for (const ws of this.sockets()) {
      ws.serializeAttachment({ done: true })
      ws.close(CLOSE[reason], reason)
    }
    return false
  }

  schedule() {
    if (this.scheduled) return
    this.scheduled = true
    this.ctx.waitUntil(this.ctx.storage.setAlarm(Date.now() + 10000))
  }

  alarm() {
    this.scheduled = false
    const now = Date.now()
    this.prune(now)
    if (!this.allowed(now, 1)) return
    for (const ws of this.sockets()) {
      const a = ws.deserializeAttachment()
      if (now - a.last > (a.id ? 25000 : 5000)) this.disconnect(ws, true, 1011, 'timeout')
    }
    if (this.sockets().length || this.held.length) this.schedule()
  }

  fetch(request) {
    const now = Date.now()
    if (!this.allowed(now, 8)) return reject(this.paused ? 'paused' : 'quota')
    const room = new URL(request.url).pathname.slice(-6)
    if (this.sockets().length >= MAX_SEATS + 8 || this.sockets(room).length >= MAX_PLAYERS + 4)
      return reject('busy')
    const [client, server] = Object.values(new WebSocketPair())
    this.ctx.acceptWebSocket(server, [room])
    server.serializeAttachment({ room, last: now })
    this.schedule()
    return upgrade(client)
  }

  hello(ws, room, msg, now) {
    this.prune(now)
    const peers = this.sockets(room).map(s => [s, s.deserializeAttachment()]).filter(([, a]) => a.id)
    const held = this.held.filter(h => h.room === room)
    const count = peers.length + held.length
    const fail = reason => this.disconnect(ws, false, CLOSE[reason], reason)
    let token, id, host, locked, n, final
    if (msg.mode === 'resume') {
      const live = peers.find(([, a]) => a.token === msg.token)
      const slot = held.find(h => h.token === msg.token)
      if (!slot && !live) return fail('expired')
      token = msg.token
      const old = slot || live[1]
      id = old.id
      host = old.host
      locked = old.locked
      n = old.n
      final = old.final
      if (live) this.disconnect(live[0], false, CLOSE.replaced, 'replaced')
      if (slot) {
        this.held = this.held.filter(h => h !== slot)
        this.kv.put('held', this.held)
      }
    } else {
      if (msg.mode === 'create' && count) return fail('taken')
      if (msg.mode === 'join' && !count) return fail('missing')
      const master = peers.find(([,a]) => a.id === a.host)?.[1]
      if (msg.mode === 'join' && !master) return fail('missing')
      if (master?.locked) return fail('playing')
      host = master?.id
      if (count >= MAX_PLAYERS) return fail('full')
      const occupied = this.sockets().filter(s => s.deserializeAttachment().id).length
      if (occupied + this.held.length >= MAX_SEATS) return fail('busy')
      token = secret()
      id = secret().slice(0, 16)
    }
    const others = peers.map(([, a]) => a).filter(a => a.id !== id)
    host ||= id
    ws.serializeAttachment({ room, id, token, host, locked, n, final, last: now, credits: 8 })
    send(ws, { type: 'welcome', id, token, host, peers: others.map(a => a.id) })
    // Replay only the last result to its original, authenticated seat.
    // No history, input or social messages are kept for the room.
    if (msg.mode === 'resume' && id !== host) {
      const result = (others.find(a => a.id === host) || held.find(a => a.id === host))?.final
      if (result?.seats.includes(id)) send(ws,result)
    }
    this.broadcast(room, id, { type: 'join', id })
  }

  webSocketMessage(ws, data) {
    const now = Date.now()
    const a = ws.deserializeAttachment()
    if (a.done || !this.allowed(now, 1)) return
    const msg = typeof data === 'string' && data.length <= 2000 && decode(data)
    const fail = reason => this.disconnect(ws, false, CLOSE[reason], reason)
    if (!msg || (msg.type === 'state' && data.length > 1400) || (!a.id) !== (msg.type === 'hello')) return fail('invalid')
    if (msg.type === 'hello') return this.hello(ws, a.room, msg, now)
    if (msg.type === 'bye') return this.disconnect(ws, false, 1000, 'bye')

    // 允许少量网络抖动。聊天与表情另设共享冷却。
    a.credits = Math.min(8, a.credits + Math.max(0, now - a.last) * 0.018) - 1
    if (a.credits < 0) return fail('rate')
    a.last = now
    const packet = { ...msg, id: a.id }
    if (msg.type === 'ping') {
      send(ws, { type: 'pong' })
    } else if (msg.type === 'input' || msg.type === 'state') {
      const authoritative = msg.type === 'state'
      if (authoritative !== (a.id === a.host) || msg.n <= (a.n ?? -1) ||
          (authoritative && msg.seats[0] !== a.id)) return fail('invalid')
      a.n = msg.n
      if (authoritative) {
        a.locked = !!msg.view
        if (msg.view?.phase === 'finished') a.final = packet
      }
    } else {
      if (now < a.socialAt) return fail('rate')
      a.socialAt = now + 700
    }
    ws.serializeAttachment(a)
    if (msg.type === 'input') {
      const master = this.sockets(a.room).find(s => s.deserializeAttachment().id === a.host)
      if (master?.readyState === 1) send(master, packet)
    } else if (msg.type !== 'ping') {
      this.broadcast(a.room, a.id, packet)
      if (msg.type === 'state' && msg.view?.phase === 'finished')
        send(ws,{type:'settled', match:msg.match})
    }
  }

  disconnect(ws, reserve, code, reason) {
    const a = ws.deserializeAttachment()
    if (a.done) return
    ws.serializeAttachment({ done: true })
    if (a.id) {
      if (reserve) {
        this.held.push({ room: a.room, id: a.id, token: a.token, host: a.host, locked: a.locked, n: a.n, final:a.final, until: Date.now() + RESUME_MS })
        this.kv.put('held', this.held)
        this.schedule()
      }
      if (a.id === a.host && !reserve && code !== CLOSE.replaced) this.dissolve(a.room)
      else this.broadcast(a.room, a.id, { type: 'leave', id: a.id })
    }
    ws.close(code, reason)
  }

  webSocketClose(ws) { this.disconnect(ws, true, 1000, 'closed') }
  webSocketError(ws) { this.disconnect(ws, true, 1011, 'error') }
}
