#!/usr/bin/env node
// code-sprites-16 self-test (GameSkill, MIT). Node 22+, Chrome; no npm packages. PASS/FAIL lines, exit 0 when all pass.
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
const tmp = mkdtempSync(path.join(tmpdir(), 'cs16-'));
const check = (...a) => { const r = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'sprite_check.mjs'), ...a], { cwd: ROOT, encoding: 'utf8' }); return [r.status, r.stdout + r.stderr]; };

// ---- the checker ----
const sheet = path.join(tmp, 'sheet.png');
let [code, out] = check('example/seed-courier/sprites.data.js', '--sheet', sheet, '--scale', '4', '--max-colors', '16', '--size', 'beetle=12x10', '--size', 'grass=8x8');
ok(code === 0 && /PASS 10 sprites, 34 frames, palette 16 colours/.test(out), 'sprite_check passes the Seed Courier data: 10 sprites, 34 frames, 16-colour palette', out.split('\n')[0]);
ok(/PASS sprite beetle size 12x10/.test(out) && /PASS sprite grass size 8x8/.test(out), 'sprite_check confirms the beetle is 12x10 and a tile is 8x8');
const png = existsSync(sheet) ? readFileSync(sheet) : Buffer.alloc(0);
ok(png.subarray(1, 4).toString() === 'PNG' && png.readUInt32BE(16) % 4 === 0 && png.readUInt32BE(16) > 0, 'contact sheet PNG written at a whole-number scale', `${png.readUInt32BE?.(16)}x${png.length ? png.readUInt32BE(20) : 0}`);
[code, out] = check('example/broken.data.js');
const fails = out.split('\n').filter((l) => l.startsWith('FAIL'));
ok(code === 1 && fails.length === 5 && /17 entries/.test(out) && /ragged/.test(out) && /illegal character "g"/.test(out) && /no opaque pixel/.test(out) && /make all frames the same size/.test(out),
  'sprite_check fails the broken data on exactly its 5 planted errors (17 colours, ragged row, bad char, empty frame, resized frame)', `${fails.length} FAIL lines`);
[code, out] = check('example/seed-courier/sprites.data.js', '--max-colors', '8');
ok(code === 1 && /FAIL uses 13 of 16/.test(out), '--max-colors 8 fails a sprite set that uses 13 colours');

// ---- the library in Node ----
const lib = await import(pathToFileURL(path.join(ROOT, 'sprites.js')));
const data = (await import(pathToFileURL(path.join(ROOT, 'example/seed-courier/sprites.data.js')))).default;
const rgba = lib.toRGBA(data, 'beetle', 0);
const pal = new Set(data.palette.map((h) => parseInt(h.slice(1), 16)));
let inPal = true, opaque = 0;
for (let i = 0; i < rgba.pixels.length; i += 4) if (rgba.pixels[i + 3]) { opaque++; inPal &&= pal.has((rgba.pixels[i] << 16) | (rgba.pixels[i + 1] << 8) | rgba.pixels[i + 2]); }
ok(rgba.width === 12 && rgba.height === 10 && opaque > 40 && inPal, 'toRGBA decodes the beetle to 12x10 palette pixels without a DOM', `${opaque} opaque`);
ok(lib.validate(data).length === 0 && lib.stats(data).colorsUsed.length === 13, 'validate and stats work in Node');
let threw = '';
try { lib.bake((await import(pathToFileURL(path.join(ROOT, 'example/broken.data.js')))).default, 1, {}); } catch (e) { threw = e.message; }
ok(/ragged/.test(threw), 'bake refuses invalid data with the validate messages');

// ---- the game in headless Chrome ----
const types = { '.html': 'text/html', '.js': 'text/javascript' };
const server = createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !existsSync(p) || statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); res.end(readFileSync(p));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const profile = mkdtempSync(path.join(tmpdir(), 'cs16-chrome-'));
let chrome;
for (const bin of [CHROME, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].filter(Boolean)) {
  try {
    chrome = spawn(bin, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--window-size=960,540', 'about:blank'], { stdio: 'ignore' });
    await new Promise((res, rej) => { chrome.once('error', rej); setTimeout(res, 300); }); break;
  } catch { chrome = null; }
}
const done = (code) => { try { chrome?.kill('SIGKILL'); } catch {} server.close(); rmSync(profile, { recursive: true, force: true }); rmSync(tmp, { recursive: true, force: true });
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
await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/example/seed-courier/index.html` });
for (let i = 0; i < 50 && !(await ev('!!(window.__game && window.__game.ready)')); i++) await new Promise((r) => setTimeout(r, 100));
ok(await ev('!!(window.__game && window.__game.ready)'), 'Seed Courier loads in headless Chrome with the sprite set baked');
const PAL = JSON.stringify(data.palette.map((h) => parseInt(h.slice(1), 16)));
const paletteOnly = `(() => { const c = document.getElementById('game'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const P = new Set(${PAL});
  let bad = 0, used = new Set(); for (let i = 0; i < d.length; i += 4) { const v = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; used.add(v); if (!P.has(v) || d[i + 3] !== 255) bad++; } return [c.width, c.height, bad, used.size]; })()`;
const key = async (type, code, keyName) => send('Input.dispatchKeyEvent', { type, code, key: keyName, windowsVirtualKeyCode: { ArrowRight: 39, ArrowLeft: 37, Space: 32, Enter: 13 }[code] });
await ev('window.__game.step(90)');                          // settle on the ground
let [w, h, bad, used] = await ev(paletteOnly);
ok(w === 320 && h === 180 && bad === 0 && used <= 16, 'every pixel of the 320x180 frame is one of the 16 palette colours, HUD text included', `${bad} off-palette, ${used} colours on screen`);
const s0 = await ev('({...window.__game.state})');
ok(s0.grounded && s0.hearts === 3 && s0.mode === 'play', 'the beetle lands on the grass with 3 hearts');
await key('keyDown', 'Space', ' '); await ev('window.__game.step(1)'); await key('keyUp', 'Space', ' ');
const s2 = await ev('({...window.__game.state})');
await ev('window.__game.step(20)'); const s3 = await ev('({...window.__game.state})');
await ev('window.__game.step(80)'); const s4 = await ev('({...window.__game.state})');
ok(s2.vy < 0 && !s3.grounded && s3.y < s0.y - 30 && s4.grounded, 'Space jumps (more than 30 px up) and the beetle lands again', `peak dy ${(s0.y - s3.y).toFixed(1)}`);
await key('keyDown', 'ArrowRight', 'ArrowRight'); await ev('window.__game.step(60)'); await key('keyUp', 'ArrowRight', 'ArrowRight');
const s1 = await ev('({...window.__game.state})');
ok(Math.abs(s1.x - s0.x - 80) < 2, 'holding ArrowRight for 60 fixed steps runs 80 px (one second at 80 px/s)', `${(s1.x - s0.x).toFixed(1)} px`);
const before = (await ev('({...window.__game.state})'));
const seed = (await ev('window.__game.seeds')).find((q) => !q.taken);
await ev(`window.__game.teleport(${seed.x}, ${seed.y}); window.__game.step(1)`);
const s5 = await ev('({...window.__game.state})');
const bur = await ev('window.__game.burrow');
await ev(`window.__game.teleport(${bur.x + 4}, ${bur.y + 2}); window.__game.step(1)`);
const s6 = await ev('({...window.__game.state})');
ok(s5.carried === before.carried + 1 && s6.carried === 0 && s6.banked === before.banked + s5.carried, 'touching a seed carries it and the burrow banks it', `carried ${before.carried}->${s5.carried}, banked ${s6.banked}`);
for (let i = 0; i < 3; i++) {
  const wasp = (await ev('window.__game.wasps'))[0];
  await ev(`window.__game.teleport(${wasp.x + 1}, ${wasp.y}); window.__game.step(1)`);
  await ev('window.__game.step(70)');
}
const s7 = await ev('({...window.__game.state})');
[w, h, bad, used] = await ev(paletteOnly);
ok(s7.hearts === 0 && s7.mode === 'over' && bad === 0, 'three wasp hits end the run, and the game-over panel is palette-only too', `hearts ${s7.hearts}, ${bad} off-palette`);
await key('keyDown', 'Enter', 'Enter'); await key('keyUp', 'Enter', 'Enter'); await ev('window.__game.step(2)');
const s8 = await ev('({...window.__game.state})');
ok(s8.mode === 'play' && s8.hearts === 3 && s8.banked === 0, 'Enter restarts with 3 hearts');
ok(errors.length === 0, 'no console errors or exceptions', errors.slice(0, 2).join(' | '));
if (SHOT) {
  await ev('window.__game.step(60)');
  await key('keyDown', 'ArrowRight', 'ArrowRight'); await ev('window.__game.step(150)'); await key('keyUp', 'ArrowRight', 'ArrowRight'); await ev('window.__game.step(10)');
  await send('Emulation.setDeviceMetricsOverride', { width: 960, height: 540, deviceScaleFactor: 1, mobile: false });
  await ev('dispatchEvent(new Event("resize")); new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(SHOT, Buffer.from(shot.result.data, 'base64'));
  ok(readFileSync(SHOT).readUInt32BE(16) === 960 && readFileSync(SHOT).readUInt32BE(20) === 540, `screenshot written (${path.basename(SHOT)}, page at 3x scale)`);
}
done();
