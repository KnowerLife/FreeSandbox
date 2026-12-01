#!/usr/bin/env node
// input_check.mjs - keyboard self-check for browser games (GameSkill browser-game-input-check, MIT).
// Drives a real headless Chrome over the DevTools protocol (no npm packages; Node 22+ for the built-in WebSocket).
//
// usage: node tools/input_check.mjs GAME [--chrome PATH] [--focus SELECTOR] [--count JS_EXPR] [--taps N]
//                                     [--text SELECTOR] [--shot FILE.png] [--json FILE]
//   GAME     an http(s) URL, or a local .html file / folder (served on 127.0.0.1 by this script)
//   --count  JS expression for "how many times the game did the action", e.g. "window.__game.state().flares"
// The game should expose window.__gameInput.debug() -> { held: [actions], presses: {action: n} } (input.js does);
// without it only the page-level checks run. Exit 0 all pass, 1 some failed, 2 could not run.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (name, def) => { const i = argv.indexOf(name); if (i < 0) return def; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const CHROME = opt('--chrome', process.env.CHROME);
const FOCUS = opt('--focus', 'canvas');
const COUNT = opt('--count');
const TAPS = Number(opt('--taps', '3'));
const TEXT = opt('--text');
const SHOT = opt('--shot');
const JSON_OUT = opt('--json');
const target = argv[0];
if (!target) { console.log('usage: node tools/input_check.mjs GAME [--count EXPR] [--focus SEL] [--text SEL] [--shot F] [--json F]'); process.exit(2); }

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
  const abs = path.resolve(target);
  if (!existsSync(abs)) die(`not found: ${target}`);
  const root = statSync(abs).isDirectory() ? abs : path.dirname(abs);
  const page = statSync(abs).isDirectory() ? 'index.html' : path.basename(abs);
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml' };
  server = createServer((req, res) => {
    const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!p.startsWith(root) || !existsSync(p) || statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' });
    res.end(readFileSync(p));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}/${page}`;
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
const send = (method, params = {}) => new Promise((res, rej) => { const id = nextId++; waiting.set(id, { res: (v) => { waiting.delete(id); res(v); }, rej: (e) => { waiting.delete(id); rej(new Error(`${method}: ${e.message}`)); } }); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async (expression) => {
  for (let i = 0; ; i++) {
    try {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    } catch (e) {
      if (i >= 5 || !/navigated or closed/.test(e.message)) throw e;
      await sleep(150);
    }
  }
};
const frames = (n = 3) => evaluate(`new Promise(r => { let k = ${n}; const f = () => (--k <= 0 ? r(true) : requestAnimationFrame(f)); requestAnimationFrame(f); })`);

// ---- keys ----
const KEYS = { ArrowLeft: ['ArrowLeft', 37], ArrowUp: ['ArrowUp', 38], ArrowRight: ['ArrowRight', 39], ArrowDown: ['ArrowDown', 40],
  Space: [' ', 32], Escape: ['Escape', 27], Tab: ['Tab', 9], ShiftLeft: ['Shift', 16] };
function keyInfo(code, key) {
  if (KEYS[code]) return { key: key ?? KEYS[code][0], vk: KEYS[code][1] };
  if (/^Key[A-Z]$/.test(code)) return { key: key ?? code[3].toLowerCase(), vk: code.charCodeAt(3) };
  throw new Error(`no key info for ${code}`);
}
async function down(code, { key, repeat = false, modifiers = 0 } = {}) {
  const k = keyInfo(code, key); const printable = k.key.length === 1;
  await send('Input.dispatchKeyEvent', { type: printable ? 'keyDown' : 'rawKeyDown', code, key: k.key, windowsVirtualKeyCode: k.vk,
    text: printable ? k.key : undefined, unmodifiedText: printable ? k.key : undefined, autoRepeat: repeat, modifiers });
}
async function up(code, { key, modifiers = 0 } = {}) {
  const k = keyInfo(code, key);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: k.key, windowsVirtualKeyCode: k.vk, modifiers });
}
async function click(selector) {
  const box = await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; e.scrollIntoView({block:'nearest'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (!box) return false;
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: box.x, y: box.y, button: 'left', clickCount: 1 });
  return true;
}

let probe = false;
const dbg = () => evaluate('JSON.parse(JSON.stringify(window.__gameInput.debug()))');
const held = async () => (await dbg()).held;
const presses = async (a) => (await dbg()).presses?.[a] || 0;
const count = () => evaluate(COUNT);

try {
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 800, height: 700, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  // Chromium forks can swap the execution context during navigation; retry the
  // ready-state probe instead of failing the whole run on a transient detach.
  for (let i = 0; i < 100; i++) {
    try { if (await evaluate('document.readyState') === 'complete') break; } catch {}
    await sleep(100);
  }
  await frames(10);
  for (let i = 0; i < 50; i++) {
    probe = await evaluate('typeof window.__gameInput?.debug === "function"');
    if (probe) break;
    await sleep(100);
  }
  check(probe, 'game exposes window.__gameInput.debug()', 'use input.js with { expose: true }, or add a debug() that returns { held, presses }; page-level checks still run');
  const focused = await click(FOCUS);
  check(focused, `game element "${FOCUS}" found and clicked`, 'pass --focus with the selector of the game canvas or root element');
  await frames(3);

  if (probe) {
    // 1. hold with OS key repeat
    const p0 = await presses('right');
    await down('ArrowRight');
    for (let i = 0; i < 12; i++) { await sleep(25); await down('ArrowRight', { repeat: true }); }
    await frames(3);
    const mid = await held(); const p1 = await presses('right');
    await up('ArrowRight'); await frames(3);
    const after = await held();
    check(mid.includes('right') && p1 - p0 === 1, 'holding a key (with 12 OS repeats) is one press, held until release', 'ignore keydown events with event.repeat for "pressed"; keep the key in a held set until keyup', `presses +${p1 - p0}`);
    check(!after.includes('right'), 'releasing the key releases the action', 'remove the key from the held set on keyup', `held [${after}]`);

    // 2. layout: physical keys
    await down('KeyW', { key: 'z' }); await frames(3); const az = await held(); await up('KeyW', { key: 'z' }); await frames(2);
    await down('KeyZ', { key: 'w' }); await frames(3); const az2 = await held(); await up('KeyZ', { key: 'w' }); await frames(2);
    check(az.includes('up') && !az2.includes('up'), 'WASD uses physical keys (AZERTY: the W position works, the key labelled W does not move)', 'bind by event.code ("KeyW"), not event.key ("w")', `code KeyW/key z -> [${az}], code KeyZ/key w -> [${az2}]`);

    // 3. two directions at once
    await down('ArrowUp'); await down('ArrowLeft'); await frames(3); const diag = await held();
    await up('ArrowUp'); await up('ArrowLeft'); await frames(2);
    check(diag.includes('up') && diag.includes('left'), 'two keys at once (up + left) are both held', 'keep a set of held keys, not a single "current key"', `[${diag}]`);

    // 4. two keys on one action
    await down('ArrowLeft'); await down('KeyA'); await frames(2); await up('ArrowLeft'); await frames(3); const still = await held();
    await up('KeyA'); await frames(3); const gone = await held();
    check(still.includes('left') && !gone.includes('left'), 'two keys bound to one action: released only when both are up', 'track held keys by code and derive the action from them', `after ArrowLeft up [${still}], after A up [${gone}]`);

    // 5. focus loss
    await down('ArrowRight'); await frames(3);
    await evaluate("window.dispatchEvent(new Event('blur')); true"); await frames(3); const blurred = await held();
    await up('ArrowRight'); await frames(2);
    check(!blurred.includes('right'), 'window blur (alt-tab) releases held keys', "on window 'blur' and document 'visibilitychange' (hidden) clear the held keys", `held after blur [${blurred}]`);

    // 6. quick taps
    const t0 = await presses('action'); const c0 = COUNT ? await count() : 0;
    for (let i = 0; i < TAPS; i++) { await down('Space'); await up('Space'); await sleep(150); }
    await frames(4);
    const t1 = await presses('action'); const c1 = COUNT ? await count() : 0;
    check(t1 - t0 === TAPS, `${TAPS} quick taps (down and up inside one frame) give ${TAPS} presses`, 'queue key edges in the event handler and apply them in update(); do not only sample "is it down now"', `presses +${t1 - t0}`);
    if (COUNT) check(c1 - c0 === TAPS, `${TAPS} quick taps make the game act ${TAPS} times (${COUNT})`, 'read pressed() in the fixed-step update and make sure the edge is consumed by the first step', `+${c1 - c0}`);

    // 7. one press through a slow frame
    if (COUNT) {
      let extra = 0;
      for (let i = 0; i < 3; i++) {
        await frames(2); const b = await count();
        // stall one display frame for 70 ms, then press Space, so the next frame has to run several fixed
        // steps with the press in it (synthetic events from the page, the game's handlers see them like real keys)
        await evaluate(`new Promise((done) => requestAnimationFrame(() => {
          const t = performance.now(); while (performance.now() - t < 70) {}
          const ev = (type) => new KeyboardEvent(type, { key: ' ', code: 'Space', bubbles: true, cancelable: true });
          (document.activeElement || document.body).dispatchEvent(ev('keydown'));
          let n = 6; const f = () => { if (--n > 0) return requestAnimationFrame(f); (document.activeElement || document.body).dispatchEvent(ev('keyup')); done(true); };
          requestAnimationFrame(f);
        }))`);
        await frames(3);
        extra = Math.max(extra, (await count()) - b);
        await sleep(2100);   // let a cooldown/charge refill
      }
      check(extra === 1, 'one press during a 70 ms hitch acts once, not once per catch-up step', 'with a fixed timestep, call input.update() once per step (or clear pressed after the first step), not once per display frame', `worst +${extra}`);
    }

    // 8. typing in a text field
    const field = TEXT || (await evaluate(`(() => { const pick = [...document.querySelectorAll('input:not([type=hidden]), textarea, select, [contenteditable="true"]')].find(e => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; }); if (!pick) return null; if (!pick.id) pick.id = '__ic_field'; return '#' + pick.id; })()`));
    if (field) {
      // A pointer-locked canvas swallows coordinate clicks; release it so the
      // text field can receive focus like it would for a real user.
      await evaluate('document.exitPointerLock?.(); true');
      await click(field); await frames(2);
      const before = await dbg(); const keys = [['KeyW', 'w'], ['KeyA', 'a'], ['KeyS', 's'], ['KeyD', 'd'], ['Space', ' '], ['KeyJ', 'j']];
      let leaked = [];
      for (const [c, k] of keys) { await down(c, { key: k }); await frames(2); leaked.push(...(await held())); await up(c, { key: k }); }
      await frames(3);
      const afterT = await dbg(); const value = await evaluate(`document.querySelector(${JSON.stringify(field)}).value`);
      const newPresses = Object.keys(afterT.presses).some((a) => (afterT.presses[a] || 0) !== (before.presses[a] || 0));
      check(!leaked.length && !newPresses && value.includes('wasd j'), `typing "wasd j" in ${field} does not move the game, and the text arrives`, 'ignore key events whose target is an input, textarea, select or contenteditable', `held while typing [${[...new Set(leaked)]}], value "${value}"`);
      await click(FOCUS); await frames(2);
    } else console.log('SKIP text field check (no input on the page; pass --text SELECTOR)');
  }

  // 9. page must not scroll
  const scrollable = await evaluate('document.documentElement.scrollHeight > innerHeight + 10');
  if (scrollable) {
    await evaluate('scrollTo(0, 0); true'); await click(FOCUS); await evaluate('scrollTo(0, 0); true'); await frames(2);
    for (const c of ['ArrowDown', 'Space', 'ArrowDown']) { await down(c); await frames(2); await up(c); await frames(2); }
    await sleep(300);
    const y = await evaluate('scrollY');
    check(y === 0, 'arrow keys and Space do not scroll the page', 'call event.preventDefault() in keydown/keyup for the keys the game uses', `scrollY ${y}`);
  } else console.log('SKIP scroll check (page is not taller than the window)');

  // 10. browser keys still work
  const blocked = await evaluate(`(() => { const out = []; for (const [key, code, ctrl] of [['Tab','Tab',false],['F5','F5',false],['r','KeyR',true],['w','KeyW',true]]) {
      const e = new KeyboardEvent('keydown', { key, code, ctrlKey: ctrl, bubbles: true, cancelable: true }); (document.activeElement || document.body).dispatchEvent(e);
      if (e.defaultPrevented) out.push((ctrl ? 'Ctrl+' : '') + key); } return out; })()`);
  check(!blocked.length, 'Tab, F5, Ctrl+R and Ctrl+W are not blocked', 'only preventDefault for bound codes, and never when ctrlKey or metaKey is set', blocked.length ? `blocked ${blocked}` : '');

  if (SHOT) {
    await click(FOCUS); await down('ArrowRight'); await down('ArrowUp'); await sleep(400); await up('ArrowRight'); await up('ArrowUp');
    await down('Space'); await frames(3); await up('Space'); await frames(4);
    const r = await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(FOCUS)}) || document.body; const b = e.getBoundingClientRect(); return { x: b.x + scrollX, y: b.y + scrollY, width: b.width, height: b.height }; })()`);
    const shot = await send('Page.captureScreenshot', { format: 'png', clip: { ...r, scale: 1 } });
    writeFileSync(SHOT, Buffer.from(shot.data, 'base64'));
    console.log(`wrote ${SHOT}`);
  }
  check(!errors.length, 'no JavaScript errors on the page', 'open the console and fix the error first', errors.slice(0, 3).join(' | '));
} catch (e) {
  console.log(`ERROR ${e.message}\n${e.stack || ''}`); cleanup(); process.exit(2);
}
const passed = results.filter((r) => r.ok).length;
console.log(`${passed}/${results.length} passed`);
if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify({ url: target, passed, total: results.length, results }, null, 2));
cleanup();
process.exit(passed === results.length ? 0 : 1);
