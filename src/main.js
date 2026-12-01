import { Game } from './game.js?v=148a';
import { renderPreview, setHud, setUiDensity, createInventoryUI, createContainerUI } from './ui/dom.js?v=148a';
import { isTouchDevice } from './input/controller.js?v=148a';
import { clearWorldState, loadWorldState, importWorldState } from './world/storage.js?v=148a';
import { createBlockRegistry, createRecipeRegistry, createEventBus, createModAPI } from './mod/api.js?v=148a';
import { createMaterials } from './render/textures.js?v=148a';
import { renderCrafting } from './ui/dom.js?v=148a';
import { log } from './core/log.js?v=148a';
import { msg } from './i18n/index.js?v=148a';
import { initLanguage } from './ui/language.js?v=148a';
import { syncSettingsUI, bindSettings } from './ui/settings.js?v=148a';
import { setupPwa } from './ui/pwa.js?v=148a';
window.__cubeLog = log;

import { BLOCKS, RECIPES } from './core/constants.js?v=148a';

let game = null;
initLanguage(() => game?.refreshI18n?.());
let seed = Math.floor(Math.random() * 1_000_000);
setHud({
  seed: msg('hud.seed', { seed }),
  blocks: msg('hud.edits', { count: 0 }),
  status: msg('hud.ready'),
  selected: msg('content.block.grass.name'),
  time: msg('hud.day'),
  level: msg('hud.level', { level: 1 }),
  xp: msg('hud.xp', { xp: 0 }),
  gear: msg('hud.gear', { count: 0 }),
  save: msg('hud.saveEmpty'),
  net: msg('hud.online'),
  target: msg('hud.noBlock'),
});
const events = createEventBus();
const blockRegistry = createBlockRegistry(BLOCKS, events);
const recipeRegistry = createRecipeRegistry(RECIPES, events);
let modApi;
modApi = createModAPI({ blockRegistry, recipeRegistry, events, getGame: () => game });
window.FreeSandboxModAPI = modApi;
window.FreeSandboxModAPI.ready = false;
events.on('registry:block', () => {
  if (!game) return;
  game.blocks = blockRegistry.all();
  game.blockById = Object.fromEntries(game.blocks.map(b => [b.id, b]));
  game.fullMaterials = createMaterials(null, game.blocks);
  game.fastMaterials = createMaterials(null, game.blocks, { fast: true });
  game.materials = game._usingFastMaterials ? game.fastMaterials : game.fullMaterials;
  game.rebuildInstances?.();
  game.refreshHotbar?.();
});
events.on('registry:recipe', () => {
  if (!game) return;
  renderCrafting(game.inventory, (id) => game.craft(id), recipeRegistry.all(), blockRegistry.all());
});

function seedFromInput(fallback) {
  const raw = document.getElementById('seedInput')?.value?.trim();
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.abs(Math.floor(parsed)) % 1_000_000;
}

async function boot() {
  const params = new URLSearchParams(location.search);
  const querySeed = Number(params.get('seed'));
  const saved = await loadWorldState();
  if (saved?.seed) seed = saved.seed;
  if (params.has('seed') && Number.isFinite(querySeed)) seed = Math.abs(Math.floor(querySeed)) % 1_000_000;
  renderPreview(seed);
  // A fast Play click can land while loadWorldState() is still pending. Do not
  // boot a second game on top of the one that click already started.
  if (params.has('autostart') && !game) startGame(seed);
}
boot();

const home = document.getElementById('home');
const gameEl = document.getElementById('game');
const canvas = document.getElementById('gameCanvas');
const pauseMenu = document.getElementById('pauseMenu');
const touchControls = document.getElementById('touchControls');

// Inventory modal reads the live game through getState and writes only through
// the existing game callbacks (setSelected/craft/eat). All dialog keyboard
// handling lives in createInventoryUI so it cannot leak into gameplay input.
let inventoryUI = null;
inventoryUI = createInventoryUI({
  getState: () => game ? {
    inventory: game.inventory || {},
    blocks: game.blocks || [],
    recipes: game.recipeRegistry?.all?.() || RECIPES,
    selected: game.selected,
    paused: !!game.paused,
    equipment: game.equipment || null,
    equipmentItems: game.equipmentItems || [],
    equipmentStats: game.equipmentStats || null,
  } : null,
  onEquip: (index) => { const item = game?.equipmentItems?.[Number(index)]; if (item) game?.equipEquipmentItem?.(item); },
  onUnequip: (slot) => game?.unequipEquipment?.(slot),
  onRepair: (slot) => game?.repairEquipment?.(slot),
  onEnchant: (slot, name) => game?.enchantEquipment?.(slot, name),
  onCraftEquipment: (id) => game?.craftEquipment?.(id),
  onCraft: (id, n = 1) => {
    if (n > 1 && typeof game?.craftAll === 'function') return game.craftAll(id);
    let done = 0;
    for (let i = 0; i < n; i++) {
      if (game?.craft?.(id)) done++;
      else break;
    }
    return done;
  },
  onSelect: (id) => game?.setSelected?.(id),
  onEat: (id) => { if (game) { game.setSelected(id); game.eatSelected(); } },
  onOpen: (wasPaused) => {
    if (!wasPaused) game?.togglePause(true);
    gameEl.classList.add('inventory-open');
    pauseMenu.classList.add('hidden');
  },
  onClose: (returnToPause) => {
    gameEl.classList.remove('inventory-open');
    if (returnToPause) {
      pauseMenu.classList.remove('hidden');
      document.getElementById('inventoryBtn')?.focus?.();
    } else {
      game?.togglePause(false);
      if (isTouchDevice()) document.getElementById('invBtn')?.focus?.();
    }
  },
});
window.__inventoryModal = inventoryUI;

let containerUI = null;
containerUI = createContainerUI({
  getGame: () => game,
  onOpen: () => {
    game?.togglePause?.(true);
    gameEl.classList.add('inventory-open');
    pauseMenu.classList.add('hidden');
  },
  onClose: () => {
    gameEl.classList.remove('inventory-open');
    game?.togglePause?.(false);
  },
});
window.__containerUI = containerUI;

function startGame(newSeed = seed) {
  inventoryUI?.close?.();
  containerUI?.close?.();
  seed = newSeed;
  renderPreview(seed);
  home.classList.add('hidden');
  gameEl.classList.remove('hidden');
  pauseMenu.classList.add('hidden');
  touchControls.classList.toggle('visible', isTouchDevice());
  document.body.classList.toggle('touch-game', isTouchDevice());
  if (game) game.destroy();
  game = new Game(canvas, {
    seed,
    blockRegistry,
    recipeRegistry,
    events,
    onPause: (p) => {
      pauseMenu.classList.toggle('hidden', !p);
      if (p) gameEl.classList.remove('captured');
      if (p && document.pointerLockElement === canvas) document.exitPointerLock?.();
      if (p) {
        document.getElementById('settingsPanel').classList.add('hidden');
        document.getElementById('craftPanel').classList.add('hidden');
        import('./ui/dom.js?v=148a').then(({ renderCrafting }) => renderCrafting(game.inventory, (id) => game.craft(id), recipeRegistry.all(), blockRegistry.all()));
        document.getElementById('resumeBtn').focus();
      } else {
        canvas.focus();
      }
    },
  });
  window.__game = game;
  const hudSeedInput = document.getElementById('hudSeedInput');
  if (hudSeedInput) hudSeedInput.value = String(seed);
  window.FreeSandboxModAPI.ready = true;
  events.emit('game:start', { seed });
}

const on = (id, ev, fn) => { const el = document.getElementById(id); if (el) el.addEventListener(ev, fn); else log.warn('ui.missing', { id, ev }); };
const onclick = (id, fn) => on(id, 'click', (e) => { log.action('ui.click', { id }); fn(e); });

function notify(key, vars = {}, kind = 'info') {
  if (game?.notify) return game.notify(key, vars, kind);
  setHud({ status: msg(key, vars) });
}

onclick('playBtn', () => startGame(seedFromInput(seed)));
onclick('seedBtn', () => { seed = Math.floor(Math.random() * 1_000_000); renderPreview(seed); });
onclick('menuBtn', () => game?.togglePause(true));
onclick('viewBtn', () => game?.toggleCameraMode?.());
onclick('invBtn', () => inventoryUI?.open());
onclick('inventoryBtn', () => inventoryUI?.open());
onclick('resumeBtn', () => game?.togglePause(false));
onclick('saveBtn', async () => { log.action('save.click'); await game?.save(); });
onclick('exportBtn', async () => { log.action('export.click', { format:'freesandbox' }); await game?.exportSave('freesandbox'); });
onclick('exportJsonBtn', async () => { log.action('export.click', { format:'json' }); await game?.exportSave('json'); });
onclick('settingsBtn', () => {
  const panel = document.getElementById('settingsPanel');
  panel?.classList.toggle('hidden');
  document.getElementById('craftPanel')?.classList.add('hidden');
  if (game) syncSettingsUI(game.settings);
});
onclick('craftBtn', async () => {
  const panel = document.getElementById('craftPanel');
  panel?.classList.toggle('hidden');
  document.getElementById('settingsPanel')?.classList.add('hidden');
  if (game) {
    const { renderCrafting } = await import('./ui/dom.js?v=148a');
    renderCrafting(game.inventory, (id) => game.craft(id), recipeRegistry.all(), blockRegistry.all());
  }
});
const handleModEvent = (e) => {
  const mod = e.detail;
  try {
    if (typeof mod === 'function') mod(window.FreeSandboxModAPI);
    else if (mod && typeof mod.init === 'function') mod.init(window.FreeSandboxModAPI);
    log.info('mod.loaded', { hasInit: typeof mod?.init === 'function' });
    events.emit('mod:loaded', { mod });
  } catch (err) { log.error('mod.failed', { message: String(err?.message || err) }); }
};
window.addEventListener('freesandbox:mod', handleModEvent);
window.addEventListener(['cube','craft:mod'].join(''), handleModEvent);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) game?.save?.();
});
window.addEventListener('beforeunload', () => { game?.save?.(); });
document.addEventListener('pointerlockchange', () => {
  if (!game || game.paused) return;
  if (document.pointerLockElement !== canvas && !isTouchDevice()) gameEl.classList.remove('captured');
});

on('hudSeedInput', 'blur', (e) => { e.target.value = String(seed); });
onclick('importBtn', () => document.getElementById('importFile')?.click());
on('importFile', 'change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  log.action('import.start', { name: file.name, size: file.size });
  const data = await importWorldState(file);
  e.target.value = '';
  if (!data) { log.warn('import.failed', { name: file.name }); notify('status.invalidWorldFile', {}, 'warn'); return; }
  // Destroy without saving: the imported save was just written and an async
  // save from the old game would otherwise race and overwrite it.
  if (game) { game.destroy({ save: false }); game = null; }
  seed = data.seed;
  renderPreview(seed);
  startGame(seed);
  log.info('import.ok', { seed: data.seed, version: data.version });
});
onclick('resetBtn', async () => {
  log.action('world.reset');
  if (game) { game.destroy({ save: false }); game = null; }
  await clearWorldState();
  startGame(seed);
});
onclick('newWorldBtn', async () => {
  log.action('world.new');
  if (game) { game.destroy({ save: false }); game = null; }
  await clearWorldState();
  seed = Math.floor(Math.random() * 1_000_000);
  renderPreview(seed);
  startGame(seed);
});
onclick('exitBtn', () => {
  log.action('game.exit');
  inventoryUI?.close?.();
  if (game) { game.destroy(); game = null; window.__game = null; }
  gameEl.classList.remove('captured');
  gameEl.classList.add('hidden');
  home.classList.remove('hidden');
  document.body.classList.remove('touch-game');
});

document.querySelectorAll('.touch-btn').forEach((btn) => btn.addEventListener('click', () => {
  const action = btn.dataset.action;
  if (!game || game.paused) return;
  game.unlockAudio?.();
  // Jump must go through the shared edge queue: game.jump() only touched the
  // render velocity, while simTick() drives the authoritative player state.
  if (action === 'jump') { game.input?.recordPress?.('action'); return; }
  if (action === 'break') game.breakBlock();
  if (action === 'place') game.placeBlock();
  if (action === 'eat') game.eatSelected();
  if (action === 'camera') game.toggleCameraMode();
  if (action === 'menu') game.togglePause(true);
}));

bindSettings({ getGame: () => game, setUiDensity });

function updateNet() { setHud({ net: msg(navigator.onLine ? 'hud.online' : 'hud.offline') }); }
window.addEventListener('online', updateNet);
window.addEventListener('offline', updateNet);
updateNet();

setupPwa({ getGame: () => game, notify });
