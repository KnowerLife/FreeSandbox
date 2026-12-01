import test from 'node:test';
import assert from 'node:assert/strict';
import { VoxelChunk } from '../src/engine/voxel/VoxelChunk.js';
import { WorldState } from '../src/engine/world/WorldState.js';

test('VoxelChunk set/get and compact roundtrip', () => {
  const c = new VoxelChunk(0, 0, { size: 16, height: 32 });
  c.set(1, 2, 3, 'stone');
  c.set(1, 2, 3, 'stone');
  assert.equal(c.get(1, 2, 3), 'stone');
  assert.equal(c.get(0, 0, 0), 'air');
  const c2 = VoxelChunk.fromCompact(c.toCompact());
  assert.equal(c2.get(1, 2, 3), 'stone');
});

test('WorldState applies commands and tracks changes', () => {
  const w = new WorldState({ seed: 1, height: 32, generator: (cx,cz)=>new VoxelChunk(cx,cz,{height:32}) });
  const r = w.applyCommand({ type: 'set_block', x: 0, y: 5, z: 0, blockId: 'dirt' });
  assert.equal(r.ok, true);
  assert.equal(w.getBlock(0, 5, 0), 'dirt');
  w.setBlock(0, 5, 0, 'air');
  assert.equal(w.getBlock(0, 5, 0), 'air');
});
