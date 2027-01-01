import * as THREE from 'three';

const X_MIN = -130;
const X_MAX = 145;
const FOG_NIGHT = new THREE.Color(0x4b4d6b);

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function arcZ(u, zCenter, zEdge) {
  const s = 2 * u - 1;
  return zCenter + (zEdge - zCenter) * s * s;
}

function arcX(u) {
  // Camera at z=22 looks toward +Z, so camera-left is +X (u=0) and camera-right is -X (u=1).
  return X_MAX + (X_MIN - X_MAX) * u;
}

function makeArcStrip(zCenter, zEdge, yMin, yMax, segs = 40) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array((segs + 1) * 2 * 3);
  const uv = new Float32Array((segs + 1) * 2 * 2);
  const idx = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const x = arcX(u);
    const z = arcZ(u, zCenter, zEdge);
    const p = i * 6;
    const t = i * 4;
    pos[p] = x; pos[p + 1] = yMin; pos[p + 2] = z;
    pos[p + 3] = x; pos[p + 4] = yMax; pos[p + 5] = z;
    uv[t] = u; uv[t + 1] = 0;
    uv[t + 2] = u; uv[t + 3] = 1;
    if (i < segs) {
      const a = i * 2;
      idx.push(a, a + 2, a + 3, a, a + 3, a + 1);
    }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function makeTexture(canvas) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function paintHillsTexture(rng) {
  const W = 2048;
  const H = 256;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  const yFromMeters = (m) => H - ((m + 0.4) / 22.4) * H;

  const ridgeHeight = (u, far) => {
    const edgeFade = Math.sin(Math.min(1, Math.max(0, u)) * Math.PI);
    const harborDip = 1 - 0.46 * Math.exp(-Math.pow((u - 0.50) / 0.14, 2));
    const base = far
      ? 9.5 + 4.4 * Math.sin(u * 9.5 + 0.7) + 2.6 * Math.sin(u * 21.0 - 1.1) + 1.4 * Math.cos(u * 37.0 + 0.4)
      : 6.2 + 3.1 * Math.sin(u * 12.2 - 0.5) + 1.8 * Math.cos(u * 26.5 + 1.3) + 0.9 * Math.sin(u * 48.0);
    return Math.max(1.2, base * harborDip * (0.35 + 0.65 * Math.pow(edgeFade, 0.45)));
  };

  // Far misty ridge
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let i = 0; i <= 256; i++) {
    const u = i / 256;
    ctx.lineTo(u * W, yFromMeters(ridgeHeight(u, true)));
  }
  ctx.lineTo(W, H);
  ctx.closePath();
  const gFar = ctx.createLinearGradient(0, yFromMeters(20), 0, H);
  gFar.addColorStop(0, 'rgba(34, 41, 66, 0.88)');
  gFar.addColorStop(0.68, 'rgba(26, 33, 56, 0.95)');
  gFar.addColorStop(1, 'rgba(22, 28, 48, 0.98)');
  ctx.fillStyle = gFar;
  ctx.fill();

  // Closer coastal foothills
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let i = 0; i <= 256; i++) {
    const u = i / 256;
    ctx.lineTo(u * W, yFromMeters(ridgeHeight(u, false)));
  }
  ctx.lineTo(W, H);
  ctx.closePath();
  const gNear = ctx.createLinearGradient(0, yFromMeters(13), 0, H);
  gNear.addColorStop(0, 'rgba(21, 27, 47, 0.94)');
  gNear.addColorStop(1, 'rgba(14, 19, 36, 0.99)');
  ctx.fillStyle = gNear;
  ctx.fill();

  // Sparse hillside road & villa pinpricks
  for (let i = 0; i < 65; i++) {
    const u = 0.06 + rng() * 0.88;
    const hMax = ridgeHeight(u, false) * 0.68;
    if (hMax < 2.2) continue;
    const yM = 1.6 + rng() * (hMax - 1.6);
    const px = u * W;
    const py = yFromMeters(yM);
    ctx.fillStyle = rng() < 0.82 ? 'rgba(255, 206, 138, 0.65)' : 'rgba(255, 232, 192, 0.55)';
    ctx.fillRect(px, py, 1.8, 1.4);
  }

  return makeTexture(canvas);
}

function drawBuilding(ctx, x, yBase, w, h, rng, style) {
  const topY = yBase - h;
  const shade = 14 + Math.floor(rng() * 14);
  const grad = ctx.createLinearGradient(0, topY, 0, yBase);
  grad.addColorStop(0, `rgb(${shade + 5}, ${shade + 10}, ${shade + 26})`);
  grad.addColorStop(1, `rgb(${shade - 2}, ${shade + 2}, ${shade + 14})`);
  ctx.fillStyle = grad;
  ctx.fillRect(x, topY, w, h);

  // Subtle architectural setbacks & crown profiles
  if (style === 'tower') {
    const crownH = Math.max(4, h * 0.08);
    const inset = Math.max(2, w * 0.18);
    ctx.fillRect(x + inset, topY - crownH, w - inset * 2, crownH);
    ctx.fillStyle = `rgb(${shade + 10}, ${shade + 15}, ${shade + 32})`;
    ctx.fillRect(x + w * 0.5 - 0.8, topY - crownH - h * 0.09, 1.6, h * 0.09);
    // Subtle restrained warm crown glow band
    ctx.fillStyle = 'rgba(255, 214, 150, 0.42)';
    ctx.fillRect(x + inset + 1, topY - crownH + 2, Math.max(1, w - inset * 2 - 2), 1.4);
  } else if (rng() < 0.45 && w > 12) {
    const stepW = w * (0.45 + rng() * 0.35);
    const stepH = 2 + rng() * 5;
    const stepX = x + (w - stepW) * (0.2 + rng() * 0.6);
    ctx.fillRect(stepX, topY - stepH, stepW, stepH);
  }

  // A shaded return and a thin parapet keep adjoining blocks distinct.
  const office=style==='tower';
  const cool=office || Math.sin(x*.37+h*.12)>.73;
  ctx.fillStyle='rgba(4,12,28,.33)';
  ctx.fillRect(x+w*.78,topY,w*.22,h);
  ctx.fillStyle='rgba(179,190,203,.19)';
  ctx.fillRect(x,topY,w,1);
  // Warm apartments and cooler work floors
  const colStep = style === 'tower' ? 4.2 : 4.8 + rng() * 1.4;
  const rowStep = style === 'low' ? 6.0 : 5.4 + rng() * 1.2;
  const marginX = Math.max(2, w * 0.12);
  const cols = Math.max(1, Math.floor((w - marginX * 2) / colStep));
  const rows = Math.max(1, Math.floor((h - 8) / rowStep));
  const occupancy = style === 'tower' ? 0.30 : (style === 'low' ? 0.34 : 0.24 + rng() * 0.16);
  const palette = ['#ffd99a', '#ffbe6e', '#ffe8be', '#f2a858', '#d2e2f2'];

  for (let r = 0; r < rows; r++) {
    const occupied=office&&r%6===2;
    const rowBias = (occupied ? 1.85 : .65) + .50 * rng();
    const wy = topY + 4 + r * rowStep;
    if (wy > yBase - 4) break;
    for (let c = 0; c < cols; c++) {
      if (rng() > occupancy * rowBias) {
        ctx.fillStyle='rgba(7,15,28,.64)';
        ctx.fillRect(x+marginX+c*colStep,wy,2.3,1.9);
        continue;
      }
      const wx = x + marginX + c * colStep;
      const isCool = rng() < (cool ? .72 : .09);
      ctx.fillStyle = isCool ? palette[4] : palette[Math.floor(rng() * 4)];
      ctx.globalAlpha = (.44 + rng()*.55)*(c===cols-1?.78:1);
      const winW = rng() < 0.22 ? Math.min(3.4, colStep - 1.4) : 2.0;
      ctx.fillRect(wx, wy, winW, occupied?2.4:1.85);
      ctx.globalAlpha *= .13;
      ctx.fillRect(wx-.85,wy-.8,winW+1.7,3.7);
      ctx.globalAlpha = 1;
    }
  }
  ctx.globalAlpha = 1;
}

function paintBackSkyline(rng, beacons) {
  const W = 2048;
  const H = 320;
  const yMin = -0.3;
  const yMax = 18.5;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  const pxPerM = H / (yMax - yMin);
  const yBase = H - ((0 - yMin) / (yMax - yMin)) * H;

  // Natural nonuniform urban clusters with harbor gaps
  const clusters = [
    { u0: 0.06, u1: 0.21, minH: 3.4, maxH: 8.8, count: 16 },
    { u0: 0.27, u1: 0.45, minH: 4.2, maxH: 11.0, count: 22 },
    { u0: 0.55, u1: 0.74, minH: 4.0, maxH: 10.6, count: 23 },
    { u0: 0.81, u1: 0.94, minH: 3.0, maxH: 7.8, count: 13 },
  ];

  // Back fill mid-rise silhouettes first
  for (const cl of clusters) {
    for (let i = 0; i < cl.count; i++) {
      const t = (i + 0.15 + rng() * 0.7) / cl.count;
      const u = cl.u0 + t * (cl.u1 - cl.u0);
      const envelope = Math.sin(t * Math.PI);
      const hM = cl.minH + (cl.maxH - cl.minH) * (0.25 + 0.75 * envelope) * (0.72 + rng() * 0.35);
      const wPx = 11 + rng() * 19;
      drawBuilding(ctx, u * W - wPx * 0.5, yBase, wPx, hM * pxPerM, rng, 'mid');
    }
  }

  // Sparse slender landmark towers (~13..17m)
  const landmarks = [
    { u: 0.365, hM: 15.8, wPx: 18 },
    { u: 0.635, hM: 14.8, wPx: 17 },
    { u: 0.695, hM: 12.8, wPx: 15 },
  ];
  for (const lm of landmarks) {
    drawBuilding(ctx, lm.u * W - lm.wPx * 0.5, yBase, lm.wPx, lm.hM * pxPerM, rng, 'tower');
    beacons.push({
      u: lm.u,
      y: lm.hM * 1.09,
      z: arcZ(lm.u, 136, 127) - 0.2,
      color: [1.0, 0.28, 0.22],
      size: 11.5,
      phase: rng() * Math.PI * 2,
      speed: 1.25 + rng() * 0.6,
    });
  }

  // One distant hilltop mast beacon behind the left cluster
  beacons.push({
    u: 0.18,
    y: 16.4,
    z: arcZ(0.18, 146, 136) - 0.3,
    color: [1.0, 0.30, 0.24],
    size: 9.5,
    phase: rng() * Math.PI * 2,
    speed: 1.1,
  });

  return makeTexture(canvas);
}

function paintFrontWaterfront(rng, reflLights, beacons) {
  const W = 2048;
  const H = 256;
  const yMin = -0.3;
  const yMax = 8.5;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  const pxPerM = H / (yMax - yMin);
  const yBase = H - ((0 - yMin) / (yMax - yMin)) * H;

  const quays = [
    { u0: 0.05, u1: 0.22, lowCount: 11, lamps: 10 },
    { u0: 0.26, u1: 0.46, lowCount: 15, lamps: 14 },
    { u0: 0.54, u1: 0.75, lowCount: 16, lamps: 15 },
    { u0: 0.80, u1: 0.94, lowCount: 9, lamps: 8 },
  ];

  for (const q of quays) {
    const x0 = q.u0 * W;
    const x1 = q.u1 * W;
    // Seawall & quay embankment
    ctx.fillStyle = 'rgb(11, 15, 29)';
    ctx.fillRect(x0, yBase - 1.15 * pxPerM, x1 - x0, 1.35 * pxPerM);

    // Low-rise waterfront structures & ferry sheds
    for (let i = 0; i < q.lowCount; i++) {
      const u = q.u0 + ((i + 0.2 + rng() * 0.6) / q.lowCount) * (q.u1 - q.u0);
      const hM = 2.0 + rng() * 3.8;
      const wPx = 14 + rng() * 26;
      drawBuilding(ctx, u * W - wPx * 0.5, yBase - 0.6 * pxPerM, wPx, hM * pxPerM, rng, 'low');
      if (rng() < 0.65) {
        reflLights.push({ u, width: 0.005 + rng() * 0.006, strength: 0.22 + rng() * 0.25, warm: 0.85 });
      }
    }

    // Spaced warm promenade & pier lamps
    for (let i = 0; i < q.lamps; i++) {
      const u = q.u0 + ((i + 0.5) / q.lamps) * (q.u1 - q.u0);
      const lx = u * W;
      const ly = yBase - (1.25 + rng() * 0.35) * pxPerM;
      const rad = 5 + rng() * 3;
      const glow = ctx.createRadialGradient(lx, ly, 0.5, lx, ly, rad);
      glow.addColorStop(0, 'rgba(255, 224, 158, 0.95)');
      glow.addColorStop(0.35, 'rgba(255, 178, 92, 0.45)');
      glow.addColorStop(1, 'rgba(255, 150, 68, 0.0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, ly, rad, 0, Math.PI * 2);
      ctx.fill();

      reflLights.push({ u, width: 0.0022 + rng() * 0.0018, strength: 0.45 + rng() * 0.4, warm: 1.0 });
    }

    // Harbor mouth navigation beacon at quay ends
    for (const endU of [q.u0, q.u1]) {
      const isHarborMouth = endU > 0.42 && endU < 0.58;
      if (isHarborMouth || rng() < 0.55) {
        beacons.push({
          u: endU,
          y: isHarborMouth ? 2.8 : 2.1,
          z: arcZ(endU, 126, 119) - 0.25,
          color: isHarborMouth ? (endU < 0.5 ? [0.46, 0.88, 0.68] : [1.0, 0.72, 0.34]) : [1.0, 0.76, 0.40],
          size: isHarborMouth ? 10.5 : 8.0,
          phase: rng() * Math.PI * 2,
          speed: 1.5 + rng() * 0.8,
        });
      }
    }
  }

  return makeTexture(canvas);
}

function paintReflectionTexture(reflLights) {
  const W = 1024;
  const H = 64;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'lighter';

  for (const l of reflLights) {
    const cx = l.u * W;
    const hw = Math.max(1.5, l.width * W);
    const len = H * (0.45 + l.strength * 0.52);
    const g = ctx.createLinearGradient(0, 0, 0, len);
    const r = 255;
    const gr = Math.round(176 + l.warm * 34);
    const b = Math.round(92 + (1 - l.warm) * 45);
    g.addColorStop(0, `rgba(${r},${gr},${b},${(0.55 * l.strength).toFixed(3)})`);
    g.addColorStop(0.45, `rgba(${r},${gr - 20},${b - 18},${(0.28 * l.strength).toFixed(3)})`);
    g.addColorStop(1, `rgba(${r},${gr - 30},${b - 25},0)`);
    ctx.fillStyle = g;

    const xg = ctx.createRadialGradient(cx, len * 0.22, 0.5, cx, len * 0.22, hw * 2.2);
    xg.addColorStop(0, `rgba(${r},${gr},${b},${(0.42 * l.strength).toFixed(3)})`);
    xg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillRect(cx - hw * 0.65, 0, hw * 1.3, len);
    ctx.fillStyle = xg;
    ctx.fillRect(cx - hw * 2.2, 0, hw * 4.4, len);
  }
  ctx.globalCompositeOperation = 'source-over';
  const tex = makeTexture(canvas);
  tex.flipY = false;
  return tex;
}

const PANORAMA_VERT = /* glsl */ `
varying vec2 vUv;
varying float vHeight;
void main() {
  vUv = uv;
  vHeight = position.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const PANORAMA_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uTime, uNight, uRain, uMistBase, uLightGain, shoreFade;
uniform vec3 mist;
uniform float fogLevel;
varying vec2 vUv;
varying float vHeight;

void main() {
  vec4 tex = texture2D(uMap, vUv);
  if (tex.a < 0.01) discard;

  // Built-in Exp2-calibrated mist coloring (fog:false so tiny warm lights survive density 0.0105)
  vec3 fogCol = mist;
  vec3 nightSil = vec3(0.085, 0.105, 0.185);
  vec3 duskSil = vec3(0.24, 0.23, 0.30);
  vec3 baseSil = mix(duskSil, nightSil, uNight);

  float lum = max(tex.r, max(tex.g, tex.b));
  float warmness = clamp((tex.r - tex.b) * 2.2, 0.0, 1.0);
  float emissive = smoothstep(.26, .66, lum);

  // Subtle low-chroma mist gradient stronger near the water horizon
  float horizon = 1.-smoothstep(.0,1.28,vHeight);
  float lowMist = .16*(1.-smoothstep(.0,5.2,vHeight))+.11*horizon;
  // A shallow bank of sea mist breaks up the quays without tinting
  // the whole hillside. Its advance slows in the more distant layers.
  float depth = smoothstep(.46,.74,uMistBase);
  float phase = vUv.x*38.0 + uTime*mix(.039,.012,depth);
  float bank = .5+.32*sin(phase)+.18*sin(phase*2.31+uMistBase*13.);
  float rise = 1.4 + 3.2*bank + 1.9*uRain;
  float drift = (1.-smoothstep(.0,rise,vHeight))*(.035+.09*bank);
  float summit = smoothstep(3.5,16.,vHeight);
  float mistAmt = clamp(uMistBase+lowMist+drift+uRain*.15-.14*summit,0.,.92);

  vec3 aerial=mix(fogCol*vec3(.85,.89,.97),fogCol*vec3(.93,1.,1.09),depth);
  vec3 bodyCol = mix(tex.rgb * 0.55 + baseSil * 0.45, aerial * mix(.92,.75,uNight), mistAmt);

  // Gentle organic shimmer on distant warm windows
  float twinkle = 0.92 + 0.08 * sin(uTime * 1.4 + vUv.x * 310.0 + vUv.y * 95.0);
  vec3 lightTint = mix(vec3(.81,.91,1.),vec3(1.,.86,.68),warmness);
  float lightVis = mix(0.32, 1.0, uNight) * mix(1.0, 0.74, uRain) * uLightGain * twinkle * (1.-drift);
  vec3 lightCol = mix(fogCol * 0.75, tex.rgb * lightTint * 1.15, 0.78) * lightVis;

  vec3 col = mix(bodyCol, max(bodyCol, lightCol), emissive);
  float edgeFade = smoothstep(.0,.065,min(vUv.x,1.-vUv.x));
  col=mix(col,fogCol,.43*horizon+.24*(1.-edgeFade));
  edgeFade*=smoothstep(-.26,.055,vHeight);
  gl_FragColor = vec4(mix(col,mist,fogLevel), tex.a * edgeFade*(1.-fogLevel)*shoreFade);
}
`;

// Sample on the sea itself. The same slope that deflects the sky reflection
// moves the ribbons sideways and changes their footprint across the wind.
export const shoreReflection = /* glsl */ `
uniform sampler2D shoreMap;
vec3 reflectedShore(vec2 p,vec3 V,vec2 slope,float night,float rain){
  const float span = ${(X_MAX-X_MIN).toFixed(1)};
  float u = (${X_MAX.toFixed(1)}-p.x)/span;
  float gap = 126.-7.*(2.*u-1.)*(2.*u-1.)-p.y;
  float bearing = clamp(-V.x/max(.18,-V.z),-1.7,1.7);
  u -= bearing*max(gap,0.)/span;
  float arc = (2.*u-1.)*(2.*u-1.);
  float v = (126.-7.*arc-p.y)/mix(18.,8.,arc);
  if(v<0.||v>1.||u<=0.||u>=1.)return vec3(0.);
  vec2 wind = vec2(slope.x-bearing*slope.y,slope.y+bearing*slope.x);
  float broken = clamp(.53+wind.y*34.,.12,1.);
  float reach = .2+v*.8;
  float spread = (.00055+min(.006,abs(wind.x)*.28)+rain*.0014)*reach;
  vec2 tc = vec2(u+wind.x*reach*.31,v);
  vec4 core = textureLod(shoreMap,tc,.0);
  vec4 left = textureLod(shoreMap,tc-vec2(spread,0.),.0);
  vec4 right = textureLod(shoreMap,tc+vec2(spread,0.),.0);
  vec3 light = .52*core.rgb*core.a+.24*(left.rgb*left.a+right.rgb*right.a);
  float mask = smoothstep(.0,.055,v)*(1.-smoothstep(.45,.99,v));
  return light*mask*broken*mix(.45,1.54,night)*mix(1.,.68,rain);
}
`;

const BEACON_VERT = /* glsl */ `
attribute vec3 aColor;
attribute float aSize, aPhase, aSpeed;
uniform float uTime, uNight, uRain, fogLevel;
varying vec3 vColor;
varying float vPulse;

void main() {
  float wave = 0.5 + 0.5 * sin(uTime * aSpeed + aPhase);
  vPulse = (0.18 + 0.82 * pow(wave, 2.4)) * uNight*(1.-fogLevel) * mix(1.0, 0.78, uRain);
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = clamp(aSize * (210.0 / max(-mv.z, 1.0)) * (0.85 + 0.25 * wave), 3.0, 22.0);
  gl_Position = projectionMatrix * mv;
}
`;

const BEACON_FRAG = /* glsl */ `
uniform float shoreFade;
varying vec3 vColor;
varying float vPulse;

void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float core = exp(-d * d * 10.5);
  float halo = exp(-d * d * 2.6) * 0.42;
  float intensity = (core + halo) * vPulse;
  gl_FragColor = vec4(vColor * (1.15 * core + 0.85 * halo) * vPulse, intensity*shoreFade);
}
`;

function makePanoramaMat(map, shared, mistBase, lightGain) {
  return new THREE.ShaderMaterial({
    vertexShader: PANORAMA_VERT,
    fragmentShader: PANORAMA_FRAG,
    uniforms: {
      shoreFade:shared.shoreFade,
      uMap: { value: map },
      uTime: shared.uTime,
      uNight: shared.uNight,
      uRain: shared.uRain,
      fogLevel: shared.fogLevel,
      uMistBase: { value: mistBase },
      uLightGain: { value: lightGain },
      mist: shared.mist,
    },
    transparent: true,
    depthWrite: false,
    fog: false,
  });
}

function makeBeaconsMesh(beacons, shared) {
  const n = beacons.length;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const size = new Float32Array(n);
  const phase = new Float32Array(n);
  const speed = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const b = beacons[i];
    pos[i * 3] = arcX(b.u);
    pos[i * 3 + 1] = b.y;
    pos[i * 3 + 2] = b.z;
    col[i * 3] = b.color[0];
    col[i * 3 + 1] = b.color[1];
    col[i * 3 + 2] = b.color[2];
    size[i] = b.size;
    phase[i] = b.phase;
    speed[i] = b.speed;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  geo.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1));

  const mat = new THREE.ShaderMaterial({
    vertexShader: BEACON_VERT,
    fragmentShader: BEACON_FRAG,
    uniforms: {
      shoreFade:shared.shoreFade,
      uTime: shared.uTime,
      uNight: shared.uNight,
      uRain: shared.uRain,
      fogLevel: shared.fogLevel,
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });

  const pts = new THREE.Points(geo, mat);
  pts.renderOrder = -3;
  pts.frustumCulled = false;
  return pts;
}

export function addDistantShore(group, uniforms, shoreMap) {
  const rng = makeRng(20261224);
  const shared = {
    shoreFade:uniforms?.shoreFade??{value:1},
    uTime: { value: 0 },
    mist: uniforms?.mist??{value:FOG_NIGHT},
    fogLevel: uniforms?.fogLevel??{value:0},
    uNight: uniforms?.night && typeof uniforms.night === 'object' ? uniforms.night : { value: uniforms?.night ?? 1 },
    uRain: uniforms?.rain && typeof uniforms.rain === 'object' ? uniforms.rain : { value: uniforms?.rain ?? 0 },
  };

  const beacons = [];
  const reflLights = [];

  // 1. Distant rolling hills behind skyline (z=136..146)
  const hillsMesh = new THREE.Mesh(
    makeArcStrip(146, 136, -0.4, 22.0, 44),
    makePanoramaMat(paintHillsTexture(rng), shared, 0.72, 0.55)
  );
  hillsMesh.renderOrder = -6;

  // 2. Mid-rise skyline clusters & sparse slender landmark towers (z=127..136)
  const backMesh = new THREE.Mesh(
    makeArcStrip(136, 127, -0.3, 18.5, 44),
    makePanoramaMat(paintBackSkyline(rng, beacons), shared, 0.58, 0.92)
  );
  backMesh.renderOrder = -5;

  // 3. Waterfront seawall, low-rise quay & warm pier lamps (z=119..126)
  const frontMesh = new THREE.Mesh(
    makeArcStrip(126, 119, -0.3, 8.5, 44),
    makePanoramaMat(paintFrontWaterfront(rng, reflLights, beacons), shared, 0.48, 1.0)
  );
  frontMesh.renderOrder = -4;

  if(shoreMap)shoreMap.value=paintReflectionTexture(reflLights);

  // 4. Sparse breathing aviation & harbor-mouth beacons
  const beaconsMesh = makeBeaconsMesh(beacons, shared);

  const shoreGroup = new THREE.Group();
  shoreGroup.name = 'distantShore';
  shoreGroup.add(hillsMesh, backMesh, frontMesh, beaconsMesh);
  group.add(shoreGroup);

  return function update(time) {
    shared.uTime.value = time;
    shoreGroup.visible=shared.shoreFade.value>0;
  };
}
