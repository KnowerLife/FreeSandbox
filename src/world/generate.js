import { WORLD_SIZE, WORLD_HEIGHT, WORLD_MIN_Y, WORLD_MAX_Y, CHUNK_SIZE, key } from '../core/constants.js?v=148a';
import { biomeAt, surfaceForBiome, climateAt } from './biomes.js?v=148a';
import { oreAt } from './ores.js?v=148a';
import { extraStructureBlockAt, isInsideExtraStructureFootprint } from './structures.js?v=148a';
import { undergroundBlockAt, entranceAt } from '../features/underground/layers.js?v=148a';
import { settlementBlockAt, isInsideSettlementFootprint } from '../features/settlements/layout.js?v=148a';

function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(seed, x, z) {
  let h = seed ^ Math.imul(x, 374761393) ^ Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function hash3(seed, x, y, z) {
  let h = seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 1442695041) ^ Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(t) { return t * t * (3 - 2 * t); }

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

function caveNoise(seed, x, y, z) {
  // Two-layer "cheese + tunnels": broad caverns plus winding tunnels.
  const cheese = valueNoise3(seed ^ 0xC0A1, x / 18, y / 14, z / 18);
  const cheese2 = valueNoise3(seed ^ 0xC0A4, x / 10, y / 8, z / 10);
  const t1 = valueNoise3(seed ^ 0xC0A2, x / 11, y / 11, z / 11);
  const t2 = valueNoise3(seed ^ 0xC0A3, x / 11, y / 11, z / 11);
  // Tunnel when both noises close to 0.5; cavern when cheese is high.
  const tunnel = Math.abs(t1 - 0.5) + Math.abs(t2 - 0.5);
  const cavern = cheese * 0.7 + cheese2 * 0.3;
  return { tunnel, cavern };
}

export function isCaveAt(x, y, z, seed, surfaceY, height = WORLD_HEIGHT) {
  if (y < 2 || y >= height - 2) return false;
  if (y >= surfaceY - 4) return false; // never breach near surface
  if (surfaceY <= 3) return false; // skip ocean/water columns
  const depth = surfaceY - y;
  const { tunnel, cavern } = caveNoise(seed, x, y, z);
  // Tunnels open up below surface; caverns appear deeper.
  const tunnelThresh = 0.16 + Math.min(0.05, depth * 0.003);
  const cavernThresh = 0.76 - Math.min(0.08, Math.max(0, depth - 8) * 0.004);
  if (depth > 5 && tunnel < tunnelThresh) return true;
  if (depth > 10 && cavern > cavernThresh) return true;
  return false;
}

const _heightCache = new Map();
const _biomeCache = new Map();
const _climateCache = new Map();
function _hkey(seed,x,z){ return seed+','+x+','+z; }
function cachedTerrainHeight(x,z,seed,height=WORLD_HEIGHT){
  const k=_hkey(seed,x,z);
  if(_heightCache.has(k)) return _heightCache.get(k);
  const v=_terrainHeightRaw(x,z,seed,height);
  if(_heightCache.size>50000) _heightCache.clear();
  _heightCache.set(k,v);
  return v;
}
function cachedBiomeAt(x,z,seed){
  const k=_hkey(seed,x,z);
  if(_biomeCache.has(k)) return _biomeCache.get(k);
  const v=biomeAt(x,z,seed);
  if(_biomeCache.size>50000) _biomeCache.clear();
  _biomeCache.set(k,v);
  return v;
}
function climateAtCached(x,z,seed){
  const k=_hkey(seed,x,z);
  if(_climateCache.has(k)) return _climateCache.get(k);
  const v=climateAt(x,z,seed);
  if(_climateCache.size>50000) _climateCache.clear();
  _climateCache.set(k,v);
  return v;
}
function riverFactor(x,z,seed){
  // Ridge noise: values near 1 mean a river valley.
  const n1 = valueNoise(seed ^ 0x5143)(x / 85, z / 85);
  const n2 = valueNoise(seed ^ 0x5144)(x / 42, z / 42);
  const v = n1 * 0.7 + n2 * 0.3;
  return 1 - Math.abs(v - 0.5) * 2; // 0..1, 1 = center of valley
}

const _noise2Cache = new Map();
function valueNoise(seed) {
  if (_noise2Cache.has(seed)) return _noise2Cache.get(seed);
  const smooth = (t) => t * t * (3 - 2 * t);
  const fn = (x, z) => {
    const x0 = Math.floor(x), z0 = Math.floor(z), x1 = x0 + 1, z1 = z0 + 1;
    const sx = smooth(x - x0), sz = smooth(z - z0);
    const n00 = hash2(seed, x0, z0), n10 = hash2(seed, x1, z0), n01 = hash2(seed, x0, z1), n11 = hash2(seed, x1, z1);
    return (n00 * (1 - sx) + n10 * sx) * (1 - sz) + (n01 * (1 - sx) + n11 * sx) * sz;
  };
  _noise2Cache.set(seed, fn);
  return fn;
}

function _terrainHeightRaw(x, z, seed, height = WORLD_HEIGHT) {
  const noise = valueNoise(seed);
  const noise2 = valueNoise(seed ^ 0x77A1);
  const biome = cachedBiomeAt(x, z, seed);
  // Continuous climate for smooth biome borders.
  const climate = climateAtCached(x, z, seed);
  const continent = climate.continent; // 0..1
  const elev = climate.elev;
  const moist = climate.moist;

  const detail = noise(x / 20, z / 20) * 0.55 + noise(x / 8, z / 8) * 0.3 + noise(x / 3.5, z / 3.5) * 0.15;
  const macro = noise2(x / 64, z / 64) * 0.6 + noise2(x / 32, z / 32) * 0.4;

  // Base height from continentness: ocean -> land.
  let base = 1.5 + continent * 5.5;
  // Mountain influence from elevation and biome.
  const mountainMask = Math.max(0, elev - 0.62) / 0.38;
  const mountain = mountainMask * mountainMask * (8 + macro * 10);
  // Hills/flat variation by climate.
  const roughness = 0.6 + moist * 0.25 + elev * 0.45;
  let raw = base + detail * 6 * roughness + mountain;
  // Biome-specific nudges (small, so borders stay smooth)
  if (biome === 'ocean') raw = 1.2 + detail * 3.5;
  else if (biome === 'beach') raw = 2.6 + detail * 2.5;
  else if (biome === 'swamp') raw = 2.8 + detail * 3.2;
  else if (biome === 'plains') raw += 0.2;
  else if (biome === 'desert') raw += 0.1 + detail * 0.5;
  else if (biome === 'badlands') raw += 0.8 + mountainMask * 2.5;
  else if (biome === 'snow') raw += 0.6;
  else if (biome === 'mountains') raw += 2.0;

  // Lakes: shallow basins in wet/flat biomes
  if ((biome === 'swamp' || biome === 'plains' || biome === 'forest') && continent > 0.48 && continent < 0.75) {
    const lakeN = valueNoise(seed ^ 0x1A4E)(x / 52, z / 52);
    if (lakeN > 0.80) {
      const d = (lakeN - 0.80) / 0.20;
      raw = raw * (1 - d * 0.65) + 2.6 * d * 0.65;
    }
  }

  // Rivers: ridge noise valley carving on land.
  const r = riverFactor(x, z, seed);
  if (r > 0.82 && continent > 0.46 && biome !== 'ocean' && biome !== 'beach') {
    const carve = (r - 0.82) / 0.18; // 0..1
    const riverBed = 2.2 + detail * 0.8;
    raw = raw * (1 - carve) + riverBed * carve;
  }

  const h = Math.max(1, Math.min(height - 4, Math.floor(raw)));
  return { h, biome };
}


export function terrainHeight(x, z, seed, height = WORLD_HEIGHT) {
  return cachedTerrainHeight(x,z,seed,height);
}
export function blockTypeAt(x, y, z, seed, height = WORLD_HEIGHT, minY = WORLD_MIN_Y) {
  const { h, biome } = cachedTerrainHeight(x, z, seed, height);
  const surf = surfaceForBiome(biome);
  const seaLevel = 3;
  const floorY = Math.max(WORLD_MIN_Y, Number.isFinite(minY) ? minY | 0 : WORLD_MIN_Y);
  if (y < 0) {
    if (y < floorY || y >= height || y < WORLD_MIN_Y) return null;
    return undergroundBlockAt(x, y, z, seed, h, height, floorY);
  }
  // Settlements replace the surface block and add anchored structures above it.
  // They take priority over standalone structures, entrance shafts and trees so
  // a shaft never opens under a house and foliage never grows through a roof.
  // The query is cheap for non-settlement columns (one cached cell lookup).
  const settlement = settlementBlockAt(x, y, z, seed, (bx, bz) => cachedTerrainHeight(bx, bz, seed, height).h, biome);
  if (settlement) return settlement;

  const deepSkip = floorY > 0 && y < floorY - 2;
  // structures can override terrain or place above it
  if (!deepSkip) {
    const struct = structureBlockAt(x, y, z, seed, h, biome);
    if (struct) return struct;
    const extra = extraStructureBlockAt(x, y, z, seed, h, biome);
    if (extra) return extra;
  }
  // Entrance shafts start at the surface: open the top so a player can fall
  // or climb down without digging, but never undermine a generated building.
  if (y <= h && h >= 6 && entranceAt(x, z, seed)
    && !isInsideStructureFootprint(x, z, seed)
    && !isInsideExtraStructureFootprint(x, z, seed, biome)
    && !isInsideSettlementFootprint(x, z, seed, biome)) {
    return y >= 2 ? null : 'ladder';
  }
  if (y > h) {
    if (!deepSkip && (isInsideStructureFootprint(x, z, seed) || isInsideExtraStructureFootprint(x, z, seed, biome))) return y <= seaLevel ? 'water' : null;
    const above = aboveSurfaceBlock(x, y, z, seed, h, biome);
    if (above) return above;
    if (y <= seaLevel) return 'water';
    return null;
  }
  if (deepSkip) return y === 0 ? 'stone' : (y >= h - 1 ? (h <= seaLevel ? 'sand' : surf.top) : null);
  // Surface and sub-surface composition with biome/sub-biome variety.
  const depth = h - y; // 0 at surface
  const soilVar = hash2(seed ^ 0x51A1, x, z);
  const soilVar2 = hash2(seed ^ 0x51A2, x + z * 17, y);
  let type = surf.sub;

  if (y === h) {
    // Top block
    if (h <= seaLevel) type = (biome === 'ocean' || biome === 'beach') ? 'sand' : 'gravel';
    else if (biome === 'desert') type = 'sand';
    else if (biome === 'badlands') type = soilVar < 0.25 ? 'clay' : (soilVar < 0.35 ? 'gravel' : 'clay');
    else if (biome === 'beach') type = soilVar < 0.15 ? 'gravel' : 'sand';
    else if (biome === 'mountains') type = h > 12 ? (soilVar < 0.4 ? 'stone' : 'gravel') : (soilVar < 0.3 ? 'gravel' : surf.top);
    else if (biome === 'snow') type = h > 10 ? 'snow' : 'snow';
    else if (biome === 'tundra') type = soilVar < 0.35 ? 'permafrost' : 'snow';
    else if (biome === 'swamp') type = soilVar < 0.3 ? 'mud' : (soilVar < 0.45 ? 'moss' : 'grass');
    else if (biome === 'jungle' || biome === 'rainforest') type = soilVar < 0.2 ? 'moss' : 'grass';
    else if (biome === 'taiga') type = soilVar < 0.2 ? 'gravel' : 'grass';
    else type = surf.top;
  } else if (depth <= 3) {
    // Sub-surface
    if (biome === 'desert' || biome === 'beach') type = depth === 1 ? 'sand' : 'sandstone';
    else if (biome === 'badlands') type = soilVar2 < 0.5 ? 'clay' : 'sandstone';
    else if (biome === 'mountains') type = soilVar2 < 0.3 ? 'gravel' : 'stone';
    else if (biome === 'tundra' || biome === 'snow') type = depth === 1 ? (soilVar < 0.5 ? 'permafrost' : 'dirt') : 'permafrost';
    else if (biome === 'swamp') type = soilVar2 < 0.4 ? 'mud' : 'dirt';
    else if (biome === 'ocean') type = 'sand';
    else type = surf.sub;
  } else {
    type = surf.stone;
    // Stone variety by depth/biome
    if (biome === 'desert' || biome === 'badlands') {
      if (depth < 8) type = soilVar2 < 0.6 ? 'sandstone' : 'stone';
    } else if (biome === 'mountains') {
      type = soilVar2 < 0.15 ? 'gravel' : 'stone';
    } else if (biome === 'swamp' && depth < 6) {
      type = soilVar2 < 0.3 ? 'mud' : 'stone';
    }
  }

  if (h <= seaLevel && y >= h - 1 && biome !== 'ocean') type = 'sand';
  if (h <= seaLevel && y === h && biome === 'ocean') type = soilVar < 0.2 ? 'gravel' : 'sand';

  if (y < h - 2 && y > 1 && (type === 'stone' || type === 'deepstone' || type === 'sandstone' || type === 'gravel') && !deepSkip) {
    const ore = oreAt(x, y, z, seed, h);
    if (ore) return ore;
    if (isCaveAt(x, y, z, seed, h, height)) return null;
  }
  return type;
}


function aboveSurfaceBlock(x, y, z, seed, h, biome) {
  // Settlement cells are kept clear of natural clutter so foliage and rocks
  // never grow through generated roofs; the settlement query already placed
  // every anchored structure above the surface.
  if (isInsideSettlementFootprint(x, z, seed, biome)) return null;
  if (h <= 3) return null; // don't decorate water/shoreline

  // Trees / vegetation by biome
  const treeChance = ({
    forest: 24, plains: 110, snow: 130, taiga: 30, swamp: 64, jungle: 18, rainforest: 16, savanna: 140, tundra: 200, mountains: 0, desert: 0, badlands: 0, beach: 0, ocean: 0
  })[biome] || 0;
  if (treeChance) {
    for (let ox = -3; ox <= 3; ox++) for (let oz = -3; oz <= 3; oz++) {
      const bx = x - ox, bz = z - oz;
      const base = cachedTerrainHeight(bx, bz, seed).h;
      const bBiome = cachedBiomeAt(bx, bz, seed);
      const tc = ({ forest:24, plains:110, snow:130, taiga:30, swamp:64, jungle:18, rainforest:16, savanna:140, tundra:200 })[bBiome] || 0;
      if (!tc || base <= 3) continue;
      const r = hash2(seed ^ 0x71d, bx, bz);
      if (r >= 1 / tc) continue;
      const trunkBase = 3 + Math.floor(hash2(seed ^ 0x72d, bx, bz) * 3);
      const tall = (bBiome === 'jungle' || bBiome === 'rainforest') ? 2 : 0;
      const trunk = trunkBase + tall;
      const pine = bBiome === 'taiga' || bBiome === 'snow' || bBiome === 'tundra';
      const leafId = pine ? 'pine_leaves' : 'leaves';

      if (ox === 0 && oz === 0 && y > base && y <= base + trunk) return 'wood';

      const leafBase = base + trunk;
      const dy = y - leafBase;
      if (pine) {
        // Conical pine: narrower at top
        if (dy >= -2 && dy <= 2) {
          const radius = dy >= 1 ? 1 : (dy === 0 ? 2 : 2);
          const dist = Math.max(Math.abs(ox), Math.abs(oz));
          const manh = Math.abs(ox) + Math.abs(oz);
          if (dist <= radius && manh <= radius + 1 && !(ox === 0 && oz === 0 && dy <= 0)) {
            if (bBiome === 'snow' || bBiome === 'tundra') return dy > 1 ? 'snow' : leafId;
            return leafId;
          }
        }
        if (ox === 0 && oz === 0 && y === leafBase + 2) return (bBiome === 'snow' || bBiome === 'tundra') ? 'snow' : leafId;
      } else {
        if (dy >= -2 && dy <= 2) {
          const dist = Math.abs(ox) + Math.abs(oz);
          const radius = (bBiome === 'jungle' || bBiome === 'rainforest') ? 4 : 3;
          if (dist <= radius && !(ox === 0 && oz === 0 && dy <= 0)) {
            if (bBiome === 'swamp' && dy === 2 && dist > 1) continue;
            return leafId;
          }
        }
        if (ox === 0 && oz === 0 && y === leafBase + 2) return leafId;
      }
    }
  }

  // Desert/badlands cacti
  if (biome === 'desert' || biome === 'badlands') {
    if (((Math.imul(x, 73856093) ^ Math.imul(z, 19349663) ^ (seed ^ 0xCA1)) >>> 0) % 140 === 0) {
      const ch = 2 + (((Math.imul(x, 19349663) ^ Math.imul(z, 83492791) ^ seed) >>> 0) % 2);
      if (y > h && y <= h + ch) return 'cactus';
    }
    // dead bush approximation as wood stump
    if (((Math.imul(x, 73856093) ^ Math.imul(z, 19349663) ^ (seed ^ 0x0EAD)) >>> 0) % 260 === 0) {
      if (y === h + 1) return 'wood';
    }
  }

  // Bushes / ground cover
  if (y === h + 1 && h > 3) {
    const gr = hash2(seed ^ 0xB051, x, z);
    if ((biome === 'swamp' || biome === 'jungle' || biome === 'rainforest') && gr < 0.015) return 'mushroom';
    if ((biome === 'forest' || biome === 'plains' || biome === 'jungle' || biome === 'rainforest') && gr < 0.035) return 'leaves';
    if ((biome === 'taiga' || biome === 'snow') && gr < 0.018) return 'pine_leaves';
    if (biome === 'swamp' && gr < 0.055) return gr < 0.035 ? 'moss' : 'leaves';
    if (biome === 'savanna' && gr < 0.015) return 'leaves';
  }

  // Small rocks / surface features
  if (y === h + 1) {
    const rr = ((Math.imul(x, 73856093) ^ Math.imul(z, 19349663) ^ seed) >>> 0);
    if (biome === 'mountains' && rr % 40 === 0) return rr % 80 === 0 ? 'gravel' : (rr % 3 === 0 ? 'cobble' : 'stone');
    if ((biome === 'tundra' || biome === 'snow') && rr % 180 === 0) return 'permafrost';
    if (biome === 'beach' && rr % 220 === 0) return 'gravel';
    if (biome !== 'desert' && biome !== 'swamp' && biome !== 'ocean' && biome !== 'mountains' && rr % 260 === 0) return 'stone';
  }
  // Mountain rock spires
  if (biome === 'mountains' && y > h && y <= h + 4) {
    const sr = ((Math.imul(x, 1597334677) ^ Math.imul(z, 3812015801) ^ seed ^ 0x50C) >>> 0);
    if (sr % 700 === 0) {
      if (y <= h + (2 + (sr % 3))) return 'stone';
    }
  }

  return null;
}


function isInsideStructureFootprint(x, z, seed) {
  const cell = 32;
  const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
  const r = hash2(seed ^ 0x5001, cx, cz);
  if (r > 0.5) return false;
  const ox = Math.floor(hash2(seed ^ 0x5002, cx, cz) * (cell - 14)) + 5;
  const oz = Math.floor(hash2(seed ^ 0x5003, cx, cz) * (cell - 14)) + 5;
  const sx = cx * cell + ox, sz = cz * cell + oz;
  const base = cachedTerrainHeight(sx, sz, seed).h;
  if (base <= 3) return false;
  const kind = pickStructureKind(cx, cz, seed, biomeAt(sx, sz, seed));
  const lx = x - sx, lz = z - sz;
  const fp = structureFootprint(kind);
  return lx >= fp.x0 && lx <= fp.x1 && lz >= fp.z0 && lz <= fp.z1;
}

function pickStructureKind(cx, cz, seed, biome) {
  const roll = hash2(seed ^ 0x5004, cx, cz);
  const pool = {
    plains: ['cottage','farmhouse','well','barn'],
    forest: ['cabin','cottage','well','lodge'],
    taiga: ['cabin','lodge','well'],
    snow: ['chalet','cabin','well'],
    tundra: ['chalet','cabin'],
    desert: ['adobe','adobe','well'],
    savanna: ['adobe','hut','well'],
    jungle: ['stilt_hut','hut','well'],
    rainforest: ['stilt_hut','hut'],
    swamp: ['stilt_hut','hut','well'],
    mountains: ['chalet','stone_house','well'],
    badlands: ['adobe','stone_house'],
    beach: ['hut','cottage','well'],
    ocean: ['hut'],
  }[biome] || ['cottage','hut','well'];
  return pool[Math.floor(roll * pool.length) % pool.length];
}

function structureFootprint(kind) {
  if (kind === 'farmhouse' || kind === 'barn') return { x0:-4, x1:4, z0:-5, z1:5 };
  if (kind === 'lodge') return { x0:-3, x1:4, z0:-4, z1:4 };
  if (kind === 'stilt_hut') return { x0:-3, x1:3, z0:-3, z1:4 };
  if (kind === 'well') return { x0:-2, x1:2, z0:-2, z1:2 };
  return { x0:-3, x1:3, z0:-4, z1:4 };
}

function structureMats(biome) {
  const common = { window:'glass', door:null };
  if (biome === 'desert' || biome === 'badlands' || biome === 'savanna') return { ...common, wall:'clay', roof:'thatch', floor:'sand', foundation:'cobble', trim:'wood' };
  if (biome === 'snow' || biome === 'tundra' || biome === 'taiga') return { ...common, wall:'wood', roof:'planks', floor:'planks', foundation:'cobble', trim:'stone' };
  if (biome === 'mountains') return { ...common, wall:'cobble', roof:'planks', floor:'planks', foundation:'stone', trim:'wood' };
  if (biome === 'jungle' || biome === 'rainforest' || biome === 'swamp' || biome === 'beach') return { ...common, wall:'wood', roof:'thatch', floor:'planks', foundation:'wood', trim:'wood' };
  return { ...common, wall:'wood', roof:'planks', floor:'planks', foundation:'cobble', trim:'wood' };
}

function structureBlockAt(x, y, z, seed, localH, biome) {
  const cell = 32;
  const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
  const r = hash2(seed ^ 0x5001, cx, cz);
  if (r > 0.5) return null;
  const ox = Math.floor(hash2(seed ^ 0x5002, cx, cz) * (cell - 14)) + 5;
  const oz = Math.floor(hash2(seed ^ 0x5003, cx, cz) * (cell - 14)) + 5;
  const sx = cx * cell + ox, sz = cz * cell + oz;
  const base = cachedTerrainHeight(sx, sz, seed).h;
  const bBiome = cachedBiomeAt(sx, sz, seed);
  if (base <= 3) return null;
  const kind = pickStructureKind(cx, cz, seed, bBiome);
  const mats = structureMats(bBiome);
  const lx = x - sx, lz = z - sz, ly = y - base;
  if (ly < -1) return null;

  const wallBlock = (lx,lz,ly,wallH, doorZ, w, d, extraWindows=[]) => {
    const inside = lx >= -w+1 && lx <= w-1 && lz >= -d+1 && lz <= d-1;
    const wall = lx >= -w && lx <= w && lz >= -d && lz <= d && !inside;
    const door = lx === 0 && lz === doorZ && (ly === 1 || ly === 2);
    const win = ly === 2 && (
      (lz === doorZ && (lx === -1 || lx === 1)) ||
      (lz === d && (lx === -1 || lx === 1)) ||
      (lx === -w && (lz === 0)) ||
      (lx === w && (lz === 0)) ||
      extraWindows.some(([wx,wz]) => wx===lx && wz===lz)
    );
    if (ly === 0) return wall || inside ? mats.foundation : null;
    if (ly === 1 && inside) return mats.floor;
    if (door) return null;
    if (ly >= 1 && ly <= wallH && wall) return win ? mats.window : (ly===wallH?mats.trim:mats.wall);
    return undefined;
  };

  if (kind === 'cottage' || kind === 'cabin' || kind === 'chalet' || kind === 'stone_house') {
    const w=2, d=3, wallH=3;
    const wb = wallBlock(lx,lz,ly,wallH,-d,w,d);
    if (wb !== undefined) return wb;
    // porch
    if (lz === -d-1 && Math.abs(lx)<=1) {
      if (ly===0) return mats.foundation;
      if (ly===1) return mats.floor;
      if (ly===3) return mats.roof;
    }
    // gable roof
    if (ly >= wallH+1 && ly <= wallH+3) {
      const step = ly - (wallH+1);
      const rx = w - step;
      if (Math.abs(lx) <= rx && lz >= -d && lz <= d) return mats.roof;
    }
    return null;
  }

  if (kind === 'farmhouse' || kind === 'barn') {
    const w=3, d=4, wallH=3;
    const wb = wallBlock(lx,lz,ly,wallH,-d,w,d, [[-2,-1],[2,-1]]);
    if (wb !== undefined) return wb;
    // barn big door
    if (kind==='barn' && lz===d && Math.abs(lx)<=1 && (ly===1||ly===2||ly===3)) return null;
    if (ly >= wallH+1 && ly <= wallH+4) {
      const step = ly - (wallH+1);
      const rx = w - step;
      if (Math.abs(lx) <= rx && lz >= -d && lz <= d) return kind==='barn'?mats.roof:mats.roof;
    }
    return null;
  }

  if (kind === 'adobe') {
    const w=2, d=3, wallH=3;
    const inside = lx >= -w+1 && lx <= w-1 && lz >= -d+1 && lz <= d-1;
    const wall = lx >= -w && lx <= w && lz >= -d && lz <= d && !inside;
    const door = lx === 0 && lz === -d && (ly===1||ly===2);
    const win = ly===2 && ((lx===-w&&lz===0)||(lx===w&&lz===0)||(lz===d&&Math.abs(lx)===1));
    if (lx>=-w && lx<=w && lz>=-d && lz<=d) {
      if (ly===0) return 'cobble';
      if (ly===1 && inside) return 'sand';
      if (door) return null;
      if (ly>=1 && ly<=wallH && wall) return win ? 'glass' : 'clay';
      if (ly===wallH+1) return 'clay'; // flat roof parapet feel
      if (ly===wallH+1 && inside) return 'thatch';
    }
    return null;
  }

  if (kind === 'stilt_hut') {
    const w=2,d=2, wallH=2;
    // stilts
    if (ly >= -1 && ly <= 0) {
      if ((Math.abs(lx)===2 && Math.abs(lz)===2)) return 'wood';
      return null;
    }
    const inside = lx >= -w+1 && lx <= w-1 && lz >= -d+1 && lz <= d-1;
    const wall = lx >= -w && lx <= w && lz >= -d && lz <= d && !inside;
    const door = lx===0 && lz===-d && (ly===1||ly===2);
    const win = ly===2 && ((lx===-w&&lz===0)||(lx===w&&lz===0));
    if (lx>=-w&&lx<=w&&lz>=-d&&lz<=d) {
      if (ly===1 && (inside||wall)) return wall ? (door?null:(win?'glass':'wood')) : 'planks';
      if (ly===2 && wall) return door?null:(win?'glass':'wood');
      if (ly>=3 && ly<=4) { const rx=w-(ly-3); if(Math.abs(lx)<=rx && lz>=-d && lz<=d) return 'thatch'; }
    }
    // steps
    if (lx===0 && lz===-d-1 && ly===0) return 'planks';
    return null;
  }

  if (kind === 'hut') {
    const w=2,d=2,wallH=2;
    const inside = lx >= -w+1 && lx <= w-1 && lz >= -d+1 && lz <= d-1;
    const wall = lx >= -w && lx <= w && lz >= -d && lz <= d && !inside;
    const door = lx===0 && lz===-d && (ly===1||ly===2);
    const win = ly===2 && ((lx===-w&&lz===0)||(lx===w&&lz===0));
    if (lx>=-w&&lx<=w&&lz>=-d&&lz<=d) {
      if (ly===0) return mats.foundation;
      if (ly===1 && inside) return mats.floor;
      if (door) return null;
      if (ly>=1 && ly<=wallH && wall) return win?mats.window:mats.wall;
      if (ly>=wallH+1 && ly<=wallH+2) { const rx=w-(ly-(wallH+1)); if(Math.abs(lx)<=rx && lz>=-d&&lz<=d) return mats.roof; }
    }
    return null;
  }

  if (kind === 'lodge') {
    const w=3,d=3,wallH=3;
    const wb = wallBlock(lx,lz,ly,wallH,-d,w,d);
    if (wb !== undefined) return wb;
    if (ly >= wallH+1 && ly <= wallH+3) { const rx=w-(ly-(wallH+1)); if(Math.abs(lx)<=rx && lz>=-d&&lz<=d) return mats.roof; }
    // chimney
    if (lx===2 && lz===2 && ly>=1 && ly<=5) return 'cobble';
    return null;
  }

  // well
  if (Math.abs(lx)<=2 && Math.abs(lz)<=2) {
    const ring = Math.abs(lx)===1 || Math.abs(lz)===1;
    const corner = Math.abs(lx)===1 && Math.abs(lz)===1;
    if (ly===0 && (ring || (lx===0&&lz===0))) return mats.foundation;
    if (ly===1 && ring && !corner) return 'cobble';
    if (ly>=1 && ly<=3 && corner) return 'wood';
    if (ly===4 && Math.abs(lx)<=1 && Math.abs(lz)<=1) return mats.roof;
  }
  return null;
}

// Backward-compatible finite world generator (used by preview/legacy)
export function generateWorld(seed, size = WORLD_SIZE, height = WORLD_HEIGHT) {
  const blocks = new Map();
  for (let x = 0; x < size; x++) {
    for (let z = 0; z < size; z++) {
      for (let y = 0; y < height; y++) {
        const t = blockTypeAt(x, y, z, seed, height);
        if (t) blocks.set(key(x, y, z), t);
      }
    }
  }
  return { seed, size, height, blocks, biomeMap: [] };
}

export function getSpawn(world) {
  const x = 0, z = 0;
  const { h } = terrainHeight(x, z, world.seed, world.height || WORLD_HEIGHT);
  return { x: x + 0.5, y: h + 3.5, z: z + 0.5 };
}

export function generateChunk(cx, cz, seed, height = WORLD_HEIGHT, chunkSize = CHUNK_SIZE, minY = WORLD_MIN_Y) {
  const x0 = cx * chunkSize, z0 = cz * chunkSize;
  const blocks = new Map();
  const yStart = Math.max(WORLD_MIN_Y, minY | 0);
  for (let x = x0; x < x0 + chunkSize; x++) {
    for (let z = z0; z < z0 + chunkSize; z++) {
      for (let y = yStart; y < height; y++) {
        const t = blockTypeAt(x, y, z, seed, height, yStart);
        if (t) blocks.set(key(x, y, z), t);
      }
    }
  }
  // always include bedrock base where appropriate if no deep skip
  if (yStart <= 0) {
    for (let x = x0; x < x0 + chunkSize; x++) for (let z = z0; z < z0 + chunkSize; z++) if (!blocks.has(key(x,0,z))) blocks.set(key(x,0,z), 'stone');
  }
  return { cx, cz, blocks, minY: yStart };
}
