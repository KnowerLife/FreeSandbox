import * as THREE from 'three';
import { CHUNK_SIZE, WORLD_HEIGHT, WORLD_MIN_Y } from '../core/constants.js?v=148a';

// Match meshWorker.js exactly: X-face greedy axes are u=Y/v=Z for correct
// winding, so only the UV assignment is swapped to put Z on U and Y on V.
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

// Greedy mesh for opaque cubic blocks. Returns Map<type, BufferGeometry> for a chunk.
export function buildChunkMeshes({ cx, cz, world, blockById, chunk = CHUNK_SIZE, height = WORLD_HEIGHT, minY = world?.minY ?? WORLD_MIN_Y }) {
  const x0 = cx * chunk, z0 = cz * chunk;
  const meshMin = Math.min(0, minY | 0);
  const dims = [chunk, height - meshMin, chunk];
  const getType = (x, y, z) => {
    if (y < meshMin || y >= world.height) return null;
    const k = `${x},${y},${z}`;
    const fromBlocks = world.blocks?.get?.(k);
    if (fromBlocks) return fromBlocks;
    return world.blockAt ? world.blockAt(x, y, z) : null;
  };
  const isOpaque = (t) => !!t && blockById[t]?.solid !== false && !blockById[t]?.transparent;
  const isTransparentRenderable = (t) => !!t && blockById[t]?.transparent === true;
  const shouldDrawFace = (t, nt) => {
    if (!isOpaque(t)) return false;
    if (!nt) return true;
    const nd = blockById[nt];
    if (!nd) return true;
    if (nd.solid === false) return true;
    if (nd.transparent) return true;
    return false;
  };
  const shouldDrawTransFace = (t, nt) => {
    if (!isTransparentRenderable(t)) return false;
    if (!nt) return true;
    if (nt === t) return false;
    const nd = blockById[nt];
    if (!nd) return true;
    return true; // draw against anything except same type
  };

  const byType = new Map();
  const ensure = (type) => {
    if (!byType.has(type)) byType.set(type, { pos: [], norm: [], uv: [], idx: [], mat: [] });
    return byType.get(type);
  };

  for (let d = 0; d < 3; d++) {
    const u = (d + 1) % 3;
    const v = (d + 2) % 3;
    const x = [0, 0, 0];
    const q = [0, 0, 0];
    const mask = new Array(dims[u] * dims[v]);
    const matMask = new Array(dims[u] * dims[v]);
    q[d] = 1;

    for (x[d] = -1; x[d] < dims[d];) {
      // build mask
      let n = 0;
      for (x[v] = 0; x[v] < dims[v]; x[v]++) {
        for (x[u] = 0; x[u] < dims[u]; x[u]++, n++) {
          const ax = x0 + x[0], ay = x[1] + meshMin, az = z0 + x[2];
          const bx = ax + q[0], by = ay + q[1], bz = az + q[2];
          const a = getType(ax, ay, az);
          const b = getType(bx, by, bz);
          const aO = isOpaque(a), bO = isOpaque(b);
          const aT = isTransparentRenderable(a), bT = isTransparentRenderable(b);
          if (aO && !bO) { mask[n] = shouldDrawFace(a, b) ? a : null; matMask[n] = 1; }
          else if (bO && !aO) { mask[n] = shouldDrawFace(b, a) ? b : null; matMask[n] = -1; }
          else if (aT && !bT && !bO) { mask[n] = shouldDrawTransFace(a, b) ? a : null; matMask[n] = 1; }
          else if (bT && !aT && !aO) { mask[n] = shouldDrawTransFace(b, a) ? b : null; matMask[n] = -1; }
          else if (aT && bO) { mask[n] = shouldDrawTransFace(a, b) ? a : null; matMask[n] = 1; }
          else if (bT && aO) { mask[n] = shouldDrawTransFace(b, a) ? b : null; matMask[n] = -1; }
          else if (aT && bT && a !== b) { mask[n] = shouldDrawTransFace(a, b) ? a : null; matMask[n] = 1; }
          else { mask[n] = null; matMask[n] = 0; }
        }
      }

      x[d]++;
      // generate mesh from mask
      n = 0;
      for (let j = 0; j < dims[v]; j++) {
        for (let i = 0; i < dims[u];) {
          const t = mask[n];
          const m = matMask[n];
          if (!t) { i++; n++; continue; }
          let w = 1;
          while (i + w < dims[u] && mask[n + w] === t && matMask[n + w] === m) w++;
          let h = 1;
          outer: for (; j + h < dims[v]; h++) {
            for (let k = 0; k < w; k++) {
              const nn = n + k + h * dims[u];
              if (mask[nn] !== t || matMask[nn] !== m) break outer;
            }
          }

          // add quad
          x[u] = i; x[v] = j;
          const du = [0,0,0]; du[u] = w;
          const dv = [0,0,0]; dv[v] = h;
          // base position in chunk-local block coords; x[d] already incremented, so plane is at x[d]
          const p = [x[0], x[1] + meshMin, x[2]];
          const c0 = [p[0], p[1], p[2]];
          const c1 = [p[0]+du[0], p[1]+du[1], p[2]+du[2]];
          const c2 = [p[0]+du[0]+dv[0], p[1]+du[1]+dv[1], p[2]+du[2]+dv[2]];
          const c3 = [p[0]+dv[0], p[1]+dv[1], p[2]+dv[2]];
          const norm = [0,0,0]; norm[d] = m > 0 ? 1 : -1;
          const data = ensure(t);
          const start = data.pos.length / 3;
          const verts = m > 0 ? [c0,c1,c2,c3] : [c0,c3,c2,c1];
          const uvArr = quadUVs(d, w, h, m);
          for (let vi = 0; vi < 4; vi++) {
            const vv = verts[vi];
            data.pos.push(x0 + vv[0], vv[1], z0 + vv[2]);
            data.norm.push(norm[0], norm[1], norm[2]);
            data.uv.push(uvArr[vi][0], uvArr[vi][1]);
          }
          data.idx.push(start, start+1, start+2, start, start+2, start+3);
          // The atlas material selects side/top/bottom rows in the shader, so
          // face groups would only add draw calls. Keep one group-less mesh.

          // clear mask
          for (let hj = 0; hj < h; hj++) for (let wi = 0; wi < w; wi++) { mask[n + wi + hj * dims[u]] = null; }
          i += w; n += w;
        }
      }
    }
  }

  const out = new Map();
  for (const [type, data] of byType) {
    if (!data.pos.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(data.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(data.norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(data.uv, 2));
    geo.setIndex(data.idx);
    geo.computeBoundingSphere();
    out.set(type, geo);
  }
  return out;
}
