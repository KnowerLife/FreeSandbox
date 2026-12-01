import { VoxelChunk } from './VoxelChunk.js?v=148a';
import { CHUNK_SIZE, WORLD_HEIGHT } from './coords.js?v=148a';

/**
 * Backward-compatible chunk wrapper. Exposes legacy Map-like `blocks`
 * while storing data in a dense VoxelChunk for engine/server migration.
 */
export class CompatChunk {
  constructor(cx, cz, { size = CHUNK_SIZE, height = WORLD_HEIGHT, voxel = null, minY = 0 } = {}) {
    this.cx = cx;
    this.cz = cz;
    this.size = size;
    this.height = height;
    this.voxel = voxel || new VoxelChunk(cx, cz, { size, height, minY });
    this.minY = this.voxel.minY;
    // Legacy shape: chunk.blocks has get/has/set/delete/entries
    const self = this;
    this.blocks = {
      get(k) { const [x,y,z]=k.split(',').map(Number); const v=self.voxel.get(x,y,z); return v==='air'?undefined:v; },
      has(k) { const [x,y,z]=k.split(',').map(Number); return self.voxel.get(x,y,z)!=='air'; },
      set(k,v) { const [x,y,z]=k.split(',').map(Number); self.voxel.set(x,y,z,v); return this; },
      delete(k) { const [x,y,z]=k.split(',').map(Number); self.voxel.set(x,y,z,'air'); return true; },
      entries() { return self.voxel.toEntries()[Symbol.iterator](); },
      keys() { return self.voxel.toEntries().map(e=>e[0])[Symbol.iterator](); },
      values() { return self.voxel.toEntries().map(e=>e[1])[Symbol.iterator](); },
      [Symbol.iterator]() { return self.voxel.toEntries()[Symbol.iterator](); },
      get size() { let n=0; for(const v of self.voxel.data) if(v!==0) n++; for(const v of self.voxel.deepData) if(v!==0) n++; return n; },
    };
  }

  getBlock(x, y, z) { return this.voxel.get(x, y, z); }
  setBlock(x, y, z, id) { return this.voxel.set(x, y, z, id); }
  toEntries() { return this.voxel.toEntries(); }
  toCompact() { return this.voxel.toCompact(); }
  static fromEntries(cx, cz, entries, opts = {}) {
    const c = new CompatChunk(cx, cz, opts);
    for (const [k, v] of entries) { const [x,y,z]=k.split(',').map(Number); c.voxel.set(x,y,z,v); }
    c.voxel.dirty = false;
    return c;
  }
}
