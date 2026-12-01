import test from 'node:test';
import assert from 'node:assert/strict';
import { box, gable, pyramid, cylinder, loft, merge, windowGrid, triangles, bounds } from '../src/kit.js';
import { BUILDINGS, bakery, clockHall, harborTower } from '../src/buildings.js';
import { validate, edgeCheck, signedVolume, silhouette, widthAt, iou, BUDGET } from '../src/validate.js';

const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const shift = (m, dx, dy, dz) => ({ positions: m.positions.map((v, i) => v + [dx, dy, dz][i % 3]), indices: m.indices.slice() });
const edit = (b, name, fn) => ({ ...b, parts: b.parts.map((p) => (p.name === name ? { ...p, mesh: fn(p.mesh) } : p)) });

test('kit primitives are closed, outward and have the right volume', () => {
  const cases = [[box(2, 3, 4), 24], [gable(4, 2, 3), 12], [pyramid(3, 2, 3), 6], [loft([[0, 1, 1], [2, 1, 0.5]]), 6]];
  for (const [m, vol] of cases) { assert.ok(edgeCheck(m).ok); assert.ok(near(signedVolume(m), vol, 1e-9), `${signedVolume(m)} vs ${vol}`); }
  for (const axis of ['y', 'z']) { const c = cylinder(1, 2, 8, [0, 0, 0], axis); assert.ok(edgeCheck(c).ok); assert.ok(signedVolume(c) > 0 && signedVolume(c) < Math.PI * 2, axis); }
  const r = gable(4, 2, 3, [0, 0, 0], 'z'); const b = bounds(r);
  assert.ok(near(b.max[0] - b.min[0], 4) && near(b.max[2] - b.min[2], 2), 'w is always the x extent');
  for (let i = 0; i < r.positions.length; i += 3) if (near(r.positions[i + 1], 3)) assert.ok(near(r.positions[i], 0), 'ridge runs along z at x = 0');
});

test('window grids: rows x cols boxes, on the face, grouped', () => {
  const g = windowGrid({ cx: 0, cz: 0, w: 6, d: 4, y0: 0, y1: 6 }, '+z', 2, 3);
  assert.equal(triangles(g), 2 * 3 * 12); const b = bounds(g); assert.ok(near(b.min[2], 2) && b.max[2] > 2);
});

test('the three example buildings pass every check', () => {
  for (const f of BUILDINGS) { const r = validate(f()); assert.ok(r.ok, `${f().id}: ${r.errors.join('; ')}`); }
});

test('detail budget grows with tier, and each building stays inside its own', () => {
  assert.ok(BUDGET[1] < BUDGET[2] && BUDGET[2] < BUDGET[3]);
  for (const f of BUILDINGS) { const b = f(); const { stats } = validate(b); assert.ok(stats.triangles <= BUDGET[b.tier]); }
  const r = validate({ ...bakery(), parts: [...bakery().parts, { name: 'noise', kind: 'detail', material: 'glass', mesh: windowGrid({ cx: 0, cz: 0, w: 7, d: 6, y0: 0, y1: 4.2 }, '-z', 6, 8, { ww: 0.3, wh: 0.3, margin: 0.4 }) }] });
  assert.ok(r.errors.some((e) => /budget/.test(e)), r.errors.join());
});

test('catches a building outside its plot, below ground or too tall', () => {
  assert.ok(validate(edit(bakery(), 'body', (m) => shift(m, 3, 0, 0))).errors.some((e) => /plot/.test(e)));
  assert.ok(validate({ ...clockHall(), maxHeight: 12 }).errors.some((e) => /taller/.test(e)));
});

test('catches open meshes and inward faces', () => {
  const open = validate(edit(bakery(), 'body', (m) => ({ ...m, indices: m.indices.slice(3) })));
  assert.ok(open.errors.some((e) => /not closed/.test(e)), open.errors.join());
  const flipped = validate(edit(bakery(), 'body', (m) => { const idx = []; for (let t = 0; t < m.indices.length; t += 3) idx.push(m.indices[t], m.indices[t + 2], m.indices[t + 1]); return { ...m, indices: idx }; }));
  assert.ok(flipped.errors.some((e) => /inward/.test(e)), flipped.errors.join());
});

test('catches floating details and unsupported masses', () => {
  assert.ok(validate(edit(bakery(), 'chimney', (m) => shift(m, 0, 4, 0))).errors.some((e) => /chimney: floating/.test(e)));
  assert.ok(validate(edit(clockHall(), 'tower', (m) => shift(m, 0, 1.5, 0))).errors.some((e) => /tower: not supported/.test(e)));
});

test('level roof: a single raised vertex is caught', () => {
  // lift one roof corner (every copy of that vertex, so the mesh stays closed)
  const r = validate(edit(harborTower(), 'roof', (m) => {
    const p = m.positions.slice(); let top = -Infinity; for (let i = 1; i < p.length; i += 3) top = Math.max(top, p[i]);
    let cx = null, cz = null;
    for (let i = 0; i < p.length; i += 3) if (p[i + 1] === top && (cx === null || (p[i] === cx && p[i + 2] === cz))) { cx = p[i]; cz = p[i + 2]; p[i + 1] += 0.4; }
    return { ...m, positions: p };
  }));
  assert.ok(r.errors.some((e) => /not level/.test(e)), r.errors.join());
});

test('silhouettes: the tower narrows on the side elevation only', () => {
  const masses = harborTower().parts.filter((p) => p.kind === 'mass').map((p) => p.mesh);
  const front = silhouette(masses, 'front'), side = silhouette(masses, 'side');
  assert.ok(near(widthAt(front, 0.95), widthAt(front, 0.5), 0.2), 'front stays straight');
  assert.ok(widthAt(side, 0.95) < widthAt(side, 0.5) * 0.7, 'side narrows');
  assert.ok(iou(front, side) < 0.9, 'front and side read differently');
  assert.equal(iou(front, front), 1);
});

test('a tower that tapers evenly (or not at all) fails the side-only intent', () => {
  const straight = harborTower(); const slab = straight.parts.find((p) => p.name === 'slab');
  const b = bounds(slab.mesh);
  const plain = { ...straight, parts: straight.parts.map((p) => (p.name === 'slab' ? { ...p, mesh: box(7, b.max[1] - b.min[1], 6.5, [0, b.min[1], 0]) } : p)) };
  assert.ok(validate(plain).errors.some((e) => /taper/.test(e)));
  const cone = { ...straight, parts: straight.parts.map((p) => (p.name === 'slab' ? { ...p, mesh: loft([[0, 3.5, 3.25], [12, 3.5, 3.25], [24, 1.8, 1.8]], [0, 3, 0]) } : p)) };
  assert.ok(validate(cone).errors.some((e) => /taper/.test(e)), 'tapering on both elevations is a different building');
});

test('top view shows the footprint inside the plot', () => {
  for (const f of BUILDINGS) {
    const b = f(); const top = silhouette(b.parts.map((p) => p.mesh), 'top', { extent: { u0: -b.plot.w / 2, u1: b.plot.w / 2, v0: -b.plot.d / 2, v1: b.plot.d / 2 } });
    const filled = top.grid.reduce((s, r) => s + r.reduce((a, v) => a + v, 0), 0) / (64 * 64);
    assert.ok(filled > 0.3 && filled < 1, `${b.id} covers ${filled.toFixed(2)} of the plot`);
  }
});
