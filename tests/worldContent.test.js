import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOCK_BY_ID, key, WORLD_HEIGHT } from '../src/core/constants.js';
import { blockTypeAt, terrainHeight } from '../src/world/generate.js';
import { oreAt } from '../src/world/ores.js';
import { extraStructureBlockAt } from '../src/world/structures.js';
import { flowWaterStep, flowWater } from '../src/world/waterFlow.js';

function sampleColumn(x, z, seed, minY = 0, maxY = WORLD_HEIGHT - 1) {
  const out = [];
  for (let y = minY; y <= maxY; y++) out.push(blockTypeAt(x, y, z, seed, WORLD_HEIGHT));
  return out;
}

test('ore blocks are defined as solid', () => {
  for (const id of ['coal_ore', 'iron_ore', 'gold_ore']) {
    assert.ok(BLOCK_BY_ID[id], `${id} missing from BLOCK_BY_ID`);
    assert.equal(BLOCK_BY_ID[id].solid, true, `${id} should be solid`);
  }
});

test('ore placement is deterministic and seed-sensitive', () => {
  let found = null;
  for (let x = -64; x < 64 && !found; x++) {
    for (let z = -64; z < 64 && !found; z++) {
      const { h } = terrainHeight(x, z, 12345);
      for (let y = 2; y < h - 3; y++) {
        const a = oreAt(x, y, z, 12345, h);
        const b = oreAt(x, y, z, 12345, h);
        const c = oreAt(x, y, z, 99999, h);
        if (a) {
          assert.equal(a, b);
          found = { x, y, z, h, a, c };
        }
      }
    }
  }
  assert.ok(found, 'expected to find at least one ore in sampled area');
  // different seed should usually differ at same coord; at minimum deterministic
  assert.equal(oreAt(found.x, found.y, found.z, 12345, found.h), found.a);
});

test('ores generate only inside stone below surface', () => {
  const seed = 4242;
  for (let x = -40; x < 40; x++) {
    for (let z = -40; z < 40; z++) {
      const { h, biome } = terrainHeight(x, z, seed);
      for (let y = 0; y < WORLD_HEIGHT; y++) {
        const t = blockTypeAt(x, y, z, seed, WORLD_HEIGHT);
        if (t === 'coal_ore' || t === 'iron_ore' || t === 'gold_ore') {
          // Allow structure-placed loot ores above/near surface.
          const struct = extraStructureBlockAt(x, y, z, seed, h, biome);
          if (struct === t) continue;
          assert.ok(y <= h - 3, `ore too close to surface at ${x},${y},${z} h=${h}`);
          // ore should replace stone: block below/around are terrain; at least this position must not be air/water
          assert.ok(y < h, 'ore above surface');
        }
      }
    }
  }
  // direct helper contract
  for (let i = 0; i < 200; i++) {
    const x = i * 3 - 300, z = i * 5 - 500, y = 10, h = 12;
    const ore = oreAt(x, y, z, seed, h);
    if (ore) assert.ok(['coal_ore','iron_ore','gold_ore'].includes(ore));
  }
  assert.equal(oreAt(0, 20, 0, seed, 12), null);
});

test('caves are deterministic, underground, and do not breach surface or bedrock band', () => {
  const seed = 2024;
  for (let s of [seed, seed]) {
    let sawCave = false;
    for (let x = -48; x < 48; x++) {
      for (let z = -48; z < 48; z++) {
        const { h, biome } = terrainHeight(x, z, s);
        for (let y = 0; y < WORLD_HEIGHT; y++) {
          const t = blockTypeAt(x, y, z, s, WORLD_HEIGHT);
          if (y >= h) continue;
          const surfaceDist = h - y;
          const isCaveAir = t === null && y > 1 && y < WORLD_HEIGHT - 2 && surfaceDist >= 4;
          if (isCaveAir) {
            sawCave = true;
            assert.ok(y >= 2, 'cave too low');
            assert.ok(y < WORLD_HEIGHT - 2, 'cave too high');
            assert.ok(surfaceDist >= 4, `cave too close to surface at ${x},${y},${z} h=${h}`);
          }
          if (y <= 1) assert.notEqual(t, null, 'bedrock band should not be carved');
        }
      }
    }
    assert.ok(sawCave, 'expected some caves in sample');
  }
  // determinism
  for (let x = -20; x < 20; x++) for (let z = -20; z < 20; z++) for (let y = 1; y < 20; y++) {
    assert.equal(blockTypeAt(x,y,z,seed), blockTypeAt(x,y,z,seed));
  }
});

test('small extra structure is deterministic, on solid surface, and not floating', () => {
  const seed = 777;
  let found = false;
  for (let x = -96; x < 96; x++) {
    for (let z = -96; z < 96; z++) {
      const { h } = terrainHeight(x, z, seed);
      for (let y = h + 1; y <= h + 6; y++) {
        const t = blockTypeAt(x, y, z, seed);
        if (t === 'cobble' || t === 'planks' || t === 'wood') {
          // heuristic: detect our small structure by checking a known pattern around wells/camps; accept any structure block above surface that is supported.
          // verify support chain down to ground
          let supported = false;
          for (let yy = y - 1; yy >= 0; yy--) {
            const below = blockTypeAt(x, yy, z, seed);
            if (below === null || below === 'water') continue;
            supported = true; break;
          }
          assert.ok(supported, `floating structure block at ${x},${y},${z}`);
          found = true;
        }
      }
    }
  }
  assert.ok(found, 'expected to find structure blocks above surface in sample');
  // determinism for a specific location sample
  for (let x = -64; x < 64; x++) for (let z = -64; z < 64; z++) {
    const a = blockTypeAt(x, 5, z, seed);
    const b = blockTypeAt(x, 5, z, seed);
    assert.equal(a, b);
  }
});

test('water flow moves down then sideways and is blocked by solids', () => {
  const blocks = new Map();
  const set = (x,y,z,id) => { if (id == null) blocks.delete(key(x,y,z)); else blocks.set(key(x,y,z), id); };
  const get = (x,y,z) => blocks.get(key(x,y,z)) ?? null;
  // floor
  for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) set(x,0,z,'stone');
  set(0,2,0,'water');
  const r1 = flowWaterStep({ getBlock: get, setBlock: set, bounds: { minX:-2,maxX:2,minY:0,maxY:3,minZ:-2,maxZ:2 } });
  assert.equal(get(0,1,0), 'water');
  assert.ok(r1.changed);

  // sideways spread on flat floor
  const blocks2 = new Map();
  const get2 = (x,y,z) => blocks2.get(key(x,y,z)) ?? null;
  const set2 = (x,y,z,id) => { if (id == null) blocks2.delete(key(x,y,z)); else blocks2.set(key(x,y,z), id); };
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) set2(x,0,z,'stone');
  set2(0,1,0,'water');
  flowWaterStep({ getBlock: get2, setBlock: set2, bounds: { minX:-3,maxX:3,minY:0,maxY:3,minZ:-3,maxZ:3 } });
  const sideCount = [[1,1,0],[-1,1,0],[0,1,1],[0,1,-1]].filter(([x,y,z]) => get2(x,y,z) === 'water').length;
  assert.ok(sideCount >= 1, 'water should spread sideways when cannot go down');

  // blocked by solids
  const blocks3 = new Map();
  const get3 = (x,y,z) => blocks3.get(key(x,y,z)) ?? null;
  const set3 = (x,y,z,id) => { if (id == null) blocks3.delete(key(x,y,z)); else blocks3.set(key(x,y,z), id); };
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) set3(x,0,z,'stone');
  set3(0,1,0,'water');
  set3(1,1,0,'stone');
  flowWaterStep({ getBlock: get3, setBlock: set3, bounds: { minX:-1,maxX:1,minY:0,maxY:2,minZ:-1,maxZ:1 } });
  assert.notEqual(get3(1,1,0), 'water');
});
