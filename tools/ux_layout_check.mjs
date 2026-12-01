#!/usr/bin/env node
// v148a UX/UI layout gate. Node builtins + headless Chrome through CDP; no npm.
// Serves the real index.html markup (scripts and web fonts removed) plus the
// real stylesheet, injects the agreed #toastStack when the HTML worker has not
// landed it yet, and measures geometry at 844x390 and 1024x600.
// Result: artifacts/ux-layout-148a.json (deterministic, no timestamps).

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const artifactPath = path.join(root, 'artifacts', 'ux-layout-148a.json');
const CHROME = process.env.CHROME || '/Applications/Yandex.app/Contents/MacOS/Yandex';
const VIEWPORTS = [
  { width: 844, height: 390 },
  { width: 1024, height: 600 },
];
const TABS = ['inventory', 'crafting', 'equipment'];
const TARGET_SELECTORS = ['.inv-tab', '.inv-sort', '.inv-detail-actions .btn', '.hud-view-btn', '.hud-inv-btn', '.touch-btn'];
const SCROLL_CONTAINERS = ['.inventory-modal', '.inv-panel', '.settings', '.menu-card'];

const results = [];
const measurements = {};
const check = (name, ok, detail = null) => {
  const entry = { name, ok: Boolean(ok), detail };
  results.push(entry);
  console.log(`${entry.ok ? 'PASS' : 'FAIL'} ${name}${detail === null ? '' : ` - ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
  return entry;
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const round = (n) => (Number.isFinite(Number(n)) ? Math.round(Number(n) * 100) / 100 : null);

function luminance(color) {
  const parts = String(color).match(/[\d.]+/g)?.slice(0, 3).map(Number);
  if (!parts || parts.length !== 3) return null;
  const [r, g, b] = parts.map((channel) => {
    const v = channel / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrastRatio(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  if (la === null || lb === null) return null;
  return round((Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05));
}

function buildFixture() {
  let html = readFileSync(path.join(root, 'index.html'), 'utf8');
  html = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<link\b[^>]*fonts\.(?:googleapis|gstatic)\.com[^>]*>/gi, '');
  if (!/id=["']toastStack["']/.test(html)) {
    const toast = '<div id="toastStack" class="toast-stack" role="log" aria-live="polite" aria-relevant="additions text" aria-atomic="false"></div>\n        ';
    if (!html.includes('<canvas id="gameCanvas"')) throw new Error('fixture: cannot find game shell anchor for toast stack');
    html = html.replace('<canvas id="gameCanvas"', `${toast}<canvas id="gameCanvas"`);
  }
  if (!/id=["']toastStack["']/.test(html)) throw new Error('fixture: toast stack missing');
  return html;
}

const GAMEPLAY_PROBE = `(() => {
  const cs = (el) => getComputedStyle(el);
  const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? Math.round(n * 100) / 100 : null; };
  const rect = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const n = (v) => Math.round(v * 100) / 100;
    return { x: n(r.left), y: n(r.top), r: n(r.right), b: n(r.bottom), w: n(r.width), h: n(r.height) };
  };
  const stack = document.getElementById('toastStack');
  const z = (sel) => num(cs(document.querySelector(sel)).zIndex);
  const buttons = [...document.querySelectorAll('.hud-view-btn,.hud-inv-btn,.touch-btn')].map((el) => ({
    sel: el.id || el.getAttribute('data-action') || el.className,
    cls: el.className,
    ...rect(el),
  }));
  const doc = document.documentElement;
  const toasts = [...stack.querySelectorAll('.toast')].map((el) => {
    const text = el.querySelector('.toast-text');
    const dismiss = el.querySelector('.toast-dismiss');
    return {
      kind: el.dataset.kind || null,
      display: cs(el).display,
      font: num(cs(el).fontSize),
      textFont: text ? num(cs(text).fontSize) : null,
      pointerEvents: cs(el).pointerEvents,
      dismissPointerEvents: dismiss ? cs(dismiss).pointerEvents : null,
      accent: cs(el).borderLeftColor,
      bg: cs(el).backgroundColor,
      textColor: text ? cs(text).color : null,
      animationName: cs(el).animationName,
      rect: rect(el),
      dismiss: rect(dismiss),
      dismissColor: dismiss ? cs(dismiss).color : null,
      dismissBg: dismiss ? cs(dismiss).backgroundColor : null,
    };
  });
  return {
    viewport: [innerWidth, innerHeight],
    scroll: {
      docOverflowY: cs(doc).overflowY, bodyOverflowY: cs(document.body).overflowY,
      docH: doc.scrollHeight, bodyH: document.body.scrollHeight, h: innerHeight,
      x: scrollX, y: scrollY,
    },
    buttons,
    scrollContainers: ${JSON.stringify(SCROLL_CONTAINERS)}.map((sel) => {
      const el = document.querySelector(sel);
      return { sel, overflowY: el ? cs(el).overflowY : null };
    }),
    toast: {
      rect: rect(stack), position: cs(stack).position,
      right: cs(stack).right, bottom: cs(stack).bottom, top: cs(stack).top,
      pointerEvents: cs(stack).pointerEvents, role: stack.getAttribute('role'),
      live: stack.getAttribute('aria-live'),
      z: z('#toastStack'), hudZ: z('.topbar'), dialogZ: z('#pauseMenu'), inventoryZ: z('#inventoryModal'),
      toasts,
      neighbours: ['#hudStatus', '.topbar', '.minimap-wrap', '.hotbar', '.touch-actions'].map((sel) => ({
        sel, ...rect(document.querySelector(sel)),
      })),
    },
  };
})()`;

const reducedMotionProbe = `(() => {
  const cs = getComputedStyle(document.querySelector('.toast'));
  return { animationName: cs.animationName, animationDuration: cs.animationDuration, opacity: cs.opacity };
})()`;

const focusProbe = `(() => {
  const el = document.activeElement;
  const cs = getComputedStyle(el);
  return {
    id: el.id || null, tag: el.tagName, cls: String(el.className || ''),
    focusVisible: el.matches(':focus-visible'),
    outlineStyle: cs.outlineStyle, outlineWidth: parseFloat(cs.outlineWidth) || 0,
    outlineColor: cs.outlineColor,
  };
})()`;

const inventoryProbe = (tab) => `(() => {
  const tabName = ${JSON.stringify(tab)};
  const panels = { inventory: 'invPanelInventory', crafting: 'invPanelCrafting', equipment: 'invPanelEquipment' };
  for (const [name, id] of Object.entries(panels)) document.getElementById(id).classList.toggle('hidden', name !== tabName);
  const rect = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const n = (v) => Math.round(v * 100) / 100;
    return { x: n(r.left), y: n(r.top), r: n(r.right), b: n(r.bottom), w: n(r.width), h: n(r.height) };
  };
  const card = document.querySelector('.inventory-card');
  const panel = document.getElementById(panels[tabName]);
  const regions = ['#invGrid', '#invRecipes', '#invEquipSlots', '#invEquipOwned', '#invEquipCraft'].map((sel) => {
    const el = document.querySelector(sel);
    return {
      sel, display: getComputedStyle(el).display, overflowY: getComputedStyle(el).overflowY,
      scrollH: el.scrollHeight, clientH: el.clientHeight, ...rect(el),
    };
  });
  const controls = ${JSON.stringify(TARGET_SELECTORS)}.flatMap((sel) => [...document.querySelectorAll(sel)].map((el, i) => ({
    sel, i, cls: String(el.className || ''), ...rect(el),
  })));
  const outside = controls.filter((c) => c.w > 0 && (c.x < -1 || c.y < -1 || c.r > innerWidth + 1 || c.b > innerHeight + 1))
    .map((c) => ({ sel: c.sel, i: c.i, rect: { x: c.x, y: c.y, r: c.r, b: c.b } }));
  const tiny = controls.filter((c) => c.w > 0 && (c.w < 44 || c.h < 44))
    .map((c) => ({ sel: c.sel, i: c.i, w: c.w, h: c.h }));
  const cardRect = rect(card);
  return {
    tab: tabName,
    card: cardRect,
    cardFits: cardRect.x >= -1 && cardRect.y >= -1 && cardRect.r <= innerWidth + 1 && cardRect.b <= innerHeight + 1,
    cardScrollW: card.scrollWidth, cardClientW: card.clientWidth,
    panel: rect(panel),
    regions, controls, outside, tiny,
    docScroll: document.documentElement.scrollHeight > innerHeight + 1 || document.body.scrollHeight > innerHeight + 1 || scrollY !== 0,
  };
})()`;

const SETUP = `(() => {
  const game = document.getElementById('game');
  game.classList.remove('hidden');
  document.getElementById('home').classList.add('hidden');
  document.getElementById('touchControls').classList.add('visible');
  const stack = document.getElementById('toastStack');
  if (!stack.children.length) {
    for (const kind of ['info', 'success', 'warn', 'error']) {
      const toast = document.createElement('div');
      toast.className = 'toast';
      toast.dataset.kind = kind;
      const text = document.createElement('span');
      text.className = 'toast-text';
      text.textContent = 'Message ' + kind;
      const dismiss = document.createElement('button');
      dismiss.type = 'button';
      dismiss.className = 'toast-dismiss';
      dismiss.setAttribute('aria-label', 'Dismiss');
      dismiss.textContent = '\u00d7';
      toast.append(text, dismiss);
      stack.append(toast);
    }
  }
  for (const b of document.querySelectorAll('.inv-detail-actions .btn')) b.classList.remove('hidden');
  const grid = document.getElementById('invGrid');
  if (!grid.children.length) {
    for (let i = 0; i < 40; i++) {
      const slot = document.createElement('div');
      slot.className = 'inv-slot';
      slot.textContent = 'B' + i;
      grid.append(slot);
    }
  }
  const recipes = document.getElementById('invRecipes');
  if (!recipes.children.length) {
    for (let i = 0; i < 6; i++) {
      const recipe = document.createElement('div');
      recipe.className = 'inv-recipe';
      recipe.innerHTML = '<div class="inv-recipe-head"><span class="inv-recipe-name">Recipe ' + i + '</span><span class="inv-recipe-state">Can craft</span></div><div class="inv-recipe-actions"><button type="button" class="btn btn-secondary">Craft ' + i + '</button></div>';
      recipes.append(recipe);
    }
  }
  for (const id of ['invEquipOwned', 'invEquipCraft']) {
    const list = document.getElementById(id);
    if (!list.children.length) {
      for (let i = 0; i < 8; i++) {
        const card = document.createElement('div');
        card.className = 'equip-card';
        card.innerHTML = '<div class="equip-card-head"><span class="equip-name">Gear ' + i + '</span></div><div class="equip-actions"><button type="button" class="btn btn-secondary">Equip</button></div>';
        list.append(card);
      }
    }
  }
  return true;
})()`;

let server;
let chrome;
let profile;
let socket;
let baseUrl;

async function runViewport({ width, height }) {
  const label = `${width}x${height}`;
  await send('Emulation.setEmulatedMedia', { features: [] });
  await send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: 1, mobile: true, screenWidth: width, screenHeight: height,
  });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Page.navigate', { url: `${baseUrl}/__ux_fixture.html` });
  if (!(await waitFor("document.readyState === 'complete' && !!document.querySelector('.inventory-card')"))) {
    throw new Error(`${label}: fixture did not load`);
  }
  await evaluate(SETUP);
  await frames(2);

  const game = await evaluate(GAMEPLAY_PROBE);
  measurements[label] = { gameplay: game, inventory: {}, reducedMotion: null, focus: null };

  check(`${label}: document and body do not scroll during gameplay`,
    game.scroll.docOverflowY === 'hidden' && game.scroll.bodyOverflowY === 'hidden' &&
    game.scroll.docH <= game.scroll.h + 1 && game.scroll.bodyH <= game.scroll.h + 1 &&
    game.scroll.x === 0 && game.scroll.y === 0, game.scroll);

  const hudButtons = game.buttons.filter((b) => String(b.cls).includes('hud-view-btn') || String(b.cls).includes('hud-inv-btn'));
  check(`${label}: HUD view and inventory buttons are at least 44x44`,
    hudButtons.length >= 2 && hudButtons.every((b) => b.w >= 44 && b.h >= 44), hudButtons);
  const touchButtons = game.buttons.filter((b) => String(b.cls).includes('touch-btn'));
  check(`${label}: all touch buttons are at least 44x44 and on-screen`,
    touchButtons.length >= 5 && touchButtons.every((b) => b.w >= 44 && b.h >= 44 && b.x >= -1 && b.y >= -1 && b.r <= width + 1 && b.b <= height + 1),
    touchButtons.map((b) => ({ sel: b.sel, w: b.w, h: b.h, y: b.y, b: b.b })));

  const t = game.toast;
  const right = parseFloat(t.right);
  const bottom = parseFloat(t.bottom);
  check(`${label}: toast stack is fixed bottom/right with safe-area offsets`,
    t.position === 'fixed' && Number.isFinite(right) && right >= 0 && Number.isFinite(bottom) && bottom >= 0 &&
    Math.abs(t.rect.b - (height - bottom)) <= 1 && Math.abs(t.rect.r - (width - right)) <= 1 &&
    t.rect.y >= -1 && t.role === 'log' && t.live === 'polite',
    { position: t.position, right: t.right, bottom: t.bottom, rect: t.rect, role: t.role, live: t.live });
  check(`${label}: toast layer sits above HUD but below dialogs and only dismiss is interactive`,
    Number(t.z) > Number(t.hudZ) && Number(t.z) < Number(t.dialogZ) && Number(t.z) < Number(t.inventoryZ) &&
    t.pointerEvents === 'none' && t.toasts.length === 4 &&
    t.toasts.every((item) => item.pointerEvents === 'none' && item.dismissPointerEvents === 'auto'),
    { z: t.z, hudZ: t.hudZ, dialogZ: t.dialogZ, inventoryZ: t.inventoryZ, pointerEvents: t.pointerEvents,
      itemPointer: t.toasts.map((item) => item.pointerEvents), dismissPointer: t.toasts.map((item) => item.dismissPointerEvents) });
  const visibleToasts = t.toasts.filter((item) => item.display !== 'none');
  const toastTextOk = visibleToasts.length >= 3 && visibleToasts.every((item) => {
    const textContrast = contrastRatio(item.textColor, item.bg);
    const dismissContrast = contrastRatio(item.dismissColor, item.dismissBg);
    return item.font >= 12 && item.textFont >= 12 && item.dismiss && item.dismiss.w >= 44 && item.dismiss.h >= 44 &&
      textContrast !== null && textContrast >= 4.5 && dismissContrast !== null && dismissContrast >= 4.5;
  });
  check(`${label}: toasts use >=12px high-contrast text and a 44px dismiss target`, toastTextOk,
    visibleToasts.map((item) => ({
      kind: item.kind, display: item.display, font: item.font, textFont: item.textFont,
      dismiss: item.dismiss && { w: item.dismiss.w, h: item.dismiss.h },
      textContrast: contrastRatio(item.textColor, item.bg),
      dismissContrast: contrastRatio(item.dismissColor, item.dismissBg),
    })));
  const overlaps = t.neighbours.filter((n) => n.w > 0 && n.h > 0 &&
    Math.min(n.r, t.rect.r) - Math.max(n.x, t.rect.x) > 0 &&
    Math.min(n.b, t.rect.b) - Math.max(n.y, t.rect.y) > 0).map((n) => n.sel);
  check(`${label}: toast stack is separated from the HUD, status pill and touch zones`,
    overlaps.length === 0, { overlaps, neighbours: t.neighbours.map((n) => ({ sel: n.sel, x: n.x, y: n.y, r: n.r, b: n.b })) });
  const accents = t.toasts.map((item) => item.accent);
  check(`${label}: info/success/warn/error have distinct kind colors`,
    accents.length === 4 && new Set(accents).size === 4 &&
    ['info', 'success', 'warn', 'error'].every((kind) => t.toasts.some((item) => item.kind === kind)), accents);

  check(`${label}: scrolling is scoped to UI containers`,
    game.scrollContainers.every((c) => c.overflowY === 'auto' || c.overflowY === 'scroll'), game.scrollContainers);

  await evaluate("document.getElementById('viewBtn').focus(); true");
  let focus = null;
  for (let i = 0; i < 4; i++) {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
    focus = await evaluate(focusProbe);
    if (focus.focusVisible) break;
  }
  measurements[label].focus = focus;
  check(`${label}: keyboard focus has a visible outline`,
    Boolean(focus && focus.focusVisible && focus.outlineStyle !== 'none' && focus.outlineWidth >= 2), focus);

  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await frames(1);
  const reduced = await evaluate(reducedMotionProbe);
  await send('Emulation.setEmulatedMedia', { features: [] });
  measurements[label].reducedMotion = reduced;
  check(`${label}: reduced motion disables the toast entrance`,
    reduced.animationName === 'none' && parseFloat(reduced.animationDuration) === 0 && parseFloat(reduced.opacity) === 1, reduced);

  await evaluate("(() => { document.getElementById('game').classList.add('inventory-open'); document.getElementById('inventoryModal').classList.remove('hidden'); return true; })()");
  await frames(2);
  const tabProbes = {};
  for (const tab of TABS) {
    const probe = await evaluate(inventoryProbe(tab));
    await frames(1);
    tabProbes[tab] = probe;
    check(`${label}/${tab}: inventory card is at least 800px wide and fits the viewport`,
      probe.card.w >= 800 && probe.cardFits && probe.cardScrollW <= probe.cardClientW + 1,
      { w: probe.card.w, h: probe.card.h, fits: probe.cardFits, scrollW: probe.cardScrollW, clientW: probe.cardClientW });
    const mainRegion = { inventory: '#invGrid', crafting: '#invRecipes', equipment: '#invEquipOwned' }[tab];
    const scrollRegions = probe.regions.filter((r) => r.display !== 'none' && r.h >= 180 && ['auto', 'scroll', 'visible'].includes(r.overflowY));
    check(`${label}/${tab}: a list/scroll region is at least 180px tall`,
      scrollRegions.length >= 1 && probe.regions.some((r) => r.sel === mainRegion && r.h >= 180 && ['auto', 'scroll', 'visible'].includes(r.overflowY)),
      { mainRegion, regions: probe.regions.map((r) => ({ sel: r.sel, h: r.h, overflowY: r.overflowY, scrollH: r.scrollH, clientH: r.clientH })) });
    check(`${label}/${tab}: interactive controls are >=44x44 and not clipped`,
      probe.tiny.length === 0 && probe.outside.length === 0 && !probe.docScroll,
      { tiny: probe.tiny, outside: probe.outside, docScroll: probe.docScroll, controls: probe.controls.length });
  }
  measurements[label].inventory = tabProbes;

  await evaluate("(() => { document.getElementById('inventoryModal').classList.add('hidden'); document.getElementById('game').classList.remove('inventory-open'); return true; })()");
}

let nextId = 1;
const waiting = new Map();
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    waiting.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  for (let i = 0; ; i++) {
    try {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    } catch (error) {
      if (i >= 8 || !/navigated or closed|Execution context was destroyed/.test(error.message)) throw error;
      await sleep(150);
    }
  }
}
const frames = (n = 2) => evaluate(`new Promise(r => { let k = ${n}; const f = () => (--k <= 0 ? r(true) : requestAnimationFrame(f)); requestAnimationFrame(f); })`);
async function waitFor(expression, tries = 100) {
  for (let i = 0; i < tries; i++) {
    try { if (await evaluate(expression)) return true; } catch {}
    await sleep(100);
  }
  return false;
}

try {
  const css = readFileSync(path.join(root, 'src', 'styles.css'), 'utf8');
  const keyframes = css.match(/@keyframes\s+toast-in\s*\{([\s\S]*?)\}/)?.[1]?.trim() || '';
  check('css: toast entrance uses opacity only (no translateY/transform)',
    /opacity/.test(keyframes) && !/(translate|transform)/i.test(keyframes), keyframes.replace(/\s+/g, ' '));

  const fixture = buildFixture();
  server = createServer((req, res) => {
    let pathname;
    try { pathname = new URL(req.url, 'http://127.0.0.1').pathname; } catch { res.writeHead(400); res.end('bad url'); return; }
    if (pathname === '/__ux_fixture.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(fixture);
      return;
    }
    const file = path.resolve(root, `.${decodeURIComponent(pathname)}`);
    if (!file.startsWith(`${root}${path.sep}`) || !existsSync(file)) {
      res.writeHead(404); res.end('not found'); return;
    }
    res.writeHead(200, { 'Content-Type': file.endsWith('.css') ? 'text/css; charset=utf-8' : 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  profile = mkdtempSync(path.join(tmpdir(), 'cc-ux-layout-'));
  chrome = spawn(CHROME, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--window-size=1024,600',
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', 'about:blank',
  ], { stdio: 'ignore' });
  let port = null;
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !port; i++) {
    if (existsSync(portFile)) port = readFileSync(portFile, 'utf8').split('\n')[0];
    else await sleep(100);
  }
  if (!port) throw new Error('Chrome did not expose a debugging port');

  const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const page = pages.find((p) => p.type === 'page');
  if (!page) throw new Error('Chrome exposed no page target');
  socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && waiting.has(message.id)) {
      const { resolve, reject } = waiting.get(message.id);
      waiting.delete(message.id);
      message.error ? reject(new Error(message.error.message)) : resolve(message.result);
    }
  };
  await send('Page.enable');
  await send('Runtime.enable');

  for (const viewport of VIEWPORTS) await runViewport(viewport);
} catch (error) {
  check('gate-runtime', false, String(error?.stack || error).split('\n').slice(0, 2).join(' | '));
} finally {
  const failed = results.filter((r) => !r.ok).length;
  const artifact = {
    gate: 'ux-layout-148a',
    method: 'headless-chrome-cdp',
    viewports: VIEWPORTS.map((v) => `${v.width}x${v.height}`),
    checks: results,
    measurements,
    summary: { total: results.length, passed: results.length - failed, failed },
  };
  mkdirSync(path.dirname(artifactPath), { recursive: true });
  writeFileSync(artifactPath, `${JSON.stringify(artifact, null, 2)}\n`);
  try { socket?.close(); } catch {}
  try { chrome?.kill('SIGKILL'); } catch {}
  try { if (profile) rmSync(profile, { recursive: true, force: true }); } catch {}
  try { server?.close(); } catch {}
  console.log(`UX layout 148a: ${artifact.summary.passed}/${artifact.summary.total} passed; artifact artifacts/ux-layout-148a.json`);
  process.exitCode = failed ? 1 : 0;
}
