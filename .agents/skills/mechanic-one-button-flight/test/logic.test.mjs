import test from 'node:test';
import assert from 'node:assert/strict';
import { flapRise, CONFIG, createGame, flap, update, autopilot, reachableBand, nextGapY, gapAt, hitsGate, rng, restart } from '../src/logic.js';

const run = (g, seconds, pilot = false) => { for (let t = 0; t < seconds; t += 1 / 60) { if (pilot) autopilot(g); update(g, 1 / 60); } return g; };

test('ready state hovers and does not fall until the first flap', () => {
  const g = run(createGame(1), 3);
  assert.equal(g.state, 'ready'); assert.ok(Math.abs(g.y - CONFIG.height / 2) < 8);
});

test('a flap sets (not adds) upward speed, so spam does not rocket the flyer', () => {
  const g = createGame(1); flap(g); update(g, CONFIG.step * 1.01);
  const v1 = g.vy; flap(g); update(g, CONFIG.step * 1.01);
  assert.ok(v1 < 0); assert.ok(Math.abs(g.vy - v1) < 30, `${v1} vs ${g.vy}`);
});

test('gravity and terminal velocity', () => {
  const g = createGame(1); flap(g); run(g, 1.2);
  assert.equal(g.vy <= CONFIG.maxFall, true);
  const g2 = createGame(1); flap(g2); run(g2, 0.5); assert.ok(g2.vy > 0, 'falls after the flap');
});

test('frame-rate independence: 30 fps and 144 fps land in the same place', () => {
  const a = createGame(3), b = createGame(3); flap(a); flap(b);
  for (let i = 0; i < 12; i++) update(a, 1 / 30);
  for (let i = 0; i < 58; i++) update(b, 1 / 144);
  assert.ok(Math.abs(a.y - b.y) < 2, `${a.y} vs ${b.y}`);
});

test('a long frame is clamped (background tab does not teleport the flyer)', () => {
  const g = createGame(1); flap(g); const y0 = g.y; update(g, 5);
  assert.ok(Math.abs(g.y - y0) < 40);
});

test('forgiving hitbox: grazing the drawn edge does not kill, overlapping does', () => {
  const gate = { x: CONFIG.flyerX - 10, y: 270, gap: 140 };
  const top = gate.y - gate.gap / 2;
  assert.equal(hitsGate(top + CONFIG.radius * 0.9, gate), false, 'drawn circle overlaps by 10%, hitbox does not');
  assert.equal(hitsGate(top + 2, gate), true);
  assert.equal(hitsGate(gate.y, gate), false, 'centre of the gap is safe');
});

test('gap shrinks with score and stops at gapMin', () => {
  assert.equal(gapAt(0), CONFIG.gapStart); assert.equal(gapAt(1000), CONFIG.gapMin);
  assert.ok(gapAt(20) < CONFIG.gapStart && gapAt(20) > CONFIG.gapMin);
});

test('every generated gap is inside the screen and within the fair share of the reachable band', () => {
  const band = reachableBand(); const r = rng(9); let y = 270;
  for (let i = 0; i < 2000; i++) {
    const gap = gapAt(i % 60); const n = nextGapY(y, gap, r, CONFIG, band);
    assert.ok(n - gap / 2 >= CONFIG.margin - 1e-9 && n + gap / 2 <= CONFIG.height - CONFIG.margin + 1e-9);
    assert.ok(n - y <= band.drop * CONFIG.fairness + 1e-9 && y - n <= band.rise * CONFIG.fairness + 1e-9);
    y = n;
  }
  assert.ok(band.rise > 100 && band.drop > 100, JSON.stringify(band));
});

test('same seed, same course', () => {
  const a = createGame(42), b = createGame(42);
  assert.deepEqual(a.gates.map((q) => q.y), b.gates.map((q) => q.y));
  assert.notDeepEqual(a.gates.map((q) => q.y), createGame(43).gates.map((q) => q.y));
});

test('fairness proof: the reference autopilot clears 100 gates on 40 seeds', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const g = createGame(seed);
    for (let t = 0; t < 200 && g.score < 100; t += 1 / 60) { autopilot(g); update(g, 1 / 60); }
    assert.ok(g.score >= 100, `seed ${seed}: died at ${g.score}`);
  }
});

test('score counts each gate once; dying stops the run; restart resets', () => {
  const g = createGame(5); run(g, 12, true);
  assert.ok(g.score >= 5);
  const s = g.score; g.state = 'dead'; run(g, 2, true); assert.equal(g.score, s);
  assert.equal(flap(g), false, 'flap ignored while dead');
  restart(g, 5); assert.equal(g.state, 'ready'); assert.equal(g.score, 0);
});

test('hitting the floor ends the run, the ceiling only stops the climb', () => {
  const g = createGame(1); flap(g); run(g, 4); assert.equal(g.state, 'dead');
  const h = createGame(1); for (let i = 0; i < 40; i++) { flap(h); update(h, 0.05); }
  assert.ok(h.y >= CONFIG.radius); 
});

test('one flap climbs less than the smallest gap minus the hitbox', () => {
  assert.ok(flapRise() + 2 * CONFIG.radius * CONFIG.hitScale < CONFIG.gapMin, String(flapRise()));
});
