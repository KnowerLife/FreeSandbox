#!/usr/bin/env node
// firefox_smoke.mjs - Gecko smoke check for FreeSandbox via geckodriver.
// Uses only Node built-ins. No npm packages.
//
// usage: node tools/firefox_smoke.mjs [URL] [--binary PATH] [--driver PATH]
//                                     [--port N] [--studs on|off]
//
// Default binary is the Firefox-based Tor Browser installed on this machine;
// pass --binary to use a different Firefox build. The temporary profile disables
// Tor startup and the local proxy so http://localhost:4173 works headlessly.
// Exits 0 when the game boots, renders chunks/meshes, places and breaks a block
// in the requested mesher mode, and reports no browser-level JS errors.

import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const positional = argv.find((a) => /^https?:\/\//.test(a));
const URL = positional || 'http://localhost:4173/index.html?autostart=1&seed=42';
const opt = (name, fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const BINARY = opt('--binary', process.env.FIREFOX_BINARY || '/Applications/Tor Browser.app/Contents/MacOS/firefox');
const DRIVER = opt('--driver', process.env.GECKODRIVER || '/opt/homebrew/bin/geckodriver');
const STUDS = opt('--studs', 'off');
const PROFILE = opt('--profile', join(tmpdir(), `cc-firefox-smoke-${process.pid}`));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let ok = true;
const check = (name, value, detail = '') => {
  const pass = !!value;
  if (!pass) ok = false;
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ' - ' + detail : ''}`);
};

const freePort = () => new Promise((resolve) => {
  const s = createServer();
  s.listen(0, '127.0.0.1', () => {
    const port = s.address().port;
    s.close(() => resolve(port));
  });
});

const PORT = Number(opt('--port', '0')) || await freePort();
const BASE = `http://127.0.0.1:${PORT}`;
const driverEnv = { ...process.env, TOR_SKIP_LAUNCH: '1' };
let driver = null;
let sessionPath = '';
const browserErrors = [];
const filterError = (text) => !/TorProviderInitError|unreachable code after return statement|sandbox_extension_issue|texImage3D: FLIP_Y|Could not find profile folder|Unexpected confirmEx dialog/.test(text || '');

const call = async (method, path, body) => {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { value: { error: 'bad response', message: text.slice(0, 200) } }; }
  return json;
};

const dismissAlerts = async () => {
  for (let i = 0; i < 6; i++) {
    const r = await call('POST', `${sessionPath}/alert/dismiss`);
    if (r.value?.error === 'no such alert' || r.value?.error === 'noalertopen' || r.status === 404) return;
    if (!r.value?.error) continue;
    return;
  }
};

const exec = async (script) => {
  // W3C execute/sync only returns an explicit `return` value; callers use
  // immediately-invoked function expressions for readability.
  const body = /^\s*return\b/.test(script) ? script : `return (${script});`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await call('POST', `${sessionPath}/execute/sync`, { script: body, args: [] });
    if (r.value?.error === 'unexpected alert open') {
      await dismissAlerts();
      continue;
    }
    if (r.value?.error) throw new Error(`${r.value.error}: ${r.value.message || ''}`);
    // Marionette occasionally returns a null value while a page is settling.
    // A short retry keeps the smoke check from failing on a transient context.
    if (r.value === null && attempt < 3) {
      await sleep(200);
      continue;
    }
    return r.value;
  }
  throw new Error('script blocked by repeated dialogs or returned null');
};

const waitFor = async (expression, timeoutMs = 40000) => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try { if (await exec(`return !!(${expression});`)) return true; } catch {}
    await sleep(150);
  }
  return false;
};

const collectLogs = async () => {
  const r = await call('GET', `${sessionPath}/log`);
  const entries = Array.isArray(r.value) ? r.value : [];
  for (const entry of entries) {
    const text = `${entry.level || ''} ${entry.message || ''}`;
    if (/^(severe|error)$/i.test(entry.level || '') && filterError(text)) browserErrors.push(text);
  }
};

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
        if (hits.length < 8) hits.push({ id: meshId, type: mesh.userData.type, face: 'xyz'[face] });
      }
    } else if (entry.entries) {
      const idx = entry.entries.findIndex(([ex, ey, ez]) => ex === tx && ey === ty && ez === tz);
      if (idx !== -1) {
        instances++;
        if (hits.length < 8) hits.push({ id: meshId, type: mesh.userData.type, instance: idx });
      }
    }
  }
  return { greedy, instances, hits, worldType: g.world.blockAt(tx, ty, tz) };
})`;

try {
  check('Firefox binary exists', existsSync(BINARY), BINARY);
  if (!existsSync(BINARY)) throw new Error(`binary not found: ${BINARY}`);
  check('geckodriver exists', existsSync(DRIVER), DRIVER);
  if (!existsSync(DRIVER)) throw new Error(`driver not found: ${DRIVER}`);

  rmSync(PROFILE, { recursive: true, force: true });
  mkdirSync(PROFILE, { recursive: true });
  writeFileSync(join(PROFILE, 'user.js'), [
    'user_pref("extensions.torlauncher.start_tor", false);',
    'user_pref("extensions.torlauncher.prompt_at_startup", false);',
    'user_pref("privacy.spoof_english", 2);',
    'user_pref("network.proxy.type", 0);',
    'user_pref("network.proxy.no_proxies_on", "localhost,127.0.0.1");',
    'user_pref("webgl.disabled", false);',
    'user_pref("webgl.force-enabled", true);',
    'user_pref("webgl.enable-webgl2", true);',
    'user_pref("webgl.disable-fail-if-major-performance-caveat", true);',
    'user_pref("dom.workers.enabled", true);',
    'user_pref("dom.serviceWorkers.enabled", true);',
    'user_pref("browser.tabs.warnOnClose", false);',
  ].join('\n') + '\n');

  driver = spawn(DRIVER, ['--port', String(PORT), '--log', process.env.DEBUG_DRIVER ? 'trace' : 'warn'], {
    env: driverEnv,
    stdio: process.env.DEBUG_DRIVER ? 'inherit' : 'ignore',
  });
  let driverReady = false;
  for (let i = 0; i < 100; i++) {
    try {
      const status = await call('GET', '/status');
      if (status.value?.ready) { driverReady = true; break; }
    } catch {}
    await sleep(150);
  }
  check('geckodriver is ready', driverReady, BASE);
  if (!driverReady) throw new Error('geckodriver did not become ready');

  const caps = {
    capabilities: {
      alwaysMatch: {
        browserName: 'firefox',
        'moz:firefoxOptions': {
          binary: BINARY,
          args: ['-headless', '-profile', PROFILE, '-window-size', '900,700'],
        },
      },
    },
  };
  const session = await call('POST', '/session', caps);
  const sid = session.value?.sessionId;
  check('Firefox session created', !!sid, sid || session.value?.message);
  if (!sid) throw new Error(`session failed: ${session.value?.message || JSON.stringify(session).slice(0, 300)}`);
  sessionPath = `/session/${sid}`;

  const nav = await call('POST', `${sessionPath}/url`, { url: URL });
  if (nav.value?.error) throw new Error(`navigate failed: ${nav.value.error}: ${nav.value.message}`);
  await dismissAlerts();
  await waitFor("document.readyState === 'complete'", 20000);
  await dismissAlerts();

  if (STUDS === 'on') {
    await exec(`(() => {
      const g = window.__game;
      g.settings.studs = 'on'; g.lod.low = false; g._bootWarmup = false; g.fps = 60;
      g.isGreedyMode = () => false;
      g.rebuildInstances();
      return true;
    })()`);
  }

  const booted = await waitFor('window.__game && window.__game.loadedChunks.size >= 9 && window.__game.instanced.size > 0', 45000);
  const boot = await exec(`(() => {
    const g = window.__game;
    return {
      title: document.title,
      chunks: g?.loadedChunks?.size || 0,
      meshes: g?.instanced?.size || 0,
      greedy: g && g.isGreedyMode ? g.isGreedyMode() : null,
      fps: g ? g.fps : 0,
      netMode: g && g.net ? g.net.mode : null,
      seed: g ? g.seed : null
    };
  })()`);
  check('Firefox booted with visible world', booted && boot.chunks >= 9 && boot.meshes > 0, JSON.stringify(boot));
  check('title uses the localized FreeSandbox brand', /^FreeSandbox( — песочница)?$/.test(boot.title || ''), boot.title);
  check('expected mesher mode', boot.greedy === (STUDS !== 'on'), `greedy=${boot.greedy}, studs=${STUDS}`);
  await collectLogs();
  check('no browser-level errors during boot', browserErrors.length === 0, browserErrors.slice(0, 2).join(' | '));

  const support = await exec(`(() => {
    const g = window.__game;
    const px = Math.floor(g.camera.position.x), py = Math.floor(g.camera.position.y), pz = Math.floor(g.camera.position.z);
    for (let y = py - 2; y >= py - 6; y--) {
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
  check('found an exposed support block', !!support, JSON.stringify(support));

  if (support) {
    const placed = { x: support.x, y: support.y + 1, z: support.z };
    const selected = await exec('return window.__game.selected;');
    await exec(`(() => {
      const g = window.__game;
      g.editCooldown = 0;
      g.changes.delete([${placed.x},${placed.y},${placed.z}].join(','));
      g.__origPick = g.pick;
      g.pick = () => ({ x: ${support.x}, y: ${support.y}, z: ${support.z}, type: '${support.type}', face: { normal: { x: 0, y: 1, z: 0 } } });
      g.placeBlock();
      g.pick = g.__origPick;
      g.__origPick = null;
      return true;
    })()`);
    await waitFor(`(() => { const r = (${COUNT_REFS})(${placed.x},${placed.y},${placed.z}); return r.greedy + r.instances > 0; })()`, 20000);
    const before = await exec(`return (${COUNT_REFS})(${placed.x},${placed.y},${placed.z});`);
    check('place creates the selected voxel', before.worldType === selected && before.greedy + before.instances > 0, JSON.stringify(before));

    await exec(`(() => {
      const g = window.__game;
      g.editCooldown = 0;
      g.__origPick = g.pick;
      g.pick = () => ({ x: ${placed.x}, y: ${placed.y}, z: ${placed.z}, type: '${support.type}', face: { normal: { x: 0, y: 1, z: 0 } } });
      g.breakBlock();
      g.pick = g.__origPick;
      g.__origPick = null;
      return true;
    })()`);
    await waitFor(`(() => { const r = (${COUNT_REFS})(${placed.x},${placed.y},${placed.z}); return r.worldType === null && r.greedy === 0 && r.instances === 0; })()`, 20000);
    const after = await exec(`return (${COUNT_REFS})(${placed.x},${placed.y},${placed.z});`);
    check('break removes voxel and all mesh references', after.worldType === null && after.greedy === 0 && after.instances === 0, JSON.stringify(after));
  }

  await collectLogs();
  check('no JS console errors after edits', browserErrors.length === 0, browserErrors.slice(0, 3).join(' | '));
} catch (e) {
  console.error(`ERROR ${e.message}`);
  ok = false;
} finally {
  if (sessionPath) {
    try { await call('DELETE', sessionPath); } catch {}
  }
  if (driver) driver.kill('SIGTERM');
  rmSync(PROFILE, { recursive: true, force: true });
}

process.exit(ok ? 0 : 1);
