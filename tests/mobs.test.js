import test from 'node:test';
import assert from 'node:assert/strict';
import { MOB_TYPES, mobRng, chooseMobType, bodyTextureRows, pickStartingTypes } from '../src/entities/mobDefs.js';

const EXPECTED_IDS = ['chicken', 'cow', 'pig', 'rabbit', 'sheep', 'slime'];

// Break caught: a planned species is missing, or its face art cannot be
// turned into a 16x16 pixel texture by the mesh factory.
test('mob definitions include the six planned species with usable face art', () => {
  assert.deepEqual(Object.keys(MOB_TYPES).sort(), EXPECTED_IDS);
  for (const [id, def] of Object.entries(MOB_TYPES)) {
    assert.equal(def.id, id, `${id} has a mismatched id`);
    assert.ok(def.speed > 0, `${id} needs a positive speed`);
    assert.ok(Array.isArray(def.body) && def.body.length >= 2, `${id} needs voxel body parts`);
    assert.equal(def.face.length, 16, `${id} face must be 16 rows`);
    assert.ok(def.face.every((row) => row.length === 16), `${id} face rows must be 16 chars`);
    const colors = new Set(Object.keys(def.palette));
    assert.ok(
      [...def.face.join('')].every((ch) => colors.has(ch)),
      `${id} face uses a color missing from its palette`,
    );
  }
});

// Break caught: mob spawns/turns become non-deterministic for a fixed seed,
// or two different seeds accidentally produce the same sequence.
test('mobRng is deterministic for a seed and changes with another seed', () => {
  const a = mobRng(1234);
  const b = mobRng(1234);
  const c = mobRng(5678);
  const seqA = Array.from({ length: 8 }, () => a());
  const seqB = Array.from({ length: 8 }, () => b());
  const seqC = Array.from({ length: 8 }, () => c());
  assert.deepEqual(seqB, seqA);
  assert.notDeepEqual(seqC, seqA);
  assert.ok(seqA.every((n) => n >= 0 && n < 1), 'rng must return unit values');
});

// Break caught: a mob spawns in a biome where it does not live.
test('chooseMobType only returns species allowed in the requested biome', () => {
  const allowed = {
    snow: new Set(['sheep', 'rabbit']),
    swamp: new Set(['slime']),
    plains: new Set(['pig', 'cow', 'sheep', 'chicken']),
  };
  for (const [biome, ids] of Object.entries(allowed)) {
    const rng = mobRng(42);
    for (let i = 0; i < 200; i++) {
      const id = chooseMobType(biome, rng);
      assert.ok(ids.has(id), `${biome} returned unexpected mob ${id}`);
    }
  }
});

// Break caught: an unknown biome leaves the spawner without a valid mob.
test('chooseMobType falls back to a defined species for an unknown biome', () => {
  const id = chooseMobType('void', mobRng(9));
  assert.ok(Object.hasOwn(MOB_TYPES, id), `unknown biome returned ${id}`);
});

// Break caught: a body texture is not a 16x16 palette-locked pixel grid.
test('bodyTextureRows produces palette-only 16x16 pixel rows', () => {
  const patterns = ['plain', 'spotted', 'wool', 'feather', 'slime', 'head', 'leg', 'light', 'muzzle'];
  for (const def of Object.values(MOB_TYPES)) {
    for (const pattern of patterns) {
      const rows = bodyTextureRows(def, pattern);
      assert.equal(rows.length, 16, `${def.id}/${pattern} needs 16 rows`);
      assert.ok(rows.every((row) => row.length === 16), `${def.id}/${pattern} rows must be 16 colors`);
      const allowed = new Set(Object.values(def.palette));
      assert.ok(rows.flat().every((color) => allowed.has(color)), `${def.id}/${pattern} used a color outside its palette`);
    }
  }
});

// Break caught: the spotted coat branch is missing, so cows lose their patches.
test('spotted coat adds patches that plain coat does not', () => {
  const cow = MOB_TYPES.cow;
  const plain = bodyTextureRows(cow, 'plain').flat();
  const spotted = bodyTextureRows(cow, 'spotted').flat();
  assert.ok(spotted.includes(cow.palette.w), 'spotted coat needs white patches');
  assert.ok(!plain.includes(cow.palette.w), 'plain coat must not use patch color');
});

// Break caught: body texture randomness drifts between calls for the same mob.
test('bodyTextureRows is deterministic for the same mob and pattern', () => {
  const first = bodyTextureRows(MOB_TYPES.sheep, 'wool');
  const second = bodyTextureRows(MOB_TYPES.sheep, 'wool');
  assert.deepEqual(second, first);
});

// Break caught: the first three mobs are all the same species, so the world
// looks like one copied animal instead of a small cast.
test('pickStartingTypes returns distinct biome-valid species', () => {
  for (const biome of ['plains', 'swamp', 'snow']) {
    const ids = pickStartingTypes(biome, 3, mobRng(77));
    assert.equal(new Set(ids).size, Math.min(3, ids.length), `${biome} produced duplicates`);
    for (const id of ids) assert.ok(MOB_TYPES[id].biomes.includes(biome), `${biome} got ${id}`);
  }
});
