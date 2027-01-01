// Worker 与浏览器共用白名单。拒绝多余字段，尤其是客户端声明的身份、分数和奖励。
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const ID = /^[a-f0-9]{16}$/
const TOKEN = /^[a-f0-9]{32}$/
const ACTIONS = ['idle', 'walk', 'run', 'jump', 'wave', 'pass', 'push', 'dodge', 'fall']
const SCENES = [ 'bomb', 'bridge', 'cars']
const EMOTES = ['hi', 'cheer', 'laugh', 'wow', 'sad', 'gg']
const bytes = new TextEncoder()
export const MAX_PACKET = 2048
export const MAX_PLAYERS = 4
export const RESUME_MS = 30000
export const CLOSE = Object.freeze({
  invalid: 4000, missing: 4001, full: 4002, taken: 4003, expired: 4004,
  rate: 4005, replaced: 4006, paused: 4007, quota: 4008, busy: 4009, dissolved: 4010, playing: 4011
})

export function roomCode() {
  const random = crypto.getRandomValues(new Uint8Array(6))
  return Array.from(random, n => ALPHABET[n & 31]).join('')
}

export function normalizeRoom(code) {
  if (typeof code !== 'string') throw new TypeError('room')
  const room = code.trim().toUpperCase()
  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(room)) throw new TypeError('room')
  return room
}

const matches = (value, re) => typeof value === 'string' && re.test(value)
const coord = n => Number.isFinite(n) && n >= -8 && n <= 150
const seq = n => Number.isSafeInteger(n) && n >= 0
const dir = n => n === 0 || n === 1 || n === -1
const uint = (x, max) => seq(x) && x <= max
const reasons = {bomb:['last','exploded'],bridge:['water','crossed','timeout'],cars:['crash','summit']}
function validView({ kind, seats, view: v }) {
  if (!v || Object.keys(v).length !== 9 || v.actors?.[0]?.[2] !== false ||
      (kind !== 'bomb' && (v.holder || v.round || v.fuse)) ||
      (kind !== 'cars' && v.waves?.length) || (kind !== 'bridge' && v.taken) ||
      !['countdown','playing','intermission','finished'].includes(v.phase) ||
      !uint(v.elapsed,60000) || !uint(v.wait,3000) || !uint(v.round,5) ||
      !uint(v.fuse,6000) || !uint(v.holder,6) || !uint(v.taken,255) ||
      !Array.isArray(v.waves) || v.waves.length > 6 ||
      !v.waves.every(w => Array.isArray(w) && w.length === 3 && seq(w[0]) && coord(w[1]) && uint(w[2],6) && w[2] !== 0) ||
      !Array.isArray(v.actors) || v.actors.length !== (kind === 'bomb' ? 6 : 4)) return false
  return v.actors.every((a,i) => Array.isArray(a) && a.length === 11 && coord(a[0]) && Math.abs(a[0]) <= 2 && coord(a[1]) &&
      typeof a[2] === 'boolean' && typeof a[3] === 'boolean' && uint(a[4],6) &&
      uint(a[5],8) && uint(a[6],3) && uint(a[7],1000) && uint(a[8],1400) &&
      ACTIONS.includes(a[9]) && (a[10] === null ? v.phase !== 'finished' || i >= seats.length || a[2] :
        Array.isArray(a[10]) && a[10].length === 3 && reasons[kind].includes(a[10][0]) &&
        uint(a[10][1],6) && uint(a[10][2],24)))
}
function valid(m, side) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return false
  const count = Object.keys(m).length
  const server = side === 'server'
  if (!server && side !== 'client') return false
  const id = matches(m.id, ID)
  if (!server) {
    if (m.type === 'hello') return m.mode === 'resume'
      ? count === 3 && matches(m.token, TOKEN)
      : count === 2 && ['create', 'join'].includes(m.mode)
    if (m.type === 'ping' || m.type === 'bye') return count === 1
  } else {
    if (m.type === 'pong') return count === 1
    if (m.type === 'settled') return count === 2 && seq(m.match)
    if (!id) return false
    if (m.type === 'join' || m.type === 'leave') return count === 2
    if (m.type === 'welcome') return count === 5 && matches(m.host, ID) && matches(m.token, TOKEN)
      && Array.isArray(m.peers) && m.peers.length < MAX_PLAYERS
      && m.peers.every(p => matches(p, ID) && p !== m.id)
      && new Set(m.peers).size === m.peers.length
  }
  const fields = count - Number(server)
  switch (m.type) {
    case 'input':
      return fields === 7 && seq(m.n) && seq(m.match) && dir(m.x) && dir(m.z)
        && dir(m.edge) && typeof m.push === 'boolean'
    case 'state':
      return fields === 6 && seq(m.n) && seq(m.match) && SCENES.includes(m.kind)
        && Array.isArray(m.seats) && m.seats.length >= 1 && m.seats.length <= MAX_PLAYERS
        && new Set(m.seats).size === m.seats.length && m.seats.every(x => matches(x, ID))
        && (!server || m.id === m.seats[0]) && (m.view === null || validView(m))
    case 'chat':
      return fields === 2 && typeof m.text === 'string' && !!m.text.trim()
        && [...m.text].length <= 80 && !/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(m.text)
    case 'emote':
      return fields === 2 && EMOTES.includes(m.name)
    default:
      return false
  }
}

// side 表示发送方。网络输入无效时返回 null，本机组包无效时抛错。
export function decode(text, side = 'client') {
  if (typeof text !== 'string' || text.length > MAX_PACKET || bytes.encode(text).length > MAX_PACKET) return null
  try {
    const msg = JSON.parse(text)
    return valid(msg, side) ? msg : null
  } catch {
    return null
  }
}

export function encode(msg, side = 'client') {
  if (!valid(msg, side)) throw new TypeError('packet')
  const text = JSON.stringify(msg)
  if (bytes.encode(text).length > MAX_PACKET) throw new RangeError('packet')
  return text
}
