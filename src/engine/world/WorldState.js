import { VoxelChunk } from '../voxel/VoxelChunk.js?v=148a';
import { chunkKey, worldToChunk, CHUNK_SIZE, WORLD_HEIGHT, WORLD_MIN_Y } from '../voxel/coords.js?v=148a';
import { blockTypeAt } from '../../world/generate.js?v=148a';

/**
 * Authoritative voxel world state. No DOM/Three.js dependencies.
 * Used by both client and future dedicated server.
 */
export class WorldState {
  constructor({ seed = 1, chunkSize = CHUNK_SIZE, height = WORLD_HEIGHT, minY = WORLD_MIN_Y, generator = null, blockAt = null } = {}) {
    this.seed = seed;
    this.chunkSize = chunkSize;
    this.height = height;
    this.minY = Math.min(0, minY | 0);
    this.generator = generator; // (cx,cz,seed,height,size) => VoxelChunk|{blocks entries}
    this.blockAt = blockAt; // optional deterministic fallback (x,y,z)=>id
    this.chunks = new Map(); // ck -> VoxelChunk
    this.changes = new Map(); // "x,y,z" -> blockId|null
    this.entities = new Map(); // id -> entity
    this.tick = 0;
    this.listeners = new Set();
  }

  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(evt) { for (const fn of this.listeners) try { fn(evt); } catch {} }

  getChunk(cx, cz) {
    const ck = chunkKey(cx, cz);
    let c = this.chunks.get(ck);
    if (c) return c;
    if (this.generator) {
      c = this.generator(cx, cz, this.seed, this.height, this.chunkSize);
      if (c && !(c instanceof VoxelChunk)) {
        const vc = new VoxelChunk(cx, cz, { size: this.chunkSize, height: this.height, minY: this.minY });
        for (const [k, id] of c.blocks?.entries?.() || []) {
          const [x, y, z] = k.split(',').map(Number);
          vc.set(x, y, z, id);
        }
        c = vc;
      }
      if (c) { this.applyChangesToChunk(c); this.chunks.set(ck, c); }
    }
    return c || null;
  }

  applyChangesToChunk(chunk) {
    const { cx, cz } = chunk;
    for (const [k, v] of this.changes) {
      const [x, , z] = k.split(',').map(Number);
      if (Math.floor(x / this.chunkSize) !== cx || Math.floor(z / this.chunkSize) !== cz) continue;
      if (v === null) chunk.set(x, +k.split(',')[1], z, 'air');
      else chunk.set(x, +k.split(',')[1], z, v);
    }
  }

  getBlock(x, y, z) {
    const xi = x|0, yi = y|0, zi = z|0;
    if (yi < this.minY || yi >= this.height) return 'air';
    const k = `${xi},${yi},${zi}`;
    if (this.changes.has(k)) return this.changes.get(k) || 'air';
    const { cx, cz } = worldToChunk(xi, zi, this.chunkSize);
    const ck = chunkKey(cx, cz);
    if (this.chunks.has(ck)) {
      const c = this.chunks.get(ck);
      const minY = c.minY || 0;
      if (yi < minY) {
        if (this.blockAt) return this.blockAt(xi, yi, zi) || 'air';
        return blockTypeAt(xi, yi, zi, this.seed, this.height, this.minY) || 'air';
      }
      return c.get(xi, yi, zi) || 'air';
    }
    if (this.generator) {
      const c = this.getChunk(cx, cz);
      if (c) {
        const minY = c.minY || 0;
        if (yi < minY) {
          if (this.blockAt) return this.blockAt(xi, yi, zi) || 'air';
          return blockTypeAt(xi, yi, zi, this.seed, this.height, this.minY) || 'air';
        }
        return c.get(xi, yi, zi) || 'air';
      }
      // Generator unavailable for this chunk (e.g. not loaded client-side yet) - use deterministic fallback.
    }
    if (this.blockAt) return this.blockAt(xi, yi, zi) || 'air';
    return blockTypeAt(xi, yi, zi, this.seed, this.height, this.minY) || 'air';
  }

  setBlock(x, y, z, id, { authoritative = true, source = 'local' } = {}) {
    if (y < this.minY || y >= this.height) return false;
    const k = `${x|0},${y|0},${z|0}`;
    const prev = this.getBlock(x, y, z);
    const next = id || 'air';
    if (prev === next) return false;
    this.changes.set(k, next === 'air' ? null : next);
    const { cx, cz } = worldToChunk(x, z, this.chunkSize);
    const c = this.getChunk(cx, cz);
    if (c) c.set(x, y, z, next);
    this.emit({ type: 'block', x: x|0, y: y|0, z: z|0, prev, next, source, authoritative, tick: this.tick });
    return true;
  }

  applyCommand(cmd) {
    // Server-validated command application. Extend for craft/place/break/inventory.
    if (!cmd || typeof cmd !== 'object') return { ok: false, reason: 'bad_cmd' };
    if (cmd.type === 'set_block') {
      const ok = this.setBlock(cmd.x, cmd.y, cmd.z, cmd.blockId, { authoritative: true, source: cmd.playerId || 'server' });
      return { ok, tick: this.tick };
    }
    return { ok: false, reason: 'unknown_cmd' };
  }

  snapshotForChunks(chunkKeys) {
    const chunks = [];
    for (const ck of chunkKeys) {
      const [cx, cz] = ck.split(',').map(Number);
      const c = this.getChunk(cx, cz);
      if (c) chunks.push(c.toCompact());
    }
    return { tick: this.tick, seed: this.seed, chunks };
  }
}
