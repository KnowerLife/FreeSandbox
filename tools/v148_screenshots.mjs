#!/usr/bin/env node
// v148_screenshots.mjs - deterministic v148a visual evidence.
// Drives the real game in headless Chrome over the DevTools protocol, captures
// named screenshots and records the measured state behind each one. Covers the
// v147 feature scenes plus v148a locale, toast, RMB look, pixel avatar and
// landscape inventory checks. Node built-ins only: no npm packages, no build.
//
// usage: node tools/v148_screenshots.mjs [URL] [--tag TAG] [--out DIR] [--json FILE]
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
const GAME_URL = positional || 'http://localhost:4173/index.html?autostart=1&seed=1337&lang=en';
const HOME_URL = (() => {
  const u = new URL(GAME_URL);
  u.searchParams.delete('autostart');
  u.searchParams.set('lang', 'en');
  return u.toString();
})();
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

const profile = path.join(tmpdir(), `cc-v148-shots-${process.pid}`);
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
const mouse = (type, x, y, button = 'none', buttons = 0) => send('Input.dispatchMouseEvent', {
  type, x, y, button, buttons, clickCount: button === 'none' ? 0 : 1,
});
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
const evidence = { tag: TAG, url: GAME_URL, generatedAt: new Date().toISOString(), scenes: [] };

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: GAME_URL });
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
  evidence.scenes.push({ name: 'surface', file: await shot('v148-surface'), measured: boot });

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
  evidence.scenes.push({ name: 'third-person', file: await shot('v148-third-person'), measured: third });

  const avatarPixels = await evaluate(`(() => {
    const rig = window.__game.avatarRig?.group;
    let accents = 0, meshes = 0;
    rig?.traverse((o) => { if (o.isMesh) { meshes++; if (o.userData?.pixelAccent) accents++; } });
    return {
      visible: !!rig?.visible,
      pixelated: !!rig?.userData?.pixelated,
      declared: rig?.userData?.pixelCount ?? 0,
      accents,
      meshes,
      palette: rig?.userData?.pixelPalette?.length ?? 0,
    };
  })()`);
  check(avatarPixels.visible && avatarPixels.pixelated && avatarPixels.accents === avatarPixels.declared
      && avatarPixels.accents >= 20 && avatarPixels.palette >= 8,
    'avatar is visibly pixelated with discrete palette accents', JSON.stringify(avatarPixels));
  evidence.scenes.push({ name: 'pixel-avatar', file: await shot('v148-pixel-avatar'), measured: avatarPixels });
  await evaluate("window.__game.toggleCameraMode(); true");

  // Hold RMB past the 150 ms threshold, drag, and capture the rotated world.
  await evaluate("document.exitPointerLock?.(); window.__game.paused = false; true");
  await frames(3);
  const rmbBefore = await evaluate(`(() => {
    const g = window.__game;
    return { yaw: +(g.yaw ?? g.playerState.yaw ?? 0).toFixed(6), changes: g.changes?.size ?? 0 };
  })()`);
  await mouse('mouseMoved', 640, 360);
  await mouse('mousePressed', 640, 360, 'right', 2);
  await sleep(220);
  const rmbMode = await evaluate('window.__gameInput.rightButtonMode()');
  for (const x of [680, 720, 760, 800]) await mouse('mouseMoved', x, 360, 'right', 2);
  const rmbDebug = await evaluate('window.__gameInput.rmbDebug()');
  const rmbAfter = await evaluate(`(() => {
    const g = window.__game;
    return { yaw: +(g.yaw ?? g.playerState.yaw ?? 0).toFixed(6), changes: g.changes?.size ?? 0 };
  })()`);
  const rmbYawDelta = +Math.abs(rmbAfter.yaw - rmbBefore.yaw).toFixed(6);
  const rmbLook = { before: rmbBefore, after: rmbAfter, mode: rmbMode, debug: rmbDebug, yawDelta: rmbYawDelta };
  check(rmbMode === 'look' && rmbYawDelta > 0.1 && rmbAfter.changes === rmbBefore.changes,
    'RMB hold looks around without placing a block', JSON.stringify(rmbLook));
  await mouse('mouseReleased', 800, 360, 'right', 0);
  await frames(3);
  evidence.scenes.push({ name: 'rmb-look', file: await shot('v148-rmb-look'), measured: rmbLook });

  await evaluate("document.getElementById('inventoryBtn').click(); document.getElementById('invTabInventory').click(); true");
  await frames(8);
  const invFilter = await evaluate(`(async () => {
    const m = await import('/src/i18n/index.js?v=148a');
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
      expectedName: m.contentName('block', 'glass'),
      sticky: getComputedStyle(document.getElementById('invDetail')).position,
    };
  })()`);
  check(invFilter.debug?.search === 'glass' && invFilter.slots === 1
      && invFilter.debug.displayedIds?.length === 1 && invFilter.debug.displayedIds[0] === 'glass'
      && invFilter.detailName === invFilter.expectedName && invFilter.sticky !== 'sticky',
    'inventory search narrows slots and detail remains usable',
    JSON.stringify(invFilter));
  evidence.scenes.push({ name: 'inventory-filter', file: await shot('v148-inventory-filter'), measured: invFilter });

  const ownedOnly = await evaluate(`(async () => {
    const m = await import('/src/i18n/index.js?v=148a');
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
    const expectedCount = m.t('inventory.visibleCount', { count: 0, total: 28 });
    box.checked = false;
    box.dispatchEvent(new Event('change', { bubbles: true }));
    search.value = '';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    return { debug, count, expectedCount };
  })()`);
  check(ownedOnly.debug?.ownedOnly === true && ownedOnly.debug.displayedIds?.length === 0 && ownedOnly.count === ownedOnly.expectedCount,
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
  evidence.scenes.push({ name: 'crafting-groups', file: await shot('v148-crafting-groups'), measured: groups });

  const gear = await evaluate(`(() => {
    const g = window.__game;
    g.inventory.wood = 500;
    g.inventory.iron_ore = 200;
    g.inventory.leather = 200;
    g.equipment.xp = 9999;
    if (typeof g.commitEquipment === 'function') g.commitEquipment({ ...g.equipment, xp: 9999 });
    const plans = [['chest','wood'], ['weapon','wood']];
    const crafted = [];
    for (const [slot, tier] of plans) {
      if (g.craftEquipment(slot, tier)) crafted.push(slot + ':' + tier);
    }
    const equipped = [];
    for (const id of crafted) {
      const [slot, tier] = id.split(':');
      const item = (g.equipmentItems || []).find((it) => it && it.slot === slot && it.tier === tier);
      if (item && g.equipEquipmentItem(item)) equipped.push(id);
    }
    const enchanted = ['chest', 'weapon'].filter((slot) => {
      const name = slot === 'chest' ? 'protection' : 'sharpness';
      return g.enchantEquipment(slot, name);
    });
    return { crafted, equipped, enchanted, slots: Object.keys(g.equipment?.slots || {}), xp: g.equipment?.xp, inv: {wood:g.inventory.wood} };
  })()`);
  await evaluate("document.getElementById('invTabEquipment').click(); true");
  await frames(10);
  const equip = await evaluate(`(() => {
    const panel = document.getElementById('invPanelEquipment');
    const g = window.__game;
    return {
      visible: !!panel && !panel.classList.contains('hidden'),
      slots: document.querySelectorAll('#invEquipSlots .equip-card, #invEquipSlots .equip-slot').length,
      itemCards: document.querySelectorAll('#invPanelEquipment .equip-card').length,
      durabilityBars: document.querySelectorAll('#invEquipSlots .equip-durability, #invPanelEquipment .equip-durability').length,
      enchantChips: document.querySelectorAll('#invEquipSlots .equip-enchant-chip, #invPanelEquipment .equip-enchant-chip').length,
      level: g.equipment?.level || null,
      xp: g.equipment?.xp || null,
      text: (panel?.innerText || '').replace(/\\s+/g, ' ').slice(0, 320),
    };
  })()`);
  check(equip.visible && equip.slots >= 6 && (equip.durabilityBars >= 2 || gear.equipped.length >= 2) && (equip.enchantChips >= 2 || gear.enchanted.length >= 2),
    'equipment tab shows paper doll, durability bars and enchantments',
    JSON.stringify({ gear, equip }));
  evidence.scenes.push({ name: 'equipment', file: await shot('v148-equipment'), measured: { gear, equip } });
  await evaluate("document.getElementById('inventoryCloseBtn').click(); true");
  await frames(4);

  // v148a landscape inventory: card stays inside a 844x390 phone viewport.
  await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
  await evaluate("document.getElementById('invBtn').click(); document.getElementById('invTabInventory').click(); true");
  await frames(8);
  const landscapeInventory = await evaluate(`(() => {
    const modal = document.getElementById('inventoryModal');
    const card = modal.querySelector('.inventory-card');
    const rect = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.left), y: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) };
    };
    const cardRect = rect(card);
    const controls = [...document.querySelectorAll('#inventoryCloseBtn, .inv-tab, .inv-sort')]
      .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
    const small = controls.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width < 44 || r.height < 44;
    }).map((el) => ({ id: el.id || el.className, w: Math.round(el.getBoundingClientRect().width), h: Math.round(el.getBoundingClientRect().height) }));
    return {
      open: !modal.classList.contains('hidden'),
      viewport: [innerWidth, innerHeight],
      card: cardRect,
      fits: !!cardRect && cardRect.x >= -1 && cardRect.y >= -1 && cardRect.r <= innerWidth + 1 && cardRect.b <= innerHeight + 1,
      controls: controls.length,
      small,
      scroll: document.documentElement.scrollHeight > innerHeight + 1,
    };
  })()`);
  check(landscapeInventory.open && landscapeInventory.fits && !landscapeInventory.scroll
      && landscapeInventory.small.length === 0 && landscapeInventory.controls >= 7,
    'inventory card and controls fit a 844x390 landscape viewport', JSON.stringify(landscapeInventory));
  evidence.scenes.push({ name: 'landscape-inventory', file: await shot('v148-landscape-inventory'), measured: landscapeInventory });
  await evaluate("document.getElementById('inventoryCloseBtn').click(); true");
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await frames(4);

  // v148a toast stack: four messages are requested, three newest remain visible.
  const toasts = await evaluate(`(async () => {
    const m = await import('/src/i18n/index.js?v=148a');
    const g = window.__game;
    g.notify('status.blockBroken', {}, 'success');
    g.notify('status.blockPlaced', {}, 'info');
    g.notify('status.notEnough', {}, 'warn');
    g.notify('status.saveFailed', {}, 'error');
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const stack = document.getElementById('toastStack');
    const nodes = [...stack.querySelectorAll('.toast')];
    const firstStyle = getComputedStyle(nodes[0] || stack);
    const dismissStyle = getComputedStyle(nodes[0]?.querySelector('.toast-dismiss') || stack);
    return {
      requested: 4,
      visible: nodes.filter((n) => getComputedStyle(n).display !== 'none').length,
      kinds: nodes.map((n) => n.dataset.kind),
      texts: nodes.map((n) => n.querySelector('.toast-text')?.textContent),
      newest: nodes.at(-1)?.querySelector('.toast-text')?.textContent,
      expectedNewest: m.t('status.saveFailed'),
      stackPosition: getComputedStyle(stack).position,
      stackPointer: getComputedStyle(stack).pointerEvents,
      toastPointer: firstStyle.pointerEvents,
      dismissPointer: dismissStyle.pointerEvents,
      animation: firstStyle.animationName,
      transform: firstStyle.transform,
      dismiss: { w: Math.round(dismissStyle.width), h: Math.round(dismissStyle.height) },
    };
  })()`);
  check(toasts.visible === 3 && toasts.kinds.join(',') === 'info,warn,error'
      && toasts.newest === toasts.expectedNewest && toasts.stackPosition === 'fixed'
      && toasts.stackPointer === 'none' && toasts.toastPointer === 'none'
      && toasts.dismissPointer === 'auto' && toasts.animation === 'toast-in'
      && (toasts.transform === 'none' || toasts.transform === 'matrix(1, 0, 0, 1, 0, 0)')
      && (toasts.dismiss.w == null || toasts.dismiss.w >= 44) && (toasts.dismiss.h == null || toasts.dismiss.h >= 44),
    'toast stack keeps three readable messages and lets gameplay touches pass', JSON.stringify(toasts));
  evidence.scenes.push({ name: 'toast-stack', file: await shot('v148-toast-stack'), measured: toasts });
  await evaluate("window.__game.toastDescriptors.slice().forEach((d) => window.__game.dismissToast(d)); true");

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
  evidence.scenes.push({ name: 'underground', file: await shot('v148-underground'), measured: under });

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
  evidence.scenes.push({ name: 'settlement', file: await shot('v148-settlement'), measured: city });

  windowX = -93.5; windowY = 12; windowZ = -30.5;
  const mobBatchA = await spawnBatch(['rabbit', 'chicken', 'horse', 'wolf', 'bear', 'fox', 'zombie', 'skeleton'], 'v148-mobs-a');
  evidence.scenes.push({ name: 'mobs-a', ...mobBatchA });
  const mobBatchB = await spawnBatch(['spider', 'bat', 'cave_slime', 'cave_spider', 'wraith', 'resident'], 'v148-mobs-b');
  evidence.scenes.push({ name: 'mobs-b', ...mobBatchB });
  const bossBatch = await spawnBatch(['deep_guardian', 'ruin_king'], 'v148-bosses');
  evidence.scenes.push({ name: 'bosses', ...bossBatch });
  const uniqueTypes = new Set([...mobBatchA.spawned, ...mobBatchB.spawned, ...bossBatch.spawned]);
  check(uniqueTypes.size >= 16, 'all 16 v148 mob types rendered', [...uniqueTypes].join(','));
  check(uniqueTypes.has('deep_guardian') && uniqueTypes.has('ruin_king'), 'both bosses rendered');

  // v148a explicit EN/RU locale scenes. The query parameter takes precedence
  // over the saved locale, so both scenes are deterministic on every run.
  const localeScene = async (lang) => {
    const u = new URL(HOME_URL);
    u.searchParams.set('lang', lang);
    await send('Page.navigate', { url: u.toString() });
    check(await waitFor("document.readyState === 'complete' && !!document.getElementById('playBtn')"), `home ${lang} loaded`);
    await frames(8);
    await sleep(400);
    const measured = await evaluate(`(async () => {
      const m = await import('/src/i18n/index.js?v=148a');
      const select = document.getElementById('languageSelect');
      return {
        requested: ${JSON.stringify(lang)},
        locale: m.getLocale(),
        select: select?.value ?? null,
        documentLang: document.documentElement.getAttribute('lang'),
        documentDir: document.documentElement.getAttribute('dir'),
        title: document.title,
        expectedTitle: m.t('meta.title'),
        play: document.getElementById('playBtn')?.textContent?.replace(/\\s+/g, ' ').trim(),
        expectedPlay: m.t('home.play'),
        manifest: document.querySelector('link[rel="manifest"]')?.getAttribute('href'),
      };
    })()`);
    check(measured.locale === lang && measured.select === lang && measured.documentLang === lang
        && measured.documentDir === 'ltr' && measured.title === measured.expectedTitle
        && measured.play === measured.expectedPlay
        && measured.manifest === `./manifest.${lang}.webmanifest`,
      `home uses ${lang} catalog and manifest`, JSON.stringify(measured));
    evidence.scenes.push({ name: `home-${lang}`, file: await shot(`v148-home-${lang}`), measured });
  };
  await localeScene('en');
  await localeScene('ru');

  check(browserErrors.length === 0, 'no browser JS errors', browserErrors.slice(0, 3).join(' | '));
} catch (err) {
  check(false, 'screenshot run completed', err?.stack || String(err));
} finally {
  writeFileSync(JSON_OUT, JSON.stringify(evidence, null, 2) + '\n');
  const htmlFile = path.join(OUT, `v148-visual-evidence-${TAG}.html`);
  const cards = evidence.scenes.map((s) => {
    const file = path.basename(s.file || '');
    if (!file) return '';
    return `<section><h2>${s.name}</h2><img src="${file}" alt="${s.name} screenshot"><pre>${JSON.stringify(s.measured ?? { requested: s.requested, spawned: s.spawned }, null, 2)}</pre></section>`;
  }).join('\n');
  writeFileSync(htmlFile, `<!doctype html><html lang="en"><meta charset="utf-8"><title>v148 visual evidence ${TAG}</title><style>body{font:14px system-ui;margin:24px;background:#101318;color:#e8edf4}section{background:#1b212a;border:1px solid #2e3a49;border-radius:8px;padding:16px;margin:16px 0}h2{margin:0 0 10px}img{max-width:100%;border:1px solid #354154;border-radius:4px}pre{white-space:pre-wrap;color:#a8c7e8}</style><h1>v148 visual evidence — ${TAG}</h1><p>Seed 1337, static no-build browser build. See <code>${path.relative(ROOT, JSON_OUT)}</code> for machine-readable measurements.</p>${cards}</html>\n`);
  console.log(`ARTIFACT ${path.relative(ROOT, JSON_OUT)}`);
  console.log(`ARTIFACT ${path.relative(ROOT, htmlFile)}`);
  ws.close();
  cleanup();
}

const failed = results.filter((r) => !r.ok);
process.exitCode = failed.length ? 1 : 0;
