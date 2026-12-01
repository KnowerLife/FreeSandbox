// Blender tests (TAP): build the example rig, check it, and run the AI route on a stand-in "generated" mesh.
// BLENDER=/path/to/blender node test/blender.test.mjs   (default: blender on PATH)
import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync, copyFileSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { parseGlb, inspectRig, validateRig } from '../src/glb.js';

const root = path.resolve(import.meta.dirname, '..');
const BLENDER = process.env.BLENDER || 'blender';
let n = 0, failed = 0;
const check = (name, fn) => {
  n++;
  try { const extra = fn(); console.log(`ok ${n} - ${name}${extra ? ` (${extra})` : ''}`); }
  catch (e) { failed++; console.log(`not ok ${n} - ${name}: ${String(e.message).split('\n')[0]}`); }
};
const assert = (c, m) => { if (!c) throw new Error(m); };
const blender = (...a) => spawnSync(BLENDER, ['-b', '--factory-startup', '-P', ...a], { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 });
const rig = (out, extra = []) => blender('blender/rig_prop.py', '--', '--spec', 'example/rivet-launcher.parts.json', '--out', `${out}/rig.glb`, '--report', `${out}/report.json`, '--renders', `${out}/renders`, ...extra);
const load = (f) => inspectRig(parseGlb(readFileSync(path.join(root, f))));

const v = spawnSync(BLENDER, ['--version'], { encoding: 'utf8' });
if (v.status !== 0) { console.log('1..0 # SKIP Blender not found (set BLENDER=/path/to/blender)'); process.exit(0); }
rmSync(path.join(root, 'out/test'), { recursive: true, force: true });

check('Blender runs headless', () => v.stdout.split('\n')[0]);

let rep;
check('procedural route builds the example rig', () => {
  const r = rig('out/test/procedural');
  assert(r.status === 0, `exit ${r.status}: ${(r.stderr || r.stdout).slice(-300)}`);
  rep = JSON.parse(readFileSync(path.join(root, 'out/test/procedural/report.json'), 'utf8'));
  return `${rep.glb_bytes} bytes`;
});
check('six closed parts, no open or non-manifold edges', () => {
  assert(Object.keys(rep.parts).length === 6, 'part count');
  for (const [k, p] of Object.entries(rep.parts)) assert(p.open_edges_after_cap === 0 && p.non_manifold_edges === 0, `${k} has open edges`);
});
check('mechanism: cartridge drops clear of the body, cover travels, muzzle at the front', () => {
  const m = rep.mechanism;
  assert(m.mag_clears_body && m.slide_travel_ok && m.muzzle_is_front, JSON.stringify(m));
  return `drop ${m.mag_drop_m} m, slide ${m.slide_travel_m} m`;
});
let built;
check('GLB passes the viewmodel validator', () => { built = load('out/test/procedural/rig.glb'); const p = validateRig(built); assert(!p.length, p.join('; ')); return `${built.triangles} triangles`; });
check('rebuild matches the shipped example/rivet-launcher.glb', () => {
  const ex = load('example/rivet-launcher.glb');
  assert(JSON.stringify(ex.joints) === JSON.stringify(built.joints), 'joints differ');
  assert(ex.triangles === built.triangles, 'triangle count differs');
  assert(JSON.stringify(ex.clips.map((c) => [c.name, c.seconds])) === JSON.stringify(built.clips.map((c) => [c.name, c.seconds])), 'clips differ');
  for (const [s, p] of Object.entries(ex.sockets)) assert(p.every((x, i) => Math.abs(x - built.sockets[s][i]) < 1e-3), `${s} moved`);
});
check('pose renders written to shots/', () => {
  mkdirSync(path.join(root, 'shots'), { recursive: true });
  for (const t of ['rest', 'fire', 'reload', 'inspect']) {
    const f = path.join(root, `out/test/procedural/renders/${t}.png`); assert(existsSync(f), `${t}.png missing`);
    copyFileSync(f, path.join(root, `shots/rig-${t}.png`));
  }
});

// AI route without a generator: one remeshed shell, colours only in a baked texture, tilted, saved as OBJ
check('stand-in generated mesh: one shell, baked texture, tilted OBJ', () => {
  const r = blender('test/make_fake_ai_mesh.py', '--', 'example/rivet-launcher.parts.json', 'out/test/fake-ai');
  assert(r.status === 0 && existsSync(path.join(root, 'out/test/fake-ai/mesh.obj')), `exit ${r.status}: ${(r.stderr || r.stdout).slice(-300)}`);
  return (r.stdout.match(/\[fake-ai\] faces (\d+)/) || [])[0];
});
let ai;
check('AI route splits it by colour into the six parts', () => {
  const r = rig('out/test/ai', ['--obj', 'out/test/fake-ai/mesh.obj', '--texture', 'out/test/fake-ai/texture.png']);
  assert(r.status === 0, `exit ${r.status}: ${(r.stderr || r.stdout).slice(-300)}`);
  ai = JSON.parse(readFileSync(path.join(root, 'out/test/ai/report.json'), 'utf8'));
  const isl = ai.steps.find((s) => s.step === 'loose parts in the input mesh');
  assert(isl.islands === 1, 'input should be one shell');
  const after = ai.steps.find((s) => s.step === 'after hints and fragment merge');
  for (const [k, f] of Object.entries(after.fragments)) assert(f === 1, `${k} has ${f} fragments`);
  return Object.entries(after.faces_per_part).map(([k, c]) => `${k} ${c}`).join(', ');
});
check('AI route: orientation found, mechanism passes, GLB validates', () => {
  const m = ai.mechanism; assert(m.mag_clears_body && m.slide_travel_ok && m.muzzle_is_front, JSON.stringify(m));
  const p = validateRig(load('out/test/ai/rig.glb')); assert(!p.length, p.join('; '));
});
check('AI route: every cut opens a hole that is only capped flat (no interior is modelled)', () => {
  for (const [k, p] of Object.entries(ai.parts)) assert(p.open_edges_before_cap > 0, `${k}: a cut part should start with open edges`);
  const before = Object.values(ai.parts).reduce((s, p) => s + p.open_edges_before_cap, 0);
  const after = Object.values(ai.parts).reduce((s, p) => s + p.open_edges_after_cap, 0);
  const nm = Object.values(ai.parts).reduce((s, p) => s + p.non_manifold_edges, 0);
  return `${before} open edges before capping, ${after} after, ${nm} non-manifold`;
});

console.log(`1..${n}`);
console.log(`\n${n - failed}/${n} Blender checks passed`);
if (failed) process.exitCode = 1;
