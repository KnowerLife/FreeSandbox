#!/usr/bin/env node
// pixel_check.mjs - is this canvas true pixel art? (GameSkill pixel-render-3d, MIT)
// Loads a page in headless Chrome over the DevTools protocol (no npm packages; Node 22+), reads the canvas and checks:
// whole-number scale, every scale x scale block one colour, every pixel in the palette, the outline colour present.
//
// usage: node tools/pixel_check.mjs PAGE --art 160x120 [--palette page|HEX,HEX,...] [--outline HEX] [--canvas SELECTOR]
//                                   [--wait JS_EXPR] [--root DIR] [--shot FILE.png] [--json FILE] [--chrome PATH]
//   PAGE: URL, or a local .html file / folder (served on 127.0.0.1; --root serves a parent folder so ../ imports work).
//   --palette page reads window.__pixel.palette.
// Exit 0 all pass, 1 some failed, 2 could not run.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (name, def) => { const i = argv.indexOf(name); if (i < 0) return def; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const CHROME = opt('--chrome', process.env.CHROME);
const ART = opt('--art');
const PALETTE = opt('--palette');
const OUTLINE = opt('--outline');
const CANVAS = opt('--canvas', 'canvas');
const ROOT_DIR = opt('--root');
const WAIT = opt('--wait', 'window.__pixel ? window.__pixel.ready : true');
const SHOT = opt('--shot');
const JSON_OUT = opt('--json');
const target = argv[0];
if (!target || !ART) { console.log('usage: node tools/pixel_check.mjs PAGE --art WxH [--palette page|HEX,...] [--outline HEX] [--shot F]'); process.exit(2); }
const results = [];
const check = (ok, name, fix, detail = '') => {
  results.push({ ok: !!ok, name, detail, fix: ok ? '' : fix });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' - ' + detail : ''}${ok ? '' : `\n     fix: ${fix}`}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const die = (msg) => { console.log(`ERROR ${msg}`); cleanup(); process.exit(2); };

// ---- serve a local file or folder ----
let server, url = target;
if (!/^https?:\/\//.test(target)) {
  const [file, query] = target.split('?');
  const abs = path.resolve(file);
  if (!existsSync(abs)) die(`not found: ${target}`);
  const root = ROOT_DIR ? path.resolve(ROOT_DIR) : statSync(abs).isDirectory() ? abs : path.dirname(abs);
  const page = path.relative(root, statSync(abs).isDirectory() ? path.join(abs, 'index.html') : abs).split(path.sep).join('/');
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml' };
  server = createServer((req, res) => {
    const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!p.startsWith(root) || !existsSync(p) || statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' });
    res.end(readFileSync(p));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}/${page}${query ? '?' + query : ''}`;
}

// ---- start Chrome ----
const candidates = [CHROME, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
const profile = mkdtempSync(path.join(tmpdir(), 'input-check-'));
let chrome;
function cleanup() { try { chrome?.kill('SIGKILL'); } catch {} try { server?.close(); } catch {} try { rmSync(profile, { recursive: true, force: true }); } catch {} }
for (const bin of candidates) {
  try {
    chrome = spawn(bin, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run',
      '--no-default-browser-check', '--window-size=800,700', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: 'ignore' });
    await new Promise((res, rej) => { chrome.once('error', rej); setTimeout(res, 300); });
    break;
  } catch { chrome = null; }
}
if (!chrome) die('Chrome not found: pass --chrome PATH or set CHROME');
let port;
for (let i = 0; i < 100 && !port; i++) {
  const f = path.join(profile, 'DevToolsActivePort');
  if (existsSync(f)) port = readFileSync(f, 'utf8').split('\n')[0];
  else await sleep(100);
}
if (!port) die('Chrome did not start');
const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const ws = new WebSocket(pages.find((p) => p.type === 'page').webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let nextId = 1; const waiting = new Map(); const errors = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && waiting.has(d.id)) { const { res, rej } = waiting.get(d.id); waiting.delete(d.id); d.error ? rej(new Error(d.error.message)) : res(d.result); }
  if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.value ?? a.description).join(' '));
};
const send = (method, params = {}) => new Promise((res, rej) => { const id = nextId++; waiting.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};
const frames = (n = 3) => evaluate(`new Promise(r => { let k = ${n}; const f = () => (--k <= 0 ? r(true) : requestAnimationFrame(f)); requestAnimationFrame(f); })`);


try {
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 800, height: 700, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  let ready = false;
  for (let i = 0; i < 150 && !ready; i++) { try { ready = await evaluate(`!!(document.readyState === 'complete' && (${WAIT}))`); } catch {} if (!ready) await sleep(100); }
  if (!ready) die('page never became ready (--wait)' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await frames(3);
  const [aw, ah] = ART.toLowerCase().split('x').map(Number);
  const pal = PALETTE === 'page' ? await evaluate('window.__pixel.palette') : PALETTE ? PALETTE.split(',') : null;
  const stats = await evaluate(`(async () => {
    const c = document.querySelector(${JSON.stringify(CANVAS)}); if (!c) return null;
    const img = new Image(); img.src = c.toDataURL('image/png'); await img.decode();
    const k = document.createElement('canvas'); k.width = c.width; k.height = c.height;
    const g = k.getContext('2d'); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data;
    const W = c.width, H = c.height, aw = ${aw}, ah = ${ah};
    const s = Math.floor(Math.min(W / aw, H / ah)), ox = Math.floor((W - aw * s) / 2), oy = Math.floor((H - ah * s) / 2);
    const hex = (i) => '#' + [d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');
    let mixed = 0; const colors = new Map();
    for (let by = 0; by < ah; by++) for (let bx = 0; bx < aw; bx++) {
      const x0 = ox + bx * s, y0 = oy + by * s, i0 = (y0 * W + x0) * 4; let same = true;
      for (let y = y0; y < y0 + s && same; y++) for (let x = x0; x < x0 + s; x++) { const i = (y * W + x) * 4; if (d[i] !== d[i0] || d[i + 1] !== d[i0 + 1] || d[i + 2] !== d[i0 + 2]) { same = false; break; } }
      if (!same) mixed++;
      const h = hex(i0); colors.set(h, (colors.get(h) || 0) + 1);
    }
    return { W, H, s, exact: W === aw * s && H === ah * s, mixed, colors: Object.fromEntries(colors) };
  })()`);
  if (!stats) die(`no canvas matching ${CANVAS}`);
  const cols = Object.keys(stats.colors);
  check(stats.s >= 1, `canvas ${stats.W}x${stats.H} holds the ${aw}x${ah} art at a whole-number scale`, 'make the canvas a whole multiple of the art size', `scale ${stats.s}${stats.exact ? '' : ' (letterboxed)'}`);
  check(stats.mixed === 0, `every ${stats.s}x${stats.s} block is one colour (true pixels, no smoothing)`, 'render to a low-res target with NearestFilter and upscale with nearest; no antialias, no CSS smoothing, pixel ratio 1', `${stats.mixed} mixed blocks of ${aw * ah}`);
  check(cols.length > 1, 'the scene rendered (more than one colour)', 'check the console: the WebGL scene did not draw', `${cols.length} colours`);
  if (pal) {
    const set = new Set(pal.map((h) => h.toLowerCase().replace(/^#?/, '#')));
    const off = cols.filter((c) => !set.has(c));
    check(!off.length, `every pixel is one of the ${set.size} palette colours`, 'quantize in the post pass and keep colour management off for the palette (raw sRGB hex)', off.length ? `off-palette ${off.slice(0, 5).join(' ')}` : `${cols.length} used`);
  }
  if (OUTLINE) {
    const o = OUTLINE.toLowerCase().replace(/^#?/, '#'); const n = stats.colors[o] || 0;
    check(n >= aw, `outline colour ${o} present`, 'enable the depth-edge outline in the post pass', `${n} pixels`);
  }
  if (SHOT) { const shot = await send('Page.captureScreenshot', { format: 'png', clip: { ...(await evaluate(`(() => { const b = document.querySelector(${JSON.stringify(CANVAS)}).getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; })()`)), scale: 1 } }); writeFileSync(SHOT, Buffer.from(shot.data, 'base64')); console.log(`wrote ${SHOT}`); }
  check(!errors.length, 'no JavaScript errors on the page', 'open the console and fix the error first', errors.slice(0, 3).join(' | '));
  if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify({ page: target, stats, results }, null, 2));
} catch (e) { console.log(`ERROR ${e.message}`); cleanup(); process.exit(2); }
const passed = results.filter((r) => r.ok).length;
console.log(`${passed}/${results.length} passed`);
cleanup();
process.exit(passed === results.length ? 0 : 1);
