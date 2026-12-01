// GameSkill test for hand-gestures: builds the starter game from the bundled copy (no degit, no model download),
// runs the author's tests plus the Signal Lamps example, builds it, and plays it in headless Chrome.
// usage: node tests/run_tests.mjs [shot.png]   (Node 20+, npm, Chrome; CHROME_PATH optional)
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const ex = resolve(here, '..');
// repo / test stage: onsite/<slug>/upstream + onsite/<slug>/support; ZIP: <skill>/ + <skill>/upstream-support
const layout = [[resolve(ex, '../../upstream'), resolve(ex, '../../support')], [resolve(ex, '../..'), resolve(ex, '../../upstream-support')]]
  .find(([d, s]) => existsSync(join(d, 'SKILL.md')) && existsSync(s));
const skill = layout?.[0];
const shot = process.argv[2] ? resolve(process.argv[2]) : null;
let fails = 0;
const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
if (!skill) { ok(false, 'skill folder with its bundled support files found'); process.exit(1); }
const sup = layout[1];
const chrome = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(existsSync);
const env = { ...process.env, PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '1', ...(chrome ? { CHROME_PATH: chrome } : {}) };
const run = (cmd, args, cwd) => spawnSync(cmd, args, { cwd, env, encoding: 'utf8', maxBuffer: 64 << 20 });
const sha = (f) => new Promise((r) => { const h = createHash('sha256'); createReadStream(f).on('data', (d) => h.update(d)).on('end', () => r(h.digest('hex'))); });
const files = (d, p = '') => readdirSync(join(d, p), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(d, join(p, e.name)) : [join(p, e.name)])).sort();

// 1. the skill installs from its own files
const md = readFileSync(join(skill, 'SKILL.md'), 'utf8');
ok(!/degit|curl -L|raw\.githubusercontent|storage\.googleapis/.test(md), 'SKILL.md installs from the bundled upstream-support/ (no degit, curl or raw GitHub links)');
for (const f of ['AGENTS.md', 'docs/MAKING-A-GAME.md', 'THIRD_PARTY_NOTICES.md', 'licenses/APACHE-2.0.txt', 'templates/game/package.json', 'src/kit/index.ts'])
  ok(existsSync(join(sup, f)), `bundled ${f}`);
const model = join(sup, 'public/models/hand_landmarker.task');
const mh = existsSync(model) ? await sha(model) : '';
ok(mh === 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1', `bundled MediaPipe model (${existsSync(model) ? statSync(model).size : 0} bytes, sha256 ${mh.slice(0, 12)}…)`);
const kitA = files(join(sup, 'src/kit')), kitB = files(join(sup, 'templates/game/src/hand-gesture-kit'));
ok(kitA.length > 0 && kitA.join() === kitB.join() && kitA.every((f) => readFileSync(join(sup, 'src/kit', f), 'utf8') === readFileSync(join(sup, 'templates/game/src/hand-gesture-kit', f), 'utf8')),
  `src/kit matches the starter game's copy (${kitA.length} files)`);

// 2. a game made the way SKILL.md says, plus GameSkill's Signal Lamps example
const tmp = mkdtempSync(join(tmpdir(), 'gs-hands-'));
const game = join(tmp, 'my-game');
let server;
try {
  cpSync(join(sup, 'templates/game'), game, { recursive: true });
  mkdirSync(join(game, 'public/models'), { recursive: true });
  cpSync(model, join(game, 'public/models/hand_landmarker.task'));
  cpSync(join(ex, 'signal-lamps/lamps.ts'), join(game, 'src/lamps.ts'));
  cpSync(join(ex, 'signal-lamps/lamps.test.ts'), join(game, 'tests/lamps.test.ts'));
  cpSync(join(here, 'browser_check.mjs'), join(game, 'tools/gs_check.mjs'));

  const ci = run('npm', ['ci', '--no-audit', '--no-fund'], game);
  ok(ci.status === 0, `npm ci in the starter game${ci.status ? ': ' + ci.stderr.slice(-400) : ''}`);
  const t = run('npm', ['test'], game);
  const out = t.stdout + t.stderr;
  const passed = Number((out.match(/Tests\s+(\d+) passed/) || [])[1] || 0);
  ok(t.status === 0 && passed >= 11, `author tests + Signal Lamps tests pass (${passed} passed)`);
  ok(/lamps\.test\.ts/.test(out) || passed >= 11, 'Signal Lamps tests ran');
  const b = run('npm', ['run', 'build'], game);
  ok(b.status === 0, `npm run build (assets, tsc, vite)${b.status ? ': ' + (b.stdout + b.stderr).slice(-600) : ''}`);
  ok(!/Downloading the MediaPipe hand model/.test(b.stdout), 'build used the bundled model (no Google download)');
  ok(existsSync(join(game, 'dist/models/hand_landmarker.task')) && existsSync(join(game, 'dist/wasm/vision_wasm_internal.wasm')), 'dist ships the model and wasm');

  // 3. play it in headless Chrome
  const port = await new Promise((r) => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  server = spawn(join(game, 'node_modules/.bin/vite'), ['preview', '--port', String(port), '--host', '127.0.0.1', '--strictPort'], { cwd: game, env, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    const up = await fetch(`http://127.0.0.1:${port}/`).then((r) => r.ok).catch(() => false);
    if (up) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  const c = run(process.execPath, ['tools/gs_check.mjs', String(port), ...(shot ? [shot] : [])], game);
  process.stdout.write(c.stdout);
  if (c.status !== 0 && !/PASS|FAIL/.test(c.stdout)) console.log(c.stderr.slice(-800));
  ok(c.status === 0, 'browser checks');
} finally {
  if (server) server.kill();
  try { rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* temp dir */ }
}
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
