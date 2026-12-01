#!/usr/bin/env node
// perf_budget_check.mjs - fixed low-end mobile frame-budget harness.
// No npm packages: Node 22+ built-in WebSocket + CDP. Defaults to Yandex on macOS.
//
// usage:
//   node tools/perf_budget_check.mjs [--url URL] [--chrome PATH] [--json FILE]
//                                    [--label NAME] [--rate N] [--frames N]
// Exit 0 when p95/median main-thread frame work <= 33.3/25ms, culling is active and no JS errors.
// rAF interval is reported for context: headless SwiftShader compositor pacing is not a CPU budget.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (name, def) => { const i = argv.indexOf(name); if (i < 0) return def; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const URL_TARGET = opt('--url', 'http://127.0.0.1:4173/index.html?autostart=1&seed=1337');
const CHROME = opt('--chrome', process.env.CHROME || '/Applications/Yandex.app/Contents/MacOS/Yandex');
const JSON_OUT = opt('--json', '');
const LABEL = opt('--label', 'run');
const RATE = Number(opt('--rate', '4'));
const FRAMES = Number(opt('--frames', '240'));
// Optional CDP-side patch for A/B diagnostics, e.g. disabling renderer.render
// to separate browser compositing cost from game JavaScript work.
const PATCH = opt('--patch', '');
// Optional scene setup expression injected immediately before measurement.
// When present it replaces the default respawn-to-spawn pose, so a full-feature
// scene (settlement/mobs/underground) can be measured instead of the quiet one.
const SETUP = opt('--setup', '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = { label: LABEL, url: URL_TARGET, cpuRate: RATE, frames: FRAMES, errors: [], checks: [] };
const check = (ok, name, detail = '', fix = '') => {
  results.checks.push({ ok: !!ok, name, detail, fix });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` - ${detail}` : ''}${ok ? '' : `\n     fix: ${fix}`}`);
};

const candidates = [CHROME, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
const profile = mkdtempSync(path.join(tmpdir(), 'cc-perf-'));
let browser;
for (const bin of candidates) {
  if (!existsSync(bin) && bin.includes('/')) continue;
  try {
    browser = spawn(bin, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
      '--no-first-run', '--no-default-browser-check', '--window-size=390,844',
      '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-sandbox', 'about:blank'],
    { stdio: 'ignore' });
    await new Promise((res, rej) => { browser.once('error', rej); setTimeout(res, 350); });
    if (browser && !browser.killed) break;
  } catch { browser = null; }
}
if (!browser) { console.log(`ERROR browser not found: ${candidates.join(', ')}`); process.exit(2); }

function cleanup() { try { browser?.kill('SIGKILL'); } catch {} try { rmSync(profile, { recursive: true, force: true }); } catch {} }
let port = null;
for (let i = 0; i < 120 && !port; i++) {
  const f = path.join(profile, 'DevToolsActivePort');
  if (existsSync(f)) port = readFileSync(f, 'utf8').split('\n')[0];
  else await sleep(100);
}
if (!port) { console.log('ERROR browser did not expose DevTools port'); cleanup(); process.exit(2); }

const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = pages.find((p) => p.type === 'page');
if (!page) { console.log('ERROR no page target'); cleanup(); process.exit(2); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let nextId = 1;
const waiting = new Map();
ws.onmessage = (ev) => {
  const d = JSON.parse(ev.data);
  if (d.id && waiting.has(d.id)) {
    const { res, rej } = waiting.get(d.id);
    waiting.delete(d.id);
    d.error ? rej(new Error(d.error.message)) : res(d.result);
  }
  if (d.method === 'Runtime.exceptionThrown') {
    const text = d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text || 'exception';
    results.errors.push(text);
  }
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') {
    results.errors.push(d.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
  }
};
const send = (method, params = {}) => new Promise((res, rej) => {
  const id = nextId++;
  waiting.set(id, { res, rej });
  ws.send(JSON.stringify({ id, method, params }));
}).catch((e) => { throw new Error(`${method}: ${e.message}`); });
const evaluate = async (expression) => {
  for (let i = 0; ; i++) {
    try {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    } catch (e) {
      if (i >= 5 || !/navigated or closed|Execution context was destroyed/.test(e.message)) throw e;
      await sleep(150);
    }
  }
};

const scenario = `(() => {
  const g = window.__game;
  if (!g || !g.running) throw new Error('game not running');
  const setup = () => { ${SETUP} };
  const frames = ${FRAMES};
  const perSegment = Math.floor(frames / 3);
  const read = () => {
    const info = g.renderer?.info?.render || {};
    let visible = 0, total = 0, visibleGroups = 0, totalGroups = 0;
    let reasons = { frustum: 0, distance: 0, visible: 0 };
    for (const entry of g.instanced?.values?.() || []) {
      const mesh = entry.mesh;
      const groups = mesh?.geometry?.groups?.length || 1;
      total++; totalGroups += groups;
      if (mesh?.visible) { visible++; visibleGroups += groups; } else reasons.distance++;
    }
    const perf = window.__perf?.snapshot?.();
    if (perf?.cull) reasons = { frustum: perf.cull.frustum || 0, distance: perf.cull.distance || 0, visible: perf.cull.visible || 0 };
    return {
      drawCalls: info.calls || 0,
      triangles: info.triangles || 0,
      visibleSections: perf?.visibleSections ?? visible,
      totalSections: perf?.totalSections ?? total,
      visibleGroups,
      totalGroups,
      reasons,
      perfAvailable: !!window.__perf,
      oldGateSkips: perf?.oldGateSkips ?? null,
      workMs: perf?.workMs ?? null,
      stageMs: perf?.stageMs || null,
    };
  };
  return new Promise((resolve) => {
    const samples = [];
    g.controls.forward = g.controls.back = g.controls.left = g.controls.right = false;
    g.controls.jump = g.controls.sprint = false;
    g.yaw = 0; g.pitch = 0;
    g.respawnPlayer?.('Perf probe');
    setup();
    window.__perf?.reset?.();
    let phase = 0, left = perSegment, last = 0;
    const step = (now) => {
      if (!last) { last = now; requestAnimationFrame(step); return; }
      const dt = now - last; last = now;
      if (phase === 1) g.controls.right = true;
      if (phase === 2) { g.controls.right = false; g.yaw += Math.PI / perSegment; }
      if (left > 4 && dt < 500) samples.push({ dt, ...read() });
      if (--left <= 0) {
        phase++;
        left = perSegment;
        if (phase >= 3) {
          g.controls.forward = g.controls.back = g.controls.left = g.controls.right = false;
          const stageData = {};
          for (const [name, s] of Object.entries(window.__perf?.stages || {})) {
            stageData[name] = { count: s.count, total: s.total, max: s.max, samples: s.samples.slice() };
          }
          resolve({ samples, stages: stageData });
          return;
        }
      }
      requestAnimationFrame(step);
    };
    // Warm up after pose reset so mesh/chunk work does not pollute samples.
    let warm = 45;
    const warmStep = () => (--warm <= 0 ? requestAnimationFrame(step) : requestAnimationFrame(warmStep));
    requestAnimationFrame(warmStep);
  });
})()`;

function summarize(samples) {
  const sorted = samples.map((s) => s.dt).sort((a, b) => a - b);
  const at = (q) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1)))] : 0;
  const work = samples.map((s) => Number(s.workMs)).filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
  const workAt = (q) => work.length ? work[Math.min(work.length - 1, Math.floor(q * (work.length - 1)))] : at(q);
  const avg = (key) => samples.length ? samples.reduce((sum, s) => sum + (Number(s[key]) || 0), 0) / samples.length : 0;
  return {
    samples: samples.length,
    p50Ms: +at(0.5).toFixed(2),
    p95Ms: +at(0.95).toFixed(2),
    maxMs: +(sorted.at(-1) || 0).toFixed(2),
    fpsFromP50: +(1000 / Math.max(1, at(0.5))).toFixed(1),
    fpsFromP95: +(1000 / Math.max(1, at(0.95))).toFixed(1),
    p50WorkMs: +workAt(0.5).toFixed(2),
    p95WorkMs: +workAt(0.95).toFixed(2),
    maxWorkMs: +(work.at(-1) || 0).toFixed(2),
    drawCalls: +avg('drawCalls').toFixed(1),
    triangles: +avg('triangles').toFixed(0),
    visibleSections: +avg('visibleSections').toFixed(1),
    totalSections: +avg('totalSections').toFixed(1),
    visibleGroups: +avg('visibleGroups').toFixed(1),
    totalGroups: +avg('totalGroups').toFixed(1),
    cull: samples.at(-1)?.reasons || { frustum: 0, distance: 0, visible: 0 },
    perfAvailable: !!samples.at(-1)?.perfAvailable,
    oldGateSkips: samples.at(-1)?.oldGateSkips ?? null,
  };
}

function summarizeStages(stages) {
  const out = {};
  for (const [name, s] of Object.entries(stages || {})) {
    const sorted = (s.samples || []).slice().sort((a, b) => a - b);
    const at = (q) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1)))] : 0;
    out[name] = {
      count: s.count,
      avgMs: +(s.total / Math.max(1, s.count)).toFixed(2),
      p50Ms: +at(0.5).toFixed(2),
      p95Ms: +at(0.95).toFixed(2),
      maxMs: +s.max.toFixed(2),
    };
  }
  return out;
}

let exitCode = 0;
try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await send('Page.navigate', { url: URL_TARGET });
  for (let i = 0; i < 150; i++) {
    try { if (await evaluate('document.readyState') === 'complete') break; } catch {}
    await sleep(100);
  }
  let ready = false;
  for (let i = 0; i < 150; i++) {
    ready = await evaluate('!!(window.__game?.running && window.__game.loadedChunks?.size >= 9 && (window.__game.meshPending?.size || 0) <= 2)');
    if (ready) break;
    await sleep(100);
  }
  check(ready, 'game booted with spawn chunks and idle mesh queue', `chunks=${await evaluate('window.__game?.loadedChunks?.size ?? 0')}`);

  if (PATCH) {
    const patched = await evaluate(`(() => { ${PATCH}; return true; })()`);
    check(patched, 'applied CDP perf patch', PATCH.slice(0, 120), 'check --patch expression');
  }
  await send('Emulation.setCPUThrottlingRate', { rate: RATE });
  await sleep(1500);
  const { samples, stages } = await evaluate(scenario);
  await send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const summary = summarize(samples);
  summary.stages = summarizeStages(stages);
  results.summary = summary;
  console.log(JSON.stringify(summary, null, 2));
  results.slowFrames = samples.slice().sort((a, b) => (b.workMs || b.dt) - (a.workMs || a.dt)).slice(0, 8).map((s) => ({
    intervalMs: +s.dt.toFixed(1), workMs: +(s.workMs ?? s.dt).toFixed(1), stages: s.stageMs,
  }));
  console.log(`Headless rAF interval: p50 ${summary.p50Ms} ms, p95 ${summary.p95Ms} ms (compositor-paced, not a CPU budget gate)`);
  if (summary.p95WorkMs > 33.3) console.log('Slow frames:', JSON.stringify(results.slowFrames.slice(0, 5), null, 2));
  check(samples.length >= FRAMES - 20, 'collected enough measured frames', `${samples.length}/${FRAMES}`, 'increase warmup or reduce scenario frame count');
  check(summary.p95WorkMs <= 33.3, 'p95 main-thread frame work <= 33.3 ms', `${summary.p95WorkMs} ms`, 'profile __perf.stages; reduce per-frame work');
  check(summary.p50WorkMs <= 25, 'median main-thread frame work <= 25 ms', `${summary.p50WorkMs} ms`, 'profile hot loop; reduce per-frame work');
  check(summary.visibleSections < summary.totalSections * 0.75, 'culling measurably reduces visible sections', `${summary.visibleSections}/${summary.totalSections}`, 'verify SectionVisibility uses the final camera pose');
  check(results.errors.length === 0, 'no JS errors', results.errors.slice(0, 3).join(' | '), 'fix runtime errors before claiming a perf pass');
  if (!summary.perfAvailable) console.log('NOTE baseline mode: window.__perf is not exposed yet; cull reasons are estimated from mesh.visible.');
  exitCode = results.checks.every((c) => c.ok) ? 0 : 1;
} catch (e) {
  console.log(`ERROR ${e.stack || e.message || e}`);
  results.error = String(e?.message || e);
  exitCode = 2;
} finally {
  try { ws.close(); } catch {}
  cleanup();
}

if (JSON_OUT) {
  const targetPath = path.resolve(JSON_OUT);
  mkdirSync(path.dirname(targetPath), { recursive: true });
  writeFileSync(targetPath, JSON.stringify(results, null, 2) + '\n');
  console.log(`Wrote ${targetPath}`);
}
process.exit(exitCode);
