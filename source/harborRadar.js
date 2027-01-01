// Standalone Canvas2D minimap painter for the harbor area.
// Expects ctx pre-transformed to harbor local (X, Z) coords (1 unit = 1 m, +x right, +z down),
// clipped to the radar circle and rotated by -playerYaw.

import {removedCargo,loop} from './harborRoad.js'
import {pierCentres as PIER_XS} from './portSurface.js'
import {portHeight,offsetX,offsetZ} from './portGround.js'
const PIER_W = 3.6;
const PIER_Z0 = 0;
const PIER_Z1 = 25.85;

const BREAKWATER_X = 62;
const BREAKWATER_W = 4.5;
const BREAKWATER_Z0 = 0;
const BREAKWATER_Z1 = 45;

const LIGHTHOUSE_X = 62;
const LIGHTHOUSE_Z = 48;

// [x, z, length, beam, yawRadians]
const BOATS = [
  [-26, 10, 6.2, 2.2, 0.04],
  [-18, 18, 5.6, 2.0, -0.05],
  [-2, 14, 6.4, 2.3, 0.02],
  [6, 22, 5.4, 2.0, -0.03],
  [24, 9, 6.0, 2.2, 0.05],
  [33, 19, 5.8, 2.1, -0.04],
  [45, 12, 6.8, 2.4, 0.42],
];

const LAND_X0 = -70;
const LAND_X1 = 70;
const LAND_Z0 = -70;
const LAND_Z1 = 0;
const HILLSIDE_Z = -32;

const ROAD_NORTH_Z = loop.north;
const ROAD_SOUTH_Z = loop.south;

function drawWater(ctx) {
  // Deep maritime turquoise base covering well beyond radar radius from any harbor point
  ctx.fillStyle = '#0c3944';
  ctx.fillRect(-260, -260, 520, 520);

  // Coastal turquoise shoal band along the harbor basin and breakwater
  ctx.fillStyle = '#114b59';
  ctx.fillRect(-85, -4, 165, 54);

  ctx.fillStyle = '#165a6a';
  ctx.fillRect(-70, -2, 138, 30);

  // Subtle maritime chart grid on water
  ctx.strokeStyle = 'rgba(108, 214, 224, 0.07)';
  ctx.lineWidth = 0.25;
  ctx.beginPath();
  for (let x = -120; x <= 120; x += 20) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 120);
  }
  for (let z = 10; z <= 120; z += 20) {
    ctx.moveTo(-120, z);
    ctx.lineTo(120, z);
  }
  ctx.stroke();

  // Subtle stylized wave / depth contour lines in the harbor basin
  ctx.strokeStyle = 'rgba(130, 232, 238, 0.12)';
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  ctx.moveTo(-66, 29);
  ctx.quadraticCurveTo(-8, 34, 54, 30);
  ctx.moveTo(-66, 40);
  ctx.quadraticCurveTo(0, 47, 56, 45);
  ctx.moveTo(-66, 54);
  ctx.quadraticCurveTo(10, 62, 74, 52);
  ctx.stroke();
}

const beach=[]
for(let x=LAND_X0;x<=-36;x+=.5){
  let z=0
  while(z<18&&portHeight(x+offsetX,offsetZ+z+.1)>0)z+=.1
  beach.push([x,z])
}
function drawLandAndHillside(ctx) {
  const landW = LAND_X1 - LAND_X0;
  const landH = LAND_Z1 - LAND_Z0;

  // Coastal water rim shadow along seawall
  ctx.fillStyle = 'rgba(6, 24, 30, 0.45)';
  ctx.fillRect(LAND_X0 - 1.2, LAND_Z0 - 1.2, landW + 2.4, landH + 2.6);

  // Dark harbor tarmac / land base
  ctx.fillStyle = '#1a232b';
  ctx.fillRect(LAND_X0, LAND_Z0, landW, landH);

  // Green hillside north (z < -32)
  ctx.fillStyle = '#1d3a2d';
  ctx.beginPath();
  ctx.moveTo(LAND_X0, LAND_Z0);
  ctx.lineTo(LAND_X1, LAND_Z0);
  ctx.lineTo(LAND_X1, HILLSIDE_Z);
  ctx.quadraticCurveTo(32, HILLSIDE_Z + 1.8, 0, HILLSIDE_Z - 0.6);
  ctx.quadraticCurveTo(-32, HILLSIDE_Z - 2.2, LAND_X0, HILLSIDE_Z);
  ctx.closePath();
  ctx.fill();

  // Subtle hillside elevation terrace & topographic contour lines
  ctx.fillStyle = '#234536';
  ctx.beginPath();
  ctx.moveTo(LAND_X0, LAND_Z0);
  ctx.lineTo(LAND_X1, LAND_Z0);
  ctx.lineTo(LAND_X1, -44);
  ctx.quadraticCurveTo(20, -41, -12, -45);
  ctx.quadraticCurveTo(-40, -48, LAND_X0, -43);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(104, 176, 136, 0.22)';
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  ctx.moveTo(LAND_X0 + 2, -36);
  ctx.quadraticCurveTo(-18, -39, 14, -35);
  ctx.quadraticCurveTo(42, -33, LAND_X1 - 2, -37);

  ctx.moveTo(LAND_X0 + 2, -49);
  ctx.quadraticCurveTo(-24, -52, 8, -48);
  ctx.quadraticCurveTo(38, -46, LAND_X1 - 2, -51);

  ctx.moveTo(LAND_X0 + 2, -58);
  ctx.quadraticCurveTo(-10, -61, 24, -57);
  ctx.quadraticCurveTo(46, -55, LAND_X1 - 2, -59);
  ctx.stroke();

  // Quay apron along waterfront z = 0
  ctx.fillStyle = '#2a3640';
  ctx.fillRect(-36, -1.3, LAND_X1+36, 1.4);
  ctx.fillStyle='#726854'
  ctx.beginPath()
  ctx.moveTo(LAND_X0,0)
  for(const [x,z] of beach)ctx.lineTo(x,z)
  ctx.lineTo(-36,0)
  ctx.closePath()
  ctx.fill()

  // Crisp coastline seawall outline
  ctx.strokeStyle = '#a8ced8';
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(LAND_X0, LAND_Z0);
  for(const [x,z] of beach)ctx.lineTo(x,z)
  ctx.lineTo(LAND_X1, LAND_Z1);
  ctx.lineTo(LAND_X1, LAND_Z0);
  ctx.stroke();
}

function drawRoads(ctx, gateZ) {
  const {west:gateX,width:northW,quay:southW,width:connW}=loop
  // Road shoulders / curbs
  ctx.fillStyle = '#384956';
  ctx.fillRect(-63, ROAD_NORTH_Z - northW * 0.5 - 0.35, 126, northW + 0.7);
  ctx.fillRect(-65, ROAD_SOUTH_Z - southW * 0.5 - 0.35, 129, southW + 0.7);
  ctx.fillRect(gateX - connW * 0.5 - 0.35, ROAD_NORTH_Z, connW + 0.7, ROAD_SOUTH_Z - ROAD_NORTH_Z);
  ctx.fillRect(loop.east - connW * 0.5 - 0.35, ROAD_NORTH_Z, connW + 0.7, ROAD_SOUTH_Z - ROAD_NORTH_Z);

  // Asphalt surface
  ctx.fillStyle = '#25313b';
  ctx.fillRect(-63, ROAD_NORTH_Z - northW * 0.5, 126, northW);
  ctx.fillRect(-65, ROAD_SOUTH_Z - southW * 0.5, 129, southW);
  ctx.fillRect(gateX - connW * 0.5, ROAD_NORTH_Z, connW, ROAD_SOUTH_Z - ROAD_NORTH_Z);
  ctx.fillRect(loop.east - connW * 0.5, ROAD_NORTH_Z, connW, ROAD_SOUTH_Z - ROAD_NORTH_Z);

  // Pier approach aprons from south waterfront road to z = 0
  for (let i = 0; i < PIER_XS.length; i++) {
    ctx.fillRect(PIER_XS[i] - 2.2, ROAD_SOUTH_Z, 4.4, -ROAD_SOUTH_Z);
  }
  // Breakwater access apron
  ctx.fillRect(BREAKWATER_X - 2.2, ROAD_SOUTH_Z, 4.4, -ROAD_SOUTH_Z);

  // Subtle dashed lane centerlines
  ctx.save();
  ctx.strokeStyle = 'rgba(164, 194, 210, 0.28)';
  ctx.lineWidth = 0.28;
  ctx.setLineDash([2.2, 2.2]);
  ctx.beginPath();
  ctx.moveTo(-61, ROAD_NORTH_Z);
  ctx.lineTo(61, ROAD_NORTH_Z);
  ctx.moveTo(-63, ROAD_SOUTH_Z);
  ctx.lineTo(61, ROAD_SOUTH_Z);
  ctx.moveTo(gateX, ROAD_NORTH_Z + 1);
  ctx.lineTo(gateX, gateZ - 1);
  ctx.moveTo(loop.east, ROAD_NORTH_Z + 1);
  ctx.lineTo(loop.east, ROAD_SOUTH_Z - 1);
  ctx.stroke();
  ctx.restore();
}

function drawPiers(ctx) {
  const halfW = PIER_W * 0.5;
  const len = PIER_Z1 - PIER_Z0;

  for (let i = 0; i < PIER_XS.length; i++) {
    const x = PIER_XS[i];
    const x0 = x - halfW;

    // Water shadow
    ctx.fillStyle = 'rgba(5, 22, 28, 0.48)';
    ctx.fillRect(x0 + 0.55, PIER_Z0 + 0.35, PIER_W + 0.3, len + 0.6);

    // Wooden deck fill
    ctx.fillStyle = '#6c4d34';
    ctx.fillRect(x0, PIER_Z0, PIER_W, len);

    // Plank lines
    ctx.strokeStyle = 'rgba(42, 26, 15, 0.45)';
    ctx.lineWidth = 0.22;
    ctx.beginPath();
    for (let z = PIER_Z0 + 2; z < PIER_Z1; z += 2) {
      ctx.moveTo(x0 + 0.2, z);
      ctx.lineTo(x0 + PIER_W - 0.2, z);
    }
    ctx.stroke();

    // Crisp white pier outline
    ctx.strokeStyle = '#eef8fa';
    ctx.lineWidth = 0.42;
    ctx.strokeRect(x0, PIER_Z0, PIER_W, len);
  }
}

function drawBreakwater(ctx) {
  const halfW = BREAKWATER_W * 0.5;
  const x0 = BREAKWATER_X - halfW;
  const x1 = BREAKWATER_X + halfW;
  const r = halfW;

  // Water foam / shadow halo
  ctx.fillStyle = 'rgba(130, 232, 238, 0.16)';
  ctx.beginPath();
  ctx.moveTo(x0 - 0.9, BREAKWATER_Z0);
  ctx.lineTo(x1 + 0.9, BREAKWATER_Z0);
  ctx.lineTo(x1 + 0.9, BREAKWATER_Z1 - r);
  ctx.arc(BREAKWATER_X, BREAKWATER_Z1 - r, r + 0.9, 0, Math.PI);
  ctx.closePath();
  ctx.fill();

  // Breakwater stone structure
  ctx.fillStyle = '#33434e';
  ctx.beginPath();
  ctx.moveTo(x0, BREAKWATER_Z0);
  ctx.lineTo(x1, BREAKWATER_Z0);
  ctx.lineTo(x1, BREAKWATER_Z1 - r);
  ctx.arc(BREAKWATER_X, BREAKWATER_Z1 - r, r, 0, Math.PI);
  ctx.closePath();
  ctx.fill();

  // Subtle stone block seams
  ctx.strokeStyle = 'rgba(18, 28, 34, 0.45)';
  ctx.lineWidth = 0.25;
  ctx.beginPath();
  for (let z = 4; z <= 38; z += 4) {
    ctx.moveTo(x0 + 0.3, z);
    ctx.lineTo(x0 + BREAKWATER_W - 0.3, z);
  }
  ctx.stroke();

  // Crisp pale maritime outline
  ctx.strokeStyle = '#c5dde6';
  ctx.lineWidth = 0.42;
  ctx.beginPath();
  ctx.moveTo(x0, BREAKWATER_Z0);
  ctx.lineTo(x1, BREAKWATER_Z0);
  ctx.lineTo(x1, BREAKWATER_Z1 - r);
  ctx.arc(BREAKWATER_X, BREAKWATER_Z1 - r, r, 0, Math.PI);
  ctx.closePath();
  ctx.stroke();
}

function drawBoats(ctx) {
  for (let i = 0; i < BOATS.length; i++) {
    const [bx, bz, len, beam, yaw] = BOATS[i];
    const hl = len * 0.5;
    const hb = beam * 0.5;

    ctx.save();
    ctx.translate(bx, bz);
    ctx.rotate(-yaw);

    // Subtle water ripple ring
    ctx.strokeStyle = 'rgba(130, 238, 240, 0.24)';
    ctx.lineWidth = 0.25;
    ctx.beginPath();
    ctx.moveTo(0, -hl - 0.5);
    ctx.quadraticCurveTo(hb + 0.55, -hl * 0.2, hb + 0.35, hl + 0.35);
    ctx.lineTo(-hb - 0.35, hl + 0.35);
    ctx.quadraticCurveTo(-hb - 0.55, -hl * 0.2, 0, -hl - 0.5);
    ctx.stroke();

    // Hull silhouette (pointed bow north, flat stern south)
    ctx.fillStyle = '#dceff4';
    ctx.strokeStyle = '#183842';
    ctx.lineWidth = 0.28;
    ctx.beginPath();
    ctx.moveTo(0, -hl);
    ctx.quadraticCurveTo(hb, -hl * 0.35, hb * 0.85, hl);
    ctx.lineTo(-hb * 0.85, hl);
    ctx.quadraticCurveTo(-hb, -hl * 0.35, 0, -hl);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cabin / cockpit detail
    ctx.fillStyle = '#2c5c6b';
    ctx.fillRect(-hb * 0.46, -hl * 0.15, hb * 0.92, hl * 0.72);

    ctx.restore();
  }
}

function drawBoxes(ctx, boxes) {
  if (!Array.isArray(boxes) || boxes.length === 0) return;

  for (let i = 0; i < boxes.length; i++) {
    if(removedCargo(i))continue
    const b = boxes[i];
    if (!b || b.length < 6) continue;

    const cx = b[0];
    const cz = b[2];
    const w = b[3];
    const h = b[4];
    const d = b[5];
    const yaw = b[6] || 0;

    if (
      !Number.isFinite(cx) ||
      !Number.isFinite(cz) ||
      !Number.isFinite(w) ||
      !Number.isFinite(d) ||
      w <= 0 ||
      d <= 0
    ) {
      continue;
    }

    // Skip flat ground slabs and water-side pier/breakwater colliders
    if (Number.isFinite(h) && h < 1.2) continue;
    if (cz > 1 && ((Number.isFinite(h) && h < 3.5) || d > 18)) continue;

    const area = w * d;
    const isLarge = area >= 24 || w >= 7 || d >= 7;
    if (!isLarge && (w < 1.5 || d < 1.5)) continue;

    const hw = w * 0.5;
    const hd = d * 0.5;

    ctx.save();
    ctx.translate(cx, cz);
    if (yaw) ctx.rotate(-yaw);

    // Subtle footprint drop shadow
    ctx.fillStyle = 'rgba(7, 13, 18, 0.46)';
    ctx.fillRect(-hw + 0.5, -hd + 0.5, w, d);

    if (isLarge) {
      // Rich ochre warehouse / large building footprint
      ctx.fillStyle = '#c48635';
      ctx.fillRect(-hw, -hd, w, d);

      // Subtle roof ridge line along the longer dimension
      ctx.strokeStyle = 'rgba(255, 224, 168, 0.42)';
      ctx.lineWidth = 0.3;
      ctx.beginPath();
      if (w >= d) {
        ctx.moveTo(-hw + 0.6, 0);
        ctx.lineTo(hw - 0.6, 0);
      } else {
        ctx.moveTo(0, -hd + 0.6);
        ctx.lineTo(0, hd - 0.6);
      }
      ctx.stroke();

      ctx.strokeStyle = '#f2c87d';
      ctx.lineWidth = 0.36;
      ctx.strokeRect(-hw, -hd, w, d);
    } else {
      // Smaller harbor structures / containers
      ctx.fillStyle = '#8f5e29';
      ctx.fillRect(-hw, -hd, w, d);
      ctx.strokeStyle = '#cc9852';
      ctx.lineWidth = 0.25;
      ctx.strokeRect(-hw, -hd, w, d);
    }

    ctx.restore();
  }
}

function drawLighthouse(ctx) {
  ctx.save();
  ctx.translate(LIGHTHOUSE_X, LIGHTHOUSE_Z);

  // Soft beacon light beams over the harbor mouth
  ctx.fillStyle = 'rgba(255, 240, 178, 0.14)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 11.5, Math.PI * 0.68, Math.PI * 0.92);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 11.5, -Math.PI * 0.32, -Math.PI * 0.08);
  ctx.closePath();
  ctx.fill();

  // Concentric beacon glow
  ctx.fillStyle = 'rgba(255, 238, 170, 0.16)';
  ctx.beginPath();
  ctx.arc(0, 0, 4.4, 0, Math.PI * 2);
  ctx.fill();

  // Outer tower base
  ctx.fillStyle = '#eef6f8';
  ctx.strokeStyle = '#18303a';
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  ctx.arc(0, 0, 2.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Crimson maritime stripe ring
  ctx.fillStyle = '#d14d3d';
  ctx.beginPath();
  ctx.arc(0, 0, 1.35, 0, Math.PI * 2);
  ctx.fill();

  // Bright lantern room core
  ctx.fillStyle = '#fff7cc';
  ctx.beginPath();
  ctx.arc(0, 0, 0.7, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawRouteAndGate(ctx, p, gateX, gateZ) {
  // Route from player to return gate along harbor road / pier geometry
  if (p && Number.isFinite(p.x) && Number.isFinite(p.z)) {
    const px = p.x;
    const pz = p.z;
    const distSq = (px - gateX) * (px - gateX) + (pz - gateZ) * (pz - gateZ);

    if (distSq > 4) {
      const traceRoute = () => {
        ctx.beginPath();
        ctx.moveTo(px, pz);

        if (distSq < 49) {
          // Close to gate: direct segment
          ctx.lineTo(gateX, gateZ);
        } else if (pz > -0.5) {
          // On pier / breakwater / water: head north to waterfront road, then to gate
          ctx.lineTo(px, gateZ);
          ctx.lineTo(gateX, gateZ);
        } else if (pz >= -8.5) {
          // Near waterfront road: merge to road Z then follow to gate
          if (Math.abs(pz - gateZ) > 1.2) {
            ctx.lineTo(px, gateZ);
          }
          ctx.lineTo(gateX, gateZ);
        } else if (Math.abs(px - gateX) <= 8) {
          // Already aligned north of gate: head down to gate
          ctx.lineTo(gateX, pz);
          ctx.lineTo(gateX, gateZ);
        } else {
          // North of warehouses: merge to north road, travel west/east to gate X, then south
          ctx.lineTo(px, ROAD_NORTH_Z);
          ctx.lineTo(gateX, ROAD_NORTH_Z);
          ctx.lineTo(gateX, gateZ);
        }
      };

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Soft teal route glow
      ctx.strokeStyle = 'rgba(34, 240, 224, 0.24)';
      ctx.lineWidth = 2.0;
      traceRoute();
      ctx.stroke();

      // Crisp dashed teal vector route
      ctx.strokeStyle = '#2ef2e2';
      ctx.lineWidth = 0.72;
      ctx.setLineDash([2.2, 1.5]);
      traceRoute();
      ctx.stroke();

      ctx.restore();
    }
  }

  // Return gate teal highlight beacon
  ctx.save();
  ctx.translate(gateX, gateZ);

  ctx.fillStyle = 'rgba(34, 240, 224, 0.14)';
  ctx.beginPath();
  ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(34, 240, 224, 0.26)';
  ctx.beginPath();
  ctx.arc(0, 0, 3.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#38fff0';
  ctx.lineWidth = 0.55;
  ctx.beginPath();
  ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
  ctx.stroke();

  // Gate portal bars + bright center marker
  ctx.fillStyle = '#d4fffc';
  ctx.fillRect(-1.8, -2.1, 0.7, 4.2);
  ctx.fillRect(1.1, -2.1, 0.7, 4.2);

  ctx.fillStyle = '#2ef2e2';
  ctx.beginPath();
  ctx.arc(0, 0, 0.85, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawVehicles(ctx, vehicles, active, offsetZ) {
  if (!Array.isArray(vehicles) || vehicles.length === 0) return;

  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    if (!v || v === active) continue;

    const vx = v.x-offsetX;
    const vz = v.z - offsetZ;
    if (!Number.isFinite(vx) || !Number.isFinite(vz)) continue;

    const yaw =
      v.car && Number.isFinite(v.a) ? v.a :
      typeof v.yaw === 'number'
        ? v.yaw
        : typeof v.heading === 'number'
          ? v.heading
          : null;

    ctx.save();
    ctx.translate(vx, vz);

    if (yaw !== null && Number.isFinite(yaw)) {
      ctx.rotate(-yaw);
      ctx.fillStyle = v.series ? '#67ffe2' : '#ff9f43';
      ctx.strokeStyle = '#0f1a22';
      ctx.lineWidth = 0.35;
      ctx.fillRect(-0.95, -1.75, 1.9, 3.5);
      ctx.strokeRect(-0.95, -1.75, 1.9, 3.5);

      // Windshield / forward indicator
      ctx.fillStyle = '#fff2d6';
      ctx.fillRect(-0.6, -1.15, 1.2, 0.6);
    } else {
      ctx.fillStyle = '#ff9f43';
      ctx.strokeStyle = '#0f1a22';
      ctx.lineWidth = 0.38;
      ctx.beginPath();
      ctx.arc(0, 0, 1.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }
}

export function drawHarborMap(ctx, p, harbor, vehicles, active) {
  if (!ctx) return;

  const boxes = harbor && harbor.boxes ? harbor.boxes : null;
  const gateX = harbor && Number.isFinite(harbor.gateX) ? harbor.gateX : -34;
  const gateZ = harbor && Number.isFinite(harbor.gateZ) ? harbor.gateZ : -3;
  const offsetZ = harbor && Number.isFinite(harbor.offsetZ) ? harbor.offsetZ : 0;

  ctx.save();

  drawWater(ctx);
  drawLandAndHillside(ctx);
  ctx.fillStyle='#414956'
  ctx.fillRect(-110,gateZ-3.6,70,7.2)
  drawRoads(ctx, gateZ);
  drawPiers(ctx);
  drawBreakwater(ctx);
  drawBoats(ctx);
  drawBoxes(ctx, boxes);
  drawLighthouse(ctx);
  drawRouteAndGate(ctx, p, gateX, gateZ);
  drawVehicles(ctx, vehicles, active, offsetZ);
  for(const x of PIER_XS){
    ctx.save();
    ctx.translate(x,24.5);
    ctx.fillStyle='#11262e';ctx.strokeStyle='#ffde86';ctx.lineWidth=.48;
    ctx.beginPath();ctx.arc(0,0,2.4,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.fillStyle='#ffdf90';
    ctx.beginPath();ctx.ellipse(-.38,0,1.15,.72,0,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.moveTo(.4,0);ctx.lineTo(1.5,-.88);ctx.lineTo(1.5,.88);ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}
