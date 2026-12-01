import test from 'node:test';
import assert from 'node:assert/strict';
import { CHUNK_SIZE, WORLD_HEIGHT, BLOCK_BY_ID } from '../src/core/constants.js';
import { buildGreedy } from '../src/render/meshWorker.js';

test('food and water are inventory items, not placeable world blocks', () => {
  for (const id of ['apple', 'bread']) {
    assert.equal(BLOCK_BY_ID[id].solid, false, `${id} is not a world solid`);
    assert.equal(BLOCK_BY_ID[id].placeable, false, `${id} cannot be placed`);
    assert.ok(BLOCK_BY_ID[id].food > 0, `${id} still has food value`);
  }
  assert.equal(BLOCK_BY_ID.water.placeable, false);
  assert.equal(BLOCK_BY_ID.water.blend, true, 'water is a blended pass');
  assert.equal(BLOCK_BY_ID.glass.blend, true, 'glass is a blended pass with per-texel alpha');
  assert.equal(BLOCK_BY_ID.glass.cutout, undefined, 'glass has no alphaTest');
  for (const id of ['leaves', 'ice']) {
    assert.equal(BLOCK_BY_ID[id].cutout, true, `${id} is alpha-tested`);
    assert.equal(BLOCK_BY_ID[id].opacity, 1, `${id} has no material opacity multiplication`);
  }
});

test('X-facing side UVs put Z on U and Y on V', () => {
  // Two adjacent voxels along Z merge into one quad on the +X/-X faces. The
  // greedy axes must stay u=Y/v=Z for winding, but U must span the two Z cells.
  const accessor = (x, y, z) => (y === 20 && x === 0 && (z === 0 || z === 1) ? 'stone' : null);
  const result = buildGreedy(0, 0, accessor, WORLD_HEIGHT, 0, false, null, { y0: 20, y1: 24 });
  assert.ok(result.stone, 'the test voxels produced geometry');
  const { norm, uv } = result.stone;
  let xFaces = 0;
  for (let v = 0; v < norm.length / 3; v += 4) {
    if (Math.abs(norm[v * 3]) < 0.5) continue;
    xFaces++;
    const us = [], vs = [];
    for (let i = v; i < v + 4; i++) { us.push(uv[i * 2]); vs.push(uv[i * 2 + 1]); }
    const uSpan = Math.max(...us) - Math.min(...us);
    const vSpan = Math.max(...vs) - Math.min(...vs);
    assert.equal(uSpan, 2, 'U follows the two merged Z cells');
    assert.equal(vSpan, 1, 'V follows the single Y cell');
  }
  assert.equal(xFaces, 2, 'both +X and -X faces were emitted');
  assert.ok(CHUNK_SIZE > 0);
});
