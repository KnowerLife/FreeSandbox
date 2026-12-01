/** Chunk generation adapter: legacy generator blocks -> VoxelChunk. */
import { generateChunk } from '../../src/world/generate.js';
import { VoxelChunk } from '../../src/engine/voxel/VoxelChunk.js';
import { WORLD_MIN_Y } from '../../src/core/constants.js';

export function makeChunk(cx, cz, seed, height, size) {
  const minY = Math.max(WORLD_MIN_Y, Math.min(0, WORLD_MIN_Y));
  const legacy = generateChunk(cx, cz, seed, height, size, minY);
  const c = new VoxelChunk(cx, cz, { size, height, minY });
  for (const [k, id] of legacy.blocks.entries()) {
    const [x, y, z] = k.split(',').map(Number);
    c.set(x, y, z, id);
  }
  c.minY = minY;
  c.dirty = false;
  return c;
}
