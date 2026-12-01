import { BLOCK_BY_ID, key } from '../core/constants.js';

export function isSolidBlock(id) {
  if (id == null) return false;
  const def = BLOCK_BY_ID[id];
  return !!def?.solid;
}

export function canWaterOccupy(id) {
  return id == null || id === 'water';
}

function asMapAccess(mapOrAccess) {
  if (mapOrAccess instanceof Map) {
    return {
      getBlock: (x, y, z) => mapOrAccess.get(key(x, y, z)) ?? null,
      setBlock: (x, y, z, id) => { if (id == null) mapOrAccess.delete(key(x, y, z)); else mapOrAccess.set(key(x, y, z), id); },
    };
  }
  return mapOrAccess;
}

function inBounds(x, y, z, bounds) {
  if (!bounds) return true;
  const { minX=-Infinity, maxX=Infinity, minY=-Infinity, maxY=Infinity, minZ=-Infinity, maxZ=Infinity } = bounds;
  return x >= minX && x <= maxX && y >= minY && y <= maxY && z >= minZ && z <= maxZ;
}

export function flowWaterStep(mapOrAccess, opts = {}) {
  // Support flowWaterStep({getBlock,setBlock,bounds,...})
  if (mapOrAccess && !(mapOrAccess instanceof Map) && typeof mapOrAccess.getBlock === 'function' && typeof mapOrAccess.setBlock === 'function') {
    opts = { ...mapOrAccess, ...opts };
    mapOrAccess = opts;
  }
  const access = asMapAccess(mapOrAccess);
  const bounds = opts.bounds;
  const getBlock = opts.getBlock || access.getBlock;
  const setBlock = opts.setBlock || access.setBlock;
  const sources = [];
  // scan bounds if provided; otherwise scan map entries
  if (bounds) {
    for (let x = bounds.minX; x <= bounds.maxX; x++) {
      for (let y = bounds.minY; y <= bounds.maxY; y++) {
        for (let z = bounds.minZ; z <= bounds.maxZ; z++) {
          if (getBlock(x, y, z) === 'water') sources.push([x, y, z]);
        }
      }
    }
  } else if (mapOrAccess instanceof Map) {
    for (const [k, v] of mapOrAccess.entries()) {
      if (v !== 'water') continue;
      const [x, y, z] = k.split(',').map(Number);
      sources.push([x, y, z]);
    }
  } else {
    throw new Error('flowWaterStep requires bounds when not using a Map');
  }

  let changed = 0;
  // deterministic order
  sources.sort((a,b) => a[1]-b[1] || a[0]-b[0] || a[2]-b[2]);
  for (const [x, y, z] of sources) {
    if (getBlock(x, y, z) !== 'water') continue;
    // downward first
    const by = y - 1;
    if (inBounds(x, by, z, bounds) && !isSolidBlock(getBlock(x, by, z)) && getBlock(x, by, z) !== 'water') {
      setBlock(x, by, z, 'water'); changed++;
      continue;
    }
    // sideways if supported or cannot fall
    const below = getBlock(x, y - 1, z);
    const supported = isSolidBlock(below) || below === 'water';
    if (!supported) continue;
    const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
    for (const [dx,dz] of dirs) {
      const nx = x + dx, nz = z + dz, ny = y;
      if (!inBounds(nx, ny, nz, bounds)) continue;
      const target = getBlock(nx, ny, nz);
      if (target === 'water' || isSolidBlock(target)) continue;
      setBlock(nx, ny, nz, 'water');
      changed++;
    }
  }
  return { changed: changed > 0, placed: changed };
}

export function flowWater(mapOrAccess, opts = {}) {
  const maxSteps = opts.maxSteps ?? 16;
  let steps = 0;
  let total = 0;
  while (steps < maxSteps) {
    const r = flowWaterStep(mapOrAccess, opts);
    steps++;
    total += r.placed || 0;
    if (!r.changed) break;
  }
  return { steps, placed: total };
}
