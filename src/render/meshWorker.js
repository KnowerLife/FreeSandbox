import { CHUNK_SIZE, WORLD_HEIGHT, WORLD_MIN_Y, BLOCKS } from '../core/constants.js?v=148a';
import { blockTypeAt } from '../world/generate.js?v=148a';

const BLOCK_BY_ID = Object.fromEntries(BLOCKS.map(b => [b.id, b]));
const isOpaqueId = (t) => !!t && t !== 'air' && BLOCK_BY_ID[t]?.solid !== false && !BLOCK_BY_ID[t]?.transparent;
const isTransparentRenderable = (t) => {
  const d = BLOCK_BY_ID[t];
  return !!d && d.transparent === true; // glass, leaves, ice, water
};

// For X faces the greedy axes are u=Y and v=Z (that order keeps the quad
// winding correct). Textures expect U horizontal/Z and V vertical/Y, so only
// the UV assignment is swapped; geometry and normals stay untouched.
function quadUVs(d, w, h, m) {
  if (d === 0) {
    return m > 0
      ? [[0, 0], [0, w], [h, w], [h, 0]]
      : [[0, 0], [h, 0], [h, w], [0, w]];
  }
  return m > 0
    ? [[0, 0], [w, 0], [w, h], [0, h]]
    : [[0, 0], [0, h], [w, h], [w, 0]];
}

function shouldDrawFace(t, nt) {
  if (!isOpaqueId(t)) return false;
  if (!nt || nt === 'air') return true;
  const nd = BLOCK_BY_ID[nt];
  if (!nd) return true;
  if (nd.solid === false) return true;
  if (nd.transparent) return true; // draw against transparent
  return false;
}

function shouldDrawTransFace(t, nt) {
  if (!isTransparentRenderable(t)) return false;
  if (!nt || nt === 'air') return true;
  if (nt === t) return false; // cull same-type transparent faces
  const nd = BLOCK_BY_ID[nt];
  if (!nd) return true;
  if (nd.solid === false && nt !== t) return true;
  if (nd.transparent) return true; // different transparent type - show boundary
  if (nd.solid !== false) return true; // against opaque - draw (visible from inside/edge)
  return true;
}

function makeAccessor({ blocksArr, dense, seed, height, cx = 0, cz = 0, edgeOverrides = [], minY = WORLD_MIN_Y }) {
  const overrides = new Map(edgeOverrides);
  const x0 = cx * CHUNK_SIZE;
  const z0 = cz * CHUNK_SIZE;
  const size = dense?.size || CHUNK_SIZE;
  const outside = (x, z) => x < x0 || x >= x0 + size || z < z0 || z >= z0 + size;
  // Neighbouring voxels must not wrap into this chunk: that hid chunk-edge
  // faces (and made pick() select the wrong voxel). Generate neighbours
  // deterministically from the seed, with explicit overrides for edits.
  const fallback = (x, y, z) => {
    if (y < minY || y >= height) return null;
    const k = `${x},${y},${z}`;
    if (overrides.has(k)) return overrides.get(k) || null;
    return blockTypeAt(x, y, z, seed, height, minY) || null;
  };
  if (dense) {
    const { data, deepData, palette } = dense;
    const area = size * size;
    const denseMinY = Number.isFinite(dense.minY) ? dense.minY | 0 : 0;
    return (x, y, z) => {
      if (y < minY || y >= height) return null;
      if (outside(x, z)) return fallback(x, y, z);
      const lx = x - x0, lz = z - z0;
      let idx;
      if (y >= 0) {
        if (y >= height) return null;
        idx = data[y * area + lz * size + lx];
      } else {
        const ly = y - denseMinY;
        if (ly < 0 || !deepData || ly >= deepData.length / area) return fallback(x, y, z);
        idx = deepData[ly * area + lz * size + lx];
      }
      if (!idx) return null;
      return palette[idx] || null;
    };
  }
  const blocks = new Map(blocksArr || []);
  return (x, y, z) => {
    if (y < minY || y >= height) return null;
    if (outside(x, z)) return fallback(x, y, z);
    return blocks.get(`${x},${y},${z}`) || null;
  };
}

function buildGreedy(cx, cz, accessor, height, minY = WORLD_MIN_Y, surfaceOnly = false, denseInfo = null, section = null, renderMinY = minY) {
  const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE;
  // minY is the data floor (negative in v147); renderMinY is the lowest band
  // actually visible from the camera. A section still samples its real
  // neighbours outside the emitted band so vertical borders stay seamless.
  const dataMinY = Math.max(WORLD_MIN_Y, minY | 0);
  const firstY = Math.max(dataMinY, renderMinY | 0);
  const y0 = section ? Math.max(firstY, section.y0 | 0) : firstY;
  const y1 = section ? Math.min(height, section.y1 | 0) : height;
  const meshMin = Math.min(y0, Math.max(dataMinY, y1 - 1));
  const meshMax = Math.max(meshMin + 1, Math.min(height, y1));
  const dimsY = meshMax - meshMin;
  const dims = [CHUNK_SIZE, dimsY, CHUNK_SIZE];

  // Optional surface filter: build a top mask per column across both planes.
  let topMask = null;
  if (surfaceOnly && denseInfo) {
    const { data, deepData, size, height: h, minY: dMinY } = denseInfo;
    const area = size * size;
    topMask = new Int16Array(area);
    topMask.fill(-32768);
    for (let lz = 0; lz < size; lz++) for (let lx = 0; lx < size; lx++) {
      for (let y = h - 1; y >= 0; y--) {
        if (data[y * area + lz * size + lx] !== 0) { topMask[lz * size + lx] = y; break; }
      }
      if (topMask[lz * size + lx] === -32768 && deepData) {
        for (let y = -1; y >= (dMinY || 0); y--) {
          const ly = y - (dMinY || 0);
          if (ly >= 0 && ly < deepData.length / area && deepData[ly * area + lz * size + lx] !== 0) {
            topMask[lz * size + lx] = y; break;
          }
        }
      }
      if (topMask[lz * size + lx] === -32768) topMask[lz * size + lx] = -1;
    }
  }

  const getType = (x, y, z) => {
    if (y < dataMinY || y >= height) return null;
    if (topMask) {
      const lx = ((x % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
      const lz = ((z % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
      const top = topMask[lz * CHUNK_SIZE + lx];
      if (top >= 0 && y < top - 3) return null;
    }
    return accessor(x, y, z);
  };

  const byType = new Map();
  const ensure = (type) => {
    if (!byType.has(type)) byType.set(type, { pos: [], norm: [], uv: [], idx: [], mat: [] });
    return byType.get(type);
  };

  for (let d = 0; d < 3; d++) {
    const u = (d + 1) % 3, v = (d + 2) % 3;
    const x = [0, 0, 0], q = [0, 0, 0];
    const mask = new Array(dims[u] * dims[v]);
    const matMask = new Int8Array(dims[u] * dims[v]);
    q[d] = 1;
    for (x[d] = -1; x[d] < dims[d];) {
      let n = 0;
      for (x[v] = 0; x[v] < dims[v]; x[v]++) for (x[u] = 0; x[u] < dims[u]; x[u]++, n++) {
        const ay = x[1] + meshMin;
        const by = ay + q[1];
        const ax = x0 + x[0], az = z0 + x[2];
        const bx = ax + q[0], bz = az + q[2];
        const a = getType(ax, ay, az), b = getType(bx, by, bz);
        const aO = isOpaqueId(a), bO = isOpaqueId(b);
        const aT = isTransparentRenderable(a), bT = isTransparentRenderable(b);

        // Opaque face against transparent/air handled here
        if (aO && !bO) { mask[n] = shouldDrawFace(a, b) ? a : null; matMask[n] = 1; }
        else if (bO && !aO) { mask[n] = shouldDrawFace(b, a) ? b : null; matMask[n] = -1; }
        // Transparent face: draw if against air, different transparent, or opaque (for outer face)
        else if (aT && !bT && !bO) { mask[n] = shouldDrawTransFace(a, b) ? a : null; matMask[n] = 1; }
        else if (bT && !aT && !aO) { mask[n] = shouldDrawTransFace(b, a) ? b : null; matMask[n] = -1; }
        // Transparent vs opaque: draw transparent face facing opaque (outer shell)
        else if (aT && bO) { mask[n] = shouldDrawTransFace(a, b) ? a : null; matMask[n] = 1; }
        else if (bT && aO) { mask[n] = shouldDrawTransFace(b, a) ? b : null; matMask[n] = -1; }
        // Transparent vs different transparent
        else if (aT && bT && a !== b) { mask[n] = shouldDrawTransFace(a, b) ? a : null; matMask[n] = 1; }
        else { mask[n] = null; matMask[n] = 0; }
        // Vertical section borders must not emit a cap through solid stone.
        // Only the voxel that owns the face belongs to this band; the adjacent
        // section emits the opposite face when it is actually exposed.
        if (matMask[n] && d === 1) {
          const ownerY = matMask[n] > 0 ? ay : by;
          if (ownerY < meshMin || ownerY >= meshMax) { mask[n] = null; matMask[n] = 0; }
        }
      }
      x[d]++;
      n = 0;
      for (let j = 0; j < dims[v]; j++) for (let i = 0; i < dims[u];) {
        const t = mask[n], m = matMask[n];
        if (!t) { i++; n++; continue; }
        let w = 1; while (i + w < dims[u] && mask[n + w] === t && matMask[n + w] === m) w++;
        let hgt = 1; outer: for (; j + hgt < dims[v]; hgt++) for (let k = 0; k < w; k++) { const nn = n + k + hgt * dims[u]; if (mask[nn] !== t || matMask[nn] !== m) break outer; }
        x[u] = i; x[v] = j;
        const du = [0, 0, 0]; du[u] = w; const dv = [0, 0, 0]; dv[v] = hgt;
        const p = [x[0], x[1] + meshMin, x[2]];
        const c0 = [p[0], p[1], p[2]], c1 = [p[0] + du[0], p[1] + du[1], p[2] + du[2]], c2 = [p[0] + du[0] + dv[0], p[1] + du[1] + dv[1], p[2] + du[2] + dv[2]], c3 = [p[0] + dv[0], p[1] + dv[1], p[2] + dv[2]];
        const norm = [0, 0, 0]; norm[d] = m > 0 ? 1 : -1;
        const data = ensure(t); const start = data.pos.length / 3;
        const verts = m > 0 ? [c0, c1, c2, c3] : [c0, c3, c2, c1];
        const uvArr = quadUVs(d, w, hgt, m);
        for (let vi = 0; vi < 4; vi++) { const vv = verts[vi]; data.pos.push(x0 + vv[0], vv[1], z0 + vv[2]); data.norm.push(norm[0], norm[1], norm[2]); data.uv.push(uvArr[vi][0], uvArr[vi][1]); }
        data.idx.push(start, start + 1, start + 2, start, start + 2, start + 3);
        const mi = norm[1] > 0.5 ? 1 : norm[1] < -0.5 ? 2 : 0;
        data.mat.push({ start: data.idx.length - 6, count: 6, mi });
        for (let hj = 0; hj < hgt; hj++) for (let wi = 0; wi < w; wi++) mask[n + wi + hj * dims[u]] = null;
        i += w; n += w;
      }
    }
  }
  const out = {};
  for (const [type, data] of byType) {
    if (!data.pos.length) continue;
    data.mat.sort((a, b) => a.mi - b.mi || a.start - b.start);
    const groups = []; let cur = null;
    for (const g of data.mat) {
      if (!cur || cur.mi !== g.mi || cur.end !== g.start) { if (cur) groups.push(cur); cur = { mi: g.mi, start: g.start, end: g.start + g.count }; } else cur.end += g.count;
    }
    if (cur) groups.push(cur);
    out[type] = { pos: new Float32Array(data.pos), norm: new Float32Array(data.norm), uv: new Float32Array(data.uv), idx: data.idx.length > 65535 ? new Uint32Array(data.idx) : new Uint16Array(data.idx), groups };
  }
  return out;
}

function onMeshMessage(e) {
  const { id, cx, cz, blocksArr, dense, seed, height, greedy, minY, visibleMinY, surfaceOnly, edgeOverrides, y0, y1, sy } = e.data || {};
  try {
    const dataMinY = Number.isFinite(minY) ? minY | 0 : WORLD_MIN_Y;
    const renderMinY = Number.isFinite(visibleMinY) ? visibleMinY | 0 : dataMinY;
    const accessor = makeAccessor({ blocksArr, dense, seed: seed ?? 0, height: height || WORLD_HEIGHT, cx, cz, edgeOverrides, minY: dataMinY });
    const section = Number.isInteger(y0) && Number.isInteger(y1) ? { y0, y1 } : null;
    const result = greedy ? buildGreedy(cx, cz, accessor, height || WORLD_HEIGHT, dataMinY, !!surfaceOnly, dense || null, section, renderMinY) : {};
    const transfers = [];
    for (const v of Object.values(result)) { transfers.push(v.pos.buffer, v.norm.buffer, v.uv.buffer, v.idx.buffer); }
    self.postMessage({ id, ok: true, cx, cz, result, surfaceOnly: !!surfaceOnly, sy: section ? (sy ?? null) : null, y0: section?.y0 ?? null, y1: section?.y1 ?? null }, transfers);
  } catch (err) {
    self.postMessage({ id, ok: false, cx, cz, sy: sy ?? null, error: String(err?.message || err) });
  }
}
if (typeof self !== 'undefined' && typeof self.postMessage === 'function') self.onmessage = onMeshMessage;
export { buildGreedy, makeAccessor };
