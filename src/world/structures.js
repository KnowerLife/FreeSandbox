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

export function extraStructureAnchor(x, z, seed) {
  const cell = 24;
  const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
  const roll = hash2(seed ^ 0xB001, cx, cz);
  if (roll > 0.18) return null;
  const ox = 4 + Math.floor(hash2(seed ^ 0xB002, cx, cz) * (cell - 8));
  const oz = 4 + Math.floor(hash2(seed ^ 0xB003, cx, cz) * (cell - 8));
  return { cx, cz, sx: cx * cell + ox, sz: cz * cell + oz };
}

export function isInsideExtraStructureFootprint(x, z, seed, biome) {
  const a = extraStructureAnchor(x, z, seed);
  if (!a) return false;
  if (biome === 'ocean') return false;
  const lx = x - a.sx, lz = z - a.sz;
  return Math.abs(lx) <= 2 && Math.abs(lz) <= 2;
}

// Deterministic small well/camp structure on valid surface, no floating blocks.
// Uses only existing block ids. Pure and worker-safe.
export function extraStructureBlockAt(x, y, z, seed, surfaceY, biome) {
  const a = extraStructureAnchor(x, z, seed);
  if (!a) return null;
  if (surfaceY <= 3 || biome === 'ocean') return null;
  const lx = x - a.sx, lz = z - a.sz, ly = y - surfaceY;
  if (Math.abs(lx) > 2 || Math.abs(lz) > 2 || ly < 0 || ly > 4) return null;

  // Stone well with small camp marker. Footprint 5x5.
  const ring = (Math.abs(lx) === 2 || Math.abs(lz) === 2) && Math.abs(lx) <= 2 && Math.abs(lz) <= 2;
  const corner = Math.abs(lx) === 2 && Math.abs(lz) === 2;
  const inside = Math.abs(lx) <= 1 && Math.abs(lz) <= 1;

  if (ly === 0) {
    if (ring || inside) return 'cobble';
  }
  if (ly === 1) {
    if (ring && !corner) return 'cobble';
    if (corner) return 'wood';
    if (lx === 0 && lz === 0) return 'water';
  }
  if (ly === 2) {
    if (corner) return 'wood';
  }
  if (ly === 3) {
    if (corner) return 'wood';
    if (Math.abs(lx) <= 2 && Math.abs(lz) <= 2 && (Math.abs(lx) === 2 || Math.abs(lz) === 2 || (lx === 0 && lz === 0))) return 'planks';
  }
  if (ly === 4) {
    if (lx === 0 && lz === 0) return 'planks';
  }

  // camp accents outside ring, on ground
  if (ly === 1) {
    if ((lx === 3 || lx === -3) && lz === 0) return null;
  }
  return null;
}
