import { key } from '../core/constants.js';

function hash2(seed, x, z) {
  let h = seed ^ Math.imul(x, 374761393) ^ Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function placeStructures(world, rand) {
  const { size, height, blocks } = world;
  const count = 4;
  for (let i = 0; i < count; i++) {
    const x = 4 + Math.floor(rand() * (size - 8));
    const z = 4 + Math.floor(rand() * (size - 8));
    let y = height - 2;
    while (y > 1 && !blocks.has(key(x, y, z))) y--;
    const base = blocks.get(key(x, y, z));
    if (base !== 'grass' && base !== 'sand') continue;
    // small ruin: stone ring + pillar
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      if (Math.abs(dx) + Math.abs(dz) === 0) continue;
      if (rand() < 0.25) continue;
      blocks.set(key(x + dx, y + 1, z + dz), 'stone');
    }
    for (let dy = 1; dy <= 3; dy++) if (rand() < 0.8) blocks.set(key(x + 1, y + dy, z - 1), 'brick');
    blocks.set(key(x, y + 1, z), 'planks');
  }
}

const KINDS = ['camp', 'ruin', 'shrine', 'outpost'];

function kindFor(cx, cz, seed, biome) {
  const r = hash2(seed ^ 0xB004, cx, cz);
  if (biome === 'desert' || biome === 'badlands') return r < 0.5 ? 'ruin' : 'camp';
  if (biome === 'snow' || biome === 'tundra' || biome === 'taiga') return r < 0.4 ? 'camp' : 'outpost';
  if (biome === 'swamp' || biome === 'jungle' || biome === 'rainforest') return r < 0.5 ? 'shrine' : 'camp';
  return KINDS[Math.floor(r * KINDS.length) % KINDS.length];
}

export function extraStructureAnchor(x, z, seed) {
  const cell = 24;
  const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
  const roll = hash2(seed ^ 0xB001, cx, cz);
  if (roll > 0.22) return null;
  const ox = 4 + Math.floor(hash2(seed ^ 0xB002, cx, cz) * (cell - 8));
  const oz = 4 + Math.floor(hash2(seed ^ 0xB003, cx, cz) * (cell - 8));
  const kind = kindFor(cx, cz, seed, 'plains');
  return { cx, cz, sx: cx * cell + ox, sz: cz * cell + oz, kind };
}

export function isInsideExtraStructureFootprint(x, z, seed, biome) {
  const a = extraStructureAnchor(x, z, seed);
  if (!a) return false;
  if (biome === 'ocean') return false;
  const lx = x - a.sx, lz = z - a.sz;
  return Math.abs(lx) <= 3 && Math.abs(lz) <= 3;
}

export function extraStructureKindAt(x, z, seed, biome) {
  const a = extraStructureAnchor(x, z, seed);
  if (!a) return null;
  if (biome === 'ocean') return null;
  const lx = x - a.sx, lz = z - a.sz;
  if (Math.abs(lx) > 4 || Math.abs(lz) > 4) return null; // small margin around structure
  return kindFor(a.cx, a.cz, seed, biome);
}

function nearestExtraAnchor(cx, cz, seed, biome) {
  const a = extraStructureAnchor(cx * 24, cz * 24, seed);
  if (!a) return null;
  if (biome === 'ocean') return null;
  return { ...a, kind: kindFor(a.cx, a.cz, seed, biome) };
}

function onStructurePath(x, z, seed, biome) {
  const cell = 24;
  const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const a = nearestExtraAnchor(cx + dx, cz + dz, seed, biome);
    if (!a) continue;
    // local path ring around structure
    const lx = x - a.sx, lz = z - a.sz;
    const d = Math.abs(lx) + Math.abs(lz);
    if (d >= 3 && d <= 5 && Math.abs(lx) <= 4 && Math.abs(lz) <= 4) {
      if (hash2(seed ^ 0xB0A7, x, z) < 0.55) return { kind: a.kind, type: 'ring' };
    }
    // connect to adjacent structure in 4-neighborhood
    for (const [nx, nz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const b = nearestExtraAnchor(a.cx + nx, a.cz + nz, seed, biome);
      if (!b) continue;
      const x0=a.sx, z0=a.sz, x1=b.sx, z1=b.sz;
      const vx=x1-x0, vz=z1-z0;
      const len2 = vx*vx + vz*vz;
      if (len2 < 1) continue;
      let t = ((x-x0)*vx + (z-z0)*vz) / len2;
      t = Math.max(0, Math.min(1, t));
      const px=x0+vx*t, pz=z0+vz*t;
      const dist = Math.abs(x-px) + Math.abs(z-pz);
      if (dist <= 0.75 && hash2(seed ^ 0xB0A8, x, z) < 0.75) return { kind: a.kind, type: 'road' };
    }
  }
  return null;
}

// Deterministic small structures: camps/ruins/shrines/outposts by biome.
// Rare loot points are represented as valuable ore/crystal blocks hidden inside.
export function extraStructureBlockAt(x, y, z, seed, surfaceY, biome) {
  const a = extraStructureAnchor(x, z, seed);
  if (surfaceY <= 3 || biome === 'ocean') return null;
  const ly = y - surfaceY;

  // Paths around/connecting structures (surface only).
  if (ly === 0) {
    const path = onStructurePath(x, z, seed, biome);
    if (path) {
      const p = hash2(seed ^ 0xB0A9, x, z);
      if (path.kind === 'ruin') return p < 0.25 ? 'gravel' : 'cobble';
      if (path.kind === 'camp') return p < 0.3 ? 'gravel' : 'dirt';
      if (path.kind === 'shrine') return p < 0.2 ? 'moss' : 'cobble';
      return p < 0.35 ? 'gravel' : 'planks';
    }
  }

  if (!a) return null;
  const kind = kindFor(a.cx, a.cz, seed, biome);
  const lx = x - a.sx, lz = z - a.sz;
  if (Math.abs(lx) > 3 || Math.abs(lz) > 3 || ly < 0 || ly > 5) return null;

  const lootRoll = hash2(seed ^ 0x1007, a.cx, a.cz);
  const loot = lootRoll < 0.45 ? 'loot_crate'
    : lootRoll < 0.7 ? 'gold_ore'
    : hash2(seed ^ 0x1008, a.cx, a.cz) < 0.15 ? 'diamond_ore'
    : 'iron_ore';

  if (kind === 'camp') {
    const ring = (Math.abs(lx) === 2 || Math.abs(lz) === 2) && Math.abs(lx) <= 2 && Math.abs(lz) <= 2;
    const corner = Math.abs(lx) === 2 && Math.abs(lz) === 2;
    if (ly === 0) { if (ring || (Math.abs(lx) <= 1 && Math.abs(lz) <= 1)) return 'cobble'; }
    if (ly === 1) {
      if (ring && !corner) return 'cobble';
      if (corner) return 'wood';
      if (lx === 0 && lz === 0) return hash2(seed ^ 0xCAFE, a.cx, a.cz) < 0.5 ? 'torch' : 'water';
      if (lx === 1 && lz === 0) return 'planks'; // table
    }
    if (ly === 2) { if (corner) return 'wood'; if (lx === 1 && lz === 0) return loot; }
    if (ly === 3) { if (corner) return 'wood'; if (Math.abs(lx) <= 2 && Math.abs(lz) <= 2 && (Math.abs(lx) === 2 || Math.abs(lz) === 2)) return 'thatch'; }
    if (ly === 4 && lx === 0 && lz === 0) return 'thatch';
    return null;
  }

  if (kind === 'ruin') {
    const wallMat = (biome === 'desert' || biome === 'badlands') ? 'sandstone' : 'stone_bricks';
    const broken = (x, y, z, s) => hash2(seed ^ s, x, y * 31 + z) < 0.22;
    if (ly === 0 && Math.abs(lx) <= 2 && Math.abs(lz) <= 2) return 'cobble';
    if (ly >= 1 && ly <= 3) {
      const edge = Math.abs(lx) === 2 || Math.abs(lz) === 2;
      if (edge && Math.abs(lx) <= 2 && Math.abs(lz) <= 2 && !broken(lx, ly, lz, 0xB115)) return wallMat;
      if (ly === 1 && lx === 0 && lz === 0) return loot; // hidden loot
    }
    if (ly === 1 && lx === -1 && lz === 1 && hash2(seed ^ 0xB117, a.cx, a.cz) < 0.5) return 'torch';
    return null;
  }

  if (kind === 'shrine') {
    const mat = (biome === 'swamp' || biome === 'jungle') ? 'mossy_cobble' : 'cobble';
    // fallback to cobble if mossy_cobble not present? we don't have mossy_cobble block; use moss/cobble mix
    const m = 'cobble';
    if (ly === 0 && Math.abs(lx) <= 2 && Math.abs(lz) <= 2) return m;
    if (ly === 1) {
      if (Math.abs(lx) === 2 && Math.abs(lz) === 2) return 'stone_bricks';
      if (lx === 0 && lz === 0) return 'crystal';
    }
    if (ly === 2) { if (Math.abs(lx) === 2 && Math.abs(lz) === 2) return 'stone_bricks'; }
    if (ly === 3 && Math.abs(lx) === 2 && Math.abs(lz) === 2) return 'glow_moss';
    if (ly === 1 && lx === 1 && lz === 0) return loot;
    return null;
  }

  // outpost
  if (ly === 0 && Math.abs(lx) <= 2 && Math.abs(lz) <= 2) return 'cobble';
  if (ly >= 1 && ly <= 3) {
    const edge = Math.abs(lx) === 2 || Math.abs(lz) === 2;
    const door = lx === 0 && lz === -2 && ly <= 2;
    if (edge && Math.abs(lx) <= 2 && Math.abs(lz) <= 2 && !door) return 'wood';
    if (ly === 1 && lx === 0 && lz === 0) return 'planks';
  }
  if (ly === 4 && Math.abs(lx) <= 2 && Math.abs(lz) <= 2) return 'thatch';
  if (ly === 1 && lx === 0 && lz === 1) return loot;
  if (ly === 2 && lx === 2 && lz === 0) return 'torch';
  return null;
}
