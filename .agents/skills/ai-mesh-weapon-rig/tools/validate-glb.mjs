#!/usr/bin/env node
// Check a viewmodel GLB: node tools/validate-glb.mjs out/prop.glb [--max-tris 20000] [--json]
// Exit 0 = pass, 1 = problems found, 2 = unreadable.
import { readFileSync } from 'node:fs';
import { parseGlb, inspectRig, validateRig } from '../src/glb.js';
const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--') && !/^\d+$/.test(a));
const mt = args.indexOf('--max-tris'); const maxTriangles = mt >= 0 ? +args[mt + 1] : 20000;
if (!file) { console.error('usage: validate-glb.mjs <file.glb> [--max-tris N] [--json]'); process.exit(2); }
let info;
try { info = inspectRig(parseGlb(readFileSync(file))); } catch (e) { console.error(`cannot read ${file}: ${e.message}`); process.exit(2); }
const problems = validateRig(info, { maxTriangles });
if (args.includes('--json')) console.log(JSON.stringify({ file, ...info, problems, pass: !problems.length }, null, 1));
else {
  console.log(`${file}: ${info.triangles} triangles, ${info.vertices} vertices, joints ${info.joints.join(', ')}`);
  console.log(`clips: ${info.clips.map((c) => `${c.name} ${c.seconds}s`).join(', ')}`);
  console.log(`sockets: ${Object.keys(info.sockets).join(', ')}`);
  console.log(problems.length ? `FAIL\n- ${problems.join('\n- ')}` : 'PASS');
}
process.exit(problems.length ? 1 : 0);
