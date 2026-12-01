import { WORLD_MIN_Y } from '../core/constants.js?v=148a';
import { generateChunk } from './generate.js?v=148a';

self.onmessage = (e) => {
  const { id, cx, cz, seed, height, chunkSize, minY } = e.data;
  try {
    const chunk = generateChunk(cx, cz, seed, height, chunkSize, Number.isFinite(minY) ? minY | 0 : WORLD_MIN_Y);
    const blocks = Array.from(chunk.blocks.entries());
    self.postMessage({ id, ok: true, cx, cz, blocks, minY: chunk.minY });
  } catch (err) {
    self.postMessage({ id, ok: false, cx, cz, error: String(err?.message || err) });
  }
};
