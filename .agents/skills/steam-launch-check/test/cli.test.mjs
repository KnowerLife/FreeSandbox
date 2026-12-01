// End-to-end: run the CLI on the fictional example, check exit codes and outputs, render the
// HTML report in headless Chrome for the page screenshot. node test/cli.test.mjs (TAP lines).
// CHROME_PATH overrides /usr/bin/google-chrome. No network: reviews come from the fixture.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..'), out = path.join(root, 'out', 'cli');
let n = 0, failed = 0;
function check(name, fn) {
  try { const extra = fn(); n++; console.log(`ok ${n} - ${extra ? `${name} (${extra})` : name}`); }
  catch (e) { n++; failed++; console.log(`not ok ${n} - ${name}: ${String(e.message).split('\n')[0]}`); }
}
const run = (...a) => spawnSync('node', ['tools/launch-check.mjs', ...a], { cwd: root, encoding: 'utf8' });
fs.rmSync(out, { recursive: true, force: true });

check('plan: on time exits 0 and lists all 9 milestones with Steam links', () => {
  const r = run('plan', 'example/launch.json'); assert.equal(r.status, 0, r.stderr);
  assert.equal((r.stdout.match(/^\| 20/gm) || []).length, 9); assert.match(r.stdout, /partner\.steamgames\.com\/doc\/store\/coming_soon/);
});
check('plan: too late exits 1 and gives the earliest launch', () => {
  const r = run('plan', 'example/launch.json', '--today', '2027-02-20'); assert.equal(r.status, 1);
  assert.match(r.stdout, /earliest launch .* 2027-03-17/); return 'earliest 2027-03-17';
});
check('plan in Chinese', () => { const r = run('plan', 'example/launch.json', '--lang', 'zh'); assert.match(r.stdout, /“即将推出”页面上线/); assert.match(r.stdout, /7 个工作日/); });
check('refund: high risk exits 1 with advice', () => {
  const r = run('refund', 'example/playtest.csv'); assert.equal(r.status, 1); assert.equal(JSON.parse(r.stdout).level, 'high');
});
check('disclosure: the example PASSES, the vague one FAILS with reasons', () => {
  const a = run('disclosure', 'example/disclosure.json'), b = run('disclosure', 'example/disclosure-vague.json');
  assert.equal(a.status, 0); assert.match(a.stdout, /^PASS/); assert.equal(b.status, 1); assert.match(b.stdout, /^FAIL/);
  assert.equal((b.stdout.match(/^- item/gm) || []).length, 3);
});
check('retro: JSON with metrics and the refund-window cause', () => {
  const r = JSON.parse(run('retro', 'example/steamworks-export.csv').stdout); assert.equal(r.metrics.refundRate, 0.252); assert.equal(r.causes[0].id, 'refund-window');
});
check('reviews: fixture triage by version', () => {
  const r = JSON.parse(run('reviews', 'example/reviews.fixture.json', '--versions', 'example/versions.json').stdout);
  assert.deepEqual(Object.keys(r.byVersion), ['1.0', '1.1 free DLC']);
});
check('report: writes en and zh markdown and one HTML page', () => {
  const r = run('report', 'example', '--out', out); assert.equal(r.status, 0, r.stdout + r.stderr);
  for (const f of ['report.en.md', 'report.zh.md', 'report.html']) assert.ok(fs.statSync(path.join(out, f)).size > 1500, f);
});
check('example data is marked fictional (our own demo game, no real sales data)', () => {
  const files = ['launch.json', 'playtest.csv', 'steamworks-export.csv', 'reviews.fixture.json'];
  for (const f of files) assert.match(fs.readFileSync(path.join(root, 'example', f), 'utf8'), /fictional/i, f);
  assert.match(fs.readFileSync(path.join(out, 'report.en.md'), 'utf8'), /All numbers are fictional/);
});
check('report renders in headless Chrome (page screenshot)', () => {
  fs.mkdirSync(path.join(root, 'shots'), { recursive: true });
  const shot = path.join(root, 'shots', 'report.png');
  const r = spawnSync(process.env.CHROME_PATH || '/usr/bin/google-chrome', ['--headless', '--no-sandbox', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=1100,1500', `--screenshot=${shot}`, `file://${path.join(out, 'report.html')}`], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr.slice(-300)); assert.ok(fs.statSync(shot).size > 50000);
});
console.log(`\n${n - failed}/${n} CLI checks passed`);
if (failed) process.exitCode = 1;
