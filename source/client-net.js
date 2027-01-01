import { CLOSE, RESUME_MS, decode, encode, normalizeRoom, roomCode } from './protocol.js'
export { CLOSE, decode, encode, normalizeRoom, roomCode } from './protocol.js'

const clock = () => performance.now()

export class RoomClient {
  status = 'offline'
  room = null
  id = null
  peers = new Set()
  #token = null
  #socket = null
  #timer
  #mode
  #attempts = 0
  #deadline = 0
  #socialAt = 0
  #pingAt = 0
  #pongAt = 0
  #probes = []
  #pendingChat = false
  #congested = 0
  rtt = null
  get retryMs() { return Math.max(0, this.#deadline - this.now()) }
  get awaitingChat() { return this.#pendingChat }
  get cooldown() { return Math.max(this.#pendingChat ? 1 : 0, this.#socialAt - this.now()) }

  constructor({ endpoint, onStatus = () => {}, onEvent = () => {},
    WebSocketImpl = globalThis.WebSocket, now = clock, timers = globalThis } = {}) {
    if (endpoint) {
      const url = new URL(endpoint)
      const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
      if (url.protocol !== 'wss:' && !(local && url.protocol === 'ws:')) throw new TypeError('wss endpoint')
      if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new TypeError('relay origin')
      this.endpoint = url.origin
    }
    Object.assign(this, { onStatus, onEvent, WebSocketImpl, now, timers })
  }

  host(code = roomCode()) { return this.#start('create', normalizeRoom(code)) }
  join(code) { return this.#start('join', normalizeRoom(code)) }

  #start(mode, code) {
    this.leave()
    this.room = code
    this.#mode = mode
    this.#connect()
    return code
  }

  #status(status, reason) {
    this.status = status
    this.onStatus({ status, reason, room: this.room, id: this.id })
  }

  #connect() {
    if (!this.endpoint) return this.#stop('unconfigured')
    if (!this.WebSocketImpl) return this.#stop('unsupported')
    if (this.#deadline && this.now() >= this.#deadline) return this.#stop('disconnected')
    this.#status(this.#attempts ? 'reconnecting' : 'connecting', this.#mode)
    if (this.status === 'offline') return
    let ws
    try {
      ws = new this.WebSocketImpl(this.endpoint + '/room/' + this.room)
    } catch {
      return this.#stop('unavailable')
    }
    this.#socket = ws
    ws.onopen = () => {
      if (ws !== this.#socket) return
      this.#send(this.#token ? { type: 'hello', mode: 'resume', token: this.#token }
        : { type: 'hello', mode: this.#mode })
    }
    ws.onmessage = event => {
      if (ws !== this.#socket) return
      const m = decode(event.data, 'server')
      if (!m) return this.#stop('invalid')
      if (this.status !== 'online') {
        if (m.type !== 'welcome') return this.#stop('invalid')
        this.timers.clearTimeout(this.#timer)
        this.#token = m.token
        this.id = m.id
        this.owner = m.host
        this.#attempts = this.#deadline = 0
        this.#socialAt = 0
        this.#pongAt = this.now()
        this.#pingAt = this.#pongAt - 7000
        for (const id of m.peers) this.peers.add(id)
        this.#status('online', 'welcome')
        this.#pump(ws)
      } else if (m.type === 'pong') {
        this.#pongAt = this.now()
        const probe = this.#probes.shift()
        if (probe) this.rtt = Math.max(0, Math.round(this.#pongAt - probe.at))
        if (probe?.afterChat) {
          this.#pendingChat = false
          this.#socialAt = Math.max(this.#socialAt, this.#pongAt + 700)
        }
      } else if (m.type !== 'welcome') {
        if (m.type === 'join') this.peers.add(m.id)
        if (m.type === 'leave') this.peers.delete(m.id)
        this.onEvent(m)
      }
    }
    ws.onerror = () => {} // 浏览器随后发送 close，统一在此后处理重试。
    ws.onclose = ({ code }) => {
      if (ws !== this.#socket) return
      const reason = Object.keys(CLOSE).find(k => CLOSE[k] === code)
      if (reason || code === 1000 || code === 1008) this.#stop(reason || 'closed')
      else this.#retry()
    }
    const limit = this.#deadline ? Math.min(this.retryMs, 5000) : 5000
    this.#timer = this.timers.setTimeout(() => {
      if (this.#socket === ws && this.status !== 'online') this.#retry()
    }, limit)
  }

  #pump(ws) {
    if (ws !== this.#socket) return
    const now = this.now()
    // A blocked send queue must not replay seconds of movement when it drains.
    this.#congested = ws.bufferedAmount > 16384 ? this.#congested + 1 : 0
    if (this.#congested >= 3 || now - this.#pongAt > 20000) return this.#retry()
    if (now - this.#pingAt >= 8000 || (this.#pendingChat && !this.#probes.some(p=>p.afterChat))) this.#ping(now)
    this.#timer = this.timers.setTimeout(() => this.#pump(ws), 1000)
  }

  #send(msg) {
    const ws = this.#socket
    if (ws?.readyState !== 1 || ws.bufferedAmount > 16384) return false
    try {
      ws.send(encode(msg))
      return true
    } catch {
      return false
    }
  }

  // Ping after social sends on the same ordered socket. Its pong guarantees
  // the relay has started its 700 ms cooldown, even after a delayed uplink.
  // Keep heartbeat replies separate so an older ping cannot unlock a send.
  #ping(now) {
    if (!this.#send({ type: 'ping' })) return
    this.#pingAt = now
    this.#probes.push({ at:now, afterChat:this.#pendingChat && !this.#probes.some(p=>p.afterChat) })
  }

  #social(message) {
    const now = this.now()
    if (this.status !== 'online' || this.#pendingChat || now < this.#socialAt || !this.#send(message)) return false
    this.#socialAt = now + 900
    this.#pendingChat = true
    this.#ping(now)
    return true
  }

  sendGame(message) {
    return this.status === 'online' && ['input','state'].includes(message.type) && this.#send(message)
  }

  chat(text) { return this.#social({ type: 'chat', text }) }
  emote(name) { return this.#social({ type: 'emote', name }) }

  #drop() {
    this.timers.clearTimeout(this.#timer)
    const ws = this.#socket
    this.#socket = null
    this.peers.clear()
    this.#congested = 0
    this.#probes.length = 0
    this.#pendingChat = false
    this.rtt = null
    if (ws && ws.readyState < 2) ws.close()
  }

  #retry() {
    this.#drop()
    const now = this.now()
    if (!this.#deadline) this.#deadline = now + RESUME_MS
    const left = this.#deadline - now
    if (left <= 500 || this.#attempts >= 10) return this.#stop('disconnected')
    const wait = Math.min(5000, 500 * 2 ** this.#attempts++, left - 500)
    this.#timer = this.timers.setTimeout(() => this.#connect(), wait)
    this.#status('reconnecting', 'network')
  }

  #stop(reason) {
    this.#drop()
    this.owner = this.#token = this.id = null
    this.#attempts = this.#deadline = 0
    this.#status('offline', reason)
  }

  leave() {
    if (this.status === 'online') this.#send({ type: 'bye' })
    if (this.status !== 'offline') this.#stop('left')
    this.room = null
  }
}
