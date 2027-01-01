import {houseName,drawHomeSign} from './homeSign.js'
import {finishSign,oldPaint,reflectiveSign} from './signFinish.js';
import {scanFixture} from './fixtureScans.js'
import * as THREE from 'three';

const PALETTE = {
  navy: '#16283e',
  navyLight: '#1f3a59',
  cream: '#f4ead5',
  creamWarm: '#ead8b8',
  seaGreen: '#2a8274',
  seaGreenLight: '#3ea090',
  redOrange: '#d8522d',
  gold: '#cfa056',
};

const FONT = '"Microsoft YaHei", "PingFang SC", sans-serif';
const ATLAS_SIZE = 2048;

export const WAREHOUSES = [
  {
    x: -25.09,
    topY: 6.8,
    downY: 5.82,
    downW: 6.0,
    main: {
      title: '丰城渔港',
      sub: 'FENGCHENG PORT · 渔政码头',
      stamp: '港',
      theme: 'navy',
      accent: PALETTE.redOrange,
      y: 4.95,
      w: 5.0,
      h: 1.1,
      rect: [16, 16, 1000, 220],
    },
    bay: {
      num: '01',
      label: '泊位',
      sub: 'BAY 01',
      bg: PALETTE.seaGreen,
      fg: PALETTE.cream,
      xOff: -4.4,
      y: 4.35,
      w: 1.26,
      h: 0.88,
      rect: [1704, 16, 320, 220],
    },
    side: {
      kind: 'vert',
      text: '渔获交易',
      bg: PALETTE.cream,
      fg: PALETTE.navy,
      accent: PALETTE.redOrange,
      xOff: 4.45,
      y: 4.25,
      w: 0.62,
      h: 1.65,
      rect: [16, 1200, 220, 620],
    },
  },
  {
    x: -6.54,
    topY: 7.4,
    downY: 5.84,
    downW: 5.6,
    main: {
      title: '海货冷库',
      sub: 'COLD STORAGE · 冰鲜直供',
      stamp: '鲜',
      theme: 'cream',
      accent: PALETTE.seaGreen,
      y: 5.0,
      w: 4.8,
      h: 1.06,
      rect: [16, 252, 1000, 220],
    },
    bay: {
      num: '02',
      label: '泊位',
      sub: 'BAY 02',
      bg: PALETTE.redOrange,
      fg: PALETTE.cream,
      xOff: 4.35,
      y: 4.4,
      w: 1.26,
      h: 0.88,
      rect: [1704, 252, 320, 220],
    },
    side: {
      kind: 'horiz',
      text: '零下18℃ 冰鲜库',
      bg: PALETTE.navy,
      fg: PALETTE.cream,
      accent: PALETTE.seaGreenLight,
      xOff: -3.95,
      y: 3.85,
      w: 1.76,
      h: 0.68,
      rect: [740, 1200, 520, 200],
    },
  },
  {
    x: 12.58,
    topY: 7.08,
    downY: 5.82,
    downW: 5.8,
    main: {
      title: '远航船务',
      sub: 'YUANHANG SHIPPING · 港务调度',
      stamp: '航',
      theme: 'navy',
      accent: PALETTE.gold,
      y: 4.95,
      w: 5.0,
      h: 1.1,
      rect: [16, 488, 1000, 220],
    },
    bay: {
      num: '03',
      label: '泊位',
      sub: 'BAY 03',
      bg: PALETTE.cream,
      fg: PALETTE.navy,
      xOff: -4.4,
      y: 4.35,
      w: 1.26,
      h: 0.88,
      rect: [1704, 488, 320, 220],
    },
    side: {
      kind: 'vert',
      text: '海事补给',
      bg: PALETTE.navy,
      fg: PALETTE.cream,
      accent: PALETTE.seaGreenLight,
      xOff: 4.45,
      y: 4.25,
      w: 0.62,
      h: 1.65,
      rect: [256, 1200, 220, 620],
    },
  },
  {
    x: 30.23,
    topY: 8.3,
    downY: 5.86,
    downW: 6.0,
    main: {
      title: '海风渔具',
      sub: 'HAIFENG TACKLE · 垂钓用品',
      stamp: '钓',
      theme: 'seaGreen',
      accent: PALETTE.redOrange,
      y: 5.0,
      w: 5.0,
      h: 1.1,
      rect: [16, 724, 1000, 220],
    },
    bay: {
      num: '04',
      label: '泊位',
      sub: 'BAY 04',
      bg: PALETTE.redOrange,
      fg: PALETTE.cream,
      xOff: -4.4,
      y: 4.35,
      w: 1.26,
      h: 0.88,
      rect: [1704, 724, 320, 220],
    },
    side: {
      kind: 'horiz',
      text: '活饵 · 钓竿',
      bg: PALETTE.cream,
      fg: PALETTE.navy,
      accent: PALETTE.redOrange,
      xOff: 4.0,
      y: 3.85,
      w: 1.76,
      h: 0.68,
      rect: [740, 1420, 520, 200],
    },
    fascia: {
      text: '丰港四号仓 · WAREHOUSE 04',
      y: 6.95,
      w: 3.1,
      h: 0.78,
      rect: [1290, 1200, 720, 180],
    },
  },
  {
    x: 49.35,
    topY: 8.5,
    downY: 10.96,
    downW: 9.66,
    home: true,
    main: {title:houseName, y:9.75, w:9.2, h:2.02, rect:[16,960,1000,220]},
  },
];

const PIERS = [
  { px: -22, name: '西栈桥', sub: 'WEST PIER', rect: [1040, 16, 640, 320] },
  { px: 2, name: '中央栈桥', sub: 'CENTRAL PIER', rect: [1040, 352, 640, 320] },
  { px: 28, name: '东栈桥', sub: 'EAST PIER', rect: [1040, 688, 640, 320] },
];

function mergeGeos(geos) {
  let totalVerts = 0;
  let totalIndices = 0;
  for (const g of geos) {
    const pos = g.attributes.position;
    totalVerts += pos.count;
    totalIndices += g.index ? g.index.count : pos.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const IndexArray = totalVerts > 65535 ? Uint32Array : Uint16Array;
  const indices = new IndexArray(totalIndices);

  let vOff = 0;
  let iOff = 0;
  for (const g of geos) {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    const count = pos.count;

    positions.set(pos.array, vOff * 3);
    normals.set(norm.array, vOff * 3);
    uvs.set(uv.array, vOff * 2);

    if (g.index) {
      const idx = g.index.array;
      for (let i = 0; i < idx.length; i++) indices[iOff + i] = idx[i] + vOff;
      iOff += idx.length;
    } else {
      for (let i = 0; i < count; i++) indices[iOff + i] = vOff + i;
      iOff += count;
    }
    vOff += count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

function makeAtlasPlane(w, h, rect) {
  const geo = new THREE.PlaneGeometry(w, h);
  const [rx, ry, rw, rh] = rect;
  const u0 = (rx + 1) / ATLAS_SIZE;
  const u1 = (rx + rw - 1) / ATLAS_SIZE;
  const vTop = 1 - (ry + 1) / ATLAS_SIZE;
  const vBot = 1 - (ry + rh - 1) / ATLAS_SIZE;

  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, u0 + u * (u1 - u0), vBot + v * (vTop - vBot));
  }
  return geo;
}

function drawVintageBorder(ctx, x, y, w, h, stroke, inset = 12) {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 4;
  ctx.strokeRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
  ctx.lineWidth = 2;
  ctx.strokeRect(x + inset + 7, y + inset + 7, w - (inset + 7) * 2, h - (inset + 7) * 2);

  // Corner rivet dots
  ctx.fillStyle = stroke;
  const r = 4.5;
  const o = inset + 16;
  for (const [cx, cy] of [
    [x + o, y + o],
    [x + w - o, y + o],
    [x + o, y + h - o],
    [x + w - o, y + h - o],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFishIcon(ctx, cx, cy, scale, bodyColor, accentColor) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Tail fin
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.moveTo(-28, 0);
  ctx.lineTo(-52, -22);
  ctx.quadraticCurveTo(-44, 0, -52, 22);
  ctx.closePath();
  ctx.fill();

  // Dorsal fin
  ctx.beginPath();
  ctx.moveTo(-10, -18);
  ctx.quadraticCurveTo(4, -36, 18, -16);
  ctx.closePath();
  ctx.fill();

  // Body
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.moveTo(46, 0);
  ctx.quadraticCurveTo(18, -28, -32, 0);
  ctx.quadraticCurveTo(18, 28, 46, 0);
  ctx.closePath();
  ctx.fill();

  // Gill curve
  ctx.strokeStyle = PALETTE.navy;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(16, 0, 12, Math.PI * 0.72, Math.PI * 1.28);
  ctx.stroke();

  // Eye
  ctx.fillStyle = PALETTE.navy;
  ctx.beginPath();
  ctx.arc(27, -4, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Subtle wave below fish
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-42, 30);
  ctx.quadraticCurveTo(-22, 22, -2, 30);
  ctx.quadraticCurveTo(18, 38, 38, 30);
  ctx.stroke();

  ctx.restore();
}

function drawMainSign(ctx, m) {
  const [x, y, w, h] = m.rect;
  const bg =
    m.theme === 'cream'
      ? PALETTE.cream
      : m.theme === 'seaGreen'
        ? PALETTE.seaGreen
        : PALETTE.navy;
  const fg = m.theme === 'cream' ? PALETTE.navy : PALETTE.cream;
  const subFg = m.theme === 'cream' ? PALETTE.seaGreen : PALETTE.creamWarm;

  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);

  // Subtle top/bottom vintage band
  ctx.fillStyle = m.accent;
  ctx.fillRect(x, y, w, 10);
  ctx.fillRect(x, y + h - 10, w, 10);

  drawVintageBorder(ctx, x, y, w, h, m.theme === 'cream' ? PALETTE.navy : PALETTE.gold, 16);

  // Left nautical wave / anchor emblem
  ctx.save();
  ctx.strokeStyle = m.accent;
  ctx.lineWidth = 4;
  const ex = x + 96;
  const ey = y + h * 0.5;
  ctx.beginPath();
  ctx.arc(ex, ey, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(ex, ey - 20);
  ctx.lineTo(ex, ey + 20);
  ctx.moveTo(ex - 16, ey - 6);
  ctx.lineTo(ex + 16, ey - 6);
  ctx.moveTo(ex - 18, ey + 10);
  ctx.quadraticCurveTo(ex, ey + 26, ex + 18, ey + 10);
  ctx.stroke();
  ctx.restore();

  // Main Chinese title
  ctx.fillStyle = fg;
  ctx.font = `bold 86px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(m.title, x + w * 0.49, y + h * 0.43);

  // Subtitle
  ctx.fillStyle = subFg;
  ctx.font = `bold 24px ${FONT}`;
  ctx.fillText(m.sub, x + w * 0.49, y + h * 0.78);

  // Vintage red-orange square seal on right
  const sx = x + w - 128;
  const sy = y + h * 0.5 - 38;
  ctx.fillStyle = PALETTE.redOrange;
  ctx.fillRect(sx, sy, 76, 76);
  ctx.strokeStyle = PALETTE.cream;
  ctx.lineWidth = 3;
  ctx.strokeRect(sx + 6, sy + 6, 64, 64);
  ctx.fillStyle = PALETTE.cream;
  ctx.font = `bold 44px ${FONT}`;
  ctx.fillText(m.stamp, sx + 38, sy + 40);
}

function drawBaySign(ctx, b) {
  const [x, y, w, h] = b.rect;
  ctx.fillStyle = b.bg;
  ctx.fillRect(x, y, w, h);
  drawVintageBorder(ctx, x, y, w, h, b.fg, 10);

  ctx.fillStyle = b.fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold 84px ${FONT}`;
  ctx.fillText(b.num, x + w * 0.5, y + h * 0.39);

  ctx.font = `bold 34px ${FONT}`;
  ctx.fillText(`${b.label} · ${b.sub}`, x + w * 0.5, y + h * 0.76);
}

function drawSideSign(ctx, s) {
  const [x, y, w, h] = s.rect;
  ctx.fillStyle = s.bg;
  ctx.fillRect(x, y, w, h);
  drawVintageBorder(ctx, x, y, w, h, s.accent, 10);

  ctx.fillStyle = s.fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (s.kind === 'vert') {
    const chars = [...s.text];
    ctx.font = `bold 78px ${FONT}`;
    const step = (h - 110) / chars.length;
    chars.forEach((ch, idx) => {
      ctx.fillText(ch, x + w * 0.5, y + 65 + step * (idx + 0.5));
    });
  } else {
    ctx.font = `bold 52px ${FONT}`;
    ctx.fillText(s.text, x + w * 0.5, y + h * 0.52);
  }
}

function drawFasciaSign(ctx, f) {
  const [x, y, w, h] = f.rect;
  ctx.fillStyle = PALETTE.navyLight;
  ctx.fillRect(x, y, w, h);
  drawVintageBorder(ctx, x, y, w, h, PALETTE.creamWarm, 10);

  ctx.fillStyle = PALETTE.cream;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold 44px ${FONT}`;
  ctx.fillText(f.text, x + w * 0.5, y + h * 0.52);
}

function drawPierSign(ctx, p) {
  const [x, y, w, h] = p.rect;
  ctx.fillStyle = PALETTE.navy;
  ctx.fillRect(x, y, w, h);

  // Top sea-green header stripe + bottom red-orange accent
  ctx.fillStyle = PALETTE.seaGreen;
  ctx.fillRect(x, y, w, 24);
  ctx.fillStyle = PALETTE.redOrange;
  ctx.fillRect(x, y + h - 16, w, 16);

  drawVintageBorder(ctx, x, y, w, h, PALETTE.creamWarm, 14);

  // Fish icon on left
  drawFishIcon(ctx, x + 112, y + h * 0.52, 1.35, PALETTE.cream, PALETTE.seaGreenLight);

  // Divider line
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + 206, y + 48);
  ctx.lineTo(x + 206, y + h - 48);
  ctx.stroke();

  // Pier Chinese name
  ctx.fillStyle = PALETTE.cream;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `bold 78px ${FONT}`;
  ctx.fillText(p.name, x + 234, y + h * 0.36);

  // Fishing zone pill badge + label
  const bx = x + 234;
  const by = y + h * 0.62;
  ctx.fillStyle = PALETTE.redOrange;
  ctx.fillRect(bx, by, 188, 54);
  ctx.fillStyle = PALETTE.cream;
  ctx.font = `bold 36px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('垂钓区', bx + 94, by + 29);

  // English sub-label & directional chevron
  ctx.fillStyle = PALETTE.creamWarm;
  ctx.textAlign = 'left';
  ctx.font = `bold 24px ${FONT}`;
  ctx.fillText(`${p.sub} ▸`, bx + 202, by + 29);
}

function createSignAtlasTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = PALETTE.navy;
  ctx.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);

  for (const w of WAREHOUSES) {
    if (w.home) { drawHomeSign(ctx,w.main.rect); continue; }
    drawMainSign(ctx, w.main);
    drawBaySign(ctx, w.bay);
    drawSideSign(ctx, w.side);
    if (w.fascia) drawFasciaSign(ctx, w.fascia);
  }
  for (const p of PIERS) {
    drawPierSign(ctx, p);
  }

  for (const w of WAREHOUSES) {
    if (w.home) continue;
    for (const panel of [w.main, w.bay, w.side, w.fascia]) if (panel) finishSign(ctx,panel.rect);
  }
  for (const p of PIERS) finishSign(ctx,p.rect);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createWashTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0.0, 'rgba(255, 224, 168, 0.42)');
  g.addColorStop(0.35, 'rgba(255, 210, 145, 0.18)');
  g.addColorStop(1.0, 'rgba(255, 200, 130, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addFramedWallSign(x, y, w, h, rect, buckets) {
  // Warehouse wall is at z = -10 facing +Z; keep everything within z in [-9.90, -9.74]
  const frameDepth = 0.08;
  const frameZ = -9.84;

  const frame = new THREE.BoxGeometry(w + 0.12, h + 0.12, frameDepth);
  frame.translate(x, y, frameZ);
  buckets.navyMetal.push(frame);

  const topTrim = new THREE.BoxGeometry(w + 0.16, 0.04, 0.03);
  topTrim.translate(x, y + h * 0.5 + 0.06, frameZ + 0.04);
  buckets.accentTrim.push(topTrim);

  const botTrim = new THREE.BoxGeometry(w + 0.16, 0.04, 0.03);
  botTrim.translate(x, y - h * 0.5 - 0.06, frameZ + 0.04);
  buckets.accentTrim.push(botTrim);

  const face = makeAtlasPlane(w, h, rect);
  face.translate(x, y, frameZ + frameDepth * 0.5 + 0.005);
  buckets.signFaces.push(face);
}

export function addQuaySigns(group,uniforms) {
  const buckets = {
    navyMetal: [],
    accentTrim: [],
    emissiveStrips: [],
    washPlanes: [],
    signFaces: [],
  };

  // 1. Warehouse facade signage, bay identifiers, and warm strip downlights
  for (const wh of WAREHOUSES) {
    if(wh.home){
      // Keep the original full-size lightbox and cat illustration on
      // the roof parapet, with steel shoes above the window header.
      for(const dx of [-4.24,-2.1,0,2.1,4.24]){
        const leg=new THREE.BoxGeometry(.104,2.66,.15)
        leg.translate(wh.x+dx,9.54,-10.04)
        buckets.navyMetal.push(leg)
        const shoe=new THREE.BoxGeometry(.34,.12,.49)
        shoe.translate(wh.x+dx,8.26,-10.04)
        buckets.accentTrim.push(shoe)
      }
    }
    addFramedWallSign(wh.x, wh.main.y, wh.main.w, wh.main.h, wh.main.rect, buckets);
    if (wh.bay) addFramedWallSign(wh.x + wh.bay.xOff, wh.bay.y, wh.bay.w, wh.bay.h, wh.bay.rect, buckets);
    if (wh.side) addFramedWallSign(wh.x + wh.side.xOff, wh.side.y, wh.side.w, wh.side.h, wh.side.rect, buckets);
    if (wh.fascia) {
      addFramedWallSign(wh.x, wh.fascia.y, wh.fascia.w, wh.fascia.h, wh.fascia.rect, buckets);
    }

    // Warm strip downlight bar around y = 5.8 (within 0.12-0.26m of z = -10)
    const hood = new THREE.BoxGeometry(wh.downW, 0.08, 0.14);
    hood.translate(wh.x, wh.downY + 0.03, -9.81);
    buckets.navyMetal.push(hood);

    const visor = new THREE.BoxGeometry(wh.downW, 0.05, 0.03);
    visor.translate(wh.x, wh.downY - 0.02, -9.745);
    buckets.accentTrim.push(visor);

    for (const sx of [-wh.downW * 0.42, 0, wh.downW * 0.42]) {
      const bracket = new THREE.BoxGeometry(0.06, 0.12, 0.12);
      bracket.translate(wh.x + sx, wh.downY + 0.05, -9.83);
      buckets.navyMetal.push(bracket);
    }

    const diffuser = new THREE.BoxGeometry(wh.downW - 0.12, 0.03, 0.07);
    diffuser.translate(wh.x, wh.downY - 0.015, -9.805);
    buckets.emissiveStrips.push(diffuser);

    // Subtle warm wall-wash glow below downlight
    const wash = new THREE.PlaneGeometry(wh.downW + 0.4, 1.55);
    wash.translate(wh.x, wh.downY - 0.82, -9.89);
    buckets.washPlanes.push(wash);
  }

  // 2. Small pier wayfinding directional signs near shore (x = px + 2.1, z = 0.10, base y = 1.9, facing -Z)
  for (const pier of PIERS) {
    const sx = pier.px + 2.1;
    const sz = 0.1;
    const baseY = 1.9;
    const poleH = 1.62;

    // Base collar & slim vertical pole
    const baseCollar = new THREE.CylinderGeometry(0.065, 0.09, 0.12, 10);
    baseCollar.translate(sx, baseY + 0.06, sz);
    buckets.navyMetal.push(baseCollar);

    const pole = new THREE.CylinderGeometry(0.04, 0.045, poleH, 10);
    pole.translate(sx, baseY + poleH * 0.5, sz);
    buckets.navyMetal.push(pole);

    const finial = new THREE.SphereGeometry(0.058, 10, 8);
    finial.translate(sx, baseY + poleH + 0.04, sz);
    buckets.accentTrim.push(finial);

    // Compact signboard box + -Z facing atlas plane
    const boardW = 0.96;
    const boardH = 0.48;
    const boardD = 0.06;
    const boardY = baseY + 1.26; // 3.16

    const boardFrame = new THREE.BoxGeometry(boardW + 0.06, boardH + 0.06, boardD);
    boardFrame.translate(sx, boardY, sz);
    buckets.navyMetal.push(boardFrame);

    const capTrim = new THREE.BoxGeometry(boardW + 0.1, 0.035, boardD + 0.04);
    capTrim.translate(sx, boardY + boardH * 0.5 + 0.04, sz - 0.01);
    buckets.accentTrim.push(capTrim);

    // Small warm downlight lip on -Z side of pier sign
    const lamp = new THREE.BoxGeometry(boardW - 0.14, 0.02, 0.03);
    lamp.translate(sx, boardY + boardH * 0.5 + 0.015, sz - 0.04);
    buckets.emissiveStrips.push(lamp);

    const face = makeAtlasPlane(boardW, boardH, pier.rect);
    face.rotateY(Math.PI); // Face toward -Z (approaching players on shore road)
    face.translate(sx, boardY, sz - boardD * 0.5 - 0.004);
    buckets.signFaces.push(face);
  }

  // Shared materials (5 draw calls total)
  const navyMetalMat = new THREE.MeshStandardMaterial({
    color: PALETTE.navy,
    map: oldPaint(),
    roughness: 0.62,
    metalness: 0.35,
  });

  const accentTrimMat = new THREE.MeshStandardMaterial({
    color: PALETTE.gold,
    map: oldPaint(),
    roughness: 0.42,
    metalness: 0.55,
  });

  scanFixture(navyMetalMat,uniforms)
  scanFixture(accentTrimMat,uniforms)
  const emissiveStripMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.54,1.44,.51),
  });

  const washMat = new THREE.MeshBasicMaterial({
    map: createWashTexture(),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const atlasTex = createSignAtlasTexture();
  const signMat = reflectiveSign(atlasTex,.72);

  const addMerged = (geos, mat, name) => {
    const mesh = new THREE.Mesh(mergeGeos(geos), mat);
    mesh.name = name;
    group.add(mesh);
    return mesh;
  };

  addMerged(buckets.navyMetal, navyMetalMat, 'quaySignFrames');
  addMerged(buckets.accentTrim, accentTrimMat, 'quaySignTrim');
  addMerged(buckets.emissiveStrips, emissiveStripMat, 'quayDownlightDiffusers');
  const wash=addMerged(buckets.washPlanes, washMat, 'quayDownlightWash');
  addMerged(buckets.signFaces, signMat, 'quaySignFaces');
  return level=>{
    signMat.emissiveIntensity=.72*level
    emissiveStripMat.color.setRGB(2.54,1.44,.51).multiplyScalar(.12+.88*level)
    wash.visible=level>.002
    washMat.opacity=level
  }
}
