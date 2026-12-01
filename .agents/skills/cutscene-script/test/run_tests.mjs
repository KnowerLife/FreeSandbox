#!/usr/bin/env node
// cutscene-script self-test (GameSkill, MIT). Node 22+, Chrome; no npm packages. PASS/FAIL lines, exit 0 when all pass.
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
const check = (...a) => { const r = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'cut_check.mjs'), ...a], { cwd: ROOT, encoding: 'utf8' }); return [r.status, r.stdout + r.stderr]; };
const lib = await import(pathToFileURL(path.join(ROOT, 'cutscene.js')));
const FERRY = 'example/lantern-ferry/ferry.cutscene.js', BROKEN = 'example/lantern-ferry/broken.cutscene.js';
const script = (await import(pathToFileURL(path.join(ROOT, FERRY)))).default;

// ---- lint and timeline ----
let [code, out] = check(FERRY, '--strict');
ok(code === 0 && /13 beats, 17\.42 s/.test(out) && /PASS 0 errors, 0 warnings/.test(out), 'the Lantern Ferry script lints clean in --strict mode: 13 beats, 17.42 s', out.split('\n')[0]);
[code, out] = check(BROKEN);
const fl = out.split('\n').filter((l) => /^(FAIL|WARN) beat/.test(l));
ok(code === 1 && fl.length === 7 && /unknown actor 'ghost'/.test(out) && /unknown do 'teleport'/.test(out) && /overlaps beat 0/.test(out),
  'the broken script fails on its 3 planted errors (unknown actor, unknown beat type, overlapping moves)', `${fl.filter((l) => l.startsWith('FAIL')).length} errors`);
ok(/players cannot read it/.test(out) && /say overlaps beat 3/.test(out) && /outside stage/.test(out) && /ends abruptly/.test(out),
  'and warns on its 4 planted problems (line too short to read, overlapping lines, off-stage move, abrupt end)');
[code, out] = check(FERRY, '--max-length', '10', '--strict');
ok(code === 1 && /exceeds maxLength 10s/.test(out), '--max-length flags a cutscene that runs too long');

// ---- schedule and pure state ----
const sched = lib.schedule(script);
ok(sched[7].start === sched[5].end && sched[6].start === sched[5].end && sched[8].start === sched[6].end, "after: N runs the traveller's step beside the camera move, and the wait follows the camera");
const words = 'Late tide. The lamps were lit for you.'.split(' ').length;
ok(Math.abs((sched[4].end - sched[4].start) - (words * 0.32 + 0.6)) < 1e-9, "dur: 'auto' gives a line its reading time (0.32 s a word + 0.6 s)", `${(sched[4].end - sched[4].start).toFixed(2)} s`);
const snap = JSON.stringify(script);
const s3a = lib.stateAt(script, 3), s3b = lib.stateAt(script, 3);
ok(JSON.stringify(s3a) === JSON.stringify(s3b) && JSON.stringify(script) === snap && s3a.actors.ferry.x === 40, 'stateAt is pure: same t, same state, script untouched; ferry halfway at t = 3 (inOut)');
const s12 = lib.stateAt(script, 12.2), sEnd = lib.stateAt(script, 99);
ok(s12.actors.traveller.x === 214 && Math.abs(s12.camera.zoom - 1.4) < 0.05 && sEnd.fade === 1 && sEnd.done && sEnd.camera.zoom === 1.4, 'moves and camera land on their targets, and the scene ends faded out');
const fired = [];
const p = lib.createPlayer(script, { onCue: (n) => fired.push(n) });
for (let i = 0; i < 1000; i++) p.update(1 / 60);
p.seek(5); p.seek(14); p.update(0.5);
ok(fired.join() === 'bell,bell' && p.done === false, 'cues fire once as time passes them, and re-arm only when seeking back before them', fired.join());
const fired2 = []; const p2 = lib.createPlayer(script, { onCue: (n) => fired2.push(n) });
p2.update(1); p2.skip(); p2.skip();
ok(p2.done && fired2.join() === 'bell' && p2.state.fade === 1, 'skip jumps to the end and still fires skipped cues exactly once');

// ---- the game in headless Chrome ----
const types = { '.html': 'text/html', '.js': 'text/javascript' };
const server = createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !existsSync(p) || statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); res.end(readFileSync(p));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const profile = mkdtempSync(path.join(tmpdir(), 'cut-chrome-'));
let chrome;
for (const bin of [CHROME, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].filter(Boolean)) {
  try {
    chrome = spawn(bin, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--window-size=960,540', 'about:blank'], { stdio: 'ignore' });
    await new Promise((res, rej) => { chrome.once('error', rej); setTimeout(res, 300); }); break;
  } catch { chrome = null; }
}
const done = (code) => { try { chrome?.kill('SIGKILL'); } catch {} server.close(); rmSync(profile, { recursive: true, force: true }); 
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
await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/example/lantern-ferry/index.html` });
for (let i = 0; i < 50 && !(await ev('!!(window.__cut && window.__cut.ready)')); i++) await new Promise((r) => setTimeout(r, 100));
ok(await ev('!!(window.__cut && window.__cut.ready)'), 'The Lantern Ferry loads in headless Chrome and starts playing');
const hash = `(() => { const d = document.getElementById('stage').getContext('2d').getImageData(0, 0, 320, 180).data; let h = 2166136261; for (let i = 0; i < d.length; i++) { h ^= d[i]; h = Math.imul(h, 16777619); } return h >>> 0; })()`;
const at = async (t) => { await ev(`window.__cut.render(${t})`); return ev(hash); };
const h9a = await at(9), h3 = await at(3), h9b = await at(9);
ok(h9a === h9b && h9a !== h3, 'rendering is a pure function of t: the same t gives identical pixels, another t differs');
const box = async (t) => { await ev(`window.__cut.render(${t})`); return ev(`(() => { const d = document.getElementById('stage').getContext('2d').getImageData(8, 140, 304, 36).data; let lit = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 300) lit++; return lit; })()`); };
const textEarly = await box(5.05), textMid = await box(6.5), textNone = await box(3);
ok(textNone === 0 && textEarly > 0 && textMid > textEarly, 'the dialogue box appears only during a line and types the text out', `${textEarly} -> ${textMid} lit pixels`);
const dark = async (t) => { await ev(`window.__cut.render(${t})`); return ev(`(() => { const d = document.getElementById('stage').getContext('2d').getImageData(0, 0, 320, 180).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4); })()`); };
const f0 = await dark(0), f1 = await dark(1.6), f2 = await dark(17.42);
ok(f0 < 1 && f1 > 3 && f2 < 1, 'fades in from black and ends on black', `mean ${f0.toFixed(1)} / ${f1.toFixed(1)} / ${f2.toFixed(1)}`);
await ev('window.__cut.seek(0)');
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await new Promise((r) => setTimeout(r, 200));
ok(await ev('window.__cut.player.done') && (await ev('window.__cut.cues.join()')) === 'bell', 'Esc skips to the end in the page and the bell cue reaches the game once');
ok(errors.length === 0, 'no console errors or exceptions', errors.slice(0, 2).join(' | '));
if (SHOT) {
  await send('Emulation.setDeviceMetricsOverride', { width: 960, height: 540, deviceScaleFactor: 1, mobile: false });
  await ev('dispatchEvent(new Event("resize")); window.__cut.render(13.6); new Promise((r) => requestAnimationFrame(() => r()))');
  await ev('window.__cut.player.seek(13.6); window.__cut.render(13.6)');
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(SHOT, Buffer.from(shot.result.data, 'base64'));
  ok(readFileSync(SHOT).readUInt32BE(16) === 960, `screenshot written (${path.basename(SHOT)}, the bell beat at t = 13.6)`);
}
done();
