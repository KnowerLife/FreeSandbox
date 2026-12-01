#!/usr/bin/env node
// v147_screenshots.mjs - deterministic visual evidence for the v147 feature set.
// Drives the real game in headless Chrome over the DevTools protocol, captures
// named screenshots and records the measured state behind each one. Node
// built-ins only: no npm packages, no build step.
//
// usage: node tools/v147_screenshots.mjs [URL] [--tag TAG] [--out DIR]
//
// The static server must already be running. Default URL targets localhost:4173.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const argv = process.argv.slice(2);
const positional = argv.find((a) => /^https?:\/\//.test(a));
const URL = positional || 'http://localhost:4173/index.html?autostart=1&seed=1337';
const opt = (name, fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const CHROME = process.env.CHROME || '/Applications/Yandex.app/Contents/MacOS/Yandex';
const swText = readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const swVersion = swText.match(/(?:const\s+)?VERSION\s*=\s*['"]([^'"]+)['"]/)?.[1] || '148a';
const TAG = opt('--tag', swVersion);
const OUT = path.resolve(ROOT, opt('--out', 'docs/screenshots'));
const JSON_OUT = path.resolve(ROOT, opt('--json', `artifacts/visual-${TAG}.json`));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
const browserErrors = [];
const check = (ok, name, detail = '') => {
  results.push({ ok: !!ok, name, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' - ' + detail : ''}`);
  return !!ok;
};

const profile = path.join(tmpdir(), `cc-v147-shots-${process.pid}`);
let chrome;
const cleanup = () => {
  try { chrome?.kill('SIGKILL'); } catch {}
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
};
process.on('exit', cleanup);

check(existsSync(CHROME), 'Chrome binary exists', CHROME);
if (!existsSync(CHROME)) process.exit(2);
mkdirSync(OUT, { recursive: true });
mkdirSync(path.dirname(JSON_OUT), { recursive: true });

rmSync(profile, { recursive: true, force: true });
mkdirSync(profile, { recursive: true });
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
  if (d.method === 'Runtime.exceptionThrown') {
    browserErrors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
  }
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') {
    const text = d.params.args.map((a) => a.value ?? a.description).join(' ');
    if (!/texImage3D: FLIP_Y|PREMULTIPLY_ALPHA/.test(text)) browserErrors.push(text);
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
const frames = (n = 4) => evaluate(`new Promise(r => { let k = ${n}; const f = () => (--k <= 0 ? r(true) : requestAnimationFrame(f)); requestAnimationFrame(f); })`);
const waitFor = async (expr, tries = 200) => {
  for (let i = 0; i < tries; i++) {
    try { if (await evaluate(expr)) return true; } catch {}
    await sleep(100);
  }
  return false;
};
const shot = async (name) => {
  const file = path.join(OUT, `${name}-${TAG}.png`);
  const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync(file, Buffer.from(r.data, 'base64'));
  check(existsSync(file) && readFileSync(file).length > 20000, `${name} screenshot written`, path.relative(ROOT, file));
  return path.relative(ROOT, file);
};

const teleport = async (x, y, z, yaw = 0, pitch = 0) => {
  await evaluate(`(() => {
    const g = window.__game;
    if (!g) return false;
    g.paused = false;
    g.playerState.x = ${x}; g.playerState.y = ${y}; g.playerState.z = ${z};
    g.playerState.vx = g.playerState.vy = g.playerState.vz = 0;
    g.playerState.onGround = false;
    g.camera.position.set(${x}, ${y}, ${z});
    g.yaw = g.playerState.yaw = ${yaw};
    g.pitch = g.playerState.pitch = ${pitch};
    g._lastChunkX = g._lastChunkZ = g._lastChunkY = null;
    g.updateChunks(true, 8);
    return true;
  })()`);
  await frames(4);
  await sleep(1200);
  await evaluate('window.__game.updateChunks(true, 8)');
  await frames(4);
  await sleep(900);
  // Freeze the fixed-step sim so the screenshot camera stays at the requested
  // Y even when the legacy ground guard would snap it toward surface terrain.
  await evaluate('window.__game.paused = true');
};

const clearMobs = () => evaluate(`(() => {
  const g = window.__game;
  for (let i = g.mobs.length - 1; i >= 0; i--) g.removeMob(i);
  return g.mobs.length;
})()`);

const spawnBatch = async (ids, label) => {
  await clearMobs();
  const spawned = [];
  for (let i = 0; i < ids.length; i++) {
    const angle = (i / ids.length) * Math.PI * 2 + 0.4;
    const radius = 3.2 + (i % 3) * 0.9;
    const x = windowX + Math.cos(angle) * radius;
    const z = windowZ + Math.sin(angle) * radius;
    const y = windowY;
    const ok = await evaluate(`(() => {
      const g = window.__game;
      const m = g.spawnMob(${x}, ${y}, ${z}, ${JSON.stringify(ids[i])});
      return !!m ? (m.userData.type || ${JSON.stringify(ids[i])}) : null;
    })()`);
    if (ok) spawned.push(ok);
  }
  await frames(6);
  await sleep(700);
  const file = await shot(label);
  return { file, requested: ids, spawned, count: spawned.length };
};

let windowX = 0, windowY = 12, windowZ = 0;
const evidence = { tag: TAG, url: URL, generatedAt: new Date().toISOString(), scenes: [] };

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: URL });
  check(await waitFor("document.readyState === 'complete' && !!document.getElementById('playBtn')"), 'page loaded');
  await evaluate("localStorage.clear(); true");
  await send('Page.reload', { ignoreCache: true });
  check(await waitFor("!!window.__game && window.__game.running"), 'game booted');
  await frames(20);
  await sleep(1800);

  const boot = await evaluate(`(() => {
    const g = window.__game;
    return {
      seed: g.seed,
      cameraMode: g.cameraRig?.mode || null,
      player: [g.playerState.x, g.playerState.y, g.playerState.z].map((n) => +n.toFixed(2)),
      chunks: g.loadedChunks.size,
      drawCalls: g.renderer?.info?.render?.calls ?? null,
    };
  })()`);
  check(boot.chunks >= 9, 'surface scene has loaded chunks', JSON.stringify(boot));
  evidence.scenes.push({ name: 'surface', file: await shot('v147-surface'), measured: boot });

  await evaluate("window.__game.toggleCameraMode(); true");
  await frames(10);
  await sleep(500);
  const third = await evaluate(`(() => {
    const g = window.__game;
    return {
      mode: g.cameraRig?.mode || null,
      avatarVisible: !!g.avatarRig?.group?.visible,
      worldReticle: !!document.getElementById('worldReticle') && getComputedStyle(document.getElementById('worldReticle')).display !== 'none',
      cameraDistance: +g.camera.position.distanceTo(g.getEyePosition()).toFixed(2),
    };
  })()`);
  check(third.mode === 'third' && third.avatarVisible, 'third-person camera toggled', JSON.stringify(third));
  evidence.scenes.push({ name: 'third-person', file: await shot('v147-third-person'), measured: third });
  await evaluate("window.__game.toggleCameraMode(); true");

  await evaluate("document.getElementById('inventoryBtn').click(); document.getElementById('invTabInventory').click(); true");
  await frames(8);
  const invFilter = await evaluate(`(() => {
    const search = document.getElementById('invSearch');
    search.value = 'glass';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    const slot = document.querySelector('#invGrid [data-item="glass"]');
    slot?.click();
    const debug = window.__inventoryModal?.debug();
    return {
      debug,
      slots: document.querySelectorAll('#invGrid [data-item]').length,
      detailName: document.getElementById('invDetailName')?.textContent,
      sticky: getComputedStyle(document.getElementById('invDetail')).position,
    };
  })()`);
  check(invFilter.debug?.search === 'glass' && invFilter.slots === 1
      && invFilter.debug.displayedIds?.length === 1 && invFilter.debug.displayedIds[0] === 'glass'
      && invFilter.detailName === 'Glass' && invFilter.sticky === 'sticky',
    'inventory search narrows slots and keeps detail sticky',
    JSON.stringify(invFilter));
  evidence.scenes.push({ name: 'inventory-filter', file: await shot('v147-inventory-filter'), measured: invFilter });

  const ownedOnly = await evaluate(`(() => {
    const g = window.__game;
    const search = document.getElementById('invSearch');
    const box = document.getElementById('invOwnedOnly');
    g.inventory.respawn_anchor = 0;
    search.value = 'respawn';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    box.checked = true;
    box.dispatchEvent(new Event('change', { bubbles: true }));
    const debug = window.__inventoryModal?.debug();
    const count = document.getElementById('invVisibleCount')?.textContent;
    box.checked = false;
    box.dispatchEvent(new Event('change', { bubbles: true }));
    search.value = '';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    return { debug, count };
  })()`);
  check(ownedOnly.debug?.ownedOnly === true && ownedOnly.debug.displayedIds?.length === 0 && /0 of 28/.test(ownedOnly.count || ''),
    'owned-only filter excludes items not carried',
    JSON.stringify(ownedOnly));

  await evaluate(`(() => {
    window.__game.inventory.leaves = 0;
    window.__inventoryModal?.refresh?.();
    document.getElementById('invTabCrafting').click();
    return true;
  })()`);
  await frames(6);
  const groups = await evaluate(`(() => [...document.querySelectorAll('#invRecipes [data-group]')].map((g) => ({
    key: g.dataset.group,
    title: g.querySelector('h3')?.textContent.replace(/\\s+/g, ' ').trim() || '',
    recipes: g.querySelectorAll('.inv-recipe').length,
  })))()`);
  check(groups.length === 2 && groups[0]?.key === 'can' && groups[1]?.key === 'need'
      && groups.every((g) => g.recipes > 0),
    'crafting recipes split into can-craft and need-materials groups',
    JSON.stringify(groups));
  evidence.scenes.push({ name: 'crafting-groups', file: await shot('v147-crafting-groups'), measured: groups });

  const gear = await evaluate(`(() => {
    const g = window.__game;
    g.inventory.wood = 200;
    g.equipment.xp = 999;
    const crafted = ['wood_chest', 'wood_weapon'].filter((id) => g.craftEquipment(id));
    const equipped = [];
    for (const id of crafted) {
      const index = g.equipmentItems.findIndex((item) => item.id === id);
      if (index >= 0 && g.equipEquipmentItem(index)) equipped.push(id);
    }
    const enchanted = ['chest', 'weapon'].filter((slot) => {
      const name = slot === 'chest' ? 'protection' : 'sharpness';
      return g.enchantEquipment(slot, name);
    });
    return { crafted, equipped, enchanted, slots: Object.keys(g.equipment?.slots || {}) };
  })()`);
  await evaluate("document.getElementById('invTabEquipment').click(); true");
  await frames(8);
  const equip = await evaluate(`(() => {
    const panel = document.getElementById('invPanelEquipment');
    const g = window.__game;
    return {
      visible: !!panel && !panel.classList.contains('hidden'),
      slots: document.querySelectorAll('#invEquipSlots .equip-card').length,
      itemCards: document.querySelectorAll('#invPanelEquipment .equip-card').length,
      durabilityBars: document.querySelectorAll('#invEquipSlots .equip-durability').length,
      enchantChips: document.querySelectorAll('#invEquipSlots .equip-enchant-chip').length,
      level: g.equipment?.level || null,
      xp: g.equipment?.xp || null,
      text: (panel?.innerText || '').replace(/\\s+/g, ' ').slice(0, 320),
    };
  })()`);
  check(equip.visible && equip.slots >= 6 && equip.durabilityBars >= 2 && equip.enchantChips >= 2,
    'equipment tab shows paper doll, durability bars and enchantments',
    JSON.stringify({ gear, equip }));
  evidence.scenes.push({ name: 'equipment', file: await shot('v147-equipment'), measured: { gear, equip } });
  await evaluate("document.getElementById('inventoryCloseBtn').click(); true");
  await frames(4);

  // Deterministic entrance near the evidence seed: shaft at (14,16), surface y=9.
  await teleport(14.5, -6, 16.5, 0.6, -0.12);
  const under = await evaluate(`(() => {
    const g = window.__game;
    const x = Math.floor(g.playerState.x), y = Math.floor(g.playerState.y), z = Math.floor(g.playerState.z);
    const around = [];
    for (let dy = -2; dy <= 2; dy++) around.push(g.world.blockAt(x, y + dy, z) || null);
    return {
      player: [g.playerState.x, g.playerState.y, g.playerState.z].map((n) => +n.toFixed(2)),
      chunks: g.loadedChunks.size,
      around,
      band: y < 0 ? (y >= -12 ? 'shallow' : y >= -24 ? 'deep' : 'core') : 'surface',
    };
  })()`);
  check(under.player[1] < 0 && under.chunks >= 9, 'underground scene is below surface', JSON.stringify(under));
  evidence.scenes.push({ name: 'underground', file: await shot('v147-underground'), measured: under });

  // Seed 1337 city centre, verified by tools/settlement_check.mjs.
  await teleport(-93.5, 12, -30.5, 0.35, -0.08);
  const city = await evaluate(`(() => {
    const g = window.__game;
    return {
      player: [g.playerState.x, g.playerState.y, g.playerState.z].map((n) => +n.toFixed(2)),
      chunks: g.loadedChunks.size,
      centerBlock: g.world.blockAt(-93, 9, -30) || null,
      drawCalls: g.renderer?.info?.render?.calls ?? null,
    };
  })()`);
  check(city.chunks >= 9, 'settlement scene loaded at city centre', JSON.stringify(city));
  evidence.scenes.push({ name: 'settlement', file: await shot('v147-settlement'), measured: city });

  windowX = -93.5; windowY = 12; windowZ = -30.5;
  const mobBatchA = await spawnBatch(['rabbit', 'chicken', 'horse', 'wolf', 'bear', 'fox', 'zombie', 'skeleton'], 'v147-mobs-a');
  evidence.scenes.push({ name: 'mobs-a', ...mobBatchA });
  const mobBatchB = await spawnBatch(['spider', 'bat', 'cave_slime', 'cave_spider', 'wraith', 'resident'], 'v147-mobs-b');
  evidence.scenes.push({ name: 'mobs-b', ...mobBatchB });
  const bossBatch = await spawnBatch(['deep_guardian', 'ruin_king'], 'v147-bosses');
  evidence.scenes.push({ name: 'bosses', ...bossBatch });
  const uniqueTypes = new Set([...mobBatchA.spawned, ...mobBatchB.spawned, ...bossBatch.spawned]);
  check(uniqueTypes.size >= 16, 'all 16 v147 mob types rendered', [...uniqueTypes].join(','));
  check(uniqueTypes.has('deep_guardian') && uniqueTypes.has('ruin_king'), 'both bosses rendered');

  check(browserErrors.length === 0, 'no browser JS errors', browserErrors.slice(0, 3).join(' | '));
} catch (err) {
  check(false, 'screenshot run completed', err?.stack || String(err));
} finally {
  writeFileSync(JSON_OUT, JSON.stringify(evidence, null, 2) + '\n');
  const htmlFile = path.join(OUT, `v147-visual-evidence-${TAG}.html`);
  const cards = evidence.scenes.map((s) => {
    const file = path.basename(s.file || '');
    if (!file) return '';
    return `<section><h2>${s.name}</h2><img src="${file}" alt="${s.name} screenshot"><pre>${JSON.stringify(s.measured ?? { requested: s.requested, spawned: s.spawned }, null, 2)}</pre></section>`;
  }).join('\n');
  writeFileSync(htmlFile, `<!doctype html><html lang="en"><meta charset="utf-8"><title>v147 visual evidence ${TAG}</title><style>body{font:14px system-ui;margin:24px;background:#101318;color:#e8edf4}section{background:#1b212a;border:1px solid #2e3a49;border-radius:8px;padding:16px;margin:16px 0}h2{margin:0 0 10px}img{max-width:100%;border:1px solid #354154;border-radius:4px}pre{white-space:pre-wrap;color:#a8c7e8}</style><h1>v147 visual evidence — ${TAG}</h1><p>Seed 1337, static no-build browser build. See <code>${path.relative(ROOT, JSON_OUT)}</code> for machine-readable measurements.</p>${cards}</html>\n`);
  console.log(`ARTIFACT ${path.relative(ROOT, JSON_OUT)}`);
  console.log(`ARTIFACT ${path.relative(ROOT, htmlFile)}`);
  ws.close();
  cleanup();
}

const failed = results.filter((r) => !r.ok);
process.exitCode = failed.length ? 1 : 0;
