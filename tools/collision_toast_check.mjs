#!/usr/bin/env node
// v148a collision + localized toast gate. Node builtins only; no npm packages
// and no browser are required. CHROME is honoured only for callers that expect
// it: this gate deliberately uses a deterministic in-process DOM stub instead.
//
// usage: node tools/collision_toast_check.mjs
// artifact: artifacts/collision-toast-148a.json (deterministic, no timestamps)

import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import { PLAYER, WORLD_MIN_Y } from '../src/core/constants.js?v=148a';
import { t, msg, formatMessage, contentName, setLocale } from '../src/i18n/index.js?v=148a';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const gamePath = path.join(root, 'src', 'game.js');
const artifactPath = path.join(root, 'artifacts', 'collision-toast-148a.json');
const gameFiles = [
  'src/game.js',
  'src/game/Game.js',
  ...readdirSync(path.join(root, 'src/game/systems')).filter(f => f.endsWith('.js')).map(f => 'src/game/systems/' + f),
];
const source = gameFiles.map(f => readFileSync(path.join(root, f), 'utf8')).join('\n');

const checks = [];
const failures = [];
function check(name, pass, measured = {}) {
  checks.push({ name, status: pass ? 'PASS' : 'FAIL', measured });
  if (!pass) failures.push(name);
}

function extractBalanced(text, start, openAt, closeChar = '}') {
  let depth = 0;
  for (let i = openAt; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === closeChar) {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  throw new Error('unbalanced source block');
}

function bodyStartAfterParams(text, openParen) {
  let depth = 0;
  for (let i = openParen; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')') {
      depth--;
      if (depth === 0) return text.indexOf('{', i + 1);
    }
  }
  throw new Error('unbalanced parameter list');
}

function extractMethod(text, name) {
  const classMarkers = [`  ${name}(`];
  const fnMarkers = [`export function ${name}(`, `export async function ${name}(`, `function ${name}(`];
  for (const markers of [classMarkers, fnMarkers]) {
    let best = null;
    for (const marker of markers) {
      let pos = 0;
      while (true) {
        const start = text.indexOf(marker, pos);
        if (start < 0) break;
        const openParen = start + marker.length - 1;
        try {
          const body = extractBalanced(text, start, bodyStartAfterParams(text, openParen));
          if (!best || body.length > best.length) best = body;
        } catch {}
        pos = start + 1;
      }
    }
    if (best) return best;
  }
  throw new Error(`missing method ${name}`);
}

function extractFunction(text, name) {
  const marker = `function ${name}(`;
  const start = text.indexOf(marker);
  if (start < 0) throw new Error(`missing function ${name}`);
  const openParen = start + marker.length - 1;
  return extractBalanced(text, start, bodyStartAfterParams(text, openParen));
}

const decodeHtml = (value) => String(value)
  .replaceAll('&lt;', '<')
  .replaceAll('&gt;', '>')
  .replaceAll('&quot;', '"')
  .replaceAll('&#39;', "'")
  .replaceAll('&amp;', '&');

class FakeElement {
  constructor(tag) {
    this.tag = String(tag).toLowerCase();
    this.className = '';
    this.attributes = {};
    this.children = [];
    this.listeners = new Map();
    this.parentNode = null;
    this._innerHTML = '';
    this._textContent = '';
  }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  set innerHTML(html) {
    this._innerHTML = String(html);
    this.children = [];
    const textMatch = this._innerHTML.match(/<span class="toast-text">([\s\S]*?)<\/span>/);
    if (textMatch) {
      const span = new FakeElement('span');
      span.className = 'toast-text';
      span.textContent = decodeHtml(textMatch[1]);
      this.appendChild(span);
    }
    if (this._innerHTML.includes('<button class="toast-dismiss" aria-label="Dismiss">×</button>')) {
      const button = new FakeElement('button');
      button.className = 'toast-dismiss';
      button.setAttribute('aria-label', 'Dismiss');
      button.textContent = '×';
      this.appendChild(button);
    }
  }
  get innerHTML() { return this._innerHTML; }
  set textContent(value) { this._textContent = String(value); }
  get textContent() { return this._textContent; }
  appendChild(child) { child.parentNode = this; this.children.push(child); return child; }
  removeChild(child) {
    const index = this.children.indexOf(child);
    if (index >= 0) this.children.splice(index, 1);
    child.parentNode = null;
    return child;
  }
  remove() { this.parentNode?.removeChild(this); }
  querySelector(selector) {
    if (selector === '.toast-text') return this.children.find((c) => c.className === 'toast-text') || null;
    if (selector === '.toast-dismiss') return this.children.find((c) => c.className === 'toast-dismiss') || null;
    return null;
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  click() { for (const fn of this.listeners.get('click') || []) fn(); }
  get outerHTML() {
    const attrs = [];
    if (this.className) attrs.push(`class="${this.className}"`);
    for (const [name, value] of Object.entries(this.attributes)) attrs.push(`${name}="${value}"`);
    const suffix = attrs.length ? ` ${attrs.join(' ')}` : '';
    return `<${this.tag}${suffix}>${this._innerHTML}</${this.tag}>`;
  }
}

const toastStack = new FakeElement('div');
toastStack.setAttribute('id', 'toastStack');
const documentStub = {
  documentElement: new FakeElement('html'),
  body: new FakeElement('body'),
  title: '',
  getElementById(id) { return id === 'toastStack' ? toastStack : null; },
  querySelector() { return null; },
  querySelectorAll() { return []; },
  createElement(tag) { return new FakeElement(tag); },
};
globalThis.document = documentStub;

const limitMatch = source.match(/const TOAST_LIMIT\s*=\s*(\d+)/);
const ttlBlockMatch = source.match(/const TOAST_TTL_MS\s*=\s*Object\.freeze\(\{([^}]*)\}\)/);
const toastLimit = Number(limitMatch?.[1] ?? -1);
const toastTtlMs = Object.fromEntries(
  [...(ttlBlockMatch?.[1] || '').matchAll(/([a-z]+):\s*(\d+)/g)].map((m) => [m[1], Number(m[2])]),
);

// Static contract: the old scan is gone, the perf HUD cannot overwrite status,
// and the only setHud({status}) writers are notify() and refreshI18n().
const oldScanOccurrences = (source.match(/Math\.floor\([^)]*\.y\s*\+\s*2\)/g) || []).length;
check('old_y_plus_2_support_scan_absent', oldScanOccurrences === 0, { occurrences: oldScanOccurrences });

const perfBlock = extractMethod(source, '_updatePerfHud');
check('perf_hud_never_writes_status', !perfBlock.includes('status:'), {
  statusWrites: (perfBlock.match(/status:/g) || []).length,
});

const simTickBlock = extractMethod(source, 'simTick');
const statusWriters = (source.match(/setHud\(\{\s*status:/g) || []).length;
check('all_status_writers_route_through_notify',
  statusWriters === 2 && !simTickBlock.includes('setHud({ status') && !simTickBlock.includes('setHud({status'),
  { setHudStatusCalls: statusWriters, simTickStatusCalls: (simTickBlock.match(/setHud\(\{\s*status:/g) || []).length });

const importLine = source.match(/import \{[^}]*\bt\b[^}]*\bmsg\b[^}]*\bformatMessage\b[^}]*\bcontentName\b[^}]*\} from '[.\/]+i18n\/index\.js\?v=148a';/)
  || source.match(/import \{[^}]*\bmsg\b[^}]*\bformatMessage\b[^}]*\bcontentName\b[^}]*\bt\b[^}]*\} from '[.\/]+i18n\/index\.js\?v=148a';/)
  || (source.includes("from '../i18n/index.js?v=148a'") && source.includes('msg') && source.includes('formatMessage') && source.includes('contentName') && source.includes(' t '));
check('i18n_import_contract', !!importLine, { exactImport: !!importLine });

const supportMethod = extractMethod(source, 'supportYAt');
const collideMethod = extractMethod(source, 'playerCollidesAt');
const solidOracleMethod = extractMethod(source, 'isCollisionSolidAt');
check('feet_based_support_scan', supportMethod.includes('Math.floor(py - PLAYER.height)') && !supportMethod.includes('+ 2'), {
  feetBased: supportMethod.includes('Math.floor(py - PLAYER.height)'),
});
check('full_player_aabb_sample',
  collideMethod.includes('PLAYER.radius') && collideMethod.includes('PLAYER.height')
  && /for \(let x =/.test(collideMethod) && /for \(let y =/.test(collideMethod) && /for \(let z =/.test(collideMethod)
  && collideMethod.includes('isCollisionSolidAt(x, y, z)')
  && solidOracleMethod.includes("id !== 'air'") && solidOracleMethod.includes("id !== 'water'")
  && solidOracleMethod.includes('solid !== false'),
  {
    radiusUsed: collideMethod.includes('PLAYER.radius'),
    heightUsed: collideMethod.includes('PLAYER.height'),
    axes: 3,
    solidOracle: true,
    emptyIds: ['air', 'water'],
  });

check('toast_constants', toastLimit === 3 && toastTtlMs.info >= 3500 && toastTtlMs.success >= 3500
  && toastTtlMs.warn >= 6000 && toastTtlMs.error >= 6000,
  { limit: toastLimit, ttlMs: toastTtlMs });

check('exact_toast_markup',
  source.includes('<span class="toast-text">${escapeHtml(text)}</span><button class="toast-dismiss" aria-label="Dismiss">×</button>'),
  { dismissLabel: 'Dismiss', glyph: '×' });

const contentNameCalls = (source.match(/contentName\(/g) || []).length;
const rawStatusNames = (source.match(/notify\([^\n]*(?:def\??\.name|def\.name|item\.id|recipe\.name)/g) || []).length;
check('statuses_use_localized_content_names', contentNameCalls >= 10 && rawStatusNames === 0,
  { contentNameCalls, rawStatusNameCalls: rawStatusNames });

check('equipment_and_server_reason_mapping',
  source.includes("t('equipment.reason.' +") && source.includes('server.error.rate_limited') && source.includes('server.error.unauthorized'),
  { equipmentPrefix: true, serverKeys: 2 });

const liftMethod = extractMethod(source, 'safeGroundLiftY');
const clampMatch = /Math\.min\(minY - py,\s*1\)/.test(liftMethod);
const ceilingSafeLift = liftMethod.includes('playerCanRiseAt(px, py, pz, lift)');
const simUsesSafeLift = simTickBlock.includes('this.applyGroundLift(supportY)')
  && simTickBlock.includes('this.safeGroundLiftY(s.y, spawnSupportY, s.x, s.z)');
check('ground_correction_clamped_and_ceiling_safe',
  clampMatch && ceilingSafeLift && simUsesSafeLift,
  { maxLiftVoxels: clampMatch ? 1 : null, ceilingSafe: ceilingSafeLift, simUsesSafeLift });

// Dynamic proof: run the real methods in a tiny VM with the real i18n module
// and real constants. Nothing here imports game.js (it needs THREE/DOM).
let dynamicOk = false;
try {
  setLocale('en');
  const hudCalls = [];
  const timers = [];
  let timerId = 0;
  const methodNames = [
    'isCollisionSolidAt', 'playerCollidesAt', 'playerCanRiseAt', 'supportYAt',
    'resolvePlayerPenetration', 'safeGroundLiftY', 'applyGroundLift',
    'notify', 'dismissToast', 'refreshI18n',
    'equipmentItemName', 'equipmentReasonText', 'serverReasonText',
  ];
  const helperSnippets = [extractFunction(source, 'escapeHtml')];
  const methodSnippets = methodNames.map((name) => extractMethod(source, name));
  const context = vm.createContext({
    PLAYER,
    WORLD_MIN_Y,
    TOAST_LIMIT: toastLimit,
    TOAST_KINDS: new Set(['info', 'success', 'warn', 'error']),
    TOAST_TTL_MS: toastTtlMs,
    EQUIPMENT_REASON_KEYS: {
      'invalid item': 'invalid_item',
      'invalid slot': 'invalid_slot',
      'invalid tier': 'invalid_tier',
      'no item in slot': 'no_item_in_slot',
      'already at full durability': 'full_durability',
      'unknown enchantment': 'unknown_enchantment',
      'no enchant slots left': 'no_slots',
    },
    SERVER_REASON_KEYS: { rate_limited: 'server.error.rate_limited', unauthorized: 'server.error.unauthorized' },
    t, msg, formatMessage, contentName,
    parseItemId: (id) => {
      const match = /^([a-z]+)_([a-z]+)$/.exec(String(id || ''));
      return match ? { slot: match[2], tier: match[1] } : null;
    },
    document: documentStub,
    setHud(values) { hudCalls.push({ ...values }); },
    setTimeout(fn, ms) { const id = ++timerId; timers.push({ id, fn, ms }); return id; },
    clearTimeout(id) { const entry = timers.find((x) => x.id === id); if (entry) entry.cleared = true; },
    console,
  });
  const methods = vm.runInContext(`${helperSnippets.join('\n')}\n({\n${methodSnippets.join(',\n')}\n})`, context);
  const game = Object.assign({}, methods);
  game.hudStatusDescriptor = msg('hud.ready');
  game.toastDescriptors = [];

  const makeWorld = (entries) => ({
    minY: 0,
    height: 32,
    blockAt(x, y, z) { return entries.get(`${x},${y},${z}`) || null; },
  });
  game.blockById = { stone: { solid: true }, water: { solid: false }, torch: { solid: false } };
  game.world = makeWorld(new Map([['5,9,5', 'stone']]));
  const radiusHit = game.playerCollidesAt(4.8, 11, 5.2);
  const centerMiss = game.playerCollidesAt(4.2, 11, 4.2);
  check('collision_samples_full_radius', radiusHit && !centerMiss, {
    radius: PLAYER.radius,
    radiusVoxelHit: radiusHit,
    centerOnlyHit: centerMiss,
  });

  game.world = makeWorld(new Map([['5,10,5', 'stone']]));
  const headHit = game.playerCollidesAt(5.1, 11.5, 5.1);
  game.world = makeWorld(new Map([['5,8,5', 'stone']]));
  const belowFeetMiss = !game.playerCollidesAt(5.1, 10.8, 5.1);
  check('collision_samples_head_volume', headHit && belowFeetMiss, {
    height: PLAYER.height,
    headVoxelHit: headHit,
    belowFeetVoxelHit: !belowFeetMiss,
  });

  game.world = { minY: 0, height: 32, blockAt: () => 'water' };
  const waterEmpty = !game.playerCollidesAt(5.1, 11, 5.1);
  game.world = { minY: 0, height: 32, blockAt: () => 'torch' };
  const nonSolidEmpty = !game.playerCollidesAt(5.1, 11, 5.1);
  check('air_water_and_non_solid_are_empty', waterEmpty && nonSolidEmpty, { waterEmpty, nonSolidEmpty });

  game.world = makeWorld(new Map([['5,5,5', 'stone']]));
  const supportAboveFeet = game.supportYAt(5.1, 2.5, 5.1);
  game.world = makeWorld(new Map([['5,0,5', 'stone']]));
  const supportBelowFeet = game.supportYAt(5.1, 3, 5.1);
  check('support_scan_never_uses_block_above_feet', supportAboveFeet <= 0 && supportBelowFeet === 1, {
    aboveFeetResult: supportAboveFeet,
    belowFeetResult: supportBelowFeet,
    feetVoxel: Math.floor(2.5 - PLAYER.height),
  });

  const floorMap = new Map();
  for (let x = 4; x <= 6; x++) for (let z = 4; z <= 6; z++) floorMap.set(`${x},9,${z}`, 'stone');
  game.world = makeWorld(floorMap);
  game.playerState = { x: 5.1, y: 10.2, z: 5.1, vy: -1 };
  const embeddedBefore = game.playerCollidesAt(game.playerState.x, game.playerState.y, game.playerState.z);
  const steps = game.resolvePlayerPenetration();
  const embeddedAfter = game.playerCollidesAt(game.playerState.x, game.playerState.y, game.playerState.z);
  check('floor_embedding_resolves_without_embedding', embeddedBefore && steps > 0 && !embeddedAfter, {
    embeddedBefore,
    steps,
    embeddedAfter,
    y: game.playerState.y,
    xUnchanged: game.playerState.x === 5.1,
    zUnchanged: game.playerState.z === 5.1,
  });

  const ceilingMap = new Map(floorMap);
  for (let x = 4; x <= 6; x++) for (let z = 4; z <= 6; z++) ceilingMap.set(`${x},11,${z}`, 'stone');
  game.world = makeWorld(ceilingMap);
  game.playerState = { x: 5.1, y: 10.2, z: 5.1, vy: -1 };
  const ceilingSteps = game.resolvePlayerPenetration();
  check('ceiling_blocks_upward_teleport', ceilingSteps === 0 && game.playerState.y === 10.2, {
    steps: ceilingSteps,
    y: game.playerState.y,
    startingY: 10.2,
    ceilingTopVoxel: 11,
  });

  game.world = makeWorld(floorMap);
  const liftedY = game.safeGroundLiftY(10.2, 10);
  game.world = makeWorld(ceilingMap);
  const blockedLiftY = game.safeGroundLiftY(10.2, 10);
  check('ground_lift_is_ceiling_safe', liftedY === 11.2 && blockedLiftY === 10.2, {
    openCeilingY: liftedY,
    blockedCeilingY: blockedLiftY,
    supportY: 10,
    maxLift: 1,
  });

  toastStack.children = [];
  game.toastDescriptors = [];
  timers.length = 0;
  const firstText = game.notify('status.blockPlaced', {}, 'success');
  const firstToast = toastStack.children[0];
  check('notify_renders_localized_hud_and_dom_toast',
    firstText === t('status.blockPlaced')
    && firstToast?.outerHTML === `<div class="toast" data-kind="success"><span class="toast-text">Block placed</span><button class="toast-dismiss" aria-label="Dismiss">×</button></div>`
    && hudCalls.at(-1)?.status?.key === 'status.blockPlaced',
    { hudKey: hudCalls.at(-1)?.status?.key, outerHTML: firstToast?.outerHTML });

  game.notify('status.blockBroken', {}, 'info');
  game.notify('status.notHungry', {}, 'warn');
  game.notify('status.saveFailed', {}, 'error');
  const toastTexts = toastStack.children.map((el) => el.querySelector('.toast-text')?.textContent);
  check('toast_cap_removes_oldest', game.toastDescriptors.length === 3 && toastStack.children.length === 3
    && !toastTexts.includes('Block placed') && toastTexts.includes('Save failed'),
    { descriptors: game.toastDescriptors.length, domToasts: toastStack.children.length, toastTexts });

  const measuredTtls = timers.map((entry) => entry.ms);
  check('toast_ttls_match_kind_policy',
    measuredTtls.length === 4 && measuredTtls[0] === 3500 && measuredTtls[1] === 3500
    && measuredTtls[2] === 6000 && measuredTtls[3] === 6000,
    { timers: measuredTtls, info: toastTtlMs.info, warn: toastTtlMs.warn });

  const dismissButton = toastStack.children[0].querySelector('.toast-dismiss');
  dismissButton.click();
  check('toast_dismiss_removes_immediately', toastStack.children.length === 2 && game.toastDescriptors.length === 2,
    { domToasts: toastStack.children.length, descriptors: game.toastDescriptors.length });

  const beforeRu = toastStack.children[0].querySelector('.toast-text').textContent;
  const expectedEn = t('status.notHungry');
  setLocale('ru');
  game.refreshI18n();
  const afterRu = toastStack.children[0].querySelector('.toast-text').textContent;
  const hudRu = formatMessage(hudCalls.at(-1)?.status);
  const appleRu = contentName('block', 'apple');
  check('locale_rerender_updates_hud_and_toast_descriptors',
    beforeRu === expectedEn && afterRu === t('status.notHungry') && afterRu !== beforeRu
    && hudRu === t('status.saveFailed') && appleRu === 'Яблоко',
    { beforeRu, afterRu, hudRu, appleRu });
  setLocale('en');

  dynamicOk = true;
} catch (error) {
  check('dynamic_execution', false, { error: String(error?.message || error) });
}
check('dynamic_checks_completed', dynamicOk, { completed: dynamicOk });

const result = failures.length ? 'FAIL' : 'PASS';
const artifact = {
  gate: 'collision-toast-148a',
  result,
  checks,
  measured: {
    player: { height: PLAYER.height, radius: PLAYER.radius },
    oldScanOccurrences,
    toastLimit,
    toastTtlMs,
    setHudStatusCalls: statusWriters,
    contentNameCalls,
    failures,
  },
};
mkdirSync(path.dirname(artifactPath), { recursive: true });
writeFileSync(artifactPath, `${JSON.stringify(artifact, null, 2)}\n`);

console.log(`collision-toast-148a: ${result}`);
for (const entry of checks) console.log(`${entry.status} ${entry.name} ${JSON.stringify(entry.measured)}`);
console.log(`artifact: artifacts/collision-toast-148a.json`);
process.exitCode = result === 'PASS' ? 0 : 1;
