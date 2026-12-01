#!/usr/bin/env node
// iteration-triage self-test (GameSkill, MIT). Node 22+, Chrome; no npm packages. PASS/FAIL lines, exit 0 when all pass.
// usage: node test/run_tests.mjs [--shot OUT.png] [--chrome PATH]
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(n); return i < 0 ? undefined : argv[i + 1]; };
const SHOT = opt('--shot') && path.resolve(opt('--shot'));
const CHROME = opt('--chrome') || process.env.CHROME;
const results = [];
const ok = (c, name, detail = '') => { results.push(!!c); console.log(`${c ? 'PASS' : 'FAIL'} ${name}${detail ? ' - ' + detail : ''}`); };
const tri = (...a) => { const r = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'triage.mjs'), ...a], { cwd: ROOT, encoding: 'utf8' }); return [r.status, r.stdout + r.stderr]; };
const T = await import(pathToFileURL(path.join(ROOT, 'triage.js')));
const sim = await import(pathToFileURL(path.join(ROOT, 'example/tidepool-hop/sim.js')));
const game = await import(pathToFileURL(path.join(ROOT, 'example/tidepool-hop/metrics.js')));
const R1 = JSON.parse(readFileSync(path.join(ROOT, 'example/round-1.json'), 'utf8'));

// ---- the game's sim and metrics ----
const v1 = sim.runBot(sim.TUNE_V1);
ok(v1.won && sim.gaps(sim.TUNE_V1).join() === '56,72,104', 'Tidepool Hop v1: the bot clears gaps of 56, 72 and 104 px and reaches the shell', `${v1.t} s, ${v1.jumps} jumps`);
const a = sim.runBot(sim.TUNE_V1), b = sim.runBot(sim.TUNE_V1);
ok(JSON.stringify(a) === JSON.stringify(b), 'the sim is deterministic: two bot runs give the same result');
const m1 = Object.fromEntries(Object.entries(game.METRICS).map(([k, m]) => [k, m.run(game.base)]));
ok(m1['feel.apexTime'] === 0.5 && m1['feel.edgeJump'] === false && m1['feel.landBuffer'] === false && m1['ui.goalGuided'] === false && m1['gameplay.gapMargin'] === 14,
  'v1 metrics show what players reported: 0.5 s to the top of a jump, late and early presses dropped, nothing points to the shell', JSON.stringify(m1));

// ---- the triage tool ----
let [code, out] = tri('example/broken-round.json');
const fails = out.split('\n').filter((l) => /^FAIL B/.test(l)), warns = out.split('\n').filter((l) => /^WARN/.test(l));
ok(code === 1 && fails.length === 8 && /unknown class 'polish'/.test(out) && /feel items may only change feel\.\*; 'level\.rocks\.2\.w' belongs to gameplay/.test(out) && /'feel\.gravty' is not in the tune/.test(out) && /unknown metric 'feel\.fallTime'/.test(out) && /quote what the player said/.test(out) && /also changed by B1/.test(out),
  'the broken round fails lint on its planted errors: unknown class, a feel item editing the level, a typo, an unknown metric, no quote, two items on one key', `${fails.length} errors`);
ok(warns.length === 5 && /more than 3 playtest items/.test(out) && /one idea per item/.test(out) && /checked by a feel metric: is this really a ui problem/.test(out) && /\(why\)/.test(out) && !/\| id \|/.test(out),
  'and warns (too many items, one idea per item, wrong-area metric, no why) without measuring anything', `${warns.length} warnings`);
[code, out] = tri('example/round-1-draft.json');
ok(code === 1 && /\| F1 \| feel .* \| 0\.5 \| 0\.317 \| PASS \|/.test(out) && /FAIL regression gameplay\.gapMargin: 14 -> -13/.test(out) && /FAIL regression gameplay\.botClears: true -> false/.test(out),
  'the draft round fixes all three reports but the snappier jump breaks the last gap: two regressions, FAIL');
const tmp = mkdtempSync(path.join(tmpdir(), 'triage-'));
[code, out] = tri('example/round-1.json', '--strict', '--md', path.join(tmp, 'r1.md'), '--tune-out', path.join(tmp, 'tune.json'));
ok(code === 0 && /PASS 4 item\(s\) fixed, no regressions in 6 metrics/.test(out) && !/WARN/.test(out), 'round 1 with the regression fix G1 passes in --strict mode: 4 items fixed, 6 metrics, no regressions, no warnings');
const md = readFileSync(path.join(tmp, 'r1.md'), 'utf8'), tuned = JSON.parse(readFileSync(path.join(tmp, 'tune.json'), 'utf8'));
ok(md.split('\n').filter((l) => /^\| [FUG]\d/.test(l)).length === 4 && tuned.feel.gravity === 1400 && tuned.level.rocks[3].x === 688 && tuned.hud.goalArrow === true && sim.runBot(tuned).won,
  '--md writes the 4-row table and --tune-out the new tune, which the bot clears');
const evr = T.evaluate(R1, game);
const g1 = evr.items.find((i) => i.id === 'G1');
ok(g1.without === -13 && !g1.passedWithout && evr.items.every((i) => !i.passedWithout), 'every item is needed: its check fails with all the other changes but not its own (G1: margin -13 without it)');
const snap = JSON.stringify(game.base); T.applyChanges(game.base, R1.items);
ok(JSON.stringify(game.base) === snap && T.getPath(T.applyChanges(game.base, R1.items), 'level.rocks.3.w') === 284, 'applyChanges leaves the base tune untouched and sets array paths');
[code, out] = tri('example/no-such-round.json');
ok(code === 2, 'a missing round file exits 2');

// ---- the game in headless Chrome ----
const types = { '.html': 'text/html', '.js': 'text/javascript' };
const server = createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !existsSync(p) || statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); res.end(readFileSync(p));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const profile = mkdtempSync(path.join(tmpdir(), 'triage-chrome-'));
let chrome;
for (const bin of [CHROME, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].filter(Boolean)) {
  try {
    chrome = spawn(bin, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--window-size=960,540', 'about:blank'], { stdio: 'ignore' });
    await new Promise((res, rej) => { chrome.once('error', rej); setTimeout(res, 300); }); break;
  } catch { chrome = null; }
}
const done = (code) => { try { chrome?.kill('SIGKILL'); } catch {} server.close(); try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch {} 
  const p = results.filter(Boolean).length; console.log(`${p}/${results.length} passed`); process.exit(code ?? (p === results.length ? 0 : 1)); };
if (!chrome) { ok(false, 'Chrome found (pass --chrome PATH)'); done(); }
let port;
for (let i = 0; i < 100 && !port; i++) { const f = path.join(profile, 'DevToolsActivePort'); if (existsSync(f)) port = readFileSync(f, 'utf8').split('\n')[0]; else await new Promise((r) => setTimeout(r, 100)); }
const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((p) => p.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0; const pending = new Map(); const errors = [];
ws.addEventListener('message', (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
  if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.value ?? a.description).join(' '));
  if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') errors.push(d.params.entry.text);
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); return r.result?.result?.value; };
await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
const base = `http://127.0.0.1:${server.address().port}/example/tidepool-hop/index.html`;
const load = async (q) => {
  await ev2('window.__game = null');                          // so the wait below sees the new page
  await send('Page.navigate', { url: base + q });
  for (let i = 0; i < 50 && !(await ev2('!!(window.__game && window.__game.ready)')); i++) await new Promise((r) => setTimeout(r, 100));
  await ev2('window.__game.pause()');
};
const ev2 = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); return r.result?.result?.value; };
const yellow = `(() => { const d = document.getElementById('stage').getContext('2d').getImageData(280, 90, 40, 30).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 230 && d[i + 1] > 180 && d[i + 2] < 140) n++; return n; })()`;
await load('');
const tv1 = await ev2('window.__game.tune.hud.goalArrow');
await ev2('window.__game.draw(window.__game.newState())');
const noArrow = await ev2(yellow);
await load('?round=../round-1.json');
await ev2('window.__game.draw(window.__game.newState())');
const arrow = await ev2(yellow);
ok(tv1 === false && noArrow === 0 && arrow > 10 && (await ev2('window.__game.tune.feel.gravity')) === 1400, 'in Chrome, ?round=../round-1.json applies the round: the yellow arrow toward the shell appears (v1 has none)', `${noArrow} -> ${arrow} arrow pixels`);
const run = await ev2('window.__game.runBotFrames(1200)');
ok(run.won && !run.dead, 'the bot clears the tuned level in the page too', JSON.stringify(run));
const press = async (type, key, code, vk) => send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: vk });
await ev2('window.__game = null'); await send('Page.navigate', { url: base + '?round=../round-1.json' });   // a fresh, running page
for (let i = 0; i < 50 && !(await ev2('!!(window.__game && window.__game.ready)')); i++) await new Promise((r) => setTimeout(r, 100));
await press('keyDown', 'ArrowRight', 'ArrowRight', 39); await new Promise((r) => setTimeout(r, 300));
await press('keyDown', ' ', 'Space', 32); await press('keyUp', ' ', 'Space', 32); await new Promise((r) => setTimeout(r, 120));
const live = await ev2('({ x: window.__game.state.x, jumps: window.__game.state.jumps, onGround: window.__game.state.onGround })');
await press('keyUp', 'ArrowRight', 'ArrowRight', 39);
ok(live.x > 30 && live.jumps === 1, 'keyboard: holding Right runs and Space jumps once in the live page', JSON.stringify(live));
ok(errors.length === 0, 'no console errors or exceptions', errors.slice(0, 2).join(' | '));
if (SHOT) {
  await load('?round=../round-1.json');
  await send('Emulation.setDeviceMetricsOverride', { width: 960, height: 540, deviceScaleFactor: 1, mobile: false });
  await ev2('dispatchEvent(new Event("resize")); (() => { const g = window.__game; let s = g.newState(), n = 0; while (!s.jumps || n++ < 16) s = g.step(s, { right: true, jumpPressed: s.onGround && s.x + 12 >= 219 }); g.draw(s); })()');
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(SHOT, Buffer.from(shot.result.data, 'base64'));
  ok(readFileSync(SHOT).readUInt32BE(16) === 960, `screenshot written (${path.basename(SHOT)}, round 1 build mid-jump with the arrow to the shell)`);
}
rmSync(tmp, { recursive: true, force: true });
done();
