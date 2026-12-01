#!/usr/bin/env node
// Web-ready glb: weld -> simplify (meshoptimizer) -> texture resize -> prune -> Draco.
// Usage:
//   node scripts/optimize-glb.mjs in.glb out.glb [--preset web-prop] [--max-tris 10000 | --ratio 0.5]
//        [--error 0.01] [--texture 1024] [--webp] [--no-draco] [--lods 1,0.5,0.25] [--report out.json]
//        [--permissive] [--max-deviation 1.0] [--no-deviation] [--rotate z:30,y:-45]
// Every run prints the shape deviation (raw vs output, % of bbox diagonal).
// Exit code 0 = written and within budget, 2 = written but over budget, 1 = error.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { MeshoptSimplifier } from 'meshoptimizer';
import { dedup, weld, simplify, prune, textureCompress, draco, resample, compactPrimitive } from '@gltf-transform/functions';
import { createIO, stats, checkBudget, PRESETS, parseArgs, fmtBytes, shapeDeviation, parseRotation, orientDocument } from './lib.mjs';

/**
 * Seam-crossing pass for raw AI output. Image-to-3D tools (TripoSR, Hunyuan3D, Hi3D...)
 * bake textures onto an auto-unwrapped atlas with thousands of UV islands; the default
 * simplifier locks every UV seam, so it stalls far above a mobile budget. meshoptimizer's
 * 'Permissive' flag lets collapses cross seams (UVs weighted so the texture stays put) and
 * 'Prune' drops tiny floating fragments that marching cubes leaves behind.
 */
function permissiveSimplify(doc, targetTris, error) {
  const prims = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).filter((p) => p.getMode() === 4 && p.getIndices());
  const total = prims.reduce((s, p) => s + p.getIndices().getCount() / 3, 0);
  for (const prim of prims) {
    const P = prim.getAttribute('POSITION'), UV = prim.getAttribute('TEXCOORD_0'), I = prim.getIndices();
    const n = P.getCount(), pos = new Float32Array(n * 3), e = [0, 0, 0];
    for (let i = 0; i < n; i++) { P.getElement(i, e); pos.set(e, i * 3); }
    const idx = Uint32Array.from(I.getArray());
    const target = Math.max(3, Math.floor(((idx.length / 3) * targetTris) / total) * 3);
    let out;
    if (UV) {
      const uv = new Float32Array(n * 2), t = [0, 0];
      for (let i = 0; i < n; i++) { UV.getElement(i, t); uv.set(t, i * 2); }
      [out] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, uv, 2, [0.5, 0.5], null, target, error, ['Permissive', 'Prune']);
    } else [out] = MeshoptSimplifier.simplify(idx, pos, 3, target, error, ['Permissive', 'Prune']);
    prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(out).setBuffer(I.getBuffer()));
    I.listParents().length <= 1 && I.dispose();
    compactPrimitive(prim);
  }
}


export async function optimize(input, output, opts = {}) {
  const io = await createIO();
  const inBytes = fs.statSync(input).size;
  const doc = await io.read(input);
  const quat = opts.rotate ? parseRotation(opts.rotate) : null;
  if (quat) orientDocument(doc, quat);
  const before = await stats(doc, inBytes);
  const budget = { ...(PRESETS[opts.preset] || {}), ...(opts.maxTris != null ? { maxTris: +opts.maxTris } : {}),
    ...(opts.maxBytes != null ? { maxBytes: +opts.maxBytes } : {}), ...(opts.texture != null ? { maxTexture: +opts.texture } : {}) };

  // 1. Target ratio: explicit --ratio, otherwise derived from the triangle budget.
  let ratio = opts.ratio != null ? +opts.ratio : 1;
  if (opts.ratio == null && budget.maxTris && before.triangles > budget.maxTris) ratio = (budget.maxTris / before.triangles) * 0.97;
  ratio = Math.min(1, Math.max(0.001, ratio));
  const error = opts.error != null ? +opts.error : 0.01; // relative to mesh extent; 0.01 = 1%

  await doc.transform(dedup(), weld());
  if (ratio < 1) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error, lockBorder: false }));
  // If the error cap stopped early and we are still over budget, retry looser (bounded).
  let s = await stats(doc, 0); let tries = 0, err = error, mode = 'seam-safe';
  while (budget.maxTris && s.triangles > budget.maxTris && tries < 4 && !opts.permissive) {
    err *= 2; tries++;
    const prevTris = s.triangles;
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: (budget.maxTris / s.triangles) * 0.97, error: err, lockBorder: false }));
    s = await stats(doc, 0);
    if (s.triangles > prevTris * 0.98) break; // stalled on UV seams: no point loosening further
  }
  // 1b. Still over budget (or --permissive): let collapses cross UV seams.
  const stalled = !budget.maxTris && ratio < 1 && s.triangles > before.triangles * ratio * 1.5; // ratio-only runs (LODs)
  if ((budget.maxTris && s.triangles > budget.maxTris) || stalled || (opts.permissive && ratio < 1)) {
    mode = 'permissive';
    const goal = budget.maxTris ? Math.min(budget.maxTris * 0.97, before.triangles * ratio) : before.triangles * ratio;
    permissiveSimplify(doc, goal, Math.max(err, 0.02));
    s = await stats(doc, 0);
  }

  // 2. Textures: resize to budget (keeps aspect, never upscales), optional WebP.
  const maxTex = budget.maxTexture || (opts.texture ? +opts.texture : null);
  if (maxTex) await doc.transform(textureCompress({ encoder: sharp, resize: [maxTex, maxTex], targetFormat: opts.webp ? 'webp' : undefined, quality: 85 }));

  await doc.transform(resample(), prune());
  // 3. Geometry compression (KHR_draco_mesh_compression). Loader needs DRACOLoader.
  if (!opts.noDraco) await doc.transform(draco({ method: 'edgebreaker', quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }));

  fs.mkdirSync(path.dirname(path.resolve(output)), { recursive: true });
  await io.write(output, doc);
  const after = await stats(await io.read(output), fs.statSync(output).size);
  const fails = checkBudget(after, budget);
  // Shape check: symmetric point-to-surface distance, raw vs written file (% of bbox diagonal).
  let deviation = null;
  if (!opts.noDeviation) {
    const ref = await io.read(input); if (quat) orientDocument(ref, quat); // compare in the same frame
    deviation = shapeDeviation(ref, await io.read(output), { samples: 30000 });
  }
  if (deviation && opts.maxDeviation != null && deviation.p95Pct > +opts.maxDeviation) fails.push(`shape p95 ${deviation.p95Pct}% > ${opts.maxDeviation}%`);
  return { input, output, ratio: +ratio.toFixed(4), error: err, mode, budget, before, after, deviation, fails, pass: fails.length === 0 };
}

function printRow(r) {
  const b = r.before, a = r.after;
  console.log(`${path.basename(r.input)} -> ${path.basename(r.output)}`);
  console.log(`  triangles ${b.triangles} -> ${a.triangles}  (${((a.triangles / b.triangles) * 100).toFixed(1)}%)`);
  console.log(`  file      ${fmtBytes(b.bytes)} -> ${fmtBytes(a.bytes)}  (${((a.bytes / b.bytes) * 100).toFixed(1)}%)`);
  console.log(`  texture   ${b.maxTexture}px -> ${a.maxTexture}px, draw calls ${a.drawCalls}, ext ${a.extensions.join(',') || '-'}`);
  if (r.deviation) console.log(`  shape     mean ${r.deviation.meanPct}% / p95 ${r.deviation.p95Pct}% / max ${r.deviation.maxPct}% of bbox diagonal (${r.mode})`);
  console.log(`  budget    ${r.pass ? 'PASS' : 'FAIL: ' + r.fails.join('; ')}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = parseArgs(process.argv.slice(2));
  const [input, output] = a._;
  if (!input || !output) { console.error('usage: optimize-glb.mjs in.glb out.glb [--preset web-prop] [--max-tris N|--ratio R] [--texture 1024] [--lods 1,0.5,0.25]'); process.exit(1); }
  const opts = { preset: a.preset, maxTris: a['max-tris'], maxBytes: a['max-bytes'], ratio: a.ratio, error: a.error, texture: a.texture, webp: !!a.webp, noDraco: !!a['no-draco'],
    permissive: !!a.permissive, rotate: a.rotate, maxDeviation: a['max-deviation'], noDeviation: !!a['no-deviation'] };
  try {
    const results = [];
    if (a.lods) {
      // LOD chain: each level is a ratio of the original triangle count, written as name_lodN.glb.
      const levels = String(a.lods).split(',').map(Number);
      const base = output.replace(/\.glb$/i, '');
      // LOD0 uses the full budget; each further level halves the texture cap (min 256 px).
      const baseTex = +(opts.texture || PRESETS[opts.preset]?.maxTexture || 2048);
      for (const [i, lv] of levels.entries()) {
        const tex = Math.max(256, Math.round(baseTex / 2 ** i));
        const lodOpts = { ...opts, ratio: lv, texture: tex, preset: i === 0 ? opts.preset : undefined, maxTris: i === 0 ? opts.maxTris : undefined };
        results.push(await optimize(input, `${base}_lod${i}.glb`, lodOpts));
      }
    } else results.push(await optimize(input, output, opts));
    results.forEach(printRow);
    if (a.report) fs.writeFileSync(a.report, JSON.stringify(results, null, 2));
    process.exit(results.every((r) => r.pass) ? 0 : 2);
  } catch (e) { console.error('error:', e.message); process.exit(1); }
}
