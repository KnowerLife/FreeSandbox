import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHUNK_SIZE, SECTION_HEIGHT, WORLD_HEIGHT,
  sectionsForEdit, meshJobKey, sectionMeshId, meshPrefixesForResult,
} from '../src/core/constants.js';
import { buildGreedy } from '../src/render/meshWorker.js';

test('sectionsForEdit covers the edit and its one-block face halo', () => {
  assert.deepEqual([...sectionsForEdit(4)], [0]);
  assert.deepEqual([...sectionsForEdit(7)].sort(), [0, 1]);
  assert.deepEqual([...sectionsForEdit(8)].sort(), [0, 1]);
  assert.deepEqual([...sectionsForEdit(9)], [1]);
  assert.deepEqual([...sectionsForEdit(WORLD_HEIGHT - 1)], [2]);
  assert.deepEqual([...sectionsForEdit(-1)], [0]);
  assert.equal(SECTION_HEIGHT * Math.ceil(WORLD_HEIGHT / SECTION_HEIGHT) >= WORLD_HEIGHT, true);
});

test('mesh job and mesh ids keep full chunks separate from sections', () => {
  assert.equal(meshJobKey(2, -3), '2,-3');
  assert.equal(meshJobKey(2, -3, 1), '2,-3:s1');
  assert.equal(sectionMeshId(2, -3, -1, 'stone'), '2,-3:s-1:stone');
  assert.equal(sectionMeshId(2, -3, 1, 'stone'), '2,-3:s1:stone');
});

test('a section result purges the stale full-chunk mesh', () => {
  const prefixes = meshPrefixesForResult(2, -3, 1);
  const fullId = sectionMeshId(2, -3, -1, 'stone');
  const sectionId = sectionMeshId(2, -3, 1, 'stone');
  const otherSectionId = sectionMeshId(2, -3, 0, 'stone');
  assert.equal(prefixes.some((p) => fullId.startsWith(p)), true, 'full mesh is removed');
  assert.equal(prefixes.some((p) => sectionId.startsWith(p)), true, 'edited section is removed');
  assert.equal(prefixes.some((p) => otherSectionId.startsWith(p)), false, 'other sections stay live');
  assert.deepEqual(meshPrefixesForResult(2, -3), ['2,-3:']);
});

const voxelAtY7 = (x, y, z) => (y === 7 && x >= 0 && x < CHUNK_SIZE && z >= 0 && z < CHUNK_SIZE ? 'stone' : null);
const solidEverywhere = () => 'stone';

test('a section emits only faces owned by its own band', () => {
  const section0 = buildGreedy(0, 0, voxelAtY7, WORLD_HEIGHT, 0, false, null, { y0: 0, y1: SECTION_HEIGHT });
  const section1 = buildGreedy(0, 0, voxelAtY7, WORLD_HEIGHT, 0, false, null, { y0: SECTION_HEIGHT, y1: SECTION_HEIGHT * 2 });
  assert.ok(section0.stone, 'the voxel at y=7 belongs to section 0');
  assert.equal(section1.stone, undefined, 'section 1 contains only air');
  const faceYs = new Set();
  for (let i = 1; i < section0.stone.pos.length; i += 3) faceYs.add(section0.stone.pos[i]);
  assert.deepEqual([...faceYs].sort((a, b) => a - b), [7, SECTION_HEIGHT]);
});

test('a solid band crossing a section border emits no false cap', () => {
  const section = buildGreedy(0, 0, solidEverywhere, WORLD_HEIGHT, 0, false, null, { y0: SECTION_HEIGHT, y1: SECTION_HEIGHT * 2 });
  assert.equal(section.stone, undefined);
});
