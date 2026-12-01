#!/usr/bin/env node
// Portrait/landscape mobile HUD layout and touch-control regression check.
// Runs the real game in headless Chrome with touch emulation and measures the
// rendered rectangles of every control zone, then exercises the touch actions.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const URL = process.argv[2] || 'http://localhost:4173/index.html';
const CHROME = process.env.CHROME || '/Applications/Yandex.app/Contents/MacOS/Yandex';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const errors = [];
const check = (ok, name, detail = '') => {
  results.push({ ok: !!ok, name, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' - ' + detail : ''}`);
};

const profile = mkdtempSync(path.join(tmpdir(), 'cc-mobile-layout-'));
let chrome;
const cleanup = () => {
  try { chrome?.kill('SIGKILL'); } catch {}
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
};
chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--window-size=390,720',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: 'ignore' });

let port;
for (let i = 0; i < 100 && !port; i++) {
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
  if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.value ?? a.description).join(' '));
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
const frames = (n = 3) => evaluate(`new Promise(r => { let k = ${n}; const f = () => (--k <= 0 ? r(true) : requestAnimationFrame(f)); requestAnimationFrame(f); })`);
const waitFor = async (expr, tries = 120) => {
  for (let i = 0; i < tries; i++) {
    try { if (await evaluate(expr)) return true; } catch {}
    await sleep(100);
  }
  return false;
};
const setViewport = async (width, height) => {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true, screenWidth: width, screenHeight: height });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
};
const loadGame = async () => {
  await send('Page.navigate', { url: URL });
  if (!(await waitFor("document.readyState === 'complete' && !!document.getElementById('playBtn')"))) throw new Error('page did not load');
  await evaluate('localStorage.clear(); true');
  await send('Page.reload', { ignoreCache: true });
  if (!(await waitFor("document.readyState === 'complete' && !!document.getElementById('playBtn')"))) throw new Error('reload did not finish');
  await frames(8);
  // ?autostart=1 boots after an async saved-state read. Let it settle before
  // deciding whether Play is needed; clicking too early used to race boot().
  await waitFor('!!window.__game && window.__game.running', 100);
  // Clicking Play while a live game exists would tear it down and used to
  // surface a destroy/save race in the gate itself.
  await evaluate(`(() => {
    const running = !!window.__game && !document.getElementById('game').classList.contains('hidden');
    if (!running) document.getElementById('playBtn').click();
    return true;
  })()`);
  if (!(await waitFor("!!window.__game && !document.getElementById('game').classList.contains('hidden')"))) throw new Error('game did not start');
  await frames(12);
  return evaluate("({ width: innerWidth, height: innerHeight, density: document.body.dataset.uiDensity, touchGame: document.body.classList.contains('touch-game') })");
};
const geometry = () => evaluate(`(() => {
  // The drag-to-look layer is intentionally full-screen in landscape and sits
  // behind visible controls, so compare only the visible HUD/control panels.
  const sels = ['.topbar', '.survival-hud', '.minimap-wrap', '.joystick', '.hotbar', '.touch-actions'];
  const rects = sels.map((s) => {
    const e = document.querySelector(s);
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return { s, x: Math.round(r.left), y: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height), area: Math.round(r.width * r.height) };
  }).filter(Boolean);
  const overlaps = [];
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
    const a = rects[i], b = rects[j];
    const w = Math.min(a.r, b.r) - Math.max(a.x, b.x);
    const h = Math.min(a.b, b.b) - Math.max(a.y, b.y);
    if (w > 0 && h > 0) overlaps.push({ a: a.s, b: b.s, w, h });
  }
  const outside = rects.filter((r) => r.x < 0 || r.y < 0 || r.r > innerWidth || r.b > innerHeight).map((r) => r.s);
  const by = (s) => rects.find((r) => r.s === s);
  const gap = (a, b) => by(a) && by(b) ? Math.round(by(b).x - by(a).r) : null;
  const look = document.querySelector('.touch-look').getBoundingClientRect();
  return { size: [innerWidth, innerHeight], rects, overlaps, outside,
    joyToHotbar: gap('.joystick', '.hotbar'), hotbarToActions: gap('.hotbar', '.touch-actions'),
    lookArea: Math.round(look.width * look.height) };
})()`);
const hitTest = () => evaluate(`(() => {
  const at = (x, y) => document.elementFromPoint(Math.round(x), Math.round(y));
  const name = (e) => e?.id === 'lookArea' ? 'look' : e?.closest?.('.joystick') ? 'joystick' : e?.closest?.('.hotbar') ? 'hotbar' : e?.closest?.('.touch-actions') ? 'actions' : e?.tagName?.toLowerCase() || 'none';
  return {
    left: name(at(2, innerHeight / 2)),
    right: name(at(innerWidth - 2, innerHeight / 2)),
    center: name(at(innerWidth / 2, innerHeight / 2)),
    jump: name((() => { const r = document.querySelector('.touch-btn[data-action="jump"]').getBoundingClientRect(); return at(r.left + r.width / 2, r.top + r.height / 2); })()),
    joystick: name((() => { const r = document.getElementById('joystick').getBoundingClientRect(); return at(r.left + r.width / 2, r.top + r.height / 2); })()),
    hotbar: name((() => { const r = document.querySelector('.hotbar-slot').getBoundingClientRect(); return at(r.left + r.width / 2, r.top + r.height / 2); })()),
  };
})()`);
const touchDrag = async (selector, dx, dy) => {
  const box = await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x, y: box.y, id: 7 }] });
  for (let i = 1; i <= 6; i++) {
    await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: Math.round(box.x + dx * i / 6), y: Math.round(box.y + dy * i / 6), id: 7 }] });
    await sleep(16);
  }
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await frames(2);
};
// The joystick intentionally resets to zero on touchend, so observe the last
// live drag value before releasing rather than the post-release resting state.
const joystickDrag = async (dx, dy) => {
  const box = await evaluate(`(() => { const r = document.getElementById('joystick').getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x, y: box.y, id: 7 }] });
  let live = null;
  for (let i = 1; i <= 6; i++) {
    await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: Math.round(box.x + dx * i / 6), y: Math.round(box.y + dy * i / 6), id: 7 }] });
    live = await evaluate('JSON.parse(JSON.stringify(window.__game.joy || null))');
    await sleep(16);
  }
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await frames(2);
  return live;
};

const inventoryGeometry = () => evaluate(`(() => {
  const modal = document.getElementById('inventoryModal');
  const card = modal.querySelector('.inventory-card');
  const rect = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.left), y: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) };
  };
  const sels = ['#inventoryCloseBtn', '#invTabInventory', '#invTabCrafting', '#invSortState',
    '[data-sort="name"]', '[data-sort="count"]', '[data-sort="type"]', '[data-sort="default"]', '#invGrid', '#invDetail'];
  const rects = sels.map((s) => ({ s, ...rect(document.querySelector(s)) })).filter((r) => r.w > 0 && r.h > 0);
  const overlaps = [];
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
    const a = rects[i], b = rects[j];
    const w = Math.min(a.r, b.r) - Math.max(a.x, b.x);
    const h = Math.min(a.b, b.b) - Math.max(a.y, b.y);
    if (w > 0 && h > 0) overlaps.push({ a: a.s, b: b.s, w, h });
  }
  const outside = rects.filter((r) => r.x < -1 || r.y < -1 || r.r > innerWidth + 1 || r.b > innerHeight + 1).map((r) => r.s);
  const visible = (sel) => { const el = document.querySelector(sel); const r = rect(el); return !!r && r.w > 0 && r.h > 0 && getComputedStyle(el).visibility === 'visible'; };
  const ta = (sel) => getComputedStyle(document.querySelector(sel)).touchAction;
  const joy = document.getElementById('joystick').getBoundingClientRect();
  const atJoy = document.elementFromPoint(Math.round(joy.left + joy.width / 2), Math.round(joy.top + joy.height / 2));
  const cardRect = rect(card);
  return {
    open: !modal.classList.contains('hidden'),
    card: cardRect,
    fits: cardRect && cardRect.x >= -1 && cardRect.y >= -1 && cardRect.r <= innerWidth + 1 && cardRect.b <= innerHeight + 1,
    tabsVisible: ['#invTabInventory', '#invTabCrafting'].every(visible),
    detailVisible: visible('#invDetail'),
    overlaps, outside,
    pageScroll: document.documentElement.scrollHeight > innerHeight + 1 || scrollY !== 0,
    joyHit: atJoy?.closest?.('.inventory-modal') ? 'modal' : atJoy?.id || atJoy?.className || 'other',
    touch: {
      modal: ta('#inventoryModal'), card: ta('.inventory-card'), grid: ta('#invGrid'), recipes: ta('#invRecipes'),
      hud: getComputedStyle(document.querySelector('.hud')).visibility,
      controls: getComputedStyle(document.getElementById('touchControls')).visibility,
      canvas: ta('.game-canvas'), joystick: ta('#joystick'), hotbar: ta('.hotbar'), button: ta('.touch-btn'),
    },
  };
})()`);

const checkInventory = async (label) => {
  const opened = await evaluate("document.getElementById('invBtn').click(); !document.getElementById('inventoryModal').classList.contains('hidden')");
  await frames(3);
  check(opened, `${label}: Inv HUD button opens the inventory modal`);
  const g = await inventoryGeometry();
  check(g.open && g.tabsVisible, `${label}: inventory tabs are visible`, JSON.stringify({ open: g.open, tabsVisible: g.tabsVisible }));
  check(g.overlaps.length === 0 && g.outside.length === 0 && g.fits && !g.pageScroll,
    `${label}: modal fits the viewport and its controls do not overlap`,
    JSON.stringify({ overlaps: g.overlaps, outside: g.outside, card: g.card, pageScroll: g.pageScroll }));
  check(g.detailVisible, `${label}: slot detail panel is present in the modal`);
  check(g.touch.hud === 'hidden' && g.touch.controls === 'hidden' && g.joyHit === 'modal',
    `${label}: HUD, joystick and touch actions are hidden while the modal owns input`,
    JSON.stringify({ hud: g.touch.hud, controls: g.touch.controls, joyHit: g.joyHit }));
  check(g.touch.modal === 'pan-y' && g.touch.card === 'pan-y' && g.touch.grid === 'pan-y' && g.touch.recipes === 'pan-y',
    `${label}: touch scrolling is scoped to modal containers`, JSON.stringify(g.touch));
  check(g.touch.canvas.includes('none') && g.touch.joystick.includes('none') && g.touch.hotbar.includes('pan-x') && g.touch.button.includes('manipulation'),
    `${label}: gameplay touch-action rules are unchanged`, JSON.stringify(g.touch));

  await evaluate("document.querySelector('.inv-slot')?.focus(); true");
  // Chrome can deliver focusin for a clipped/scrolled slot on a later task in
  // landscape, so give the event loop a frame before reading the detail panel.
  await frames(2);
  const detail = await evaluate(`(async () => {
    const m = await import('/src/i18n/index.js?v=148a');
    // Inventory owns the inspected id; DOM order can change when sorting, but
    // debug().selectedId is exactly what renderDetail() used for these fields.
    const id = window.__inventoryModal.debug().selectedId;
    const current = {
      name: document.getElementById('invDetailName').textContent,
      count: document.getElementById('invDetailCount').textContent,
      desc: document.getElementById('invDetailDesc').textContent,
      placeable: document.getElementById('invDetailPlaceable').textContent,
    };
    return {
      ...current,
      expectedName: m.contentName('block', id),
      expectedCount: '×' + String(window.__game.inventory[id] ?? 0),
      inspectHint: m.t('inventory.inspectHint'),
      placeableLabels: [m.t('content.placeableYes'), m.t('content.placeableNo')],
    };
  })()`);
  check(detail.name === detail.expectedName && detail.count === detail.expectedCount
    && detail.desc.length > 5 && detail.desc !== detail.inspectHint
    && detail.placeableLabels.includes(detail.placeable),
    `${label}: focusing a slot fills localized name, count, use and placeable details`, JSON.stringify(detail));

  const before = JSON.parse(await evaluate("JSON.stringify({ inv: window.__inventoryModal.snapshot(), selected: window.__game.selected, order: window.__inventoryModal.debug().displayedIds })"));
  await evaluate("document.querySelector('[data-sort=\"name\"]').click(); true");
  const after = JSON.parse(await evaluate("JSON.stringify({ inv: window.__inventoryModal.snapshot(), selected: window.__game.selected, order: window.__inventoryModal.debug().displayedIds, sort: window.__inventoryModal.debug().sort })"));
  check(JSON.stringify(before.inv) === JSON.stringify(after.inv) && before.selected === after.selected && after.sort === 'name' && JSON.stringify(before.order) !== JSON.stringify(after.order),
    `${label}: sorting reorders the display without mutating inventory or hotbar selection`,
    JSON.stringify({ sort: after.sort, before: before.order.slice(0, 4), after: after.order.slice(0, 4) }));

  await evaluate("document.getElementById('invTabCrafting').click(); true");
  await frames(2);
  const crafting = await evaluate(`(() => {
    const cards = [...document.querySelectorAll('.inv-recipe')];
    return {
      recipes: cards.length,
      allButtons: document.querySelectorAll('[data-craft-all]').length,
      chips: document.querySelectorAll('#invRecipes .inv-chip').length,
      states: cards.map((c) => c.querySelector('.inv-recipe-state')?.textContent || ''),
      craftButtons: document.querySelectorAll('#invRecipes [data-craft]').length,
    };
  })()`);
  const craftStateOk = await evaluate(`(async () => {
    const m = await import('/src/i18n/index.js?v=148a');
    const expected = new Set();
    for (let count = 0; count <= 999; count++) {
      expected.add(m.t('inventory.canCraftCount', { count }));
      expected.add(m.t('inventory.needMaterialsCount', { count }));
    }
    return ${JSON.stringify(crafting.states)}.every((state) => expected.has(state));
  })()`);
  check(crafting.recipes > 0 && crafting.chips >= crafting.recipes * 2 && crafting.craftButtons === crafting.recipes &&
    craftStateOk && crafting.allButtons > 0,
    `${label}: crafting tab lists every recipe with localized state counts and craft actions`, JSON.stringify({ recipes: crafting.recipes, chips: crafting.chips, craftButtons: crafting.craftButtons, allButtons: crafting.allButtons, states: crafting.states }));

  const swatches = await evaluate(`(() => {
    const read = (el) => {
      if (!el) return null;
      const cs = getComputedStyle(el);
      return { image: cs.backgroundImage.slice(0, 30), size: cs.backgroundSize, rendering: cs.imageRendering };
    };
    return {
      hotbar: read(document.querySelector('.hotbar-slot .block-swatch')),
      slot: read(document.querySelector('.inv-slot .block-swatch')),
      chip: read(document.querySelector('#invRecipes .inv-chip .block-swatch')),
      detail: read(document.getElementById('invDetailSwatch')),
    };
  })()`);
  const swatchOk = ['hotbar', 'slot', 'chip', 'detail'].every((k) => {
    const s = swatches[k];
    return s && s.image.startsWith('url("data:image/png;base64,') && s.size === 'contain' && (s.rendering === 'pixelated' || s.rendering === 'crisp-edges');
  });
  check(swatchOk, `${label}: every item swatch uses the generated pixel texture`, JSON.stringify(swatches));

  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })); true");
  const closed = await evaluate("document.getElementById('inventoryModal').classList.contains('hidden') && !document.getElementById('game').classList.contains('inventory-open')");
  check(closed, `${label}: Escape closes the modal and restores the gameplay view`);
};

try {
  await send('Page.enable');
  await send('Runtime.enable');

  // ---------- Portrait ----------
  await setViewport(390, 720);
  const portrait = await loadGame();
  check(portrait.density === 'compact' && portrait.touchGame, 'portrait: fresh touch session uses compact HUD', JSON.stringify(portrait));
  const pg = await geometry();
  check(pg.overlaps.length === 0 && pg.outside.length === 0, 'portrait: control zones do not overlap or leave the screen', JSON.stringify({ overlaps: pg.overlaps, outside: pg.outside }));
  check(pg.joyToHotbar >= 4 && pg.hotbarToActions >= 4, 'portrait: hotbar sits between joystick and action buttons', JSON.stringify({ joyToHotbar: pg.joyToHotbar, hotbarToActions: pg.hotbarToActions }));
  check(pg.lookArea >= 100000, 'portrait: drag-to-look area stays large', `${pg.lookArea}px²`);
  const pBtn = await evaluate(`(() => { const b = document.querySelector('.touch-btn[data-action="jump"]'); const r = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), ta: getComputedStyle(b).touchAction }; })()`);
  check(pBtn.w >= 90 && pBtn.h >= 50, 'portrait: jump button is a large PE-style target', JSON.stringify(pBtn));

  const beforeJump = await evaluate("({ counts: window.__game.counts.jump, presses: window.__gameInput.debug().presses.action || 0 })");
  // Consume the queued edge in the same task as the synthetic click so a
  // throttled headless rAF cannot make this timing check flaky.
  await evaluate("document.querySelector('.touch-btn[data-action=\"jump\"]').click(); window.__game.simTick(1/60); true");
  const jumped = await waitFor(`window.__game.counts.jump > ${beforeJump.counts}`, 40);
  const afterJump = await evaluate("({ counts: window.__game.counts.jump, presses: window.__gameInput.debug().presses.action || 0 })");
  check(jumped && afterJump.counts === beforeJump.counts + 1 && afterJump.presses === beforeJump.presses + 1,
    'portrait: jump button uses the shared fixed-step input queue', JSON.stringify({ beforeJump, afterJump }));

  const joy = await joystickDrag(28, 0);
  check(joy && joy.x > 0.3, 'portrait: joystick drag produces movement input', JSON.stringify(joy));

  // Wrap the game methods so the check proves every touch button reaches its
  // handler, even when there is no targeted block to break or place right now.
  await evaluate(`(() => {
    const g = window.__game;
    window.__touchCalls = { break: 0, place: 0, eat: 0 };
    for (const method of ['breakBlock', 'placeBlock', 'eatSelected']) {
      const name = method === 'breakBlock' ? 'break' : method === 'placeBlock' ? 'place' : 'eat';
      const original = g[method].bind(g);
      g[method] = (...args) => { window.__touchCalls[name]++; return original(...args); };
    }
    return true;
  })()`);
  for (const action of ['break', 'place', 'eat']) {
    await evaluate(`document.querySelector('.touch-btn[data-action="${action}"]').click(); true`);
  }
  const touchCalls = await evaluate('window.__touchCalls');
  check(touchCalls.break === 1 && touchCalls.place === 1 && touchCalls.eat === 1,
    'portrait: break, place and eat buttons reach their game handlers', JSON.stringify(touchCalls));

  const selectedBefore = await evaluate('window.__game.selected');
  const hotbarClicked = await evaluate(`(() => {
    const slots = [...document.querySelectorAll('.hotbar-slot')];
    // Locale-independent: aria-pressed tracks the selected slot in every language.
    const next = slots.find((s) => s.getAttribute('aria-pressed') !== 'true') || slots[1];
    if (!next) return false;
    next.click();
    return true;
  })()`);
  const selectedAfter = await evaluate('window.__game.selected');
  check(hotbarClicked && selectedAfter !== selectedBefore, 'portrait: hotbar tap selects another block', `${selectedBefore} -> ${selectedAfter}`);

  const yawBefore = await evaluate('window.__game.yaw');
  await touchDrag('#lookArea', -60, 0);
  const yawAfter = await evaluate('window.__game.yaw');
  check(Math.abs(yawAfter - yawBefore) > 0.05, 'portrait: drag-to-look changes camera yaw', `${yawBefore} -> ${yawAfter}`);

  const menuOpened = await evaluate("document.querySelector('.touch-btn[data-action=\"menu\"]').click(); !document.getElementById('pauseMenu').classList.contains('hidden')");
  check(menuOpened, 'portrait: touch Menu button opens the pause menu');
  const pMenu = await evaluate(`(() => { const grid = getComputedStyle(document.querySelector('.menu-grid')); const overlay = getComputedStyle(document.getElementById('pauseMenu')); return { cols: grid.gridTemplateColumns.split(' ').length, ta: overlay.touchAction }; })()`);
  check(pMenu.cols === 1 && pMenu.ta.includes('pan-y'), 'portrait: menu is one scrollable column', JSON.stringify(pMenu));

  await checkInventory('portrait');

  // ---------- Landscape ----------
  await setViewport(844, 390);
  const landscape = await loadGame();
  check(landscape.density === 'compact' && landscape.touchGame, 'landscape: fresh touch session uses compact HUD', JSON.stringify(landscape));
  const lg = await geometry();
  check(lg.overlaps.length === 0 && lg.outside.length === 0, 'landscape: control zones do not overlap or leave the screen', JSON.stringify({ overlaps: lg.overlaps, outside: lg.outside }));
  check(lg.joyToHotbar >= 4 && lg.hotbarToActions >= 4, 'landscape: hotbar sits between joystick and action buttons', JSON.stringify({ joyToHotbar: lg.joyToHotbar, hotbarToActions: lg.hotbarToActions }));
  check(lg.lookArea >= 150000, 'landscape: drag-to-look area fills the screen', `${lg.lookArea}px²`);
  const lh = await hitTest();
  check(lh.left === 'look' && lh.right === 'look' && lh.center === 'look', 'landscape: drag-to-look reaches both screen edges', JSON.stringify(lh));
  check(lh.jump === 'actions' && lh.joystick === 'joystick' && lh.hotbar === 'hotbar', 'landscape: visible controls stay above the look layer', JSON.stringify(lh));
  const lBtn = await evaluate(`(() => { const r = document.querySelector('.touch-btn[data-action="jump"]').getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; })()`);
  check(lBtn.w >= 40 && lBtn.h >= 44, 'landscape: action buttons fit a thumb', JSON.stringify(lBtn));

  const lBefore = await evaluate("window.__game.counts.jump");
  await evaluate("document.querySelector('.touch-btn[data-action=\"jump\"]').click(); window.__game.simTick(1/60); true");
  const lJumped = await waitFor(`window.__game.counts.jump > ${lBefore}`, 40);
  const lAfter = await evaluate("window.__game.counts.jump");
  check(lJumped && lAfter === lBefore + 1, 'landscape: jump button queues exactly one sim action', `${lBefore} -> ${lAfter}`);

  await evaluate("document.querySelector('.touch-btn[data-action=\"menu\"]').click(); true");
  const lMenu = await evaluate(`(() => { const grid = getComputedStyle(document.querySelector('.menu-grid')); return { cols: grid.gridTemplateColumns.split(' ').length }; })()`);
  check(lMenu.cols === 2, 'landscape: menu uses two columns inside the card', JSON.stringify(lMenu));
  await evaluate("document.getElementById('settingsBtn').click(); true");
  await frames(3);
  const lSettings = await evaluate(`(() => { const grid = getComputedStyle(document.getElementById('settingsPanel')); return { cols: grid.gridTemplateColumns.split(' ').length, ta: grid.touchAction }; })()`);
  check(lSettings.cols === 2 && lSettings.ta.includes('pan-y'), 'landscape: settings use two scrollable columns', JSON.stringify(lSettings));

  await checkInventory('landscape');

  const surfaces = await evaluate(`(() => {
    const ta = (s) => getComputedStyle(document.querySelector(s)).touchAction;
    return { canvas: ta('.game-canvas'), joystick: ta('#joystick'), look: ta('#lookArea'), hotbar: ta('.hotbar'), button: ta('.touch-btn') };
  })()`);
  check(surfaces.canvas.includes('none') && surfaces.joystick.includes('none') && surfaces.look.includes('none'),
    'gameplay surfaces keep touch-action:none', JSON.stringify(surfaces));
  check(surfaces.hotbar.includes('pan-x') && surfaces.button.includes('manipulation'),
    'UI surfaces keep native touch gestures', JSON.stringify(surfaces));

  check(errors.length === 0, 'no JavaScript errors during layout checks', errors.slice(0, 3).join(' | '));
} catch (e) {
  console.log(`ERROR ${e.message}\n${e.stack || ''}`);
  results.push({ ok: false, name: 'checker completed', detail: e.message });
}
const passed = results.filter((r) => r.ok).length;
console.log(`${passed}/${results.length} passed`);
cleanup();
process.exit(passed === results.length ? 0 : 1);
