#!/usr/bin/env node
// Self-check a glb against a budget. Usage: node scripts/inspect-glb.mjs file.glb [--preset web-prop] [--max-tris N] [--max-bytes N] [--json]
//   [--ref raw.glb [--rotate z:30,y:-45] [--max-deviation 1.0]]  shape deviation vs the raw file (% of bbox diagonal)
// Exit 0 = pass, 2 = over budget, 1 = cannot read.
import fs from 'node:fs';
import { createIO, stats, checkBudget, PRESETS, parseArgs, fmtBytes, shapeDeviation, parseRotation, orientDocument } from './lib.mjs';

const a = parseArgs(process.argv.slice(2));
const file = a._[0];
if (!file) { console.error('usage: inspect-glb.mjs file.glb [--preset web-prop]'); process.exit(1); }
try {
  const io = await createIO();
  const doc = await io.read(file);
  const s = await stats(doc, fs.statSync(file).size);
  const budget = { ...(PRESETS[a.preset] || {}) };
  for (const [k, key] of [['max-tris', 'maxTris'], ['max-bytes', 'maxBytes'], ['max-texture', 'maxTexture']]) if (a[k] != null) budget[key] = +a[k];
  const fails = checkBudget(s, budget);
  let deviation = null;
  if (a.ref) {
    const ref = await io.read(a.ref); if (a.rotate) orientDocument(ref, parseRotation(a.rotate));
    deviation = shapeDeviation(ref, doc);
    if (a['max-deviation'] != null && deviation.p95Pct > +a['max-deviation']) fails.push(`shape p95 ${deviation.p95Pct}% > ${a['max-deviation']}%`);
  }
  if (a.json) console.log(JSON.stringify({ file, ...s, budget, deviation, fails }, null, 2));
  else {
    console.log(`${file}\n  ${fmtBytes(s.bytes)} | ${s.triangles} tris | ${s.vertices} verts | ${s.drawCalls} draw calls | ${s.materials} materials`);
    console.log(`  textures: ${s.textures.map((t) => `${t.width}x${t.height} ${t.mimeType} ${fmtBytes(t.bytes)}`).join(', ') || 'none'}`);
    console.log(`  bounds: ${s.boundsSize.join(' x ')} | ext: ${s.extensions.join(', ') || '-'}`);
    if (deviation) console.log(`  shape vs ${a.ref}: mean ${deviation.meanPct}% / p95 ${deviation.p95Pct}% / max ${deviation.maxPct}% of bbox diagonal`);
    console.log(`  ${fails.length ? 'FAIL: ' + fails.join('; ') : 'PASS'}`);
  }
  process.exit(fails.length ? 2 : 0);
} catch (e) { console.error('error:', e.message); process.exit(1); }
