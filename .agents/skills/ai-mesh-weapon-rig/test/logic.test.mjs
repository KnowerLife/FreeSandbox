// Node tests for the spec linter, the GLB reader and the shipped example rig. No Blender needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { lintSpec, nearestPart, colourDistance, promptColours, CONFUSABLE } from '../src/spec.js';
import { parseGlb, inspectRig, validateRig, trs, mul } from '../src/glb.js';

const root = path.resolve(import.meta.dirname, '..');
const spec = JSON.parse(readFileSync(path.join(root, 'example/rivet-launcher.parts.json'), 'utf8'));
const clone = () => JSON.parse(JSON.stringify(spec));
const glb = parseGlb(readFileSync(path.join(root, 'example/rivet-launcher.glb')));
const info = inspectRig(glb);
const report = JSON.parse(readFileSync(path.join(root, 'example/rivet-launcher.report.json'), 'utf8'));

test('example spec passes both routes; the two greys are flagged as close and covered by the hint', () => {
  for (const mode of ['ai', 'procedural']) assert.deepEqual(lintSpec(spec, { mode }).errors, []);
  const { confusable } = lintSpec(spec);
  assert.deepEqual(confusable.map((c) => c.pair), [['nozzle', 'cover']]);
  assert.ok(confusable[0].distance < CONFUSABLE);
});

test('linter catches a missing hint, real-gun names, non-fictional props, bad bones, orient and travel', () => {
  const noHint = clone(); noHint.hints = [];
  assert.match(lintSpec(noHint).errors.join('\n'), /nozzle and cover have colours too close/);
  const real = clone(); real.prop = 'Glock-style sidearm';
  assert.match(lintSpec(real).errors.join('\n'), /real firearm/);
  const part = clone(); part.parts.m16_mag = part.parts.mag; delete part.parts.mag;
  assert.match(lintSpec(part).errors.join('\n'), /m16/i);
  const notFic = clone(); delete notFic.fictional;
  assert.match(lintSpec(notFic).errors.join('\n'), /fictional/);
  const bone = clone(); bone.parts.trigger.bone = 'finger';
  assert.match(lintSpec(bone).errors.join('\n'), /trigger: bone must be one of/);
  const orient = clone(); orient.orient.forward = ['grip', 'barrel'];
  assert.match(lintSpec(orient).errors.join('\n'), /orient.forward/);
  const travel = clone(); travel.travel.trigger_deg = 90;
  assert.match(lintSpec(travel).errors.join('\n'), /trigger_deg/);
  const noBuild = clone(); delete noBuild.parts.grip.build;
  assert.match(lintSpec(noBuild, { mode: 'procedural' }).errors.join('\n'), /grip: the procedural route needs a build primitive/);
  assert.deepEqual(lintSpec(noBuild, { mode: 'ai' }).errors, []);
});

test('grey parts used for orientation give a warning, not an error', () => {
  const { warnings } = lintSpec(spec);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /orient.up uses "cover", a grey/);
});

test('shaded and lit versions of each coloured part still map to that part', () => {
  for (const k of ['body', 'grip', 'trigger', 'mag']) {
    const c = spec.parts[k].color;
    for (const f of [0.55, 0.8, 1.1]) assert.equal(nearestPart(spec, c.map((x) => Math.min(255, Math.round(x * f)))), k, `${k} x${f}`);
  }
  assert.equal(colourDistance([10, 20, 30], [10, 20, 30]), 0);
});

test('prompt colours list every part as hex', () => {
  assert.equal(promptColours(spec), 'body #eb6e1e, grip #1ea08c, nozzle #c3c6ca, cover #8c8e92, trigger #f5c828, mag #2878d2');
});

test('GLB reader rejects other files and composes node transforms', () => {
  assert.throws(() => parseGlb(readFileSync(path.join(root, 'package.json'))), /not a GLB/);
  const s = Math.SQRT1_2;   // 90 degrees about X: +Y goes to +Z
  const m = mul(trs({ translation: [1, 0, 0] }), trs({ rotation: [s, 0, 0, s] }));
  const p = [0, 1, 0].map((_, r) => m[r] * 0 + m[4 + r] * 1 + m[8 + r] * 0 + m[12 + r]);
  assert.deepEqual(p.map((x) => +x.toFixed(6) + 0), [1, 0, 1]);
});

test('example rig: four deform bones, rigid skin, three clips, four sockets, muzzle in front', () => {
  assert.deepEqual(validateRig(info), []);
  for (const b of ['root', 'slide', 'trigger', 'mag']) assert.ok(info.verticesPerJoint[b] > 0, b);
  assert.equal(info.multiInfluence, 0);
  assert.deepEqual(info.clips.map((c) => [c.name, c.seconds]), [['fire', 0.3], ['reload', 1.533], ['inspect', 2]]);
  assert.ok(info.sockets.socket_muzzle[2] < -0.15, 'muzzle at the front (-Z)');
  assert.ok(info.triangles < 2000, `${info.triangles} triangles`);
});

test('validator flags broken rigs', () => {
  const bad = JSON.parse(JSON.stringify(info));
  bad.clips = bad.clips.filter((c) => c.name !== 'reload');
  bad.multiInfluence = 12; bad.joints = bad.joints.filter((j) => j !== 'mag');
  bad.sockets.socket_eject = [0, 0, -0.5];
  const p = validateRig(bad, { maxTriangles: 100 }).join('\n');
  for (const re of [/missing bone mag/, /missing clip reload/, /12 vertices have more than one/, /over the viewmodel budget/, /socket_muzzle is not the front-most/]) assert.match(p, re);
});

test('example build report: six closed parts, mechanism passes', () => {
  const islands = report.steps.find((s) => s.step === 'loose parts in the input mesh');
  assert.equal(islands.islands, 6);
  for (const [k, p] of Object.entries(report.parts)) { assert.equal(p.open_edges_after_cap, 0, k); assert.equal(p.non_manifold_edges, 0, k); }
  assert.deepEqual(Object.entries(report.mechanism).filter(([, v]) => v === false), []);
  assert.ok(report.mechanism.mag_drop_m > 0.1);
});

test('CLIs: exit codes 0 / 1 / 2', () => {
  const run = (...a) => spawnSync(process.execPath, a, { cwd: root, encoding: 'utf8' });
  assert.equal(run('tools/validate-glb.mjs', 'example/rivet-launcher.glb').status, 0);
  assert.equal(run('tools/validate-glb.mjs', 'example/rivet-launcher.glb', '--max-tris', '100').status, 1);
  assert.equal(run('tools/validate-glb.mjs', 'package.json').status, 2);
  const ok = run('tools/check-spec.mjs', 'example/rivet-launcher.parts.json');
  assert.equal(ok.status, 0); assert.match(ok.stdout, /prompt colours: body #eb6e1e/);
  const dir = mkdtempSync(path.join(tmpdir(), 'rig-')); const bad = clone(); bad.hints = [];
  writeFileSync(path.join(dir, 'bad.json'), JSON.stringify(bad));
  const r = run('tools/check-spec.mjs', path.join(dir, 'bad.json'));
  assert.equal(r.status, 1); assert.match(r.stdout, /error: nozzle and cover/);
});
