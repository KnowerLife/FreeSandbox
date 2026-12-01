import { CHUNK_SIZE, WORLD_HEIGHT, WORLD_MIN_Y, chunkKey, key } from '../core/constants.js?v=148a';
import { generateChunk, blockTypeAt } from './generate.js?v=148a';
import { idbGetChunk, idbSetChunk } from './storage.js?v=148a';
import { CompatChunk } from '../engine/voxel/ChunkCompat.js?v=148a';

export class ChunkManager {
  constructor({ seed, height = WORLD_HEIGHT, minY = WORLD_MIN_Y, chunkSize = CHUNK_SIZE, changes = new Map(), onLoaded = null }) {
    this.seed = seed;
    this.height = height;
    this.minY = Math.min(0, minY | 0);
    this.chunkSize = chunkSize;
    this.changes = changes; // key -> type|null
    this.onLoaded = onLoaded; // (cx,cz,chunk) => void, fired on the main thread
    this.loaded = new Map(); // "cx,cz" -> CompatChunk
    this.pending = new Set();
    this.tokens = new Map(); // "cx,cz" -> { done }
    this.worker = null;
    this.reqId = 0;
    this.queue = new Map();
    try {
      this.worker = new Worker(new URL('./chunkWorker.js?v=148a', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e) => {
        const { id, ok, cx, cz, blocks, minY } = e.data || {};
        const resolve = this.queue.get(id);
        this.queue.delete(id);
        if (!ok) { resolve?.(null); return; }
        const chunkY = Math.min(0, (minY ?? this.minY) | 0);
        const chunk = CompatChunk.fromEntries(cx, cz, blocks, { size: this.chunkSize, height: this.height, minY: chunkY });
        this.applyChangesToChunk(chunk);
        idbSetChunk(this.seed, cx, cz, chunk.toEntries()).catch(() => {});
        resolve?.(chunk);
      };
    } catch (_) { this.worker = null; }
  }

  hasChunk(cx, cz) { return this.loaded.has(chunkKey(cx, cz)); }
  isPending(cx, cz) { return this.pending.has(chunkKey(cx, cz)); }

  applyChangesToChunk(chunk) {
    const { cx, cz } = chunk;
    for (const [k, v] of this.changes) {
      const [x, , z] = k.split(',').map(Number);
      if (Math.floor(x / this.chunkSize) !== cx || Math.floor(z / this.chunkSize) !== cz) continue;
      if (v === null) chunk.blocks.delete(k);
      else chunk.blocks.set(k, v);
    }
  }

  // First source to arrive wins. A stale worker result or a late IDB hit is
  // discarded so prefetch and cache reads never fight over a chunk.
  settle(cx, cz, token, chunk) {
    if (!token || token.done) return false;
    token.done = true;
    this.pending.delete(chunkKey(cx, cz));
    this.tokens.delete(chunkKey(cx, cz));
    if (chunk) {
      this.loaded.set(chunkKey(cx, cz), chunk);
      // Build the mesh as soon as data lands instead of waiting for the next
      // 0.25 s chunk tick - this removes the visible "wave" of empty chunks.
      this.onLoaded?.(cx, cz, chunk);
    }
    return true;
  }

  requestChunk(cx, cz, opts = {}) {
    const ck = chunkKey(cx, cz);
    const minY = Math.max(WORLD_MIN_Y, Math.min(0, Number.isFinite(opts.minY) ? opts.minY | 0 : this.minY));
    if (this.loaded.has(ck) || this.pending.has(ck)) return;
    const token = { done: false };
    this.tokens.set(ck, token);
    this.pending.add(ck);

    if (!this.worker) {
      // No worker (older browser / blocked module worker): fall back to a
      // single sync generation, then try the cache in the background.
      this.getChunk(cx, cz, minY);
      this.settle(cx, cz, token, this.loaded.get(ck));
      idbGetChunk(this.seed, cx, cz).catch(() => {});
      return;
    }

    // Worker generation starts immediately - IDB latency is no longer on the
    // critical path. The shared IDB connection is queried in parallel so hot
    // revisits can still win with an instant cached chunk.
    const id = ++this.reqId;
    this.queue.set(id, (chunk) => this.settle(cx, cz, token, chunk));
    this.worker.postMessage({ id, cx, cz, seed: this.seed, height: this.height, chunkSize: this.chunkSize, minY });

    idbGetChunk(this.seed, cx, cz).then((cached) => {
      if (!Array.isArray(cached) || token.done) return;
      const chunk = CompatChunk.fromEntries(cx, cz, cached, { size: this.chunkSize, height: this.height, minY: this.minY });
      this.applyChangesToChunk(chunk);
      this.settle(cx, cz, token, chunk);
    }).catch(() => {});
  }

  // allowSync=false is used by the render/net paths: never generate a chunk on
  // the main thread just to satisfy a lookup. Use the deterministic blockAt
  // fallback instead and let the pending worker result arrive.
  getChunk(cx, cz, minY = this.minY, allowSync = true) {
    const ck = chunkKey(cx, cz);
    if (this.loaded.has(ck)) return this.loaded.get(ck);
    if (!allowSync) return null;
    const chunkY = Math.max(WORLD_MIN_Y, Math.min(0, Number.isFinite(minY) ? minY | 0 : this.minY));
    const raw = generateChunk(cx, cz, this.seed, this.height, this.chunkSize, chunkY);
    const chunk = CompatChunk.fromEntries(cx, cz, Array.from(raw.blocks.entries()), { size: this.chunkSize, height: this.height, minY: raw.minY });
    this.applyChangesToChunk(chunk);
    this.loaded.set(ck, chunk);
    const token = this.tokens.get(ck);
    if (token) this.settle(cx, cz, token, chunk);
    idbSetChunk(this.seed, cx, cz, chunk.toEntries()).catch(() => {});
    return chunk;
  }

  unloadChunk(cx, cz) {
    // keep generated chunk in cache for fast return; only drop on memory pressure
    if (this.loaded.size > 256) this.loaded.delete(chunkKey(cx, cz));
  }

  destroy() {
    // Stop generation immediately: a disposed game must not keep streaming
    // chunks into stale callbacks after the player exits or starts a new world.
    if (this.worker) {
      this.worker.onmessage = null;
      this.worker.onerror = null;
      this.worker.terminate();
      this.worker = null;
    }
    this.queue.clear();
    this.pending.clear();
    this.tokens.clear();
    this.loaded.clear();
    this.onLoaded = null;
  }

  dropChunk(cx, cz) {
    this.loaded.delete(chunkKey(cx, cz));
  }

  blockAt(x, y, z) {
    if (y < this.minY || y >= this.height) return null;
    const k = key(x, y, z);
    if (this.changes.has(k)) return this.changes.get(k);
    // Resident chunks already contain the generated terrain (including the deep
    // plane). Regenerating one voxel procedurally on every collision/pick query
    // dominated low-end frame work, so only fall back when the chunk is absent.
    const cx = Math.floor(x / this.chunkSize), cz = Math.floor(z / this.chunkSize);
    const chunk = this.loaded.get(chunkKey(cx, cz));
    if (chunk?.voxel) {
      const id = chunk.voxel.get(x, y, z);
      return id && id !== 'air' ? id : null;
    }
    return blockTypeAt(x, y, z, this.seed, this.height, this.minY);
  }

  setBlock(x, y, z, type) {
    const k = key(x, y, z);
    const base = blockTypeAt(x, y, z, this.seed, this.height);
    if ((type ?? null) === (base ?? null)) this.changes.delete(k);
    else this.changes.set(k, type);
    const cx = Math.floor(x / this.chunkSize), cz = Math.floor(z / this.chunkSize);
    // Editing an unloaded chunk must never generate it on the main thread.
    // The changes map is authoritative; the worker result will pick it up when
    // that chunk eventually streams in.
    const chunk = this.loaded.get(chunkKey(cx, cz));
    if (!chunk) return;
    if (type === null) chunk.blocks.delete(k); else chunk.blocks.set(k, type);
  }

  hasBlock(x, y, z) {
    return !!this.blockAt(x, y, z);
  }
}
