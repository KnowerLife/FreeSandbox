#!/usr/bin/env node
// First/third-person camera regression: verifies the HUD display state and that
// small world-space movement produces a smooth rendered camera in third person.
// Node built-ins plus the vendored game over CDP; no npm packages or build step.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const URL_TARGET = process.argv[2] || 'http://localhost:4173/index.html?autostart=1&seed=1337';
const CHROME = process.env.CHROME || '/Applications/Yandex.app/Contents/MacOS/Yandex';
const jsonArg = process.argv.indexOf('--json');
const JSON_OUT = jsonArg >= 0 && process.argv[jsonArg + 1] ? process.argv[jsonArg + 1] : null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (ok, name, detail = '') => {
  results.push({ ok: !!ok, name, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` - ${detail}` : ''}`);
  return !!ok;
};

const profile = mkdtempSync(path.join(tmpdir(), 'cc-camera-'));
let chrome;
const cleanup = () => {
  try { chrome?.kill('SIGKILL'); } catch {}
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
};
chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--window-size=1280,720',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: 'ignore' });

let port;
for (let i = 0; i < 150 && !port; i++) {
  const f = path.join(profile, 'DevToolsActivePort');
  if (existsSync(f)) port = readFileSync(f, 'utf8').split('\n')[0]; else await sleep(100);
}
if (!port) { console.log('ERROR Chrome did not start'); cleanup(); process.exit(2); }

const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const ws = new WebSocket(pages.find((p) => p.type === 'page').webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let nextId = 1;
const waiting = new Map();
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && waiting.has(d.id)) {
    const { res, rej } = waiting.get(d.id);
    waiting.delete(d.id);
    d.error ? rej(new Error(d.error.message)) : res(d.result);
  }
};
const send = (method, params = {}) => new Promise((res, rej) => {
  const id = nextId++;
  waiting.set(id, { res, rej: (e) => rej(new Error(`${method}: ${e.message}`)) });
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) => {
  for (let i = 0; ; i++) {
    try {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    } catch (e) {
      if (i >= 8 || !/navigated or closed|Execution context was destroyed/.test(e.message)) throw e;
      await sleep(150);
    }
  }
};
const waitFor = async (expr, tries = 200) => {
  for (let i = 0; i < tries; i++) {
    try { if (await evaluate(expr)) return true; } catch {}
    await sleep(100);
  }
  return false;
};
const frames = (n = 4) => evaluate(`new Promise(r => { let k = ${n}; const f = () => (--k <= 0 ? r(true) : requestAnimationFrame(f)); requestAnimationFrame(f); })`);

let exitCode = 0;
try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.navigate', { url: URL_TARGET });
  await waitFor('!!navigator.serviceWorker?.controller');
  await sleep(500);
  check(await waitFor("document.readyState === 'complete' && !!window.__game?.running"), 'game booted for camera check');

  // Freeze the simulation above terrain so only the camera controller moves.
  await evaluate(`(() => {
    const g = window.__game;
    g.paused = true;
    g.playerState.x = 0; g.playerState.y = 20; g.playerState.z = 0;
    g.playerState.vx = g.playerState.vy = g.playerState.vz = 0;
    g._lastChunkX = g._lastChunkZ = g._lastChunkY = null;
    g.updateChunks(true, 8);
    g.cameraRig?.reset();
    return true;
  })()`);
  await frames(8);

  const first = await evaluate(`(() => {
    const g = window.__game;
    const eye = g.getEyePosition();
    const cross = document.getElementById('crosshair');
    const reticle = document.getElementById('worldReticle');
    return {
      mode: g.cameraRig?.mode,
      delta: +Math.hypot(g.camera.position.x - eye.x, g.camera.position.y - eye.y, g.camera.position.z - eye.z).toFixed(3),
      crosshair: !!cross && !cross.classList.contains('hidden'),
      reticle: !!reticle && !reticle.classList.contains('hidden'),
      avatar: !!g.avatarRig?.group?.visible,
      button: document.getElementById('viewBtn')?.textContent,
    };
  })()`);
  check(first.mode === 'first' && first.delta < 0.05 && first.crosshair && !first.reticle && !first.avatar,
    'first person renders at the eye with crosshair only',
    JSON.stringify(first));

  await evaluate("document.getElementById('viewBtn').click(); true");
  await frames(10);
  const third = await evaluate(`(() => {
    const g = window.__game;
    const eye = g.getEyePosition();
    const cross = document.getElementById('crosshair');
    const reticle = document.getElementById('worldReticle');
    return {
      mode: g.cameraRig?.mode,
      distance: +g.camera.position.distanceTo(eye).toFixed(3),
      rigDistance: g.cameraRig?.debug?.().distance,
      crosshair: !!cross && !cross.classList.contains('hidden'),
      reticle: !!reticle && !reticle.classList.contains('hidden'),
      avatar: !!g.avatarRig?.group?.visible,
      button: document.getElementById('viewBtn')?.textContent,
    };
  })()`);
  check(third.mode === 'third' && third.avatar && !third.crosshair && third.reticle && third.button === 'First',
    'third person shows the avatar and world reticle',
    JSON.stringify(third));
  check(third.distance > 0.5 && third.distance <= 4.25,
    'third person camera sits behind the player at the configured distance',
    `${third.distance} units`);

  const motion = await evaluate(`new Promise((resolve) => {
    const g = window.__game;
    const samples = [];
    let i = 0;
    const step = () => {
      g.playerState.x += 0.03;
      const eye = g.getEyePosition();
      samples.push({
        eye: [eye.x, eye.y, eye.z],
        camera: [g.camera.position.x, g.camera.position.y, g.camera.position.z],
        distance: g.camera.position.distanceTo(eye),
        rigDistance: g.cameraRig?.debug?.().distance,
      });
      if (++i >= 40) return resolve(samples);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  })`);
  let maxStep = 0;
  let minD = Infinity, maxD = 0;
  for (let i = 0; i < motion.length; i++) {
    const s = motion[i];
    minD = Math.min(minD, s.distance); maxD = Math.max(maxD, s.distance);
    if (i) {
      const a = motion[i - 1].camera, b = s.camera;
      maxStep = Math.max(maxStep, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
    }
  }
  check(maxStep < 0.25 && minD > 0.5 && maxD <= 4.25,
    'third person camera follows small moves with no image jump',
    `maxStep=${maxStep.toFixed(3)}, distance=${minD.toFixed(2)}..${maxD.toFixed(2)}`);

  const restored = await evaluate(`(() => {
    const g = window.__game;
    g.playerState.x = 0; g.playerState.y = 20; g.playerState.z = 0;
    g.cameraRig?.reset();
    return true;
  })()`);
  await frames(4);
  await evaluate("document.getElementById('viewBtn').click(); true");
  await frames(6);
  const back = await evaluate(`(() => {
    const g = window.__game;
    const eye = g.getEyePosition();
    const cross = document.getElementById('crosshair');
    const reticle = document.getElementById('worldReticle');
    return {
      mode: g.cameraRig?.mode,
      delta: +Math.hypot(g.camera.position.x - eye.x, g.camera.position.y - eye.y, g.camera.position.z - eye.z).toFixed(3),
      crosshair: !!cross && !cross.classList.contains('hidden'),
      reticle: !!reticle && !reticle.classList.contains('hidden'),
      avatar: !!g.avatarRig?.group?.visible,
      button: document.getElementById('viewBtn')?.textContent,
    };
  })()`);
  check(restored && back.mode === 'first' && back.delta < 0.05 && back.crosshair && !back.reticle && !back.avatar && back.button === 'Third',
    'switching back to first person restores the eye and HUD',
    JSON.stringify(back));
} catch (e) {
  exitCode = 2;
  console.log(`ERROR ${e.stack || e.message || e}`);
} finally {
  if (results.some((r) => !r.ok)) exitCode = 1;
  if (JSON_OUT) {
    writeFileSync(JSON_OUT, JSON.stringify({ url: URL_TARGET, results }, null, 2) + '\n');
    console.log(`ARTIFACT ${JSON_OUT}`);
  }
  ws.close();
  cleanup();
}
process.exit(exitCode);
