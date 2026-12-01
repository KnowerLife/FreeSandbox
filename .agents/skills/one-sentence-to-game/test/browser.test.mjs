// Runs tools/check-game.mjs against the fixtures in headless Chrome: node test/browser.test.mjs (npm ci first)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import os from 'node:os';

const root = path.resolve(import.meta.dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'check-game-'));   // reports stay out of the skill folder

const run = (fixture, ...extra) => {
  const out = path.join(tmp, `report-${fixture}${extra.includes('--mobile') ? '-mobile' : ''}`);
  const r = spawnSync(process.execPath, [path.join(root, 'tools/check-game.mjs'), path.join(root, 'fixtures', fixture), '--out', out, ...extra], { encoding: 'utf8', timeout: 90000 });
  const report = fs.existsSync(path.join(out, 'report.json')) ? JSON.parse(fs.readFileSync(path.join(out, 'report.json'), 'utf8')) : null;
  return { code: r.status, stdout: r.stdout + r.stderr, report, out };
};

let n = 0, failed = 0;
async function tap(name, fn) {
  n++;
  try { const extra = await fn(); console.log(`ok ${n} - ${name}${extra ? ` (${extra})` : ''}`); }
  catch (e) { failed++; console.log(`not ok ${n} - ${name}: ${String(e.message).split('\n')[0]}`); }
}
await tap('good fixture: PASS (exit 0) with four screenshots and a JSON report', async () => {
  const r = run('good'); assert.equal(r.code, 0, r.stdout); assert.equal(r.report.verdict, 'PASS');
  for (const f of r.report.screenshots) assert.ok(fs.statSync(path.resolve(f)).size > 2000, f);
  fs.copyFileSync(path.join(r.out, '4-after-keys.png'), path.join(root, 'shots', 'check-good.png'));
  return `input changed ${(r.report.diffs.input * 100).toFixed(1)}% vs idle ${(r.report.diffs.idle * 100).toFixed(1)}%`;
});
await tap('good fixture on a phone viewport: PASS', async () => {
  const r = run('good', '--mobile'); assert.equal(r.code, 0, r.stdout); assert.equal(r.report.viewport, 'mobile 390x844');
});
await tap('broken fixture: FAIL on the missing asset and the script error', async () => {
  const r = run('broken'); assert.equal(r.code, 1, r.stdout);
  assert.ok(r.report.problems.some((p) => /404/.test(p) && /ship\.png/.test(p)), r.report.problems.join());
  assert.ok(r.report.problems.some((p) => /updateHud/.test(p)), 'pageerror names the missing function');
  return r.report.reasons[0];
});
await tap('frozen fixture: FAIL because nothing reacts to input (and no false error for the favicon)', async () => {
  const r = run('frozen'); assert.equal(r.code, 1, r.stdout);
  assert.deepEqual(r.report.reasons.map((x) => x.split(' (')[0]), ['no visible response to input']);
  assert.ok(r.report.warnings.some((w) => /favicon/.test(w)));
});
await tap('--no-input-check lets a static page pass if it has no errors', async () => {
  const r = run('frozen', '--no-input-check'); assert.equal(r.code, 0, r.stdout);
});
await tap('an unreachable URL exits 2 (could not run) instead of pretending', async () => {
  const r = spawnSync(process.execPath, [path.join(root, 'tools/check-game.mjs'), 'http://127.0.0.1:9/', '--out', path.join(tmp, 'report-none')], { encoding: 'utf8', timeout: 60000 });
  assert.equal(r.status, 2, r.stdout + r.stderr);
});
console.log(`\n${n - failed}/${n} browser checks passed`);
if (failed) process.exitCode = 1;
