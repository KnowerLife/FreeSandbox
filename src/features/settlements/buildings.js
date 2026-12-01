/**
 * Pure building-block helpers for settlement generation.
 *
 * Every helper answers a single question: given a position relative to the
 * structure and a height relative to that column's terrain surface, which
 * block id should be placed there?  No THREE, no DOM, no randomness and no
 * access to world state.  Every returned block is vertically supported by the
 * block (or the terrain foundation) directly below it in the same column, so
 * callers can layer these helpers over terrain without creating floating
 * blocks.
 */
import { BLOCK_BY_ID } from '../../core/constants.js';

// `torch` arrives with the wider block set; fall back to the existing glass
// cutout until it is present so generated lamps always use a known id.
const LAMP_LIGHT = BLOCK_BY_ID && BLOCK_BY_ID.torch ? 'torch' : 'glass';

export const DEFAULT_MATERIALS = Object.freeze({
  foundation: 'cobble',
  floor: 'planks',
  wall: 'planks',
  window: 'glass',
  roof: 'thatch',
  door: 'wood',
  trim: 'wood',
});

function matsWith(mats) {
  return { ...DEFAULT_MATERIALS, ...(mats || {}) };
}

/**
 * Compact town house.  `lx`/`lz` are integer offsets from the lot centre and
 * `ly` is the height above this column's terrain surface.  Levels 1..3 grow
 * the footprint and the wall height; the interior is compact-filled so the
 * roof always has a foundation-to-top support chain in its own column.
 */
export function houseBlock(lx, lz, ly, level = 1, mats) {
  if (!Number.isInteger(lx) || !Number.isInteger(lz) || !Number.isInteger(ly)) return null;
  if (ly < 0) return null;
  const lv = Math.max(1, Math.min(3, level | 0));
  const m = matsWith(mats);
  const halfW = lv === 1 ? 2 : lv === 2 ? 3 : 4;
  const halfD = lv === 1 ? 2 : lv === 2 ? 3 : 3;
  if (Math.abs(lx) > halfW || Math.abs(lz) > halfD) return null;

  if (ly === 0) return m.foundation;

  const edge = Math.abs(lx) === halfW || Math.abs(lz) === halfD;
  const corner = Math.abs(lx) === halfW && Math.abs(lz) === halfD;
  const door = lx === 0 && lz === -halfD;
  const wallH = lv === 1 ? 2 : lv === 2 ? 3 : 4;
  const roofY = wallH + 1;

  if (ly <= wallH) {
    if (!edge) return m.floor;
    if (door && ly === 1) return m.door;
    if (ly === 2 && !corner && (lx === 0 || lz === 0)) return m.window;
    return m.wall;
  }
  if (ly === roofY) return m.roof;
  // A short ridge caps the roof; every ridge cell sits on the roof layer.
  if (ly === roofY + 1 && Math.abs(lx) <= 1 && Math.abs(lz) <= halfD - 1) return m.roof;
  return null;
}

/** 3x3 stone well: paved base, water in the middle, four wooden posts. */
export function wellBlock(lx, lz, ly, mats) {
  if (!Number.isInteger(lx) || !Number.isInteger(lz) || !Number.isInteger(ly)) return null;
  if (Math.abs(lx) > 1 || Math.abs(lz) > 1 || ly < 0) return null;
  const m = matsWith(mats);
  if (ly === 0) return m.foundation;
  if (ly === 1) {
    if (lx === 0 && lz === 0) return 'water';
    if (Math.abs(lx) === 1 && Math.abs(lz) === 1) return m.trim;
    return m.foundation;
  }
  if ((ly === 2 || ly === 3) && Math.abs(lx) === 1 && Math.abs(lz) === 1) return m.trim;
  return null;
}

/** Cobble strips at cell-local coordinates, placed on the terrain surface. */
export function roadBlock(lx, lz, ly, roadX = [], roadZ = []) {
  if (!Number.isInteger(lx) || !Number.isInteger(lz) || !Number.isInteger(ly)) return null;
  if (ly !== 0) return null;
  for (const rx of roadX) if (Math.abs(lx - rx) <= 1) return 'cobble';
  for (const rz of roadZ) if (Math.abs(lz - rz) <= 1) return 'cobble';
  return null;
}

/** Single-column lamp: cobble foot, wooden post, light on top. */
export function lampBlock(lx, lz, ly, mats) {
  if (lx !== 0 || lz !== 0 || !Number.isInteger(ly) || ly < 0) return null;
  const m = matsWith(mats);
  if (ly === 0) return m.foundation;
  if (ly >= 1 && ly <= 3) return m.trim;
  if (ly === 4) return LAMP_LIGHT;
  return null;
}

/**
 * Town/city market square with a cobbled floor and four small stalls.  `lx`
 * and `lz` are offsets from the settlement centre; radius 8 keeps the market
 * clear of the surrounding lots.
 */
export function marketBlock(lx, lz, ly, mats) {
  if (!Number.isInteger(lx) || !Number.isInteger(lz) || !Number.isInteger(ly)) return null;
  if (lx * lx + lz * lz > 64 || ly < 0) return null;
  const m = matsWith(mats);
  if (ly === 0) return 'cobble';
  if (ly === 1) {
    if (Math.abs(lx) === 4 && Math.abs(lz) <= 5) return m.floor;
    if (Math.abs(lz) === 4 && Math.abs(lx) <= 5) return m.wall;
    if (Math.abs(lx) === 6 && Math.abs(lz) === 6) return m.trim;
    return null;
  }
  if (ly === 2) {
    if (Math.abs(lx) === 4 && Math.abs(lz) <= 5) return m.roof;
    if (Math.abs(lx) === 6 && Math.abs(lz) === 6) return m.trim;
  }
  return null;
}
