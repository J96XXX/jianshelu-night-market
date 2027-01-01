const YAW_STEP = 0.00255;
const PITCH_STEP = 0.00225;
const AIM_SCALE = 0.55;
const PITCH_LIMIT = 1.35;
const EDGE_PX = 26;
const EDGE_SPEED = 1.6;
const EDGE_SMOOTH = 12;
const EDGE_EPS = 1e-4;

const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);

export function createLook(state) {
  let edgeTarget = 0;
  let edgeVel = 0;

  return {
    move(dx, dy, aim = false) {
      const k = (state.sensitivity ?? 1) * (aim ? AIM_SCALE : 1);
      if (Number.isFinite(dx)) state.yaw += dx * YAW_STEP * k;
      if (Number.isFinite(dy)) {
        state.pitch = clamp(state.pitch + dy * PITCH_STEP * k, -PITCH_LIMIT, PITCH_LIMIT);
      }
    },
    edge(x, y, width, height) {
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(width) || !Number.isFinite(height) ||
          width <= 0 || height <= 0 || x < 0 || x > width || y < 0 || y > height) {
        edgeTarget = 0;
        return;
      }
      const right = width - x;
      edgeTarget = x < EDGE_PX && x < right ? -(EDGE_PX - x) / EDGE_PX
        : right < EDGE_PX && right < x ? (EDGE_PX - right) / EDGE_PX : 0;
    },
    tick(dt, aim = false) {
      if (!Number.isFinite(dt) || dt <= 0) return false;
      edgeVel += (edgeTarget - edgeVel) * (1 - Math.exp(-EDGE_SMOOTH * dt));
      if (edgeTarget === 0 && Math.abs(edgeVel) < EDGE_EPS) edgeVel = 0;
      const delta = edgeVel * EDGE_SPEED * (state.sensitivity ?? 1) * (aim ? AIM_SCALE : 1) * dt;
      if (!delta) return false;
      state.yaw += delta;
      return true;
    },
    clear() {
      edgeTarget = 0;
      edgeVel = 0;
    },
  };
}
