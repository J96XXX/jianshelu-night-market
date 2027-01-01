import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {paperBag} from "./apparel.js";
import {detailMaps} from "./detailMaps.js";

const mat = (color, roughness = 0.55, metalness = 0.05, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

const palette = {
  drink: [0xd8965c, 0xe55748, 0xf9b940],
  sleeve: [0xd2a065, 0xe3bd81, 0xb9874b],
  roast: [0xa44b25, 0xc96c32, 0x89351d],
  soup: [0xffac43, 0xf36e26, 0xffd584],
  bowl: [0x352626, 0x164844, 0x414966],
  pancake: [0xf3b254, 0xd48436, 0xf9c471],
  band: [0xca402a, 0x9f392a, 0x2b6c57],
  paper: [0xf4e4cf, 0xe7bf8f, 0xf5dfb2],
};
function finish(type, color, roughness, extra = {}) {
  const role = typeof color === "string" ? color : "";
  return mat(role ? palette[role][0] : color, roughness, 0, {
    ...(type ? detailMaps(type) : {}), name: role, ...extra,
  });
}

function add(parent, geo, material, pos, rot, scale) {
  const m = new THREE.Mesh(geo, material);
  if (pos) m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  if (scale) m.scale.set(scale[0], scale[1], scale[2]);
  m.receiveShadow = true;
  m.userData.receiveOnly = true;
  parent.add(m);
  return m;
}

function buildTea(g) {
  const clear = finish("dew", 0xffffff, 0.23, { transparent: true, opacity: 0.44, depthWrite: false });
  const bobaMat = mat(0x21110b, 0.16, 0.05);
  const iceMat = mat(0xf2f9ff, 0.1, 0.02, { transparent: true, opacity: 0.45, depthWrite: false });

  // Milk tea, creamy foam cap, and boba pearls
  add(g, new THREE.CylinderGeometry(0.041, 0.029, 0.132, 22), finish(null, "drink", 0.24), [0, -0.011, 0]);
  add(g, new THREE.CylinderGeometry(0.0415, 0.041, 0.016, 22), mat(0xfff2dc, 0.42), [0, 0.062, 0]);
  const pearlGeo = new THREE.SphereGeometry(0.0056, 8, 6);
  for (let i = 0; i < 16; i++) {
    const a = (i / 10) * Math.PI * 2 + (i > 9 ? 0.3 : 0);
    const r = i < 10 ? 0.0268 : 0.0278;
    const y = i < 10 ? -0.068 + (i % 2) * 0.008 : -0.058 + (i % 3) * 0.006;
    add(g, pearlGeo, bobaMat, [Math.cos(a) * r, y, Math.sin(a) * r]);
  }
  const iceGeo = new THREE.BoxGeometry(0.015, 0.014, 0.015);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.55 + 0.4;
    add(g, iceGeo, iceMat, [Math.cos(a) * 0.017, 0.071 + (i % 2) * 0.004, Math.sin(a) * 0.017], [0.3, a, 0.25]);
  }

  // Translucent cup, kraft grip sleeve, rim, dome lid, and wide straw
  add(g, new THREE.CylinderGeometry(0.045, 0.032, 0.16, 24), clear, [0, 0, 0]);
  add(g, new THREE.CylinderGeometry(0.0412, 0.0372, 0.052, 24, 1, true), finish("kraft", "sleeve", 0.95, { side: THREE.DoubleSide }), [0, -0.004, 0]);
  add(g, new THREE.TorusGeometry(0.0452, 0.003, 8, 24), mat(0xf6efe6, 0.25), [0, 0.08, 0], [Math.PI / 2, 0, 0]);
  add(g, new THREE.SphereGeometry(0.0445, 22, 10, 0, Math.PI * 2, 0, Math.PI * 0.48), clear, [0, 0.08, 0]);
  add(g, new THREE.CylinderGeometry(0.0065, 0.0065, 0.23, 12), mat(0xd9483b, 0.3), [0.008, 0.046, 0], [0, 0, -0.14]);
}

function buildSkewer(g) {
  const bamboo = mat(0xdcb77a, 0.76);
  const meats = [finish("char", 0x9c4724, 0.55), finish("char", "roast", 0.49), finish("char", 0x7f321b, 0.62)];
  const vegMat = mat(0x4b7d2b, 0.48);
  const spiceMat = mat(0xd9421c, 0.65);
  const stickGeo = new THREE.CylinderGeometry(0.0022, 0.0022, 0.245, 8);
  const tipGeo = new THREE.ConeGeometry(0.0024, 0.014, 8);
  const meatGeo = new THREE.SphereGeometry(0.0165, 10, 8);
  const vegGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.009, 10);
  const speckGeo = new THREE.SphereGeometry(0.0022, 5, 4);

  [-1, 0, 1].forEach((idx) => {
    const s = new THREE.Group();
    s.position.set(idx * 0.004, 0, idx === 0 ? 0.004 : -0.003);
    s.rotation.set(idx === 0 ? 0.03 : -0.02, 0, -idx * 0.14);
    add(s, stickGeo, bamboo, [0, 0.068, 0]);
    add(s, tipGeo, bamboo, [0, 0.197, 0]);
    for (let i = 0; i < 4; i++) {
      const y = 0.066 + i * 0.034;
      add(s, meatGeo, meats[(i + idx + 3) % 3], [0, y, 0], [0.2 * i, i * 1.1, 0.15 * idx], [1.05, 0.82, 0.88]);
      add(s, speckGeo, spiceMat, [0.006 * (i % 2 ? 1 : -1), y + 0.003, 0.014]);
      if (i < 3) add(s, vegGeo, vegMat, [0, y + 0.017, 0], [0.1, i, 0.08]);
    }
    g.add(s);
  });

  // Paper grip sleeve around the lower bundle at (0, 0, 0)
  add(g, new THREE.CylinderGeometry(0.013, 0.01, 0.056, 14), finish("kraft", 0xf2e3c9, 0.92), [0, 0, 0]);
  add(g, new THREE.TorusGeometry(0.0116, 0.0014, 6, 14), mat(0xc73e28, 0.7), [0, 0.006, 0], [Math.PI / 2, 0, 0]);
}

function buildBowl(g) {
  const ceramic = finish(null, "bowl", 0.32, { metalness: 0.08 });
  const pts = [
    [0, -0.044], [0.04, -0.044], [0.042, -0.034], [0.058, -0.016],
    [0.075, 0.018], [0.082, 0.054], [0.076, 0.054], [0.068, 0.018], [0.044, -0.02], [0, -0.026],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  add(g, new THREE.LatheGeometry(pts, 26), ceramic);
  add(g, new THREE.TorusGeometry(0.079, 0.0035, 8, 26), mat(0xc93b26, 0.3), [0, 0.054, 0], [Math.PI / 2, 0, 0]);

  // Rich broth & wavy noodle mound
  add(g, new THREE.CylinderGeometry(0.073, 0.068, 0.008, 24), finish("broth", "soup", 0.31), [0, 0.036, 0]);
  const bubble = new THREE.SphereGeometry(1, 6, 4);
  const foam = mat(0xffd997, 0.29, 0);
  for (let i = 0; i < 21; i++) {
    const theta = Math.floor(i / 7) * 2.14 + (i % 7) * 0.047;
    const size = 0.0016 + 0.00084 * Math.cos(i * 17);
    const radius = 0.065 + Math.sin(i * 8) * 0.0017;
    add(g, bubble, foam, [Math.cos(theta) * radius, 0.0401, Math.sin(theta) * radius],
      null, [size, size * 0.59, size]);
  }
  const noodleMat = mat(0xf2ca6b, 0.42);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.052, 0.037, Math.sin(a) * 0.052),
      new THREE.Vector3(Math.cos(a + 0.7) * 0.028, 0.054 + (i % 2) * 0.005, Math.sin(a + 0.7) * 0.028),
      new THREE.Vector3(Math.cos(a + 1.8) * 0.045, 0.04, Math.sin(a + 1.8) * 0.045),
    ]);
    add(g, new THREE.TubeGeometry(curve, 14, 0.0034, 6, false), noodleMat);
  }

  // Soft-boiled egg halves, seared pork slice, and scallions
  const whiteMat = mat(0xfffaf0, 0.28);
  const yolkMat = mat(0xf08c1a, 0.18);
  [[-0.018, 0.053, 0.026, -0.25], [0.02, 0.051, 0.024, 0.22]].forEach(([x, y, z, rz]) => {
    const egg = new THREE.Group();
    egg.position.set(x, y, z);
    egg.rotation.set(0.35, rz, -rz * 0.6);
    add(egg, new THREE.SphereGeometry(0.02, 12, 8), whiteMat, [0, 0, 0], null, [0.85, 0.42, 1.1]);
    add(egg, new THREE.SphereGeometry(0.01, 10, 8), yolkMat, [0, 0.004, 0.003], null, [1, 0.65, 1]);
    g.add(egg);
  });
  add(g, new THREE.CylinderGeometry(0.023, 0.023, 0.006, 16), mat(0xa8502c, 0.35), [-0.034, 0.052, -0.018], [0.22, 0.3, -0.25]);

  const scalGeo = new THREE.TorusGeometry(0.0044, 0.0016, 6, 10);
  const scalMat = mat(0x52ad38, 0.42);
  for (let i = 0; i < 12; i++) {
    const a = i * 2.1;
    const r = 0.012 + (i % 4) * 0.013;
    add(g, scalGeo, scalMat, [Math.cos(a) * r, 0.053 + (i % 2) * 0.004, Math.sin(a) * r], [Math.PI / 2 + 0.2, 0.2 * i, 0]);
  }

  // Lacquered chopsticks angled up for a ~0.21m silhouette
  const stickMat = mat(0x6b3a1e, 0.42);
  const chopGeo = new THREE.CylinderGeometry(0.0018, 0.0038, 0.21, 8);
  add(g, chopGeo, stickMat, [0.046, 0.088, -0.01], [0.14, 0, -0.46]);
  add(g, chopGeo, stickMat, [0.054, 0.094, 0.006], [0.1, 0, -0.52]);
}

function buildWrap(g) {
  // Paper sleeve centered at grip (0, 0, 0) with red street-food band
  add(g, new THREE.CylinderGeometry(0.044, 0.031, 0.145, 20), finish("kraft", 0xf2d7ad, 0.95), [0, -0.028, 0], null, [1.05, 1, 0.68]);
  add(g, new THREE.CylinderGeometry(0.0422, 0.0385, 0.034, 20, 1, true), finish("kraft", "band", 0.82, { side: THREE.DoubleSide }), [0, -0.015, 0], null, [1.06, 1, 0.69]);

  // Folded golden jianbing crepe, egg edge, sauce glaze, and crispy cracker
  add(g, new THREE.CylinderGeometry(0.041, 0.036, 0.095, 20), finish("crepe", "pancake", 0.74), [0, 0.056, 0], null, [1.02, 1, 0.64]);
  add(g, new THREE.CylinderGeometry(0.0415, 0.0405, 0.012, 20), finish("crepe", 0xffce59, 0.61), [0, 0.098, 0], null, [0.98, 1, 0.62]);
  add(g, new THREE.BoxGeometry(0.036, 0.044, 0.007), finish("crepe", 0xf59a39, 0.72), [0.003, 0.098, -0.004], [0.08, 0.12, -0.1]);
  add(g, new THREE.SphereGeometry(0.014, 10, 8), mat(0x4a2010, 0.2), [-0.008, 0.088, 0.022], null, [1.4, 0.45, 0.35]);

  // Crisp lettuce leaves fanning out the top + sesame flecks
  const leafGeo = new THREE.SphereGeometry(0.023, 10, 8);
  const greens = [mat(0x5eb839, 0.52), mat(0x7ed149, 0.5)];
  for (let i = 0; i < 6; i++) {
    const t = (i - 2.5) * 0.014;
    add(g, leafGeo, greens[i % 2], [t, 0.104 + (i % 2) * 0.008, 0.006 + (i % 3) * 0.004], [0.35, t * 8, -t * 14], [0.9, 1.1, 0.25]);
  }
  const seedGeo = new THREE.SphereGeometry(0.0018, 5, 4);
  const seedMat = mat(0xf7ebd2, 0.5);
  for (let i = 0; i < 8; i++) {
    add(g, seedGeo, seedMat, [(i - 3.5) * 0.008, 0.062 + (i % 3) * 0.011, 0.0265]);
  }
}

function buildBag(g) {
  const paper = finish("bag", "paper", 0.94);
  const accent = finish("kraft", "band", 0.87);
  const gold = mat(0xc9963b, 0.28, 0.68);
  const cord = mat(0x8c472a, 0.66);

  // Main bag body (grip at handles y=0; bag spans y=-0.075 down to y=-0.295 => 0.30m tall)
  add(g, paperBag(.22,.22,.09), paper, [0, -.185, 0]);
  add(g, new THREE.BoxGeometry(.221,.009,.091), accent, [0,-.079,0]);
  add(g, new THREE.BoxGeometry(0.222, 0.036, 0.092), accent, [0, -0.277, 0]);
  add(g, new THREE.BoxGeometry(0.206, 0.014, 0.076), mat(0x473830, 0.9), [0, -0.078, 0]);

  // Side gusset creases & peeking boutique tissue paper
  const gussetGeo = new THREE.BoxGeometry(.003, .21, .004);
  [-1,1].forEach(side => add(g, gussetGeo, finish("kraft",0xe3d0b8,.94),
    [side*.098,-.185,0],[0,0,side*.118]));
  const tissueGeo = new THREE.BoxGeometry(0.095, 0.075, 0.004);
  add(g, tissueGeo, finish("kraft", 0xf28c6b, 0.81), [-0.03, -0.062, -0.005], [0.18, 0.15, 0.22]);
  add(g, tissueGeo, finish("kraft", 0xffdbc4, 0.85), [0.032, -0.058, 0.008], [-0.15, -0.12, -0.18]);

  // Front gold emblem (+Z)
  add(g, new THREE.TorusGeometry(0.026, 0.0024, 8, 24), gold, [0, -0.175, 0.0458]);
  add(g, new THREE.BoxGeometry(0.02, 0.02, 0.002), gold, [0, -0.175, 0.0456], [0, 0, Math.PI / 4]);

  // Grommets and arched cord handles meeting at hand grip (0, 0, 0)
  const gromGeo = new THREE.TorusGeometry(0.0046, 0.0014, 6, 12);
  [-1, 1].forEach((side) => {
    const z = side * 0.044;
    [-0.046, 0.046].forEach((x) => add(g, gromGeo, gold, [x, -0.094, side * 0.0456]));
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.046, -0.094, z),
      new THREE.Vector3(-0.034, -0.022, side * 0.022),
      new THREE.Vector3(0, 0.002, side * 0.009),
      new THREE.Vector3(0.034, -0.022, side * 0.022),
      new THREE.Vector3(0.046, -0.094, z),
    ]);
    add(g, new THREE.TubeGeometry(curve, 22, 0.0038, 8, false), cord);
  });
}

const BUILDERS = { tea: buildTea, skewer: buildSkewer, bowl: buildBowl, wrap: buildWrap, bag: buildBag };

// Bake the modelling transforms once in the original grip coordinate frame.
// The scene receives independent groups, sharing immutable geometry and maps.
const prototypes = new Map();
function buildProp(key) {
  const source = new THREE.Group();
  BUILDERS[key](source);
  source.updateMatrixWorld(true);
  const groups = new Map();
  source.traverse(m => {
    if (!m.isMesh) return;
    if (!groups.has(m.material)) groups.set(m.material, []);
    groups.get(m.material).push(m.geometry.clone().applyMatrix4(m.matrixWorld));
  });
  const prop = new THREE.Group();
  prop.name = `food_${key}`;
  for (const [material, parts] of groups) {
    add(prop, parts.length === 1 ? parts[0] : mergeGeometries(parts), material);
  }
  return prop;
}

export function makeFood(kind = "tea", tone = 0) {
  const name = String(kind).toLowerCase();
  const key = Object.prototype.hasOwnProperty.call(BUILDERS, name) ? name : "tea";
  if (!prototypes.has(key)) prototypes.set(key, [buildProp(key)]);
  const variants = prototypes.get(key);
  const index = tone === 1 || tone === 2 ? tone : 0;
  if (!variants[index]) {
    const model = variants[0].clone();
    for (const mesh of model.children) {
      const colors = palette[mesh.material.name];
      if (!colors) continue;
      mesh.material = mesh.material.clone();
      mesh.material.color.setHex(colors[index]);
    }
    variants[index] = model;
  }
  return variants[index].clone();
}
