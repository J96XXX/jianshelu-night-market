import assert from 'node:assert/strict';
import { castLine, tickLine, strikeLine, species } from './anglingRules.js';

const PIERS = ['西栈桥', '中央栈桥', '东栈桥'];
const WEATHERS = ['night', 'dusk', 'rain'];
const FRAMERATES_DT = [1 / 60, 1 / 30, 0.05, 0.09];
const CJK_RE = /[\u4e00-\u9fff]/;

function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function assertInvariants(f) {
  assert.ok(f && typeof f === 'object', 'session must be an object');
  assert.ok(
    ['cast', 'wait', 'nibble', 'bite', 'reel', 'caught', 'miss'].includes(f.phase),
    `unexpected phase: ${f.phase}`
  );
  assert.equal(typeof f.elapsed, 'number');
  assert.ok(Number.isFinite(f.elapsed) && f.elapsed >= 0, `invalid elapsed: ${f.elapsed}`);
  assert.equal(typeof f.progress, 'number');
  assert.ok(f.progress >= 0 && f.progress <= 1, `progress out of [0,1]: ${f.progress}`);
  assert.equal(typeof f.tension, 'number');
  assert.ok(f.tension >= 0 && f.tension <= 1, `tension out of [0,1]: ${f.tension}`);
  assert.equal(typeof f.holding, 'boolean');
  assert.equal(typeof f.spot, 'string');
  assert.ok(CJK_RE.test(f.spot), `spot must be Chinese: ${f.spot}`);
}

function assertValidFish(fish, validIds) {
  assert.ok(fish && typeof fish === 'object', 'fish must be an object');
  assert.equal(typeof fish.id, 'string');
  assert.ok(validIds.has(fish.id), `unknown fish id: ${fish.id}`);
  assert.equal(typeof fish.name, 'string');
  assert.ok(CJK_RE.test(fish.name), `fish.name must be Chinese: ${fish.name}`);
  assert.equal(typeof fish.kg, 'number');
  assert.ok(Number.isFinite(fish.kg) && fish.kg > 0, `invalid fish.kg: ${fish.kg}`);
  assert.equal(typeof fish.price, 'number');
  assert.ok(
    Number.isFinite(fish.price) && fish.price >= 6 && fish.price <= 58,
    `fish.price out of [6,58]: ${fish.price}`
  );
  assert.equal(typeof fish.rare, 'boolean');
  assert.equal(typeof fish.color, 'number');
  assert.ok(
    Number.isInteger(fish.color) && fish.color >= 0 && fish.color <= 0xffffff,
    `invalid fish.color hex: ${fish.color}`
  );
}

function advanceUntil(f, targetPhase, dt, maxSeconds = 10, holding = false) {
  let elapsed = 0;
  const maxSteps = Math.ceil(maxSeconds / dt) + 2;
  for (let i = 0; i < maxSteps && f.phase !== targetPhase; i++) {
    tickLine(f, dt, holding);
    elapsed += dt;
    assertInvariants(f);
  }
  assert.equal(
    f.phase,
    targetPhase,
    `expected phase ${targetPhase} within ${maxSeconds}s, got ${f.phase}`
  );
  return elapsed;
}

function reelWithHysteresis(f, dt, maxSeconds = 15) {
  let hold = true;
  let elapsed = 0;
  const maxSteps = Math.ceil(maxSeconds / dt) + 2;
  for (let i = 0; i < maxSteps && f.phase === 'reel'; i++) {
    if (f.tension > 0.75) hold = false;
    else if (f.tension < 0.60) hold = true;
    tickLine(f, dt, hold);
    elapsed += dt;
    assertInvariants(f);
    if (f.phase === 'reel') {
      assert.equal(f.holding, hold, 'f.holding should reflect tickLine holding arg');
    }
  }
  return elapsed;
}

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

test('species array defines 6 unique ids', () => {
  assert.ok(Array.isArray(species), 'species must be an array');
  assert.equal(species.length, 6, 'species must contain 6 entries');
  const ids = new Set(species.map((s) => s?.id));
  assert.equal(ids.size, 6, 'species ids must be unique');
  for (const id of ids) {
    assert.ok(typeof id === 'string' && id.length > 0, `invalid species id: ${id}`);
  }
});

test('deterministic seeded RNG reproduces identical session and fish', () => {
  const run = () => {
    const f = castLine('中央栈桥', 'night', makeRng(1337));
    advanceUntil(f, 'bite', 1 / 60, 8);
    strikeLine(f);
    const reelSec = reelWithHysteresis(f, 1 / 60);
    return { phase: f.phase, progress: f.progress, tension: f.tension, fish: f.fish, reelSec };
  };
  assert.deepEqual(run(), run());
});

test('phase timings: cast 0.76s -> wait 1.5..3.8s -> nibble 0.48s -> bite 1.65s -> miss', () => {
  const dt = 0.01;
  const waitDurations = [];

  for (let seed = 1; seed <= 36; seed++) {
    const f = castLine(PIERS[seed % 3], WEATHERS[seed % 3], makeRng(seed * 97));
    assert.equal(f.phase, 'cast');
    assert.equal(f.spot, PIERS[seed % 3]);
    assertInvariants(f);

    const castSec = advanceUntil(f, 'wait', dt, 2);
    assert.ok(castSec >= 0.74 && castSec <= 0.79, `cast duration ${castSec.toFixed(3)}s`);

    const waitSec = advanceUntil(f, 'nibble', dt, 5);
    assert.ok(waitSec >= 1.48 && waitSec <= 3.85, `wait duration ${waitSec.toFixed(3)}s`);
    waitDurations.push(waitSec);

    const nibbleSec = advanceUntil(f, 'bite', dt, 2);
    assert.ok(nibbleSec >= 0.46 && nibbleSec <= 0.51, `nibble duration ${nibbleSec.toFixed(3)}s`);

    const biteSec = advanceUntil(f, 'miss', dt, 3);
    assert.ok(biteSec >= 1.63 && biteSec <= 1.69, `bite timeout ${biteSec.toFixed(3)}s`);
    assert.ok(typeof f.reason === 'string' && CJK_RE.test(f.reason), 'miss needs Chinese reason');
  }

  const minWait = Math.min(...waitDurations);
  const maxWait = Math.max(...waitDurations);
  assert.ok(maxWait - minWait > 0.8, `wait duration should vary randomly (${minWait}..${maxWait})`);
});

test('early strikeLine during wait or nibble causes miss', () => {
  const dt = 0.02;

  const fWait = castLine('西栈桥', 'dusk', makeRng(42));
  advanceUntil(fWait, 'wait', dt, 2);
  tickLine(fWait, dt, false);
  strikeLine(fWait);
  assert.equal(fWait.phase, 'miss');
  assert.ok(typeof fWait.reason === 'string' && CJK_RE.test(fWait.reason));

  const fNibble = castLine('东栈桥', 'rain', makeRng(43));
  advanceUntil(fNibble, 'nibble', dt, 6);
  strikeLine(fNibble);
  assert.equal(fNibble.phase, 'miss');
  assert.ok(typeof fNibble.reason === 'string' && CJK_RE.test(fNibble.reason));
});

test('reel failure modes: indefinite hold snaps line, no hold times out after 20s', () => {
  const dt = 0.05;

  const fSnap = castLine('中央栈桥', 'night', makeRng(101));
  advanceUntil(fSnap, 'bite', dt, 8);
  strikeLine(fSnap);
  assert.equal(fSnap.phase, 'reel');
  const snapSec = advanceUntil(fSnap, 'miss', dt, 15, true);
  assert.ok(snapSec > 0 && snapSec < 15, `expected line break < 15s, got ${snapSec}`);
  assert.ok(typeof fSnap.reason === 'string' && CJK_RE.test(fSnap.reason));

  const fTimeout = castLine('中央栈桥', 'night', makeRng(102));
  advanceUntil(fTimeout, 'bite', dt, 8);
  strikeLine(fTimeout);
  assert.equal(fTimeout.phase, 'reel');
  const timeoutSec = advanceUntil(fTimeout, 'miss', dt, 22, false);
  assert.ok(
    timeoutSec >= 19.8 && timeoutSec <= 20.5,
    `expected ~20s no-hold timeout, got ${timeoutSec.toFixed(2)}s`
  );
  assert.ok(typeof fTimeout.reason === 'string' && CJK_RE.test(fTimeout.reason));
});

test('terminal caught and miss states stay immutable under tickLine and strikeLine', () => {
  const dt = 0.05;

  const fCaught = castLine('西栈桥', 'rain', makeRng(201));
  advanceUntil(fCaught, 'bite', dt, 8);
  strikeLine(fCaught);
  reelWithHysteresis(fCaught, dt);
  assert.equal(fCaught.phase, 'caught');
  const caughtSnap = structuredClone(fCaught);
  tickLine(fCaught, dt, true);
  tickLine(fCaught, dt, false);
  strikeLine(fCaught);
  assert.equal(fCaught.phase, 'caught');
  assert.deepEqual(fCaught.fish, caughtSnap.fish);
  assert.equal(fCaught.progress, caughtSnap.progress);

  const fMiss = castLine('东栈桥', 'dusk', makeRng(202));
  advanceUntil(fMiss, 'wait', dt, 2);
  strikeLine(fMiss);
  assert.equal(fMiss.phase, 'miss');
  const missReason = fMiss.reason;
  tickLine(fMiss, dt, true);
  tickLine(fMiss, dt, false);
  strikeLine(fMiss);
  assert.equal(fMiss.phase, 'miss');
  assert.equal(fMiss.reason, missReason);
});

test('all 3 piers x 3 weathers are catchable in 4-12s and cover all 6 species', () => {
  const validIds = new Set(species.map((s) => s.id));
  const caughtIds = new Set();
  const dt = 1 / 60;
  let seed = 1000;

  for (const pier of PIERS) {
    for (const weather of WEATHERS) {
      for (let trial = 0; trial < 30; trial++) {
        const f = castLine(pier, weather, makeRng(seed++));
        assert.equal(f.spot, pier);
        advanceUntil(f, 'bite', dt, 8);
        strikeLine(f);
        assert.equal(f.phase, 'reel');
        const reelSec = reelWithHysteresis(f, dt);
        assert.equal(f.phase, 'caught', `failed to land at ${pier}/${weather} trial ${trial}`);
        assert.equal(f.progress, 1, 'caught session progress must be 1');
        assert.ok(
          reelSec >= 4 - dt && reelSec <= 12 + dt,
          `reel time ${reelSec.toFixed(2)}s outside 4-12s at ${pier}/${weather}`
        );
        assertValidFish(f.fish, validIds);
        caughtIds.add(f.fish.id);
      }
    }
  }

  assert.equal(
    caughtIds.size,
    6,
    `expected all 6 species catchable across 3x3 matrix, got ${[...caughtIds].join(', ')}`
  );
});

test('different framerates (dt <= 0.095) land fish reliably in 4-12s', () => {
  const validIds = new Set(species.map((s) => s.id));

  for (const dt of FRAMERATES_DT) {
    assert.ok(dt <= 0.095, `test dt exceeds 0.095: ${dt}`);
    for (let i = 0; i < PIERS.length; i++) {
      const pier = PIERS[i];
      const weather = WEATHERS[i];
      const f = castLine(pier, weather, makeRng(5000 + Math.round(dt * 10000) + i));
      advanceUntil(f, 'bite', dt, 8);
      strikeLine(f);
      assert.equal(f.phase, 'reel');
      const reelSec = reelWithHysteresis(f, dt);
      assert.equal(f.phase, 'caught', `failed at dt=${dt} (${pier}/${weather})`);
      assert.equal(f.progress, 1);
      assert.ok(
        reelSec >= 4 - dt && reelSec <= 12 + dt,
        `reel time ${reelSec.toFixed(2)}s outside 4-12s at dt=${dt}`
      );
      assertValidFish(f.fish, validIds);
    }
  }
});

let failed = 0;
for (const { name, fn } of tests) {
  try {
    fn();
    console.log(`PASS ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL ${name}`);
    console.error(err);
  }
}

console.log(`\n${tests.length - failed}/${tests.length} tests passed`);
if (failed > 0) process.exitCode = 1;
