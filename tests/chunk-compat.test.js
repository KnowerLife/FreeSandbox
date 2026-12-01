import test from 'node:test';
import assert from 'node:assert/strict';
import { ChunkManager } from '../src/world/chunks.js';

test('ChunkManager compat chunk stores and reads blocks', () => {
  const cm = new ChunkManager({ seed: 1, height: 32, chunkSize: 16, changes: new Map() });
  const ch = cm.getChunk(0, 0, 0);
  ch.setBlock(0, 5, 0, 'stone');
  assert.equal(ch.getBlock(0, 5, 0), 'stone');
  assert.equal(ch.blocks.get('0,5,0'), 'stone');
  cm.setBlock(0, 5, 0, null);
  assert.equal(cm.blockAt(0, 5, 0), null);
});
