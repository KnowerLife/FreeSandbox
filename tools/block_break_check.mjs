#!/usr/bin/env node
// block_break_check.mjs - prove that placing and breaking a voxel removes every
// mesh that rendered it (greedy quads and stud instances), in both mesher modes.
// Drives a real headless Chromium fork over CDP, with no npm dependencies.
//
// usage: node tools/block_break_check.mjs URL [--chrome PATH] [--studs on|off]
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';

const argv = process.argv.slice(2);
const opt = (name, def) => {
  const i = argv.indexOf(name);
  if (i < 0) return def;
  const v = argv[i + 1];
  argv.splice(i, 2);
  return v;
};
const CHROME = opt('--chrome', process.env.CHROME || '/Applications/Yandex.app/Contents/MacOS/Yandex');
const STUDS = opt('--studs', 'off');
const URL = argv[0] || 'http://localhost:4173/index.html?autostart=1&seed=42';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const profile = mkdtempSync(`${tmpdir()}/block-break-`);
let chrome;
const cleanup = () => {
  try { chrome?.kill('SIGKILL'); } catch {}
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
};
const die = (msg) => { console.error(`ERROR ${msg}`); cleanup(); process.exit(2); };

chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--window-size=900,700',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: 'ignore' });
await sleep(350);

let port;
for (let i = 0; i < 100 && !port; i++) {
  try { port = readFileSync(`${profile}/DevToolsActivePort`, 'utf8').split('\n')[0]; } catch { await sleep(100); }
}
if (!port) die('browser did not start');
const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const ws = new WebSocket(pages.find((p) => p.type === 'page').webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let nextId = 1;
const waiting = new Map();
const errors = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && waiting.has(d.id)) {
    const { res, rej } = waiting.get(d.id);
    waiting.delete(d.id);
    d.error ? rej(new Error(d.error.message)) : res(d.result);
  }
  if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') {
    errors.push(d.params.args.map((a) => a.value ?? a.description).join(' '));
  }
};
const send = (method, params = {}) => new Promise((res, rej) => {
  const id = nextId++;
  waiting.set(id, {
    res: (v) => { waiting.delete(id); res(v); },
    rej: (e) => { waiting.delete(id); rej(new Error(`${method}: ${e.message}`)); },
  });
  ws.send(JSON.stringify({ id, method, params }));
});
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
const settle = async () => {
  for (let i = 0; i < 60; i++) {
    const busy = await evaluate('(window.__game.meshPending?.size || 0) + (window.__game._meshRetry?.size || 0)');
    if (!busy) break;
    await sleep(100);
  }
  await frames(12);
};
const waitFor = async (expression, timeoutMs = 8000) => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await evaluate(expression)) return true;
    await sleep(100);
  }
  return false;
};

// Count every mesh that visually references the voxel under test.
const COUNT_REFS = `((tx, ty, tz) => {
  const g = window.__game;
  let greedy = 0;
  let instances = 0;
  const hits = [];
  for (const [meshId, entry] of g.instanced.entries()) {
    const mesh = entry.mesh;
    if (entry.greedy && mesh?.geometry) {
      const pos = mesh.geometry.getAttribute('position');
      const norm = mesh.geometry.getAttribute('normal');
      if (!pos || !norm) continue;
      for (let i = 0; i < pos.count; i += 4) {
        const nx = norm.getX(i), ny = norm.getY(i), nz = norm.getZ(i);
        const ax = pos.getX(i), ay = pos.getY(i), az = pos.getZ(i);
        const bx = pos.getX(i + 2), by = pos.getY(i + 2), bz = pos.getZ(i + 2);
        const lo = [Math.min(ax, bx), Math.min(ay, by), Math.min(az, bz)];
        const hi = [Math.max(ax, bx), Math.max(ay, by), Math.max(az, bz)];
        const center = [tx + 0.5, ty + 0.5, tz + 0.5];
        let face = -1, plane = 0;
        if (Math.abs(nx) > 0.5) { face = 0; plane = nx > 0 ? tx + 1 : tx; }
        else if (Math.abs(ny) > 0.5) { face = 1; plane = ny > 0 ? ty + 1 : ty; }
        else if (Math.abs(nz) > 0.5) { face = 2; plane = nz > 0 ? tz + 1 : tz; }
        if (face < 0) continue;
        if (Math.abs([ax, ay, az][face] - plane) > 1e-4) continue;
        let covers = true;
        for (let a = 0; a < 3; a++) {
          if (a === face) continue;
          if (center[a] < lo[a] - 1e-4 || center[a] > hi[a] + 1e-4) { covers = false; break; }
        }
        if (!covers) continue;
        greedy++;
        if (hits.length < 8) hits.push({ id: meshId, type: mesh.userData.type, section: mesh.userData.section,
          face: 'xyz'[face], normal: [nx, ny, nz], vertex: [ax, ay, az] });
      }
    } else if (entry.entries) {
      const idx = entry.entries.findIndex(([ex, ey, ez]) => ex === tx && ey === ty && ez === tz);
      if (idx !== -1) {
        instances++;
        if (hits.length < 8) hits.push({ id: meshId, type: mesh.userData.type, instance: idx });
      }
    }
  }
  return { greedy, instances, hits, chunks: g.loadedChunks.size, meshes: g.instanced.size,
    worldType: g.world.blocks.get([tx,ty,tz].join(',')) || null, greedyMode: g.isGreedyMode() };
})`;

let ok = true;
const check = (value, name, detail = '') => {
  if (!value) ok = false;
  console.log(`${value ? 'PASS' : 'FAIL'} ${name}${detail ? ' - ' + detail : ''}`);
};

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 900, height: 700, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: URL });
  for (let i = 0; i < 120; i++) {
    try { if (await evaluate('document.readyState') === 'complete') break; } catch {}
    await sleep(100);
  }
  for (let i = 0; i < 120; i++) {
    const ready = await evaluate('!!window.__game && window.__game.loadedChunks.size >= 9 && window.__game.instanced.size > 0');
    if (ready) break;
    await sleep(100);
  }
  await settle();
  if (STUDS === 'on') {
    await evaluate(`(() => {
      const g = window.__game;
      g.settings.studs = 'on'; g.lod.low = false; g._bootWarmup = false; g.fps = 60;
      // Headless FPS can dip below 30, which would silently switch the game
      // back to greedy meshes. Pin the mode so the stud rebuild path is tested.
      g.isGreedyMode = () => false;
      g.rebuildInstances();
      return true;
    })()`);
    for (let i = 0; i < 120; i++) {
      const ready = await evaluate('window.__game.loadedChunks.size >= 9 && window.__game.instanced.size > 0');
      if (ready) break;
      await sleep(100);
    }
    await settle();
  }
  const boot = await evaluate('({ chunks: window.__game.loadedChunks.size, meshes: window.__game.instanced.size, greedy: window.__game.isGreedyMode(), fps: window.__game.fps })');
  check(boot.chunks >= 9 && boot.meshes > 0 && boot.greedy === (STUDS !== 'on'),
    'game booted in the expected mesher mode with chunks and meshes', JSON.stringify(boot));

  // Pick an exposed solid block near the player without depending on camera aim.
  const support = await evaluate(`(() => {
    const g = window.__game;
    const px = Math.floor(g.camera.position.x), py = Math.floor(g.camera.position.y), pz = Math.floor(g.camera.position.z);
    for (let y = py - 2; y >= py - 6; y--) {
      // Keep the placed voxel outside the player's collision box.
      for (let r = 3; r <= 5; r++) for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const x = px + dx, z = pz + dz;
        const type = g.world.blockAt(x, y, z);
        const def = g.blockById[type];
        if (!def || def.solid === false || def.transparent) continue;
        if (g.world.blockAt(x, y + 1, z)) continue;
        return { x, y, z, type };
      }
    }
    return null;
  })()`);
  check(!!support, 'found an exposed solid support block', JSON.stringify(support));
  if (!support) throw new Error('no support block');
  const placed = { x: support.x, y: support.y + 1, z: support.z };
  const selected = await evaluate('window.__game.selected');

  const patchPick = `(hit) => { const g = window.__game; g.__origPick = g.pick; g.pick = () => hit; }`;
  const restorePick = `(() => { const g = window.__game; if (g.__origPick) { g.pick = g.__origPick; g.__origPick = null; } return true; })()`;
  await evaluate(`(() => {
    const g = window.__game;
    g.editCooldown = 0;
    g.changes.delete([${placed.x},${placed.y},${placed.z}].join(','));
    (${patchPick})({ x: ${support.x}, y: ${support.y}, z: ${support.z}, type: '${support.type}', face: { normal: { x: 0, y: 1, z: 0 } } });
    g.placeBlock();
    (${restorePick});
    return true;
  })()`);
  await settle();
  const placedRefs = `${COUNT_REFS}(${placed.x},${placed.y},${placed.z})`;
  await waitFor(`(() => { const r = ${placedRefs}; return r.greedy + r.instances > 0; })()`);
  const before = await evaluate(placedRefs);
  check(before.worldType === selected, 'block exists after place', JSON.stringify(before));
  check(before.greedy + before.instances > 0, 'placed block is visibly rendered', JSON.stringify(before));

  await evaluate(`(() => {
    const g = window.__game;
    g.editCooldown = 0;
    (${patchPick})({ x: ${placed.x}, y: ${placed.y}, z: ${placed.z}, type: '${support.type}', face: { normal: { x: 0, y: 1, z: 0 } } });
    g.breakBlock();
    (${restorePick});
    return true;
  })()`);
  await settle();
  await waitFor(`(() => { const r = ${placedRefs}; return r.worldType === null && r.greedy === 0 && r.instances === 0; })()`);
  const after = await evaluate(placedRefs);
  check(after.worldType === null, 'voxel is air after break', JSON.stringify(after));
  check(after.greedy === 0, 'no greedy quad is still owned by the broken voxel', JSON.stringify(after));
  check(after.instances === 0, 'no stud instance still references the broken voxel', JSON.stringify(after));
  check(errors.length === 0, 'no JS console errors', errors.slice(0, 3).join(' | '));
} catch (e) {
  console.error(`ERROR ${e.message}`);
  ok = false;
} finally {
  cleanup();
}
process.exit(ok ? 0 : 1);
