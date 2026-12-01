// Pure, deterministic underground generation. No THREE, no DOM, no caches that
// depend on call order: the same (x, y, z, seed, surfaceY) always produces the
// same answer in Node and in a browser worker.

export const WORLD_MIN_Y = -32;
export const WORLD_MAX_Y = 24;

export const UNDERGROUND_BANDS = Object.freeze([
  Object.freeze({ id: 'surface', minY: 0, maxY: 24 }),
  Object.freeze({ id: 'shallow', minY: -12, maxY: -1 }),
  Object.freeze({ id: 'deep', minY: -24, maxY: -13 }),
  Object.freeze({ id: 'core', minY: -32, maxY: -25 }),
]);

// Hash signatures follow the project convention used by world/ores.js and
// world/generate.js: seed first, then coordinates.
export function hash2(seed, x, z) {
  let h = (seed | 0) ^ Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function hash3(seed, x, y, z) {
  let h = (seed | 0) ^ Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 1442695041) ^ Math.imul(z | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function hash3s(seed, salt, x, y, z) {
  return hash3((seed | 0) ^ salt, x, y, z);
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

function valueNoise3(seed, x, y, z) {
  const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
  const x1 = x0 + 1, y1 = y0 + 1, z1 = z0 + 1;
  const sx = smoothstep(x - x0), sy = smoothstep(y - y0), sz = smoothstep(z - z0);
  const n000 = hash3(seed, x0, y0, z0), n100 = hash3(seed, x1, y0, z0);
  const n010 = hash3(seed, x0, y1, z0), n110 = hash3(seed, x1, y1, z0);
  const n001 = hash3(seed, x0, y0, z1), n101 = hash3(seed, x1, y0, z1);
  const n011 = hash3(seed, x0, y1, z1), n111 = hash3(seed, x1, y1, z1);
  const nx00 = n000 * (1 - sx) + n100 * sx;
  const nx10 = n010 * (1 - sx) + n110 * sx;
  const nx01 = n001 * (1 - sx) + n101 * sx;
  const nx11 = n011 * (1 - sx) + n111 * sx;
  const nxy0 = nx00 * (1 - sy) + nx10 * sy;
  const nxy1 = nx01 * (1 - sy) + nx11 * sy;
  return nxy0 * (1 - sz) + nxy1 * sz;
}

// Out-of-range y values clamp to the nearest band so callers always get a
// band id string. Non-finite input is the only case without a band.
export function bandForY(y) {
  if (!Number.isFinite(y)) return null;
  if (y >= 0) return 'surface';
  if (y >= -12) return 'shallow';
  if (y >= -24) return 'deep';
  return 'core';
}

// Rarity grows with depth: coal is common near the surface, diamond is only
// ever generated in the core band (y <= -25).
export function oreAtDepth(x, y, z, seed) {
  if (!Number.isFinite(y) || y >= 0) return null;
  const roll = hash3s(seed, 0xA11E, x, y, z);
  const vein = hash3s(seed, 0xA11F, Math.floor(x / 3), Math.floor(y / 3), Math.floor(z / 3));
  // Core: diamonds rare but present, gold/iron pockets.
  if (y <= -25) {
    if (roll < 0.0035) return 'diamond_ore';
    if (roll < 0.010) return 'gold_ore';
    if (roll < 0.018) return 'iron_ore';
    if (roll < 0.024) return 'coal_ore';
    if (vein < 0.015 && roll < 0.06) return 'diamond_ore';
    return null;
  }
  // Deep: gold and iron more common.
  if (y <= -16) {
    if (roll < 0.008) return 'gold_ore';
    if (roll < 0.026) return 'iron_ore';
    if (roll < 0.048) return 'coal_ore';
    if (vein < 0.02 && roll < 0.07) return 'iron_ore';
    return null;
  }
  // Shallow-deep transition.
  if (y <= -6) {
    if (roll < 0.004) return 'gold_ore';
    if (roll < 0.034) return 'iron_ore';
    if (roll < 0.075) return 'coal_ore';
    return null;
  }
  // Near surface underground: coal dominant.
  if (roll < 0.012) return 'iron_ore';
  return roll < 0.095 ? 'coal_ore' : null;
}

const ENTRANCE_CELL = 24;
const MIN_ENTRANCE_DEPTH = 12;

// One cell grid of 24x24 blocks. Even/even cells always hold a shaft, which
// guarantees a reachable entrance inside any 96x96 scan; other cells are a
// sparse random addition and may be a cave mouth instead.
function entranceInCell(x, z, seed) {
  const cellX = Math.floor(x / ENTRANCE_CELL);
  const cellZ = Math.floor(z / ENTRANCE_CELL);
  const guaranteed = (cellX & 1) === 0 && (cellZ & 1) === 0;
  const roll = hash2((seed | 0) ^ 0xE17A, cellX, cellZ);
  if (!guaranteed && roll >= 0.10) return null;
  // Keep a radius-1 cave mouth inside its own cell: offsets are 3..20.
  const ox = 3 + Math.floor(hash2((seed | 0) ^ 0xE17B, cellX, cellZ) * 18);
  const oz = 3 + Math.floor(hash2((seed | 0) ^ 0xE17C, cellX, cellZ) * 18);
  const type = guaranteed || hash2((seed | 0) ^ 0xE17D, cellX, cellZ) < 0.65 ? 'shaft' : 'cave';
  const depth = MIN_ENTRANCE_DEPTH + Math.floor(hash2((seed | 0) ^ 0xE17E, cellX, cellZ) * 7);
  return {
    x: cellX * ENTRANCE_CELL + ox,
    z: cellZ * ENTRANCE_CELL + oz,
    y: null, // surface height is supplied by the caller
    type,
    depth,
  };
}

// Public query: only the exact entrance block answers, every other coordinate
// is null. `y` stays null because entranceAt has no surface height argument.
export function entranceAt(x, z, seed) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  const e = entranceInCell(x, z, seed);
  return e && e.x === x && e.z === z ? e : null;
}

function entranceBottom(e, seed, minY) {
  const extra = Math.floor(hash2((seed | 0) ^ 0x5211, e.x, e.z) * 6); // 0..5
  return Math.max(minY + 1, -MIN_ENTRANCE_DEPTH - extra);
}

function entranceTop(surfaceY, height) {
  const s = Number.isFinite(surfaceY) ? Math.floor(surfaceY) : height - 1;
  return Math.min(s, height - 1);
}

function inEntranceColumn(e, x, y, z, seed, surfaceY, height, minY) {
  const radius = e.type === 'cave' ? 1 : 0;
  if (Math.abs(x - e.x) > radius || Math.abs(z - e.z) > radius) return false;
  return y >= entranceBottom(e, seed, minY) && y <= entranceTop(surfaceY, height);
}

export function isUndergroundCaveAt(x, y, z, seed, surfaceY, height = WORLD_MAX_Y, minY = WORLD_MIN_Y) {
  if (!Number.isFinite(y) || y < minY || y >= height || y >= 0 || y > -2) return false;
  // A cave mouth must not be undercut by unrelated random caves right below
  // the surface; a shaft is intentional, so noise is allowed around it.
  const e = entranceInCell(x, z, seed);
  if (e && e.type !== 'shaft' && Number.isFinite(surfaceY)) {
    const dx = x - e.x, dz = z - e.z;
    const top = Math.min(Math.floor(surfaceY), 0) - 1;
    if (dx * dx + dz * dz <= 4 && y >= top - 2) return false;
  }
  const band = bandForY(y);
  const scale = band === 'shallow' ? 10 : band === 'deep' ? 16 : 22;
  const a = valueNoise3((seed | 0) ^ 0xC0A1, x / scale, y / (scale * 0.65), z / scale);
  const b = valueNoise3((seed | 0) ^ 0xC0A2, x / (scale * 0.5), y / (scale * 0.35), z / (scale * 0.5));
  const threshold = band === 'shallow' ? 0.78 : band === 'deep' ? 0.71 : 0.66;
  return a * 0.68 + b * 0.32 > threshold;
}

function isRuinedCorridorAt(x, y, z, seed) {
  if (y < -22 || y > -13) return false;
  const cell = 16;
  const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
  const lx = ((x % cell) + cell) % cell, lz = ((z % cell) + cell) % cell;
  const pick = hash2((seed | 0) ^ 0xC017, cx, cz);
  let inPlan = false;
  if (pick < 0.12) inPlan = lx >= 6 && lx <= 9;
  else if (pick < 0.24) inPlan = lz >= 6 && lz <= 9;
  if (!inPlan) return false;
  return hash3s(seed, 0xC018, cx, y, cz) > 0.15;
}

function isLavaPocketAt(x, y, z, seed) {
  if (y > -25) return false;
  const cell = 6;
  const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
  if (hash3s(seed, 0x1A7A, cx, Math.floor(y / 4), cz) > 0.055) return false;
  return hash3s(seed, 0x1A7B, x, y, z) < 0.62;
}

function isWaterPocketAt(x, y, z, seed) {
  if (y > -6 || y < -24) return false;
  const cell = 7;
  const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
  const chance = y <= -12 ? 0.055 : 0.075;
  if (hash3s(seed, 0xA17A, cx, Math.floor(y / 4), cz) > chance) return false;
  return hash3s(seed, 0xA17B, x, y, z) < 0.60;
}

function isShaftWall(e, x, y, z, seed, surfaceY, height, minY) {
  if (e.type !== 'shaft') return false;
  const dx = Math.abs(x - e.x), dz = Math.abs(z - e.z);
  if (!((dx === 1 && dz === 0) || (dx === 0 && dz === 1))) return false;
  return y >= entranceBottom(e, seed, minY) && y <= entranceTop(surfaceY, height);
}

function hasCorridorNeighbor(x, y, z, seed) {
  return isRuinedCorridorAt(x - 1, y, z, seed)
    || isRuinedCorridorAt(x + 1, y, z, seed)
    || isRuinedCorridorAt(x, y, z - 1, seed)
    || isRuinedCorridorAt(x, y, z + 1, seed);
}

export function caveBiomeAt(x, y, z, seed) {
  if (!Number.isFinite(y) || y >= 0) return null;
  const band = bandForY(y);
  const n = hash3s(seed, 0xCAB1, Math.floor(x / 24), Math.floor(y / 16), Math.floor(z / 24));
  if (band === 'shallow') {
    if (n < 0.12) return 'gravel_caves';
    if (n > 0.86) return 'moss_caves';
    return 'stone_caves';
  }
  if (band === 'deep') {
    if (n < 0.10) return 'gravel_caves';
    if (n > 0.90) return 'crystal_caves';
    return 'deepstone_caves';
  }
  // core
  if (n > 0.90) return 'crystal_caves';
  if (n < 0.08) return 'gravel_caves';
  if (y <= -28) return 'magma_caves';
  return 'deepstone_caves';
}

// Deterministic biome pockets: single/multi-room crystal geodes, fungal rooms, magma chambers.
function cavePocketType(x, y, z, seed) {
  if (y >= -2 || y < -31) return null;
  const cell = 18;
  const cx = Math.floor(x / cell), cy = Math.floor(y / 10), cz = Math.floor(z / cell);
  const roll = hash3s(seed, 0xC0C4, cx, cy, cz);
  const biome = caveBiomeAt(cx * cell + 9, cy * 10 - 5, cz * cell + 9, seed);
  let chance = 0.07;
  if (biome === 'crystal_caves') chance = 0.16;
  else if (biome === 'moss_caves') chance = 0.14;
  else if (biome === 'magma_caves') chance = 0.12;
  if (roll > chance) return null;
  const baseX = cx * cell + 3 + Math.floor(hash3s(seed, 0xC0C5, cx, cy, cz) * (cell - 6));
  const baseY = cy * 10 - 8 + Math.floor(hash3s(seed, 0xC0C6, cx, cy, cz) * 6);
  const baseZ = cz * cell + 3 + Math.floor(hash3s(seed, 0xC0C7, cx, cy, cz) * (cell - 6));
  const baseR = 2.2 + hash3s(seed, 0xC0C8, cx, cy, cz) * 1.8;
  const rooms = [{ px: baseX, py: baseY, pz: baseZ, r: baseR }];
  const extra = 1 + (hash3s(seed, 0xC0CA, cx, cy, cz) > 0.55 ? 1 : 0); // 1-2 extra rooms
  for (let i = 0; i < extra; i++) {
    const ang = hash3s(seed, 0xC0CB + i * 11, cx, cy, cz) * Math.PI * 2;
    const dist = 1.8 + hash3s(seed, 0xC0CC + i * 11, cx, cy, cz) * 2.2;
    const rr = 1.8 + hash3s(seed, 0xC0CD + i * 11, cx, cy, cz) * 1.4;
    rooms.push({
      px: baseX + Math.round(Math.cos(ang) * dist),
      py: baseY + Math.round((hash3s(seed, 0xC0CE + i * 11, cx, cy, cz) - 0.5) * 2),
      pz: baseZ + Math.round(Math.sin(ang) * dist),
      r: rr,
    });
  }
  let best = null;
  for (const room of rooms) {
    const dx = x - room.px, dy = (y - room.py) * 1.2, dz = z - room.pz;
    const d2 = dx*dx + dy*dy + dz*dz;
    if (d2 > room.r * room.r) continue;
    const edge = d2 > (room.r - 1.1) * (room.r - 1.1);
    const cand = { biome, edge, r: room.r, px: room.px, py: room.py, pz: room.pz };
    if (!best || (cand.edge === false && best.edge === true)) best = cand;
  }
  return best;
}

export function undergroundBlockAt(x, y, z, seed, surfaceY, height = WORLD_MAX_Y, minY = WORLD_MIN_Y) {
  if (!Number.isFinite(y) || y < minY || y >= height || y >= 0) return null;
  if (y === minY) return 'stone'; // bedrock-like floor, never carved
  const e = entranceInCell(x, z, seed);
  if (e && inEntranceColumn(e, x, y, z, seed, surfaceY, height, minY)) return null;
  const pocket = cavePocketType(x, y, z, seed);
  const carved = isUndergroundCaveAt(x, y, z, seed, surfaceY, height, minY) || !!pocket;
  if (carved) {
    // Underground lakes: water in shallow/deep, lava in core pockets.
    if (y <= -25 && (
      isLavaPocketAt(x, y, z, seed) || isLavaPocketAt(x - 1, y, z, seed) || isLavaPocketAt(x + 1, y, z, seed) ||
      isLavaPocketAt(x, y - 1, z, seed) || isLavaPocketAt(x, y + 1, z, seed) || isLavaPocketAt(x, y, z - 1, seed) || isLavaPocketAt(x, y, z + 1, seed)
    )) return 'lava';
    if (y >= -24 && y <= -6 && (
      isWaterPocketAt(x, y, z, seed) || isWaterPocketAt(x - 1, y, z, seed) || isWaterPocketAt(x + 1, y, z, seed) ||
      isWaterPocketAt(x, y - 1, z, seed) || isWaterPocketAt(x, y + 1, z, seed) || isWaterPocketAt(x, y, z - 1, seed) || isWaterPocketAt(x, y, z + 1, seed)
    )) return 'water';
    if (pocket) {
      const local = hash3s(seed, 0xC0C9, x, y, z);
      if (pocket.edge) {
        if (pocket.biome === 'crystal_caves') return local < 0.40 ? 'crystal' : (local < 0.56 ? 'glow_moss' : 'deepstone');
        if (pocket.biome === 'moss_caves') return local < 0.38 ? 'moss' : (local < 0.50 ? 'glow_moss' : 'stone');
        if (pocket.biome === 'magma_caves') return local < 0.28 ? 'lava' : (local < 0.50 ? 'gravel' : 'deepstone');
        return local < 0.34 ? 'gravel' : (bandForY(y) === 'shallow' ? 'stone' : 'deepstone');
      }
      // Pocket floor/ceiling decoration pass.
      const floorY = Math.floor(pocket.py - pocket.r / 1.2) + 1;
      const ceilY = Math.floor(pocket.py + pocket.r / 1.2) - 1;
      if (y === floorY) {
        if (pocket.biome === 'moss_caves' && local < 0.30) return local < 0.12 ? 'glow_moss' : (local < 0.24 ? 'mushroom' : 'moss');
        if (pocket.biome === 'crystal_caves' && local < 0.24) return local < 0.10 ? 'crystal' : 'glow_moss';
        if (pocket.biome === 'magma_caves' && local < 0.14) return local < 0.05 ? 'lava' : 'gravel';
        if (pocket.biome === 'gravel_caves' && local < 0.16) return 'gravel';
      }
      if (y === ceilY) {
        if (pocket.biome === 'crystal_caves' && local < 0.18) return local < 0.08 ? 'crystal' : 'glow_moss';
        if (pocket.biome === 'moss_caves' && local < 0.12) return 'glow_moss';
        if (pocket.biome === 'magma_caves' && local < 0.08) return 'gravel';
      }
      if (pocket.biome === 'moss_caves' && y <= pocket.py - Math.floor(pocket.r * 0.4) && local < 0.20) return 'water';
      return null;
    }
    return null;
  }

  const band = bandForY(y);
  const corridor = isRuinedCorridorAt(x, y, z, seed);
  let block = corridor ? 'stone_bricks' : (band === 'shallow' ? 'stone' : 'deepstone');
  // Lava pockets are fluid pools, not isolated single-block holes. Absorb the
  // six neighbours too so a solid voxel never floats inside a pool.
  if (band === 'core' && !corridor && (
    isLavaPocketAt(x, y, z, seed)
    || isLavaPocketAt(x - 1, y, z, seed)
    || isLavaPocketAt(x + 1, y, z, seed)
    || isLavaPocketAt(x, y - 1, z, seed)
    || isLavaPocketAt(x, y + 1, z, seed)
    || isLavaPocketAt(x, y, z - 1, seed)
    || isLavaPocketAt(x, y, z + 1, seed)
  )) block = 'lava';

  const ore = oreAtDepth(x, y, z, seed);
  if (ore && block !== 'lava') block = ore;

  // Cave biome flavor for natural stone/deepstone (no ores/corridors/fluids).
  if (!ore && !corridor && block !== 'lava') {
    const cb = caveBiomeAt(x, y, z, seed);
    const local = hash3s(seed, 0xCAB2, x, y, z);
    if (cb === 'gravel_caves') block = local < 0.32 ? 'gravel' : block;
    else if (cb === 'moss_caves') block = local < 0.28 ? 'moss' : (local < 0.34 ? 'glow_moss' : block);
    else if (cb === 'crystal_caves') block = local < 0.20 ? 'crystal' : (local < 0.30 ? 'glow_moss' : block);
    else if (cb === 'magma_caves') block = local < 0.08 ? 'gravel' : block;
  }

  if (e && block !== 'lava' && !corridor
    && isShaftWall(e, x, y, z, seed, surfaceY, height, minY)
    && hash3s(seed, 0xDADD, x, y, z) < 0.45) return 'ladder';
  if (!corridor && block !== 'lava' && band !== 'shallow'
    && hasCorridorNeighbor(x, y, z, seed)
    && hash3s(seed, 0x7012, x, y, z) < 0.08) return 'torch';
  return block;
}

// Section indices are relative to minY: floor((y - minY) / sectionHeight).
// Default -32..24 with height 8 yields sections 0..6.
export function undergroundSectionRange(minY = WORLD_MIN_Y, maxY = WORLD_MAX_Y, sectionHeight = 8) {
  if (!Number.isFinite(minY) || !Number.isFinite(maxY) || !Number.isFinite(sectionHeight)) return [];
  if (sectionHeight <= 0 || maxY <= minY) return [];
  const count = Math.ceil((maxY - minY) / sectionHeight);
  const out = [];
  for (let i = 0; i < count; i++) out.push(i);
  return out;
}

export function isReachableEntrance(x, z, seed, surfaceY) {
  const e = entranceAt(x, z, seed);
  if (!e || !Number.isFinite(surfaceY)) return false;
  const target = Math.max(WORLD_MIN_Y + 1, -MIN_ENTRANCE_DEPTH);
  const start = Math.floor(surfaceY) + 1;
  if (start < target) return false;
  for (let y = start; y >= target; y--) {
    const block = undergroundBlockAt(x, y, z, seed, surfaceY);
    if (block !== null && block !== 'ladder' && block !== 'torch') return false;
  }
  return true;
}
