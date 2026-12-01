// node --test test/logic.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/logic.js';

test('wave height is bounded by the sum of amplitudes', () => {
  const m = L.maxWaveHeight();
  for (let i = 0; i < 2000; i++) { const h = L.waveHeight(i * 0.37, i * 0.91, i * 0.05); assert.ok(Math.abs(h) <= m + 1e-9); }
});
test('waves move over time and are continuous in space', () => {
  assert.notEqual(L.waveHeight(1, 2, 0), L.waveHeight(1, 2, 0.5));
  assert.ok(Math.abs(L.waveHeight(1, 2, 3) - L.waveHeight(1.001, 2, 3)) < 0.01);
});
test('wave normal is unit length and points up', () => {
  const n = L.waveNormal(3, 4, 1.2); assert.ok(Math.abs(Math.hypot(...n) - 1) < 1e-9); assert.ok(n[1] > 0.8);
});
test('floating body settles onto a calm surface at -draft', () => {
  const b = { y: 2, vy: 0 }; const calm = [];
  for (let i = 0; i < 600; i++) { const t = 0; b.vy += 0; L.floatStep(b, 0, 0, t, 1 / 60, { draft: 0.15 }); }
  // with waves at t=0, x=z=0 the height is 0 (all sines 0) -> target is -0.15
  assert.ok(Math.abs(b.y + 0.15) < 0.01, String(b.y));
});
test('floating body follows waves but lags (no teleporting)', () => {
  const b = { y: 0, vy: 0 }; let maxJump = 0, prev = 0;
  for (let i = 0; i < 300; i++) { L.floatStep(b, 2, 1, i / 60, 1 / 60); maxJump = Math.max(maxJump, Math.abs(b.y - prev)); prev = b.y; }
  assert.ok(maxJump < 0.05, String(maxJump));
});
test('boat settles on a calm sea at its draft, level', () => {
  const b = L.createBoat(); const calm = { probes: L.HULL.probes, draft: 0.25 };
  const flat = (fn) => { const saved = L.WAVES.map((w) => w.amp); L.WAVES.forEach((w) => { w.amp = 0; }); try { fn(); } finally { L.WAVES.forEach((w, i) => { w.amp = saved[i]; }); } };
  flat(() => { b.y = 1; b.pitch = 0.3; b.roll = -0.2; for (let i = 0; i < 900; i++) L.buoyancyStep(b, i / 60, 1 / 60, { hull: calm }); });
  assert.ok(Math.abs(b.y + 0.25) < 0.01, String(b.y)); assert.ok(Math.abs(b.pitch) < 0.01 && Math.abs(b.roll) < 0.01, `${b.pitch} ${b.roll}`);
});
test('buoyancy: hull heaves, pitches and rolls with the waves and stays stable at 20 fps', () => {
  const b = L.createBoat(3, -2, 0.7); let ymin = 9, ymax = -9, pmax = 0, rmax = 0;
  for (let i = 0; i < 400; i++) { L.buoyancyStep(b, i / 20, 1 / 20); if (i > 60) { ymin = Math.min(ymin, b.y); ymax = Math.max(ymax, b.y); pmax = Math.max(pmax, Math.abs(b.pitch)); rmax = Math.max(rmax, Math.abs(b.roll)); } }
  assert.ok(ymax - ymin > 0.1, 'heave ' + (ymax - ymin)); assert.ok(pmax > 0.01 && rmax > 0.005, `pitch ${pmax} roll ${rmax}`);
  assert.ok(Math.abs(b.y) < L.maxWaveHeight() + 0.5 && pmax < 0.6 && rmax < 0.6, 'no blow-up');
});
test('bow rises on the face of a wave (pitch sign matches the slope)', () => {
  // find a spot where the water ahead (+Z) is higher than behind, then check pitch > 0 after settling
  const t = 2; let z = 0; while (!(L.waveHeight(0, z + 1.1, t) - L.waveHeight(0, z - 1.1, t) > 0.15)) z += 0.1;
  const b = L.createBoat(0, z, 0); for (let i = 0; i < 300; i++) L.buoyancyStep(b, t, 1 / 60); // frozen sea
  assert.ok(b.pitch > 0.03, String(b.pitch));
});
test('throttle accelerates to a capped speed, drag stops the boat', () => {
  const b = L.createBoat(); for (let i = 0; i < 600; i++) L.boatStep(b, { throttle: 1 }, 1 / 60);
  assert.ok(b.speed > 2 && b.speed <= 9, String(b.speed)); assert.ok(b.z > 10 && Math.abs(b.x) < 1e-9, 'heading 0 moves along +Z');
  for (let i = 0; i < 900; i++) L.boatStep(b, {}, 1 / 60); assert.ok(Math.abs(b.speed) < 0.05, String(b.speed));
});
test('rudder needs way on: no turning at rest, turns when moving', () => {
  const b = L.createBoat(); for (let i = 0; i < 60; i++) L.boatStep(b, { turn: 1 }, 1 / 60); assert.equal(b.heading, 0);
  for (let i = 0; i < 120; i++) L.boatStep(b, { throttle: 1, turn: 1 }, 1 / 60); assert.ok(b.heading > 0.3, String(b.heading));
});
test('steerTo points the bow at the target and turns the short way', () => {
  const b = L.createBoat(0, 0, 0);
  assert.ok(L.steerTo(b, 5, 5).turn > 0); assert.ok(L.steerTo(b, -5, 5).turn < 0); assert.equal(L.steerTo(b, 0, 20).turn, 0);
  assert.ok(Math.abs(L.angleTo(3, -3) - (2 * Math.PI - 6)) < 1e-9);
});
test('circle collider pushes the boat out and never lets it tunnel at full speed', () => {
  const rock = { x: 0, z: 10, r: 1.5 }; const b = L.createBoat(0, 0, 0);
  for (let i = 0; i < 600; i++) { L.boatStep(b, { throttle: 1 }, 1 / 60); L.resolveCircle(b, 1.3, rock); }
  assert.ok(b.z <= 10 - 2.8 + 1e-6, String(b.z));
  const p = { x: 0.1, z: 10 }; assert.ok(L.resolveCircle(p, 1.3, rock)); assert.ok(Math.hypot(p.x, p.z - 10) >= 2.8 - 1e-9);
  assert.equal(L.resolveCircle({ x: 9, z: 9 }, 1, rock), false);
});
test('clampToDisc keeps the boat in the play area', () => {
  const p = { x: 30, z: 40 }; assert.ok(L.clampToDisc(p, 5)); assert.ok(Math.abs(Math.hypot(p.x, p.z) - 5) < 1e-9);
});
test('particles: pool reuses slots, falls under gravity, dies on time', () => {
  const ps = L.createParticles(8); const r = L.rng(3);
  L.emit(ps, { x: 0, y: 1, z: 0 }, 12, r); assert.equal(ps.cursor, 4);
  assert.equal(L.updateParticles(ps, 0.016), 8);
  let alive = 8; for (let i = 0; i < 200; i++) alive = L.updateParticles(ps, 0.016);
  assert.equal(alive, 0); assert.ok(ps.pos[1] < -1000, 'dead particles parked off-screen');
});
test('rng is deterministic per seed', () => {
  const a = L.rng(42), b = L.rng(42); for (let i = 0; i < 5; i++) assert.equal(a(), b());
});
test('phrase stays in the pentatonic scale and in a sane range', () => {
  const p = L.phrase(7, 32);
  assert.equal(p.length, 32);
  for (const n of p.filter((x) => x != null)) { assert.ok(L.PENTATONIC.includes((((n - 62) % 12) + 12) % 12)); assert.ok(n >= 50 && n <= 86); }
  assert.ok(p.filter((x) => x != null).length >= 24);
});
test('midiToHz: A4 = 440, octave doubles', () => {
  assert.equal(L.midiToHz(69), 440); assert.ok(Math.abs(L.midiToHz(81) - 880) < 1e-9);
});
test('scheduler windows cover every step exactly once with no gaps', () => {
  const seen = []; for (let k = 0; k < 40; k++) seen.push(...L.stepsInWindow(k * 0.1, (k + 1) * 0.1, 96, 16));
  const stepDur = 60 / 96 / 4; assert.equal(seen.length, Math.ceil(4 / stepDur - 1e-9));
  seen.forEach((s, i) => { assert.ok(Math.abs(s.time - i * stepDur) < 1e-9); assert.equal(s.step, i % 16); });
});
