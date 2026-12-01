// Validator for code-built buildings: plot, height, triangle budget by tier, closed and outward meshes,
// support, level roofs, and silhouettes measured from orthographic projections. gameskill.dev original, MIT.
import { bounds, triangles, merge } from './kit.js';

/** Triangle budget per tier: detail grows with tier, never unbounded. */
export const BUDGET = { 1: 400, 2: 1200, 3: 2400 };
const EPS = 1e-6;
/** Position key rounded to 0.1 mm; `+ 0` turns -0 into 0 so mirrored vertices match. */
const vkey = (P, i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]].map((v) => Math.round(v * 1e4) / 1e4 + 0).join(',');

/** Every edge used exactly twice, in opposite directions: closed and consistently wound. */
export function edgeCheck(m) {
  const key = (a, b) => `${vkey(m.positions, a)}>${vkey(m.positions, b)}`;
  const count = new Map();
  for (let t = 0; t < m.indices.length; t += 3) for (let e = 0; e < 3; e++) { const k = key(m.indices[t + e], m.indices[t + ((e + 1) % 3)]); count.set(k, (count.get(k) || 0) + 1); }
  let open = 0, dup = 0;
  for (const [k, n] of count) { const [a, b] = k.split('>'); const back = count.get(`${b}>${a}`) || 0; if (back === 0) open++; if (n > 1) dup++; }
  return { open, dup, ok: open === 0 && dup === 0 };
}

/** Signed volume (divergence theorem): > 0 means the triangles face outward. */
export function signedVolume(m) {
  let v = 0; const P = m.positions;
  for (let t = 0; t < m.indices.length; t += 3) {
    const [a, b, c] = [m.indices[t], m.indices[t + 1], m.indices[t + 2]].map((i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]);
    v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  return v;
}

/** Split a merged mesh into connected solids (by shared vertex positions). */
export function solids(m) {
  const n = m.positions.length / 3, parent = Array.from({ length: n }, (_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const byPos = new Map();
  for (let i = 0; i < n; i++) { const k = vkey(m.positions, i); if (byPos.has(k)) parent[find(i)] = find(byPos.get(k)); else byPos.set(k, i); }
  for (let t = 0; t < m.indices.length; t += 3) { parent[find(m.indices[t + 1])] = find(m.indices[t]); parent[find(m.indices[t + 2])] = find(m.indices[t]); }
  const groups = new Map();
  for (let t = 0; t < m.indices.length; t += 3) { const r = find(m.indices[t]); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(m.indices[t], m.indices[t + 1], m.indices[t + 2]); }
  return [...groups.values()].map((idx) => ({ positions: m.positions, indices: idx }));
}

const boxOf = (m) => bounds(m);
const touches = (a, b, tol = 0.02) => [0, 1, 2].every((k) => a.min[k] <= b.max[k] + tol && b.min[k] <= a.max[k] + tol);

/**
 * Orthographic silhouette of the given meshes on a rows x cols grid.
 * view 'front' looks along -z (u = x), 'side' looks along -x (u = z), 'top' looks down (u = x, v = z).
 */
export function silhouette(meshes, view, { rows = 64, cols = 64, extent } = {}) {
  const U = view === 'side' ? 2 : 0, V = view === 'top' ? 2 : 1;
  const all = merge(...meshes), b = boxOf(all);
  const ex = extent || { u0: b.min[U], u1: b.max[U], v0: b.min[V], v1: b.max[V] };
  const grid = Array.from({ length: rows }, () => new Uint8Array(cols));
  const P = all.positions;
  for (let t = 0; t < all.indices.length; t += 3) {
    const p = [0, 1, 2].map((e) => { const i = all.indices[t + e]; return [(P[i * 3 + U] - ex.u0) / (ex.u1 - ex.u0) * cols, (P[i * 3 + V] - ex.v0) / (ex.v1 - ex.v0) * rows]; });
    const area = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1]);
    if (Math.abs(area) < 1e-9) continue;
    const r0 = Math.max(0, Math.floor(Math.min(p[0][1], p[1][1], p[2][1]))), r1 = Math.min(rows - 1, Math.ceil(Math.max(p[0][1], p[1][1], p[2][1])));
    const c0 = Math.max(0, Math.floor(Math.min(p[0][0], p[1][0], p[2][0]))), c1 = Math.min(cols - 1, Math.ceil(Math.max(p[0][0], p[1][0], p[2][0])));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const x = c + 0.5, y = r + 0.5;
      const w0 = (p[1][0] - x) * (p[2][1] - y) - (p[2][0] - x) * (p[1][1] - y);
      const w1 = (p[2][0] - x) * (p[0][1] - y) - (p[0][0] - x) * (p[2][1] - y);
      const w2 = (p[0][0] - x) * (p[1][1] - y) - (p[1][0] - x) * (p[0][1] - y);
      if ((w0 >= 0 && w1 >= 0 && w2 >= 0) || (w0 <= 0 && w1 <= 0 && w2 <= 0)) grid[r][c] = 1;
    }
  }
  const widths = grid.map((row) => row.reduce((s, v) => s + v, 0) / cols * (ex.u1 - ex.u0));
  return { grid, widths, extent: ex, rows, cols };
}

/** Width of the silhouette at a fraction of the height (0 bottom .. 1 top). */
export const widthAt = (sil, f) => sil.widths[Math.min(sil.rows - 1, Math.floor(f * sil.rows))];

/** Intersection over union of two silhouettes with the same grid size. */
export function iou(a, b) {
  let i = 0, u = 0;
  for (let r = 0; r < a.rows; r++) for (let c = 0; c < a.cols; c++) { const x = a.grid[r][c], y = b.grid[r][c]; if (x && y) i++; if (x || y) u++; }
  return u ? i / u : 1;
}

/** Run every check. Returns { ok, errors: [], stats }. */
export function validate(b) {
  const errors = [], all = merge(...b.parts.map((p) => p.mesh)), bb = boxOf(all), tris = triangles(all);
  const hw = b.plot.w / 2, hd = b.plot.d / 2;
  if (bb.min[0] < -hw - EPS || bb.max[0] > hw + EPS || bb.min[2] < -hd - EPS || bb.max[2] > hd + EPS) errors.push(`outside the ${b.plot.w}x${b.plot.d} m plot`);
  if (bb.min[1] < -EPS) errors.push('below ground');
  if (bb.max[1] > b.maxHeight + EPS) errors.push(`taller than ${b.maxHeight} m (${bb.max[1].toFixed(2)})`);
  if (tris > BUDGET[b.tier]) errors.push(`${tris} triangles > tier ${b.tier} budget ${BUDGET[b.tier]}`);
  for (const p of b.parts) {
    for (const s of solids(p.mesh)) {
      const e = edgeCheck(s); if (!e.ok) errors.push(`${p.name}: not closed (${e.open} open, ${e.dup} duplicate edges)`);
      if (signedVolume(s) <= 0) errors.push(`${p.name}: faces point inward`);
    }
  }
  // support: masses and roofs rest on the ground or on another mass; details must touch a mass or roof
  const solidsOf = b.parts.filter((p) => p.kind !== 'detail');
  for (const p of b.parts) {
    const pb = boxOf(p.mesh);
    if (p.kind === 'detail') { if (!solidsOf.some((q) => touches(pb, boxOf(q.mesh)))) errors.push(`${p.name}: floating detail`); continue; }
    const grounded = Math.abs(pb.min[1]) < 0.02;
    const resting = solidsOf.some((q) => q !== p && q.kind === 'mass' && Math.abs(boxOf(q.mesh).max[1] - pb.min[1]) < 0.02 && touches({ min: [pb.min[0], 0, pb.min[2]], max: [pb.max[0], 0, pb.max[2]] }, { min: [boxOf(q.mesh).min[0], 0, boxOf(q.mesh).min[2]], max: [boxOf(q.mesh).max[0], 0, boxOf(q.mesh).max[2]] }, 0));
    if (!grounded && !resting) errors.push(`${p.name}: not supported`);
  }
  // intent: level roof = all top vertices of every 'roof' part share one height
  if (b.intent.roof === 'level') {
    for (const p of b.parts.filter((q) => q.kind === 'roof')) {
      const rb = boxOf(p.mesh), mid = (rb.min[1] + rb.max[1]) / 2; const ys = [];   // the upper half of the roof part
      for (let i = 1; i < p.mesh.positions.length; i += 3) if (p.mesh.positions[i] > mid) ys.push(p.mesh.positions[i]);
      if (Math.max(...ys) - Math.min(...ys) > 1e-6) errors.push(`${p.name}: roofline is not level`);
    }
  }
  // intent: taper on one elevation only (measured on the masses, not details)
  const masses = b.parts.filter((p) => p.kind === 'mass').map((p) => p.mesh);
  const front = silhouette(masses, 'front'), side = silhouette(masses, 'side');
  const stats = { triangles: tris, height: bb.max[1], footprint: [bb.max[0] - bb.min[0], bb.max[2] - bb.min[2]], parts: b.parts.length };
  if (b.intent.taper === 'side' || b.intent.taper === 'none') {
    const lo = (b.intent.taperFrom ?? 0.5) - 0.08, hi = 0.97;
    const fr = widthAt(front, hi) / widthAt(front, lo), sr = widthAt(side, hi) / widthAt(side, lo);
    stats.frontRatio = fr; stats.sideRatio = sr;
    if (b.intent.taper === 'side' && !(sr < 0.8 && fr > 0.95)) errors.push(`side taper not visible (front ${fr.toFixed(2)}, side ${sr.toFixed(2)})`);
  }
  return { ok: errors.length === 0, errors, stats };
}
