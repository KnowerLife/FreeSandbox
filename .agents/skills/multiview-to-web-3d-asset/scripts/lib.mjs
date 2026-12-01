// Shared helpers for the web-ready 3D asset pipeline (gameskill.dev original, MIT).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { getBounds } from '@gltf-transform/functions';

export async function createIO() {
  await MeshoptSimplifier.ready; await MeshoptEncoder.ready; await MeshoptDecoder.ready;
  return new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'draco3d.decoder': await draco3d.createDecoderModule(),
      'draco3d.encoder': await draco3d.createEncoderModule(),
      'meshopt.decoder': MeshoptDecoder,
      'meshopt.encoder': MeshoptEncoder,
    });
}

/** Count triangles a primitive will actually draw. Non-triangle modes count 0. */
export function primitiveTriangles(prim) {
  const mode = prim.getMode();
  const idx = prim.getIndices();
  const n = idx ? idx.getCount() : (prim.getAttribute('POSITION')?.getCount() ?? 0);
  if (mode === 4) return Math.floor(n / 3);           // TRIANGLES
  if (mode === 5 || mode === 6) return Math.max(0, n - 2); // STRIP / FAN
  return 0;
}

/** Scene-level stats used by every self-check. Instanced meshes are counted once per node that uses them. */
export async function stats(document, bytes) {
  const root = document.getRoot();
  let triangles = 0, vertices = 0, drawCalls = 0;
  for (const node of root.listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue;
    for (const prim of mesh.listPrimitives()) {
      triangles += primitiveTriangles(prim);
      vertices += prim.getAttribute('POSITION')?.getCount() ?? 0;
      drawCalls++;
    }
  }
  const textures = [];
  for (const tex of root.listTextures()) {
    const img = tex.getImage();
    let width = 0, height = 0;
    if (img) { try { const m = await sharp(Buffer.from(img)).metadata(); width = m.width; height = m.height; } catch { /* ktx2 etc. */ } }
    textures.push({ name: tex.getName() || tex.getURI() || '(embedded)', mimeType: tex.getMimeType(), width, height, bytes: img ? img.byteLength : 0 });
  }
  const scene = root.getDefaultScene() || root.listScenes()[0];
  const b = scene ? getBounds(scene) : { min: [0, 0, 0], max: [0, 0, 0] };
  const size = b.max.map((v, i) => +(v - b.min[i]).toFixed(4));
  return {
    bytes, triangles, vertices, drawCalls,
    materials: root.listMaterials().length,
    textures, maxTexture: Math.max(0, ...textures.map((t) => Math.max(t.width, t.height))),
    textureBytes: textures.reduce((s, t) => s + t.bytes, 0),
    extensions: root.listExtensionsUsed().map((e) => e.extensionName),
    boundsSize: size,
  };
}

/** Budget check. Returns a list of failures (empty = pass). Every limit is optional. */
export function checkBudget(s, budget = {}) {
  const fails = [];
  if (budget.maxTris != null && s.triangles > budget.maxTris) fails.push(`triangles ${s.triangles} > ${budget.maxTris}`);
  if (budget.maxBytes != null && s.bytes > budget.maxBytes) fails.push(`file ${s.bytes} B > ${budget.maxBytes} B`);
  if (budget.maxTexture != null && s.maxTexture > budget.maxTexture) fails.push(`texture ${s.maxTexture}px > ${budget.maxTexture}px`);
  if (budget.maxDrawCalls != null && s.drawCalls > budget.maxDrawCalls) fails.push(`draw calls ${s.drawCalls} > ${budget.maxDrawCalls}`);
  if (budget.maxMaterials != null && s.materials > budget.maxMaterials) fails.push(`materials ${s.materials} > ${budget.maxMaterials}`);
  if (s.triangles === 0) fails.push('no triangles (empty or non-triangle mesh)');
  if (s.boundsSize.some((v) => !Number.isFinite(v))) fails.push('non-finite bounds');
  return fails;
}

/** Budget presets (triangles / bytes / texture px). Ours; tune per project. */
export const PRESETS = {
  'web-hero':  { maxTris: 50000, maxBytes: 3_000_000, maxTexture: 2048, maxDrawCalls: 10, maxMaterials: 4 },
  'web-prop':  { maxTris: 10000, maxBytes: 1_000_000, maxTexture: 1024, maxDrawCalls: 4,  maxMaterials: 2 },
  'mobile-prop': { maxTris: 3000, maxBytes: 400_000, maxTexture: 512, maxDrawCalls: 2, maxMaterials: 1 },
};

export function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split('=');
      if (v !== undefined) out[k] = v;
      else if (argv[i + 1] && !argv[i + 1].startsWith('--')) out[k] = argv[++i];
      else out[k] = true;
    } else out._.push(a);
  }
  return out;
}

export const fmtBytes = (b) => (b >= 1e6 ? (b / 1e6).toFixed(2) + ' MB' : (b / 1e3).toFixed(1) + ' KB');

/**
 * World-space triangle soup of a document: { pos: Float32Array (9 floats per triangle) }.
 * Reads through accessors, so quantized / Draco-decoded data works too.
 */
export function triangleSoup(document) {
  const tris = [];
  const v = [0, 0, 0];
  for (const node of document.getRoot().listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue;
    const m = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      if (prim.getMode() !== 4) continue;
      const P = prim.getAttribute('POSITION'); if (!P) continue;
      const I = prim.getIndices();
      const n = I ? I.getCount() : P.getCount();
      for (let k = 0; k < n; k++) {
        P.getElement(I ? I.getScalar(k) : k, v);
        tris.push(m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]);
      }
    }
  }
  return new Float32Array(tris);
}

/** Area-weighted random points on a triangle soup (seeded, so runs are repeatable). */
export function samplePoints(soup, count, seed = 1) {
  let s = seed >>> 0; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const nt = soup.length / 9, cum = new Float64Array(nt); let total = 0;
  for (let t = 0; t < nt; t++) {
    const o = t * 9, ax = soup[o + 3] - soup[o], ay = soup[o + 4] - soup[o + 1], az = soup[o + 5] - soup[o + 2];
    const bx = soup[o + 6] - soup[o], by = soup[o + 7] - soup[o + 1], bz = soup[o + 8] - soup[o + 2];
    total += Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) / 2; cum[t] = total;
  }
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = rnd() * total; let lo = 0, hi = nt - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < r) lo = mid + 1; else hi = mid; }
    let a = rnd(), b = rnd(); if (a + b > 1) { a = 1 - a; b = 1 - b; }
    const o = lo * 9;
    for (let c = 0; c < 3; c++) out[i * 3 + c] = soup[o + c] + a * (soup[o + 3 + c] - soup[o + c]) + b * (soup[o + 6 + c] - soup[o + c]);
  }
  return out;
}

/** Squared distance from point p to triangle (a,b,c); Ericson, Real-Time Collision Detection 5.1.5. */
function pointTriDist2(px, py, pz, t, o) {
  const ax = t[o], ay = t[o + 1], az = t[o + 2];
  const abx = t[o + 3] - ax, aby = t[o + 4] - ay, abz = t[o + 5] - az, acx = t[o + 6] - ax, acy = t[o + 7] - ay, acz = t[o + 8] - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  let qx, qy, qz;
  const at = (u, v) => { qx = ax + abx * u + acx * v; qy = ay + aby * u + acy * v; qz = az + abz * u + acz * v; };
  if (d1 <= 0 && d2 <= 0) at(0, 0);
  else {
    const bpx = px - t[o + 3], bpy = py - t[o + 4], bpz = pz - t[o + 5];
    const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
    const cpx = px - t[o + 6], cpy = py - t[o + 7], cpz = pz - t[o + 8];
    const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
    const vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
    if (d3 >= 0 && d4 <= d3) at(1, 0);
    else if (d6 >= 0 && d5 <= d6) at(0, 1);
    else if (vc <= 0 && d1 >= 0 && d3 <= 0) at(d1 / (d1 - d3), 0);
    else if (vb <= 0 && d2 >= 0 && d6 <= 0) at(0, d2 / (d2 - d6));
    else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); qx = t[o + 3] + (t[o + 6] - t[o + 3]) * w; qy = t[o + 4] + (t[o + 7] - t[o + 4]) * w; qz = t[o + 5] + (t[o + 8] - t[o + 5]) * w; }
    else { const den = 1 / (va + vb + vc); at(vb * den, vc * den); }
  }
  return (px - qx) ** 2 + (py - qy) ** 2 + (pz - qz) ** 2;
}

/** Distances from `query` points to the nearest triangle of `soup`, via a uniform grid of triangle bounds. */
function pointToSurface(soup, query, cell) {
  const grid = new Map(); const key = (x, y, z) => (x * 73856093) ^ (y * 19349663) ^ (z * 83492791);
  for (let o = 0; o < soup.length; o += 9) {
    const mn = [0, 1, 2].map((c) => Math.floor(Math.min(soup[o + c], soup[o + 3 + c], soup[o + 6 + c]) / cell));
    const mx = [0, 1, 2].map((c) => Math.floor(Math.max(soup[o + c], soup[o + 3 + c], soup[o + 6 + c]) / cell));
    for (let x = mn[0]; x <= mx[0]; x++) for (let y = mn[1]; y <= mx[1]; y++) for (let z = mn[2]; z <= mx[2]; z++) {
      const k = key(x, y, z); let b = grid.get(k); if (!b) grid.set(k, (b = [])); b.push(o);
    }
  }
  const d = new Float64Array(query.length / 3); const seen = new Set();
  for (let q = 0; q < query.length; q += 3) {
    const px = query[q], py = query[q + 1], pz = query[q + 2];
    const cx = Math.floor(px / cell), cy = Math.floor(py / cell), cz = Math.floor(pz / cell);
    let best = Infinity;
    // Ring r covers every triangle within r*cell, so stop once best <= r*cell.
    for (let r = 1; r <= 128; r *= 2) {
      seen.clear();
      for (let x = cx - r; x <= cx + r; x++) for (let y = cy - r; y <= cy + r; y++) for (let z = cz - r; z <= cz + r; z++) {
        const b = grid.get(key(x, y, z)); if (!b) continue;
        for (const o of b) { if (seen.has(o)) continue; seen.add(o); const dd = pointTriDist2(px, py, pz, soup, o); if (dd < best) best = dd; }
      }
      if (Math.sqrt(best) <= r * cell) break;
    }
    d[q / 3] = Math.sqrt(best);
  }
  return d;
}

/**
 * Shape deviation between two documents (e.g. raw AI output vs optimized), as a
 * percentage of the reference bounding-box diagonal. Symmetric: max of A->B and B->A.
 * Points sampled on each surface are measured to the nearest triangle of the other
 * (point-to-surface), so this approximates the symmetric Hausdorff distance (maxPct).
 */
export function shapeDeviation(docA, docB, { samples = 60000 } = {}) {
  const sa = triangleSoup(docA), sb = triangleSoup(docB);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < sa.length; i++) { const c = i % 3; if (sa[i] < lo[c]) lo[c] = sa[i]; if (sa[i] > hi[c]) hi[c] = sa[i]; }
  const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1;
  const qa = samplePoints(sa, samples, 7), qb = samplePoints(sb, samples, 11);
  const cell = diag / 200;
  const ab = pointToSurface(sb, qa, cell), ba = pointToSurface(sa, qb, cell);
  const all = Float64Array.from([...ab, ...ba]).sort();
  const pct = (x) => +((x / diag) * 100).toFixed(3);
  const mean = all.reduce((s, x) => s + x, 0) / all.length;
  return { diagonal: +diag.toFixed(4), meanPct: pct(mean), p95Pct: pct(all[Math.floor(all.length * 0.95)]), maxPct: pct(all[all.length - 1]) };
}

/**
 * Parse "z:30,y:-45" into a unit quaternion [x,y,z,w]; steps apply left to right (glTF axes, Y up).
 * Image-to-3D models come out in the camera frame of the input picture (a three-quarter shot
 * comes out tilted), so fix "up" and "forward" here instead of in every engine.
 */
export function parseRotation(spec) {
  let q = [0, 0, 0, 1];
  for (const step of String(spec).split(',').filter(Boolean)) {
    const [axis, deg] = step.split(':'); const a = (+deg * Math.PI) / 360, s = Math.sin(a);
    const r = { x: [s, 0, 0, Math.cos(a)], y: [0, s, 0, Math.cos(a)], z: [0, 0, s, Math.cos(a)] }[axis.trim().toLowerCase()];
    if (!r || !Number.isFinite(+deg)) throw new Error(`bad --rotate step "${step}" (use x:deg,y:deg,z:deg)`);
    // q = r * q  (r applied after the steps so far)
    q = [r[3] * q[0] + r[0] * q[3] + r[1] * q[2] - r[2] * q[1], r[3] * q[1] - r[0] * q[2] + r[1] * q[3] + r[2] * q[0],
      r[3] * q[2] + r[0] * q[1] - r[1] * q[0] + r[2] * q[3], r[3] * q[3] - r[0] * q[0] - r[1] * q[1] - r[2] * q[2]];
  }
  return q;
}

/** Put every scene's root nodes under one node carrying `quat`. */
export function orientDocument(document, quat) {
  for (const scene of document.getRoot().listScenes()) {
    const kids = scene.listChildren(); const pivot = document.createNode('oriented').setRotation(quat);
    for (const k of kids) { scene.removeChild(k); pivot.addChild(k); }
    scene.addChild(pivot);
  }
  return document;
}
