const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

function solveLeg(thigh, shin, foot, tx, ty, tz, side, hx, hy, hz, cr, sr, cy, sy, lean, footYaw, footPitch) {
  const L1 = 0.42, L2 = 0.39;
  const wx = tx - hx, wy = ty + 0.08 - hy, wz = tz - hz;
  const x1 = cr * wx + sr * wy, y1 = -sr * wx + cr * wy;
  let dx = cy * x1 - sy * wz - side * 0.102;
  let dy = y1 + 0.04;
  let dz = sy * x1 + cy * wz;
  const dist = Math.hypot(dx, dy, dz);
  const d = clamp(dist, 0.22, 0.806);
  if (dist > 1e-5 && dist !== d) {
    const s = d / dist;
    dx *= s; dy *= s; dz *= s;
  }
  const cosK = clamp((d * d - L1 * L1 - L2 * L2) / (2 * L1 * L2), -1, 1);
  const kx = -Math.acos(cosK);
  const ay = -L1 - L2 * cosK, az = -L2 * Math.sin(kx);
  const rz = Math.asin(clamp(-dx / ay, -0.95, 0.95));
  let rx = Math.atan2(dz, dy) - Math.atan2(az, ay * Math.cos(rz));
  if (rx > Math.PI) rx -= Math.PI * 2;
  else if (rx < -Math.PI) rx += Math.PI * 2;
  thigh.rotation.set(rx, 0, rz);
  shin.rotation.set(kx, 0, 0);
  foot.rotation.set(-(rx + kx) + sy * lean + footPitch, footYaw, -rz - cy * lean);
}

export function skatePose(r, v = {}, time = 0) {
  const speed = clamp(v.speed || 0, 0, 8);
  const steer = clamp(v.steer || 0, -1, 1);
  const lift = Math.max(0, v.lift || 0);
  const push = clamp(v.push || 0, 0, 1);
  const speedN = speed / 8;
  const tuck = clamp(lift / 0.45, 0, 1);

  const pActive = push > 0 && push < 1 && lift < 0.05;
  const env = pActive ? Math.sin(Math.PI * push) : 0;
  const pushSin2 = pActive ? Math.sin(Math.PI * 2 * push) : 0;
  const gPhase = pActive ? Math.sin(Math.PI * clamp((push - 0.15) / 0.55, 0, 1)) : 0;
  const liftPhase = env * (1 - gPhase);

  const sway = Math.sin(time * 2.3) * 0.014 * (1 - tuck * 0.7);
  const bob = Math.sin(time * 4.6) * 0.012 * (0.35 + speedN * 0.65) * (1 - tuck);

  const yaw = -1.30 + env * 0.62;
  const lean = -steer * (0.14 + 0.14 * speedN) * (1 - env * 0.65) + sway * 1.4;
  const cr = Math.cos(lean), sr = Math.sin(lean);
  const cy = Math.cos(yaw), sy = Math.sin(yaw);

  // Convert Rz(lean) * Ry(yaw) to exact XYZ Euler (singularity-free for |lean| < 0.35)
  const hey = Math.asin(clamp(cr * sy, -0.999, 0.999));
  const hex = Math.atan2(-sr * sy, cy);
  const hez = Math.atan2(sr, cr * cy);

  const hx = steer * (0.045 + 0.045 * speedN) * (1 - env * 0.5) - env * 0.03 + sway;
  const hy = 0.805 - speedN * 0.045 - tuck * 0.155 - env * 0.075 - Math.abs(steer) * 0.03 + bob;
  const hz = -env * 0.12 - speedN * 0.025;
  r.hips.position.set(hx, hy, hz);
  r.hips.rotation.set(hex, hey, hez);

  // Front foot (L) stays planted on board; back foot (R) kicks along world Z when pushing
  const fLy = 0;
  const fRx = env * 0.26;
  const fRy = pActive ? -0.113 * Math.pow(gPhase, 0.6) + 0.075 * liftPhase : 0;
  const fRz = 0.20 + env * (-0.42 * pushSin2 + 0.06);
  const footLPitch = 0;
  const footRPitch = -0.24 * env * Math.max(0, -pushSin2);

  solveLeg(r.thighL, r.shinL, r.footL, 0, fLy, -0.20, -1, hx, hy, hz, cr, sr, cy, sy, lean, 0.24 + env * 0.35, footLPitch);
  solveLeg(r.thighR, r.shinR, r.footR, fRx, fRy, fRz, 1, hx, hy, hz, cr, sr, cy, sy, lean, -0.22 + env * 0.72, footRPitch);

  // Upper body counter-yaw to look ahead (-Z) + athletic crouch pitch
  const pitch = 0.14 + speedN * 0.10 + tuck * 0.20 + env * 0.16;
  const lookSteer = -steer * 0.38;
  r.spine.rotation.set(-pitch * 0.55, -yaw * 0.25 + lookSteer * 0.25, -steer * 0.07);
  r.chest.rotation.set(-pitch * 0.45, -yaw * 0.30 + lookSteer * 0.30, -steer * 0.07);
  r.neck.rotation.set(pitch * 0.45, -yaw * 0.20 + lookSteer * 0.20, 0);
  r.head.rotation.set(pitch * 0.22 - 0.06, -yaw * 0.25 + lookSteer * 0.25, steer * 0.08);

  // Counterbalancing surf arms + push swing + jump raise
  const armSwing = env * pushSin2 * 0.55;
  const armWave = Math.cos(time * 2.3) * 0.05;
  r.upperArmL.rotation.set(0.24 + tuck * 0.32 + steer * 0.20 + armSwing, 0.16, -0.52 - tuck * 0.48 - steer * 0.24 + armWave);
  r.forearmL.rotation.set(0.46 + tuck * 0.28 + Math.max(0, armSwing) * 0.35, 0, 0);
  r.upperArmR.rotation.set(-0.18 + tuck * 0.28 - steer * 0.20 - armSwing, -0.16, 0.58 + tuck * 0.48 - steer * 0.24 - armWave);
  r.forearmR.rotation.set(0.52 + tuck * 0.28 + Math.max(0, -armSwing) * 0.35, 0, 0);
}
