/**
 * Settlement layout: a pure, deterministic query layered over terrain.
 *
 * The world is divided into 64x64 settlement cells.  Each cell independently
 * decides whether it holds a settlement and, if so, its type (hamlet, village,
 * town or city), districts, roads, lots and civic features.  Nothing here
 * imports THREE, touches the DOM, or reads mutable world state.  All random
 * choices come from Math.imul hashes of (seed, cellX, cellZ, salt), so workers
 * and the main thread always agree without any shared RNG or cache tags.
 *
 * `settlementBlockAt` is the terrain-facing query: the caller supplies a
 * function that returns the integer surface y for a world column, and the
 * query returns only settlement blocks above (or replacing) that surface.
 * Every returned block has a foundation-to-top support chain in its own
 * column, and nothing is emitted above y = 24.
 */
import {
  houseBlock,
  wellBlock,
  roadBlock,
  lampBlock,
  marketBlock,
} from './buildings.js';

export const SETTLEMENT_CELL = 64;
export const SETTLEMENT_TYPES = ['hamlet', 'village', 'town', 'city'];

const HALF_CELL = SETTLEMENT_CELL / 2;
const MAX_Y = 24;
const MIN_LAND_Y = 4;
const TAU = Math.PI * 2;

const S_TYPE = 0x51_4d_54;
const S_CENTER_X = 0x51_4d_58;
const S_CENTER_Z = 0x51_4d_5a;
const S_DISTRICT = 0x51_44_49;
const S_LOT = 0x51_4c_4f;
const S_LOT_TRY_X = 0x51_54_58;
const S_LOT_TRY_Z = 0x51_54_5a;
const S_LOT_ANGLE = 0x51_41_4e;
const S_LOT_KIND = 0x51_4b_49;

const ROAD_LINES = Object.freeze({
  hamlet: { x: [9], z: [52] },
  village: { x: [8, 56], z: [10] },
  town: { x: [6, 24, 40, 58], z: [6, 40, 58] },
  city: { x: [4, 18, 46, 60], z: [4, 18, 46, 60] },
});

const LOT_TARGETS = Object.freeze({ hamlet: 3, village: 6, town: 10, city: 15 });
const DISTRICT_ROLES = Object.freeze(['residential', 'craft', 'civic', 'market', 'outskirts']);

/** Deterministic float in [0,1) from a seed, two integers and a salt. */
function hash01(seed, x, z, salt = 0) {
  let h = (seed | 0) ^ (salt | 0);
  h = Math.imul(h ^ Math.imul(x | 0, 374761393), 668265263);
  h = Math.imul(h ^ Math.imul(z | 0, 2246822519), 3266489917);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function typeFromRoll(roll) {
  if (roll < 0.25) return 'hamlet';
  if (roll < 0.5) return 'village';
  if (roll < 0.75) return 'town';
  return 'city';
}

function radiusFor(type) {
  return type === 'city' ? 30 : type === 'town' ? 25 : type === 'village' ? 20 : 14;
}

function centerSquareRadius(type) {
  return type === 'city' || type === 'town' ? 8 : 2;
}

function makeDistricts(seed, cx, cz, type, centerX, centerZ, radius) {
  const count = type === 'city' ? 2 + Math.floor(hash01(seed, cx, cz, S_DISTRICT) * 3)
    : type === 'town' ? 1 + Math.floor(hash01(seed, cx, cz, S_DISTRICT + 1) * 2)
      : 1;
  const districts = [];
  const originX = cx * SETTLEMENT_CELL;
  const originZ = cz * SETTLEMENT_CELL;
  for (let i = 0; i < count; i++) {
    const angle = hash01(seed, cx + i * 17, cz - i * 11, S_DISTRICT + 2) * TAU;
    const dist = radius * (0.28 + 0.38 * hash01(seed, cx - i * 7, cz + i * 13, S_DISTRICT + 3));
    const x = clamp(Math.round(centerX + Math.cos(angle) * dist), originX + 10, originX + SETTLEMENT_CELL - 10);
    const z = clamp(Math.round(centerZ + Math.sin(angle) * dist), originZ + 10, originZ + SETTLEMENT_CELL - 10);
    const r = 6 + Math.floor(hash01(seed, cx + i * 5, cz + i * 3, S_DISTRICT + 4) * 5);
    const role = DISTRICT_ROLES[(i + Math.floor(hash01(seed, cx, cz, S_DISTRICT + 5 + i) * DISTRICT_ROLES.length)) % DISTRICT_ROLES.length];
    districts.push({ id: `d${i}`, x, z, r, role });
  }
  return districts;
}

function lotFits(lot, accepted, roadX, roadZ, centerLx, centerLz, clearance) {
  const hw = Math.floor(lot.w / 2);
  const hd = Math.floor(lot.d / 2);
  if (lot.x - hw < 3 || lot.x + hw > 60 || lot.z - hd < 3 || lot.z + hd > 60) return false;

  // Roads are 3-block-wide strips; keep the whole lot two blocks clear of them.
  for (const rx of roadX) if (lot.x + hw + 2 >= rx && lot.x - hw - 2 <= rx) return false;
  for (const rz of roadZ) if (lot.z + hd + 2 >= rz && lot.z - hd - 2 <= rz) return false;

  const gapX = Math.max(0, Math.abs(lot.x - centerLx) - hw);
  const gapZ = Math.max(0, Math.abs(lot.z - centerLz) - hd);
  if (gapX * gapX + gapZ * gapZ < clearance * clearance) return false;

  for (const other of accepted) {
    const ohw = Math.floor(other.w / 2);
    const ohd = Math.floor(other.d / 2);
    if (Math.abs(lot.x - other.x) < hw + ohw + 2 && Math.abs(lot.z - other.z) < hd + ohd + 2) return false;
  }
  return true;
}

function makeLots(seed, cx, cz, type, districts, roadX, roadZ, centerLx, centerLz) {
  const lots = [];
  const target = LOT_TARGETS[type];
  const clearance = centerSquareRadius(type) + 2;
  for (let i = 0; i < target; i++) {
    const district = districts[i % districts.length];
    const kindRoll = hash01(seed, cx + i, cz - i, S_LOT_KIND);
    const kind = kindRoll < 0.16 ? 'farm' : kindRoll < 0.34 ? 'shop' : 'house';
    const levelRoll = hash01(seed, cx - i, cz + i, S_LOT);
    const level = type === 'hamlet' ? 1
      : type === 'village' ? (levelRoll < 0.7 ? 1 : 2)
        : type === 'town' ? (levelRoll < 0.35 ? 2 : 3)
          : (levelRoll < 0.25 ? 1 : levelRoll < 0.8 ? 2 : 3);
    const w = level === 1 ? 5 : level === 2 ? 7 : 9;
    const d = level === 3 ? 7 : w;

    for (let attempt = 0; attempt < 32; attempt++) {
      const angle = (i * 0.73 + hash01(seed, i, attempt, S_LOT_ANGLE)) * TAU;
      const dist = 5 + hash01(seed, i, attempt, S_LOT_TRY_X) * Math.min(22, district.r + 12);
      const jitterX = Math.floor(hash01(seed, i, attempt, S_LOT_TRY_X + 1) * 5) - 2;
      const jitterZ = Math.floor(hash01(seed, i, attempt, S_LOT_TRY_Z + 1) * 5) - 2;
      const x = clamp(Math.round(district.x - cx * SETTLEMENT_CELL + Math.cos(angle) * dist) + jitterX, 5, 59);
      const z = clamp(Math.round(district.z - cz * SETTLEMENT_CELL + Math.sin(angle) * dist) + jitterZ, 5, 59);
      const lot = { x, z, w, d, level, kind };
      if (!lotFits(lot, lots, roadX, roadZ, centerLx, centerLz, clearance)) continue;
      lots.push(lot);
      break;
    }
  }
  return lots;
}

/**
 * Describe the settlement in cell (cx,cz), or return null.  `biome` may be
 * supplied by the caller; ocean cells are never settled.
 */
export function settlementAt(cx, cz, seed, biome = 'plains') {
  if (!Number.isInteger(cx) || !Number.isInteger(cz)) return null;
  if (biome === 'ocean') return null;
  const s = seed | 0;
  const type = typeFromRoll(hash01(s, cx, cz, S_TYPE));
  const originX = cx * SETTLEMENT_CELL;
  const originZ = cz * SETTLEMENT_CELL;
  const centerX = originX + HALF_CELL + Math.floor(hash01(s, cx, cz, S_CENTER_X) * 9) - 4;
  const centerZ = originZ + HALF_CELL + Math.floor(hash01(s, cx, cz, S_CENTER_Z) * 9) - 4;
  const radius = radiusFor(type);
  const districts = makeDistricts(s, cx, cz, type, centerX, centerZ, radius);
  const roadX = ROAD_LINES[type].x.slice();
  const roadZ = ROAD_LINES[type].z.slice();
  const centerLx = centerX - originX;
  const centerLz = centerZ - originZ;
  const lots = makeLots(s, cx, cz, type, districts, roadX, roadZ, centerLx, centerLz);
  return { cx, cz, type, centerX, centerZ, radius, districts, lots, roadX, roadZ };
}

export function settlementForWorldXZ(x, z, seed, biome = 'plains') {
  return settlementAt(Math.floor(x / SETTLEMENT_CELL), Math.floor(z / SETTLEMENT_CELL), seed, biome);
}

function inLot(lot, lx, lz) {
  return Math.abs(lx - lot.x) <= Math.floor(lot.w / 2) && Math.abs(lz - lot.z) <= Math.floor(lot.d / 2);
}

/** True when a world column is part of a settlement's roads, lots or civic square. */
export function isInsideSettlementFootprint(x, z, seed, biome = 'plains') {
  const cx = Math.floor(x / SETTLEMENT_CELL);
  const cz = Math.floor(z / SETTLEMENT_CELL);
  const s = settlementAt(cx, cz, seed, biome);
  if (!s) return false;
  const lx = x - cx * SETTLEMENT_CELL;
  const lz = z - cz * SETTLEMENT_CELL;
  for (const rx of s.roadX) if (Math.abs(lx - rx) <= 1) return true;
  for (const rz of s.roadZ) if (Math.abs(lz - rz) <= 1) return true;
  const dlx = lx - (s.centerX - cx * SETTLEMENT_CELL);
  const dlz = lz - (s.centerZ - cz * SETTLEMENT_CELL);
  const sq = centerSquareRadius(s.type) + 1;
  if (dlx * dlx + dlz * dlz <= sq * sq) return true;
  for (const lot of s.lots) if (inLot(lot, lx, lz)) return true;
  return false;
}

/** Normalise a terrain height callback that may return { h, biome } as well as a number. */
function surfaceYAt(terrainHeightFn, x, z) {
  const raw = terrainHeightFn(x, z);
  const y = raw && typeof raw === 'object' ? raw.h : raw;
  return Number.isFinite(y) ? Math.floor(y) : null;
}

function materialsFor(biome, lot) {
  const kind = lot ? lot.kind : 'house';
  const level = lot ? lot.level : 1;
  if (biome === 'desert' || biome === 'badlands' || biome === 'savanna') {
    return { foundation: 'cobble', floor: 'planks', wall: 'brick', window: 'glass', roof: 'thatch', door: 'wood', trim: 'wood' };
  }
  if (biome === 'jungle' || biome === 'rainforest' || biome === 'swamp' || biome === 'beach') {
    return { foundation: 'cobble', floor: 'planks', wall: 'wood', window: 'glass', roof: 'thatch', door: 'planks', trim: 'wood' };
  }
  if (biome === 'snow' || biome === 'taiga' || biome === 'tundra') {
    return { foundation: 'cobble', floor: 'planks', wall: 'stone', window: 'glass', roof: 'stone', door: 'wood', trim: 'wood' };
  }
  return {
    foundation: 'cobble',
    floor: 'planks',
    wall: kind === 'shop' || level === 3 ? 'brick' : 'planks',
    window: 'glass',
    roof: kind === 'farm' || level === 1 ? 'thatch' : 'brick',
    door: 'wood',
    trim: 'wood',
  };
}

function lampAnchors(settlement) {
  const originX = settlement.cx * SETTLEMENT_CELL;
  const originZ = settlement.cz * SETTLEMENT_CELL;
  const clx = settlement.centerX - originX;
  const clz = settlement.centerZ - originZ;
  const candidates = [
    { x: settlement.roadX[0], z: settlement.roadZ[0] },
    { x: settlement.roadX[settlement.roadX.length - 1], z: settlement.roadZ[settlement.roadZ.length - 1] },
    { x: settlement.roadX[0], z: clamp(clz + 16, 4, 60) },
    { x: clamp(clx + 16, 4, 60), z: settlement.roadZ[0] },
  ];
  const seen = new Set();
  const out = [];
  for (const p of candidates) {
    const id = `${p.x},${p.z}`;
    if (seen.has(id)) continue;
    seen.add(id);
    if (settlement.lots.some((lot) => inLot(lot, p.x, p.z))) continue;
    const dx = p.x - clx, dz = p.z - clz;
    if (dx * dx + dz * dz <= (centerSquareRadius(settlement.type) + 2) ** 2) continue;
    out.push(p);
  }
  return out;
}

// Bound private cache: settlementBlockAt is called once per column/y, and a
// per-worker memo avoids recomputing the same layout for every y slice.  The
// exported settlementAt remains uncached so callers can freely mutate its
// returned description.
const _blockLayoutCache = new Map();

function cachedSettlementAt(cx, cz, seed, biome) {
  const key = `${seed | 0}|${cx}|${cz}|${biome === 'ocean' ? 1 : 0}`;
  let value = _blockLayoutCache.get(key);
  if (value === undefined) {
    value = settlementAt(cx, cz, seed, biome);
    if (_blockLayoutCache.size > 4096) _blockLayoutCache.clear();
    _blockLayoutCache.set(key, value);
  }
  return value;
}

/**
 * Settlement block id at a world position, or null.  `terrainHeightFn(x,z)`
 * must return the integer surface y for a column; blocks are only emitted at
 * ly >= 0 (surface replacement or above) and never above y = 24.
 */
export function settlementBlockAt(x, y, z, seed, terrainHeightFn, biome = 'plains') {
  if (typeof terrainHeightFn !== 'function') return null;
  if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z)) return null;
  if (y < 0 || y > MAX_Y) return null;
  const cx = Math.floor(x / SETTLEMENT_CELL);
  const cz = Math.floor(z / SETTLEMENT_CELL);
  const settlement = cachedSettlementAt(cx, cz, seed, biome);
  if (!settlement || biome === 'ocean') return null;

  const surfaceY = surfaceYAt(terrainHeightFn, x, z);
  if (surfaceY === null || surfaceY < MIN_LAND_Y || surfaceY > MAX_Y) return null;
  if (y < surfaceY) return null;
  const ly = y - surfaceY;
  const lx = x - cx * SETTLEMENT_CELL;
  const lz = z - cz * SETTLEMENT_CELL;
  const mats = materialsFor(biome, null);

  const wellX = settlement.centerX - cx * SETTLEMENT_CELL;
  const wellZ = settlement.centerZ - cz * SETTLEMENT_CELL;
  if (Math.abs(lx - wellX) <= 1 && Math.abs(lz - wellZ) <= 1) {
    return wellBlock(lx - wellX, lz - wellZ, ly, mats);
  }

  for (const anchor of lampAnchors(settlement)) {
    if (lx === anchor.x && lz === anchor.z) return lampBlock(0, 0, ly, mats);
  }

  const sq = centerSquareRadius(settlement.type);
  const dx = lx - wellX, dz = lz - wellZ;
  if ((settlement.type === 'town' || settlement.type === 'city') && dx * dx + dz * dz <= sq * sq) {
    return marketBlock(dx, dz, ly, mats);
  }

  for (const lot of settlement.lots) {
    if (!inLot(lot, lx, lz)) continue;
    return houseBlock(lx - lot.x, lz - lot.z, ly, lot.level, materialsFor(biome, lot));
  }

  return roadBlock(lx, lz, ly, settlement.roadX, settlement.roadZ);
}

/** 0 = full geometry, 1 = silhouette only, 2 = skip the settlement entirely. */
export function settlementLODForDistance(distChunks) {
  const d = Number.isFinite(distChunks) ? Math.max(0, distChunks) : 0;
  if (d <= 2) return 0;
  if (d <= 4) return 1;
  return 2;
}
