import { CHUNK_SIZE, WORLD_HEIGHT, mod } from './coords.js?v=148a';

/**
 * Dense voxel chunk storage. Cross-platform, transferable-friendly.
 * Block IDs are uint16 palette indices; 0 = air.
 *
 * Surface voxels (y >= 0) stay in `data` exactly as before so the v146 mesh
 * path and compact payload layout remain valid. v147 appends `deepData` for
 * [minY, 0); both planes share one palette.
 */
export class VoxelChunk {
  constructor(cx, cz, { size = CHUNK_SIZE, height = WORLD_HEIGHT, palette = null, minY = 0 } = {}) {
    this.cx = cx;
    this.cz = cz;
    this.size = size;
    this.height = height;
    this.minY = Math.min(0, minY | 0);
    this.deepHeight = -this.minY;
    this.data = new Uint16Array(size * size * height);
    this.deepData = new Uint16Array(size * size * this.deepHeight);
    this.palette = palette || ['air']; // index -> blockId string
    this.paletteMap = new Map(this.palette.map((id, i) => [id, i]));
    this.dirty = true;
    this.version = 0;
  }

  idToIndex(id) {
    if (!id || id === 'air') return 0;
    let idx = this.paletteMap.get(id);
    if (idx === undefined) {
      idx = this.palette.length;
      this.palette.push(id);
      this.paletteMap.set(id, idx);
    }
    return idx;
  }

  indexToId(idx) { return this.palette[idx] || 'air'; }

  _slot(x, y, z, wrap = true) {
    const lx = wrap ? mod(x, this.size) : x;
    const lz = wrap ? mod(z, this.size) : z;
    if (lx < 0 || lx >= this.size || lz < 0 || lz >= this.size) return null;
    if (y >= 0) {
      if (y >= this.height) return null;
      return { array: this.data, index: y * this.size * this.size + lz * this.size + lx };
    }
    const ly = y - this.minY;
    if (ly < 0 || ly >= this.deepHeight) return null;
    return { array: this.deepData, index: ly * this.size * this.size + lz * this.size + lx };
  }

  get(x, y, z) {
    const slot = this._slot(x, y, z);
    if (!slot) return 'air';
    return this.indexToId(slot.array[slot.index]);
  }

  set(x, y, z, id) {
    const slot = this._slot(x, y, z);
    if (!slot) return false;
    const idx = this.idToIndex(id);
    if (slot.array[slot.index] === idx) return false;
    slot.array[slot.index] = idx;
    this.dirty = true;
    this.version++;
    return true;
  }

  getByLocal(lx, y, lz) {
    const slot = this._slot(lx, y, lz, false);
    if (!slot) return 'air';
    return this.indexToId(slot.array[slot.index]);
  }

  toCompact() {
    // Simple RLE for network/storage; can be replaced by binary codec.
    return {
      cx: this.cx, cz: this.cz, size: this.size, height: this.height,
      minY: this.minY,
      palette: this.palette, rle: encodeRLE(this.data),
      deepRle: this.deepHeight ? encodeRLE(this.deepData) : [],
      version: this.version,
    };
  }

  static fromCompact(obj) {
    const c = new VoxelChunk(obj.cx, obj.cz, {
      size: obj.size, height: obj.height, palette: obj.palette, minY: obj.minY || 0,
    });
    const rle = obj.rle || obj.data || [];
    c.data.set(decodeRLE(rle, c.data.length));
    if (c.deepHeight) c.deepData.set(decodeRLE(obj.deepRle || [], c.deepData.length));
    c.version = obj.version || 0;
    c.dirty = true;
    return c;
  }

  toEntries() {
    // Compatibility with existing Map-based chunk.blocks
    const entries = [];
    const x0 = this.cx * this.size, z0 = this.cz * this.size;
    const area = this.size * this.size;
    for (let y = this.minY; y < this.height; y++) {
      const array = y < 0 ? this.deepData : this.data;
      const base = (y < 0 ? y - this.minY : y) * area;
      for (let lz = 0; lz < this.size; lz++) {
        for (let lx = 0; lx < this.size; lx++) {
          const idx = array[base + lz * this.size + lx];
          if (idx === 0) continue;
          entries.push([`${x0 + lx},${y},${z0 + lz}`, this.indexToId(idx)]);
        }
      }
    }
    return entries;
  }
}

export function encodeRLE(data) {
  const out = [];
  if (!data || !data.length) return out;
  let prev = data[0], run = 1;
  for (let i = 1; i < data.length; i++) {
    const v = data[i];
    if (v === prev && run < 0xffff) run++;
    else { out.push([prev, run]); prev = v; run = 1; }
  }
  out.push([prev, run]);
  return out;
}

export function decodeRLE(rle, totalSize) {
  const data = new Uint16Array(totalSize || 0);
  let i = 0;
  for (const pair of rle || []) {
    const v = Array.isArray(pair) ? pair[0] : 0;
    const run = Array.isArray(pair) ? pair[1] : 0;
    for (let r = 0; r < run && i < data.length; r++) data[i++] = v;
  }
  return data;
}
