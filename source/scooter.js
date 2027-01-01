import {motorMaterial} from './vehicleSurface.js'
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Geometry normalization & material batching helpers
function prepGeometry(geom, matrix = null) {
  const g = geom.index ? geom.toNonIndexed() : geom.clone();
  if (matrix) g.applyMatrix4(matrix);
  for (const key of Object.keys(g.attributes)) {
    if (key !== "position" && key !== "normal") {
      g.deleteAttribute(key);
    }
  }
  g.clearGroups();
  if (!g.attributes.normal) {
    g.computeVertexNormals();
  }
  return g;
}

function mirrorGeometryX(geom) {
  const g = prepGeometry(geom);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setX(i, -pos.getX(i));
  }
  // Flip triangle winding to keep outward normals
  for (let i = 0; i < pos.count; i += 3) {
    const x1 = pos.getX(i + 1), y1 = pos.getY(i + 1), z1 = pos.getZ(i + 1);
    const x2 = pos.getX(i + 2), y2 = pos.getY(i + 2), z2 = pos.getZ(i + 2);
    pos.setXYZ(i + 1, x2, y2, z2);
    pos.setXYZ(i + 2, x1, y1, z1);
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}

function makeTransform(px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "XYZ"));
  m.compose(new THREE.Vector3(px, py, pz), q, new THREE.Vector3(sx, sy, sz));
  return m;
}

function makeCylinderBetween(p0, p1, rTop, rBot = rTop, radialSegs = 12, openEnded = false) {
  const v0 = new THREE.Vector3(...p0);
  const v1 = new THREE.Vector3(...p1);
  const dir = new THREE.Vector3().subVectors(v1, v0);
  const len = dir.length();
  const mid = new THREE.Vector3().addVectors(v0, v1).multiplyScalar(0.5);
  const geom = new THREE.CylinderGeometry(rTop, rBot, len, radialSegs, 1, openEnded);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  const m = new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1));
  return prepGeometry(geom, m);
}

function makeTube(points, radius, tubularSegs = 24, radialSegs = 10, closed = false, capEnds = false) {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
    closed,
    "catmullrom",
    0.5
  );
  const parts = [prepGeometry(new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, closed))];
  if (capEnds && !closed) {
    const cap = new THREE.SphereGeometry(radius, radialSegs, 6);
    const pStart = points[0];
    const pEnd = points[points.length - 1];
    parts.push(prepGeometry(cap, makeTransform(pStart[0], pStart[1], pStart[2])));
    parts.push(prepGeometry(cap, makeTransform(pEnd[0], pEnd[1], pEnd[2])));
  }
  return parts;
}

class HelixCurve extends THREE.Curve {
  constructor(p0, p1, coilRadius, turns) {
    super();
    this.p0 = new THREE.Vector3(...p0);
    this.p1 = new THREE.Vector3(...p1);
    this.coilRadius = coilRadius;
    this.turns = turns;
    this.axis = new THREE.Vector3().subVectors(this.p1, this.p0);
    this.dir = this.axis.clone().normalize();
    const ref = Math.abs(this.dir.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    this.u = new THREE.Vector3().crossVectors(this.dir, ref).normalize();
    this.v = new THREE.Vector3().crossVectors(this.dir, this.u).normalize();
  }
  getPoint(t, target = new THREE.Vector3()) {
    const angle = t * this.turns * Math.PI * 2;
    const c = Math.cos(angle) * this.coilRadius;
    const s = Math.sin(angle) * this.coilRadius;
    target.copy(this.p0).addScaledVector(this.axis, t);
    target.addScaledVector(this.u, c).addScaledVector(this.v, s);
    return target;
  }
}

function makeHelicalSpring(p0, p1, coilRadius, wireRadius, turns = 8, tubularSegs = 64, radialSegs = 6) {
  const curve = new HelixCurve(p0, p1, coilRadius, turns);
  return prepGeometry(new THREE.TubeGeometry(curve, tubularSegs, wireRadius, radialSegs, false));
}

// Smooth closed-ring loft with automatic outward normal orientation
function loftClosedSections(sections, capStart = true, capEnd = true) {
  const numRings = sections.length;
  const ringLen = sections[0].length;
  const positions = [];

  const pushTri = (a, b, c) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  for (let i = 0; i < numRings - 1; i++) {
    const r0 = sections[i];
    const r1 = sections[i + 1];
    for (let j = 0; j < ringLen; j++) {
      const jn = (j + 1) % ringLen;
      pushTri(r0[j], r1[j], r1[jn]);
      pushTri(r0[j], r1[jn], r0[jn]);
    }
  }

  const ringCentroid = (ring) => {
    const c = [0, 0, 0];
    for (let j = 0; j < ring.length; j++) {
      c[0] += ring[j][0];
      c[1] += ring[j][1];
      c[2] += ring[j][2];
    }
    return [c[0] / ring.length, c[1] / ring.length, c[2] / ring.length];
  };

  if (capStart) {
    const r = sections[0];
    const c = ringCentroid(r);
    for (let j = 0; j < ringLen; j++) {
      const jn = (j + 1) % ringLen;
      pushTri(c, r[jn], r[j]);
    }
  }
  if (capEnd) {
    const r = sections[numRings - 1];
    const c = ringCentroid(r);
    for (let j = 0; j < ringLen; j++) {
      const jn = (j + 1) % ringLen;
      pushTri(c, r[j], r[jn]);
    }
  }

  // Verify outward orientation via signed volume
  let signedVol = 0;
  for (let i = 0; i < positions.length; i += 9) {
    const ax = positions[i], ay = positions[i + 1], az = positions[i + 2];
    const bx = positions[i + 3], by = positions[i + 4], bz = positions[i + 5];
    const cx = positions[i + 6], cy = positions[i + 7], cz = positions[i + 8];
    signedVol += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
  }
  if (signedVol < 0) {
    for (let i = 0; i < positions.length; i += 9) {
      for (let k = 0; k < 3; k++) {
        const tmp = positions[i + 3 + k];
        positions[i + 3 + k] = positions[i + 6 + k];
        positions[i + 6 + k] = tmp;
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

// Create superellipse cross-section ring in XZ or XY plane
function makeSectionRing(cx, cy, cz, rx, ry, rz, segs = 16, power = 2.0, plane = "XZ", tiltX = 0) {
  const ring = [];
  const cosT = Math.cos(tiltX);
  const sinT = Math.sin(tiltX);
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const sx = Math.sign(ca) * Math.pow(Math.abs(ca), 2 / power);
    const sy = Math.sign(sa) * Math.pow(Math.abs(sa), 2 / power);
    let lx = 0, ly = 0, lz = 0;
    if (plane === "XZ") {
      lx = sx * rx;
      lz = sy * rz;
      // Optional pitch tilt around X
      ly = -lz * sinT;
      lz = lz * cosT;
    } else {
      // XY plane (for lofting along Z)
      lx = sx * rx;
      ly = sy * ry;
      lz = ly * sinT;
      ly = ly * cosT;
    }
    ring.push([cx + lx, cy + ly, cz + lz]);
  }
  return ring;
}

// Sculpted curved shell arc (e.g. fender) with real thickness
function makeCurvedFender(cx, cy, cz, radius, width, thickness, startAngle, endAngle, arcSegs = 20, crossSegs = 8) {
  const sections = [];
  for (let i = 0; i <= arcSegs; i++) {
    const t = i / arcSegs;
    const ang = startAngle + (endAngle - startAngle) * t;
    // Slight taper at front & rear tips
    const tipFade = Math.sin(t * Math.PI);
    const w = width * (0.76 + 0.24 * Math.pow(tipFade, 0.35));
    const hCrown = 0.022 * (0.55 + 0.45 * tipFade);
    const sinA = Math.sin(ang);
    const cosA = Math.cos(ang);
    const ring = [];
    // Outer surface left -> right
    for (let j = 0; j <= crossSegs; j++) {
      const u = (j / crossSegs) * 2 - 1; // -1..1
      const x = cx + u * (w * 0.5);
      const r = radius + hCrown * (1 - u * u);
      const y = cy + r * cosA;
      const z = cz - r * sinA;
      ring.push([x, y, z]);
    }
    // Inner surface right -> left
    for (let j = crossSegs; j >= 0; j--) {
      const u = (j / crossSegs) * 2 - 1;
      const x = cx + u * (w * 0.5 - thickness * 0.6);
      const r = radius + hCrown * (1 - u * u) - thickness;
      const y = cy + r * cosA;
      const z = cz - r * sinA;
      ring.push([x, y, z]);
    }
    sections.push(ring);
  }
  return loftClosedSections(sections, true, true);
}

// Tire carcass via LatheGeometry aligned to X axle
function makeTireCarcass(outerRadius, width, rimRadius, radialSegs = 36) {
  const halfW = width * 0.5;
  const pts = [
    new THREE.Vector2(rimRadius - 0.004, -halfW * 0.72),
    new THREE.Vector2(rimRadius + 0.012, -halfW * 0.88),
    new THREE.Vector2(rimRadius + 0.042, -halfW),
    new THREE.Vector2(outerRadius - 0.026, -halfW * 0.94),
    new THREE.Vector2(outerRadius - 0.009, -halfW * 0.66),
    new THREE.Vector2(outerRadius - 0.002, -halfW * 0.32),
    new THREE.Vector2(outerRadius, 0),
    new THREE.Vector2(outerRadius - 0.002, halfW * 0.32),
    new THREE.Vector2(outerRadius - 0.009, halfW * 0.66),
    new THREE.Vector2(outerRadius - 0.026, halfW * 0.94),
    new THREE.Vector2(rimRadius + 0.042, halfW),
    new THREE.Vector2(rimRadius + 0.012, halfW * 0.88),
    new THREE.Vector2(rimRadius - 0.004, halfW * 0.72),
  ];
  const lathe = new THREE.LatheGeometry(pts, radialSegs);
  return prepGeometry(lathe, makeTransform(0, 0, 0, 0, 0, Math.PI / 2));
}

// Material batcher for minimal draw calls
class MaterialBatcher {
  constructor(materials) {
    this.materials = materials;
    this.buckets = new Map();
  }
  add(matKey, geom, matrix = null) {
    if (!this.buckets.has(matKey)) this.buckets.set(matKey, []);
    this.buckets.get(matKey).push(prepGeometry(geom, matrix));
  }
  addMany(matKey, geoms) {
    for (const g of geoms) this.add(matKey, g);
  }
  addSymmetric(matKey, geom, matrix = null) {
    const g = prepGeometry(geom, matrix);
    this.add(matKey, g);
    this.add(matKey, mirrorGeometryX(g));
  }
  buildInto(parent) {
    for (const [matKey, geoms] of this.buckets.entries()) {
      if (geoms.length === 0) continue;
      const merged = mergeGeometries(geoms, false);
      for (const g of geoms) g.dispose();
      if (!merged) continue;
      const mat = this.materials[matKey];
      const mesh = new THREE.Mesh(merged, mat);
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
  }
}

function buildWheel(batch, { isRear, outerRadius = 0.265, tireWidth = 0.098, rimRadius = 0.162 }) {
  const treadHeight = 0.0042;
  const carcassRadius = outerRadius - treadHeight;

  // Sculpted tire carcass
  batch.add("tire", makeTireCarcass(carcassRadius, tireWidth, rimRadius, 36));

  // 3D chevron tread lugs around circumference (outer surface sits at exact outerRadius = 0.265)
  const treadCount = 22;
  const lugW = tireWidth * 0.34;
  const lugL = 0.024;
  const lugH = treadHeight + 0.0025;
  const lugBase = new THREE.BoxGeometry(lugW, lugH, lugL);
  const centerLugBase = new THREE.BoxGeometry(tireWidth * 0.14, lugH, 0.026);
  const rMid = carcassRadius + treadHeight - lugH * 0.5;

  for (let i = 0; i < treadCount; i++) {
    const a = (i / treadCount) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const y = rMid * ca;
    const z = rMid * sa;

    // Left & right chevron lugs
    for (const side of [-1, 1]) {
      const m = new THREE.Matrix4();
      const qWheel = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a);
      const qCant = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(0, side * 0.42, side * -0.14, "YXZ")
      );
      qWheel.multiply(qCant);
      m.compose(
        new THREE.Vector3(side * tireWidth * 0.24, y * 0.994, z * 0.994),
        qWheel,
        new THREE.Vector3(1, 1, 1)
      );
      batch.add("tire", lugBase, m);
    }

    // Center alternating rib block
    const a2 = a + Math.PI / treadCount;
    const mC = new THREE.Matrix4();
    const qC = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a2);
    mC.compose(
      new THREE.Vector3(0, rMid * Math.cos(a2), rMid * Math.sin(a2)),
      qC,
      new THREE.Vector3(1, 1, 1)
    );
    batch.add("tire", centerLugBase, mC);
  }
  lugBase.dispose();
  centerLugBase.dispose();

  // Outer alloy rim barrel & stepped lip
  const rimPts = [
    new THREE.Vector2(rimRadius - 0.018, -tireWidth * 0.36),
    new THREE.Vector2(rimRadius + 0.003, -tireWidth * 0.38),
    new THREE.Vector2(rimRadius + 0.003, -tireWidth * 0.31),
    new THREE.Vector2(rimRadius - 0.011, -tireWidth * 0.27),
    new THREE.Vector2(rimRadius - 0.011, tireWidth * 0.27),
    new THREE.Vector2(rimRadius + 0.003, tireWidth * 0.31),
    new THREE.Vector2(rimRadius + 0.003, tireWidth * 0.38),
    new THREE.Vector2(rimRadius - 0.018, tireWidth * 0.36),
  ];
  const rimLathe = new THREE.LatheGeometry(rimPts, 32);
  batch.add("brushedMetal", rimLathe, makeTransform(0, 0, 0, 0, 0, Math.PI / 2));
  rimLathe.dispose();

  // Tire valve stem
  batch.add("chrome", new THREE.CylinderGeometry(0.0035, 0.004, 0.022, 8), makeTransform(0, rimRadius - 0.024, 0));

  if (isRear) {
    // Brushless electric hub motor housing
    const motorR = 0.126;
    const motorW = 0.088;
    const motorBody = new THREE.CylinderGeometry(motorR, motorR, motorW, 28);
    batch.add("brushedMetal", motorBody, makeTransform(0, 0, 0, 0, 0, Math.PI / 2));
    motorBody.dispose();

    // Sculpted side end-bells of hub motor
    const bell = new THREE.CylinderGeometry(0.082, motorR - 0.005, 0.018, 24);
    batch.add("brushedMetal", bell, makeTransform(motorW * 0.5 + 0.009, 0, 0, 0, 0, -Math.PI / 2));
    batch.add("brushedMetal", bell, makeTransform(-motorW * 0.5 - 0.009, 0, 0, 0, 0, Math.PI / 2));
    bell.dispose();

    // Radial cooling fins & spokes connecting motor to rim
    const spoke = new THREE.BoxGeometry(0.026, 0.044, 0.018);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const r = motorR + 0.016;
      batch.add("brushedMetal", spoke, makeTransform(0, r * Math.cos(a), r * Math.sin(a), a, 0, 0));
    }
    spoke.dispose();

    // Chrome perimeter cover bolts on hub motor
    const bolt = new THREE.CylinderGeometry(0.0045, 0.0045, motorW + 0.026, 6);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      batch.add("chrome", bolt, makeTransform(0, 0.095 * Math.cos(a), 0.095 * Math.sin(a), 0, 0, Math.PI / 2));
    }
    bolt.dispose();

    // Center axle & chrome nuts
    batch.add("chrome", new THREE.CylinderGeometry(0.014, 0.014, 0.165, 12), makeTransform(0, 0, 0, 0, 0, Math.PI / 2));

    // Rear right-side brake disc
    const discR = 0.092;
    const disc = new THREE.CylinderGeometry(discR, discR, 0.004, 24);
    batch.add("chrome", disc, makeTransform(0.062, 0, 0, 0, 0, Math.PI / 2));
    disc.dispose();
  } else {
    // Front wheel center hub
    const hub = new THREE.CylinderGeometry(0.042, 0.042, 0.092, 20);
    batch.add("brushedMetal", hub, makeTransform(0, 0, 0, 0, 0, Math.PI / 2));
    hub.dispose();

    // 5 pairs of sleek split Y-spokes
    const spokeLen = rimRadius - 0.042;
    const spokeGeom = new THREE.BoxGeometry(0.014, spokeLen, 0.015);
    for (let i = 0; i < 5; i++) {
      const baseA = (i / 5) * Math.PI * 2;
      for (const delta of [-0.14, 0.14]) {
        const a = baseA + delta;
        const r = 0.036 + spokeLen * 0.5;
        const m = new THREE.Matrix4();
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(a, 0, 0, "XYZ"));
        m.compose(
          new THREE.Vector3(delta > 0 ? 0.006 : -0.006, r * Math.cos(a), r * Math.sin(a)),
          q,
          new THREE.Vector3(1, 1, 1)
        );
        batch.add("brushedMetal", spokeGeom, m);
      }
    }
    spokeGeom.dispose();

    // Front axle & end caps
    batch.add("chrome", new THREE.CylinderGeometry(0.012, 0.012, 0.155, 12), makeTransform(0, 0, 0, 0, 0, Math.PI / 2));

    // Left-side ventilated brake disc rotor + carrier bolts
    const rotorOuter = new THREE.CylinderGeometry(0.104, 0.104, 0.004, 28);
    batch.add("chrome", rotorOuter, makeTransform(-0.052, 0, 0, 0, 0, Math.PI / 2));
    rotorOuter.dispose();
    const rotorCarrier = new THREE.CylinderGeometry(0.062, 0.062, 0.007, 18);
    batch.add("brushedMetal", rotorCarrier, makeTransform(-0.052, 0, 0, 0, 0, Math.PI / 2));
    rotorCarrier.dispose();
    const rBolt = new THREE.CylinderGeometry(0.004, 0.004, 0.012, 6);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      batch.add("chrome", rBolt, makeTransform(-0.053, 0.048 * Math.cos(a), 0.048 * Math.sin(a), 0, 0, Math.PI / 2));
    }
    rBolt.dispose();
  }
}

export function scooterPaint(paint){
  return motorMaterial(new THREE.MeshPhysicalMaterial({
    color:paint, metalness:.26, roughness:.22, clearcoat:.92, clearcoatRoughness:.12
  }), 'paint')
}

export function makeScooter(paint = 0xa92e22) {
  const materials = {
    paint: scooterPaint(paint),
    matteBlack: new THREE.MeshStandardMaterial({
      color: 0x1b1d21,
      metalness: 0.08,
      roughness: 0.78,
    }),
    glossBlack: new THREE.MeshPhysicalMaterial({
      color: 0x101216,
      metalness: 0.16,
      roughness: 0.16,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
    }),
    chrome: new THREE.MeshStandardMaterial({
      color: 0xf0f4f8,
      metalness: 0.96,
      roughness: 0.1,
    }),
    brushedMetal: new THREE.MeshStandardMaterial({
      color: 0x9aa3ad,
      metalness: 0.78,
      roughness: 0.34,
    }),
    rubber: new THREE.MeshStandardMaterial({
      color: 0x161719,
      metalness: 0.02,
      roughness: 0.92,
    }),
    seatLeather: new THREE.MeshStandardMaterial({
      color: 0x222024,
      metalness: 0.04,
      roughness: 0.66,
    }),
    headlight: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff8e6,
      emissiveIntensity: 2.3,
      roughness: 0.12,
      metalness: 0.1,
    }),
    taillight: new THREE.MeshStandardMaterial({
      color: 0x990606,
      emissive: 0xff1414,
      emissiveIntensity: 2.0,
      roughness: 0.18,
      metalness: 0.1,
    }),
    amber: new THREE.MeshStandardMaterial({
      color: 0xd97600,
      emissive: 0xff8c00,
      emissiveIntensity: 1.5,
      roughness: 0.22,
      metalness: 0.1,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0xdcebf5,
      metalness: 0.08,
      roughness: 0.06,
      // Reflections over alpha-blended glass keep the headlamp visible
      // without rendering a second scene for screen-space refraction.
      clearcoat: 0.73,
      clearcoatRoughness: 0.1,
      transparent: true,
      depthWrite: false,
      opacity: 0.4,
    }),
    dashScreen: new THREE.MeshStandardMaterial({
      color: 0x0a1622,
      emissive: 0x1ea8dc,
      emissiveIntensity: 0.8,
      roughness: 0.12,
      metalness: 0.2,
    }),
  };

  for(const [name,role] of Object.entries({
    matteBlack:'trim', glossBlack:'paint', chrome:'chrome', brushedMetal:'metal',
    rubber:'trim', seatLeather:'seat', headlight:'lens', taillight:'lens',
    amber:'lens', glass:'glass', dashScreen:'glass'
  }))motorMaterial(materials[name],role)
  materials.tire=motorMaterial(new THREE.MeshStandardMaterial({color:0x1c1b20}),'tire')
  const root = new THREE.Group();
  root.name = "scooter";

  const WHEEL_Y = 0.265;
  const WHEEL_Z = 0.595;
  const WHEEL_R = 0.265;

  // Steering pivot right at front axle so steering.rotation.y turns front wheel, fork, handlebar & mirrors cleanly
  const steering = new THREE.Group();
  steering.name = "steering";
  steering.position.set(0, WHEEL_Y, -WHEEL_Z);
  root.add(steering);

  const frontWheel = new THREE.Group();
  frontWheel.name = "frontWheel";
  frontWheel.position.set(0, 0, 0);
  steering.add(frontWheel);

  const rearWheel = new THREE.Group();
  rearWheel.name = "rearWheel";
  rearWheel.position.set(0, WHEEL_Y, WHEEL_Z);
  root.add(rearWheel);

  const chassisBatch = new MaterialBatcher(materials);
  const steeringBatch = new MaterialBatcher(materials);
  const wheelMaterials = {...materials, brushedMetal:motorMaterial(materials.brushedMetal.clone(),'rim')};
  const frontWheelBatch = new MaterialBatcher(wheelMaterials);
  const rearWheelBatch = new MaterialBatcher(wheelMaterials);

  // ============================================================================
  // 1. WHEELS (Front + Rear with 3D treads, rims, hub motor, brake discs)
  // ============================================================================
  buildWheel(frontWheelBatch, { isRear: false, outerRadius: WHEEL_R, tireWidth: 0.096, rimRadius: 0.162 });
  buildWheel(rearWheelBatch, { isRear: true, outerRadius: WHEEL_R, tireWidth: 0.108, rimRadius: 0.162 });

  // ============================================================================
  // 2. STEERING ASSEMBLY (Front fork, fender, handlebar, cowl, dash, mirrors)
  // ============================================================================
  const toSteer = (x, y, z) => [x, y - WHEEL_Y, z + WHEEL_Z];

  // Telescopic front forks (left & right)
  for (const side of [-1, 1]) {
    const fx = side * 0.088;
    const pAxle = toSteer(fx, 0.265, -0.595);
    const pSliderTop = toSteer(fx, 0.475, -0.538);
    const pCrown = toSteer(fx, 0.65, -0.49);

    // Lower slider leg (matte black)
    steeringBatch.add("matteBlack", makeCylinderBetween(pAxle, pSliderTop, 0.021, 0.023, 14));
    // Axle clamp boss
    steeringBatch.add("brushedMetal", new THREE.CylinderGeometry(0.024, 0.024, 0.026, 12), makeTransform(...pAxle, 0, 0, Math.PI / 2));
    // Rubber dust seal
    steeringBatch.add("rubber", makeCylinderBetween(toSteer(fx, 0.468, -0.54), toSteer(fx, 0.492, -0.533), 0.023, 0.024, 12));
    // Upper chrome stanchion tube
    steeringBatch.add("chrome", makeCylinderBetween(toSteer(fx, 0.485, -0.535), pCrown, 0.0155, 0.0155, 14));
  }

  // Fork lower triple clamp & steerer stem
  steeringBatch.add("brushedMetal", new THREE.BoxGeometry(0.21, 0.032, 0.068), makeTransform(...toSteer(0, 0.635, -0.494), 0.26, 0, 0));
  steeringBatch.add("brushedMetal", makeCylinderBetween(toSteer(0, 0.635, -0.494), toSteer(0, 1.005, -0.42), 0.018, 0.02, 12));

  // Front brake caliper (left side, behind fork)
  steeringBatch.add("brushedMetal", new THREE.BoxGeometry(0.036, 0.068, 0.056), makeTransform(...toSteer(-0.062, 0.305, -0.51), 0.25, 0, 0));
  steeringBatch.add("chrome", new THREE.CylinderGeometry(0.005, 0.005, 0.044, 8), makeTransform(...toSteer(-0.062, 0.32, -0.51), 0, 0, Math.PI / 2));

  // Sculpted front fender (hugger over front wheel)
  steeringBatch.add(
    "paint",
    makeCurvedFender(0, 0, 0, 0.286, 0.122, 0.009, -0.88, 0.45, 18, 8)
  );
  // Fender mounting stays
  for (const side of [-1, 1]) {
    steeringBatch.add(
      "matteBlack",
      makeCylinderBetween(toSteer(side * 0.082, 0.42, -0.553), toSteer(side * 0.056, 0.535, -0.575), 0.006, 0.007, 8)
    );
  }

  // Handlebar main tube (grips centered right at x = +/- 0.32, y = 1.04, z = -0.42)
  const barPts = [
    toSteer(-0.365, 1.04, -0.42),
    toSteer(-0.24, 1.04, -0.425),
    toSteer(-0.11, 1.028, -0.435),
    toSteer(0, 1.015, -0.435),
    toSteer(0.11, 1.028, -0.435),
    toSteer(0.24, 1.04, -0.425),
    toSteer(0.365, 1.04, -0.42),
  ];
  steeringBatch.addMany("chrome", makeTube(barPts, 0.0115, 22, 10, false, false));

  // Grips (centered at x = +/- 0.32, y = 1.04, z = -0.42), switchgear, brake levers & chrome bar-ends
  for (const side of [-1, 1]) {
    // Ribbed rubber grip
    steeringBatch.add(
      "rubber",
      new THREE.CylinderGeometry(0.0175, 0.0175, 0.112, 14),
      makeTransform(...toSteer(side * 0.32, 1.04, -0.42), 0, 0, Math.PI / 2)
    );
    // Grip flange ring
    steeringBatch.add(
      "rubber",
      new THREE.CylinderGeometry(0.023, 0.023, 0.008, 14),
      makeTransform(...toSteer(side * 0.264, 1.04, -0.42), 0, 0, Math.PI / 2)
    );
    // Chrome bar-end weight
    steeringBatch.add(
      "chrome",
      new THREE.CylinderGeometry(0.016, 0.014, 0.018, 12),
      makeTransform(...toSteer(side * 0.382, 1.04, -0.42), 0, 0, Math.PI / 2)
    );
    // Switchgear pod
    steeringBatch.add(
      "matteBlack",
      new THREE.BoxGeometry(0.044, 0.048, 0.052),
      makeTransform(...toSteer(side * 0.236, 1.038, -0.422))
    );
    // Small tactile switch button accent
    steeringBatch.add(
      side > 0 ? "taillight" : "amber",
      new THREE.BoxGeometry(0.014, 0.01, 0.012),
      makeTransform(...toSteer(side * 0.236, 1.036, -0.394))
    );
    // Master cylinder reservoir
    steeringBatch.add(
      "glossBlack",
      new THREE.BoxGeometry(0.042, 0.028, 0.036),
      makeTransform(...toSteer(side * 0.205, 1.064, -0.44))
    );
    // Chrome brake lever sweeping forward of grip
    const leverPts = [
      toSteer(side * 0.225, 1.035, -0.448),
      toSteer(side * 0.285, 1.032, -0.468),
      toSteer(side * 0.348, 1.028, -0.462),
    ];
    steeringBatch.addMany("chrome", makeTube(leverPts, 0.0055, 10, 6, false, true));
  }

  // Sculpted handlebar cowl / instrument binnacle
  const cowlSections = [
    makeSectionRing(...toSteer(0, 1.01, -0.485), 0.105, 0.036, 0, 14, 2.4, "XY", 0),
    makeSectionRing(...toSteer(0, 1.03, -0.455), 0.165, 0.056, 0, 14, 2.5, "XY", 0),
    makeSectionRing(...toSteer(0, 1.042, -0.415), 0.172, 0.062, 0, 14, 2.4, "XY", 0),
    makeSectionRing(...toSteer(0, 1.048, -0.375), 0.145, 0.052, 0, 14, 2.3, "XY", 0),
    makeSectionRing(...toSteer(0, 1.04, -0.352), 0.108, 0.038, 0, 14, 2.2, "XY", 0),
  ];
  steeringBatch.add("paint", loftClosedSections(cowlSections, true, true));

  // Gloss-black instrument bezel & backlit LCD dash display facing rider
  steeringBatch.add(
    "glossBlack",
    new THREE.BoxGeometry(0.148, 0.078, 0.022),
    makeTransform(...toSteer(0, 1.072, -0.388), -0.62, 0, 0)
  );
  steeringBatch.add(
    "dashScreen",
    new THREE.BoxGeometry(0.128, 0.058, 0.008),
    makeTransform(...toSteer(0, 1.076, -0.38), -0.62, 0, 0)
  );
  // Subtle chrome bar accent on front of handlebar cowl
  steeringBatch.add(
    "chrome",
    new THREE.BoxGeometry(0.11, 0.009, 0.012),
    makeTransform(...toSteer(0, 1.028, -0.488), 0.2, 0, 0)
  );

  // Rearview mirrors (chrome stalks + sculpted gloss-black housings + mirror faces)
  for (const side of [-1, 1]) {
    const stalkPts = [
      toSteer(side * 0.152, 1.062, -0.432),
      toSteer(side * 0.175, 1.145, -0.432),
      toSteer(side * 0.245, 1.205, -0.425),
      toSteer(side * 0.285, 1.215, -0.42),
    ];
    steeringBatch.addMany("chrome", makeTube(stalkPts, 0.0052, 12, 8, false, false));
    // Rubber stalk boot
    steeringBatch.add(
      "rubber",
      new THREE.CylinderGeometry(0.011, 0.014, 0.024, 10),
      makeTransform(...toSteer(side * 0.154, 1.072, -0.432), 0, 0, side * -0.15)
    );
    // Sculpted modern hexagonal/oval mirror housing
    const mYaw = side * -0.22;
    steeringBatch.add(
      "glossBlack",
      new THREE.SphereGeometry(0.055, 14, 10),
      makeTransform(...toSteer(side * 0.315, 1.222, -0.418), 0, mYaw, 0, 1.22, 0.72, 0.32)
    );
    // Reflective mirror glass facing rider (+Z)
    steeringBatch.add(
      "chrome",
      new THREE.CylinderGeometry(0.048, 0.048, 0.005, 16),
      makeTransform(...toSteer(side * 0.315, 1.222, -0.402), Math.PI / 2, 0, -mYaw, 1.15, 1, 0.68)
    );
  }

  // ============================================================================
  // 3. SCULPTED FRONT FAIRING (Leg-shield apron, inner shield, headlight, DRL)
  // ============================================================================
  // Multi-station lofted front apron from foot deck up to steering neck
  const apronSections = [
    makeSectionRing(0, 0.255, -0.365, 0.175, 0, 0.072, 18, 2.6, "XZ", 0.05),
    makeSectionRing(0, 0.36, -0.415, 0.188, 0, 0.095, 18, 2.5, "XZ", 0.1),
    makeSectionRing(0, 0.49, -0.475, 0.198, 0, 0.125, 18, 2.5, "XZ", 0.14),
    makeSectionRing(0, 0.62, -0.515, 0.205, 0, 0.132, 18, 2.6, "XZ", 0.12),
    makeSectionRing(0, 0.75, -0.518, 0.198, 0, 0.118, 18, 2.6, "XZ", 0.06),
    makeSectionRing(0, 0.86, -0.488, 0.168, 0, 0.092, 18, 2.5, "XZ", -0.04),
    makeSectionRing(0, 0.945, -0.452, 0.118, 0, 0.068, 18, 2.3, "XZ", -0.1),
  ];
  chassisBatch.add("paint", loftClosedSections(apronSections, true, true));

  // Inner leg-shield matte-black trim panel facing rider
  const innerShieldSections = [
    makeSectionRing(0, 0.26, -0.34, 0.155, 0, 0.032, 14, 2.4, "XZ", 0.05),
    makeSectionRing(0, 0.52, -0.382, 0.172, 0, 0.036, 14, 2.4, "XZ", 0.08),
    makeSectionRing(0, 0.78, -0.412, 0.162, 0, 0.034, 14, 2.4, "XZ", 0.04),
    makeSectionRing(0, 0.92, -0.402, 0.105, 0, 0.026, 14, 2.2, "XZ", -0.05),
  ];
  chassisBatch.add("matteBlack", loftClosedSections(innerShieldSections, true, true));

  // Inner knee-shield details: storage cubby rim, chrome bag hook, ignition bezel
  chassisBatch.add("glossBlack", new THREE.BoxGeometry(0.11, 0.11, 0.022), makeTransform(-0.085, 0.68, -0.385, 0.14, 0.12, 0));
  chassisBatch.add("chrome", new THREE.TorusGeometry(0.016, 0.0045, 8, 14, Math.PI * 1.4), makeTransform(0, 0.70, -0.372, 0.2, Math.PI / 2, 0));
  chassisBatch.add("chrome", new THREE.CylinderGeometry(0.017, 0.017, 0.012, 14), makeTransform(0.075, 0.75, -0.386, Math.PI / 2 + 0.14, 0, 0));

  // Front fascia gloss-black recessed face panel
  chassisBatch.add(
    "glossBlack",
    new THREE.CylinderGeometry(0.112, 0.102, 0.042, 24),
    makeTransform(0, 0.735, -0.618, Math.PI / 2 - 0.16, 0, 0, 1.0, 1.0, 1.05)
  );

  // Iconic circular LED Halo DRL + central projector headlight with chrome bezel & glass lens
  const hlPos = [0, 0.735, -0.635];
  const hlTilt = -0.16;
  // Chrome outer bezel ring
  chassisBatch.add("chrome", new THREE.TorusGeometry(0.082, 0.009, 12, 28), makeTransform(...hlPos, hlTilt, 0, 0));
  // Emissive LED Halo ring
  chassisBatch.add("headlight", new THREE.TorusGeometry(0.070, 0.0075, 10, 28), makeTransform(0, 0.735, -0.632, hlTilt, 0, 0));
  // Central projector emitter
  chassisBatch.add("headlight", new THREE.SphereGeometry(0.028, 14, 10), makeTransform(0, 0.735, -0.625, hlTilt, 0, 0, 1, 1, 0.6));
  // Clear glass domed lens cover
  chassisBatch.add("glass", new THREE.SphereGeometry(0.082, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.48), makeTransform(0, 0.735, -0.615, -Math.PI / 2 + hlTilt, 0, 0));

  // Front amber LED turn signal strips tucked into left & right apron cheeks
  for (const side of [-1, 1]) {
    chassisBatch.add(
      "glossBlack",
      new THREE.BoxGeometry(0.022, 0.078, 0.026),
      makeTransform(side * 0.158, 0.77, -0.568, -0.15, side * -0.45, side * 0.12)
    );
    chassisBatch.add(
      "amber",
      new THREE.BoxGeometry(0.012, 0.064, 0.014),
      makeTransform(side * 0.162, 0.77, -0.576, -0.15, side * -0.45, side * 0.12)
    );
    // Front chrome accent nose trim strip
    chassisBatch.add(
      "chrome",
      new THREE.BoxGeometry(0.008, 0.16, 0.014),
      makeTransform(side * 0.145, 0.56, -0.605, 0.24, side * -0.32, side * -0.06)
    );
  }

  // ============================================================================
  // 4. FOOT DECK (top surface exact at y = 0.24) & UNDERBODY BATTERY BOX
  // ============================================================================
  // Main structural floorboard deck (top at y = 0.236, rubber mat brings surface to exact y = 0.24)
  chassisBatch.add("matteBlack", new THREE.BoxGeometry(0.35, 0.056, 0.42), makeTransform(0, 0.208, -0.17));
  // Tapered underbody battery belly pan (ground clearance y = 0.142)
  const bellySections = [
    makeSectionRing(0, 0.185, -0.39, 0.14, 0.036, 0, 14, 2.8, "XY", 0),
    makeSectionRing(0, 0.18, -0.22, 0.165, 0.04, 0, 14, 2.8, "XY", 0),
    makeSectionRing(0, 0.18, 0.04, 0.165, 0.04, 0, 14, 2.8, "XY", 0),
    makeSectionRing(0, 0.205, 0.24, 0.135, 0.035, 0, 14, 2.6, "XY", 0),
  ];
  chassisBatch.add("matteBlack", loftClosedSections(bellySections, true, true));

  // Non-slip rubber foot deck mat (top surface exact at y = 0.24)
  chassisBatch.add("rubber", new THREE.BoxGeometry(0.31, 0.008, 0.35), makeTransform(0, 0.236, -0.16));
  // Subtle traction ribs on foot deck
  for (let i = -3; i <= 3; i++) {
    chassisBatch.add("rubber", new THREE.BoxGeometry(0.012, 0.003, 0.30), makeTransform(i * 0.042, 0.2405, -0.16));
  }

  // Painted lower side rocker skirts & chrome trim strips along foot deck edges
  for (const side of [-1, 1]) {
    const skirtPts = [
      [side * 0.182, 0.22, -0.38],
      [side * 0.19, 0.205, -0.16],
      [side * 0.188, 0.22, 0.06],
      [side * 0.172, 0.27, 0.22],
    ];
    chassisBatch.addMany("paint", makeTube(skirtPts, 0.024, 16, 10, false, true));

    const trimPts = [
      [side * 0.202, 0.205, -0.32],
      [side * 0.208, 0.198, -0.14],
      [side * 0.204, 0.212, 0.04],
    ];
    chassisBatch.addMany("chrome", makeTube(trimPts, 0.0045, 12, 6, false, true));
  }

  // ============================================================================
  // 5. REAR BODY FAIRING (Under-seat tub, sculpted side panels, tapered tail)
  // ============================================================================
  const bodySections = [
    makeSectionRing(0, 0.45, 0.01, 0.168, 0.185, 0, 20, 2.6, "XY", 0.08),
    makeSectionRing(0, 0.51, 0.14, 0.198, 0.205, 0, 20, 2.5, "XY", 0.04),
    makeSectionRing(0, 0.545, 0.30, 0.206, 0.195, 0, 20, 2.5, "XY", 0.0),
    makeSectionRing(0, 0.59, 0.46, 0.192, 0.162, 0, 20, 2.5, "XY", -0.05),
    makeSectionRing(0, 0.65, 0.61, 0.156, 0.115, 0, 20, 2.4, "XY", -0.08),
    makeSectionRing(0, 0.70, 0.725, 0.115, 0.072, 0, 20, 2.4, "XY", -0.1),
    makeSectionRing(0, 0.715, 0.768, 0.082, 0.042, 0, 20, 2.3, "XY", -0.1),
  ];
  chassisBatch.add("paint", loftClosedSections(bodySections, true, true));

  // Front under-seat matte-black bulkhead panel (behind rider's calves)
  chassisBatch.add("matteBlack", new THREE.BoxGeometry(0.29, 0.41, 0.036), makeTransform(0, 0.465, 0.008, -0.12, 0, 0));

  // Chrome side body accent blades & folded passenger footpegs
  for (const side of [-1, 1]) {
    const bladePts = [
      [side * 0.196, 0.47, 0.06],
      [side * 0.212, 0.54, 0.28],
      [side * 0.192, 0.61, 0.50],
      [side * 0.148, 0.67, 0.65],
    ];
    chassisBatch.addMany("chrome", makeTube(bladePts, 0.0055, 16, 6, false, true));

    // Folded aluminum passenger footpeg tucked cleanly into lower body
    chassisBatch.add("brushedMetal", new THREE.BoxGeometry(0.022, 0.028, 0.105), makeTransform(side * 0.188, 0.34, 0.21, 0.08, side * 0.06, 0));
    chassisBatch.add("rubber", new THREE.BoxGeometry(0.012, 0.02, 0.082), makeTransform(side * 0.198, 0.34, 0.21, 0.08, side * 0.06, 0));
  }

  // ============================================================================
  // 6. SCULPTED SEAT (top surface exact at y = 0.79 at z = +0.17)
  // ============================================================================
  // Each station: center Y + radius Y = top surface Y.
  // At z = 0.17: cy = 0.735, ry = 0.055 => top = 0.790 exact!
  const seatSections = [
    makeSectionRing(0, 0.73, -0.02, 0.105, 0.032, 0, 18, 2.5, "XY", 0),
    makeSectionRing(0, 0.738, 0.06, 0.138, 0.048, 0, 18, 2.6, "XY", 0),
    makeSectionRing(0, 0.735, 0.17, 0.152, 0.055, 0, 18, 2.6, "XY", 0),
    makeSectionRing(0, 0.742, 0.29, 0.156, 0.056, 0, 18, 2.6, "XY", 0),
    makeSectionRing(0, 0.758, 0.42, 0.148, 0.056, 0, 18, 2.6, "XY", 0),
    makeSectionRing(0, 0.768, 0.53, 0.128, 0.048, 0, 18, 2.5, "XY", 0),
    makeSectionRing(0, 0.768, 0.585, 0.082, 0.028, 0, 18, 2.3, "XY", 0),
  ];
  chassisBatch.add("seatLeather", loftClosedSections(seatSections, true, true));

  // Subtle stitched passenger grab strap across mid-seat
  chassisBatch.add("matteBlack", new THREE.BoxGeometry(0.312, 0.008, 0.028), makeTransform(0, 0.798, 0.315, -0.1, 0, 0));

  // ============================================================================
  // 7. CHROME REAR GRAB RAIL, TAIL LIGHT, TURN SIGNALS & REAR MUDGUARD
  // ============================================================================
  const grabPts = [
    [-0.145, 0.735, 0.44],
    [-0.158, 0.752, 0.55],
    [-0.122, 0.772, 0.655],
    [0, 0.782, 0.692],
    [0.122, 0.772, 0.655],
    [0.158, 0.752, 0.55],
    [0.145, 0.735, 0.44],
  ];
  chassisBatch.addMany("chrome", makeTube(grabPts, 0.0125, 28, 10, false, true));

  // Wrap-around red emissive LED tail/brake light bar
  chassisBatch.add("glossBlack", new THREE.BoxGeometry(0.21, 0.058, 0.032), makeTransform(0, 0.708, 0.764, -0.14, 0, 0));
  chassisBatch.add("taillight", new THREE.BoxGeometry(0.185, 0.036, 0.016), makeTransform(0, 0.708, 0.776, -0.14, 0, 0));
  // Rear amber turn signal bars flanking tail light
  for (const side of [-1, 1]) {
    chassisBatch.add(
      "amber",
      new THREE.BoxGeometry(0.026, 0.03, 0.016),
      makeTransform(side * 0.112, 0.702, 0.764, -0.14, side * 0.38, 0)
    );
  }

  // Side cooling louvers and a framed plate, in existing material batches.
  for (const side of [-1,1]) {
    for(let i=0;i<3;i++){
      chassisBatch.add("matteBlack",new THREE.BoxGeometry(0.009,0.058,0.014),
        makeTransform(side*(0.206-i*0.002),0.615,0.29+i*0.033,-0.32,0,0));
    }
  }
  chassisBatch.add("brushedMetal",new THREE.BoxGeometry(0.142,0.074,0.006),makeTransform(0,0.525,0.821,0.36,0,0));
  for(let i=-2;i<=2;i++)chassisBatch.add("matteBlack",new THREE.BoxGeometry(0.012,i%2?0.027:0.038,0.005),
    makeTransform(i*0.024,0.525,0.826,0.36,0,0));

  // Rear inner tire hugger (matte black)
  chassisBatch.add(
    "matteBlack",
    makeCurvedFender(0, WHEEL_Y, WHEEL_Z, 0.286, 0.132, 0.009, -0.35, 1.25, 16, 6)
  );

  // Rear license plate mudguard & red reflector
  chassisBatch.add("matteBlack", new THREE.BoxGeometry(0.14, 0.24, 0.016), makeTransform(0, 0.56, 0.79, 0.42, 0, 0));
  chassisBatch.add("matteBlack", new THREE.BoxGeometry(0.165, 0.115, 0.012), makeTransform(0, 0.525, 0.812, 0.36, 0, 0));
  chassisBatch.add("taillight", new THREE.BoxGeometry(0.068, 0.016, 0.01), makeTransform(0, 0.452, 0.838, 0.36, 0, 0));

  // ============================================================================
  // 8. REAR SWINGARM & DUAL COIL-OVER SUSPENSION
  // ============================================================================
  for (const side of [-1, 1]) {
    const sx = side * 0.105;
    // Tapered cast-aluminum swingarm beam
    const armPts = [
      [side * 0.108, 0.245, 0.23],
      [side * 0.112, 0.255, 0.42],
      [sx, 0.265, WHEEL_Z],
    ];
    chassisBatch.addMany("brushedMetal", makeTube(armPts, 0.021, 12, 8, false, true));
    // Rear axle clamp block
    chassisBatch.add("brushedMetal", new THREE.BoxGeometry(0.026, 0.048, 0.056), makeTransform(sx, 0.265, WHEEL_Z));

    // Dual angled coil-over rear shock absorbers
    const shockBot = [side * 0.115, 0.295, 0.56];
    const shockTop = [side * 0.115, 0.605, 0.445];
    const shockMid = [side * 0.115, 0.45, 0.5025];

    // Inner damper tube & chrome piston rod
    chassisBatch.add("matteBlack", makeCylinderBetween(shockMid, shockTop, 0.014, 0.014, 10));
    chassisBatch.add("chrome", makeCylinderBetween(shockBot, shockMid, 0.007, 0.007, 10));
    // Helical chrome coil spring
    const springStart = [side * 0.115, 0.335, 0.545];
    const springEnd = [side * 0.115, 0.575, 0.456];
    chassisBatch.add("chrome", makeHelicalSpring(springStart, springEnd, 0.021, 0.0042, 8.5, 60, 6));
    // Upper & lower preload collars & clevis eyes
    chassisBatch.add("brushedMetal", makeCylinderBetween(shockBot, springStart, 0.016, 0.022, 10));
    chassisBatch.add("brushedMetal", makeCylinderBetween(springEnd, shockTop, 0.022, 0.016, 10));
    chassisBatch.add("chrome", new THREE.CylinderGeometry(0.012, 0.012, 0.028, 10), makeTransform(...shockBot, 0, 0, Math.PI / 2));
  }

  // Rear swingarm cross-brace & rear brake caliper (right side)
  chassisBatch.add("brushedMetal", new THREE.CylinderGeometry(0.018, 0.018, 0.22, 10), makeTransform(0, 0.245, 0.24, 0, 0, Math.PI / 2));
  chassisBatch.add("brushedMetal", new THREE.BoxGeometry(0.034, 0.056, 0.05), makeTransform(0.072, 0.32, 0.535, -0.3, 0, 0));

  // ============================================================================
  // 9. RETRACTED SIDE KICKSTAND (Left side, folded neatly up & back)
  // ============================================================================
  const ksPivot = [-0.152, 0.165, 0.065];
  const ksTip = [-0.172, 0.205, 0.345];
  // Frame mount bracket & pivot bolt
  chassisBatch.add("matteBlack", new THREE.BoxGeometry(0.028, 0.036, 0.044), makeTransform(...ksPivot));
  chassisBatch.add("chrome", new THREE.CylinderGeometry(0.007, 0.007, 0.036, 8), makeTransform(...ksPivot, 0, 0, Math.PI / 2));
  // Retracted kickstand leg
  chassisBatch.add("matteBlack", makeCylinderBetween(ksPivot, ksTip, 0.0085, 0.011, 10));
  // Foot pad & heel tang
  chassisBatch.add("matteBlack", new THREE.BoxGeometry(0.034, 0.01, 0.046), makeTransform(ksTip[0], ksTip[1] - 0.004, ksTip[2] + 0.012, 0.14, 0, 0));
  chassisBatch.add("chrome", makeCylinderBetween([-0.166, 0.192, 0.26], [-0.205, 0.195, 0.265], 0.0045, 0.0045, 6));
  // Return spring
  chassisBatch.add("chrome", makeCylinderBetween([-0.148, 0.18, 0.085], [-0.162, 0.198, 0.215], 0.0045, 0.0045, 6));

  // ============================================================================
  // 10. MERGE ALL NON-MOVING PARTS PER GROUP BY MATERIAL
  // ============================================================================
  chassisBatch.buildInto(root);
  steeringBatch.buildInto(steering);
  frontWheelBatch.buildInto(frontWheel);
  rearWheelBatch.buildInto(rearWheel);

  return {
    root,
    tail: materials.taillight,
    stop: motorMaterial(Object.assign(materials.taillight.clone(),{emissiveIntensity:5.6}),"lens"),
    paint: materials.paint,
    wheels: [frontWheel, rearWheel],
    steering,
  };
}
