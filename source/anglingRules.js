export const CAST_DURATION = 0.76;
const WAIT_MIN = 1.5;
const WAIT_MAX = 3.8;
const NIBBLE_DURATION = 0.48;
export const BITE_DURATION = 1.65;
export const REEL_TIMEOUT = 20;
const MAX_DT = 0.095;
export const grades = ['普通', '银星', '金星'];
export const priceRates = [1, 1.25, 1.5];
export const SILVER = .65, PERFECT = .90;
const WINDUP = 1.35;

export function rodLift(f) {
  const wind = .55 * (f.power || 0);
  if (f.phase === 'charge') return wind;
  if (f.phase !== 'cast') return 0;
  const swing = Math.min(1, f.elapsed / .51);
  return Math.sin(swing * Math.PI) + wind * Math.max(0, 1 - swing * 2);
}

// Raised decks require extra clearance even on the weakest cast.
export function castStats(power, min = 3.5, out = {}) {
  const strength = clamp(Number(power) || 0, 0, 1);
  const grade = strength >= PERFECT ? 2 : strength >= SILVER ? 1 : 0;
  out.power = strength;
  out.min = min;
  out.distance = min + (min>6.5?3:6.5-min) * strength;
  out.grade = grade;
  return out;
}

export function prepareLine(spot, min) {
  return castStats(0, min, { phase: 'ready', elapsed: 0, spot });
}

export function chargeLine(f) {
  if (f.phase !== 'ready') return;
  f.phase = 'charge';
  f.elapsed = 0;
}

function extraCatch(grade, rng) {
  const chance = rng();
  if (chance < (grade === 2 ? .15 : .07)) {
    return { name: '宝箱', price: 20 + Math.round(clamp(rng(), 0, 1) * 20) };
  }
  if (chance < (grade === 2 ? .31 : .23)) return { name: '海草', price: 3 };
  return null;
}

export function saleValue(fish) {
  return fish.price + (fish.bonus?.price || 0);
}

export const pierX = {西栈桥: -22, 中央栈桥: 2, 东栈桥: 28};
const VALID_SPOTS = new Set(Object.keys(pierX));
const VALID_WEATHERS = new Set(['night', 'rain', 'dusk', 'day']);

export const species = [
  { id: 'yellow_croaker', name: '小黄鱼', rare: false, color: 0xd8a848 },
  { id: 'sea_bream', name: '黑鲷', rare: false, color: 0x6c7a89 },
  { id: 'hairtail', name: '带鱼', rare: false, color: 0xc5d2de },
  { id: 'sea_bass', name: '海鲈鱼', rare: false, color: 0x8ea4b5 },
  { id: 'grouper', name: '石斑鱼', rare: true, color: 0x9e5b40 },
  { id: 'red_snapper', name: '真鲷', rare: true, color: 0xd96b5a },
];

const SPECIES_META = {
  yellow_croaker: {
    minKg: 0.25,
    maxKg: 0.65,
    minPrice: 6,
    maxPrice: 14,
    fight: 0.05,
    baseWeight: 26,
    spot: { 西栈桥: 1.4, 中央栈桥: 1.0, 东栈桥: 0.75 },
    weather: { day: 1.25, night: 1.0, rain: 0.85, dusk: 1.35 },
  },
  sea_bream: {
    minKg: 0.55,
    maxKg: 1.35,
    minPrice: 12,
    maxPrice: 24,
    fight: 0.35,
    baseWeight: 22,
    spot: { 西栈桥: 1.35, 中央栈桥: 1.0, 东栈桥: 0.9 },
    weather: { day: 1.35, night: 0.9, rain: 1.25, dusk: 1.2 },
  },
  hairtail: {
    minKg: 0.45,
    maxKg: 1.2,
    minPrice: 10,
    maxPrice: 22,
    fight: 0.45,
    baseWeight: 22,
    spot: { 西栈桥: 0.85, 中央栈桥: 1.35, 东栈桥: 1.0 },
    weather: { day: 0.65, night: 1.5, rain: 0.9, dusk: 0.75 },
  },
  sea_bass: {
    minKg: 0.9,
    maxKg: 2.1,
    minPrice: 18,
    maxPrice: 32,
    fight: 0.62,
    baseWeight: 18,
    spot: { 西栈桥: 0.85, 中央栈桥: 1.25, 东栈桥: 1.2 },
    weather: { day: 0.92, night: 1.15, rain: 1.3, dusk: 0.95 },
  },
  grouper: {
    minKg: 1.4,
    maxKg: 3.1,
    minPrice: 32,
    maxPrice: 48,
    fight: 0.85,
    baseWeight: 7,
    spot: { 西栈桥: 1.3, 中央栈桥: 0.85, 东栈桥: 1.35 },
    weather: { day: 0.84, night: 1.15, rain: 1.55, dusk: 0.9 },
  },
  red_snapper: {
    minKg: 1.8,
    maxKg: 3.8,
    minPrice: 40,
    maxPrice: 58,
    fight: 1.0,
    baseWeight: 5,
    spot: { 西栈桥: 0.75, 中央栈桥: 0.95, 东栈桥: 1.65 },
    weather: { day: 1.18, night: 0.85, rain: 1.2, dusk: 1.55 },
  },
};

const sessionMeta = new WeakMap();

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function normalizeSpot(spot) {
  return VALID_SPOTS.has(spot) ? spot : '中央栈桥';
}

function normalizeWeather(weather) {
  return VALID_WEATHERS.has(weather) ? weather : 'night';
}

function weightsAt(spot, weather) {
  let total = 0;
  const weights = species.map((sp) => {
    const meta = SPECIES_META[sp.id];
    const w = meta.baseWeight * meta.spot[spot] * meta.weather[weather];
    total += w;
    return w;
  });

  return {weights, total};
}

// Compare the normalized shares under the same sky, not just the raw
// multipliers. Reading the guide consumes no draws from the fishing RNG.
export function pierTips(period) {
  const spots = [...VALID_SPOTS];
  const rows = spots.map(spot => weightsAt(spot, normalizeWeather(period)));
  return species.map((_,i) => {
    const shares = rows.map(row => row.weights[i] / row.total);
    const best = Math.max(...shares);
    return {spot: spots[shares.indexOf(best)], percent: Math.round(best * 100)};
  });
}

function rollFish(spot, weather, rng) {
  const {weights, total} = weightsAt(spot, weather);
  let roll = clamp(rng(), 0, 0.999999999) * total;
  let picked = species[species.length - 1];
  for (let i = 0; i < species.length; i += 1) {
    roll -= weights[i];
    if (roll < 0) {
      picked = species[i];
      break;
    }
  }

  const meta = SPECIES_META[picked.id];
  const sizeRatio = clamp(rng(), 0, 1);
  const kg = Math.round((meta.minKg + (meta.maxKg - meta.minKg) * sizeRatio) * 100) / 100;
  const rawPrice = meta.minPrice + (meta.maxPrice - meta.minPrice) * sizeRatio;
  const price = clamp(Math.round(rawPrice), 6, 58);

  return {
    id: picked.id,
    name: picked.name,
    kg,
    price,
    rare: picked.rare,
    color: picked.color,
  };
}

function getFishDifficulty(fish) {
  if (!fish) return 0.35;
  const meta = SPECIES_META[fish.id];
  if (!meta) {
    return clamp(((fish.kg || 1) - 0.25) / 3.55, 0, 1);
  }
  const span = Math.max(0.01, meta.maxKg - meta.minKg);
  const sizeNorm = clamp(((fish.kg || meta.minKg) - meta.minKg) / span, 0, 1);
  return clamp(meta.fight * 0.78 + sizeNorm * 0.22, 0, 1);
}

function getInternal(f) {
  let meta = sessionMeta.get(f);
  if (!meta) {
    meta = {
      waitDuration: (WAIT_MIN + WAIT_MAX) * 0.5,
      tugPhase: 0,
    };
    sessionMeta.set(f, meta);
  }
  return meta;
}

function failSession(f, reason) {
  f.phase = 'miss';
  f.elapsed = 0;
  f.holding = false;
  f.reason = reason;
}

export function castLine(spot, weather, rng = Math.random, power = 0, min) {
  const safeSpot = normalizeSpot(spot);
  const safeWeather = normalizeWeather(weather);
  const fish = rollFish(safeSpot, safeWeather, rng);

  const stats = castStats(power, min);
  fish.grade = stats.grade;
  fish.basePrice = fish.price;
  fish.price = Math.round(fish.basePrice * priceRates[fish.grade]);
  const f = {
    ...stats,
    phase: 'cast',
    elapsed: 0,
    progress: 0,
    tension: 0,
    holding: false,
    reason: '',
    fish,
    spot: safeSpot,
  };

  sessionMeta.set(f, {
    waitDuration: WAIT_MIN + clamp(rng(), 0, 1) * (WAIT_MAX - WAIT_MIN),
    tugPhase: clamp(rng(), 0, 1) * Math.PI * 2,
  });

  fish.bonus = extraCatch(fish.grade, rng);
  return f;
}

export function resetLine(f, spot, weather, rng = Math.random) {
  const next = castLine(spot ?? f?.spot, weather, rng);
  if (!f || typeof f !== 'object') return next;
  for (const key of Object.keys(f)) delete f[key];
  Object.assign(f, next);
  sessionMeta.set(f, sessionMeta.get(next));
  return f;
}

export function strikeLine(f) {
  if (!f) return f;
  if (f.phase === 'wait') {
    failSession(f, '提竿太早，鱼还没上钩');
  } else if (f.phase === 'nibble') {
    failSession(f, '鱼只是轻啄试探，提竿早了');
  } else if (f.phase === 'bite') {
    f.phase = 'reel';
    f.elapsed = 0;
    const difficulty = getFishDifficulty(f.fish);
    // Y is normalized from bottom to top. The same coordinates drive the HUD.
    f.speed = .86 + 1.02 * difficulty;
    f.jumpHeight = .045 + .17 * difficulty;
    f.stamina = 4.35 + 3.75 * difficulty;
    f.barSize = .36 - .068 * difficulty;
    f.barY = f.fishY = .46;
    f.velocity = f.strain = 0;
    f.tracking = true;
    f.progress = .24;
    f.tension = .66;
    f.reason = '';
  }
  return f;
}

export function tickLine(f, dt, holding = false) {
  if (!f) return f;
  const step = clamp(Number(dt) || 0, 0, MAX_DT);
  if (step <= 0) return f;

  if (f.phase === 'caught' || f.phase === 'miss') {
    f.elapsed += step;
    f.holding = false;
    return f;
  }

  if (f.phase === 'ready') return f;
  if (f.phase === 'charge') {
    f.elapsed += step;
    const cycle = (f.elapsed / WINDUP) % 2;
    castStats(1 - Math.abs(cycle - 1), f.min, f);
    return f;
  }

  const meta = getInternal(f);

  if (f.phase === 'cast') {
    f.holding = false;
    f.elapsed += step;
    if (f.elapsed >= CAST_DURATION) {
      f.phase = 'wait';
      f.elapsed = 0;
    }
    return f;
  }

  f.holding = Boolean(holding);

  if (f.phase === 'wait') {
    f.elapsed += step;
    if (f.elapsed >= meta.waitDuration) {
      f.phase = 'nibble';
      f.elapsed = 0;
    }
    return f;
  }

  if (f.phase === 'nibble') {
    f.elapsed += step;
    if (f.elapsed >= NIBBLE_DURATION) {
      f.phase = 'bite';
      f.elapsed = 0;
    }
    return f;
  }

  if (f.phase === 'bite') {
    f.elapsed += step;
    if (f.elapsed >= BITE_DURATION) {
      failSession(f, '错过了咬钩时机，鱼跑了');
    }
    return f;
  }

  // Keep acceleration and edge collisions stable at low render rates.
  if (f.phase === 'reel') {
    const steps = Math.ceil(step * 90);
    for (let i = 0; i < steps && f.phase === 'reel'; i++) {
      reelStep(f, meta.tugPhase, step / steps);
    }
  }
  return f;
}

function reelStep(f, seed, dt) {
  f.elapsed += dt;
  const t = f.elapsed * f.speed;
  // Continuous swimming with staggered, short leaps toward the opposite depth.
  const swim = .5 + .24 * Math.sin(t + seed) + .096 * Math.sin(1.63*t - seed);
  const beat = (t + seed*.5) % 5.6;
  const arc = clamp((beat - 3.4) / 1.65, 0, 1);
  const launch = t - beat + 3.4;
  const leap = (Math.sin(launch + seed) > 0 ? -1 : 1) * f.jumpHeight * 4*arc*(1-arc);
  f.fishY = clamp(.46 + (swim + leap - .46) * Math.min(1, f.elapsed*2.35), .06, .94);

  const half = f.barSize / 2;
  const accel = f.holding ? 5.7 : -5.3;
  f.velocity = clamp(f.velocity + (accel - 5.9*f.velocity)*dt, -1, 1);
  f.barY = clamp(f.barY + f.velocity*dt, half, 1-half);
  const ceiling = f.barY >= 1-half;
  if (ceiling || f.barY <= half) f.velocity = 0;
  const gap = f.barY - f.fishY;
  f.tracking = Math.abs(gap) <= half;

  // Rod tension reflects how far the line leads the fish, including inertia.
  f.tension = clamp(.66 + 1.5*gap + .23*f.velocity, 0, 1);
  f.strain = ceiling && f.holding ? f.strain + dt : 0;
  f.progress = clamp(f.progress + dt * (f.tracking ? .76 / f.stamina : -.11), 0, 1);
  if (f.strain >= 1.55) return failSession(f, '持续顶格，鱼线崩断了');
  if (f.progress >= 1) {
    f.phase = 'caught';
    f.elapsed = 0;
    f.holding = false;
  } else if (f.elapsed >= REEL_TIMEOUT) {
    failSession(f, '遛鱼超时，鱼挣脱跑了');
  }
}
