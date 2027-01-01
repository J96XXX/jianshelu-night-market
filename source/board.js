import * as T from 'three';
import { gearGrain } from './gearSurface.js';

// ---------------------------------------------------------------------------
// Constants & Physical Dimensions (meters, +Y up, -Z nose, ground y = 0)
// ---------------------------------------------------------------------------
const RAIL_INSET = 0.0026; // chamfer on both deck faces
const DECK_LENGTH = 0.88;
const DECK_HALF_L = DECK_LENGTH * 0.5; // 0.44
const DECK_WIDTH = 0.245;
const DECK_HALF_W = DECK_WIDTH * 0.5; // 0.1225
const DECK_CENTER_TOP_Y = 0.113;
const DECK_THICKNESS = 0.0115; // 7-ply maple
const DECK_CENTER_BOT_Y = DECK_CENTER_TOP_Y - DECK_THICKNESS; // 0.1015

const TRUCK_Z = 0.22; // 0.44m wheelbase
const WHEEL_RADIUS = 0.032; // 64mm cruiser/street wheel, rests on y = 0
const WHEEL_WIDTH = 0.040;
const WHEEL_X = 0.090; // outer face at 0.110m (tucked cleanly inside 0.1225m rail)
const AXLE_Y = WHEEL_RADIUS; // 0.032m

const RISER_THICKNESS = 0.006;
const BASEPLATE_THICKNESS = 0.007;
const BASEPLATE_TOP_Y = DECK_CENTER_BOT_Y - RISER_THICKNESS; // 0.0955
const BASEPLATE_BOT_Y = BASEPLATE_TOP_Y - BASEPLATE_THICKNESS; // 0.0885

// ---------------------------------------------------------------------------
// Geometry Merge Utility (no external imports)
// ---------------------------------------------------------------------------
function prepareGeometry(geom, matrix) {
  const g = geom.clone();
  if (matrix) g.applyMatrix4(matrix);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(count * 2), 2));
  }
  return g;
}

function mergeGeometries(geoms) {
  let totalVerts = 0;
  let totalIndices = 0;

  for (let i = 0; i < geoms.length; i++) {
    const g = geoms[i];
    const count = g.attributes.position.count;
    totalVerts += count;
    totalIndices += g.index ? g.index.count : count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices = new Uint32Array(totalIndices);

  let vertOffset = 0;
  let idxOffset = 0;

  for (let i = 0; i < geoms.length; i++) {
    const g = geoms[i];
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    const count = pos.count;

    positions.set(pos.array, vertOffset * 3);
    normals.set(norm.array, vertOffset * 3);
    uvs.set(uv.array, vertOffset * 2);

    if (g.index) {
      const idxArr = g.index.array;
      for (let j = 0; j < idxArr.length; j++) {
        indices[idxOffset + j] = idxArr[j] + vertOffset;
      }
      idxOffset += idxArr.length;
    } else {
      for (let j = 0; j < count; j++) {
        indices[idxOffset + j] = vertOffset + j;
      }
      idxOffset += count;
    }

    vertOffset += count;
    g.dispose();
  }

  const merged = new T.BufferGeometry();
  merged.setAttribute('position', new T.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new T.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new T.BufferAttribute(uvs, 2));
  merged.setIndex(new T.BufferAttribute(indices, 1));
  merged.computeBoundingSphere();
  return merged;
}

function makeMatrix(tx = 0, ty = 0, tz = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new T.Matrix4();
  const q = new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'XYZ'));
  m.compose(new T.Vector3(tx, ty, tz), q, new T.Vector3(sx, sy, sz));
  return m;
}

function makeAlignMatrix(p0, p1) {
  const dir = new T.Vector3().subVectors(p1, p0);
  const len = dir.length();
  const mid = new T.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
  const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.clone().normalize());
  const m = new T.Matrix4();
  m.compose(mid, q, new T.Vector3(1, len, 1));
  return m;
}

// ---------------------------------------------------------------------------
// Deterministic PRNG for procedural textures
// ---------------------------------------------------------------------------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createCanvas(width, height) {
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    return c;
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(width, height);
  }
  return null;
}

// ---------------------------------------------------------------------------
// Procedural Textures
// ---------------------------------------------------------------------------

// 1. Charcoal grit griptape (color + bump)
// Resting ankles and combined hip/foot yaw from skatepose.js. The rear
// foot lifts frequently, so the dust and polished grit are less pronounced.
function soleWear(color, bump, w, h, z, yaw, pressure) {
  const cs = -Math.sin(yaw), sn = -Math.cos(yaw);
  const center = (0.5 + z / DECK_LENGTH) * h;
  const rows = Math.ceil(0.144 * h / DECK_LENGTH);
  for (let y = Math.floor(center) - rows; y <= center + rows; y++) {
    const dz = (y - center) * DECK_LENGTH / h;
    for (let x = 0; x < w; x++) {
      const dx = (x / w - 0.5) * DECK_WIDTH;
      const u = dx * cs + dz * sn, v = dz * cs - dx * sn;
      const ball = 1 - ((u - 0.074) / 0.086) ** 2 - (v / 0.052) ** 2;
      const heel = 1 - ((u + 0.042) / 0.047) ** 2 - (v / 0.041) ** 2;
      const i = (y * w + x) * 4, grain = bump[i] / 255;
      const weight = Math.max(ball, heel) + grain * 0.36;
      if (weight <= 0) continue;
      const ribs = Math.sin(490 * (u + Math.abs(v) * 0.63) + 0.8 * grain);
      const wear = pressure * Math.min(1, weight) * (0.54 + 0.46 * grain);
      const dust = wear * (ribs > -0.12 ? 42 : 17) * (0.6 + grain * 0.6);
      color[i] += dust;
      color[i + 1] += dust * 0.86;
      color[i + 2] += dust * 0.68;
      bump[i] = bump[i + 1] = bump[i + 2] = bump[i] * (1 - 0.47 * wear) + 43 * wear;
    }
  }
}

function createGriptapeTextures() {
  const w = 512;
  const h = 1024;
  const cColor = createCanvas(w, h);
  const cBump = createCanvas(w, h);
  if (!cColor || !cBump) return { map: null, bumpMap: null };

  const ctxC = cColor.getContext('2d');
  const ctxB = cBump.getContext('2d');
  const imgC = ctxC.createImageData(w, h);
  const imgB = ctxB.createImageData(w, h);
  const dC = imgC.data;
  const dB = imgB.data;
  const rand = mulberry32(171042);

  for (let y = 0; y < h; y++) {
    // Subtle organic sheen variation along deck length
    const v = y / h;
    const subtleWave = Math.sin(v * Math.PI * 3.0) * 3.0;
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const n1 = rand();
      const n2 = rand();
      const grit = n1 * 0.65 + n2 * 0.35;
      // Rare tiny silicon-carbide micro-glint
      const glint = n1 > 0.992 ? 42 : 0;
      const base = 26 + grit * 26 + subtleWave + glint;
      const r = Math.min(255, Math.max(0, base * 0.98));
      const g = Math.min(255, Math.max(0, base * 0.99));
      const b = Math.min(255, Math.max(0, base * 1.04));

      dC[idx] = r;
      dC[idx + 1] = g;
      dC[idx + 2] = b;
      dC[idx + 3] = 255;

      const bumpVal = Math.min(255, Math.max(0, 40 + grit * 215));
      dB[idx] = bumpVal;
      dB[idx + 1] = bumpVal;
      dB[idx + 2] = bumpVal;
      dB[idx + 3] = 255;
    }
  }

  soleWear(dC, dB, w, h, -0.20, -1.06, 1);
  soleWear(dC, dB, w, h,  0.20, -1.52, 0.76);
  ctxC.putImageData(imgC, 0, 0);
  ctxB.putImageData(imgB, 0, 0);

  // Subtle geometric tail/nose orientation notch lines (minimalist grip cut accent)
  ctxC.strokeStyle = 'rgba(218, 178, 108, 0.22)';
  ctxC.lineWidth = 3;
  ctxC.beginPath();
  ctxC.moveTo(w * 0.24, h * 0.22);
  ctxC.lineTo(w * 0.76, h * 0.22);
  ctxC.stroke();

  const map = new T.CanvasTexture(cColor);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new T.CanvasTexture(cBump);
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

// 2. Layered 7-ply maple plywood edge stripes
function createPlyEdgeTexture() {
  const w = 512;
  const h = 256;
  const canvas = createCanvas(w, h);
  if (!canvas) return null;

  const ctx = canvas.getContext('2d');
  const rand = mulberry32(90210);

  // 7 plies from bottom (y=h) to top (y=0): natural maple + dyed jade + coral-gold core
  const plies = [
    { base: [216, 178, 130], grain: [188, 146, 98] },  // Ply 7 top: blonde maple
    { base: [29, 108, 96], grain: [18, 76, 68] },      // Ply 6: dyed jade
    { base: [226, 192, 144], grain: [198, 158, 108] }, // Ply 5: natural maple
    { base: [218, 104, 84], grain: [176, 72, 56] },    // Ply 4 center: dyed coral
    { base: [222, 186, 138], grain: [192, 152, 104] }, // Ply 3: natural maple
    { base: [29, 108, 96], grain: [18, 76, 68] },      // Ply 2: dyed jade
    { base: [212, 174, 126], grain: [182, 140, 94] },  // Ply 1 bottom: blonde maple
  ];

  const plyH = h / plies.length;

  for (let p = 0; p < plies.length; p++) {
    const y0 = Math.floor(p * plyH);
    const y1 = Math.ceil((p + 1) * plyH);
    const col = plies[p].base;
    const grn = plies[p].grain;

    ctx.fillStyle = `rgb(${col[0]}, ${col[1]}, ${col[2]})`;
    ctx.fillRect(0, y0, w, y1 - y0);

    // Fine horizontal maple wood-grain streaks
    for (let s = 0; s < 38; s++) {
      const sy = y0 + rand() * (y1 - y0);
      const alpha = 0.14 + rand() * 0.24;
      ctx.strokeStyle = `rgba(${grn[0]}, ${grn[1]}, ${grn[2]}, ${alpha.toFixed(2)})`;
      ctx.lineWidth = 0.8 + rand() * 1.8;
      ctx.beginPath();
      ctx.moveTo(0, sy);
      const amp = 0.8 + rand() * 1.6;
      const freq = 1 + Math.floor(rand() * 3);
      for (let x = 0; x <= w; x += 32) {
        const wy = sy + Math.sin((x / w) * Math.PI * 2 * freq + s) * amp;
        ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }

    // Subtle dark laminate glue seam between plies
    if (p > 0) {
      ctx.fillStyle = 'rgba(42, 26, 18, 0.72)';
      ctx.fillRect(0, y0 - 1, w, 2.2);
    }
  }

  // The lower edge frays through the dyed plies along the maple fibres.
  for (let i = 0; i < 9; i++) {
    const cx = 45 + rand() * (w - 90), depth = 12 + 66 * rand();
    for (let j = 0; j < 26; j++) {
      const dx = (rand() - 0.5) * 54, y = h - depth * rand() * (1 - Math.abs(dx) / 27);
      ctx.fillStyle = j % 4 ? 'rgba(246,205,145,.72)' : 'rgba(102,63,35,.52)';
      ctx.fillRect(cx + dx - 12, y, 4 + rand() * 22, 1 + rand() * 6);
    }
  }

  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.ClampToEdgeWrapping;
  tex.repeat.set(5, 1);
  tex.anisotropy = 8;
  return tex;
}

// 3. Gold / Coral / Jade original flowing cloud & landscape bottom graphic
// Match the varnish roughness to each cut. A 128 x 256 linear mask
// suffices for the glints. The original art stays at full resolution.
function scuffGraphic(ctx, w, h) {
  const mask = createCanvas(w / 8, h / 8);
  const coat = mask.getContext('2d');
  coat.scale(1 / 8, 1 / 8);
  coat.fillStyle = '#494949';
  coat.fillRect(0, 0, w, h);
  const rand = mulberry32(3477);
  function cut(x, y, dx, dy, width, alpha, bare) {
    for (const brush of [ctx, coat]) {
      brush.beginPath();
      brush.moveTo(x, y);
      brush.lineTo(x + dx, y + dy);
      brush.strokeStyle = brush === coat ? '#ffffff' : bare ? '#efc892' : '#182326';
      brush.lineWidth = brush === coat ? width + 8 : width;
      brush.globalAlpha = brush === coat ? Math.min(1, alpha * 2) : alpha;
      brush.stroke();
    }
  }
  // Parallel slide marks across the waist. Only deep cuts reach bare wood.
  for (let j = 0; j < 7; j++) {
    const center = h * (0.40 + rand() * 0.20), slope = (rand() - 0.5) * 0.32;
    for (let i = 0; i < 23; i++) {
      const x = rand() * w, length = w * (0.02 + rand() * 0.37);
      const y = center + (x - w / 2) * slope + rand() * 41;
      cut(x, y, length, slope * length + rand() * 3, 1 + rand() * 5, 0.09 + rand() * 0.32, i % 3 !== 0);
    }
  }
  // Follow the actual curved kicks and rails on the mirrored underside.
  for (const side of [-1, 1]) {
    for (let k = 0; k < 56; k++) {
      const end = k < 38;
      const z = (end ? 0.365 + rand() * 0.074 : rand() * 0.36) * (k % 2 ? 1 : -1);
      const edge = deckHalfWidth(z) - RAIL_INSET;
      for (let i = 0; i < 10; i++) {
        const inset = rand() ** 2 * (end ? 0.016 : 0.006);
        const x = w * (0.5 + side * (edge - inset) / DECK_WIDTH);
        const y = h * (0.5 + z / DECK_LENGTH);
        cut(x, y, -side * rand() * 8, -Math.sign(z) * (2 + rand() * 23),
          2 + rand() * 7, 0.26 + rand() * 0.71, i % 5 !== 0);
      }
    }
  }
  ctx.globalAlpha = 1;
  return new T.CanvasTexture(mask);
}

function createDeckGraphicTexture() {
  const w = 1024;
  const h = 2048;
  const canvas = createCanvas(w, h);
  if (!canvas) return { map: null, coat: null };

  const ctx = canvas.getContext('2d');
  const rand = mulberry32(44199);

  // Base deep jade-to-night-teal vertical gradient (y=0 nose, y=h tail)
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0.0, '#0a2a29');
  bg.addColorStop(0.28, '#104440');
  bg.addColorStop(0.55, '#19645b');
  bg.addColorStop(0.78, '#114742');
  bg.addColorStop(1.0, '#092625');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Faint natural maple woodgrain showing through stained lacquer
  ctx.save();
  ctx.globalAlpha = 0.055;
  for (let i = 0; i < 160; i++) {
    const gx = rand() * w;
    ctx.strokeStyle = i % 2 === 0 ? '#f6dfb2' : '#041211';
    ctx.lineWidth = 1.2 + rand() * 3.0;
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    for (let y = 0; y <= h; y += 128) {
      ctx.lineTo(gx + Math.sin(y * 0.004 + i) * 14, y);
    }
    ctx.stroke();
  }
  ctx.restore();

  // Warm celestial gold-coral sun disc in upper-middle nose sky
  const sunX = w * 0.52;
  const sunY = h * 0.27;
  const sunR = 230;

  // Soft outer golden glow
  const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.5, sunX, sunY, sunR * 2.4);
  glow.addColorStop(0, 'rgba(244, 198, 108, 0.36)');
  glow.addColorStop(0.45, 'rgba(232, 114, 92, 0.16)');
  glow.addColorStop(1, 'rgba(16, 68, 64, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR * 2.4, 0, Math.PI * 2);
  ctx.fill();

  // Concentric fine gold celestial rings
  ctx.save();
  ctx.strokeStyle = 'rgba(238, 198, 114, 0.45)';
  ctx.lineWidth = 2.5;
  for (const mult of [1.22, 1.48, 1.82]) {
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * mult, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Fine radial gold meridian rays
  ctx.strokeStyle = 'rgba(244, 210, 134, 0.22)';
  ctx.lineWidth = 2;
  for (let a = 0; a < 24; a++) {
    const ang = (a / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(sunX + Math.cos(ang) * (sunR * 1.08), sunY + Math.sin(ang) * (sunR * 1.08));
    ctx.lineTo(sunX + Math.cos(ang) * (sunR * 1.82), sunY + Math.sin(ang) * (sunR * 1.82));
    ctx.stroke();
  }
  ctx.restore();

  // Main coral-to-gold sun disc
  const sunGrad = ctx.createLinearGradient(sunX - sunR, sunY - sunR, sunX + sunR, sunY + sunR);
  sunGrad.addColorStop(0.0, '#f7de94');
  sunGrad.addColorStop(0.42, '#e8b35a');
  sunGrad.addColorStop(0.78, '#e36f5a');
  sunGrad.addColorStop(1.0, '#c84b3e');
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
  ctx.fill();

  // Layered stylized mountain & rolling valley ridges (flowing diagonal landscape)
  function drawRidge(points, fillStyle, strokeStyle, strokeW) {
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, points[0][1]);
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const mx = (p0[0] + p1[0]) * 0.5;
      const my = (p0[1] + p1[1]) * 0.5;
      ctx.quadraticCurveTo(p0[0], p0[1], mx, my);
    }
    const last = points[points.length - 1];
    ctx.lineTo(w, last[1]);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = fillStyle;
    ctx.fill();

    if (strokeStyle) {
      ctx.beginPath();
      ctx.moveTo(0, points[0][1]);
      for (let i = 0; i < points.length - 1; i++) {
        const p0 = points[i];
        const p1 = points[i + 1];
        const mx = (p0[0] + p1[0]) * 0.5;
        const my = (p0[1] + p1[1]) * 0.5;
        ctx.quadraticCurveTo(p0[0], p0[1], mx, my);
      }
      ctx.lineTo(w, last[1]);
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = strokeW;
      ctx.stroke();
    }
  }

  // Far ridge (misty jade-gold)
  const farGrad = ctx.createLinearGradient(0, h * 0.34, 0, h * 0.65);
  farGrad.addColorStop(0, '#2a8577');
  farGrad.addColorStop(1, '#144c46');
  drawRidge(
    [
      [0, h * 0.44],
      [w * 0.22, h * 0.36],
      [w * 0.48, h * 0.43],
      [w * 0.74, h * 0.34],
      [w * 1.0, h * 0.41],
    ],
    farGrad,
    '#edd08b',
    4.5
  );

  // Mid ridge (deep jade with warm coral crest reflection)
  const midGrad = ctx.createLinearGradient(0, h * 0.45, 0, h * 0.78);
  midGrad.addColorStop(0, '#175d54');
  midGrad.addColorStop(0.55, '#0f3e39');
  midGrad.addColorStop(1, '#092926');
  drawRidge(
    [
      [0, h * 0.53],
      [w * 0.18, h * 0.57],
      [w * 0.42, h * 0.46],
      [w * 0.68, h * 0.56],
      [w * 0.88, h * 0.49],
      [w * 1.0, h * 0.54],
    ],
    midGrad,
    '#e87b64',
    5.5
  );

  // Warm coral-terracotta sweeping valley terrace
  const coralGrad = ctx.createLinearGradient(0, h * 0.58, w, h * 0.82);
  coralGrad.addColorStop(0, '#d85f4e');
  coralGrad.addColorStop(0.5, '#eb866d');
  coralGrad.addColorStop(1, '#b84237');
  drawRidge(
    [
      [0, h * 0.67],
      [w * 0.28, h * 0.60],
      [w * 0.56, h * 0.69],
      [w * 0.82, h * 0.62],
      [w * 1.0, h * 0.68],
    ],
    coralGrad,
    '#f4d489',
    5.0
  );

  // Foreground deep emerald-jade undulating ridge near tail
  const foreGrad = ctx.createLinearGradient(0, h * 0.72, 0, h);
  foreGrad.addColorStop(0, '#124e47');
  foreGrad.addColorStop(0.45, '#0b3430');
  foreGrad.addColorStop(1, '#071f1d');
  drawRidge(
    [
      [0, h * 0.77],
      [w * 0.24, h * 0.82],
      [w * 0.52, h * 0.73],
      [w * 0.78, h * 0.81],
      [w * 1.0, h * 0.75],
    ],
    foreGrad,
    '#e6bc64',
    6.0
  );

  // Flowing stylized cloud ribbons (original scalloped Bezier ribbons + spiral volutes)
  function drawCloudRibbon(cy, scale, flip, fillGrad, edgeColor) {
    ctx.save();
    ctx.translate(w * 0.5, cy);
    if (flip) ctx.scale(-1, 1);
    ctx.scale(scale, scale);

    ctx.beginPath();
    ctx.moveTo(-620, 48);
    ctx.bezierCurveTo(-480, 46, -420, -28, -280, -18);
    ctx.bezierCurveTo(-210, -78, -80, -82, -10, -24);
    ctx.bezierCurveTo(65, -70, 195, -55, 255, -2);
    ctx.bezierCurveTo(355, -32, 470, 8, 620, -10);
    ctx.lineTo(620, 46);
    ctx.bezierCurveTo(465, 68, 350, 32, 240, 56);
    ctx.bezierCurveTo(140, 78, 35, 36, -55, 58);
    ctx.bezierCurveTo(-175, 86, -295, 34, -415, 68);
    ctx.bezierCurveTo(-500, 88, -560, 72, -620, 72);
    ctx.closePath();

    ctx.fillStyle = fillGrad;
    ctx.fill();
    ctx.strokeStyle = edgeColor;
    ctx.lineWidth = 4.5 / scale;
    ctx.stroke();

    // Inner gold flowing contour line
    ctx.beginPath();
    ctx.moveTo(-460, 26);
    ctx.bezierCurveTo(-320, -12, -160, -34, -20, 8);
    ctx.bezierCurveTo(110, 42, 240, -16, 440, 22);
    ctx.strokeStyle = 'rgba(249, 225, 160, 0.75)';
    ctx.lineWidth = 3.0 / scale;
    ctx.stroke();

    // Decorative spiral volute curl
    ctx.beginPath();
    const cx = -135;
    const vy = -6;
    for (let t = 0; t <= Math.PI * 3.1; t += 0.12) {
      const r = 4 + t * 5.2;
      const px = cx + Math.cos(t) * r;
      const py = vy + Math.sin(t) * r * 0.72;
      if (t === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = edgeColor;
    ctx.lineWidth = 3.5 / scale;
    ctx.stroke();

    ctx.restore();
  }

  // Cloud band 1 (upper nose, translucent ivory-gold drifting across the sun)
  const c1 = ctx.createLinearGradient(-500, -60, 500, 60);
  c1.addColorStop(0, '#f4e8d2');
  c1.addColorStop(0.5, '#f2d394');
  c1.addColorStop(1, '#e88b72');
  drawCloudRibbon(h * 0.32, 0.92, false, c1, '#f7df9d');

  // Cloud band 2 (mid-deck, warm coral-ivory ribbon over jade mountains)
  const c2 = ctx.createLinearGradient(-500, -60, 500, 60);
  c2.addColorStop(0, '#e36c58');
  c2.addColorStop(0.45, '#f2a488');
  c2.addColorStop(1, '#f6e7ce');
  drawCloudRibbon(h * 0.56, 1.02, true, c2, '#f4d384');

  // Cloud band 3 (lower tail, serene jade-mist & gold ribbon)
  const c3 = ctx.createLinearGradient(-500, -60, 500, 60);
  c3.addColorStop(0, '#2a8f80');
  c3.addColorStop(0.5, '#64b8a6');
  c3.addColorStop(1, '#eed292');
  drawCloudRibbon(h * 0.85, 0.88, false, c3, '#e8bf68');

  // Delicate gold celestial stars / stipple accents in upper sky & lower tail
  ctx.fillStyle = '#f8e2a6';
  for (let i = 0; i < 65; i++) {
    const sx = rand() * w;
    const sy = i < 42 ? rand() * h * 0.34 : h * 0.82 + rand() * h * 0.16;
    const sr = 1.6 + rand() * 3.2;
    ctx.globalAlpha = 0.35 + rand() * 0.55;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1.0;

  // Fine gold pinstripe framing border inset slightly from deck rails
  ctx.strokeStyle = 'rgba(242, 206, 126, 0.38)';
  ctx.lineWidth = 4;
  ctx.strokeRect(48, 48, w - 96, h - 96);

  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 8;
  return { map: tex, coat: scuffGraphic(ctx, w, h) };
}

// 4. Ivory polyurethane wheel texture (stone-ground tread + subtle concentric geometric sidewall ring)
function createWheelTexture() {
  const w = 512;
  const h = 512;
  const canvas = createCanvas(w, h);
  if (!canvas) return null;

  const ctx = canvas.getContext('2d');
  const rand = mulberry32(314159);

  // Base warm ivory polyurethane
  ctx.fillStyle = '#f2eadb';
  ctx.fillRect(0, 0, w, h);

  // Subtle stone-ground lathe grooves across the center tread band (v in 0.31..0.56 -> y in 0.44..0.69)
  for (let y = Math.floor(h * 0.44); y < Math.floor(h * 0.69); y += 2) {
    const shade = 228 + Math.floor(rand() * 16);
    ctx.fillStyle = `rgb(${shade}, ${shade - 7}, ${shade - 19})`;
    ctx.fillRect(0, y, w, 1.5);
  }

  // Subtle warm shading in bearing recesses (v near 0..0.10 and 0.74..1.0)
  const gTop = ctx.createLinearGradient(0, 0, 0, h * 0.24);
  gTop.addColorStop(0, '#cfc4b0');
  gTop.addColorStop(1, 'rgba(242,234,219,0)');
  ctx.fillStyle = gTop;
  ctx.fillRect(0, 0, w, h * 0.24);

  const gBot = ctx.createLinearGradient(0, h * 0.88, 0, h);
  gBot.addColorStop(0, 'rgba(242,234,219,0)');
  gBot.addColorStop(1, '#cfc4b0');
  ctx.fillStyle = gBot;
  ctx.fillRect(0, h * 0.88, w, h * 0.12);

  // Minimalist geometric sidewall pinstripe & rotation-legible arc ticks (outer sidewall v ~ 0.60..0.69 -> y ~ 0.31..0.40)
  // Tread spans profile points 6..7 of 16 intervals, with Canvas Y
  // opposite to lathe V. Feather road film onto both shoulders.
  const mid = h * (1 - 6.5 / 16);
  for (let j = -53; j <= 53; j++) {
    const weight = Math.min(1, (53 - Math.abs(j)) / 26);
    ctx.globalAlpha = weight * (0.23 + rand() * 0.23);
    ctx.fillStyle = '#524538';
    ctx.fillRect(0, mid + j, w, 1);
    for (let i = 0; i < 10; i++) {
      const x = rand() * w, span = rand() ** 3 * 91 + 2;
      ctx.globalAlpha = weight * rand() * 0.51;
      ctx.fillStyle = i % 3 ? '#655848' : '#fff4d6';
      ctx.fillRect(x, mid + j, span, 1.5);
      if (x + span > w) ctx.fillRect(x - w, mid + j, span, 1.5);
    }
  }
  ctx.globalAlpha = 1;
  const bandY = h * 0.345;
  ctx.fillStyle = '#1d6b60'; // jade pinstripe
  ctx.fillRect(0, bandY - 5, w, 4);
  ctx.fillStyle = '#d9a94e'; // gold accent stripe
  ctx.fillRect(0, bandY + 1, w, 3);

  // 4 clean coral geometric arc segments around the circumference so spin is visibly legible
  ctx.fillStyle = '#dc6854';
  for (let k = 0; k < 4; k++) {
    const x0 = (k / 4) * w + 16;
    ctx.fillRect(x0, bandY + 7, w / 4 - 46, 5);
  }

  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  return tex;
}

// ---------------------------------------------------------------------------
// Deck Parametric Surface & Mesh Builder
// ---------------------------------------------------------------------------
function deckHalfWidth(z) {
  const zNoseStart = -0.25;
  const zTailStart = 0.23;

  if (z < zNoseStart) {
    const u = Math.min(1, Math.max(0, (zNoseStart - z) / (DECK_HALF_L + zNoseStart)));
    const hwStart = DECK_HALF_W * 0.990;
    const p = 2.25;
    return hwStart * Math.pow(Math.max(0, 1 - Math.pow(u, p)), 1 / p);
  }
  if (z > zTailStart) {
    const u = Math.min(1, Math.max(0, (z - zTailStart) / (DECK_HALF_L - zTailStart)));
    const hwStart = DECK_HALF_W * 0.974;
    const p = 2.15;
    return hwStart * Math.pow(Math.max(0, 1 - Math.pow(u, p)), 1 / p);
  }

  // Smooth gently tapered waist; exact DECK_HALF_W at z = 0
  const t = z / 0.25;
  const tailTaper = z > 0 ? 0.018 * t * t : 0;
  return DECK_HALF_W * (1 - 0.010 * t * t - tailTaper);
}

function deckKickY(z) {
  const kickStart = 0.26;
  const kickLen = DECK_HALF_L - kickStart; // 0.18
  if (z < -kickStart) {
    const d = Math.min(1, (-kickStart - z) / kickLen);
    return 0.038 * Math.pow(d, 1.75);
  }
  if (z > kickStart) {
    const d = Math.min(1, (z - kickStart) / kickLen);
    return 0.041 * Math.pow(d, 1.75);
  }
  return 0;
}

function deckConcaveY(x, z) {
  const hw = deckHalfWidth(z);
  if (hw < 1e-4) return 0;
  const ux = Math.min(1, Math.abs(x) / hw);
  // Smoothly mellow concave toward nose/tail tips while keeping subtle spoon cup
  const az = Math.abs(z);
  let fade = 1.0;
  if (az > 0.26) {
    const t = Math.min(1, (az - 0.26) / (DECK_HALF_L - 0.26));
    fade = 1.0 - 0.68 * (t * t * (3 - 2 * t));
  }
  return 0.0065 * fade * Math.pow(ux, 2.2);
}

function deckTopY(x, z) {
  return DECK_CENTER_TOP_Y + deckKickY(z) + deckConcaveY(x, z);
}

function deckSurfaceNormal(x, z, sign = 1) {
  const eps = 0.002;
  const zClamp = Math.max(-DECK_HALF_L + 0.003, Math.min(DECK_HALF_L - 0.003, z));
  const hw = Math.max(0.004, deckHalfWidth(zClamp));
  const xClamp = Math.max(-hw + 0.002, Math.min(hw - 0.002, x));

  const dydx = (deckTopY(xClamp + eps, zClamp) - deckTopY(xClamp - eps, zClamp)) / (2 * eps);
  const dydz = (deckTopY(xClamp, zClamp + eps) - deckTopY(xClamp, zClamp - eps)) / (2 * eps);
  const n = new T.Vector3(-dydx, 1, -dydz).normalize();
  if (sign < 0) n.negate();
  return n;
}

function buildDeckGeometries(NZ=74, NX=22) {
  // Both resolutions follow the same contour, kicks, concavity and UV layout.
  const zVals = [];
  for (let i = 0; i <= NZ; i++) {
    const theta = 0.015 + (i / NZ) * (Math.PI - 0.03);
    zVals.push(-DECK_HALF_L * Math.cos(theta));
  }

  // Cosine-clustered U across width [-1, 1] for smooth concave rails
  const uVals = [];
  for (let j = 0; j <= NX; j++) {
    const t = j / NX;
    uVals.push(-Math.cos(t * Math.PI));
  }

  function buildCapGeometry(isTop) {
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i <= NZ; i++) {
      const z = zVals[i];
      const hwFull = deckHalfWidth(z);
      const hw = Math.max(0.0004, hwFull - RAIL_INSET);
      const vCoord = (z + DECK_HALF_L) / DECK_LENGTH;

      for (let j = 0; j <= NX; j++) {
        const u = uVals[j];
        const x = u * hw;
        const y = isTop ? deckTopY(x, z) : deckTopY(x, z) - DECK_THICKNESS;
        const n = deckSurfaceNormal(x, z, isTop ? 1 : -1);

        positions.push(x, y, z);
        normals.push(n.x, n.y, n.z);

        const uCoord = (x + DECK_HALF_W) / DECK_WIDTH;
        // For bottom graphic, mirror U so graphic reads naturally when viewed from underneath
        uvs.push(isTop ? uCoord : 1 - uCoord, 1 - vCoord);
      }
    }

    const stride = NX + 1;
    for (let i = 0; i < NZ; i++) {
      for (let j = 0; j < NX; j++) {
        const a = i * stride + j;
        const b = (i + 1) * stride + j;
        const c = (i + 1) * stride + (j + 1);
        const d = i * stride + (j + 1);
        if (isTop) {
          indices.push(a, b, d, b, c, d);
        } else {
          indices.push(a, d, b, b, d, c);
        }
      }
    }

    const geom = new T.BufferGeometry();
    geom.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geom.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
    geom.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeBoundingSphere();
    return geom;
  }

  // Build beveled 7-ply maple perimeter edge loop
  function buildEdgeGeometry() {
    // Ordered perimeter loop: right rail (nose->tail), then left rail (tail->nose)
    const loop = [];
    for (let i = 0; i <= NZ; i++) {
      const z = zVals[i];
      const hw = deckHalfWidth(z);
      loop.push({ x: hw, z });
    }
    for (let i = NZ; i >= 0; i--) {
      const z = zVals[i];
      const hw = deckHalfWidth(z);
      loop.push({ x: -hw, z });
    }
    // Close the loop explicitly
    loop.push({ x: loop[0].x, z: loop[0].z });

    // Compute cumulative arc length and outward 2D normals
    const nPts = loop.length;
    const arcLen = new Float32Array(nPts);
    const outX = new Float32Array(nPts);
    const outZ = new Float32Array(nPts);

    for (let i = 0; i < nPts; i++) {
      if (i > 0) {
        const dx = loop[i].x - loop[i - 1].x;
        const dz = loop[i].z - loop[i - 1].z;
        arcLen[i] = arcLen[i - 1] + Math.hypot(dx, dz);
      }
      const prev = loop[i === 0 ? nPts - 2 : i - 1];
      const next = loop[i === nPts - 1 ? 1 : i + 1];
      const tx = next.x - prev.x;
      const tz = next.z - prev.z;
      const len = Math.hypot(tx, tz) || 1;
      // Right-hand outward normal in XZ plane for our right-then-left loop
      outX[i] = tz / len;
      outZ[i] = -tx / len;
    }

    const totalPerimeter = arcLen[nPts - 1] || 1;

    // 6-ring rounded/chamfered rail cross-section from top inset to bottom inset
    const profile = [
      { inset: RAIL_INSET, dy: 0.0, v: 1.0, ny: 0.72 },
      { inset: 0.0006, dy: -0.0017, v: 0.85, ny: 0.42 },
      { inset: 0.0, dy: -0.0038, v: 0.67, ny: 0.12 },
      { inset: 0.0, dy: -0.0077, v: 0.33, ny: -0.12 },
      { inset: 0.0006, dy: -0.0098, v: 0.15, ny: -0.42 },
      { inset: RAIL_INSET, dy: -DECK_THICKNESS, v: 0.0, ny: -0.72 },
    ];

    const rings = profile.length;
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i < nPts; i++) {
      const pt = loop[i];
      const ox = outX[i];
      const oz = outZ[i];
      const uCoord = arcLen[i] / totalPerimeter;

      for (let r = 0; r < rings; r++) {
        const pr = profile[r];
        const px = pt.x - ox * pr.inset;
        const pz = pt.z - oz * pr.inset;
        const py = deckTopY(px, pz) + pr.dy;

        const nHoriz = Math.sqrt(Math.max(0.01, 1 - pr.ny * pr.ny));
        const nx = ox * nHoriz;
        const ny = pr.ny;
        const nz = oz * nHoriz;

        positions.push(px, py, pz);
        normals.push(nx, ny, nz);
        uvs.push(uCoord, pr.v);
      }
    }

    for (let i = 0; i < nPts - 1; i++) {
      for (let r = 0; r < rings - 1; r++) {
        const a = i * rings + r;
        const b = (i + 1) * rings + r;
        const c = (i + 1) * rings + (r + 1);
        const d = i * rings + (r + 1);
        indices.push(a, b, d, b, c, d);
      }
    }

    const geom = new T.BufferGeometry();
    geom.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geom.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
    geom.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeBoundingSphere();
    return geom;
  }

  return {
    topGeom: buildCapGeometry(true),
    bottomGeom: buildCapGeometry(false),
    edgeGeom: buildEdgeGeometry(),
  };
}

// ---------------------------------------------------------------------------
// Rounded Rectangle Extrude Helper (for baseplates & risers)
// ---------------------------------------------------------------------------
function makeRoundedPlate(width, length, height, radius) {
  const hw = width * 0.5;
  const hl = length * 0.5;
  const r = Math.min(radius, hw, hl);

  const shape = new T.Shape();
  shape.moveTo(-hw + r, -hl);
  shape.lineTo(hw - r, -hl);
  shape.quadraticCurveTo(hw, -hl, hw, -hl + r);
  shape.lineTo(hw, hl - r);
  shape.quadraticCurveTo(hw, hl, hw - r, hl);
  shape.lineTo(-hw + r, hl);
  shape.quadraticCurveTo(-hw, hl, -hw, hl - r);
  shape.lineTo(-hw, -hl + r);
  shape.quadraticCurveTo(-hw, -hl, -hw + r, -hl);

  const extrude = new T.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.001,
    bevelSize: 0.001,
    bevelSegments: 2,
    curveSegments: 8,
  });
  // Extrude is along +Z; rotate so thickness is along +Y, centered around origin
  extrude.rotateX(-Math.PI / 2);
  extrude.translate(0, -height * 0.5, 0);
  return extrude;
}

// ---------------------------------------------------------------------------
// Truck, Bushings & Mounting Hardware Builder (accumulated into merged arrays)
// ---------------------------------------------------------------------------
function appendTruckAssembly(
  truckZ,
  rotY,
  isFront,
  buckets // { aluminum, steel, gold, rubber, bushing }
) {
  const truckMat = makeMatrix(0, 0, truckZ, 0, rotY, 0);

  const push = (arr, geom, localMat) => {
    const worldMat = localMat ? new T.Matrix4().multiplyMatrices(truckMat, localMat) : truckMat;
    arr.push(prepareGeometry(geom, worldMat));
    geom.dispose();
  };

  // 1. Rubber riser / shock pad sitting flush against deck bottom
  const riser = makeRoundedPlate(0.054, 0.072, RISER_THICKNESS - 0.0015, 0.006);
  push(buckets.rubber, riser, makeMatrix(0, BASEPLATE_TOP_Y + RISER_THICKNESS * 0.5, 0));

  // 2. Cast-aluminum baseplate
  const baseplate = makeRoundedPlate(0.051, 0.068, BASEPLATE_THICKNESS - 0.0015, 0.006);
  push(buckets.aluminum, baseplate, makeMatrix(0, BASEPLATE_BOT_Y + BASEPLATE_THICKNESS * 0.5, 0));

  // Pivot tower housing (outer side: local -Z)
  const pivotTower = new T.CylinderGeometry(0.0115, 0.0095, 0.018, 16);
  push(buckets.aluminum, pivotTower, makeMatrix(0, BASEPLATE_BOT_Y - 0.007, -0.020, 0.22, 0, 0));

  // Black urethane pivot cup nestled in pivot tower
  const pivotCup = new T.CylinderGeometry(0.0074, 0.0068, 0.012, 14);
  push(buckets.rubber, pivotCup, makeMatrix(0, BASEPLATE_BOT_Y - 0.011, -0.021, 0.22, 0, 0));

  // Kingpin boss on baseplate (inner side: local +Z)
  const kpBoss = new T.CylinderGeometry(0.011, 0.013, 0.010, 16);
  push(buckets.aluminum, kpBoss, makeMatrix(0, BASEPLATE_BOT_Y - 0.003, 0.013, -0.32, 0, 0));

  // 3. Kingpin axis points (local coords: -Z outer/nose, +Z inner/center)
  const kpTop = new T.Vector3(0, BASEPLATE_BOT_Y + 0.002, 0.0145);
  const kpBot = new T.Vector3(0, 0.0385, -0.0045);
  const kpDir = new T.Vector3().subVectors(kpBot, kpTop).normalize();
  const kpPoint = (t) => kpTop.clone().addScaledVector(kpDir, t);

  // Steel kingpin shaft
  const kpShaft = new T.CylinderGeometry(0.0046, 0.0046, 1, 14);
  push(buckets.steel, kpShaft, makeAlignMatrix(kpTop, kpBot));

  // Boardside metal cup washer
  const washer1 = new T.CylinderGeometry(0.013, 0.012, 1, 18);
  push(buckets.aluminum, washer1, makeAlignMatrix(kpPoint(0.007), kpPoint(0.0105)));

  // Boardside barrel rubber bushing (jade-teal urethane)
  const barrelBushing = new T.CylinderGeometry(0.0118, 0.0118, 1, 20);
  push(buckets.bushing, barrelBushing, makeAlignMatrix(kpPoint(0.0105), kpPoint(0.024)));

  // Hanger yoke ring wrapping between the two bushings
  const yokeRing = new T.TorusGeometry(0.0118, 0.0046, 12, 22);
  yokeRing.rotateX(Math.PI / 2);
  const yokeCenter = kpPoint(0.0285);
  const kpQuat = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), kpDir);
  const yokeMat = new T.Matrix4().compose(yokeCenter, kpQuat, new T.Vector3(1, 1, 1));
  push(buckets.aluminum, yokeRing, yokeMat);

  // Roadside cone rubber bushing
  const coneBushing = new T.CylinderGeometry(0.0086, 0.0116, 1, 20);
  push(buckets.bushing, coneBushing, makeAlignMatrix(kpPoint(0.033), kpPoint(0.0445)));

  // Roadside metal cup washer (anodized gold accent)
  const washer2 = new T.CylinderGeometry(0.0096, 0.0108, 1, 18);
  push(buckets.gold, washer2, makeAlignMatrix(kpPoint(0.0445), kpPoint(0.0475)));

  // Kingpin hex locknut
  const kpNut = new T.CylinderGeometry(0.0074, 0.0074, 1, 6);
  push(buckets.steel, kpNut, makeAlignMatrix(kpPoint(0.0475), kpPoint(0.054)));

  // 4. Cast-aluminum hanger body (axle housing + sculpted wings + pivot arm)
  // Left & right tapered hanger arms from center out to x = ±0.068
  const hangerHalfLen = 0.068;
  for (const side of [-1, 1]) {
    const arm = new T.CylinderGeometry(0.0092, 0.0128, hangerHalfLen, 16);
    // Rotate so cylinder top (+Y) points along side * +X
    push(
      buckets.aluminum,
      arm,
      makeMatrix(side * hangerHalfLen * 0.5, AXLE_Y, 0, 0, 0, -side * Math.PI * 0.5)
    );

    // Sculpted structural wing strut from hanger arm up to yoke/pivot neck
    const strut = new T.CylinderGeometry(0.0056, 0.0072, 1, 12);
    push(
      buckets.aluminum,
      strut,
      makeAlignMatrix(
        new T.Vector3(side * 0.036, AXLE_Y + 0.003, -0.001),
        new T.Vector3(side * 0.008, 0.056, -0.008)
      )
    );
  }

  // Center hanger hub around axle
  const centerHub = new T.SphereGeometry(0.0132, 16, 12);
  push(buckets.aluminum, centerHub, makeMatrix(0, AXLE_Y, 0, 0, 0, 0, 1.25, 1.0, 1.05));

  // Pivot arm connecting hanger center hub up into the pivot cup
  const pivotArm = new T.CylinderGeometry(0.0056, 0.0095, 1, 14);
  push(
    buckets.aluminum,
    pivotArm,
    makeAlignMatrix(new T.Vector3(0, AXLE_Y + 0.004, -0.002), new T.Vector3(0, 0.078, -0.021))
  );

  // Bridge connecting pivot neck to kingpin yoke
  const neckBridge = new T.CylinderGeometry(0.0072, 0.0078, 1, 12);
  push(
    buckets.aluminum,
    neckBridge,
    makeAlignMatrix(new T.Vector3(0, 0.054, -0.011), yokeCenter)
  );

  // 5. Steel axle rod, speed rings, and outer axle locknuts (stationary on truck)
  const axleRod = new T.CylinderGeometry(0.004, 0.004, 0.214, 14);
  push(buckets.steel, axleRod, makeMatrix(0, AXLE_Y, 0, 0, 0, Math.PI * 0.5));

  for (const side of [-1, 1]) {
    // Inner speed ring washer between hanger and wheel
    const innerRing = new T.CylinderGeometry(0.0068, 0.0068, 0.0018, 14);
    push(buckets.steel, innerRing, makeMatrix(side * 0.069, AXLE_Y, 0, 0, 0, Math.PI * 0.5));

    // Outer hex axle locknut sitting cleanly inside/at wheel hub outer face
    const axleNut = new T.CylinderGeometry(0.0064, 0.0064, 0.0052, 6);
    push(buckets.steel, axleNut, makeMatrix(side * 0.1045, AXLE_Y, 0, 0, 0, Math.PI * 0.5));

    // Rounded nylon locknut cap tip
    const nutCap = new T.SphereGeometry(0.0046, 10, 8);
    push(buckets.steel, nutCap, makeMatrix(side * 0.1072, AXLE_Y, 0, 0, 0, 0, 0.65, 1, 1));
  }

  // 6. Four mounting bolts per truck (standard 41.3mm x 54mm pattern)
  const bxOff = 0.0206;
  const bzOff = 0.0268;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const lx = sx * bxOff;
      const lz = sz * bzOff;
      // World position of this bolt
      const worldZ = truckZ + (rotY === 0 ? lz : -lz);
      const worldX = rotY === 0 ? lx : -lx;
      const topY = deckTopY(worldX, worldZ);

      // Front 2 nose-most bolts in anodized gold so rider can instantly read nose vs tail
      const isNoseGoldBolt = isFront && sz < 0;
      const headBucket = isNoseGoldBolt ? buckets.gold : buckets.steel;

      // Flush countersunk bolt head on top of griptape (using world coords directly)
      const head = new T.CylinderGeometry(0.0044, 0.0032, 0.0018, 12);
      headBucket.push(
        prepareGeometry(head, makeMatrix(worldX, topY + 0.0004, worldZ))
      );
      head.dispose();

      // Tiny recessed Phillips/hex dimple ring on bolt head
      const boltStud = new T.CylinderGeometry(0.0024, 0.0024, 0.006, 8);
      push(buckets.steel, boltStud, makeMatrix(lx, BASEPLATE_BOT_Y - 0.0028, lz));

      // Bottom hex locknut on underside of baseplate
      const lockNut = new T.CylinderGeometry(0.0044, 0.0044, 0.0038, 6);
      push(buckets.steel, lockNut, makeMatrix(lx, BASEPLATE_BOT_Y - 0.0020, lz));
    }
  }
}

// ---------------------------------------------------------------------------
// Wheel & Visible 608 Bearing Geometry Builders (shared across 4 wheel pivots)
// ---------------------------------------------------------------------------
function buildWheelGeometries() {
  // 1. Ivory polyurethane wheel body via LatheGeometry
  // Lathe revolves around Y; we rotateZ(-PI/2) so +Y becomes +X (outward on right wheel)
  const hw = WHEEL_WIDTH * 0.5; // 0.020
  const rOut = WHEEL_RADIUS; // 0.032
  const rCore = 0.0110; // 22mm bearing outer race seat
  const rLip = 0.0268;
  const xRecess = 0.0122; // bearing seat depth

  // Profile from inner face (-hw) to outer face (+hw)
  const pts = [
    new T.Vector2(rCore, -xRecess),
    new T.Vector2(rCore, -hw + 0.0012),
    new T.Vector2(0.0175, -hw),
    new T.Vector2(rLip, -hw + 0.0010),
    new T.Vector2(0.0304, -hw + 0.0032),
    new T.Vector2(0.0318, -hw + 0.0062),
    new T.Vector2(rOut, -hw + 0.0095),
    new T.Vector2(rOut, hw - 0.0095),
    new T.Vector2(0.0318, hw - 0.0062),
    new T.Vector2(0.0304, hw - 0.0032),
    new T.Vector2(rLip, hw - 0.0010),
    new T.Vector2(0.0175, hw),
    new T.Vector2(rCore, hw - 0.0012),
    new T.Vector2(rCore, xRecess),
    new T.Vector2(0.0085, xRecess - 0.0015),
    new T.Vector2(0.0085, -xRecess + 0.0015),
    new T.Vector2(rCore, -xRecess),
  ];

  const wheelGeom = new T.LatheGeometry(pts, 40);
  wheelGeom.rotateZ(-Math.PI * 0.5);
  wheelGeom.computeVertexNormals();

  // 2. Visible 608 Bearings on BOTH sides (steel outer/inner races + 7 steel balls)
  const steelParts = [];
  const shieldParts = [];

  for (const side of [-1, 1]) {
    const bx = side * 0.0114;

    // Outer steel bearing race ring
    const outerRace = new T.TorusGeometry(0.0103, 0.0010, 10, 24);
    outerRace.rotateY(Math.PI * 0.5);
    steelParts.push(prepareGeometry(outerRace, makeMatrix(bx, 0, 0, 0, 0, 0, 2.2, 1, 1)));
    outerRace.dispose();

    // Inner steel bearing race ring
    const innerRace = new T.TorusGeometry(0.0052, 0.0010, 10, 20);
    innerRace.rotateY(Math.PI * 0.5);
    steelParts.push(prepareGeometry(innerRace, makeMatrix(bx, 0, 0, 0, 0, 0, 2.2, 1, 1)));
    innerRace.dispose();

    // 7 visible metallic bearing balls recessed in retainer race
    const ballCount = 7;
    for (let k = 0; k < ballCount; k++) {
      const ang = (k / ballCount) * Math.PI * 2;
      const by = Math.cos(ang) * 0.0077;
      const bz = Math.sin(ang) * 0.0077;
      const ball = new T.SphereGeometry(0.00135, 10, 8);
      steelParts.push(prepareGeometry(ball, makeMatrix(bx + side * 0.0005, by, bz)));
      ball.dispose();
    }

    // Anodized jade/coral bearing shield & retainer backing disc
    const shield = new T.RingGeometry(0.0054, 0.0099, 24);
    if (side > 0) shield.rotateY(Math.PI * 0.5);
    else shield.rotateY(-Math.PI * 0.5);
    shieldParts.push(prepareGeometry(shield, makeMatrix(bx - side * 0.0002, 0, 0)));
    shield.dispose();
  }

  return {
    wheelGeom,
    bearingSteelGeom: mergeGeometries(steelParts),
    bearingShieldGeom: mergeGeometries(shieldParts),
  };
}

// ---------------------------------------------------------------------------
// Main Export: makeBoard()
// ---------------------------------------------------------------------------
export function makeBoard() {
  const root = new T.Group();
  root.name = 'Skateboard';

  // Textures
  const { map: gripMap, bumpMap: gripBump } = createGriptapeTextures();
  const plyEdgeMap = createPlyEdgeTexture();
  const { map: graphicMap, coat } = createDeckGraphicTexture();
  const wheelMap = createWheelTexture();

  // Materials
  const gripMat = new T.MeshStandardMaterial({
    color: 0xffffff,
    map: gripMap,
    bumpMap: gripBump,
    bumpScale: 0.0024,
    roughness: 0.93,
    metalness: 0.05,
  });

  const graphicMat = new T.MeshPhysicalMaterial({
    color: 0xffffff,
    map: graphicMap,
    roughness: 0.38,
    metalness: 0.02,
    clearcoat: 0.78,
    clearcoatRoughness: 0.65,
    clearcoatRoughnessMap: coat,
  });

  const plyEdgeMat = new T.MeshStandardMaterial({
    color: 0xffffff,
    map: plyEdgeMap,
    roughness: 0.68,
    metalness: 0.04,
  });

  const aluminumMat = new T.MeshStandardMaterial({
    color: 0xd9dde2,
    roughness: 0.52,
    roughnessMap: gearGrain(),
    metalness: 0.88,
  });

  const steelMat = new T.MeshStandardMaterial({
    color: 0xbfc5cc,
    roughness: 0.34,
    roughnessMap: gearGrain(),
    metalness: 0.95,
  });

  const goldHardwareMat = new T.MeshStandardMaterial({
    color: 0xe3b85b,
    roughness: 0.39,
    roughnessMap: gearGrain(),
    metalness: 0.90,
  });

  const rubberMat = new T.MeshStandardMaterial({
    color: 0x1b1d20,
    roughness: 0.86,
    metalness: 0.04,
  });

  const bushingMat = new T.MeshPhysicalMaterial({
    color: 0x1c7c6e, // rich translucent jade urethane bushings
    roughness: 0.28,
    metalness: 0.02,
    clearcoat: 0.45,
    clearcoatRoughness: 0.22,
  });

  const wheelUrethaneMat = new T.MeshPhysicalMaterial({
    color: 0xffffff,
    map: wheelMap,
    roughness: 0.58,
    metalness: 0.0,
    clearcoat: 0.13,
    clearcoatRoughness: 0.42,
  });

  const bearingShieldMat = new T.MeshStandardMaterial({
    color: 0xd9634f, // warm coral anodized bearing shield
    roughness: 0.49,
    roughnessMap: gearGrain(),
    metalness: 0.72,
    side: T.DoubleSide,
  });

  // 1. Build Deck (3 draw calls: griptape, lacquered graphic, 7-ply maple edge)
  const { topGeom, bottomGeom, edgeGeom } = buildDeckGeometries();

  const deckTop = new T.Mesh(topGeom, gripMat);
  deckTop.name = 'DeckGriptape';
  deckTop.castShadow = true;
  deckTop.receiveShadow = true;

  const deckBottom = new T.Mesh(bottomGeom, graphicMat);
  deckBottom.name = 'DeckGraphic';
  deckBottom.castShadow = true;
  deckBottom.receiveShadow = true;

  const deckEdge = new T.Mesh(edgeGeom, plyEdgeMat);
  deckEdge.name = 'DeckPlyEdge';
  deckEdge.castShadow = true;
  deckEdge.receiveShadow = true;

  root.add(deckTop, deckBottom, deckEdge);

  // 2. Build Both Trucks, Bushings, Risers & 8 Mounting Bolts (merged -> 5 draw calls)
  const buckets = {
    aluminum: [],
    steel: [],
    gold: [],
    rubber: [],
    bushing: [],
  };

  // Front truck (-Z, outer pivot faces -Z nose)
  appendTruckAssembly(-TRUCK_Z, 0, true, buckets);
  // Rear truck (+Z, rotated PI so outer pivot faces +Z tail)
  appendTruckAssembly(TRUCK_Z, Math.PI, false, buckets);

  const staticParts = [
    ['TrucksAluminum', buckets.aluminum, aluminumMat],
    ['TrucksSteelHardware', buckets.steel, steelMat],
    ['AccentGoldHardware', buckets.gold, goldHardwareMat],
    ['RubberRisersAndCups', buckets.rubber, rubberMat],
    ['UrethaneBushings', buckets.bushing, bushingMat],
  ];

  for (const [name, geoms, mat] of staticParts) {
    if (geoms.length === 0) continue;
    const mesh = new T.Mesh(mergeGeometries(geoms), mat);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  // 3. Build 4 Rotating Wheel Pivots at Axle Centers (4 x 3 = 12 draw calls; total = 20)
  const { wheelGeom, bearingSteelGeom, bearingShieldGeom } = buildWheelGeometries();

  const wheelSpecs = [
    { name: 'WheelFrontLeft', x: -WHEEL_X, z: -TRUCK_Z, flipY: true },
    { name: 'WheelFrontRight', x: WHEEL_X, z: -TRUCK_Z, flipY: false },
    { name: 'WheelRearLeft', x: -WHEEL_X, z: TRUCK_Z, flipY: true },
    { name: 'WheelRearRight', x: WHEEL_X, z: TRUCK_Z, flipY: false },
  ];

  const wheels = [];
  const tires = [];
  const fineHardware = [];

  for (const spec of wheelSpecs) {
    const pivot = new T.Object3D();
    pivot.name = spec.name;
    pivot.position.set(spec.x, AXLE_Y, spec.z);

    // Orient outward sidewall graphic to face away from deck centerline
    const inner = new T.Group();
    if (spec.flipY) inner.rotation.y = Math.PI;

    const tireMesh = new T.Mesh(wheelGeom, wheelUrethaneMat);
    tireMesh.castShadow = true;
    tireMesh.receiveShadow = true;

    const bearingSteelMesh = new T.Mesh(bearingSteelGeom, steelMat);
    bearingSteelMesh.castShadow = true;

    const bearingShieldMesh = new T.Mesh(bearingShieldGeom, bearingShieldMat);

    inner.add(tireMesh, bearingSteelMesh, bearingShieldMesh);
    tires.push(tireMesh);
    fineHardware.push(bearingSteelMesh, bearingShieldMesh);
    pivot.add(inner);
    root.add(pivot);
    wheels.push(pivot);
  }

  // Reuse the four spinning pivots. Swap geometry only on distance
  // transitions so that neither the rider transform nor wheel phase jumps.
  const trucks = root.getObjectByName('TrucksAluminum');
  const fullTrucks = trucks.geometry;
  for (const [name] of staticParts.slice(1)) fineHardware.push(root.getObjectByName(name));
  let reduced=false, coarse;
  function setDistance(distance, low) {
    const limit = low ? 2.7 : 4.35;
    const next = distance > limit - (reduced ? .4 : 0);
    if (next === reduced) return;
    if (next && !coarse) {
      const parts=[];
      for (const z of [-TRUCK_Z, TRUCK_Z]) {
        parts.push(new T.BoxGeometry(.063,.063,.068).translate(0,.070,z));
        parts.push(new T.CylinderGeometry(.013,.013,.207,8).rotateZ(Math.PI/2).translate(0,AXLE_Y,z));
      }
      // Preserve the recess and rounded tread. The small bearing rings vanish
      // first, leaving a solid centre on each end of the axle.
      const profile = [[0,-.017],[.024,-.020],[.032,-.012],[.032,.012],[.024,.020],[0,.017]];
      coarse = {
        ...buildDeckGeometries(22,6),
        trucks:mergeGeometries(parts),
        wheel:new T.LatheGeometry(profile.map(([r,x])=>new T.Vector2(r,x)),12).rotateZ(-Math.PI/2)
      };
    }
    reduced=next;
    deckTop.geometry=next?coarse.topGeom:topGeom;
    deckBottom.geometry=next?coarse.bottomGeom:bottomGeom;
    deckEdge.geometry=next?coarse.edgeGeom:edgeGeom;
    trucks.geometry=next?coarse.trucks:fullTrucks;
    for (const mesh of tires) mesh.geometry=next?coarse.wheel:wheelGeom;
    for (const mesh of fineHardware) mesh.visible=!next;
  }
  return { root, wheels, setDistance };
}
