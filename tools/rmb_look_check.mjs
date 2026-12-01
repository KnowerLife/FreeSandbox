#!/usr/bin/env node
// rmb_look_check.mjs - deterministic v148a right-mouse-button gate.
// Drives the real browser over DevTools with Node builtins only (Node 22+ has
// the global WebSocket). No npm packages, no build step, no external assets.
//
// usage: CHROME=/path/to/chrome node tools/rmb_look_check.mjs
// The page fixture imports ../src/input/controller.js?v=148a and records every
// onAction() call plus yaw/pitch. Writes artifacts/rmb-look-148a.json.

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const VERSION = '148a';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGE_REL = 'tools/rmb-look.html';
const ARTIFACT = path.join(ROOT, 'artifacts', `rmb-look-${VERSION}.json`);
const CHROME = process.env.CHROME || '/Applications/Yandex.app/Contents/MacOS/Yandex';
const CENTRE = { x: 400, y: 300 };

const results = [];
const measured = {};
const errors = [];
const check = (ok, name, detail = '', data = {}) => {
  const pass = !!ok;
  results.push({ name, ok: pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ` - ${detail}` : ''}${pass ? '' : '\n     fix: see v148a RMB gesture spec'}`);
  return pass;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round = (n, digits = 4) => Math.round(n * 10 ** digits) / 10 ** digits;

let server;
let chrome;
let profile;
let ws;
let nextId = 1;
const waiting = new Map();
function cleanup() {
  try { ws?.close(); } catch {}
  try { chrome?.kill('SIGKILL'); } catch {}
  try { server?.close(); } catch {}
  try { if (profile) rmSync(profile, { recursive: true, force: true }); } catch {}
}

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };
server = createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const rel = pathname.replace(/^\/+/, '') || 'index.html';
  const file = path.resolve(ROOT, rel);
  if (!file.startsWith(ROOT + path.sep) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404); res.end('not found'); return;
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/${PAGE_REL}`;

const candidates = [CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].filter(Boolean);
profile = mkdtempSync(path.join(tmpdir(), `rmb-look-${VERSION}-`));
for (const bin of candidates) {
  try {
    chrome = spawn(bin, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run',
      '--no-default-browser-check', '--window-size=800,600', '--disable-scrollbars', 'about:blank'], { stdio: 'ignore' });
    await new Promise((res, rej) => { chrome.once('error', rej); setTimeout(res, 300); });
    break;
  } catch { chrome = null; }
}

const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = nextId++;
  waiting.set(id, {
    resolve: (value) => { waiting.delete(id); resolve(value); },
    reject: (err) => { waiting.delete(id); reject(new Error(`${method}: ${err.message}`)); },
  });
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) => {
  for (let i = 0; ; i++) {
    try {
      const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
      return response.result.value;
    } catch (err) {
      if (i >= 5 || !/navigated or closed/.test(err.message)) throw err;
      await sleep(150);
    }
  }
};
const frames = (n = 2) => evaluate(`new Promise((r) => { let k = ${n}; const f = () => (--k <= 0 ? r(true) : requestAnimationFrame(f)); requestAnimationFrame(f); })`);
const snap = () => evaluate('window.__rmbFixture.snapshot()');
const reset = async () => {
  await evaluate('document.exitPointerLock?.(); true');
  await frames(2);
  await evaluate('window.__rmbFixture.reset()');
  await frames(2);
};
const mouse = (type, x, y, button = 'none', buttons = 0) => send('Input.dispatchMouseEvent', {
  type, x, y, button, buttons, clickCount: button === 'none' ? 0 : 1,
});
const yawDelta = (a, b) => round(Math.abs(b.yaw - a.yaw), 6);

try {
  if (!chrome) throw new Error('Chrome not found: set CHROME=/path/to/chrome');
  let port;
  for (let i = 0; i < 100 && !port; i++) {
    const file = path.join(profile, 'DevToolsActivePort');
    if (existsSync(file)) port = readFileSync(file, 'utf8').split('\n')[0];
    else await sleep(100);
  }
  if (!port) throw new Error('Chrome did not start');

  const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target = pages.find((p) => p.type === 'page');
  if (!target) throw new Error('no browser page available');
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && waiting.has(msg.id)) {
      const entry = waiting.get(msg.id);
      msg.error ? entry.reject(new Error(msg.error.message)) : entry.resolve(msg.result);
    }
    if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 800, height: 600, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  let ready = false;
  for (let i = 0; i < 100; i++) {
    try { ready = await evaluate('!!window.__rmbFixture && !!window.__gameInput?.debug'); } catch {}
    if (ready) break;
    await sleep(100);
  }
  check(ready, 'fixture loads controller.js?v=148a and exposes the input probe', `url path ${PAGE_REL}`);
  if (!ready) throw new Error('fixture did not become ready');

  // 1. Quick real right-button click: one place, no look.
  await mouse('mouseMoved', CENTRE.x, CENTRE.y);
  await frames(2);
  await reset();
  const quick0 = await snap();
  await mouse('mousePressed', CENTRE.x, CENTRE.y, 'right', 2);
  const quickMode = await evaluate('window.__gameInput.rightButtonMode()');
  await sleep(60);
  const quickDebug = await evaluate('window.__gameInput.rmbDebug()');
  await mouse('mouseReleased', CENTRE.x, CENTRE.y, 'right', 0);
  await frames(3);
  const quick1 = await snap();
  measured.quickTap = {
    placeEvents: quick1.counts.place || 0, yawDelta: yawDelta(quick0, quick1),
    modeWhileHeld: quickMode, heldMsBucket: quickDebug.heldMs < 150 ? '<150' : '>=150',
    distancePx: quickDebug.distancePx,
  };
  check(measured.quickTap.placeEvents === 1, 'quick RMB tap places exactly once', `place=${measured.quickTap.placeEvents}`);
  check(measured.quickTap.yawDelta === 0, 'quick RMB tap causes zero yaw change', `yawDelta=${measured.quickTap.yawDelta}`);

  // 2. Real hold past 150 ms plus ~100 px of drag: look only, no place.
  await reset();
  const hold0 = await snap();
  await mouse('mousePressed', CENTRE.x, CENTRE.y, 'right', 2);
  await sleep(220);
  const holdDebug = await evaluate('window.__gameInput.rmbDebug()');
  const holdMode = await evaluate('window.__gameInput.rightButtonMode()');
  for (const x of [420, 440, 460, 480, 500]) await mouse('mouseMoved', x, CENTRE.y, 'right', 2);
  await mouse('mouseReleased', 500, CENTRE.y, 'right', 0);
  await frames(3);
  const hold1 = await snap();
  measured.holdAndLook = {
    placeEvents: hold1.counts.place || 0, yawDelta: yawDelta(hold0, hold1),
    heldMsBucket: holdDebug.heldMs >= 150 ? '>=150' : '<150',
    modeBeforeMove: holdMode, movementPx: 100,
  };
  check(measured.holdAndLook.placeEvents === 0, 'RMB hold + 100px drag places zero times', `place=${measured.holdAndLook.placeEvents}`);
  check(measured.holdAndLook.yawDelta > 0.1, 'RMB hold + 100px drag rotates yaw > 0.1 rad', `yawDelta=${measured.holdAndLook.yawDelta} rad`);
  check(holdMode === 'look', 'RMB hold enters look mode after the time threshold', `mode=${holdMode}`);

  // 3. Large movement before the time threshold is an immediate look, no place.
  const fast = await evaluate(`(() => {
    const f = window.__rmbFixture;
    f.reset();
    const c = document.querySelector('canvas');
    const mk = (type, opts) => new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 77,
      pointerType: 'mouse', isPrimary: true, ...opts });
    c.dispatchEvent(mk('pointerdown', { button: 2, buttons: 2, clientX: 400, clientY: 300 }));
    document.dispatchEvent(mk('pointermove', { button: 2, buttons: 2, clientX: 520, clientY: 300 }));
    const during = f.snapshot();
    document.dispatchEvent(mk('pointerup', { button: 2, buttons: 0, clientX: 520, clientY: 300 }));
    return { during, after: f.snapshot() };
  })()`);
  measured.fastDrag = {
    placeEvents: fast.after.counts.place || 0, yawDelta: round(Math.abs(fast.after.yaw), 6),
    heldMsBucket: fast.during.rmb.heldMs < 150 ? '<150' : '>=150',
    distancePx: fast.during.rmb.distancePx, modeAtMove: fast.during.mode,
  };
  check(measured.fastDrag.placeEvents === 0, '120px drag under the hold threshold places zero times', `place=${measured.fastDrag.placeEvents}`);
  check(measured.fastDrag.yawDelta > 0.1, '120px drag under the hold threshold rotates yaw > 0.1 rad', `yawDelta=${measured.fastDrag.yawDelta} rad`);
  check(measured.fastDrag.modeAtMove === 'look' && measured.fastDrag.heldMsBucket === '<150',
    'large movement promotes to look before 150 ms', `mode=${measured.fastDrag.modeAtMove}, heldMsBucket=${measured.fastDrag.heldMsBucket}`);

  // 4. contextmenu never places, and is always prevented on the canvas.
  await reset();
  const context = await evaluate(`(() => {
    const f = window.__rmbFixture;
    f.reset();
    const before = f.counts().place || 0;
    const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 400, clientY: 300 });
    document.querySelector('canvas').dispatchEvent(e);
    return { prevented: e.defaultPrevented, before, after: f.counts().place || 0 };
  })()`);
  measured.contextmenu = { defaultPrevented: context.prevented, placeBefore: context.before, placeAfter: context.after };
  check(context.prevented === true, 'contextmenu on canvas is default-prevented', `prevented=${context.prevented}`);
  check(context.after === context.before, 'contextmenu itself never fires place', `place ${context.before} -> ${context.after}`);

  // 5. Same gesture with pointer lock active uses movementX and still never places.
  const locked = await evaluate(`(() => {
    const f = window.__rmbFixture;
    f.reset();
    f.state.pointerLocked = true;
    const c = document.querySelector('canvas');
    const mk = (type, opts, mx) => {
      const e = new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 88,
        pointerType: 'mouse', isPrimary: true, ...opts });
      Object.defineProperty(e, 'movementX', { value: mx || 0 });
      Object.defineProperty(e, 'movementY', { value: 0 });
      return e;
    };
    c.dispatchEvent(mk('pointerdown', { button: 2, buttons: 2, clientX: 400, clientY: 300 }, 0));
    for (let i = 0; i < 3; i++) document.dispatchEvent(mk('pointermove', { button: 2, buttons: 2, clientX: 400, clientY: 300 }, 40));
    const during = f.snapshot();
    document.dispatchEvent(mk('pointerup', { button: 2, buttons: 0, clientX: 400, clientY: 300 }, 0));
    f.state.pointerLocked = false;
    return { during, after: f.snapshot() };
  })()`);
  measured.pointerLockedLook = {
    placeEvents: locked.after.counts.place || 0, yawDelta: round(Math.abs(locked.after.yaw), 6),
    modeAtMove: locked.during.mode, distancePx: locked.during.rmb.distancePx,
  };
  check(measured.pointerLockedLook.placeEvents === 0, 'RMB look while pointer-locked places zero times', `place=${measured.pointerLockedLook.placeEvents}`);
  check(measured.pointerLockedLook.yawDelta > 0.1, 'RMB look while pointer-locked rotates yaw > 0.1 rad', `yawDelta=${measured.pointerLockedLook.yawDelta} rad`);

  // 6. Existing probe shape: debug/takePress/recordPress plus returned dispose.
  const probe = await evaluate(`(() => {
    const i = window.__gameInput;
    const returned = window.__rmbFixture.input;
    const d = i.debug();
    i.recordPress('__rmb_gate_probe');
    const first = i.takePress('__rmb_gate_probe');
    const second = i.takePress('__rmb_gate_probe');
    return {
      probeApi: ['debug', 'takePress', 'recordPress'].every((k) => typeof i[k] === 'function'),
      returnedDispose: typeof returned.dispose === 'function',
      hooks: typeof i.rightButtonMode === 'function' && typeof i.rmbDebug === 'function',
      debugShape: Array.isArray(d.held) && !!d.presses && typeof d.presses === 'object',
      first, second,
    };
  })()`);
  measured.probe = probe;
  check(probe.probeApi && probe.returnedDispose && probe.debugShape && probe.first === true && probe.second === false,
    'existing debug/takePress/recordPress/dispose probe shape intact',
    `api=${probe.probeApi}, dispose=${probe.returnedDispose}, edge=[${probe.first},${probe.second}]`);
  check(probe.hooks === true, 'v148a RMB debug hooks are exposed', `hooks=${probe.hooks}`);

  // 7. Left-button break is unchanged (run last because it may request pointer lock).
  await reset();
  await mouse('mouseMoved', CENTRE.x, CENTRE.y);
  await reset();
  await mouse('mousePressed', CENTRE.x, CENTRE.y, 'left', 1);
  await mouse('mouseReleased', CENTRE.x, CENTRE.y, 'left', 0);
  await frames(3);
  const left = await snap();
  measured.leftClick = { breakEvents: left.counts.break || 0, placeEvents: left.counts.place || 0 };
  check(measured.leftClick.breakEvents === 1, 'left click still breaks exactly once', `break=${measured.leftClick.breakEvents}`);

  check(errors.length === 0, 'no JavaScript errors in the fixture', errors.slice(0, 3).join(' | '));
  measured.consoleErrors = errors.length;
} catch (err) {
  check(false, 'gate harness completed', `${err.message}`);
  console.log(`ERROR ${err.stack || err.message}`);
}

const passed = results.filter((r) => r.ok).length;
const artifact = {
  version: VERSION,
  gate: 'tools/rmb_look_check.mjs',
  fixture: PAGE_REL,
  source: 'src/input/controller.js?v=148a',
  passed,
  total: results.length,
  checks: results,
  measurements: measured,
};
mkdirSync(path.dirname(ARTIFACT), { recursive: true });
writeFileSync(ARTIFACT, JSON.stringify(artifact, null, 2));
console.log(`${passed}/${results.length} passed`);
console.log(`wrote ${path.relative(ROOT, ARTIFACT)}`);
cleanup();
process.exit(passed === results.length ? 0 : 1);
