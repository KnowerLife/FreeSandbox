// ModelKit: tiny low-poly building blocks as plain arrays (no three.js), so geometry can be built,
// validated and measured in Node and handed to any renderer. gameskill.dev original, MIT.
// Units: metres. Y up. Every solid is closed and wound counter-clockwise seen from outside.

/** A mesh is { positions: number[] (xyz...), indices: number[] }. */
export function mesh() { return { positions: [], indices: [] }; }

function quad(m, a, b, c, d) { // a b c d counter-clockwise from outside
  const i = m.positions.length / 3;
  m.positions.push(...a, ...b, ...c, ...d);
  m.indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
}
function tri(m, a, b, c) { const i = m.positions.length / 3; m.positions.push(...a, ...b, ...c); m.indices.push(i, i + 1, i + 2); }

/**
 * Loft through horizontal rectangles: levels = [[y, halfWidthX, halfDepthZ, offsetX?, offsetZ?], ...] bottom to top.
 * Width and depth are independent, so "tapers on the side only" is one line. Capped top and bottom.
 */
export function loft(levels, at = [0, 0, 0]) {
  const m = mesh(), [ox, oy, oz] = at;
  const ring = ([y, hx, hz, cx = 0, cz = 0]) => [[ox + cx - hx, oy + y, oz + cz + hz], [ox + cx + hx, oy + y, oz + cz + hz], [ox + cx + hx, oy + y, oz + cz - hz], [ox + cx - hx, oy + y, oz + cz - hz]];
  const rings = levels.map(ring);
  for (let l = 0; l < rings.length - 1; l++) {
    const A = rings[l], B = rings[l + 1];
    for (let s = 0; s < 4; s++) { const n = (s + 1) % 4; quad(m, A[s], A[n], B[n], B[s]); }
  }
  const b = rings[0], t = rings[rings.length - 1];
  quad(m, b[3], b[2], b[1], b[0]);
  quad(m, t[0], t[1], t[2], t[3]);
  return m;
}

/** Axis-aligned box sitting on y = at[1]. */
export const box = (w, h, d, at = [0, 0, 0]) => loft([[0, w / 2, d / 2], [h, w / 2, d / 2]], at);

/** Gable roof: ridge along X (or Z when ridge = 'z'), eaves at y = at[1]. */
export function gable(w, d, h, at = [0, 0, 0], ridge = 'x') {
  const m = mesh(), [ox, oy, oz] = at;
  if (ridge === 'z') { const r = gable(d, w, h, [0, 0, 0], 'x'); return rotateY90(r, at); }
  const hw = w / 2, hd = d / 2;
  const p = (x, y, z) => [ox + x, oy + y, oz + z];
  quad(m, p(-hw, 0, hd), p(hw, 0, hd), p(hw, h, 0), p(-hw, h, 0));       // front slope
  quad(m, p(hw, 0, -hd), p(-hw, 0, -hd), p(-hw, h, 0), p(hw, h, 0));     // back slope
  tri(m, p(hw, 0, hd), p(hw, 0, -hd), p(hw, h, 0));                       // gable ends
  tri(m, p(-hw, 0, -hd), p(-hw, 0, hd), p(-hw, h, 0));
  quad(m, p(-hw, 0, -hd), p(hw, 0, -hd), p(hw, 0, hd), p(-hw, 0, hd));    // underside
  return m;
}

/** Pyramid (hip) roof with a rectangular base. */
export function pyramid(w, d, h, at = [0, 0, 0]) {
  const m = mesh(), [ox, oy, oz] = at, hw = w / 2, hd = d / 2, top = [ox, oy + h, oz];
  const c = [[ox - hw, oy, oz + hd], [ox + hw, oy, oz + hd], [ox + hw, oy, oz - hd], [ox - hw, oy, oz - hd]];
  for (let s = 0; s < 4; s++) tri(m, c[s], c[(s + 1) % 4], top);
  quad(m, c[3], c[2], c[1], c[0]);
  return m;
}

/** Low-poly cylinder (prism) standing on y = at[1]; axis 'y' or 'z' (a disc facing +z, e.g. a clock face). */
export function cylinder(r, h, seg = 8, at = [0, 0, 0], axis = 'y') {
  const m = mesh(), [ox, oy, oz] = at;
  const P = (a, y) => (axis === 'y' ? [ox + Math.cos(a) * r, oy + y, oz - Math.sin(a) * r] : [ox + Math.cos(a) * r, oy + Math.sin(a) * r, oz + y]);
  for (let s = 0; s < seg; s++) {
    const a0 = (s / seg) * Math.PI * 2, a1 = ((s + 1) / seg) * Math.PI * 2;
    if (axis === 'y') { quad(m, P(a0, 0), P(a1, 0), P(a1, h), P(a0, h)); tri(m, P(a0, h), P(a1, h), [ox, oy + h, oz]); tri(m, P(a1, 0), P(a0, 0), [ox, oy, oz]); }
    else { quad(m, P(a0, 0), P(a1, 0), P(a1, h), P(a0, h)); tri(m, P(a0, h), P(a1, h), [ox, oy, oz + h]); tri(m, P(a1, 0), P(a0, 0), [ox, oy, oz]); }
  }
  return m;
}

/** Rotate a mesh 90° about Y and move it to `at` (used for ridge = 'z'). */
export function rotateY90(src, at = [0, 0, 0]) {
  const m = mesh(); m.indices = src.indices.slice();
  for (let i = 0; i < src.positions.length; i += 3) { const x = src.positions[i], y = src.positions[i + 1], z = src.positions[i + 2]; m.positions.push(at[0] - z, at[1] + y, at[2] + x); }
  return m;
}

/** Merge meshes into one (for one draw call per material). */
export function merge(...ms) {
  const m = mesh();
  for (const s of ms) { const base = m.positions.length / 3; m.positions.push(...s.positions); for (const i of s.indices) m.indices.push(i + base); }
  return m;
}

/**
 * Window grid on one face of an axis-aligned mass: rows x cols thin boxes that stick out `depth` metres.
 * face: '+z' | '-z' | '+x' | '-x'. rect = { cx, cz, w, d, y0, y1 } of the mass. Grouped, not one per floor:
 * pick rows/cols from the display size, not from the real floor count.
 */
export function windowGrid(rect, face, rows, cols, { ww = 0.9, wh = 1.2, depth = 0.08, margin = 0.8 } = {}) {
  const parts = [], along = face.endsWith('z') ? rect.w : rect.d, H = rect.y1 - rect.y0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const u = -along / 2 + margin + (cols === 1 ? (along - 2 * margin) / 2 : (c * (along - 2 * margin)) / (cols - 1));
    const y = rect.y0 + margin + (rows === 1 ? (H - 2 * margin) / 2 : (r * (H - 2 * margin - wh)) / (rows - 1));
    if (face === '+z') parts.push(box(ww, wh, depth, [rect.cx + u, y, rect.cz + rect.d / 2 + depth / 2]));
    if (face === '-z') parts.push(box(ww, wh, depth, [rect.cx + u, y, rect.cz - rect.d / 2 - depth / 2]));
    if (face === '+x') parts.push(box(depth, wh, ww, [rect.cx + rect.w / 2 + depth / 2, y, rect.cz + u]));
    if (face === '-x') parts.push(box(depth, wh, ww, [rect.cx - rect.w / 2 - depth / 2, y, rect.cz + u]));
  }
  return merge(...parts);
}

export const triangles = (m) => m.indices.length / 3;
export function bounds(m) {
  const b = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (let i = 0; i < m.positions.length; i += 3) for (let k = 0; k < 3; k++) { b.min[k] = Math.min(b.min[k], m.positions[i + k]); b.max[k] = Math.max(b.max[k], m.positions[i + k]); }
  return b;
}
