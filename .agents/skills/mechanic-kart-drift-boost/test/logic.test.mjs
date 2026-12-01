import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG as C, createKart, update, tierFor, hitWall, launch, stadium, project, trackStep, autopilot } from '../src/logic.js';

const run = (k, sec, input) => { for (let t = 0; t < sec - 1e-9; t += C.step) update(k, C.step, typeof input === 'function' ? input(k) : input); return k; };
const fast = () => { const k = createKart(); k.speed = 18; return k; };
const types = (k, type) => k.events.filter((e) => e.type === type);

test('charge tiers at 0.7 / 1.5 / 2.4 s of drift', () => {
  assert.equal(tierFor(0.69), 0); assert.equal(tierFor(0.7), 1); assert.equal(tierFor(1.6), 2); assert.equal(tierFor(3), 3);
});

test('drift needs speed and steer; it starts with a hop that is not a ramp', () => {
  const slow = createKart(); slow.speed = 5; run(slow, 0.2, { drift: true, steer: 1 }); assert.equal(slow.drift, null);
  const k = fast(); run(k, 0.1, { throttle: 1, drift: true, steer: 1 });
  assert.equal(k.drift.dir, 1); assert.ok(k.airborne && !k.fromRamp);
  run(k, 0.6, { throttle: 1, drift: true, steer: 1 }); assert.equal(k.windows.land, null, 'a hop never opens a landing window');
});

test('steering into the drift charges faster', () => {
  const a = fast(), b = fast();
  run(a, 1, { throttle: 1, drift: true, steer: 0.3 }); run(b, 1, { throttle: 1, drift: true, steer: 1 });
  assert.ok(b.drift.charge > a.drift.charge * 1.2);
});

test('releasing an uncharged drift gives nothing (no automatic boost)', () => {
  const k = fast(); run(k, 0.4, { throttle: 1, drift: true, steer: 1 }); run(k, 0.05, { throttle: 1 });
  assert.equal(k.windows.exit, null); run(k, 0.05, { throttle: 1, boost: true }); assert.equal(types(k, 'boost').length, 0);
});

test('releasing a charged drift opens a 0.85 s window; pressing boost inside it fires', () => {
  const k = fast(); run(k, 1.6, { throttle: 1, drift: true, steer: 0.3 }); update(k, C.step, { throttle: 1, steer: 0.2 });
  assert.equal(k.windows.exit.tier, 2);
  run(k, 0.5, { throttle: 1 }); update(k, C.step, { throttle: 1, boost: true });
  const b = types(k, 'boost'); assert.equal(b.length, 1); assert.equal(b[0].kind, 'exit'); assert.equal(b[0].seconds, C.boostTime[1]);
});

test('the window expires: a late press does nothing', () => {
  const k = fast(); run(k, 0.8, { throttle: 1, drift: true, steer: 1 }); update(k, C.step, { throttle: 1 });
  run(k, 0.9, { throttle: 1 }); update(k, C.step, { throttle: 1, boost: true });
  assert.equal(types(k, 'boost').length, 0); assert.ok(types(k, 'missed').some((e) => e.window === 'exit'));
});

test('counter-steer on release makes it a CUT boost with bonus time', () => {
  const k = fast(); run(k, 2.5, { throttle: 1, drift: true, steer: 1 }); update(k, C.step, { throttle: 1, steer: -0.8 });
  update(k, C.step, { throttle: 1, boost: true });
  const b = types(k, 'boost')[0]; assert.equal(b.kind, 'cut'); assert.equal(b.tier, 3);
  assert.ok(Math.abs(b.seconds - (C.boostTime[2] + C.cutBonus)) < 1e-9);
});

test('ramp: one air boost within 0.9 s, then one landing boost within 0.65 s', () => {
  const k = fast(); launch(k); run(k, 0.3, { throttle: 1 }); update(k, C.step, { throttle: 1, boost: true });
  update(k, C.step, { throttle: 1, boost: true });
  assert.deepEqual(types(k, 'boost').map((b) => b.kind), ['air'], 'only one air boost');
  run(k, 2, (kk) => ({ throttle: 1, boost: !kk.airborne && !!kk.windows.land }));
  assert.deepEqual(types(k, 'boost').map((b) => b.kind), ['air', 'land']);
});

test('landing window closes after 0.65 s', () => {
  const k = fast(); launch(k); run(k, 2, (kk) => ({ throttle: 1 }));
  assert.ok(types(k, 'missed').some((e) => e.window === 'land'));
});

test('boost time is max(remaining, new), never the sum', () => {
  const k = fast(); launch(k); run(k, 0.2, { throttle: 1 }); update(k, C.step, { throttle: 1, boost: true });
  const left = k.boost; run(k, 2, (kk) => ({ throttle: 1, boost: !!kk.windows.land }));
  assert.ok(left <= C.airBoost); assert.ok(Math.max(...types(k, 'boost').map((b) => b.seconds)) <= Math.max(C.landBoost, C.airBoost));
  const m = createKart(); m.speed = 18; m.boost = 1.0; m.windows.land = { until: 10 }; update(m, C.step, { boost: true }); assert.ok(m.boost <= 1.0);
});

test('boosts chained within 2 s count as a combo; a gap resets it', () => {
  const k = fast(); launch(k); run(k, 0.2, { throttle: 1 }); update(k, C.step, { throttle: 1, boost: true });
  run(k, 2, (kk) => ({ throttle: 1, boost: !!kk.windows.land }));
  assert.deepEqual(types(k, 'boost').map((b) => b.combo), [1, 2]);
  run(k, 3, { throttle: 1 }); launch(k); run(k, 0.2, { throttle: 1 }); update(k, C.step, { throttle: 1, boost: true });
  assert.equal(types(k, 'boost').at(-1).combo, 1);
});

test('wall contact cancels the charge and every pending window, and scrubs speed', () => {
  const k = fast(); run(k, 2, { throttle: 1, drift: true, steer: 1 }); update(k, C.step, { throttle: 1 });
  k.windows.land = { until: k.t + 1 }; const v = k.speed;
  hitWall(k); assert.deepEqual(k.windows, { exit: null, air: null, land: null }); assert.ok(k.speed < v * 0.6);
  update(k, C.step, { throttle: 1, boost: true }); assert.equal(types(k, 'boost').length, 0);
});

test('boost raises the speed cap; it decays back after the boost', () => {
  const k = createKart(); run(k, 6, { throttle: 1 }); assert.ok(Math.abs(k.speed - Math.min(C.maxSpeed, C.accel / C.drag)) < 0.5);
  k.boost = 1.2; run(k, 1, { throttle: 1 }); assert.ok(k.speed > C.maxSpeed + 2);
  run(k, 3, { throttle: 1 }); assert.ok(k.speed <= C.maxSpeed + 1e-9);
});

test('fixed step: 30 fps and 144 fps give the same position', () => {
  const a = createKart(), b = createKart(); const inp = { throttle: 1, steer: 0.3 };
  for (let i = 0; i < 60; i++) update(a, 1 / 30, inp); for (let i = 0; i < 288; i++) update(b, 1 / 144, inp);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 0.3, `${a.x},${a.y} vs ${b.x},${b.y}`);
});

test('track: projection, walls push the kart back inside', () => {
  const tr = stadium(); assert.ok(tr.length > 300);
  const p = project(tr, 0, -28); assert.ok(p.dist < 1e-6);
  const k = createKart(0, -40, 0); k.speed = 15; trackStep(tr, k, {});
  assert.ok(Math.abs(project(tr, k.x, k.y).dist) <= tr.width / 2); assert.equal(types(k, 'wall').length, 1);
});

test('reference driver laps the stadium with drift, cut, air and landing boosts', () => {
  const tr = stadium(), st = {}; const k = createKart(-30, -28, 0);
  for (let t = 0; t < 70 && (st.laps || 0) < 3; t += 1 / 60) { const inp = autopilot(tr, k, st); update(k, 1 / 60, inp); trackStep(tr, k, st); }
  const kinds = new Set(types(k, 'boost').map((b) => b.kind));
  assert.ok(st.laps >= 3, `laps ${st.laps}`);
  for (const kind of ['air', 'land']) assert.ok(kinds.has(kind), `${kind} in ${[...kinds]}`);
  assert.ok(kinds.has('cut') || kinds.has('exit'), [...kinds].join());
  assert.ok(types(k, 'wall').length <= 3, `walls ${types(k, 'wall').length}`);
});
