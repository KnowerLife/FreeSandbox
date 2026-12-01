import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORLD_MIN_Y, WORLD_MAX_Y, UNDERGROUND_BANDS,
  bandForY, hash2, hash3, oreAtDepth,
  isUndergroundCaveAt, entranceAt, undergroundBlockAt,
  undergroundSectionRange, isReachableEntrance,
} from '../src/features/underground/layers.js';
import { UNDERGROUND_BLOCK_DEFS, UNDERGROUND_PALETTE } from '../src/features/underground/blocks.js';

const samples = [];
for (let x = -40; x <= 40; x += 7) {
  for (let y = -30; y <= 18; y += 5) {
    for (let z = -40; z <= 40; z += 9) samples.push([x, y, z]);
  }
}

test('same seed gives identical samples, different seed differs', () => {
  const run = (seed) => samples.map(([x, y, z]) => undergroundBlockAt(x, y, z, seed, 8));
  const a = run(12345);
  assert.deepEqual(a, run(12345), 'undergroundBlockAt is reproducible');
  assert.notDeepEqual(a, run(54321), 'seed changes the underground');
  const hashes = (seed) => samples.slice(0, 40).map(([x, y, z]) => [hash2(seed, x, z), hash3(seed, x, y, z)]);
  assert.deepEqual(hashes(12345), hashes(12345));
  assert.notDeepEqual(hashes(12345), hashes(54321));
  const caves = (seed) => samples.slice(0, 40).map(([x, y, z]) => isUndergroundCaveAt(x, y, z, seed, 8));
  assert.deepEqual(caves(12345), caves(12345));
});

test('undergroundBlockAt returns null at and above y=0', () => {
  for (const y of [0, 1, 3, 8, 23, WORLD_MAX_Y, 100]) {
    assert.equal(undergroundBlockAt(3, y, 5, 999, 8), null, `y=${y}`);
  }
  assert.equal(undergroundBlockAt(3, -1, 5, 999, 8) === null, false, 'the first underground layer can exist');
});

test('bandForY covers all four band boundaries', () => {
  assert.deepEqual(UNDERGROUND_BANDS.map((b) => b.id), ['surface', 'shallow', 'deep', 'core']);
  const expected = [
    [24, 'surface'], [0, 'surface'],
    [-1, 'shallow'], [-12, 'shallow'],
    [-13, 'deep'], [-24, 'deep'],
    [-25, 'core'], [-32, 'core'],
    [100, 'surface'], [-100, 'core'],
  ];
  for (const [y, id] of expected) assert.equal(bandForY(y), id, `y=${y}`);
});

test('oreAtDepth never produces diamond above -25', () => {
  for (let y = -24; y <= 12; y++) {
    for (let x = -20; x <= 20; x += 4) {
      for (let z = -20; z <= 20; z += 4) {
        assert.notEqual(oreAtDepth(x, y, z, 777), 'diamond_ore');
      }
    }
  }
  let coreDiamonds = 0;
  for (let y = -32; y <= -25; y++) {
    for (let x = -60; x <= 60; x++) {
      for (let z = -60; z <= 60; z++) {
        if (oreAtDepth(x, y, z, 777) === 'diamond_ore') coreDiamonds++;
      }
    }
  }
  assert.ok(coreDiamonds > 0, 'diamonds do occur in the core band');
});

test('a 96x96 scan finds a reachable entrance', () => {
  let found = null;
  for (let x = -48; x < 48 && !found; x++) {
    for (let z = -48; z < 48; z++) {
      const e = entranceAt(x, z, 4242);
      if (e) { found = e; break; }
    }
  }
  assert.ok(found, 'at least one entrance exists');
  assert.ok(['shaft', 'cave'].includes(found.type));
  assert.equal(Number.isInteger(found.depth), true);
  assert.ok(found.depth >= 12);
  assert.equal(isReachableEntrance(found.x, found.z, 4242, 8), true, 'entrance column is hollow to at least -12');
  assert.equal(entranceAt(found.x + 1, found.z, 4242), null, 'only the exact entrance block answers');
  assert.equal(isReachableEntrance(found.x + 1, found.z, 4242, 8), false, 'a neighbor is not an entrance');
});

test('undergroundBlockAt stays inside the requested vertical range', () => {
  for (let x = -20; x <= 20; x += 3) {
    for (let y = WORLD_MIN_Y - 4; y < WORLD_MAX_Y + 4; y++) {
      for (let z = -20; z <= 20; z += 3) {
        const block = undergroundBlockAt(x, y, z, 31337, 9);
        if (block !== null) {
          assert.ok(y >= WORLD_MIN_Y && y < WORLD_MAX_Y, `block at y=${y} escapes the world`);
        }
      }
    }
  }
  assert.equal(undergroundBlockAt(4, -21, 4, 31337, 9, 16, -20), null, 'below minY');
  assert.equal(undergroundBlockAt(4, 16, 4, 31337, 9, 16, -20), null, 'at custom height');
  assert.equal(undergroundBlockAt(4, -20, 4, 31337, 9, 16, -20), 'stone', 'custom minY floor');
});

test('undergroundSectionRange is deterministic and relative to minY', () => {
  const full = undergroundSectionRange();
  assert.deepEqual(full, [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(undergroundSectionRange(WORLD_MIN_Y, WORLD_MAX_Y, 8), full);
  assert.deepEqual(undergroundSectionRange(-30, -27, 8), [0]);
  assert.deepEqual(undergroundSectionRange(-17, -1, 8), [0, 1]);
  assert.deepEqual(undergroundSectionRange(0, 0, 8), []);
  assert.deepEqual(undergroundSectionRange(-32, 24, 8), undergroundSectionRange(-32, 24, 8));
});

test('underground block definitions and palettes cover every generated id', () => {
  const ids = UNDERGROUND_BLOCK_DEFS.map((b) => b.id);
  assert.deepEqual(ids, ['deepstone', 'stone_bricks', 'lava', 'torch', 'ladder', 'diamond_ore']);
  const byId = Object.fromEntries(UNDERGROUND_BLOCK_DEFS.map((b) => [b.id, b]));
  assert.equal(byId.lava.solid, false);
  assert.equal(byId.lava.placeable, false);
  assert.equal(byId.lava.hazard, true);
  for (const id of ['torch', 'ladder']) {
    assert.equal(byId[id].solid, false);
    assert.equal(byId[id].transparent, true);
    assert.equal(byId[id].cutout, true);
  }
  assert.equal(byId.diamond_ore.solid, true);
  for (const id of ids) {
    assert.ok(UNDERGROUND_PALETTE[id], `palette for ${id}`);
    assert.ok(UNDERGROUND_PALETTE[id].base, `base color for ${id}`);
  }
});
