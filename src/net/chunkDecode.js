import { decodeRLE } from '../engine/voxel/VoxelChunk.js?v=148a';
import { CHUNK_SIZE, WORLD_HEIGHT } from '../core/constants.js?v=148a';

/**
 * Decode a compact chunk payload from the network into legacy block entries.
 *
 * The RLE arrays store palette indices. `cell` is the spatial index inside the
 * chunk (z * size + x); it must never be used to look up the palette. Mixing the
 * two used to turn deep stone into surface blocks and paint air above the
 * surface, which rendered as tall texture pillars in every scene.
 */
export function decodeCompactChunkEntries(compact) {
  if (!compact || !Number.isInteger(compact.cx) || !Number.isInteger(compact.cz)) return null;
  const size = Number.isFinite(compact.size) ? compact.size | 0 : CHUNK_SIZE;
  const height = Number.isFinite(compact.height) ? compact.height | 0 : WORLD_HEIGHT;
  const minY = Number.isFinite(compact.minY) ? compact.minY | 0 : 0;
  if (size <= 0 || height <= 0) return null;
  const area = size * size;
  const data = decodeRLE(compact.rle || compact.data, area * height);
  const deep = minY < 0 ? decodeRLE(compact.deepRle || [], area * -minY) : null;
  const palette = Array.isArray(compact.palette) ? compact.palette : [];
  const entries = [];

  const push = (y, cell, paletteIndex) => {
    const blockId = palette[paletteIndex];
    if (!blockId || blockId === 'air') return;
    const lx = cell % size;
    const lz = Math.floor(cell / size) % size;
    entries.push([`${compact.cx * size + lx},${y},${compact.cz * size + lz}`, blockId]);
  };

  for (let y = 0; y < height; y++) {
    for (let cell = 0; cell < area; cell++) push(y, cell, data[y * area + cell]);
  }
  if (deep) {
    for (let y = minY; y < 0; y++) {
      for (let cell = 0; cell < area; cell++) push(y, cell, deep[(y - minY) * area + cell]);
    }
  }
  return entries;
}
