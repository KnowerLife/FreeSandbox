// node --test test/   (run `node scripts/fetch-sample.mjs` once first; needs network for that step only)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { Document } from '@gltf-transform/core';
import { optimize } from '../scripts/optimize-glb.mjs';
import { createIO, stats, checkBudget, PRESETS, shapeDeviation, parseRotation, orientDocument } from '../scripts/lib.mjs';

const root = path.resolve(import.meta.dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mv3d-'));
const sample = path.join(root, 'samples/WaterBottle.glb');
const lantern = path.join(root, 'samples/Lantern.glb');
// Real image-to-3D output (TripoSR, 277,732 tris, 2048 px baked atlas). Not shipped in the ZIP (14 MB):
// drop any raw AI glb at samples/ai-raw.glb (or set AI_GLB) to run the real-output tests on it.
const aiRaw = process.env.AI_GLB || path.join(root, 'samples/ai-raw.glb');
const hasAi = fs.existsSync(aiRaw);
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

// A dense, noisy sphere stands in for a raw image-to-3D output (those are often 100k+ triangles).
async function denseMesh(file, seg = 300) {
  const doc = new Document(); const buf = doc.createBuffer();
  const pos = [], nrm = [], uv = [], idx = [];
  for (let y = 0; y <= seg; y++) for (let x = 0; x <= seg; x++) {
    const u = x / seg, v = y / seg, th = u * Math.PI * 2, ph = v * Math.PI;
    const r = 1 + 0.03 * Math.sin(th * 7) * Math.sin(ph * 5);
    const p = [r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th)];
    pos.push(...p); const l = Math.hypot(...p) || 1; nrm.push(p[0] / l, p[1] / l, p[2] / l); uv.push(u, v);
  }
  for (let y = 0; y < seg; y++) for (let x = 0; x < seg; x++) {
    const a = y * (seg + 1) + x, b = a + seg + 1; idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(pos)).setBuffer(buf))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(nrm)).setBuffer(buf))
    .setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(new Float32Array(uv)).setBuffer(buf))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(idx)).setBuffer(buf))
    .setMaterial(doc.createMaterial('clay'));
  doc.createScene().addChild(doc.createNode('blob').setMesh(doc.createMesh('blob').addPrimitive(prim)));
  const io = await createIO(); await io.write(file, doc); return file;
}

test('sample assets are present (CC0 Khronos samples)', () => {
  assert.ok(fs.existsSync(sample), 'run: node scripts/fetch-sample.mjs');
  assert.ok(fs.existsSync(lantern));
});

test('WaterBottle -> web-prop: within budget, Draco on, textures 1024, size cut > 90%', async () => {
  const r = await optimize(sample, path.join(tmp, 'wb.glb'), { preset: 'web-prop' });
  assert.equal(r.pass, true, r.fails.join(';'));
  assert.ok(r.after.extensions.includes('KHR_draco_mesh_compression'));
  assert.equal(r.after.maxTexture, 1024);
  assert.ok(r.after.bytes < r.before.bytes * 0.1, `${r.after.bytes} vs ${r.before.bytes}`);
  assert.equal(r.after.textures.length, r.before.textures.length, 'no texture lost');
});

test('WaterBottle -> mobile-prop: triangles cut to <= 3000, bounds kept within 2%', async () => {
  const r = await optimize(sample, path.join(tmp, 'wbm.glb'), { preset: 'mobile-prop' });
  assert.equal(r.pass, true, r.fails.join(';'));
  assert.ok(r.after.triangles <= 3000 && r.after.triangles > 1500, String(r.after.triangles));
  r.before.boundsSize.forEach((v, i) => assert.ok(Math.abs(r.after.boundsSize[i] - v) / v < 0.02, `axis ${i}`));
});

test('dense 180k-tri mesh -> 10k budget, silhouette kept within 3%', async () => {
  const f = await denseMesh(path.join(tmp, 'dense.glb'));
  const r = await optimize(f, path.join(tmp, 'dense.out.glb'), { maxTris: 10000 });
  assert.ok(r.before.triangles >= 180000, String(r.before.triangles));
  assert.ok(r.after.triangles <= 10000, String(r.after.triangles));
  assert.ok(r.after.triangles >= 5000, 'did not over-simplify: ' + r.after.triangles);
  r.before.boundsSize.forEach((v, i) => assert.ok(Math.abs(r.after.boundsSize[i] - v) / v < 0.03));
  assert.ok(r.after.bytes < r.before.bytes * 0.1);
});

test('WebP option converts every texture and still loads', async () => {
  const r = await optimize(sample, path.join(tmp, 'wbw.glb'), { preset: 'mobile-prop', webp: true });
  assert.ok(r.after.extensions.includes('EXT_texture_webp'));
  assert.ok(r.after.textures.every((t) => t.mimeType === 'image/webp'));
  assert.ok(r.after.textures.every((t) => t.width <= 512));
});

test('--no-draco leaves geometry uncompressed (for loaders without DRACOLoader)', async () => {
  const r = await optimize(sample, path.join(tmp, 'nd.glb'), { preset: 'web-prop', noDraco: true });
  assert.ok(!r.after.extensions.includes('KHR_draco_mesh_compression'));
});

test('CLI LOD chain: 3 files, falling triangles and size, exit 0', () => {
  const out = path.join(tmp, 'lan.glb');
  execFileSync('node', [path.join(root, 'scripts/optimize-glb.mjs'), lantern, out, '--lods', '1,0.5,0.2', '--preset', 'web-prop', '--report', path.join(tmp, 'lan.json')]);
  const rep = JSON.parse(fs.readFileSync(path.join(tmp, 'lan.json')));
  assert.equal(rep.length, 3);
  for (let i = 1; i < 3; i++) {
    assert.ok(rep[i].after.triangles < rep[i - 1].after.triangles);
    assert.ok(rep[i].after.bytes < rep[i - 1].after.bytes);
    assert.ok(rep[i].after.maxTexture < rep[i - 1].after.maxTexture);
  }
});

test('inspect CLI: exit 2 when over budget, 0 when within', () => {
  const s = path.join(root, 'scripts/inspect-glb.mjs');
  assert.equal(spawnSync('node', [s, sample, '--preset', 'mobile-prop']).status, 2); // raw 9 MB / 2048 px fails
  const ok = path.join(tmp, 'wbm.glb');
  assert.equal(spawnSync('node', [s, ok, '--preset', 'mobile-prop']).status, 0);
});

test('checkBudget flags each limit and empty meshes', () => {
  const s = { bytes: 5e6, triangles: 0, drawCalls: 20, materials: 9, maxTexture: 4096, boundsSize: [1, 1, 1] };
  const f = checkBudget(s, PRESETS['web-prop']);
  for (const word of ['file', 'texture', 'draw calls', 'materials', 'no triangles']) assert.ok(f.some((x) => x.includes(word)), word);
});

test('optimized output round-trips through a fresh reader', async () => {
  const io = await createIO();
  const doc = await io.read(path.join(tmp, 'wb.glb'));
  const s = await stats(doc, 1);
  assert.ok(s.triangles > 0 && s.materials === 1);
});

test('real AI output -> mobile-prop: seam-safe pass stalls, permissive pass reaches budget, shape kept', { skip: !hasAi && 'no samples/ai-raw.glb' }, async () => {
  const r = await optimize(aiRaw, path.join(tmp, 'ai.mobile.glb'), { preset: 'mobile-prop', rotate: 'z:30,y:-45' });
  assert.ok(r.before.triangles >= 100000, 'raw is heavy: ' + r.before.triangles);
  assert.equal(r.mode, 'permissive', 'UV-seam lock should have stalled the default pass');
  assert.equal(r.pass, true, r.fails.join(';'));
  assert.ok(r.after.triangles <= 3000 && r.after.triangles > 2000, String(r.after.triangles));
  assert.ok(r.after.bytes < r.before.bytes * 0.05, `${r.after.bytes} vs ${r.before.bytes}`);
  assert.ok(r.deviation.p95Pct < 1 && r.deviation.meanPct < 0.5, JSON.stringify(r.deviation));
  assert.ok(r.after.boundsSize[2] > r.after.boundsSize[0], 'after --rotate the hull length runs along +Z');
});

test('real AI output -> web-hero keeps the 2048 atlas and is near-lossless in shape', { skip: !hasAi && 'no samples/ai-raw.glb' }, async () => {
  const r = await optimize(aiRaw, path.join(tmp, 'ai.hero.glb'), { preset: 'web-hero' });
  assert.equal(r.pass, true, r.fails.join(';'));
  assert.equal(r.after.maxTexture, 2048);
  assert.ok(r.deviation.p95Pct < 0.2, JSON.stringify(r.deviation));
});

test('real AI output: LOD chain 1,0.05,0.01 keeps falling (seam stall caught on ratio-only levels)', { skip: !hasAi && 'no samples/ai-raw.glb' }, () => {
  execFileSync('node', [path.join(root, 'scripts/optimize-glb.mjs'), aiRaw, path.join(tmp, 'ail.glb'), '--lods', '1,0.05,0.01', '--preset', 'web-hero', '--report', path.join(tmp, 'ail.json')]);
  const rep = JSON.parse(fs.readFileSync(path.join(tmp, 'ail.json')));
  const tris = rep.map((r) => r.after.triangles);
  assert.ok(tris[0] <= 50000 && tris[1] < 16000 && tris[2] < 3500, tris.join(' / '));
  assert.ok(rep.every((r) => r.deviation.p95Pct < 1), rep.map((r) => r.deviation.p95Pct).join(' / '));
});

test('shapeDeviation: 0 for the same file, grows when the mesh is moved', async () => {
  const io = await createIO();
  const a = await io.read(sample), b = await io.read(sample);
  assert.equal(shapeDeviation(a, b, { samples: 4000 }).maxPct, 0);
  const d = await io.read(sample); for (const n of d.getRoot().listScenes()[0].listChildren()) n.setTranslation([0.03, 0, 0]); // ~10% of a 0.3 m diagonal
  const dev = shapeDeviation(a, d, { samples: 4000 }); assert.ok(dev.meanPct > 3 && dev.maxPct < 15, JSON.stringify(dev));
});

test('--rotate: z:90 turns +X into +Y (bounds swap), and --max-deviation can fail a run', async () => {
  const q = parseRotation('z:90'); assert.ok(Math.abs(q[2] - Math.SQRT1_2) < 1e-9 && Math.abs(q[3] - Math.SQRT1_2) < 1e-9);
  const f = await denseMesh(path.join(tmp, 'rot.glb'), 60);
  const io = await createIO(); const doc = await io.read(f);
  for (const node of doc.getRoot().listNodes()) if (node.getMesh()) node.setScale([2, 1, 1]); // 4 x 2 x 2
  orientDocument(doc, q); const s = await stats(doc, 0);
  assert.ok(Math.abs(s.boundsSize[1] - 2 * s.boundsSize[0]) < 0.05, String(s.boundsSize));
  const r = await optimize(sample, path.join(tmp, 'strict.glb'), { maxTris: 300, maxDeviation: 0.01 });
  assert.equal(r.pass, false); assert.ok(r.fails.some((x) => x.startsWith('shape p95')), r.fails.join(';'));
});
