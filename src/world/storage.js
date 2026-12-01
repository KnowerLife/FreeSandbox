import { serializeSurvival, deserializeSurvival } from '../engine/sim/Survival.js';
import { isValidItem } from '../features/equipment/rules.js';
import { WORLD_MIN_Y, WORLD_MAX_Y } from '../core/constants.js?v=148a';

// The CCW3 binary container remains version 3; this is the JSON save schema.
export const SAVE_SCHEMA_VERSION = 4;
export const EQUIPMENT_SLOTS = ['head', 'chest', 'legs', 'feet', 'weapon', 'tool'];

const SAVE_KEY = 'freesandbox-world-save-v1';
const LEGACY_SAVE_KEY = ['cube','craft-world-save-v1'].join('');
const DB_NAME = 'freesandbox-db-v1';
const LEGACY_DB_NAME = ['cube','craft-db-v1'].join('');
const DB_STORE = 'saves';
const CHUNK_STORE = 'chunks';
const DB_KEY = 'active';
// v147 adds negative-y voxels; old surface-only chunks must not win a race.
const CHUNK_CACHE_VERSION = 2;

function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

async function compressBytes(bytes) {
  if (typeof CompressionStream === 'undefined') return { format: 'raw', bytes };
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
    const buf = await new Response(stream).arrayBuffer();
    return { format: 'gzip', bytes: new Uint8Array(buf) };
  } catch {
    return { format: 'raw', bytes };
  }
}

async function decompressBytes(bytes, format) {
  if (format === 'raw') return bytes;
  if (format === 'gzip' && typeof DecompressionStream !== 'undefined') {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  }
  throw new Error('Unsupported compression: ' + format);
}

import { encodeCCW3, decodeCCW3 } from './saveFormat.js?v=148a';

async function serializeCubecraft(data) {
  const json = JSON.stringify(data);
  const payload = new TextEncoder().encode(json);
  const compressed = await compressBytes(payload);
  const fmt = compressed.format === 'gzip' ? 1 : 0;
  const out = encodeCCW3(compressed.bytes, fmt);
  return new Blob([out], { type: 'application/octet-stream' });
}

async function parseCubecraft(buffer) {
  const bytes = new Uint8Array(buffer);
  const { version, format, payload } = decodeCCW3(bytes);
  const jsonBytes = await decompressBytes(payload, format);
  const data = JSON.parse(new TextDecoder().decode(jsonBytes));
  if (!data.version) data.version = version;
  return normalizeSave(data);
}

// One shared connection for the whole app. Opening IDB per chunk read/write
// serialised every streamed chunk behind connection setup and was a visible
// source of long loading pauses while moving.
let _dbPromise = null;
function openDB() {
  if (_dbPromise) return _dbPromise;
  _dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) { _dbPromise = null; return reject(new Error('no-idb')); }
    const req = indexedDB.open(DB_NAME, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE);
      if (!db.objectStoreNames.contains(CHUNK_STORE)) db.createObjectStore(CHUNK_STORE);
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { try { db.close(); } catch {} _dbPromise = null; };
      db.onclose = () => { _dbPromise = null; };
      resolve(db);
    };
    req.onerror = () => { _dbPromise = null; reject(req.error || new Error('idb-open-failed')); };
  });
  return _dbPromise;
}

export function chunkCacheKey(seed, cx, cz) {
  return `${CHUNK_CACHE_VERSION}:${seed}:${cx}:${cz}`;
}

export async function idbGetChunk(seed, cx, cz) {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(CHUNK_STORE, 'readonly');
      const req = tx.objectStore(CHUNK_STORE).get(chunkCacheKey(seed, cx, cz));
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error || new Error('idb-chunk-get-failed'));
      // connection is shared; do not close it here
    });
  } catch { return null; }
}

export async function idbSetChunk(seed, cx, cz, blocksArr) {
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(CHUNK_STORE, 'readwrite');
      tx.objectStore(CHUNK_STORE).put(blocksArr, chunkCacheKey(seed, cx, cz));
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error || new Error('idb-chunk-set-failed'));
    });
  } catch {}
}

export async function idbClearChunks() {
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(CHUNK_STORE, 'readwrite');
      tx.objectStore(CHUNK_STORE).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error || new Error('idb-chunk-clear-failed'));
    });
  } catch {}
}

function openLegacyDB() {
  return new Promise((resolve) => {
    if (!('indexedDB' in window)) return resolve(null);
    try {
      const req = indexedDB.open(LEGACY_DB_NAME, 2);
      req.onupgradeneeded = () => { try { req.transaction.abort(); } catch {} };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}

async function idbGetFromDB(db) {
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(DB_STORE, 'readonly');
      const store = tx.objectStore(DB_STORE);
      const req = store.get(DB_KEY);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}

async function idbGet() {
  try {
    const db = await openDB();
    const cur = await idbGetFromDB(db);
    if (cur) return cur;
    const legacy = await openLegacyDB();
    const old = await idbGetFromDB(legacy);
    try { legacy?.close?.(); } catch {}
    if (old) {
      try { await idbSet(old); } catch {}
      return old;
    }
    return null;
  } catch {
    return null;
  }
}

async function idbSet(value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readwrite');
    tx.objectStore(DB_STORE).put(value, DB_KEY);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error || new Error('idb-set-failed'));
  });
}

async function idbClear() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readwrite');
    tx.objectStore(DB_STORE).delete(DB_KEY);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error || new Error('idb-clear-failed'));
  });
}

function defaultEquipmentSlots() {
  return Object.fromEntries(EQUIPMENT_SLOTS.map((slot) => [slot, null]));
}

export function normalizeEquipment(raw) {
  const slots = defaultEquipmentSlots();
  let xp = 0;
  let level = 1;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { slots, xp, level };
  xp = Number.isFinite(raw.xp) ? Math.max(0, Math.floor(raw.xp)) : 0;
  level = Number.isFinite(raw.level) ? Math.max(1, Math.floor(raw.level)) : 1;
  const source = raw.slots && typeof raw.slots === 'object' ? raw.slots : raw;
  for (const slot of EQUIPMENT_SLOTS) {
    const value = source[slot];
    if (value == null) continue;
    if (typeof value === 'string') {
      slots[slot] = { id: value };
      continue;
    }
    if (typeof value === 'object' && typeof value.id === 'string') {
      slots[slot] = {
        id: value.id,
        slot: typeof value.slot === 'string' ? value.slot : slot,
        tier: typeof value.tier === 'string' ? value.tier : undefined,
        maxDurability: Number.isFinite(value.maxDurability) ? Math.max(0, Math.floor(value.maxDurability)) : undefined,
        durability: Number.isFinite(value.durability) ? Math.max(0, Math.floor(value.durability)) : undefined,
        enchantments: value.enchantments && typeof value.enchantments === 'object' && !Array.isArray(value.enchantments) ? value.enchantments : undefined,
        levelReq: Number.isFinite(value.levelReq) ? Math.max(1, Math.floor(value.levelReq)) : undefined,
        setId: typeof value.setId === 'string' ? value.setId : undefined,
        weight: Number.isFinite(value.weight) ? Math.max(0, Number(value.weight)) : undefined,
        stats: value.stats && typeof value.stats === 'object' && !Array.isArray(value.stats) ? value.stats : undefined,
      };
    }
  }
  return { slots, xp, level };
}

export function normalizeEquipmentItems(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const id = typeof entry === 'string' ? entry : entry.id;
    const slot = typeof entry === 'string' ? null : entry.slot;
    const tier = typeof entry === 'string' ? null : entry.tier;
    const split = typeof id === 'string' ? id.indexOf('_') : -1;
    const parsedSlot = split > 0 ? id.slice(split + 1) : null;
    const parsedTier = split > 0 ? id.slice(0, split) : null;
    const finalSlot = slot || parsedSlot;
    const finalTier = tier || parsedTier;
    if (!EQUIPMENT_SLOTS.includes(finalSlot) || !finalTier || id !== `${finalTier}_${finalSlot}`) continue;
    const key = `${finalTier}_${finalSlot}_${out.length}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(typeof entry === 'string' ? { id, slot: finalSlot, tier: finalTier } : {
      id,
      slot: finalSlot,
      tier: finalTier,
      durability: Number.isFinite(entry.durability) ? Math.max(0, Math.floor(entry.durability)) : undefined,
      enchantments: entry.enchantments && typeof entry.enchantments === 'object' && !Array.isArray(entry.enchantments)
        ? entry.enchantments : undefined,
    });
    if (out.length >= 64) break;
  }
  return out;
}

export function normalizeContainers(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  const entries = Object.entries(raw);
  for (let i = 0; i < entries.length && Object.keys(out).length < 256; i++) {
    const [k, v] = entries[i];
    if (typeof k !== 'string' || !/^-?\d+,-?\d+,-?\d+$/.test(k)) continue;
    const slotsIn = Array.isArray(v?.slots) ? v.slots : (Array.isArray(v) ? v : []);
    const slots = [];
    for (let j = 0; j < 9; j++) {
      const it = slotsIn[j];
      if (!it || typeof it !== 'object') { slots.push(null); continue; }
      const id = typeof it.id === 'string' ? it.id : null;
      const count = Number.isFinite(it.count) ? Math.max(1, Math.floor(it.count)) : 1;
      if (!id) { slots.push(null); continue; }
      slots.push({ id, count: Math.min(99, count) });
    }
    out[k] = { slots };
  }
  return out;
}

export function normalizeSave(data) {
  if (!data || typeof data.seed !== 'number') return null;
  const version = data.version === 1 || data.version === 2 || data.version === 3 || data.version === 4
    ? data.version : null;
  if (!version) return null;
  if (data.settings && typeof data.settings !== 'object') data.settings = undefined;
  if (data.timeOfDay !== undefined && typeof data.timeOfDay !== 'number') data.timeOfDay = undefined;
  if (data.selected !== undefined && typeof data.selected !== 'string') data.selected = undefined;
  if (data.player && typeof data.player !== 'object') data.player = undefined;
  if (data.inventory && typeof data.inventory !== 'object') data.inventory = undefined;
  if (data.survival !== undefined) {
    data.survival = data.survival && typeof data.survival === 'object'
      ? serializeSurvival(deserializeSurvival(data.survival))
      : undefined;
  }
  if (version === 1) {
    if (!data.changes || typeof data.changes !== 'object') return null;
    data.changes = encodeChanges(data.changes);
  } else if (version === 2) {
    if (!Array.isArray(data.changes) && (!data.changes || typeof data.changes !== 'object')) return null;
    data.changes = encodeChanges(data.changes);
  } else if (version === 3) {
    if (data.changes !== undefined && !Array.isArray(data.changes) && typeof data.changes !== 'object') return null;
    if (data.changes && !Array.isArray(data.changes)) data.changes = encodeChanges(data.changes);
  } else if (data.changes !== undefined && !Array.isArray(data.changes) && typeof data.changes !== 'object') {
    return null;
  }
  // v4 is additive: block coordinates are unchanged, so no coordinate shift.
  data.version = SAVE_SCHEMA_VERSION;
  data.minY = Number.isFinite(data.minY) ? Math.floor(data.minY) : WORLD_MIN_Y;
  data.maxY = Number.isFinite(data.maxY) ? Math.floor(data.maxY) : WORLD_MAX_Y;
  data.equipment = normalizeEquipment(data.equipment);
  data.equipmentItems = normalizeEquipmentItems(data.equipmentItems);
  data.cameraMode = data.cameraMode === 'third' ? 'third' : 'first';
  data.xp = Number.isFinite(data.xp) ? Math.max(0, Math.floor(data.xp)) : 0;
  data.level = Number.isFinite(data.level) ? Math.max(1, Math.floor(data.level)) : 1;
  data.settlementOverrides = data.settlementOverrides && typeof data.settlementOverrides === 'object' && !Array.isArray(data.settlementOverrides)
    ? data.settlementOverrides : {};
  data.containers = normalizeContainers(data.containers);
  return data;
}

function loadLocal() {
  try {
    let raw = localStorage.getItem(SAVE_KEY);
    if (!raw) {
      raw = localStorage.getItem(LEGACY_SAVE_KEY);
      if (raw) try { localStorage.setItem(SAVE_KEY, raw); } catch {}
    }
    if (!raw) return null;
    return normalizeSave(JSON.parse(raw));
  } catch {
    return null;
  }
}

function saveLocal(data) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch {}
}

function clearLocal() {
  try { localStorage.removeItem(SAVE_KEY); } catch {}
  try { localStorage.removeItem(LEGACY_SAVE_KEY); } catch {}
}

function encodeChanges(changes) {
  if (changes instanceof Map) changes = Array.from(changes.entries());
  if (Array.isArray(changes)) {
    // normalize [k,v] entries
    return changes
      .filter((e) => Array.isArray(e) && typeof e[0] === 'string')
      .map(([k, v]) => [k, v === null ? 0 : v]);
  }
  const obj = changes && typeof changes === 'object' ? changes : {};
  return Object.entries(obj).map(([k, v]) => [k, v === null ? 0 : v]);
}

export function decodeChanges(changes) {
  if (!changes) return {};
  if (Array.isArray(changes)) {
    const out = {};
    for (const entry of changes) {
      if (!Array.isArray(entry) || entry.length < 2) continue;
      const [k, v] = entry;
      if (typeof k !== 'string') continue;
      out[k] = v === 0 ? null : v;
    }
    return out;
  }
  if (typeof changes === 'object') return changes;
  return {};
}

// Keep payload construction pure so tests can prove every snapshot field is
// actually written. Survival used to be dropped here, silently resetting
// health/hunger/oxygen on every reload.
export function buildSavePayload(state) {
  return {
    version: SAVE_SCHEMA_VERSION,
    seed: state.seed,
    selected: state.selected,
    player: state.player,
    spawn: state.spawn && [state.spawn.x, state.spawn.y, state.spawn.z].every(Number.isFinite) ? { x: state.spawn.x, y: state.spawn.y, z: state.spawn.z } : undefined,
    changes: encodeChanges(state.changes),
    settings: state.settings,
    timeOfDay: state.timeOfDay,
    inventory: state.inventory,
    survival: state.survival ? serializeSurvival(state.survival) : undefined,
    minY: Number.isFinite(state.minY) ? Math.floor(state.minY) : WORLD_MIN_Y,
    maxY: Number.isFinite(state.maxY) ? Math.floor(state.maxY) : WORLD_MAX_Y,
    equipment: normalizeEquipment(state.equipment ?? state.equipmentState),
    equipmentItems: normalizeEquipmentItems(state.equipmentItems),
    cameraMode: state.cameraMode === 'third' ? 'third' : 'first',
    xp: Number.isFinite(state.xp) ? Math.max(0, Math.floor(state.xp)) : 0,
    level: Number.isFinite(state.level) ? Math.max(1, Math.floor(state.level)) : 1,
    settlementOverrides: state.settlementOverrides && typeof state.settlementOverrides === 'object' && !Array.isArray(state.settlementOverrides)
      ? state.settlementOverrides : {},
    containers: normalizeContainers(state.containers),
    savedAt: Date.now(),
  };
}

export async function saveWorldState(state) {
  const data = buildSavePayload(state);
  try {
    await idbSet(data);
    saveLocal(data); // fallback/cache
    invalidateLoadCache();
    return { ok: true, data };
  } catch {
    try {
      saveLocal(data);
      invalidateLoadCache();
      return { ok: true, data };
    } catch {
      return { ok: false, data: null };
    }
  }
}

// Boot reads the save once for the home preview and again when the game starts.
// Share a single in-flight/resolved promise so the second read never blocks startup.
let _loadPromise = null;
function invalidateLoadCache() { _loadPromise = null; }

async function loadWorldStateInner() {
  try {
    const data = normalizeSave(await idbGet());
    if (data) {
      saveLocal(data);
      return data;
    }
  } catch {}
  const local = loadLocal();
  if (local) {
    try { await idbSet(local); } catch {} // migrate
  }
  return local;
}

export function loadWorldState() {
  if (!_loadPromise) _loadPromise = loadWorldStateInner();
  return _loadPromise;
}

// Game.load() used to keep a boolean in `useSaved` and then read
// `useSaved?.settings` (and the other saved fields) from that boolean, so
// settings/inventory/player/survival silently fell back to defaults. Keep the
// saved payload and the "may use it" decision separate and testable.
export function selectSavedState(saved, seed) {
  const useSaved = !!saved && (!seed || saved.seed === seed);
  return {
    useSaved,
    seed: useSaved ? saved.seed : seed,
    changes: useSaved ? saved.changes : undefined,
    spawn: useSaved ? saved.spawn : undefined,
    selected: useSaved ? saved.selected : undefined,
    inventory: useSaved ? saved.inventory : undefined,
    survival: useSaved ? saved.survival : undefined,
    settings: useSaved ? saved.settings : undefined,
    timeOfDay: useSaved ? saved.timeOfDay : undefined,
    player: useSaved ? saved.player : undefined,
    minY: useSaved ? saved.minY : undefined,
    maxY: useSaved ? saved.maxY : undefined,
    equipment: useSaved ? saved.equipment : undefined,
    equipmentItems: useSaved ? saved.equipmentItems : undefined,
    cameraMode: useSaved ? saved.cameraMode : undefined,
    xp: useSaved ? saved.xp : undefined,
    level: useSaved ? saved.level : undefined,
    settlementOverrides: useSaved ? saved.settlementOverrides : undefined,
    containers: useSaved ? saved.containers : undefined,
  };
}

export async function clearWorldState() {
  invalidateLoadCache();
  try { await idbClear(); } catch {}
  try { await idbClearChunks(); } catch {}
  clearLocal();
}

export async function exportWorldState(state, format = 'freesandbox') {
  const res = await saveWorldState(state);
  if (!res.ok || !res.data) return false;
  if (format === 'json') {
    const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
    downloadBlob(`freesandbox-seed-${state.seed}.json`, blob);
    return true;
  }
  try {
    const blob = await serializeCubecraft(res.data);
    downloadBlob(`freesandbox-seed-${state.seed}.freesandbox`, blob);
    return true;
  } catch {
    const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
    downloadBlob(`freesandbox-seed-${state.seed}.json`, blob);
    return true;
  }
}

export async function importWorldState(file) {
  try {
    const name = (file.name || '').toLowerCase();
    let data = null;
    if (name.endsWith('.freesandbox') || file.type === 'application/octet-stream') {
      data = await parseCubecraft(await file.arrayBuffer());
    } else {
      data = normalizeSave(JSON.parse(await file.text()));
    }
    if (!data) return null;
    try { await idbSet(data); } catch {}
    saveLocal(data);
    invalidateLoadCache();
    return data;
  } catch {
    try {
      const data = normalizeSave(JSON.parse(await file.text()));
      if (!data) return null;
      try { await idbSet(data); } catch {}
      saveLocal(data);
      invalidateLoadCache();
      return data;
    } catch {
      return null;
    }
  }
}
