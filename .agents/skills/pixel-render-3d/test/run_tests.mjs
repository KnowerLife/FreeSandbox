// pixel-render-3d self-test (GameSkill, MIT). PASS/FAIL lines, exit 0 when all pass.
// usage: node test/run_tests.mjs [--shot OUT.png]   (Node 22+, Chrome or Chromium; CHROME if not on PATH)
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, 'out', 'test');
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
const results = [];
const ok = (c, name, detail = '') => { results.push(!!c); console.log(`${c ? 'PASS' : 'FAIL'} ${name}${detail ? ' - ' + detail : ''}`); };
const check = (query, ...extra) => {
  const json = path.join(OUT, `r${results.length}-${Math.random().toString(36).slice(2, 7)}.json`);
  const r = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'pixel_check.mjs'), `demo/index.html?${query}`, '--root', ROOT,
    '--art', '160x120', '--palette', 'page', '--outline', '1a1c2c', '--json', json, ...extra], { encoding: 'utf8', cwd: ROOT, timeout: 120000 });
  let rep = null; try { rep = JSON.parse(readFileSync(json, 'utf8')); } catch {}
  const fails = (r.stdout || '').split('\n').filter((l) => l.startsWith('FAIL ')).map((l) => l.slice(5).split(' - ')[0]);
  return { code: r.status, out: r.stdout + r.stderr, rep, fails };
};

const a = check('t=0.6');
ok(a.code === 0 && a.rep.stats.s === 4 && a.rep.stats.mixed === 0, 'Windmill Hill at 160x120 shown 4x: every 4x4 block one colour', `exit ${a.code}`);
const used = a.rep ? Object.keys(a.rep.stats.colors) : [];
ok(a.code === 0 && used.length >= 6 && used.length <= 16, 'only Sweetie 16 palette colours on screen, at least 6 of them', `${used.length} used`);
ok((a.rep?.stats.colors['#1a1c2c'] || 0) > 400, 'depth-edge outline drawn in #1a1c2c', `${a.rep?.stats.colors['#1a1c2c']} art pixels`);
const b = check('t=0.6');
ok(b.rep && JSON.stringify(b.rep.stats) === JSON.stringify(a.rep.stats), 'same time, same pixels (deterministic over two runs)');
const t2 = check('t=2.1');
ok(t2.code === 0 && JSON.stringify(t2.rep.stats.colors) !== JSON.stringify(a.rep.stats.colors), 'another time (blades turned) also passes and differs');
const d = check('t=0.6&dither=1');
ok(d.code === 0, 'Bayer dither on: still palette-only and block-clean');
const p = check('t=0.6&palette=off');
ok(p.code === 1 && p.fails.length === 1 && p.fails[0].startsWith('every pixel is one of the 16'), 'palette off: the checker fails exactly the palette check', p.fails.join('; '));
const o = check('t=0.6&outline=off');
ok(o.code === 1 && o.fails.length === 1 && o.fails[0].startsWith('outline colour'), 'outline off: the checker fails exactly the outline check', o.fails.join('; '));
const r = check('t=0.6&direct=1');
ok(r.code === 1 && r.fails.some((f) => f.startsWith('every 4x4 block')) && r.rep.stats.mixed > 100, 'plain full-res three.js render of the same scene: fails the block check (not pixel art)', `${r.rep?.stats.mixed} mixed blocks`);
writeFileSync(path.join(OUT, 'broken.html'), '<!doctype html><canvas width=320 height=240></canvas><script>window.__pixel={ready:true,palette:["#000000"]};nope()</script>');
const e = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'pixel_check.mjs'), path.join(OUT, 'broken.html'), '--art', '160x120'], { encoding: 'utf8' });
ok(e.status === 1 && /FAIL the scene rendered/.test(e.stdout) && /FAIL no JavaScript errors/.test(e.stdout), 'a page that throws and draws nothing fails "rendered" and "no errors"');
const m = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'pixel_check.mjs'), path.join(OUT, 'nope.html'), '--art', '160x120'], { encoding: 'utf8' });
ok(m.status === 2, 'a missing page exits 2');
const shot = process.argv.includes('--shot') ? path.resolve(process.argv[process.argv.indexOf('--shot') + 1]) : null;
if (shot) { const s = check('t=0.6', '--shot', shot); ok(s.code === 0, 'screenshot run passes', shot); }
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
