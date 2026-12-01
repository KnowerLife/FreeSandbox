// Deterministic ore placement. Ores appear only inside stone, below surface-3,
// in small seeded clusters. Returns ore block id or null.
export const ORE_IDS = ['coal_ore', 'iron_ore', 'gold_ore'];

function hash3(seed, x, y, z) {
  let h = seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 1442695041) ^ Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function hash01(seed, x, y, z, salt = 0) {
  return hash3(seed ^ salt, x, y, z);
}

export function oreIdAt(x, y, z, seed) {
  const r = hash01(seed, x, y, z, 0xA11E);
  if (r < 0.34) return 'coal_ore';
  if (r < 0.67) return 'iron_ore';
  return 'gold_ore';
}

export function oreAt(x, y, z, seed, surfaceY) {
  if (!Number.isFinite(surfaceY)) return null;
  if (y < 2 || y >= surfaceY - 3) return null;
  // base density by depth bands; keep rare and clustered
  const depth = surfaceY - y;
  const baseChance = depth > 18 ? 0.0022 : depth > 10 ? 0.0018 : 0.0012;
  const cell = 5;
  const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
  // check nearby cluster centers for determinism and small clusters
  for (let ox = -1; ox <= 1; ox++) {
    for (let oy = -1; oy <= 1; oy++) {
      for (let oz = -1; oz <= 1; oz++) {
        const nx = cx + ox, ny = cy + oy, nz = cz + oz;
        const centerRoll = hash01(seed, nx, ny, nz, 0x0E00);
        if (centerRoll > baseChance * 18) continue;
        const px = nx * cell + Math.floor(hash01(seed, nx, ny, nz, 0x0E01) * cell);
        const py = ny * cell + Math.floor(hash01(seed, nx, ny, nz, 0x0E02) * cell);
        const pz = nz * cell + Math.floor(hash01(seed, nx, ny, nz, 0x0E03) * cell);
        const oreId = oreIdAt(px, py, pz, seed);
        const radius = 1 + Math.floor(hash01(seed, nx, ny, nz, 0x0E04) * 2); // 1-2
        const dx = x - px, dy = y - py, dz = z - pz;
        if (dx*dx + dy*dy + dz*dz > radius * radius) continue;
        // jitter to avoid perfect spheres
        if (hash01(seed, x, y, z, 0x0E05) < 0.18) continue;
        if (py < 2 || py >= surfaceY - 3) continue;
        return oreId;
      }
    }
  }
  return null;
}
