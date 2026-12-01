#!/usr/bin/env node
// Fresh-profile visual meshing probe (diagnostic only, no source changes).
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const URL = process.argv[2] || 'http://localhost:4173/index.html?autostart=1&seed=1337';
const CHROME = process.env.CHROME || '/Applications/Yandex.app/Contents/MacOS/Yandex';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = path.join(tmpdir(), `cc-debug-visual-${process.pid}`);
let chrome;
const cleanup = () => {
  try { chrome?.kill('SIGKILL'); } catch {}
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
};
process.on('exit', cleanup);
if (!existsSync(CHROME)) { console.error('Chrome not found', CHROME); process.exit(2); }
rmSync(profile, { recursive: true, force: true });
mkdirSync(profile, { recursive: true });
chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--window-size=1280,720',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: 'ignore' });
let port;
for (let i = 0; i < 300 && !port; i++) {
  const f = path.join(profile, 'DevToolsActivePort');
  if (existsSync(f)) port = readFileSync(f, 'utf8').split('\n')[0]; else await sleep(100);
}
if (!port) { console.error('Chrome did not start'); cleanup(); process.exit(2); }
const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const ws = new WebSocket(pages.find((p) => p.type === 'page').webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let nextId = 1;
const waiting = new Map();
const browserErrors = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.method === 'Runtime.exceptionThrown') {
    browserErrors.push(d.params?.exceptionDetails?.exception?.description || d.params?.exceptionDetails?.text || 'exception');
  }
  if (d.method === 'Runtime.consoleAPICalled' && d.params?.type === 'error') {
    browserErrors.push((d.params.args || []).map((a) => a.value || a.description || '').join(' '));
  }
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
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};
const waitFor = async (expr, tries = 300) => {
  for (let i = 0; i < tries; i++) {
    try { if (await evaluate(expr)) return true; } catch {}
    await sleep(100);
  }
  return false;
};
try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: URL });
  const booted = await waitFor("!!window.__game && window.__game.running && window.__game.loadedChunks.size >= 18", 900);
  if (!booted) {
    const state = await evaluate(`({hasGame: !!window.__game, running: !!window.__game?.running, loaded: window.__game?.loadedChunks?.size || 0, seed: window.__game?.seed || null, errors: window.__errors || []})`).catch((e) => ({ evalError: String(e) }));
    throw new Error(`game boot timeout ${JSON.stringify(state)} browserErrors=${JSON.stringify(browserErrors.slice(0, 10))}`);
  }
  await sleep(800);
  const probe = await evaluate(`(async()=>{
    const g = window.__game;
    const gen = await import('./src/world/generate.js?v=148a');
    const cm = g.world.chunkManager;
    const ck = '-1,-1';
    const ch = cm.loaded.get(ck);
    const fresh = gen.generateChunk(-1,-1,g.seed,24,16,-32);
    const coords = [[-9,-6,-15],[-9,0,-15],[-9,6,-15],[-9,10,-15],[-9,-6,-16],[-9,6,-16],[-9,10,-16],[-9,20,-16]];
    const rows = coords.map(([x,y,z]) => ({
      x,y,z,
      loaded: ch?.voxel.get(x,y,z) ?? null,
      fresh: fresh.blocks.get(x+','+y+','+z) ?? null,
      world: g.world.blockAt(x,y,z),
    }));
    let tall = 0, tallSamples = [];
    for (const [id, entry] of g.instanced.entries()) {
      if (!entry.greedy) continue;
      const pos = entry.mesh.geometry.attributes.position.array;
      for (let i=0;i<pos.length;i+=12) {
        let lo=Infinity, hi=-Infinity;
        for (let k=0;k<4;k++) { const y=pos[i+k*3+1]; if(y<lo)lo=y; if(y>hi)hi=y; }
        if (hi-lo > 8) {
          tall++;
          if (tallSamples.length < 8) tallSamples.push({
            id, type: entry.mesh.userData.type, section: entry.mesh.userData.section,
            lo, hi, x: pos[i], z: pos[i+2], nz: entry.mesh.geometry.attributes.normal.array[i+2],
          });
        }
      }
    }
    const ids = Array.from(g.instanced.keys()).filter(k => k.includes(':s'));
    const entries = ch ? ch.toEntries() : [];
    const byY = {};
    const byType = {};
    let minYSeen = Infinity, maxYSeen = -Infinity;
    for (const [k, t] of entries) {
      const y = Number(k.split(',')[1]);
      byY[y] = (byY[y] || 0) + 1;
      byType[t] = (byType[t] || 0) + 1;
      if (y < minYSeen) minYSeen = y;
      if (y > maxYSeen) maxYSeen = y;
    }
    const st = await import('./src/world/storage.js?v=148a');
    const cached = await st.idbGetChunk(g.seed, -1, -1);
    return {
      seed: g.seed,
      chunks: g.loadedChunks.size,
      meshes: g.instanced.size,
      changes: g.changes.size,
      worker: !!cm.worker,
      chunk: ch ? { cx: ch.cx, cz: ch.cz, minY: ch.voxel.minY, height: ch.height, deepHeight: ch.voxel.deepHeight, entries: entries.length, minYSeen, maxYSeen } : null,
      byY: Object.fromEntries(Object.entries(byY).sort((a,b)=>Number(a[0])-Number(b[0]))),
      byType,
      cached: cached ? { len: cached.length, minY: Math.min(...cached.map(e=>Number(e[0].split(',')[1]))), maxY: Math.max(...cached.map(e=>Number(e[0].split(',')[1]))) } : null,
      freshEntries: fresh.blocks.size,
      rows,
      tall,
      tallSamples,
      sectionMeshCount: ids.filter(k => !k.endsWith(':s-1:')).length,
      fullMeshCount: ids.filter(k => k.endsWith(':s-1:')).length,
      idSample: ids.slice(0, 12),
    };
  })()`);
  console.log(JSON.stringify(probe, null, 2));
} finally {
  try { ws.close(); } catch {}
  cleanup();
}
