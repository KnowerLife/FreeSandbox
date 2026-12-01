import test from 'node:test';
import assert from 'node:assert/strict';
import { generateChunk } from '../src/world/generate.js';
import { encodeRLE } from '../src/engine/voxel/VoxelChunk.js';
import { decodeCompactChunkEntries } from '../src/net/chunkDecode.js';

function compactFromChunk(ch, palette, { size = 16, height = 24 } = {}) {
  const area = size * size;
  const data = new Uint16Array(area * height);
  const deep = new Uint16Array(area * -ch.minY);
  for (const [k, id] of ch.blocks) {
    const [x, y, z] = k.split(',').map(Number);
    const cell = (((z % size) + size) % size) * size + (((x % size) + size) % size);
    const idx = palette.indexOf(id);
    if (y >= 0) data[y * area + cell] = idx;
    else deep[(y - ch.minY) * area + cell] = idx;
  }
  return {
    cx: ch.cx, cz: ch.cz, size, height, minY: ch.minY,
    palette, rle: encodeRLE(data), deepRle: encodeRLE(deep),
  };
}

test('compact chunk decode uses palette indices, not spatial cell indices', () => {
  const seed = 1337;
  const ch = generateChunk(-1, -1, seed, 24, 16, -32);
  const palette = ['air', ...new Set([...ch.blocks.values()].filter((v) => v !== 'air'))];
  const compact = compactFromChunk(ch, palette);

  const decoded = decodeCompactChunkEntries(compact);
  const expected = new Map([...ch.blocks].filter(([, id]) => id && id !== 'air'));

  assert.equal(decoded.length, expected.size);
  assert.deepEqual(new Map(decoded), expected);
});

test('compact chunk decode no longer grows dark pillars above the surface', () => {
  const seed = 1337;
  const ch = generateChunk(-1, -1, seed, 24, 16, -32);
  const palette = ['air', ...new Set([...ch.blocks.values()].filter((v) => v !== 'air'))];
  const decoded = new Map(decodeCompactChunkEntries(compactFromChunk(ch, palette)));

  // These coordinates were leaves in the 147g failure: the cell index 7 was
  // used as a palette index, so every y slice became palette[7] ('leaves').
  assert.equal(decoded.get('-9,-6,-16') || null, 'stone');
  assert.equal(decoded.get('-9,6,-16') || null, 'stone');
  assert.equal(decoded.get('-9,10,-16') || null, null);
  assert.equal(decoded.get('-9,20,-16') || null, null);
  assert.equal(decoded.get('-9,23,-16') || null, null);
});

test('compact chunk decode rejects malformed payloads', () => {
  assert.equal(decodeCompactChunkEntries(null), null);
  assert.equal(decodeCompactChunkEntries({ cx: 0 }), null);
  assert.equal(decodeCompactChunkEntries({ cx: 0, cz: 0, size: 0 }), null);
});
