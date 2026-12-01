import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG, createWeapon, update, fovFor, sensitivityScale, spreadFor, adsBlend, viewmodelOffset, patternKick, reload } from '../src/weapon.js';
import { TOUCH, stickVector, createTouchControls } from '../src/touch.js';

const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
/** Camera loop the way a game uses it: player look first, then the weapon's viewDelta. */
function run(w, seconds, fps, inputAt = () => ({})) {
  const cam = { pitch: 0, yaw: 0 }, hits = [], dt = 1 / fps;
  for (let i = 0, t = 0; i < Math.round(seconds * fps); i++, t += dt) {
    const input = inputAt(t, cam, w);
    cam.pitch += input.lookDy || 0; cam.yaw += input.lookDx || 0;
    const res = update(w, dt, input);
    for (const s of res.shots) hits.push({ pitch: cam.pitch + s.pitch, yaw: cam.yaw + s.yaw, cone: s.cone, index: s.index });
    cam.pitch += res.viewDelta.pitch; cam.yaw += res.viewDelta.yaw;
  }
  return { cam, hits };
}
const noSpread = { ...CONFIG, spread: { ...CONFIG.spread, hip: 0, ads: 0, perShot: 0, move: 0 } };

test('fire rate: 10 shots per second while held, from the first frame', () => {
  const w = createWeapon(); const { hits } = run(w, 0.95, 60, () => ({ trigger: true }));
  assert.equal(hits.length, 10);
});

test('30 fps and 144 fps fire the same shots to the same place', () => {
  const a = run(createWeapon(3), 1.5, 30, (t) => ({ trigger: t < 1.15 }));
  const b = run(createWeapon(3), 1.5, 144, (t) => ({ trigger: t < 1.15 }));
  assert.equal(a.hits.length, b.hits.length);
  for (let i = 0; i < a.hits.length; i++) assert.ok(near(a.hits[i].pitch, b.hits[i].pitch, 1e-9) && near(a.hits[i].yaw, b.hits[i].yaw, 1e-9), `shot ${i}`);
});

test('the pattern is learnable: the first 16 kicks are the same for every seed', () => {
  const a = createWeapon(1), b = createWeapon(999);
  for (let n = 0; n < CONFIG.pattern.length; n++) assert.deepEqual(patternKick(a, n), patternKick(b, n));
  assert.ok(patternKick(a, 20)[1] !== patternKick(b, 20)[1], 'the tail jitters');
});

test('the shot leaves along the aim before its own kick', () => {
  const w = createWeapon(1, noSpread); const { hits } = run(w, 0.25, 60, () => ({ trigger: true }));
  assert.ok(near(hits[0].pitch, 0) && near(hits[0].yaw, 0));
  assert.ok(near(hits[1].pitch, CONFIG.pattern[0][0]), `${hits[1].pitch}`);
});

test('no recovery during a spray; after the delay the camera returns to where it started', () => {
  const w = createWeapon(); const mid = run(w, 1.0, 60, () => ({ trigger: true }));
  const climb = CONFIG.pattern.slice(0, 10).reduce((s, k) => s + k[0], 0);
  assert.ok(near(mid.cam.pitch, climb, 1e-9), `${mid.cam.pitch} vs ${climb}`);
  const w2 = createWeapon(); const { cam } = run(w2, 1.8, 60, (t) => ({ trigger: t < 1.0 }));
  assert.ok(Math.abs(cam.pitch) < 0.05 && Math.abs(cam.yaw) < 0.05, JSON.stringify(cam));
});

test('player compensation is not undone by recovery (no drag below the target)', () => {
  const w = createWeapon(1, noSpread);
  // the player pulls down whatever is still owed, every frame (an ideal mouse hand)
  const { cam, hits } = run(w, 2.0, 60, (t, c, wp) => ({ trigger: t < 1.0, lookDy: -Math.max(0, wp.debt.pitch), lookDx: -wp.debt.yaw }));
  assert.ok(Math.abs(cam.pitch) < 0.05, `camera ended at ${cam.pitch.toFixed(3)}°, should stay on target`);
  assert.ok(Math.abs(w.debt.pitch) < 1e-6);
  assert.ok(hits.every((h) => Math.abs(h.pitch) < 1.0), 'a compensated spray stays on target');
});

test('half compensation: recovery returns only the other half', () => {
  const w = createWeapon(1, noSpread); let paid = 0;
  const { cam } = run(w, 2.0, 60, (t, c, wp) => {
    if (t >= 1.0 || t < 0.5 || paid > 0) return { trigger: t < 1.0 };
    paid = wp.debt.pitch / 2; return { trigger: true, lookDy: -paid };
  });
  assert.ok(Math.abs(cam.pitch) < 0.05, `${cam.pitch}`);
});

test('ADS: eased FOV blend and a tan-ratio sensitivity scale', () => {
  const w = createWeapon(); assert.equal(fovFor(w), CONFIG.hipFov); assert.equal(sensitivityScale(w), 1);
  update(w, CONFIG.adsTime / 2, { ads: true }); assert.ok(near(adsBlend(w), 0.5) && near(fovFor(w), (CONFIG.hipFov + CONFIG.adsFov) / 2));
  update(w, CONFIG.adsTime, { ads: true }); assert.equal(fovFor(w), CONFIG.adsFov);
  const expected = Math.tan((CONFIG.adsFov * Math.PI) / 360) / Math.tan((CONFIG.hipFov * Math.PI) / 360);
  assert.ok(near(sensitivityScale(w), expected) && expected < CONFIG.adsFov / CONFIG.hipFov + 0.02);
});

test('ADS scales recoil by adsRecoil', () => {
  const hip = run(createWeapon(), 1.0, 60, () => ({ trigger: true })).cam.pitch;
  const w = createWeapon(); update(w, 1, { ads: true });
  const ads = run(w, 1.0, 60, () => ({ trigger: true, ads: true })).cam.pitch;
  assert.ok(near(ads / hip, CONFIG.adsRecoil, 1e-9));
});

test('spread: aiming tightens, firing blooms to a cap and decays, moving and jumping widen', () => {
  const w = createWeapon(); const hip = spreadFor(w);
  update(w, 1, { ads: true }); const ads = spreadFor(w); assert.ok(ads < hip / 5, `${ads} vs ${hip}`);
  const v = createWeapon(); run(v, 3, 60, () => ({ trigger: true }));
  assert.ok(near(spreadFor(v), CONFIG.spread.max), 'capped');
  run(v, 1.5, 60, () => ({})); assert.ok(near(spreadFor(v), CONFIG.spread.hip), 'decayed');
  const b = createWeapon(); update(b, 1, { ads: true }); run(b, 3, 60, () => ({ trigger: true, ads: true }));
  assert.ok(spreadFor(b) < CONFIG.spread.max * 0.25, `aimed bloom ${spreadFor(b)}`);
  const m = createWeapon(); assert.ok(spreadFor(m, { moveSpeed: 5 }) > hip && spreadFor(m, { grounded: false }) >= hip * CONFIG.spread.air - 1e-9);
});

test('magazine empties, then reload', () => {
  const w = createWeapon(); const { hits } = run(w, 5, 60, () => ({ trigger: true }));
  assert.equal(hits.length, CONFIG.magazine); reload(w); assert.equal(w.ammo, CONFIG.magazine);
});

test('viewmodel: bob shrinks when aiming, kick returns, sway lags and settles', () => {
  const a = createWeapon(), b = createWeapon(); update(b, 1, { ads: true });
  let maxA = 0, maxB = 0;
  for (let i = 0; i < 120; i++) { update(a, 1 / 60, { moveSpeed: 4 }); update(b, 1 / 60, { moveSpeed: 4, ads: true }); maxA = Math.max(maxA, Math.abs(viewmodelOffset(a).x)); maxB = Math.max(maxB, Math.abs(viewmodelOffset(b).x)); }
  assert.ok(maxB < maxA * 0.3, `${maxB} vs ${maxA}`);
  const k = createWeapon(); update(k, 1 / 60, { trigger: true }); const z0 = viewmodelOffset(k).z;
  for (let i = 0; i < 30; i++) update(k, 1 / 60, {}); assert.ok(z0 > 0 && viewmodelOffset(k).z < z0 * 0.01);
  const s = createWeapon(); for (let i = 0; i < 10; i++) update(s, 1 / 60, { lookDx: 2 });
  assert.ok(s.sway.x < -0.005, 'turning right swings the gun left'); for (let i = 0; i < 120; i++) update(s, 1 / 60, {});
  assert.ok(Math.abs(s.sway.x) < 1e-3);
});

test('stick: radial deadzone, rescale and curve', () => {
  assert.deepEqual(stickVector(5, 0), { x: 0, y: 0, mag: 0 });
  const edge = stickVector(TOUCH.stickRadius * (TOUCH.deadzone + 0.01), 0); assert.ok(edge.mag > 0 && edge.mag < 0.01);
  const full = stickVector(200, 200); assert.ok(near(full.mag, 1) && near(Math.hypot(full.x, full.y), 1));
  const half = stickVector(TOUCH.stickRadius * 0.575, 0); assert.ok(half.mag < 0.5, 'curve gives fine control near the centre');
});

test('touch: left moves, right looks, first move ignored, aiming is more precise', () => {
  const c = createTouchControls({ width: 800, height: 400, fireButton: { x: 720, y: 300, r: 40 } });
  c.start(1, 100, 300); c.move(1, 100, 240); const mv = c.moveVector(); assert.ok(mv.y > 0.8 && near(mv.x, 0), JSON.stringify(mv));
  c.start(2, 500, 200); c.move(2, 530, 200); assert.deepEqual(c.takeLook(), { dx: 0, dy: 0 }, 'touch-down jump ignored');
  c.move(2, 550, 200); const hip = c.takeLook().dx; c.move(2, 570, 200, 1); const aim = c.takeLook().dx;
  assert.ok(near(hip, 20 * TOUCH.lookDegPerPx) && near(aim, hip * TOUCH.precision));
  c.move(2, 572, 200); assert.ok(near(c.takeLook().dx, 2 * TOUCH.lookDegPerPx * 0.6), 'slow finger = finer');
  c.end(1); assert.equal(c.moveVector().mag, 0);
});

test('touch: the fire button fires and aims at the same time', () => {
  const c = createTouchControls({ width: 800, height: 400, fireButton: { x: 720, y: 300, r: 40 } });
  c.start(7, 720, 300); assert.equal(c.fire, true);
  c.move(7, 700, 290); const look = c.takeLook(); assert.ok(look.dx < 0 && look.dy > 0, JSON.stringify(look));
  c.end(7); assert.equal(c.fire, false);
});
