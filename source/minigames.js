// 一切时间以毫秒计。状态可 JSON 存档，渲染层只读，座号由房主在开局时冻结。inputs[座号] 为该真人的控制。
export const STEP = 20
export const GAMES = Object.freeze(['bomb', 'bridge', 'cars'])
const NPCS = ['quick', 'greedy', 'trickster', 'careful', 'quick']
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
const axis = x => Number.isFinite(x) ? clamp(x, -1, 1) : 0

function random(s) {
  s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0
  return s.seed / 4294967296
}

function emit(s, type, fields = {}) {
  s.events.push({ type, ...fields })
}

export function createGame(kind, { seed = 1, humans = 1 } = {}) {
  if (!Number.isInteger(humans) || humans < 1 || humans > 4 || !GAMES.includes(kind) || !Number.isInteger(seed)) throw new TypeError('kind / seed')
  const count = { bomb: 6, bridge: 4, cars: 4 }[kind]
  const actors = Array.from({ length: count }, (_, id) => ({
    id, ai: id < humans ? null : NPCS[id - 1], out: false
  }))
  const s = {
    kind, humans, seed: seed >>> 0, actors, phase: 'countdown', wait: 3000,
    elapsed: 0, carry: 0, pending: [], result: null, events: []
  }
  if (kind === 'bomb') Object.assign(s, { round: 0, holder: null, fuse: 0 })
  if (kind === 'bridge') {
    Object.assign(s, { length: 24, halfWidth: 1, limit: 30000, finished: 0 })
    s.coins = Array.from({ length: 8 }, (_, i) => ({
      x: i % 2 ? -0.72 : 0.72, z: 2 + i * 3, taken: false
    }))
    actors.forEach((a, i) => Object.assign(a, {
      x: humans > 2 ? [-.25, .25, -.75, .75][i] : [-.36, .36, -.46, .46][i],
      z: humans > 2 || i < 2 ? 0 : -1.85, vx: 0, coins: 0,
      cooldown: i < humans ? 800 : 800 + i * 200, stunned: 0, place: 0
    }))
  }
  if (kind === 'cars') {
    Object.assign(s, { length: 120, finished: 0, waves: [], nextWave: 0, waveId: 0 })
    actors.forEach((a, i) => Object.assign(a, {
      x: [0, -1, 1, 0][i], lane: [0, -1, 1, 0][i], z: 0, place: 0,
      hearts: 3, shield: 0, dodged: 0, decided: 0
    }))
  }
  return s
}

// A player can be out while other humans are still playing.
function score(a, reason, rank, coins) {
  a.result = { reason, rank, coins }
}
function finish(s) {
  // A temporarily disconnected human still owns their seat and result.
  if (s.actors.some(a => a.id < s.humans && !a.result)) return
  s.phase = 'finished'
  s.carry = 0
  s.result = s.actors.slice(0, s.humans).map(a => a.result || null)
  emit(s, 'settle')
}

function receive(s, a) {
  s.holder = a.id
  s.held = 0
  s.queued = 0
  s.skip = false
  if (a.ai) {
    const base = { quick: 300, greedy: 860, trickster: 520, careful: 400 }[a.ai]
    s.passAt = base + Math.floor(random(s) * 12) * STEP
    if (a.ai === 'careful' && s.fuse < 1000) s.passAt = 300
    s.passDir = a.ai === 'trickster' ? -s.direction : random(s) < 0.2 ? -1 : 1
  }
  emit(s, 'receive', { id: a.id })
}

function newRound(s) {
  const alive = s.actors.filter(a => !a.out)
  s.round++
  s.direction = 1
  s.fuse = 3200 + Math.floor(random(s) * 121) * STEP
  receive(s, alive[Math.floor(random(s) * alive.length)])
}

function bomb(s, input) {
  const a = s.actors[s.holder]
  s.fuse -= STEP
  s.held += STEP
  if (s.fuse === 0) {
    a.out = true
    s.holder = null
    emit(s, 'explode', { id: a.id })
    const left = s.actors.filter(p => !p.out).length
    score(a, 'exploded', left + 1, 2 * (s.round - 1))
    if (left === 1) score(s.actors.find(p => !p.out), 'last', 1, 16)
    s.phase = 'intermission'
    s.wait = 1000
    return
  }
  const command = input[a.id]
  if (command?.pass) s.queued = command.pass
  // One high throw per seat, buffered on the same 300 ms catch as a pass.
  if (!a.ai && command?.push && !a.cooldown && s.actors.filter(p=>!p.out).length >= 3) {
    s.skip = true
    s.queued = command.pass || Math.sign(axis(command.x)) || s.queued || 1
  }
  const dir = a.ai ? (s.held >= s.passAt ? s.passDir : 0) : s.queued
  if (s.held < 300 || (dir !== 1 && dir !== -1)) return
  s.direction = dir
  let i = a.id
  const next = () => {
    do { i = (i + dir + s.actors.length) % s.actors.length } while (s.actors[i].out)
  }
  next()
  if (s.skip) {
    a.cooldown=1
    const over=i
    next()
    emit(s,'skip',{from:a.id,over,to:i})
  }
  a.action = 'pass'
  a.until = s.elapsed + 340
  receive(s, s.actors[i])
}

// 栈桥。先按同一时刻的位置收集推人意图，再统一结算冲量。
// Finishers in the same simulation step share the same place.
function cross(s,a) {
  if (s.lastCross !== s.elapsed) {
    s.lastCross = s.elapsed
    s.place = s.finished + 1
  }
  s.finished++
  a.place = s.place
}
// Scene units in metres. Keep contact tests in the same space as the meshes.
export const BRIDGE_SCALE = 1.78
export const LANE_WIDTH = 2.52
export const CAR_REACH = 1.82
export const runnerX = (lane,id) => lane * LANE_WIDTH + [-.28,-.84,.84,.28][id]
const racing = a => !a.out && !a.place
function bridgeAI(s, a, active) {
  const greedy = a.ai === 'greedy'
  const bully = a.ai === 'trickster'
  const coin = s.coins.find(c => !c.taken && c.z > a.z - 0.1)
  const target = active.find(b => b !== a && Math.abs(b.z - a.z) < 1.1)
  const aim = greedy && coin ? coin.x : bully && target ? target.x * 0.65 : 0
  return {
    x: clamp((aim - a.x) * 5, -1, 1),
    z: a.ai === 'quick' ? 0.92 : 0.8,
    push: !!target && (bully || (!greedy && Math.abs(target.x) > 0.26))
  }
}

// Project the four body discs apart without allowing a passive contact to
// throw anyone off the plank. A deliberate push still carries momentum.
function separate(active) {
  for (let iter = 0; iter < 6; iter++) {
    let moved = false
    for (let i = 0; i < active.length; i++) for (let j = i + 1; j < active.length; j++) {
      const a = active[i], b = active[j]
      if (Math.abs(a.x) > 1 || Math.abs(b.x) > 1) continue
      const dx = (a.x - b.x) * BRIDGE_SCALE, dz = a.z - b.z
      if (Math.abs(dx) >= .6 || Math.abs(dz) >= .6) continue
      const d = Math.hypot(dx,dz)
      if (d >= .599) continue
      moved = true
      const delta = (.6 - d) * .5
      const x = (d ? dx / d : -1) * delta / BRIDGE_SCALE
      const z = (d ? dz / d : 0) * delta
      a.x = clamp(a.x + x,-1,1)
      b.x = clamp(b.x - x,-1,1)
      // A runner catching up cannot accelerate a stationary leader.
      if (z > 0 && !a.moving) b.z = Math.max(-2,b.z - 2*z)
      else if (z < 0 && !b.moving) a.z = Math.max(-2,a.z + 2*z)
      else {
        a.z = Math.max(-2,a.z + z)
        b.z = Math.max(-2,b.z - z)
      }
    }
    if (!moved) break
  }
}

function bridge(s, input) {
  const active = s.actors.filter(racing)
  const controls = new Map()
  const hits = []
  for (const a of active) {
    a.cooldown = Math.max(0, a.cooldown - STEP)
    a.stunned = Math.max(0, a.stunned - STEP)
    const c = a.ai ? bridgeAI(s, a, active) : input[a.id] || {}
    controls.set(a, c)
    if (!c.push || a.cooldown || a.stunned) continue
    a.cooldown = 1200
    if (c.guard) {
      a.action = 'wave'
      a.until = s.elapsed + 400
      continue
    }
    a.action = 'push'
    a.until = s.elapsed + 330
    const distance = b => Math.hypot((b.x - a.x) * BRIDGE_SCALE, b.z - a.z)
    const b = active.filter(b => b !== a && distance(b) <= 1.4)
      .sort((b, c) => distance(b) - distance(c) || b.id - c.id)[0]
    if (b) hits.push({ a, b, dir: Math.sign(b.x - a.x) || Math.sign(c.x) || 1 })
  }
  for (const { a, b, dir } of hits) {
    // Resolve all guards before impulse integration, independent of seat order.
    if (b.action==='wave' && b.until>s.elapsed) {
      a.vx -= 5.4 * dir
      a.stunned = 180
      emit(s,'counter',{from:b.id,to:a.id})
      continue
    }
    b.vx += 5.4 * dir
    b.stunned = 180
    emit(s, 'push', { from: a.id, to: b.id })
  }
  for (const a of active) {
    const c = controls.get(a)
    a.moving = !!(c.x || c.z) && !a.stunned
    a.x += (a.vx + (a.stunned ? 0 : axis(c.x) * 2)) * STEP / 1000
    a.vx *= 0.86
    a.z = Math.max(-2, a.z + (a.stunned ? 0 : axis(c.z) * 2.4 * STEP / 1000))
  }
  separate(active)
  for (const a of active) {
    if (Math.abs(a.x) > s.halfWidth + 1e-9) {
      a.out = true
      emit(s, 'splash', { id: a.id })
    } else if (a.z >= s.length - 1e-9) {
      a.z = s.length
      cross(s,a)
      emit(s, 'cross', { id: a.id, rank: a.place })
    } else {
      for (const c of s.coins) {
        if (c.taken || Math.hypot(c.x - a.x, c.z - a.z) > 0.29) continue
        c.taken = true
        a.coins++
        emit(s, 'pickup', { id: a.id })
      }
    }
  }
  for (const a of active) {
    if (a.out) score(a, 'water', null, 0)
    else if (a.place) score(a, 'crossed', a.place, 10 - 2 * a.place + 2 * a.coins)
    else if (s.elapsed >= s.limit) score(a, 'timeout', null, 0)
  }
}

const LANES = [-1, 0, 1]
function spawnWave(s, z) {
  const safe = LANES[Math.floor(random(s) * 3)]
  const lanes = LANES.filter(l => l !== safe)
  if (s.elapsed < 8000 || random(s) < 0.35) lanes.splice(Math.floor(random(s) * 2), 1)
  const wave = { id: ++s.waveId, z: z + 24, lanes, hit: [] }
  s.waves.push(wave)
  s.nextWave = s.elapsed + Math.max(1340, 2100 - 40 * s.waveId)
  emit(s, 'warning', { id: wave.id, lanes: [...lanes] })
}

function steer(a, wave, s) {
  const distance = { quick: 14, greedy: 6, trickster: 9 }[a.ai]
  if (!wave || a.decided === wave.id || wave.z - a.z > distance) return
  a.decided = wave.id
  if (random(s) < (a.ai === 'trickster' ? 0.28 : 0.12)) return
  const open = LANES.filter(l => !wave.lanes.includes(l))
  a.lane = open.sort((l, r) => Math.abs(l - a.x) - Math.abs(r - a.x))[0]
}

// Commit draft targets against the same pre-movement positions. A rider
// can only be slowed once during a burst. Neither side loses a heart.
function draft(s, active, input) {
  let bids
  for (const a of active) {
    a.cooldown = Math.max(0,(a.cooldown||0)-STEP)
    if (a.ai || !input[a.id]?.push || a.cooldown || a.shield || a.drag>s.elapsed) continue
    let target,range=5
    for (const b of active) {
      const dz=b.z-a.z
      if (dz<=0 || dz>range || b.shield || b.drag>s.elapsed || b.boost>s.elapsed ||
          Math.abs(b.x-a.x)>.4 || (dz===range && target && b.id>target.id)) continue
      target=b
      range=dz
    }
    if(target)(bids??=[]).push({a,target,range})
  }
  if(!bids)return
  // The nearest pair wins a simultaneous contest. A rider cannot be both
  // slowed and boosted by two different claims during the same step.
  bids.sort((l,r)=>l.range-r.range||l.a.id-r.a.id)
  for(const {a,target} of bids){
    if(a.drag>s.elapsed||target.drag>s.elapsed||target.boost>s.elapsed)continue
    a.cooldown=1400
    a.boost=s.elapsed+560
    target.drag=s.elapsed+360
    emit(s,'draft',{from:a.id,to:target.id})
  }
}
function cars(s, input) {
  const active = s.actors.filter(racing)
  draft(s,active,input)
  const lead = Math.max(...active.map(a => a.z))
  if (s.elapsed >= s.nextWave && lead < s.length - 10) spawnWave(s, lead)
  for (const w of s.waves) w.z -= 8 * STEP / 1000
  for (const a of active) {
    const c = input[a.id] || {}
    if (a.ai) steer(a, s.waves.find(w => w.z >= a.z - CAR_REACH), s)
    else if (c.lane === -1 || c.lane === 1) {
      a.lane = clamp(a.lane + c.lane, -1, 1)
      a.action = 'dodge'
      a.until = s.elapsed + 260
    }
    a.x += clamp(a.lane - a.x, -0.08, 0.08)
    a.moving = true
    const speed = a.ai ? [4,4.52,4.18,4.38][a.id] : c.z > 0 ? 4.8 : 4
    const burst=a.boost>s.elapsed,slow=a.drag>s.elapsed
    if (burst||slow) {
      a.action=burst?'push':'wave'
      a.until=burst?a.boost:a.drag
    }
    a.z = Math.min(s.length, a.z + (a.shield > 400 ? 1.2 : burst ? speed+2.4 : slow ? speed-1.5 : speed) * STEP / 1000)
    a.shield = Math.max(0, a.shield - STEP)
    for (const w of s.waves) {
      if (Math.abs(w.z - a.z) > CAR_REACH || w.hit.includes(a.id) || a.shield) continue
      if (!w.lanes.some(l => Math.abs(l * LANE_WIDTH - runnerX(a.x,a.id)) <= 1.09)) continue
      w.hit.push(a.id)
      a.shield = 1000
      a.out = --a.hearts === 0
      emit(s, 'hit', { id: a.id, wave: w.id })
    }
    if (a.out) score(a, 'crash', null, Math.floor(a.dodged / 3))
    else if (a.z >= s.length - 1e-8) {
      a.z = s.length
      cross(s,a)
      score(a, 'summit', a.place, 6 - a.place + 3 * a.hearts)
    }
    for (const w of s.waves) {
      if (w.z < a.z - CAR_REACH && w.id > (a.passed || 0)) {
        if (!w.hit.includes(a.id)) a.dodged++
        a.passed = w.id
      }
    }
  }
  const tail = Math.min(...active.filter(racing).map(a => a.z))
  s.waves = s.waves.filter(w => w.z >= tail - 4)
}

function tick(s, input) {
  if (s.phase !== 'playing') {
    s.wait -= STEP
    if (s.wait === 0) {
      s.phase = 'playing'
      if (s.kind === 'bomb') newRound(s)
      emit(s, 'start')
    }
    return
  }
  s.elapsed += STEP
  if (s.kind === 'bomb') bomb(s, input)
  if (s.kind === 'bridge') bridge(s, input)
  if (s.kind === 'cars') cars(s, input)
}

// x/z 是连续轴。pass、push、lane 是按下沿，跨短帧暂存，每次最多消费一次。
// Level inputs persist, button edges are consumed once, even with sub-step frames.
export function advance(s, inputs = [], ms = STEP) {
  if (!Number.isFinite(ms) || ms < 0 || ms > 60000) throw new RangeError('ms')
  s.events = []
  if (s.result) return s
  for (let i = 0; i < s.humans; i++) {
    const c = inputs[i] || {}
    const p = s.pending[i] ||= {}
    p.x = c.x
    p.z = c.z
    // Keep the intent of the button edge, even if its direction is
    // released before the 20 ms step is ready.
    if(c.push && !p.push){
      p.guard=c.guard??(c.z<0)
      if(s.kind==='bomb' && !c.pass && c.x)p.pass=Math.sign(axis(c.x))
    }
    for (const k of ['pass','push','lane']) if (c[k]) p[k] = c[k]
  }
  s.carry += ms
  while (s.carry >= STEP && !s.result) {
    s.carry -= STEP
    tick(s, s.pending)
    for (const c of s.pending) c.pass = c.push = c.lane = 0
    finish(s)
  }
  return s
}

export function stepGame(state, inputs, ms) {
  return advance(structuredClone(state), inputs, ms)
}

// A disconnected seat uses the same rules and cooldowns as every other bot.
export function substitute(s, i, bot) {
  const a = s.actors[i]
  a.ai = bot ? NPCS[i - 1] : null
  if (s.holder === i) {s.queued = 0;s.skip=false}
  s.pending[i] = {}
  if (bot && s.holder === i) {
    s.passAt = 400
    s.passDir = 1
  }
}
