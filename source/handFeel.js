const finite = value => Number.isFinite(value) ? value : 0

// A small stick dead-zone removes the last pixel of touch drift while keeping
// the outer ring at full speed. The curve is linear after the dead-zone so
// walking and driving remain predictable at every device pixel ratio.
export function normalizeIntent(x, y, deadZone = .085) {
  x = finite(x)
  y = finite(y)
  const length = Math.hypot(x, y)
  if (length <= deadZone) return {x: 0, y: 0, magnitude: 0}
  const magnitude = Math.min(1, (length - deadZone) / (1 - deadZone))
  const scale = magnitude / length
  return {x: x * scale, y: y * scale, magnitude}
}

// Hysteresis keeps a thumb sweeping around the rim in the running gait.
export function sprintIntent(forward,shift,stick,running){
 return forward>0&&(!!shift||Math.hypot(stick.x,stick.y)>(running?.78:.92))
}

export function response(current, target, dt, rate = 18) {
  if (!Number.isFinite(dt) || dt <= 0) return target
  if (!Number.isFinite(current)) current = 0
  if (!Number.isFinite(target)) target = 0
  return current + (target - current) * (1 - Math.exp(-Math.max(0, rate) * dt))
}

// Clip a third-person boom against the same world wall used by the player.
// Binary refinement keeps the camera outside a thin wall without visible
// one-frame popping when the player turns beside a storefront.
export function clipCameraArm(anchor, arm, blocked, radius = .09, minY = .33) {
  if (!(anchor && arm && typeof blocked === 'function') || !arm.lengthSq()) return arm
  // The far endpoint can be clear on the other side of a thin wall.
  // Step by at most a probe diameter on a normal boom. No vector clones.
  const steps = Math.min(44, Math.ceil(arm.length() / Math.max(.08, 2 * radius)))
  const hit = t => {
    const y = anchor.y + arm.y * t
    return y < minY || blocked(anchor.x + arm.x * t, anchor.z + arm.z * t, radius, y)
  }
  for (let i = 1; i <= steps; i++) {
    if (!hit(i / steps)) continue
    let lo = (i - 1) / steps, hi = i / steps
    for (let j = 0; j < 8; j++) {
      const mid = (lo + hi) * .5
      if (hit(mid)) hi = mid
      else lo = mid
    }
    return arm.multiplyScalar(Math.max(0, lo - .012))
  }
  return arm
}

// Jump buffering and coyote time make a jump feel intentional when a frame
// lands between two terrain samples or just after walking off a curb.
export function stepJump(jump, dt, grounded) {
  jump.buffer = Math.max(0, (jump.buffer || 0) - Math.max(0, dt || 0))
  jump.coyote = grounded ? .105 : Math.max(0, (jump.coyote || 0) - Math.max(0, dt || 0))
  const takeoff = jump.buffer > 0 && (grounded || jump.coyote > 0)
  if (takeoff) {
    jump.buffer = 0
    jump.coyote = 0
  }
  return takeoff
}

export function cameraJolt(state, amount, side = 0) {
  state.cameraKick = Math.min(1, Math.max(state.cameraKick || 0, amount || 0))
  state.cameraKickSide = Math.max(-1, Math.min(1, side || 0))
}

export function joltRotation(time, amount, side = 0) {
  const t = Number.isFinite(time) ? time : 0
  const k = Math.max(0, amount || 0)
  return {
    yaw: Math.sin(t * 47.0 + side * 1.7) * k * .012,
    pitch: Math.cos(t * 53.0 - side * .8) * k * .009,
    roll: Math.sin(t * 39.0 + 1.1) * k * .0045,
  }
}

// Furniture cameras interpolate between two valid eye points, but the
// chord can cross a cabinet, post or divider. Find the nearest clear point
// towards the actor. This runs only during a blocked transition, with no
// allocations and a fixed upper limit on wall queries.
export function clearFurnitureView(eye,actor,wall){
  const {x,y,z}=eye
  if(!wall(x,z,.095,y))return false
  const dx=actor.x-x,dz=actor.z-z
  for(let pass=0;pass<2;pass++){
    const dy=pass?actor.y+1.48-y:0
    for(let i=1;i<=16;i++){
      let high=i/16
      if(wall(x+dx*high,z+dz*high,.105,y+dy*high))continue
      let low=high-1/16
      for(let j=0;j<5;j++){
        const k=(low+high)*.5
        if(wall(x+dx*k,z+dz*k,.105,y+dy*k))low=k
        else high=k
      }
      eye.set(x+dx*high,y+dy*high,z+dz*high)
      return true
    }
  }
  return false
}
