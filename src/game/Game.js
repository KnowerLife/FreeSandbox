import * as THREE from 'three';
import { BLOCKS, BLOCK_BY_ID, PLAYER, RECIPES, key, parseKey, chunkCoord, chunkId, CHUNK_SIZE, SECTION_HEIGHT, RENDER_DISTANCE, SIMULATION_DISTANCE, MAX_MOBS, MAX_DROPS, WORLD_HEIGHT, WORLD_MIN_Y, WORLD_MAX_Y, chunkKey, sectionMeshId, sectionsForWorldEdit, worldSectionRange, meshSectionForWorld, worldSectionForMesh, meshJobKey, meshPrefixesForResult } from '../core/constants.js?v=148a';
import { generateWorld, getSpawn, terrainHeight } from '../world/generate.js?v=148a';
import { biomeAt } from '../world/biomes.js?v=148a';
import { mobRng } from '../entities/mobDefs.js?v=148a';
import { createMobMesh, disposeMobMesh } from '../entities/mobMesh.js?v=148a';
import { MOB_ROLES, MOB_BANDS, getMobDef, allMobDefs } from '../features/mobs/defs.js?v=148a';
import { createMobAI, stepMobAI, damageMob } from '../features/mobs/fsm.js?v=148a';
import { createBossState, stepBossPhase, bossDrops } from '../features/mobs/bosses.js?v=148a';
import { canSpawnMob, chooseMobSpawn } from '../features/mobs/spawner.js?v=148a';
import { SETTLEMENT_CELL, isInsideSettlementFootprint, settlementForWorldXZ } from '../features/settlements/layout.js?v=148a';
import { saveWorldState, loadWorldState, clearWorldState, exportWorldState, importWorldState, decodeChanges, selectSavedState } from '../world/storage.js?v=148a';
import { makeStudTexture, createMaterials } from '../render/textures.js?v=148a';
import { SectionVisibility } from '../render/visibility.js?v=148a';
import { makeBlockGeometry } from '../render/blockGeometry.js?v=148a';
import { buildChunkMeshes } from '../render/chunkMesher.js?v=148a';
import { attachInput, isTouchDevice } from '../input/controller.js?v=148a';
import { renderHotbar, renderCrafting, setHud, setUiDensity } from '../ui/dom.js?v=148a';
import { log } from '../core/log.js?v=148a';
import { ChunkManager } from '../world/chunks.js?v=148a';
import { WorldState } from '../engine/world/WorldState.js?v=148a';
import { createPlayerState, stepPlayer, DEFAULT_PLAYER } from '../engine/sim/LocalPlayerSim.js?v=148a';
import { FixedStepLoop } from '../engine/sim/FixedStepLoop.js?v=148a';
import { AuthoritativeServer } from '../engine/net/AuthoritativeServer.js?v=148a';
import { createLoopbackPair } from '../engine/net/LocalLoopback.js?v=148a';
import { NetworkClient } from '../engine/net/NetworkClient.js?v=148a';
import { WsBrowserTransport } from '../engine/net/WsBrowserTransport.js?v=148a';
import { MSG } from '../engine/protocol.js?v=148a';
import { CompatChunk } from '../engine/voxel/ChunkCompat.js?v=148a';
import { decodeCompactChunkEntries } from '../net/chunkDecode.js?v=148a';
import { createSurvivalState, deserializeSurvival, serializeSurvival, tickSurvival, applyDamage, feed, revive, setRespawnPoint, MAX_HEALTH, MAX_HUNGER, MAX_OXYGEN } from '../engine/sim/Survival.js?v=148a';
import { flowWater } from '../world/waterFlow.js?v=148a';
import { caveBiomeAt } from '../features/underground/layers.js?v=148a';
import { extraStructureKindAt } from '../world/structures.js?v=148a';
import { createAudioEngine } from '../audio/AudioEngine.js?v=148a';
import { createReconciler } from '../engine/net/Reconciliation.js?v=148a';
import { createInterest } from '../engine/net/Interest.js?v=148a';
import { createPlayerRig } from '../features/avatar/rig.js?v=148a';
import { createCameraController } from '../features/avatar/camera.js?v=148a';
import { createViewModel } from '../features/avatar/viewmodel.js?v=148a';
import { EQUIP_SLOTS, TIERS, TIER_BY_ID, ITEMS, makeItem, parseItemId } from '../features/equipment/items.js?v=148a';
import { createEquipmentState, deserializeEquipment, serializeEquipment, equip, unequip, repair, enchant, addXp, levelForXp, totalStats, damageFor, miningSpeedFor, applyDurability, canEquip } from '../features/equipment/rules.js?v=148a';
import { msg, formatMessage, contentName, t } from '../i18n/index.js?v=148a';
import { spawnMob as spawnMobImpl } from './systems/mobs.js?v=148a';
import { trySpawnMob as trySpawnMobImpl } from './systems/mobs.js?v=148a';
import { updateDrops as updateDropsImpl } from './systems/mobs.js?v=148a';
import { updateMobs as updateMobsImpl } from './systems/mobs.js?v=148a';
import { attackMob as attackMobImpl } from './systems/mobs.js?v=148a';
import { updateMinimap as updateMinimapImpl } from './systems/render-loop.js?v=148a';
import { loop as loopImpl } from './systems/render-loop.js?v=148a';
import { onNetMessage as onNetMessageImpl } from './systems/net.js?v=148a';
import { pick as pickImpl } from './systems/actions.js?v=148a';
import { placeBlock as placeBlockImpl } from './systems/actions.js?v=148a';
import { isExposed as isExposedChunkImpl } from './systems/chunks.js?v=148a';
import { isGreedyType as isGreedyTypeChunkImpl } from './systems/chunks.js?v=148a';
import { isSolidAt as isSolidAtChunkImpl } from './systems/chunks.js?v=148a';
import { isCollisionSolidAt as isCollisionSolidAtChunkImpl } from './systems/chunks.js?v=148a';
import { resolvePlayerPenetration as resolvePlayerPenetrationChunkImpl } from './systems/chunks.js?v=148a';
import { onChunkLoaded as onChunkLoadedChunkImpl } from './systems/chunks.js?v=148a';
import { buildChunkMeshesFor as buildChunkMeshesForChunkImpl } from './systems/chunks.js?v=148a';
import { rebuildStudChunk as rebuildStudChunkChunkImpl } from './systems/chunks.js?v=148a';
import { updateChunks as updateChunksChunkImpl } from './systems/chunks.js?v=148a';
import { getRenderDistance as getRenderDistanceChunkImpl } from './systems/chunks.js?v=148a';
import { enqueueGreedyMesh as enqueueGreedyMeshChunkImpl } from './systems/chunks.js?v=148a';
import { isGreedyMode as isGreedyModeChunkImpl } from './systems/chunks.js?v=148a';
import { removeBootPlaceholder as removeBootPlaceholderChunkImpl } from './systems/chunks.js?v=148a';
import { initMeshWorker as initMeshWorkerChunkImpl } from './systems/chunks.js?v=148a';
import { applyGreedyResult as applyGreedyResultChunkImpl } from './systems/chunks.js?v=148a';
import { processDeferredChunkBuild as processDeferredChunkBuildChunkImpl } from './systems/chunks.js?v=148a';
import { unloadChunk as unloadChunkChunkImpl } from './systems/chunks.js?v=148a';
import { updateVisibility as updateVisibilityChunkImpl } from './systems/chunks.js?v=148a';
import { updateChunkVisibility as updateChunkVisibilityChunkImpl } from './systems/chunks.js?v=148a';
import { markChunkDirtyForBlock as markChunkDirtyForBlockChunkImpl } from './systems/chunks.js?v=148a';

const TOAST_KINDS = new Set(['info', 'success', 'warn', 'error']);
const TOAST_LIMIT = 3;
const TOAST_TTL_MS = Object.freeze({ info: 3500, success: 3500, warn: 6000, error: 6000 });

const SERVER_REASON_KEYS = {
  rate_limited: 'server.error.rate_limited',
  unauthorized: 'server.error.unauthorized',
};

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

// Crafting costs are in inventory resource ids. Mining diamond ore yields the
// `diamond` repair resource; the other ore ids are stored under their block id.
const EQUIPMENT_CRAFT_COST = {
  wood: { wood: 12 },
  pine: { pine_leaves: 12 },
  stone: { stone: 16 },
  sandstone: { sandstone: 14 },
  cactus: { cactus: 12 },
  iron: { iron_ore: 12 },
  crystal: { crystal: 10 },
  gold: { gold_ore: 12 },
  diamond: { diamond: 8 },
};
const RESOURCE_ALIASES = { diamond_ore: 'diamond' };
const ARMOR_EQUIP_SLOTS = ['head', 'chest', 'legs', 'feet'];

export class Game {
  constructor(canvas, { seed, onPause, blockRegistry, recipeRegistry, events }) {
    this.canvas = canvas;
    this.onPause = onPause;
    this.blockRegistry = blockRegistry;
    this.recipeRegistry = recipeRegistry;
    this.events = events;
    this.blocks = (blockRegistry?.all?.() || BLOCKS).slice();
    this.blockById = Object.fromEntries(this.blocks.map((b) => [b.id, b]));
    this.remoteEntities = new Map();
    this.survival = createSurvivalState();
    this.mobSpawnTimer = 0;
    this._initialMobsSpawned = false;
    this._mobRng = null;
    this.equipment = createEquipmentState();
    this.equipmentItems = [];
    this.equipmentStats = totalStats(this.equipment);
    this.cameraMode = 'first';
    this.avatarRig = null;
    this.viewModel = null;
    this.cameraRig = null;
    this._lastEquipmentSignature = '';
    this.trauma = 0;
    this.shakeTime = 0;
    this.hitStop = 0;
    this.hitStopId = 0;
    this.shakeOffset = new THREE.Vector3();
    this.shakeRoll = 0;
    this.fx = [];
    this.debugChunks = false;
    this.lod = { low: false };
    this._renderCap = false;
    this._lastRenderAt = 0;
    this.simAccumulator = 0;
    this.simDt = 1 / 20;
    this.playerState = null;
    this.net = null;
    this.netSeq = 0;
    this._netCorrections = 0;
    this._netChunkSubs = new Set();
    this.clock = new THREE.Clock();
    this.frustum = new THREE.Frustum();
    this.projScreenMatrix = new THREE.Matrix4();
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();
    this.center = new THREE.Vector2(0, 0);
    this.hasMouse = false;
    this.pointerLocked = false;
    this.counts = { break: 0, place: 0, jump: 0 };
    this.controls = { forward: false, back: false, left: false, right: false, jump: false, sprint: false };
    this.joy = { x: 0, y: 0 };
    this.yaw = 0;
    this.pitch = 0;
    this.velocity = new THREE.Vector3();
    this.paused = false;
    this.running = false;
    this.timeOfDay = 0.25;
    this.settings = {};
    this.selected = 'grass';
    this.inventory = {};
    this.instanced = new Map();
    this.loadedChunks = new Set();
    this.chunkMeshCache = new Map();
    this.chunkTimer = 0;
    this._meshVersions = new Map();
    this._meshRetry = new Map();
    this._meshGlobalVersion = 0;
    this.meshPending = new Set();
    this.meshWorkerQueue = [];
    this.drops = [];
    this.mobs = [];
    this.particles = [];
    this.toastDescriptors = [];
    this.hudStatusDescriptor = null;
    this.lastSavedAt = 0;
    this.saveTimer = null;
    this.world = null;
    this.worldState = null;
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.load(seed);
  }

  makeInventory(savedInv) {
    const inv = {};
    for (const b of this.blocks) {
      const v = savedInv?.[b.id];
      inv[b.id] = Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 24;
    }
    return inv;
  }

  restoreEquipmentItems(raw) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    for (const entry of raw.slice(0, 64)) {
      try {
        const slot = entry?.slot || parseItemId(entry?.id)?.slot;
        const tier = entry?.tier || parseItemId(entry?.id)?.tier;
        if (!slot || !tier || !TIER_BY_ID[tier] || !EQUIP_SLOTS.includes(slot)) continue;
        const item = makeItem(slot, tier, entry.enchantments, entry.durability);
        out.push(item);
      } catch {}
    }
    return out;
  }

  async load(seed) {
    const saved = await loadWorldState();
    const restored = selectSavedState(saved, seed);
    this.seed = restored.seed;
    this.changes = new Map(Object.entries(decodeChanges(restored.changes)));
    this.world = this.createInfiniteWorld(this.seed, this.changes);
    this.worldState = new WorldState({
      seed: this.seed,
      chunkSize: CHUNK_SIZE,
      height: WORLD_HEIGHT,
      minY: WORLD_MIN_Y,
      // Never generate on the main thread here. Unloaded chunks fall back to
      // the deterministic blockAt path in WorldState instead of stalling a frame.
      generator: (cx,cz)=>this.world.chunkManager.loaded.get(chunkKey(cx,cz))?.voxel || null,
      blockAt: (x,y,z)=>this.world.blockAt(x,y,z),
    });
    this.world.authoritative = this.worldState;
    this.spawn = getSpawn(this.world);
    if (restored.spawn && [restored.spawn.x,restored.spawn.y,restored.spawn.z].every(Number.isFinite)) {
      this.spawn = { ...restored.spawn };
    }
    this.initialSpawn = { ...this.spawn };
    this.pathTrail = [];
    this.lastTrailSample = 0;
    this.selected = restored.selected && this.blockById[restored.selected] ? restored.selected : 'grass';
    this.inventory = this.makeInventory(restored.inventory);
    this.survival = deserializeSurvival(restored.survival);
    const eqRaw = restored.equipment;
    const eqState = (eqRaw && typeof eqRaw === 'object' && !Array.isArray(eqRaw) && eqRaw.slots && typeof eqRaw.slots === 'object')
      ? eqRaw
      : { slots: (eqRaw && typeof eqRaw === 'object' && !Array.isArray(eqRaw)) ? eqRaw : {}, xp: restored.xp || 0, level: restored.level || 1 };
    this.equipment = deserializeEquipment(eqState);
    this.equipmentItems = this.restoreEquipmentItems(restored.equipmentItems);
    if (!this.equipmentItems.length && !Object.values(this.equipment.slots).some(Boolean)) {
      this.equipmentItems = [makeItem('weapon', 'wood'), makeItem('tool', 'wood')];
    }
    this.equipmentStats = totalStats(this.equipment);
    this.cameraMode = restored.cameraMode === 'third' ? 'third' : 'first';
    this.containers = (restored.containers && typeof restored.containers === 'object') ? restored.containers : {};
    const prefersReducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const touchDensity = isTouchDevice() ? 'compact' : 'normal';
    const defaults = { fov: 75, sensitivity: 1, fog: 55, daySpeed: 1, reduceMotion: !!prefersReducedMotion, lod: 'auto', shake: prefersReducedMotion ? 0 : 1, studs: 'off', viewDistance: RENDER_DISTANCE, simDistance: SIMULATION_DISTANCE, pregenRadius: 3, quality: 'auto', fallDamage: true, uiDensity: touchDensity, masterVolume: 0.8, musicVolume: 0.6, sfxVolume: 0.9, ambientVolume: 0.7, muted: false, hud: { statusPills: true, survival: true, minimap: true, hotbar: true, help: true, crosshair: true, reticle: true } };
    const savedSettings = restored.settings || this.settings || {};
    this.settings = { ...defaults, ...savedSettings };
    if (savedSettings.reduceMotion === undefined) this.settings.reduceMotion = !!prefersReducedMotion;
    if (typeof restored.timeOfDay === 'number') this.timeOfDay = restored.timeOfDay;
    this.settings.shake = Math.max(0, Math.min(1, this.settings.shake ?? 1));
    if (this.settings.reduceMotion) this.settings.shake = 0;
    this.settings.studs = ['auto', 'on', 'off'].includes(this.settings.studs) ? this.settings.studs : 'off';
    this.settings.quality = ['auto','low','medium','high'].includes(this.settings.quality) ? this.settings.quality : 'auto';
    this.settings.qualityResolved = this.settings.quality === 'auto' ? (this.settings.qualityResolved || 'medium') : this.settings.quality;
    this.settings.viewDistance = Math.max(1, Math.min(8, Number(this.settings.viewDistance ?? RENDER_DISTANCE) || RENDER_DISTANCE));
    this.settings.simDistance = Math.max(1, Math.min(6, Number(this.settings.simDistance ?? SIMULATION_DISTANCE) || SIMULATION_DISTANCE));
    this.settings.pregenRadius = Math.max(1, Math.min(16, Number(this.settings.pregenRadius ?? 3) || 3));
    this.settings.fallDamage = this.settings.fallDamage !== false;
    this.settings.uiDensity = ['compact', 'normal', 'comfortable'].includes(this.settings.uiDensity) ? this.settings.uiDensity : touchDensity;
    for (const bus of ['master', 'music', 'sfx', 'ambient']) {
      const k = `${bus}Volume`;
      this.settings[k] = Math.max(0, Math.min(1, Number(this.settings[k] ?? 0.8)));
    }
    this.settings.muted = !!this.settings.muted;
    const hudDefaults = defaults.hud;
    const hud = this.settings.hud && typeof this.settings.hud === 'object' ? this.settings.hud : {};
    this.settings.hud = Object.fromEntries(Object.keys(hudDefaults).map((k) => [k, hud[k] !== false]));
    this.settings.netSessionId = /^[A-Za-z0-9_-]{1,64}$/.test(this.settings.netSessionId || '') ? this.settings.netSessionId : `sess-${Math.random().toString(36).slice(2, 12)}`;
    setUiDensity(this.settings.uiDensity);
    this.applyHudVisibility?.();
    // The first updateLOD() must not look like a mode change: an undefined
    // previous mode used to wipe and rebuild every freshly meshed boot chunk.
    this._greedyMode = this.isGreedyMode();
    this._bootWarmup = true;
    this._bootOrigin = { x: this.spawn.x, z: this.spawn.z };
    // Pre-request spawn chunks before heavy renderer init so workers start immediately.
    const scx = Math.floor(this.spawn.x / CHUNK_SIZE), scz = Math.floor(this.spawn.z / CHUNK_SIZE);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) this.world.chunkManager.requestChunk(scx + dx, scz + dz, { minY: WORLD_MIN_Y });
    this.initScene();
    // Start the mesh worker now so first chunk arrival does not pay module/boot cost.
    this.initMeshWorker();
    if (restored.player) {
      const p = restored.player;
      if ([p.x, p.y, p.z].every((n) => typeof n === 'number' && Number.isFinite(n))) {
        this.camera.position.set(p.x, p.y, p.z);
      }
      this.yaw = typeof p.yaw === 'number' ? p.yaw : 0;
      this.pitch = typeof p.pitch === 'number' ? p.pitch : 0;
      if (this.collides(this.camera.position.x, this.camera.position.y, this.camera.position.z)) {
        const s = this.getSpawnPoint();
        this.camera.position.set(s.x, s.y, s.z);
      }
    }
    this.playerState = createPlayerState({ x: this.camera.position.x, y: this.camera.position.y, z: this.camera.position.z });
    this.playerState.yaw = this.yaw; this.playerState.pitch = this.pitch;
    this._spawnSettled = false;
    this._spawnSettleObserved = false;
    this.simLoop = new FixedStepLoop({ dt: this.simDt, maxSteps: 5, step: (dt) => this.simTick(dt) });
    this.audio = createAudioEngine();
    this.applyAudioSettings();
    this._reconciler = createReconciler({ applyInput: (state, input) => this.predictRemoteInput(state, input) });
    this._interest = createInterest(this.settings.viewDistance);
    this._waterDirty = new Set();
    this.initNetLoopback();
    this._bootNeedInitial = true;
    renderHotbar(this.selected, (id) => this.setSelected(id), this.inventory, this.blocks);
    renderCrafting(this.inventory, (id) => this.craft(id), this.recipeRegistry?.all?.() || RECIPES, this.blocks);
    setHud({ seed: this.seed, blocks: this.changes.size, status: restored.useSaved ? 'Loaded save - click to play' : 'New infinite world - click to play', target: 'No block', selected: this.blockById[this.selected]?.name, time: 'Day', health: this.survival.health, hunger: this.survival.hunger, oxygen: this.survival.oxygen, maxHealth: MAX_HEALTH, maxHunger: MAX_HUNGER, maxOxygen: MAX_OXYGEN });
    this.updateMinimap();
    this.updateSaveLabel();
    document.getElementById('capturePrompt')?.classList.toggle('hidden', isTouchDevice());
    this.running = true;
    this.last = performance.now(); this.fpsFrames = 0; this.fpsTime = 0; this.fps = 60;
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
    this.scheduleSave();
  }

  createInfiniteWorld(seed, changes) {
    const chunkManager = new ChunkManager({
      seed, height: WORLD_HEIGHT, chunkSize: CHUNK_SIZE, changes,
      onLoaded: (cx, cz) => this.onChunkLoaded(cx, cz),
    });
    const blocks = {
      get: (k) => { const [x,y,z]=k.split(',').map(Number); return chunkManager.blockAt(x,y,z); },
      has: (k) => { const [x,y,z]=k.split(',').map(Number); return !!chunkManager.blockAt(x,y,z); },
      set: (k,v) => { const [x,y,z]=k.split(',').map(Number); chunkManager.setBlock(x,y,z,v); return blocks; },
      delete: (k) => { const [x,y,z]=k.split(',').map(Number); const had=!!chunkManager.blockAt(x,y,z); chunkManager.setBlock(x,y,z,null); return had; },
      get size() { return changes.size; },
      entries: () => { const out=[]; for (const ch of chunkManager.loaded.values()) for (const e of ch.toEntries()) out.push(e); return out; },
      keys: () => { const out=[]; for (const ch of chunkManager.loaded.values()) for (const e of ch.toEntries()) out.push(e[0]); return out; },
      [Symbol.iterator]: function*(){ for (const ch of chunkManager.loaded.values()) yield* ch.toEntries(); }
    };
    const world = { seed, size: Infinity, minY: WORLD_MIN_Y, maxY: WORLD_MAX_Y, height: WORLD_HEIGHT, blocks, chunkManager, infinite: true, blockAt: (x,y,z)=>chunkManager.blockAt(x,y,z) };
    world.authoritative = null; // set after WorldState init
    return world;
  }

  initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#87ceeb');
    this.scene.fog = new THREE.FogExp2('#cfe8ff', 0.012);
    this.camera = new THREE.PerspectiveCamera(this.settings.fov, window.innerWidth / window.innerHeight, 0.1, 260);
    this.visibility = new SectionVisibility({ camera: this.camera, frustum: this.frustum, matrix: this.projScreenMatrix });
    this.cameraRig = createCameraController(THREE, this.camera, { eyeHeight: 0, distance: 4.2, smoothing: 12, teleportSnap: 12 });
    this.cameraRig.setMode(this.cameraMode);
    // The viewmodel is camera-parented so it stays locked to the screen in
    // first person. The avatar rig lives in the world and is hidden there.
    this.scene.add(this.camera);
    this.viewModel = createViewModel(THREE);
    this.camera.add(this.viewModel.group);
    this.avatarRig = createPlayerRig(THREE);
    this.avatarRig.group.visible = false;
    this.scene.add(this.avatarRig.group);
    this.refreshEquipmentVisuals();
    this.applyCameraMode();
    this.installPerfProbe();
    // place camera at safe spawn immediately; may be refined after first chunks load
    const safe = this.getSpawnPoint();
    this.camera.position.set(safe.x, safe.y, safe.z);
    this.fxGroup = new THREE.Group();
    this.scene.add(this.fxGroup);
    this.fxGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    this.renderer = this.createRenderer();
    this._applyQualitySettings();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x6b7280, 1.25);
    this.sun = new THREE.DirectionalLight(0xffffff, 1.15);
    this.sun.position.set(20, 40, 10);
    this.ambient = new THREE.AmbientLight(0xffffff, 0.25);
    this.scene.add(this.hemiLight, this.sun, this.ambient);
    this.studTex = makeStudTexture();
    this.fullMaterials = createMaterials(this.studTex, this.blocks);
    this.fastMaterials = createMaterials(this.studTex, this.blocks, { fast: true });
    this.materials = this.fullMaterials;
    this._usingFastMaterials = false;
    this.blockGeo = makeBlockGeometry({ studs: this.settings.studs === 'on' });
    this.outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: '#fff', transparent: true, opacity: 0.9 }));
    this.outline.visible = false; this.scene.add(this.outline);
    this.instanced = new Map(); // type -> { mesh, entries }
    this.loadedChunks = new Set();
    this._bootNeedInitial = true;
    this.createBootPlaceholder();
    this.input = attachInput({
      canvas: this.canvas,
      lookArea: document.getElementById('lookArea'),
      joystick: document.getElementById('joystick'),
      knob: document.getElementById('joystickKnob'),
      state: this,
      onAction: (action, arg) => {
        if (action === 'pause') this.togglePause();
        if (action === 'select') this.setSelected(this.blocks[arg].id);
        if (action === 'cycle') this.cycleSelected(arg);
        if (action === 'break') this.breakBlock();
        if (action === 'place') this.placeBlock();
        if (action === 'eat') this.eatSelected();
        if (action === 'camera') this.toggleCameraMode();
        if (action === 'lock') {
          const captured = !!arg && !this.paused;
          document.getElementById('game').classList.toggle('captured', captured);
          document.getElementById('capturePrompt').classList.toggle('hidden', captured || this.paused || isTouchDevice());
          this.notify(captured ? 'status.mouseCaptured' : 'status.mouseReleased');
        }
      },
    });
    this.detachInput = () => this.input?.dispose?.();
    this.onResize = () => { this.camera.aspect = window.innerWidth / window.innerHeight; this.camera.updateProjectionMatrix(); this.renderer.setSize(window.innerWidth, window.innerHeight); };
    window.addEventListener('resize', this.onResize);
  }

  createRenderer() {
    const mobile = isTouchDevice();
    const low = (this.settings?.quality === 'low') || mobile;
    const aa = false; // pixel-art style: crisp edges
    const opts = [
      { canvas: this.canvas, antialias: aa, powerPreference: low ? 'default' : 'high-performance', alpha: false },
      { canvas: this.canvas, antialias: false, powerPreference: low ? 'default' : 'high-performance', alpha: false },
      { canvas: this.canvas, antialias: false, failIfMajorPerformanceCaveat: false, alpha: false },
    ];
    let lastErr;
    for (const o of opts) {
      try { return new THREE.WebGLRenderer(o); } catch (e) { lastErr = e; }
    }
    const msg = 'WebGL не удалось инициализировать. Включите аппаратное ускорение и WebGL в настройках браузера (browser://settings/system или chrome://settings/system), затем перезагрузите страницу.';
    window.__showBootError?.(msg + '\n\n' + (lastErr?.message || lastErr || ''));
    throw lastErr || new Error(msg);
  }

  _applyQualitySettings() {
    if (!this.renderer) return;
    const q = this.settings?.qualityResolved || this.settings?.quality || 'auto';
    const mobile = isTouchDevice();
  }

  isExposed(x, y, z) { return isExposedChunkImpl(this, x, y, z); }
  isGreedyType(type) { return isGreedyTypeChunkImpl(this, type); }
  isSolidAt(x, y, z) { return isSolidAtChunkImpl(this, x, y, z); }
  isCollisionSolidAt(x, y, z) {
    const id = this.world.blockAt(x, y, z);
    return !!id && id !== 'air' && id !== 'water' && this.blockById[id]?.solid !== false;
  }
  playerCollidesAt(px, py, pz) {
    const r = PLAYER.radius;
    const minX = Math.floor(px - r), maxX = Math.floor(px + r);
    const minZ = Math.floor(pz - r), maxZ = Math.floor(pz + r);
    const minY = Math.floor(py - PLAYER.height), maxY = Math.floor(py - 1e-4);
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          if (this.isCollisionSolidAt(x, y, z)) return true;
        }
      }
    }
    return false;
  }

  // Feet-based support scan. Starting at floor(feetY) is what prevents the old
  // y+2 scan from finding a block above the player's feet and teleporting up.
  supportYAt(px, py, pz) {
    const floorY = this.world.minY ?? WORLD_MIN_Y;
    const startY = Math.min(this.world.height - 1, Math.floor(py - PLAYER.height));
    const gx = Math.floor(px), gz = Math.floor(pz);
    for (let y = startY; y >= floorY; y--) {
      if (this.isCollisionSolidAt(gx, y, gz)) return y + 1;
    }
    return floorY;
  }

  // Only the newly swept head slab can block an upward recovery step. Checking
  // the full destination would trap a player whose lower AABB is still inside
  // the floor; checking the slab keeps a ceiling from becoming a teleport.
  playerCanRiseAt(px, py, pz, lift = 1) {
    const r = PLAYER.radius;
    const minX = Math.floor(px - r), maxX = Math.floor(px + r);
    const minZ = Math.floor(pz - r), maxZ = Math.floor(pz + r);
    const headY = Math.floor(py - 1e-4), nextHeadY = Math.floor(py + lift - 1e-4);
    for (let x = minX; x <= maxX; x++) {
      for (let y = headY + 1; y <= nextHeadY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          if (this.isCollisionSolidAt(x, y, z)) return false;
        }
      }
    }
    return true;
  }

  safeGroundLiftY(py, supportY, px = this.playerState?.x ?? 0, pz = this.playerState?.z ?? 0) {
    const minY = supportY + PLAYER.height;
    const lift = Math.min(minY - py, 1);
    if (lift <= 0) return py;
    if (!this.playerCanRiseAt(px, py, pz, lift)) return py;
    return py + lift;
  }

  applyGroundLift(supportY) {
    if (!this.playerState) return;
    const s = this.playerState;
    const nextY = this.safeGroundLiftY(s.y, supportY, s.x, s.z);
    if (nextY !== s.y) {
      s.y = nextY;
      s.vy = Math.max(0, s.vy || 0);
      s.onGround = true;
    }
  }

  // Recovery is up-only, one voxel at a time, and bounded to 12 steps. x/z are
  // never touched, and a solid head slab ends the recovery immediately.
  resolvePlayerPenetration() {
    let safety = 0;
    while (safety < 12 && this.playerCollidesAt(this.playerState.x, this.playerState.y, this.playerState.z)) {
      if (!this.playerCanRiseAt(this.playerState.x, this.playerState.y, this.playerState.z)) break;
      this.playerState.y += 1;
      this.playerState.vy = 0;
      safety++;
    }
    return safety;
  }
  notify(key, vars = {}, kind = 'info') {
    const descriptor = key && typeof key === 'object' && typeof key.key === 'string'
      ? { key: key.key, vars: { ...(key.vars || {}), ...vars } }
      : msg(String(key), vars);
    const resolvedKind = TOAST_KINDS.has(kind) ? kind : 'info';
    const text = formatMessage(descriptor); // t(key, vars) through the shared formatter
    this.hudStatusDescriptor = descriptor;
    setHud({ status: descriptor });

    const stack = typeof document !== 'undefined' ? document.getElementById('toastStack') : null;
    let record = { ...descriptor, kind: resolvedKind, element: null, dismiss: null, timer: null };
    if (stack) {
      const element = document.createElement('div');
      element.className = 'toast';
      element.setAttribute?.('data-kind', resolvedKind);
      element.innerHTML = `<span class="toast-text">${escapeHtml(text)}</span><button class="toast-dismiss" aria-label="Dismiss">×</button>`;
      const dismiss = element.querySelector?.('.toast-dismiss') || null;
      record = { ...record, element, dismiss };
      dismiss?.addEventListener?.('click', () => this.dismissToast(record));
      stack.appendChild(element);
    }
    this.toastDescriptors.push(record);
    record.timer = setTimeout(() => this.dismissToast(record), TOAST_TTL_MS[resolvedKind]);
    while (this.toastDescriptors.length > TOAST_LIMIT) this.dismissToast(this.toastDescriptors[0]);
    return text;
  }

  dismissToast(record) {
    const index = this.toastDescriptors.indexOf(record);
    if (index < 0) return;
    clearTimeout(record.timer);
    this.toastDescriptors.splice(index, 1);
    const element = record.element;
    if (!element) return;
    if (typeof element.remove === 'function') element.remove();
    else element.parentNode?.removeChild?.(element);
  }

  equipmentItemName(id) {
    if (id && typeof id === 'object') id = id.id;
    const raw = String(id ?? 'unknown');
    const parsed = typeof parseItemId === 'function' ? parseItemId(raw) : null;
    if (parsed) {
      const key = `content.item.${raw}.name`;
      const resolved = t(key);
      if (resolved !== key) return resolved;
      return t('equipment.itemLabel', {
        tier: contentName('tier', parsed.tier),
        slot: contentName('slot', parsed.slot),
      });
    }
    return contentName('item', raw);
  }

  equipmentReasonText(reason) {
    if (reason == null) return '';
    const key = String(reason);
    const map = {
      'invalid item': 'invalid_item',
      'invalid slot': 'invalid_slot',
      'invalid tier': 'invalid_tier',
      'invalid item shape': 'invalid_item_shape',
      'no item in slot': 'no_item_in_slot',
      'already at full durability': 'full_durability',
      'unknown enchantment': 'unknown_enchantment',
      'no enchant slots left': 'no_slots',
    };
    const suffix = map[key];
    if (suffix) return t('equipment.reason.' + suffix);
    let m = key.match(/^requires level\s+(\d+)$/i);
    if (m) return t('equipment.reason.requires_level', { level: m[1] });
    m = key.match(/^need\s+(\d+)\s+xp$/i);
    if (m) return t('equipment.reason.need_xp', { xp: m[1] });
    if (key.includes('.') && !/\s/.test(key)) { const tr = t(key); return tr !== key ? tr : key; }
    return key;
  }

  serverReasonText(reason) {
    const key = String(reason || '');
    return SERVER_REASON_KEYS[key] ? t(SERVER_REASON_KEYS[key]) : key;
  }

  refreshI18n() {
    if (this.hudStatusDescriptor) setHud({ status: this.hudStatusDescriptor });
    for (const record of this.toastDescriptors) {
      const textEl = record.element?.querySelector?.('.toast-text');
      if (textEl) textEl.textContent = formatMessage(record);
    }
  }

  onChunkLoaded(cx, cz) { return onChunkLoadedChunkImpl(this, cx, cz); }
  buildChunkMeshesFor(cx, cz) { return buildChunkMeshesForChunkImpl(this, cx, cz); }
  rebuildStudChunk(cx, cz) { return rebuildStudChunkChunkImpl(this, cx, cz); }
  rebuildInstances() {
    if (this.instanced) {
      for (const { mesh } of this.instanced.values()) { this.scene.remove(mesh); mesh.geometry?.dispose?.(); mesh.dispose?.(); }
    }
    this.instanced = new Map();
    this.loadedChunks = new Set();
    this.chunkMeshCache = new Map(); // ck -> Map(id -> {mesh,entries,greedy})
    this._deferredChunkBuilds = [];
    // In-flight worker results belong to the old world; fence them off.
    this.meshPending?.clear();
    this.meshWorkerQueue?.clear();
    this._meshRetry = new Map();
    this._meshVersions = new Map();
    this._meshGlobalVersion = (this._meshGlobalVersion || 0) + 1;
    this._lastChunkX = null; this._lastChunkZ = null;
    if (this.camera) this._bootNeedInitial = true;
  }

  updateChunks(force = false, maxNew = 2) { return updateChunksChunkImpl(this, force = false, maxNew = 2); }
  getRenderDistance() { return getRenderDistanceChunkImpl(this); }
  getSimulationDistance() {
    const base = Math.max(1, Math.min(6, Number(this.settings.simDistance ?? SIMULATION_DISTANCE) || SIMULATION_DISTANCE));
    const q = this.settings.qualityResolved || this.settings.quality || 'auto';
    let d = base;
    if (q === 'low') d = Math.min(d, 2);
    if ((this.fps || 60) < 30) d = Math.max(1, d - 1);
    return d;
  }

  visibleMinY(cx, cz) {
    // Only render blocks near camera/player and above; deep layers stay in the
    // chunk data but are not meshed until the player descends into them.
    const eye = this.getEyePosition();
    const px = eye.x;
    const pz = eye.z;
    const py = eye.y;
    const ccx = cx * CHUNK_SIZE + CHUNK_SIZE/2;
    const ccz = cz * CHUNK_SIZE + CHUNK_SIZE/2;
    const dist = Math.hypot(ccx - px, ccz - pz);
    const baseDepth = 6; // always keep a few blocks below feet
    const extra = dist < 24 ? 10 : dist < 48 ? 6 : 2;
    const floorY = this.world?.minY ?? WORLD_MIN_Y;
    return Math.max(floorY, Math.floor(py - baseDepth - extra));
  }

  invalidateChunkMeshCache(ck) {
    this.chunkMeshCache?.delete(ck);
  }

  refreshNeighborhood(x, y, z) {
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const lx = ((x % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((z % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const coords = [[cx, cz]];
    if (lx === 0) coords.push([cx - 1, cz]);
    if (lx === CHUNK_SIZE - 1) coords.push([cx + 1, cz]);
    if (lz === 0) coords.push([cx, cz - 1]);
    if (lz === CHUNK_SIZE - 1) coords.push([cx, cz + 1]);
    for (const [ncx, ncz] of coords) {
      const ck = chunkKey(ncx, ncz);
      if (!this.loadedChunks?.has(ck)) continue;
      this.buildChunkMeshesFor(ncx, ncz);
    }
  }

  rebuildNonGreedyChunkType(cx, cz, type) {
    const id = chunkId(cx, cz, type);
    const oldM = this.instanced.get(id);
    if (oldM) { this.scene.remove(oldM.mesh); oldM.mesh.geometry?.dispose?.(); oldM.mesh.dispose?.(); this.instanced.delete(id); }
    const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE, x1 = x0 + CHUNK_SIZE, z1 = z0 + CHUNK_SIZE;
    const minY = this.visibleMinY(cx, cz);
    const dummy = new THREE.Object3D();
    const entries = [];
    for (let x = x0; x < x1; x++) for (let z = z0; z < z1; z++) for (let y = minY; y < this.world.height; y++) {
      if (this.world.blockAt(x, y, z) !== type) continue;
      if (!this.isExposed(x, y, z)) continue;
      entries.push([x, y, z]);
    }
    if (!entries.length) return;
    const mat = this.materials?.get(type);
    const mesh = new THREE.InstancedMesh(this.blockGeo, mat, entries.length);
    mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    mesh.userData.type = type; mesh.userData.chunk = [cx, cz]; mesh.userData.entries = entries;
    let minYY = Infinity, maxYY = -Infinity;
    for (let i = 0; i < entries.length; i++) {
      const [ex, ey, ez] = entries[i];
      if (ey < minYY) minYY = ey; if (ey > maxYY) maxYY = ey;
      dummy.position.set(ex + 0.5, ey + 0.5, ez + 0.5); dummy.rotation.set(0,0,0); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true; mesh.frustumCulled = true;
    const cy = (minYY + maxYY + 1) / 2; const hy = Math.max(1, (maxYY - minYY + 1) / 2);
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx * CHUNK_SIZE + CHUNK_SIZE / 2, cy, cz * CHUNK_SIZE + CHUNK_SIZE / 2), Math.sqrt((CHUNK_SIZE / 2) ** 2 + hy * hy + (CHUNK_SIZE / 2) ** 2) + 0.8);
    mesh.renderOrder = this.renderOrderFor(type);
    this.scene.add(mesh);
    this.instanced.set(id, { mesh, entries });
  }

  noteMeshRetry(cx, cz, meshSy = null, worldSy = null) {
    this._meshRetry = this._meshRetry || new Map();
    this._meshRetry.set(meshJobKey(cx, cz, meshSy), { cx, cz, meshSy, worldSy });
  }

  // An edit while a job is in flight must not be lost: bump the section's
  // version now, then let the stale result be rejected and re-queued.
  queueMeshSection(cx, cz, worldSy) {
    this._meshVersions = this._meshVersions || new Map();
    const meshSy = meshSectionForWorld(worldSy);
    const key = meshJobKey(cx, cz, meshSy);
    this._meshVersions.set(key, (this._meshVersions.get(key) || 0) + 1);
    this._meshGlobalVersion = (this._meshGlobalVersion || 0) + 1;
    if (this.meshPending?.has(key)) { this.noteMeshRetry(cx, cz, meshSy, worldSy); return; }
    this.enqueueGreedyMesh(cx, cz, { worldSy, meshSy });
  }

  enqueueGreedyMesh(cx, cz, opts = {}) { return enqueueGreedyMeshChunkImpl(this, cx, cz, opts = {}); }
  isGreedyMode() { return isGreedyModeChunkImpl(this); }

  updateLOD() {
    const fps = this.fps || 60;
    const quality = this.settings?.qualityResolved || this.settings?.quality || 'auto';
    const low = quality === 'low' || (quality !== 'high' && fps < 35);
    const prevLow = !!this.lod?.low;
    this.lod = this.lod || { low: false };
    this.lod.low = low;
    const mode = this.isGreedyMode();
    if (this._greedyMode !== undefined && this._greedyMode !== mode) {
      this._greedyMode = mode;
      // Rebuild meshes on mode change only when safe; avoid mid-boot wipe.
      if (this.running && !this._bootWarmup) {
        for (const [k, rec] of this.instanced?.entries?.() || []) rec.mesh?.userData && (rec.mesh.userData._lodDirty = true);
      }
    } else {
      this._greedyMode = mode;
    }
  }

  mobBandForY(y, insideSettlement = false) {
    if (!Number.isFinite(Number(y))) return MOB_BANDS.SURFACE;
    const v = Number(y);
    if (insideSettlement && v >= 0) return MOB_BANDS.SETTLEMENT;
    if (v >= 0) return MOB_BANDS.SURFACE;
    if (v >= -12) return MOB_BANDS.SHALLOW;
    if (v >= -24) return MOB_BANDS.DEEP;
    return MOB_BANDS.CORE;
  }

  removeMob(indexOrMob) {
    const idx = typeof indexOrMob === 'number' ? indexOrMob : this.mobs.indexOf(indexOrMob);
    if (idx < 0 || idx >= this.mobs.length) return;
    const mob = this.mobs[idx];
    if (mob) {
      this.scene?.remove(mob);
      disposeMobMesh(mob);
    }
    this.mobs.splice(idx, 1);
  }

  findMobSpawnPosition(x, z, band = MOB_BANDS.SURFACE, rng = Math.random) {
    const xi = Math.floor(x), zi = Math.floor(z);
    const minY = this.world?.minY ?? WORLD_MIN_Y;
    const maxY = (this.world?.height ?? WORLD_HEIGHT) - 2;
    let y0 = 1, y1 = Math.min(maxY, 64);
    if (band === MOB_BANDS.SHALLOW) { y0 = -12; y1 = -1; }
    else if (band === MOB_BANDS.DEEP) { y0 = -24; y1 = -13; }
    else if (band === MOB_BANDS.CORE) { y0 = minY + 2; y1 = -25; }
    else if (band === MOB_BANDS.SETTLEMENT || band === MOB_BANDS.SURFACE) { y0 = 0; y1 = Math.min(maxY, 96); }
    y0 = Math.max(minY + 1, y0);
    y1 = Math.min(maxY, y1);
    if (y1 < y0) return null;
    // scan downward from random top of range to find solid ground with 2 air blocks
    const top = y1 - Math.floor(rng() * Math.min(8, y1 - y0 + 1));
    for (let y = top; y >= y0; y--) {
      const below = this.world.blockAt(xi, y - 1, zi);
      const feet = this.world.blockAt(xi, y, zi);
      const head = this.world.blockAt(xi, y + 1, zi);
      if (below && below !== 'water' && (!feet || feet === 'air' || feet === 'water') === false) {
        // not quite; better check solid
      }
    }
    for (let y = top; y >= y0; y--) {
      const below = this.world.blockAt(xi, y - 1, zi);
      const feet = this.world.blockAt(xi, y, zi);
      const head = this.world.blockAt(xi, y + 1, zi);
      const belowSolid = below && below !== 'water' && this.blockById[below]?.solid !== false;
      const feetEmpty = !feet || feet === 'air';
      const headEmpty = !head || head === 'air';
      if (belowSolid && feetEmpty && headEmpty) return { x: xi + 0.5, y, z: zi + 0.5 };
    }
    return null;
  }

  renderOrderFor(id) {
    const b = this.blockById?.[id];
    if (!b) return 0;
    if (b.blend) return 3;
    if (b.transparent) return 2;
    return 0;
  }
  createBootPlaceholder() {
    // Lightweight visible ground so world feels instant while real chunks stream in.
    if (this.bootPlaceholder) { this.scene.remove(this.bootPlaceholder); this.bootPlaceholder.geometry.dispose(); this.bootPlaceholder.material.dispose(); }
    const geo = new THREE.PlaneGeometry(96, 96, 1, 1);
    const mat = new THREE.MeshStandardMaterial({ color: '#6b8e4e', roughness: 1, metalness: 0 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    const eye = this.getEyePosition();
    const y = Math.max(0, Math.floor(eye.y - 2.2));
    mesh.position.set(eye.x, y, eye.z);
    mesh.receiveShadow = false;
    this.scene.add(mesh);
    this.bootPlaceholder = mesh;
  }

  removeBootPlaceholder() { return removeBootPlaceholderChunkImpl(this); }
  initMeshWorker() { return initMeshWorkerChunkImpl(this); }
  applyGreedyResult(cx, cz, result, opts = {}) { return applyGreedyResultChunkImpl(this, cx, cz, result, opts = {}); }
  processDeferredChunkBuild(budget = 1) { return processDeferredChunkBuildChunkImpl(this, budget); }

  setBlock(x, y, z, id) {
    const bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z);
    this.world?.chunkManager?.setBlock(bx, by, bz, id);
    const k = key(bx, by, bz);
    if (id == null) this.changes.set(k, null);
    else this.changes.set(k, id);
    this.markChunkDirtyForBlock(bx, by, bz);
  }
  unloadChunkMeshesOnly(cx, cz) {
    const ck = chunkKey(cx, cz);
    // Section ids no longer match chunkId(), so sweep by prefix.
    this.removeChunkMeshes(cx, cz);
    this.chunkMeshCache?.delete(ck);
    this.loadedChunks.delete(ck);
  }

  unloadChunk(cx, cz) { return unloadChunkChunkImpl(this, cx, cz); }
  setSelected(id) { this.selected = id; renderHotbar(id, (nid) => this.setSelected(nid), this.inventory, this.blocks); setHud({ selected: contentName('block', id) }); log.action('select.block', { id, name: this.blockById[id]?.name || id }); this.scheduleSave(); }

  eatSelected() {
    const def = this.blockById[this.selected];
    const food = Number(def?.food) || 0;
    if (!food) { this.notify('status.notEdible', {}, 'warn'); return; }
    if ((this.inventory[this.selected] ?? 0) <= 0) { this.notify('status.noFoodLeft', {}, 'warn'); return; }
    if ((this.survival.hunger ?? 20) >= 20) { this.notify('status.hungerFull', {}, 'info'); return; }
    this.inventory[this.selected] = Math.max(0, (this.inventory[this.selected] ?? 0) - 1);
    this.survival.hunger = Math.min(20, (this.survival.hunger ?? 20) + food);
    this.audio?.play?.('pickup');
    renderHotbar(this.selected, (id) => this.setSelected(id), this.inventory, this.blocks);
    setHud({ hunger: this.survival.hunger });
    this.notify('status.ate', { name: contentName('block', this.selected) || contentName('item', this.selected) }, 'success');
    this.scheduleSave();
  }

  refreshHotbar() { renderHotbar(this.selected, (id) => this.setSelected(id), this.inventory, this.blocks); }

  cycleSelected(dir) {
    const idx = this.blocks.findIndex((b) => b.id === this.selected);
    const next = (idx + (dir > 0 ? 1 : -1) + this.blocks.length) % this.blocks.length;
    this.setSelected(this.blocks[next].id);
  }

  craft(recipeId) {
    const recipe = (this.recipeRegistry?.all?.() || RECIPES).find((r) => r.id === recipeId);
    if (!recipe) { log.warn('craft.unknown', { recipeId }); return false; }
    const can = Object.entries(recipe.from).every(([id, n]) => (this.inventory[id] ?? 0) >= n);
    if (!can) { log.warn('craft.missing_resources', { recipeId }); this.notify('status.notEnough', {}, 'warn'); renderCrafting(this.inventory, (id) => this.craft(id), this.recipeRegistry?.all?.() || RECIPES, this.blocks); return false; }
    for (const [id, n] of Object.entries(recipe.from)) this.inventory[id] = (this.inventory[id] ?? 0) - n;
    for (const [id, n] of Object.entries(recipe.to)) this.inventory[id] = (this.inventory[id] ?? 0) + n;
    renderHotbar(this.selected, (id) => this.setSelected(id), this.inventory, this.blocks);
    renderCrafting(this.inventory, (id) => this.craft(id), this.recipeRegistry?.all?.() || RECIPES, this.blocks);
    this.notify('status.crafted', { name: contentName('item', recipe.to ? Object.keys(recipe.to)[0] : recipe.id) }, 'success');
    this.audio?.play('craft');
    log.action('craft.ok', { recipeId: recipe.id, name: recipe.name });
    this.scheduleSave();
    this.events?.emit?.('craft', { recipe: recipe.id });
    return true;
  }

  craftAll(recipeId) {
    const recipe = (this.recipeRegistry?.all?.() || RECIPES).find((r) => r.id === recipeId);
    if (!recipe) { log.warn('craft.unknown', { recipeId }); return 0; }
    const max = Math.min(...Object.entries(recipe.from).map(([id, n]) => Math.floor((this.inventory[id] ?? 0) / n)));
    if (!Number.isFinite(max) || max <= 0) { log.warn('craft.missing_resources', { recipeId }); this.notify('status.notEnough', {}, 'warn'); return 0; }
    for (let i = 0; i < max; i++) {
      for (const [id, n] of Object.entries(recipe.from)) this.inventory[id] = (this.inventory[id] ?? 0) - n;
      for (const [id, n] of Object.entries(recipe.to)) this.inventory[id] = (this.inventory[id] ?? 0) + n;
    }
    renderHotbar(this.selected, (id) => this.setSelected(id), this.inventory, this.blocks);
    renderCrafting(this.inventory, (id) => this.craft(id), this.recipeRegistry?.all?.() || RECIPES, this.blocks);
    this.notify('status.craftedMany', { count: max, name: contentName('item', recipe.to ? Object.keys(recipe.to)[0] : recipe.id) }, 'success');
    this.audio?.play('craft');
    log.action('craft.all', { recipeId: recipe.id, count: max });
    this.scheduleSave();
    for (let i = 0; i < max; i++) this.events?.emit?.('craft', { recipe: recipe.id });
    return max;
  }

  togglePause(force) {
    this.paused = typeof force === 'boolean' ? force : !this.paused;
    log.action('game.pause', { paused: this.paused });
    if (this.paused && document.pointerLockElement === this.canvas) document.exitPointerLock?.();
    document.getElementById('capturePrompt')?.classList.toggle('hidden', this.paused || this.pointerLocked || isTouchDevice());
    this.onPause(this.paused);
    if (!this.paused && !isTouchDevice()) this.canvas.focus();
  }

  collides(px, py, pz) {
    const { radius: r, height: h } = PLAYER;
    const minX = Math.floor(px - r), maxX = Math.floor(px + r), minY = Math.floor(py - h), maxY = Math.floor(py - 0.1), minZ = Math.floor(pz - r), maxZ = Math.floor(pz + r);
    for (let x = minX; x <= maxX; x++) for (let y = minY; y <= maxY; y++) for (let z = minZ; z <= maxZ; z++) if (this.isSolidAt(x, y, z)) return true;
    return false;
  }

  inWater(px, py, pz) {
    const minX = Math.floor(px - PLAYER.radius), maxX = Math.floor(px + PLAYER.radius);
    const minY = Math.floor(py - PLAYER.height * 0.6), maxY = Math.floor(py - 0.2);
    const minZ = Math.floor(pz - PLAYER.radius), maxZ = Math.floor(pz + PLAYER.radius);
    for (let x = minX; x <= maxX; x++) for (let y = minY; y <= maxY; y++) for (let z = minZ; z <= maxZ; z++) {
      if (this.world.blocks.get(key(x, y, z)) === 'water') return true;
    }
    return false;
  }

  getEyePosition() {
    const p = this.playerState;
    if (p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)) {
      return { x: p.x, y: p.y, z: p.z };
    }
    const c = this.camera?.position;
    return { x: c?.x ?? 0, y: c?.y ?? 0, z: c?.z ?? 0 };
  }

  applyCameraMode() {
    const third = this.cameraRig?.mode === 'third';
    this.cameraMode = third ? 'third' : 'first';
    if (this.avatarRig) this.avatarRig.group.visible = third;
    if (this.viewModel) {
      this.viewModel.group.visible = !third;
      this.viewModel.update(0, { visible: !third });
    }
    document.getElementById('crosshair')?.classList.toggle('hidden', third);
    document.getElementById('worldReticle')?.classList.toggle('hidden', !third);
    const button = document.getElementById('viewBtn');
    if (button) {
      button.textContent = t(third ? 'hud.viewFirst' : 'hud.viewThird');
      button.setAttribute('aria-pressed', String(third));
      button.setAttribute('aria-label', t(third ? 'hud.viewFirstAria' : 'hud.viewThirdAria'));
    }
    return this.cameraMode;
  }

  toggleCameraMode() {
    const mode = this.cameraRig?.toggle?.() || this.cameraMode;
    this.cameraMode = mode;
    this.applyCameraMode();
    this.notify(mode === 'third' ? 'status.thirdPerson' : 'status.firstPerson');
    log.action('camera.mode', { mode });
    this.scheduleSave();
    return mode;
  }

  cameraWorldRaycast(origin, direction, distance) {
    const limit = Math.min(distance, this.camera?.far || 32);
    const step = 0.25;
    for (let t = step; t <= limit; t += step) {
      const x = Math.floor(origin.x + direction.x * t);
      const y = Math.floor(origin.y + direction.y * t);
      const z = Math.floor(origin.z + direction.z * t);
      const id = this.world.blockAt(x, y, z);
      if (id && id !== 'air' && this.blockById[id]?.solid !== false) return { x, y, z, type: id };
    }
    return null;
  }

  bootMinY() {
    // During boot, generate only near-surface blocks for speed. The floor is
    // the full world minimum in v147 so descending players still have data.
    const base = Math.floor((this.spawn?.y ?? 12) - 8);
    return Math.max(this.world?.minY ?? WORLD_MIN_Y, base);
  }

  getSpawnPoint() {
    // A placed respawn anchor overrides the world spawn until it is broken.
    const anchor = this.survival?.respawnPoint;
    const s = anchor && [anchor.x, anchor.y, anchor.z].every(Number.isFinite)
      ? anchor
      : (this.spawn || getSpawn(this.world));
    const cx = Math.floor(s.x / CHUNK_SIZE), cz = Math.floor(s.z / CHUNK_SIZE);
    if (!this.world.chunkManager?.hasChunk?.(cx, cz)) {
      const out = { x: s.x, y: Math.max(s.y, 14), z: s.z };
      if (!this.initialSpawn) this.initialSpawn = { ...out };
      return out;
    }
    const candidates = [[0,0],[8,0],[-8,0],[0,8],[0,-8],[16,16],[-16,16],[16,-16],[-16,-16]];
    for (const [dx,dz] of candidates) {
      const x = Math.floor(s.x) + dx + 0.5;
      const z = Math.floor(s.z) + dz + 0.5;
      let topY = 0;
      for (let y = this.world.height - 1; y >= 0; y--) { if (this.world.blockAt(x|0, y, z|0)) { topY = y; break; } }
      const top = this.world.blockAt(x|0, topY, z|0);
      if (!top || top === 'water') continue;
      let y = topY + 2.2;
      while (y < this.world.height - 2 && this.collides(x, y, z)) y += 1;
      const out = { x, y, z };
      if (!this.initialSpawn) { this.initialSpawn = { ...out }; this.scheduleSave(); }
      return out;
    }
    let y = s.y;
    while (y < this.world.height - 2 && this.collides(s.x, y, s.z)) y += 1;
    const out = { x: s.x, y, z: s.z };
    if (!this.initialSpawn) { this.initialSpawn = { ...out }; this.scheduleSave(); }
    return out;
  }

  flashDeathVignette() {
    if (typeof document === 'undefined') return;
    const overlay = document.createElement('div');
    overlay.dataset.ccDeathFlash = '1';
    Object.assign(overlay.style, {
      position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: '9999',
      background: 'radial-gradient(circle at center, rgba(120,0,0,0.05) 30%, rgba(180,12,12,0.62) 100%)',
      opacity: '1', transition: this.settings?.reduceMotion ? 'none' : 'opacity 900ms ease-out',
    });
    document.body.appendChild(overlay);
    requestAnimationFrame(() => { overlay.style.opacity = '0'; });
    setTimeout(() => overlay.remove(), this.settings?.reduceMotion ? 120 : 950);
  }

  respawnPlayer(reason = 'Respawned') {
    const s = this.getSpawnPoint();
    this.velocity.set(0, 0, 0);
    this.canJump = false;
    if (this.playerState) {
      this.playerState.x = s.x; this.playerState.y = s.y; this.playerState.z = s.z;
      this.playerState.vx = this.playerState.vy = this.playerState.vz = 0;
      this.playerState.onGround = false;
    }
    this.cameraRig?.reset();
    this._spawnSettled = false;
    this.notify(reason);
  }

  applyAudioSettings() {
    if (!this.audio) return;
    this.audio.setMuted(!!this.settings.muted);
    for (const bus of ['master', 'music', 'sfx', 'ambient']) {
      this.audio.setVolume(bus, Math.max(0, Math.min(1, Number(this.settings[`${bus}Volume`] ?? 0.8))));
    }
    if (this._audioUnlocked) {
      const eye = this.getEyePosition();
      this.audio.update(0, { biome: biomeAt(eye.x, eye.z, this.seed), dayPhase: this.timeOfDay });
    }
  }

  applyHudVisibility() {
    const hud = this.settings?.hud || {};
    const show = (id, on) => { const el = document.getElementById(id); if (el) el.classList.toggle('hidden', !on); };
    show('hudStatusPills', hud.statusPills !== false);
    show('survivalHud', hud.survival !== false);
    show('minimapWrap', hud.minimap !== false);
    show('hotbar', hud.hotbar !== false);
    show('helpBox', hud.help !== false);
    const third = this.cameraRig?.mode === 'third';
    const crosshair = document.getElementById('crosshair');
    if (crosshair) crosshair.classList.toggle('hidden', hud.crosshair === false || third);
    const reticle = document.getElementById('worldReticle');
    if (reticle) reticle.classList.toggle('hidden', hud.reticle === false || !third);
  }

  // Audio contexts may only be created/resumed from a real user gesture.
  unlockAudio() {
    if (!this.audio || this._audioUnlocked) return;
    const result = this.audio.unlock();
    if (!result?.ok) return;
    this._audioUnlocked = true;
    const eye = this.getEyePosition();
    this.audio.startAmbient({
      biome: biomeAt(eye.x, eye.z, this.seed),
      dayPhase: this.timeOfDay,
    });
    log.action('audio.unlock');
  }

  addTrauma(amount) {
    const strength = this.settings.reduceMotion ? 0 : (this.settings.shake ?? 1);
    this.trauma = Math.min(1, this.trauma + amount * strength);
  }

  triggerHitStop(ms = 45) {
    if (this.settings.reduceMotion) return;
    const id = ++this.hitStopId;
    this.hitStop = Math.max(this.hitStop, ms / 1000);
    setTimeout(() => { if (id === this.hitStopId) this.hitStop = 0; }, ms);
  }

  spawnBlockFX(x, y, z, type, count = 8) {
    const matDef = this.blockById[type];
    const color = new THREE.Color(matDef?.top || matDef?.color || '#fff');
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(
        this.fxGeo,
        new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, transparent: true })
      );
      m.position.set(x + 0.5, y + 0.5, z + 0.5);
      m.userData = {
        v: new THREE.Vector3((Math.random() - 0.5) * 2.6, Math.random() * 2.4 + 0.8, (Math.random() - 0.5) * 2.6),
        r: new THREE.Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6),
        life: 0.45 + Math.random() * 0.35,
        max: 0,
      };
      m.userData.max = m.userData.life;
      this.fxGroup.add(m);
      this.fx.push(m);
    }
  }

  spawnDrop(x, y, z, type) {
    // MAX_DROPS is a hard cap: recycle the oldest entity instead of letting a
    // large break session grow the scene without bound.
    while (this.drops.length >= MAX_DROPS) {
      const oldest = this.drops.shift();
      this.scene.remove(oldest);
      oldest.geometry?.dispose?.();
      oldest.material?.dispose?.();
    }
    const matDef = this.blockById[type];
    const color = new THREE.Color(matDef?.top || matDef?.color || '#fff');
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.05 }));
    mesh.position.set(x, y, z);
    mesh.userData = { vy: 2 + Math.random() * 1.5, age: 0, type, rot: Math.random() * Math.PI * 2 };
    this.scene.add(mesh);
    this.drops.push(mesh);
  }

  _lootProfileFor(x, y, z) {
    const biome = this.biomeAtWorld ? this.biomeAtWorld(x, z) : (this.world?.terrainHeight?.(Math.floor(x), Math.floor(z))?.biome);
    const kind = typeof extraStructureKindAt === 'function' ? extraStructureKindAt(Math.floor(x), Math.floor(z), this.seed, biome) : null;
    const h = (n) => { let v = (this.seed ^ Math.imul((x|0) + n, 374761393) ^ Math.imul((y|0) + n * 3, 668265263) ^ Math.imul((z|0) + n * 7, 1442695041)) >>> 0; v = Math.imul(v ^ (v >>> 13), 1274126177); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };
    const roll = h(101);
    let rarity = 'common';
    if (kind === 'ruin') rarity = roll > 0.82 ? 'rare' : (roll > 0.45 ? 'uncommon' : 'common');
    else if (kind === 'outpost') rarity = roll > 0.88 ? 'rare' : (roll > 0.55 ? 'uncommon' : 'common');
    else if (kind === 'shrine') rarity = roll > 0.75 ? 'rare' : (roll > 0.35 ? 'uncommon' : 'common');
    else if (kind === 'camp') rarity = roll > 0.92 ? 'uncommon' : 'common';
    else rarity = roll > 0.95 ? 'rare' : (roll > 0.75 ? 'uncommon' : 'common');
    const pools = {
      ruin:    { common:['iron_ore','bread','torch','coal_ore'], uncommon:['gold_ore','iron_ore','crystal','bread'], rare:['diamond_ore','crystal','gold_ore','glow_moss'] },
      shrine:  { common:['apple','bread','glow_moss','torch'], uncommon:['crystal','glow_moss','gold_ore','bread'], rare:['crystal','diamond_ore','glow_moss','gold_ore'] },
      outpost: { common:['bread','torch','coal_ore','planks'], uncommon:['iron_ore','bread','torch','apple'], rare:['iron_ore','gold_ore','diamond_ore','torch'] },
      camp:    { common:['apple','bread','torch','wood'], uncommon:['bread','apple','coal_ore','planks'], rare:['iron_ore','bread','torch','apple'] },
      default: { common:['apple','bread','coal_ore','torch'], uncommon:['iron_ore','gold_ore','glow_moss','bread'], rare:['diamond_ore','crystal','gold_ore','iron_ore'] },
    };
    const p = pools[kind] || pools.default;
    const pool = p[rarity] || p.common;
    const count = rarity === 'rare' ? 4 + Math.floor(h(11) * 2) : rarity === 'uncommon' ? 3 + Math.floor(h(11) * 2) : 2 + Math.floor(h(11) * 2);
    return { kind, rarity, pool, count, h };
  }

  _lootPoolFor(x, y, z) { return this._lootProfileFor(x, y, z).pool; }

  spawnLootCrateDrops(x, y, z) {
    const prof = this._lootProfileFor(x, y, z);
    const h = prof.h;
    for (let i = 0; i < prof.count; i++) {
      const id = prof.pool[Math.floor(h(20 + i * 13) * prof.pool.length)];
      if (this.blockById[id]) this.spawnDrop(x + (h(40 + i) - 0.5) * 0.4, y, z + (h(60 + i) - 0.5) * 0.4, id);
    }
  }

  ensureContainer(key) {
    this.containers = this.containers || {};
    if (this.containers[key]) return this.containers[key];
    const [x, y, z] = key.split(',').map(Number);
    const prof = this._lootProfileFor(x, y, z);
    const h = prof.h;
    const slots = Array.from({ length: 9 }, () => null);
    for (let i = 0; i < prof.count; i++) {
      const id = prof.pool[Math.floor(h(20 + i * 13) * prof.pool.length)];
      if (this.blockById?.[id]) slots[i] = { id, count: 1 };
    }
    this.containers[key] = { slots, rarity: prof.rarity, kind: prof.kind || null };
    return this.containers[key];
  }

  openContainer(x, y, z) {
    const key = `${x},${y},${z}`;
    this.ensureContainer(key);
    window.__containerUI?.open?.(key);
  }

  mobRandom() {
    if (!this._mobRng) this._mobRng = mobRng(((this.seed || 1) ^ 0x9e3779b9) >>> 0);
    return this._mobRng;
  }

  miningSpeed() {
    return Math.max(1, miningSpeedFor(this.equipment, 1));
  }

  attackDamage() {
    return Math.max(1, damageFor(this.equipment, 1));
  }


  equipmentNetMap() {
    const slots = {};
    for (const slot of EQUIP_SLOTS) {
      const item = this.equipment?.slots?.[slot];
      slots[slot] = item ? { id: item.id, durability: item.durability, enchantments: { ...(item.enchantments || {}) } } : null;
    }
    return { slots, xp: this.equipment?.xp || 0, level: this.equipment?.level || 1 };
  }

  equipmentNetSignature() {
    return JSON.stringify(this.equipmentNetMap());
  }

  commitEquipment(next, { silent = false } = {}) {
    this.equipment = next || this.equipment;
    this.equipmentStats = totalStats(this.equipment);
    this.avatarRig?.setEquipment?.(this.equipment);
    this.viewModel?.setItem?.(this.equipment);
    if (!silent) {
      setHud({ level: this.equipment.level, xp: this.equipment.xp, equipment: this.equipment });
    }
    this.scheduleSave?.();
    return this.equipment;
  }

  grantXp(amount, reason = 'action') {
    const next = addXp(this.equipment || createEquipmentState(), amount);
    const leveled = (next.level || 1) > (this.equipment?.level || 1);
    this.commitEquipment(next, { silent: true });
    setHud({ level: this.equipment.level, xp: this.equipment.xp });
    if (leveled) this.notify('status.levelUp', { level: this.equipment.level }, 'success');
    return this.equipment;
  }

  wearEquipment(slot, amount = 1) {
    const state = this.equipment || createEquipmentState();
    const result = applyDurability(state, slot, amount, Math.random);
    if (result.changed) this.commitEquipment(result.state, { silent: true });
    return result;
  }

  damagePlayer(amount, source = 'unknown', applyArmor = true) {
    const dmg = Math.max(0, Number(amount) || 0);
    if (dmg <= 0 || this.survival?.dead) return 0;
    let final = dmg;
    if (applyArmor) {
      const def = Number(this.equipmentStats?.defense || 0);
      final = Math.max(0.5, dmg - def * 0.15);
    }
    const before = this.survival.health ?? 20;
    this.survival.health = Math.max(0, before - final);
    setHud({ health: this.survival.health });
    if (this.survival.health <= 0) {
      this.survival.dead = true;
    }
    return before - this.survival.health;
  }

  equipEquipmentItem(item) {
    const check = canEquip(this.equipment || createEquipmentState(), item);
    if (!check.ok) { this.notify('status.equipFailed', { reason: this.equipmentReasonText(check.reason) }, 'warn'); return false; }
    const result = equip(this.equipment, item);
    if (!result.ok) { this.notify('status.equipFailed', { reason: this.equipmentReasonText(result.reason) }, 'warn'); return false; }
    this.commitEquipment(result.state);
    if (result.previous) this.equipmentItems.push(result.previous);
    this.equipmentItems = this.equipmentItems.filter((it) => it !== item);
    this.refreshEquipmentVisuals?.();
    this.notify('status.equipped', { item: this.equipmentItemName(item) }, 'success');
    return true;
  }

  unequipEquipment(slot) {
    const result = unequip(this.equipment || createEquipmentState(), slot);
    if (!result.ok) { this.notify('status.unequipFailed', { reason: this.equipmentReasonText(result.reason) }, 'warn'); return false; }
    this.commitEquipment(result.state);
    if (result.item) this.equipmentItems.push(result.item);
    this.refreshEquipmentVisuals?.();
    return true;
  }

  repairEquipment(slot) {
    const result = repair(this.equipment || createEquipmentState(), slot, this.inventory || {});
    if (!result.ok) { this.notify('status.repairFailed', { reason: this.equipmentReasonText(result.reason) }, 'warn'); return false; }
    const cost = result.cost;
    if (cost?.resource && Number.isFinite(cost.amount)) {
      this.inventory[cost.resource] = Math.max(0, (this.inventory?.[cost.resource] ?? 0) - cost.amount);
    }
    this.commitEquipment(result.state);
    const item = result.state?.slots?.[slot] || this.equipment?.slots?.[slot];
    this.notify('status.repaired', { item: this.equipmentItemName(item || slot) }, 'success');
    this.scheduleSave?.();
    return true;
  }

  enchantEquipment(slot, name) {
    const result = enchant(this.equipment || createEquipmentState(), slot, name, this.inventory || {});
    if (!result.ok) { this.notify('status.enchantFailed', { reason: this.equipmentReasonText(result.reason) }, 'warn'); return false; }
    const cost = result.cost;
    if (cost?.resources) {
      for (const [res, amt] of Object.entries(cost.resources)) {
        this.inventory[res] = Math.max(0, (this.inventory?.[res] ?? 0) - amt);
      }
    }
    // Rules may not deduct xp from state; enforce cost if present.
    let nextState = result.state;
    if (cost?.xp && Number.isFinite(nextState?.xp)) {
      const xp = Math.max(0, (nextState.xp || 0) - cost.xp);
      nextState = { ...nextState, xp, level: typeof levelForXp === 'function' ? levelForXp(xp) : nextState.level };
    }
    this.commitEquipment(nextState);
    const item = nextState?.slots?.[slot];
    this.notify('status.enchanted', { name: String(name), level: item?.enchantments?.[name] ?? cost?.level ?? 1 }, 'success');
    this.scheduleSave?.();
    return true;
  }

  craftEquipment(slotOrId, tier) {
    let slot = slotOrId, tierId = tier;
    if (tierId == null && typeof slotOrId === 'string' && slotOrId.includes('_')) {
      const parsed = parseItemId(slotOrId);
      if (parsed) { slot = parsed.slot; tierId = parsed.tier; }
    }
    const cost = EQUIPMENT_CRAFT_COST[tierId];
    if (!cost) { this.notify('status.craftFailed', {}, 'warn'); return false; }
    for (const [id, n] of Object.entries(cost)) {
      if ((this.inventory?.[id] ?? 0) < n) { this.notify('status.notEnough', { need: n, id }, 'warn'); return false; }
    }
    for (const [id, n] of Object.entries(cost)) this.inventory[id] = (this.inventory[id] ?? 0) - n;
    const item = makeItem(slot, tierId);
    this.equipmentItems.push(item);
    this.refreshEquipmentVisuals?.();
    this.notify('status.craftedEquipment', { item: this.equipmentItemName(item) }, 'success');
    this.scheduleSave?.();
    return true;
  }

  miningMultiplier() {
    return this.miningSpeed();
  }

  refreshEquipmentVisuals() {
    this.equipmentStats = totalStats(this.equipment || createEquipmentState());
    this.avatarRig?.setEquipment?.(this.equipment);
    this.viewModel?.setItem?.(this.equipment);
    setHud({ level: this.equipment?.level, xp: this.equipment?.xp, equipment: this.equipment });
  }

  pick() { return pickImpl(this); }
  bootMinY() {
    // During boot, generate only near-surface blocks for speed. The floor is
    // the full world minimum in v147 so descending players still have data.
    const base = Math.floor((this.spawn?.y ?? 12) - 8);
    return Math.max(this.world?.minY ?? WORLD_MIN_Y, base);
  }

  getSpawnPoint() {
    const anchor = this.survival?.respawnPoint;
    const s = anchor && [anchor.x, anchor.y, anchor.z].every(Number.isFinite)
      ? anchor
      : (this.spawn || getSpawn(this.world));
    const cx = Math.floor(s.x / CHUNK_SIZE), cz = Math.floor(s.z / CHUNK_SIZE);
    if (!this.world.chunkManager?.hasChunk?.(cx, cz)) {
      const out = { x: s.x, y: Math.max(s.y, 14), z: s.z };
      if (!this.initialSpawn) this.initialSpawn = { ...out };
      return out;
    }
    const candidates = [[0,0],[8,0],[-8,0],[0,8],[0,-8],[16,16],[-16,16],[16,-16],[-16,-16]];
    for (const [dx,dz] of candidates) {
      const x = Math.floor(s.x) + dx + 0.5;
      const z = Math.floor(s.z) + dz + 0.5;
      let y = s.y;
      while (y < this.world.height - 2 && this.collides(x, y, z)) y += 1;
      const out = { x, y, z };
      if (!this.initialSpawn) this.initialSpawn = { ...out };
      return out;
    }
    const out = { x: s.x, y: Math.max(s.y, 14), z: s.z };
    if (!this.initialSpawn) this.initialSpawn = { ...out };
    return out;
  }

  createRemoteAvatar() {
    const group = new THREE.Group();
    const bodyGeo = new THREE.BoxGeometry(0.6, 0.8, 0.32);
    const headGeo = new THREE.BoxGeometry(0.46, 0.46, 0.42);
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0x3b82f6 });
    const headMat = new THREE.MeshLambertMaterial({ color: 0xf2c79a });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    const head = new THREE.Mesh(headGeo, headMat);
    body.position.y = 0.42;
    head.position.y = 1.05;
    group.add(body, head);
    group.userData.resources = [bodyGeo, headGeo, bodyMat, headMat];
    return group;
  }

  applyRemoteEntity(entity) {
    if (!entity || !entity.id) return;
    const id = String(entity.id);
    if (entity.ownerId && entity.ownerId === this.net?.client?.transport?.id) return;
    if (entity.kind === 'player' && entity.ownerId === this.net?.client?.transport?.id) return;
    const mobType = entity.mobType || entity.type || 'rabbit';
    let rec = this.remoteEntities.get(id);
    if (!rec) {
      const mesh = entity.kind === 'player' ? this.createRemoteAvatar() : createMobMesh(mobType);
      mesh.position.set(Number(entity.x) || 0, Number(entity.y) || 0, Number(entity.z) || 0);
      mesh.rotation.y = Number(entity.yaw) || 0;
      this.scene.add(mesh);
      rec = {
        mesh,
        target: new THREE.Vector3(mesh.position.x, mesh.position.y, mesh.position.z),
        yaw: mesh.rotation.y,
        baseScale: mesh.scale.x || 1,
      };
      this.remoteEntities.set(id, rec);
    }
    rec.target.set(Number(entity.x) || rec.target.x, Number(entity.y) || rec.target.y, Number(entity.z) || rec.target.z);
    rec.yaw = Number(entity.yaw) || rec.yaw;
    if (entity.kind !== 'player') {
      const data = rec.mesh.userData;
      data.mobType = mobType;
      data.type = mobType;
      data.aiState = entity.aiState || data.aiState || 'idle';
      data.bossPhase = Number.isFinite(Number(entity.bossPhase)) ? Number(entity.bossPhase) : (data.bossPhase || 0);
      data.hp = Number.isFinite(Number(entity.hp)) ? Number(entity.hp) : (data.hp || 0);
      const telegraphUntil = Number(entity.telegraphUntil);
      data.telegraphUntil = entity.telegraph
        ? performance.now() + 350
        : (Number.isFinite(telegraphUntil) ? telegraphUntil : 0);
    }
  }

  removeRemoteEntity(id) {
    const rec = this.remoteEntities.get(String(id));
    if (!rec) return;
    this.scene.remove(rec.mesh);
    if (rec.mesh.userData.resources) for (const res of rec.mesh.userData.resources) res.dispose?.();
    else disposeMobMesh(rec.mesh);
    this.remoteEntities.delete(String(id));
  }

  clearRemoteEntities() {
    for (const id of [...this.remoteEntities.keys()]) this.removeRemoteEntity(id);
  }

  updateRemoteEntities(dt) {
    if (!this.remoteEntities.size) return;
    const t = 1 - Math.exp(-Math.max(0, dt) * 12);
    const now = performance.now();
    for (const rec of this.remoteEntities.values()) {
      rec.mesh.position.lerp(rec.target, t);
      let diff = ((rec.yaw - rec.mesh.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      rec.mesh.rotation.y += diff * t;
      const telegraphing = (rec.mesh.userData.telegraphUntil || 0) > now;
      const scale = (rec.baseScale || 1) * (telegraphing ? 1.05 : 1);
      if (Math.abs(rec.mesh.scale.x - scale) > 0.001) rec.mesh.scale.setScalar(scale);
    }
  }

  spawnMob(x, y, z, typeId = null) { return spawnMobImpl(this, x, y, z, typeId = null); }
  trySpawnMob(nearPlayer = false, typeId = null) { return trySpawnMobImpl(this, nearPlayer = false, typeId = null); }

  updateDayNight(dt) {
    const speed = Math.max(0, Number(this.settings?.daySpeed ?? 1) || 1);
    this.timeOfDay = ((this.timeOfDay ?? 0.25) + dt * speed * 0.01) % 1;
    const t = this.timeOfDay;
    const daylight = Math.max(0, Math.sin(t * Math.PI * 2 - Math.PI / 2));
    const dawn = Math.max(0, 1 - Math.abs(t - 0.25) * 10);
    const dusk = Math.max(0, 1 - Math.abs(t - 0.75) * 10);
    const warm = dawn + dusk;
    const sky = new THREE.Color().setHSL(0.58, 0.55, 0.18 + daylight * 0.52);
    const fog = new THREE.Color().setHSL(0.58 - warm * 0.08, 0.25 + warm * 0.2, 0.35 + daylight * 0.45);

    // Cave biome ambient: simple client-side fog/color tint by underground biome.
    const eye = this.getEyePosition ? this.getEyePosition() : this.playerState;
    const ey = Math.floor(eye?.y ?? 0);
    let caveBlend = 0;
    let caveFog = null, caveHemi = null, caveGround = null, caveAmb = null;
    if (ey < 0 && Number.isFinite(eye?.x) && Number.isFinite(eye?.z)) {
      const cb = caveBiomeAt(Math.floor(eye.x), ey, Math.floor(eye.z), this.seed || 1);
      this._caveAmbientBiome = cb;
      const depth = Math.min(1, Math.max(0, (-ey) / 24));
      caveBlend = 0.25 + depth * 0.55;
      const presets = {
        moss_caves:    { fog: [0.28, 0.35, 0.18], hemi: [0.33, 0.30, 0.30], ground: [0.30, 0.25, 0.12], amb: 0.12 },
        crystal_caves: { fog: [0.74, 0.35, 0.28], hemi: [0.72, 0.35, 0.45], ground: [0.78, 0.25, 0.18], amb: 0.16 },
        magma_caves:   { fog: [0.04, 0.55, 0.20], hemi: [0.05, 0.60, 0.40], ground: [0.02, 0.45, 0.12], amb: 0.14 },
        gravel_caves:  { fog: [0.08, 0.08, 0.22], hemi: [0.10, 0.05, 0.35], ground: [0.07, 0.08, 0.14], amb: 0.10 },
        deepstone_caves:{ fog:[0.62, 0.15, 0.14], hemi: [0.62, 0.12, 0.28], ground: [0.60, 0.10, 0.08], amb: 0.09 },
        stone_caves:   { fog: [0.58, 0.10, 0.20], hemi: [0.60, 0.08, 0.32], ground: [0.55, 0.08, 0.12], amb: 0.10 },
      };
      const p = presets[cb] || presets.stone_caves;
      caveFog = new THREE.Color().setHSL(...p.fog);
      caveHemi = new THREE.Color().setHSL(...p.hemi);
      caveGround = new THREE.Color().setHSL(...p.ground);
      caveAmb = p.amb;
      fog.lerp(caveFog, caveBlend);
      sky.lerp(caveFog, Math.min(0.85, caveBlend + 0.15));
    } else {
      this._caveAmbientBiome = null;
    }

    if (this.scene) {
      this.scene.background = sky;
      if (this.scene.fog) {
        this.scene.fog.color.copy(fog);
        const fogDist = Math.max(30, (this.settings?.fog ?? 80) + (this.lod?.low ? -10 : 10));
        const baseDensity = 1.15 / fogDist;
        this.scene.fog.density = caveBlend > 0 ? Math.max(baseDensity, 0.018 + caveBlend * 0.012) : baseDensity;
      }
      if (this.camera) {
        const fogDist = Math.max(30, (this.settings?.fog ?? 80) + (this.lod?.low ? -10 : 10));
        const camFar = fogDist + 80;
        if (Math.abs((this.camera.far || 0) - camFar) > 1) { this.camera.far = camFar; this.camera.updateProjectionMatrix(); }
      }
    }
    if (this.hemiLight) {
      const baseI = 0.35 + daylight * 0.95;
      this.hemiLight.intensity = caveBlend > 0 ? baseI * (1 - caveBlend * 0.45) + 0.25 : baseI;
      this.hemiLight.color.setHSL(0.6, 0.2, 0.55 + daylight * 0.35);
      this.hemiLight.groundColor.setHSL(0.1, 0.2, 0.2 + daylight * 0.2);
      if (caveHemi) this.hemiLight.color.lerp(caveHemi, caveBlend * 0.7);
      if (caveGround) this.hemiLight.groundColor.lerp(caveGround, caveBlend * 0.8);
    }
    if (this.sun) {
      const baseSun = 0.1 + daylight * 1.25;
      this.sun.intensity = caveBlend > 0 ? baseSun * (1 - caveBlend * 0.85) : baseSun;
      this.sun.position.set(Math.cos(t * Math.PI * 2) * 40, Math.sin(t * Math.PI * 2) * 50, 10);
      this.sun.color.setHSL(0.12 - warm * 0.02, 0.3 + warm * 0.3, 0.8);
    }
    if (this.ambient) {
      const baseA = 0.08 + daylight * 0.22;
      this.ambient.intensity = caveBlend > 0 ? baseA * (1 - caveBlend * 0.5) + (caveAmb || 0.1) * caveBlend : baseA;
    }

    this.updateCaveAmbience(dt, ey, caveBlend);
  }

  updateCaveAmbience(dt, eyeY = 0, caveBlend = 0) {
    if (!Number.isFinite(dt)) return;
    this._caveCueTimer = Number.isFinite(this._caveCueTimer) ? this._caveCueTimer - dt : 3 + Math.random() * 4;
    if (this._caveCueTimer > 0) return;
    this._caveCueTimer = 6 + Math.random() * 8; // no spam

    const cb = this._caveAmbientBiome;
    if (!cb || caveBlend < 0.2 || eyeY >= 0) return;

    // Light audio cue, throttled. Respect audio engine volume/mute/limiter.
    const pick = Math.random();
    if (cb === 'crystal_caves') {
      if (pick < 0.55) this.audio?.play?.('crystalChime', { volume: 0.18 });
      else this.audio?.play?.('caveDrip', { volume: 0.12 });
    } else if (cb === 'magma_caves') {
      if (pick < 0.45) this.audio?.play?.('caveRumble', { volume: 0.16 });
      else this.audio?.play?.('caveDrip', { volume: 0.10 });
    } else if (cb === 'moss_caves') {
      if (pick < 0.6) this.audio?.play?.('caveDrip', { volume: 0.14 });
    } else {
      if (pick < 0.35) this.audio?.play?.('caveDrip', { volume: 0.12 });
      else if (pick < 0.45) this.audio?.play?.('caveRumble', { volume: 0.10 });
    }

    // Small particle cue: cheap, capped, short-lived.
    if (this.fx && this.fx.length < 80 && Math.random() < 0.55) {
      const eye = this.getEyePosition ? this.getEyePosition() : this.playerState;
      if (!eye) return;
      const colors = {
        moss_caves: '#86efac',
        crystal_caves: '#c4b5fd',
        magma_caves: '#fb7185',
        gravel_caves: '#d6d3d1',
        deepstone_caves: '#93c5fd',
        stone_caves: '#cbd5e1',
      };
      const color = new THREE.Color(colors[cb] || '#cbd5e1');
      const n = 1 + Math.floor(Math.random() * 2);
      for (let i = 0; i < n; i++) {
        const m = new THREE.Mesh(
          this.fxGeo || new THREE.BoxGeometry(0.08, 0.08, 0.08),
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, depthWrite: false })
        );
        m.position.set(
          eye.x + (Math.random() - 0.5) * 4,
          eye.y + Math.random() * 2.2,
          eye.z + (Math.random() - 0.5) * 4
        );
        m.userData = {
          v: new THREE.Vector3((Math.random() - 0.5) * 0.2, 0.15 + Math.random() * 0.25, (Math.random() - 0.5) * 0.2),
          r: new THREE.Vector3(Math.random() * 2, Math.random() * 2, Math.random() * 2),
          life: 1.2 + Math.random() * 1.2,
          max: 0,
        };
        m.userData.max = m.userData.life;
        this.fxGroup?.add(m);
        this.fx.push(m);
      }
    }
  }
  updateFX(dt) {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const m = this.fx[i];
      m.userData.life -= dt;
      m.userData.v.y -= 9 * dt;
      m.position.addScaledVector(m.userData.v, dt);
      m.rotation.x += m.userData.r.x * dt;
      m.rotation.y += m.userData.r.y * dt;
      m.material.opacity = Math.max(0, m.userData.life / m.userData.max);
      if (m.userData.life <= 0) {
        this.fxGroup.remove(m);
        m.material.dispose();
        this.fx.splice(i, 1);
      }
    }
  }

  updateDrops(dt) { return updateDropsImpl(this, dt); }
  processWaterFlow() {
    if (!this._waterDirty?.size) return;
    const dirty = this._waterDirty;
    this._waterDirty = new Set();
    let budget = 40;
    for (const k of dirty) {
      if (budget <= 0) { for (const rest of dirty) this._waterDirty.add(rest); break; }
      const [x, y, z] = k.split(',').map(Number);
      if (![x, y, z].every(Number.isFinite)) continue;
      const bounds = {
        minX: x - 2, maxX: x + 2,
        minY: Math.max(this.world.minY ?? WORLD_MIN_Y, y - 6), maxY: Math.min(this.world.height - 1, y + 1),
        minZ: z - 2, maxZ: z + 2,
      };
      flowWater({
        getBlock: (bx, by, bz) => this.world.blockAt(bx, by, bz),
        setBlock: (bx, by, bz, id) => {
          if (budget <= 0) return;
          budget -= 1;
          this.world.chunkManager.setBlock(bx, by, bz, id);
          this.changes.set(key(bx, by, bz), id);
          this.refreshNeighborhood(bx, by, bz);
        },
        bounds,
      }, { maxSteps: 3 });
    }
    if (budget < 40) this.scheduleSave();
  }

  // Bosses own a deterministic phase/telegraph cycle. Keep it in the v147
  // bosses module but adapt its result into the same intent shape as the FSM.
  stepLocalBoss(m, ai, def, ctx, dt) {
    if (!ai.bossState) ai.bossState = createBossState(def, ai.id);
    const result = stepBossPhase(ai.bossState, { ...ctx, hp: ai.hp }, dt);
    ai.bossState = result.state;
    ai.hp = result.state.hp;
    ai.phase = result.state.phase;
    ai.state = 'phase';
    ai.telegraph = result.telegraph;
    const intent = { vx: 0, vz: 0, jump: false, attack: result.attack, telegraph: result.telegraph };
    const player = ctx.player;
    if (ctx.canSee && ctx.distance > 2 && player) {
      const dx = player.x - m.position.x, dz = player.z - m.position.z;
      const len = Math.hypot(dx, dz);
      if (len > 0.0001) {
        const speed = def.chaseSpeed || def.speed;
        intent.vx = (dx / len) * speed;
        intent.vz = (dz / len) * speed;
      }
    }
    return intent;
  }

  updateMobs(dt) { return updateMobsImpl(this, dt); }
  attackMob(mesh, damage) { return attackMobImpl(this, mesh, damage); }
  updateShake(dt) {
    if (this.trauma <= 0) { this.shakeOffset.set(0, 0, 0); this.shakeRoll = 0; return; }
    this.trauma = Math.max(0, this.trauma - dt * 1.8);
    this.shakeTime += dt * 28;
    const s = this.trauma * this.trauma;
    this.shakeOffset.set(Math.sin(this.shakeTime * 1.7) * 0.08 * s, Math.sin(this.shakeTime * 2.1) * 0.06 * s, 0);
    this.shakeRoll = Math.sin(this.shakeTime * 1.3) * 0.015 * s;
  }

  pickMob(maxDist = 4) {
    const aim = (this.pointerLocked || !this.hasMouse) ? this.center : this.mouse;
    this.camera.updateMatrixWorld();
    this.raycaster.far = maxDist;
    this.raycaster.setFromCamera(aim, this.camera);
    if (this.cameraRig?.mode === 'third') {
      const eye = this.getEyePosition();
      this.raycaster.ray.origin.set(eye.x, eye.y, eye.z);
    }
    const hits = this.raycaster.intersectObjects(this.mobs || [], true);
    if (!hits.length) return null;
    for (const hit of hits) {
      let obj = hit.object;
      while (obj && !this.mobs.includes(obj)) obj = obj.parent;
      if (!obj) continue;
      const dist = hit.distance ?? this.raycaster.ray.origin.distanceTo(hit.point);
      if (dist <= maxDist) return { mob: obj, distance: dist, point: hit.point };
    }
    return null;
  }

  breakBlock() {
    if (this.editCooldown > 0) return;
    const mobHit = this.pickMob(4);
    const hit = this.pick();
    if (mobHit && (!hit || mobHit.distance <= (this.raycaster.ray.origin.distanceTo(new THREE.Vector3(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5))))) {
      const damage = Math.max(1, damageFor(this.equipment, 1));
      this.attackMob(mobHit.mob, damage);
      this.wearEquipment?.('weapon');
      return;
    }
    if (!hit) return;
    const { x, y, z, type } = hit;
    const prev = type;
    if (this.net?.enabled && this.net.client && this.net.mode !== 'loopback') {
      this.net.client.sendEdit({ action: 'break', x, y, z, type: prev });
    } else {
      const loopback = this.net?.client && this.net.mode === 'loopback';
      if (loopback) this.net.client.sendEdit({ action: 'break', x, y, z, type: prev });
      this.setBlock(x, y, z, null);
      if (prev === 'loot_crate') {
        // In loopback, server is authoritative for container contents; drops arrive via EVENT.
        if (!loopback) {
          const ck = `${x},${y},${z}`;
          const cont = this.containers?.[ck];
          if (cont?.slots) {
            for (const it of cont.slots) {
              if (it?.id && this.blockById[it.id]) this.spawnDrop(x + 0.5, y + 0.5, z + 0.5, it.id);
            }
            delete this.containers[ck];
          } else {
            this.spawnLootCrateDrops(x + 0.5, y + 0.5, z + 0.5);
          }
        } else {
          const ck = `${x},${y},${z}`;
          if (this.containers) delete this.containers[ck];
        }
      } else this.spawnDrop(x + 0.5, y + 0.5, z + 0.5, prev);
      this.scheduleSave();
    }
    this.wearEquipment('tool');
    this.grantXp(1, 'break');
    this.audio?.play?.('break');
    this.editCooldown = 0.12 / Math.max(0.25, this.miningMultiplier());
    log.action('break.ok', { x, y, z, type: prev });
  }

  placeBlock() { return placeBlockImpl(this); }
  updateMinimap() { return updateMinimapImpl(this); }
  getBiomeAt(x, z) {
    // mirror biomes.js; keep in sync
    const seed = this.seed;
    const hash = (s,a,b)=>{ let h=s^Math.imul(a,374761393)^Math.imul(b,668265263); h=Math.imul(h^(h>>>13),1274126177); return ((h^(h>>>16))>>>0)/4294967296; };
    const smooth=(s,ax,az,sc)=>{const sx=ax/sc,sz=az/sc,x0=Math.floor(sx),z0=Math.floor(sz),x1=x0+1,z1=z0+1,tx=sx-x0,tz=sz-z0,ux=tx*tx*(3-2*tx),uz=tz*tz*(3-2*tz);const a=hash(s,x0,z0),b=hash(s,x1,z0),c=hash(s,x0,z1),d=hash(s,x1,z1); return (a*(1-ux)+b*ux)*(1-uz)+(c*(1-ux)+d*ux)*uz;};
    const fbm=(s,ax,az,sc,oct=4)=>{let v=0,amp=1,sum=0,ss=sc; for(let i=0;i<oct;i++){v+=smooth(s+i*1013,ax,az,ss)*amp; sum+=amp; amp*=0.5; ss*=0.5;} return v/sum;};
    const lat = Math.abs(smooth(seed^0x99,x,z,220)-0.5)*2;
    const temp = Math.max(0,Math.min(1,1-lat*0.95+(fbm(seed^0x11,x,z,90,3)-0.5)*0.35));
    const moist = Math.max(0,Math.min(1,fbm(seed^0x22,x,z,80,4)));
    const elev = Math.max(0,Math.min(1,fbm(seed^0x33,x,z,70,4)));
    const continent = fbm(seed^0x44,x,z,160,4);
    const sea = continent < 0.42;
    if (sea && elev < 0.45) return 'ocean';
    if (!sea && continent < 0.46) return 'beach';
    if (elev > 0.78) return 'mountain';
    if (temp < 0.18) return 'snow';
    if (temp < 0.28) return 'tundra';
    if (temp < 0.38 && moist > 0.45) return 'taiga';
    if (temp > 0.78 && moist < 0.22) return 'desert';
    if (temp > 0.72 && moist < 0.38) return 'badlands';
    if (temp > 0.72 && moist < 0.55) return 'savanna';
    if (temp > 0.72 && moist > 0.75) return 'jungle';
    if (temp > 0.6 && moist > 0.82) return 'rainforest';
    if (moist > 0.78) return 'swamp';
    if (moist > 0.58) return 'forest';
    return 'plains';
  }

  updateSky() {
    const time = this.timeOfDay ?? 0.25;
    const daylight = Math.max(0, Math.sin((time - 0.25) * Math.PI * 2));
    const dusk = Math.max(0, 1 - Math.abs(daylight - 0.15) / 0.2) * (1 - daylight);
    if (this.sunLight) {
      this.sunLight.position.set(40 * Math.cos((time - 0.25) * Math.PI * 2), 80 * daylight + 10, 40 * Math.sin((time - 0.25) * Math.PI * 2));
      this.sunLight.intensity = 0.2 + daylight * 1.2;
    }
    if (this.hemiLight) this.hemiLight.intensity = 0.25 + daylight * 1.0;
    if (this._usingFastMaterials && this.fastMaterials) {
      const shade = 0.5 + daylight * 0.5;
      for (const mat of this.fastMaterials.values()) mat.color.setRGB(shade, shade, shade);
    }
    const sky = new THREE.Color().setHSL(0.58, 0.55, 0.18 + daylight * 0.45 + dusk * 0.05);
    const fog = new THREE.Color().setHSL(0.58, 0.35, 0.2 + daylight * 0.5);
    if (this.scene) {
      this.scene.background = sky;
      const fogDist = Math.max(30, (this.settings?.fog ?? 80) + (this.lod?.low ? -10 : 10));
      if (this.scene.fog) {
        this.scene.fog.density = 1.15 / fogDist;
        this.scene.fog.color.copy(fog).lerp(new THREE.Color('#dbeafe'), 0.12);
      }
      if (this.camera) {
        this.camera.far = fogDist + 80;
        this.camera.updateProjectionMatrix();
      }
    }
    const label = daylight > 0.2 ? 'Day' : daylight > 0.02 ? 'Dusk' : 'Night';
    if (!this._lastDayLabel || this._lastDayLabel !== label) {
      this._lastDayLabel = label;
      setHud({ time: label });
    }
  }

  _updatePerfHud() {
    setHud({
      fps: this.fps,
      health: this.survival?.health, hunger: this.survival?.hunger, oxygen: this.survival?.oxygen,
      maxHealth: MAX_HEALTH, maxHunger: MAX_HUNGER, maxOxygen: MAX_OXYGEN,
    });
  }

  updateStudMode() {
    this.rebuildInstances();
  }

  installPerfProbe() {
    // Bounded ring buffer for automated low-end profiling. Keeping it small
    // avoids growing memory during long sessions while still giving the
    // harness enough samples for p50/p95/max calculations.
    this._oldGateSkips = 0;
    const stages = {};
    window.__perf = {
      samples: [],
      capacity: 600,
      stages,
      push: (sample) => {
        const buf = window.__perf.samples;
        buf.push(sample);
        if (buf.length > window.__perf.capacity) buf.shift();
      },
      stage: (name, ms) => {
        const s = stages[name] || (stages[name] = { count: 0, total: 0, max: 0, samples: [] });
        s.count++; s.total += ms; if (ms > s.max) s.max = ms; s.last = ms;
        s.samples.push(ms); if (s.samples.length > window.__perf.capacity) s.samples.shift();
      },
      snapshot: () => window.__perf.samples[window.__perf.samples.length - 1] || null,
      reset: () => {
        window.__perf.samples.length = 0;
        for (const s of Object.values(stages)) { s.count = 0; s.total = 0; s.max = 0; s.last = 0; s.samples.length = 0; }
        this._oldGateSkips = 0;
        this._perfStageName = null;
        this._perfStageAt = null;
      },
    };
  }

  perfMark(name) {
    const p = window.__perf;
    if (!p?.stage) return;
    const now = performance.now();
    if (this._perfStageName && this._perfStageAt != null) {
      p.stage(this._perfStageName, now - this._perfStageAt);
    }
    this._perfStageName = name;
    this._perfStageAt = now;
  }

  recordPerfSample(frameMs, workMs = 0) {
    if (!window.__perf?.push) return;
    const stats = this.visibility?.snapshot?.() || { visibleSections: 0, totalSections: 0, cull: { frustum: 0, distance: 0, visible: 0 } };
    const info = this.renderer?.info?.render || {};
    window.__perf.push({
      frameMs,
      workMs,
      fps: this.fps || 0,
      drawCalls: info.calls || 0,
      triangles: info.triangles || 0,
      visibleSections: stats.visibleSections,
      totalSections: stats.totalSections,
      cull: stats.cull,
      hysteresisOn: stats.hysteresisOn || 0,
      hysteresisOff: stats.hysteresisOff || 0,
      oldGateSkips: this._oldGateSkips || 0,
      stageMs: Object.fromEntries(Object.entries(window.__perf.stages || {}).map(([name, s]) => [name, s.last || 0])),
    });
  }

  updateVisibility() { return updateVisibilityChunkImpl(this); }
  updateChunkVisibility() { return updateChunkVisibilityChunkImpl(this); }
  sampleTrail() {
    const p = this.getEyePosition();
    const last = this.pathTrail[this.pathTrail.length - 1];
    if (!last || Math.hypot(p.x - last.x, p.z - last.z) > 1.5) {
      this.pathTrail.push({ x: p.x, z: p.z });
      if (this.pathTrail.length > 256) this.pathTrail.splice(0, this.pathTrail.length - 256);
    }
  }

  initLoopbackNet() {
    try {
      const server = new AuthoritativeServer({
        seed: this.seed,
        height: this.world.height,
        chunkSize: CHUNK_SIZE,
        blockAt: (x,y,z) => this.world.blockAt(x,y,z),
        tickRate: 20,
      });
      server.start();
      const transport = createLoopbackPair(server, `local-${Math.floor(Math.random()*1e6)}`);
      const client = new NetworkClient(transport);
      client.on((msg) => this.onNetMessage(msg));
      client.connect({ sessionId: this.settings.netSessionId });
      this.net = { server, client, enabled: true, mode: 'loopback' };
      log.info('net.loopback.ready', { seed: this.seed });
    } catch (e) {
      log.warn('net.loopback.failed', { message: String(e?.message || e) });
      this.net = null;
    }
  }

  markChunkDirtyForBlock(x, y, z) { return markChunkDirtyForBlockChunkImpl(this, x, y, z); }
  playerSnapshot(p = this.playerState) {
    if (!p) return null;
    return {
      x: p.x, y: p.y, z: p.z,
      vx: p.vx ?? 0, vy: p.vy ?? 0, vz: p.vz ?? 0,
      yaw: p.yaw ?? 0, pitch: p.pitch ?? 0,
      onGround: !!p.onGround,
    };
  }

  // Pure fixed-step prediction: same player sim and terrain oracle as the local
  // tick, so replaying pending inputs after an authoritative snapshot is exact.
  predictRemoteInput(state, input) {
    const next = { ...state };
    const moving = Math.abs(Number(input.forward) || 0) + Math.abs(Number(input.strafe) || 0) > 0.05;
    const sprint = !!input.sprint && moving;
    const baseCfg = { ...DEFAULT_PLAYER, gravity: this.settings?.gravity ?? DEFAULT_PLAYER.gravity };
    const cfg = sprint ? { ...baseCfg, speed: baseCfg.speed * 1.35 } : baseCfg;
    stepPlayer(next, input, Number.isFinite(input.dt) ? input.dt : this.simDt, (x, y, z) => this.world.blockAt(x, y, z), cfg);
    return next;
  }

  onNetMessage(msg) { return onNetMessageImpl(this, msg); }
  applyRemoteChunk(compact) {
    if (!compact || !Number.isInteger(compact.cx) || !Number.isInteger(compact.cz)) return;
    const ck = chunkKey(compact.cx, compact.cz);
    try {
      const entries = decodeCompactChunkEntries(compact);
      if (!entries) return;
      const minY = Number.isFinite(compact.minY) ? compact.minY | 0 : 0;
      const chunk = CompatChunk.fromEntries(compact.cx, compact.cz, entries, {
        size: compact.size, height: compact.height, minY,
      });
      chunk.minY = minY;
      this.world.chunkManager.applyChangesToChunk(chunk);
      this.world.chunkManager.loaded.set(ck, chunk);
      this.loadedChunks.add(ck);
      this.buildChunkMeshesFor(compact.cx, compact.cz);
    } catch (e) { log.warn('net.chunk.apply_failed', { message: String(e?.message || e) }); }
  }

  scheduleSave() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.save(), 400);
  }

  getSnapshot() {
    return {
      seed: this.seed,
      selected: this.selected,
      spawn: this.initialSpawn || this.spawn,
      player: { ...this.getEyePosition(), yaw: this.yaw, pitch: this.pitch },
      changes: Object.fromEntries(this.changes),
      settings: this.settings,
      timeOfDay: this.timeOfDay,
      inventory: this.inventory,
      survival: serializeSurvival(this.survival),
      equipment: this.equipment,
      equipmentItems: this.equipmentItems,
      cameraMode: this.cameraMode,
      xp: this.equipment?.xp || 0,
      level: this.equipment?.level || 1,
      containers: this.containers || {},
    };
  }

  async pregenAroundPlayer(radius = null) {
    const r = Math.max(1, Math.min(16, Number(radius ?? this.settings.pregenRadius ?? 3) || 3));
    const eye = this.getEyePosition();
    const pcx = Math.floor(eye.x / CHUNK_SIZE);
    const pcz = Math.floor(eye.z / CHUNK_SIZE);
    const jobs = [];
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (dx*dx + dz*dz > (r + 0.5) * (r + 0.5)) continue;
      jobs.push({ cx: pcx + dx, cz: pcz + dz, d: dx*dx + dz*dz });
    }
    jobs.sort((a,b)=>a.d-b.d);
    let done = 0;
    this.notify('status.pregenerating', { count: jobs.length });
    for (const j of jobs) {
      this.world.chunkManager.requestChunk(j.cx, j.cz, { minY: WORLD_MIN_Y });
      done++;
      if (done % 8 === 0) await new Promise((r2) => setTimeout(r2, 0));
    }
    this.notify('status.pregenQueued', { count: jobs.length }, 'success');
  }

  updateSaveLabel() {
    const el = document.getElementById('hudSave');
    if (!el) return;
    if (!this.lastSavedAt) { el.textContent = 'Save: -'; return; }
    const d = new Date(this.lastSavedAt);
    el.textContent = `Save ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}:${String(d.getSeconds()).padStart(2,'0')}`;
  }

  async save() {
    log.action('save.start');
    const res = await saveWorldState(this.getSnapshot());
    if (res.ok) {
      this.lastSavedAt = res.data?.savedAt || Date.now();
      log.info('save.ok', { at: this.lastSavedAt, version: res.data?.version });
    } else {
      log.error('save.failed', { reason: res.reason });
    }
    this.updateSaveLabel();
    if (res.ok) this.notify('status.saved', {}, 'success');
    else this.notify(res.reason ? String(res.reason) : 'status.saveFailed', {}, 'error');
    return res.ok;
  }

  async exportSave(format = 'freesandbox') {
    log.action('export.start', { format });
    const ok = await exportWorldState(this.getSnapshot(), format);
    log[ok ? 'info' : 'error'](ok ? 'export.ok' : 'export.failed', { format });
    if (ok) this.notify('status.exported', { format }, 'success');
    else this.notify('status.exportFailed', {}, 'error');
    return ok;
  }

  async resetSave() { await clearWorldState(); }

  initNetLoopback() {
    // Opt-in remote authoritative server: ?server=ws://host:8787
    try {
      const params = new URLSearchParams(location.search);
      const serverUrl = params.get('server');
      if (serverUrl && /^wss?:\/\//.test(serverUrl)) {
        const transport = new WsBrowserTransport(serverUrl);
        const client = new NetworkClient(transport);
        client.on((msg) => this.onNetMessage(msg));
        // The client sends JOIN itself on transport_open; an eager send here
        // used to race the handshake and create duplicate joins on reconnect.
        client.connect({ sessionId: this.settings.netSessionId });
        this.net = { server: null, client, enabled: true, mode: 'ws', url: serverUrl };
        log.info('net.ws.connecting', { url: serverUrl });
        return;
      }
    } catch {}

    try {
      const server = new AuthoritativeServer({
        seed: this.seed,
        height: this.world.height,
        chunkSize: CHUNK_SIZE,
        generator: (cx, cz) => {
          const ch = this.world.chunkManager.loaded.get(chunkKey(cx, cz));
          return ch?.voxel ? ch.voxel : null;
        },
        blockAt: (x,y,z) => this.world.blockAt(x,y,z),
        tickRate: 20,
      });
      server.start();
      const transport = createLoopbackPair(server, `local-${Math.floor(Math.random()*1e6)}`);
      const client = new NetworkClient(transport);
      client.on((msg) => this.onNetMessage(msg));
      client.connect({ sessionId: this.settings.netSessionId });
      this.net = { server, client, enabled: true, mode: 'loopback' };
      log.info('net.loopback.ready', { seed: this.seed });
    } catch (e) {
      log.warn('net.loopback.failed', { message: String(e?.message || e) });
      this.net = null;
    }
  }

  playerSnapshot(p = this.playerState) {
    if (!p) return null;
    return {
      x: p.x, y: p.y, z: p.z,
      vx: p.vx ?? 0, vy: p.vy ?? 0, vz: p.vz ?? 0,
      yaw: p.yaw ?? 0, pitch: p.pitch ?? 0,
      onGround: !!p.onGround,
    };
  }

  predictRemoteInput(state, input) {
    const dt = Math.min(0.05, Math.max(0.001, Number(input?.dt) || 1 / 20));
    const next = stepPlayer(
      { ...state },
      input || {},
      dt,
      (x, y, z) => this.isCollisionSolidAt(x, y, z),
      this.blockById,
      { ...PLAYER, gravity: this.settings.gravity ?? PLAYER.gravity },
    );
    if (!this.netMovement?.grounded && next.vy > 0) next.vy = 0;
    return next;
  }

  applyAuthoritativePlayer(msg) {
    if (this.net?.mode === 'loopback') return;
    if (!msg?.player || !this.playerState) return;
    const authority = this.playerSnapshot({ ...msg.player, onGround: this.playerState.onGround });
    if (!this._reconciler?.recordServerState(this.netAckInputSeq, authority)) return;
    const result = this._reconciler.reconcile(this.playerSnapshot());
    this._netCorrections = (this._netCorrections || 0) + (result.corrected ? 1 : 0);
    if (!result.corrected) return;
    Object.assign(this.playerState, result.state);
    this.cameraRig?.reset();
    this.velocity.set(this.playerState.vx, this.playerState.vy, this.playerState.vz);
  }

  applyRemoteChunk(compact) {
    if (!compact || !Number.isInteger(compact.cx) || !Number.isInteger(compact.cz)) return;
    const ck = chunkKey(compact.cx, compact.cz);
    try {
      const entries = decodeCompactChunkEntries(compact);
      if (!entries) return;
      const minY = Number.isFinite(compact.minY) ? compact.minY | 0 : 0;
      const chunk = CompatChunk.fromEntries(compact.cx, compact.cz, entries, {
        size: compact.size, height: compact.height, minY,
      });
      chunk.minY = minY;
      this.world.chunkManager.applyChangesToChunk(chunk);
      this.world.chunkManager.loaded.set(ck, chunk);
      this.loadedChunks.add(ck);
      this.buildChunkMeshesFor(compact.cx, compact.cz);
    } catch (e) { log.warn('net.chunk.apply_failed', { message: String(e?.message || e) }); }
  }

  syncChunkSubscriptions() {
    if (!this.net?.enabled || !this.net.client) return;
    const eye = this.getEyePosition();
    const pcx = Math.floor(eye.x / CHUNK_SIZE);
    const pcz = Math.floor(eye.z / CHUNK_SIZE);
    const r = this.getRenderDistance();
    const wanted = new Set();
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) wanted.add(chunkKey(pcx + dx, pcz + dz));
    if (this._interest?.radiusChunks !== r) this._interest = createInterest(r);
    const delta = this._interest.update(this.settings.netSessionId || 'local', [...wanted]);
    this._netChunkSubs = wanted;
    if (delta.subscribe.length) this.net.client.subscribeChunks(delta.subscribe);
    if (delta.unsubscribe.length) this.net.client.send(MSG.CHUNK_UNSUB, { chunks: delta.unsubscribe });
  }

  sendNetInput(dt, jump = !!this.controls.jump) {
    if (!this.net?.enabled || !this.net.client) return;
    const forward = (this.controls.forward ? 1 : 0) - (this.controls.back ? 1 : 0) - (this.joy.y || 0);
    const strafe = (this.controls.right ? 1 : 0) - (this.controls.left ? 1 : 0) + (this.joy.x || 0);
    const moving = Math.abs(forward) + Math.abs(strafe) > 0.05;
    const sprint = !!this.controls.sprint && moving && !this.survival?.dead && (this.survival?.hunger ?? 20) > 0;
    const input = { dt, forward, strafe, jump: !!jump, sprint, yaw: this.yaw, pitch: this.pitch };
    const seq = (this.net.client.seq || 0) + 1;
    this.netSeq = seq;
    const predicted = this.playerSnapshot();
    this._reconciler?.recordInput(seq, input, predicted);
    this._inputHistory = this._inputHistory || [];
    this._inputHistory.push({ seq, ...input, ...predicted });
    if (this._inputHistory.length > 120) this._inputHistory.splice(0, this._inputHistory.length - 120);
    const wireInput = { ...input, x: predicted?.x, y: predicted?.y, z: predicted?.z };
    const signature = this.equipmentNetSignature();
    if (signature !== this._lastEquipmentSignature) {
      wireInput.equipment = this.equipmentNetMap();
      this._lastEquipmentSignature = signature;
    }
    this.net.client.sendInput(wireInput);
  }

  simTick(dt) {
    if (this.paused || !this.playerState) return;
    const queuedJump = !!this.input?.takePress?.('action');
    if (queuedJump) this.counts.jump++;
    const forward = (this.controls.forward ? 1 : 0) - (this.controls.back ? 1 : 0) - (this.joy.y || 0);
    const strafe = (this.controls.right ? 1 : 0) - (this.controls.left ? 1 : 0) + (this.joy.x || 0);
    const jump = !!this.controls.jump || queuedJump;
    const input = { forward, strafe, jump, yaw: this.yaw, pitch: this.pitch };
    const pcx = Math.floor(this.playerState.x / CHUNK_SIZE);
    const pcz = Math.floor(this.playerState.z / CHUNK_SIZE);
    const chunkReady = !!this.world.chunkManager?.hasChunk?.(pcx, pcz);
    if (!chunkReady) {
      this.playerState.vx = 0; this.playerState.vy = 0; this.playerState.vz = 0;
      this.playerState.onGround = false;
      this.velocity.set(0, 0, 0);
      this.canJump = false;
      return;
    }
    this.resolvePlayerPenetration?.();
    const moving = Math.abs(forward) + Math.abs(strafe) > 0.05;
    const sprinting = !!this.controls.sprint && moving && !this.survival.dead && (this.survival.hunger ?? 20) > 0;
    const baseCfg = { ...PLAYER, gravity: this.settings.gravity ?? PLAYER.gravity };
    const speedMult = (sprinting ? 1.35 : 1) * (this.equipmentStats?.speedMult ?? 1);
    const playerCfg = speedMult === 1 ? baseCfg : { ...baseCfg, speed: baseCfg.speed * speedMult };
    const next = stepPlayer(
      this.playerState,
      input,
      dt,
      (x, y, z) => this.isCollisionSolidAt(x, y, z),
      this.blockById,
      playerCfg,
    );
    Object.assign(this.playerState, next);
    this.velocity.set(this.playerState.vx, this.playerState.vy, this.playerState.vz);
    this.canJump = !!this.playerState.onGround;
    const s = this.playerState;
    const supportY = this.supportYAt(s.x, s.y, s.z);
    const spawnSupportY = this.spawnSupportY ?? supportY;
    s.y = this.safeGroundLiftY(s.y, spawnSupportY, s.x, s.z);
    this.applyGroundLift(supportY);

    const bx = Math.floor(this.playerState.x), bz = Math.floor(this.playerState.z);
    const headId = this.world.blockAt(bx, Math.floor(this.playerState.y - 0.2), bz);
    const feetId = this.world.blockAt(bx, Math.floor(this.playerState.y - 1.4), bz);
    const submerged = headId === 'water';
    const events = tickSurvival(this.survival, dt, {
      y: this.playerState.y,
      onGround: !!this.playerState.onGround,
      inWater: submerged || feetId === 'water',
      submerged,
      sprinting,
      moving,
      fallDamage: this.settings.fallDamage !== false,
    });
    const midId = this.world.blockAt(bx, Math.floor(this.playerState.y - 0.8), bz);
    if (headId === 'lava' || midId === 'lava' || feetId === 'lava') {
      this.damagePlayer?.(4 * dt, 'lava', false);
      this._lavaBurn = (this._lavaBurn || 0) + dt;
      if (this._lavaBurn >= 0.5) {
        this._lavaBurn = 0;
        this.audio?.play?.('hurt');
        this.notify('status.lavaBurn', {}, 'warn');
      }
    } else {
      this._lavaBurn = 0;
    }
    if (events.includes('fallDamage')) {
      this.audio?.play?.('hurt');
      this.notify('status.fallDamage', {}, 'warn');
    }
    setHud({ health: this.survival.health, hunger: this.survival.hunger, oxygen: this.survival.oxygen });
    if (this.survival.dead) {
      revive(this.survival);
      this.flashDeathVignette?.();
      log.action('player.death', { cause: 'survival', keepInventory: true });
      this.respawnPlayer(msg('status.died'));
    }

    this.sendNetInput(dt, jump);
    if (this.playerState.y < -20) this.respawnPlayer(msg('status.recovered'));
  }
  loop(now) {
    this.cameraRig?.update(this.dt || 0.016, this);
    return loopImpl(this, now);
  }
  destroy({ save = true } = {}) {
    this.running = false;
    clearTimeout(this.saveTimer);
    for (const toast of this.toastDescriptors || []) clearTimeout(toast.timer);
    this.toastDescriptors = [];
    try { this.audio?.destroy?.(); } catch {}
    // Import/reset must not let the outgoing game save its old state over the
    // freshly written save while its async IDB write is still in flight.
    if (save) this.save();
    try { this.net?.client?.close?.(); } catch {}
    // display rate while halving GPU work. Hysteresis stops the cap flipping
    // on and off when measured FPS hovers near the threshold.
    const fps = this.fps || 60;
    if (this._renderCap == null) this._renderCap = fps < 50;
    else if (!this._renderCap && fps < 45) this._renderCap = true;
    else if (this._renderCap && fps > 55) this._renderCap = false;
    const renderInterval = (this._renderCap || this.lod.low) ? 1000 / 30 : 0;
    const renderNow = performance.now();
    if (!renderInterval || renderNow - (this._lastRenderAt || 0) >= renderInterval - 1) {
      this._lastRenderAt = renderNow;
      this.renderer.render(this.scene, this.camera);
    }
    this.perfMark('render');
    this.perfMark('betweenFrames');
    this.recordPerfSample(dtReal * 1000, performance.now() - frameStart);
    this.camera.rotation.z -= this.shakeRoll;
    this.camera.position.sub(this.shakeOffset);
  }

  destroy({ save = true } = {}) {
    this.running = false;
    clearTimeout(this.saveTimer);
    for (const toast of this.toastDescriptors || []) clearTimeout(toast.timer);
    this.toastDescriptors = [];
    try { this.audio?.destroy?.(); } catch {}
    // Import/reset must not let the outgoing game save its old state over the
    // freshly written save while its async IDB write is still in flight.
    if (save) this.save();
    try { this.net?.client?.close?.(); } catch {}
    try { this.net?.server?.stop?.(); } catch {}
    if (document.pointerLockElement === this.canvas) document.exitPointerLock?.();
    this.detachInput?.();
    window.removeEventListener('resize', this.onResize);
    // Terminate both workers before dropping the scene: otherwise a previous
    // run keeps generating/meshing chunks and firing callbacks into a dead game.
    if (this.meshWorker) {
      this.meshWorker.onmessage = null;
      this.meshWorker.onerror = null;
      this.meshWorker.terminate();
      this.meshWorker = null;
    }
    this.meshWorkerQueue?.clear();
    this.meshPending?.clear();
    this._meshRetry?.clear();
    this._verticalRemeshQueue?.clear();
    this.world?.chunkManager?.destroy?.();
    this.removeBootPlaceholder();
    for (let i = this.mobs.length - 1; i >= 0; i--) this.removeMob(i);
    this.clearRemoteEntities();
    this.cameraRig?.dispose?.();
    this.viewModel?.dispose?.();
    this.avatarRig?.dispose?.();
    this.renderer.dispose();
    this.blockGeo?.dispose?.(); this.outline.geometry.dispose(); this.outline.material.dispose(); this.studTex?.dispose?.();
    if (this.instanced) for (const v of this.instanced.values()) { this.scene.remove(v.mesh); v.mesh.dispose?.(); v.mesh.geometry?.dispose?.(); }
    for (const m of this.fx) { this.fxGroup.remove(m); m.material.dispose(); }
    this.fxGeo?.dispose?.();
    // Greedy geometry now uses one material per block; older stud meshes used
    // arrays. Both shapes exist during a hot reload, so dispose by identity.
    const disposedMaterials = new Set();
    for (const set of [this.fullMaterials, this.fastMaterials, this.materials]) {
      for (const value of set?.values?.() || []) {
        for (const mat of (Array.isArray(value) ? value : [value])) {
          if (!mat || disposedMaterials.has(mat)) continue;
          disposedMaterials.add(mat);
          mat.map?.dispose?.(); mat.dispose?.();
        }
      }
    }
  }
}
