import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SETTLEMENT_CELL,
  SETTLEMENT_TYPES,
  settlementAt,
  settlementForWorldXZ,
  isInsideSettlementFootprint,
  settlementBlockAt,
  settlementLODForDistance,
} from '../src/features/settlements/layout.js';
import {
  houseBlock,
  wellBlock,
  roadBlock,
  lampBlock,
  marketBlock,
} from '../src/features/settlements/buildings.js';
import {
  residentSpawnDescriptors,
  residentScheduleAt,
  tradeOfferFor,
  TRADE_TABLES,
} from '../src/features/settlements/residents.js';

const SEED = 424242;

function findSettlement(type, seed = SEED) {
  for (let cx = -8; cx < 24; cx++) {
    for (let cz = -8; cz < 24; cz++) {
      const s = settlementAt(cx, cz, seed, 'plains');
      if (s && s.type === type) return s;
    }
  }
  return null;
}

function terrainY(x, z) {
  const h = Math.imul(x, 7) ^ Math.imul(z, 13) ^ 0x51a1;
  return 5 + Math.abs(h % 7); // 5..11, always solid land
}

test('layout is deterministic and all four settlement types occur', () => {
  assert.equal(SETTLEMENT_CELL, 64);
  assert.deepEqual(SETTLEMENT_TYPES, ['hamlet', 'village', 'town', 'city']);

  const a = settlementAt(3, -2, SEED, 'plains');
  const b = settlementAt(3, -2, SEED, 'plains');
  assert.deepEqual(a, b);
  assert.ok(a && SETTLEMENT_TYPES.includes(a.type));
  assert.equal(a.cx, 3);
  assert.equal(a.cz, -2);
  assert.ok(a.centerX >= 3 * 64 && a.centerX < 4 * 64);
  assert.ok(a.centerZ >= -2 * 64 && a.centerZ < -1 * 64);
  assert.ok(a.radius > 0 && a.districts.length >= 1 && Array.isArray(a.lots));
  assert.notDeepEqual(a, settlementAt(3, -2, SEED + 1, 'plains'));

  const seen = new Set();
  for (let cx = 0; cx < 20; cx++) {
    for (let cz = 0; cz < 20; cz++) {
      const s = settlementAt(cx, cz, SEED, 'plains');
      assert.ok(s);
      seen.add(s.type);
    }
  }
  assert.deepEqual([...seen].sort(), [...SETTLEMENT_TYPES].sort());

  for (const type of SETTLEMENT_TYPES) {
    const s = findSettlement(type);
    assert.ok(s, `missing sample settlement of type ${type}`);
    const districtCount = s.districts.length;
    if (type === 'city') assert.ok(districtCount >= 2 && districtCount <= 4);
    if (type === 'town') assert.ok(districtCount >= 1 && districtCount <= 2);
    if (type === 'village' || type === 'hamlet') assert.equal(districtCount, 1);
    for (const lot of s.lots) {
      assert.ok(lot.w > 0 && lot.d > 0 && lot.level >= 1 && lot.level <= 3);
    }
    // Lots are non-overlapping with a two-block gap.
    for (let i = 0; i < s.lots.length; i++) {
      for (let j = i + 1; j < s.lots.length; j++) {
        const p = s.lots[i], q = s.lots[j];
        const overlapX = Math.abs(p.x - q.x) < Math.floor(p.w / 2) + Math.floor(q.w / 2);
        const overlapZ = Math.abs(p.z - q.z) < Math.floor(p.d / 2) + Math.floor(q.d / 2);
        assert.ok(!(overlapX && overlapZ), `overlapping lots in ${type}`);
      }
    }
  }
});

test('ocean biomes never host settlements', () => {
  for (let cx = -2; cx < 5; cx++) {
    for (let cz = -2; cz < 5; cz++) {
      assert.equal(settlementAt(cx, cz, SEED, 'ocean'), null);
      assert.equal(settlementForWorldXZ(cx * 64 + 31, cz * 64 + 31, SEED, 'ocean'), null);
      assert.equal(isInsideSettlementFootprint(cx * 64 + 31, cz * 64 + 31, SEED, 'ocean'), false);
    }
  }
  for (let y = 0; y <= 24; y++) assert.equal(settlementBlockAt(192, y, 192, SEED, terrainY, 'ocean'), null);
});

test('footprint query and world-coordinate query agree with the cell layout', () => {
  const s = findSettlement('town');
  const x = s.centerX, z = s.centerZ;
  assert.deepEqual(settlementForWorldXZ(x, z, SEED, 'plains'), s);
  assert.equal(isInsideSettlementFootprint(x, z, SEED, 'plains'), true);
  assert.equal(isInsideSettlementFootprint(s.cx * 64 + s.roadX[0], s.cz * 64 + 20, SEED, 'plains'), true);
  assert.equal(isInsideSettlementFootprint(s.cx * 64 + 1, s.cz * 64 + 1, SEED, 'plains'), false);
});

test('settlement blocks are supported, terrain-anchored and capped at y=24', () => {
  let checked = 0;
  let placed = 0;
  for (const type of ['hamlet', 'city']) {
    const s = findSettlement(type);
    assert.ok(s);
    for (let lx = 0; lx < SETTLEMENT_CELL; lx++) {
      for (let lz = 0; lz < SETTLEMENT_CELL; lz++) {
        const x = s.cx * 64 + lx, z = s.cz * 64 + lz;
        const ground = terrainY(x, z);
        assert.equal(settlementBlockAt(x, ground - 1, z, SEED, terrainY, 'plains'), null);
        for (let y = ground; y <= 24; y++) {
          const block = settlementBlockAt(x, y, z, SEED, terrainY, 'plains');
          checked++;
          if (block === null || block === undefined) continue;
          placed++;
          assert.ok(typeof block === 'string' && block.length > 0);
          if (y === ground) continue; // foundation replaces the terrain surface
          // Every elevated block needs a same-column or locally adjacent
          // supporter one level down (the terrain itself counts when a
          // neighbouring column's surface is at that height).
          let supported = settlementBlockAt(x, y - 1, z, SEED, terrainY, 'plains') !== null;
          for (let dx = -1; dx <= 1 && !supported; dx++) {
            for (let dz = -1; dz <= 1 && !supported; dz++) {
              const nx = x + dx, nz = z + dz;
              if (settlementBlockAt(nx, y - 1, nz, SEED, terrainY, 'plains') !== null) supported = true;
              if (terrainY(nx, nz) === y - 1) supported = true;
            }
          }
          assert.ok(supported, `floating ${block} at ${x},${y},${z} (ground ${ground})`);
        }
      }
    }
  }
  assert.ok(checked > 0 && placed > 500, `expected many settlement blocks, got ${placed}`);
  for (let y = 25; y < 30; y++) assert.equal(settlementBlockAt(64, y, 64, SEED, terrainY, 'plains'), null);
});

test('terrain foundation failures produce no blocks', () => {
  const water = () => 2;
  for (let y = 0; y <= 24; y++) assert.equal(settlementBlockAt(160, y, 160, SEED, water, 'plains'), null);
  assert.equal(settlementBlockAt(160, 6, 160, SEED, null, 'plains'), null);
});

test('LOD thresholds are 2 chunks full, 4 chunks silhouette, then none', () => {
  assert.equal(settlementLODForDistance(0), 0);
  assert.equal(settlementLODForDistance(1), 0);
  assert.equal(settlementLODForDistance(2), 0);
  assert.equal(settlementLODForDistance(3), 1);
  assert.equal(settlementLODForDistance(4), 1);
  assert.equal(settlementLODForDistance(5), 2);
  assert.equal(settlementLODForDistance(20), 2);
  assert.equal(settlementLODForDistance(-1), 0);
});

test('pure building helpers return stable, supported block ids', () => {
  const m = { foundation: 'cobble', floor: 'planks', wall: 'planks', window: 'glass', roof: 'thatch', door: 'wood', trim: 'wood' };
  assert.equal(houseBlock(0, 0, 0, 1, m), 'cobble');
  assert.equal(houseBlock(0, -2, 1, 1, m), 'wood'); // door
  assert.equal(houseBlock(2, 0, 2, 1, m), 'glass'); // window
  assert.equal(houseBlock(0, 0, 3, 1, m), 'thatch'); // roof
  assert.equal(houseBlock(5, 0, 1, 1, m), null);
  assert.equal(wellBlock(0, 0, 1, m), 'water');
  assert.equal(wellBlock(2, 0, 1, m), null);
  assert.equal(roadBlock(8, 40, 0, [8], [52]), 'cobble');
  assert.equal(roadBlock(20, 40, 0, [8], [52]), null);
  assert.equal(roadBlock(8, 40, 1, [8], [52]), null);
  assert.equal(lampBlock(0, 0, 3, m), 'wood');
  assert.ok(['torch', 'glass'].includes(lampBlock(0, 0, 4, m)));
  assert.equal(lampBlock(1, 0, 4, m), null);
  assert.equal(marketBlock(0, 0, 0, m), 'cobble');
  assert.equal(marketBlock(4, 0, 1, m), 'planks');
  assert.equal(marketBlock(20, 0, 0, m), null);
});

test('resident counts, roles, schedules and trade tables are deterministic', () => {
  const counts = { hamlet: [1, 2], village: [2, 3], town: [4, 6], city: [8, 12] };
  for (const type of SETTLEMENT_TYPES) {
    const s = findSettlement(type);
    const residents = residentSpawnDescriptors(s, SEED, terrainY);
    assert.deepEqual(residents, residentSpawnDescriptors(s, SEED, terrainY));
    assert.ok(residents.length >= counts[type][0] && residents.length <= counts[type][1]);
    for (const r of residents) {
      assert.equal(r.type, 'resident');
      assert.ok(['farmer', 'guard', 'merchant', 'villager'].includes(r.role));
      assert.ok(['resources', 'food', 'equipment'].includes(r.tradeTable));
      assert.equal(r.y, terrainY(r.x, r.z) + 1);
      assert.ok(r.x >= s.cx * 64 && r.x < (s.cx + 1) * 64);
      assert.ok(r.z >= s.cz * 64 && r.z < (s.cz + 1) * 64);
      assert.ok(['market', 'home', 'guard'].includes(residentScheduleAt(r, 0.5)));
    }
  }
  const city = findSettlement('city');
  const cityResidents = residentSpawnDescriptors(city, SEED, terrainY);
  const roles = new Set(cityResidents.map((r) => r.role));
  assert.equal(roles.size, 4);

  const guard = cityResidents.find((r) => r.role === 'guard');
  assert.ok(guard);
  assert.equal(residentScheduleAt(guard, 0.1), 'guard');
  assert.equal(residentScheduleAt(guard, 0.9), 'guard');
  assert.equal(residentScheduleAt(guard, 0.5), 'market');
  const farmer = cityResidents.find((r) => r.role === 'farmer');
  assert.equal(residentScheduleAt(farmer, 0.1), 'home');
  assert.equal(residentScheduleAt(farmer, 0.5), 'market');
  assert.equal(residentScheduleAt(farmer, 0.95), 'home');

  assert.deepEqual(Object.keys(TRADE_TABLES).sort(), ['equipment', 'food', 'resources']);
  const allowed = new Set(['planks', 'stone', 'bread', 'apple', 'iron_ore', 'gold_ore', 'coal_ore', 'diamond']);
  for (const table of Object.values(TRADE_TABLES)) {
    for (const [itemId, offer] of Object.entries(table)) {
      assert.ok(allowed.has(itemId));
      assert.ok(allowed.has(offer.give) && allowed.has(offer.want));
      assert.ok(offer.count >= 1);
    }
  }
  const offer = tradeOfferFor(cityResidents[0], 'planks') || tradeOfferFor(cityResidents[0], 'iron_ore');
  assert.ok(offer && offer.count >= 1);
  assert.notEqual(offer, TRADE_TABLES[cityResidents[0].tradeTable][offer.give]);
  assert.equal(tradeOfferFor(cityResidents[0], 'not_an_item'), null);
  assert.equal(tradeOfferFor(null, 'planks'), null);
  assert.deepEqual(residentSpawnDescriptors(null, SEED, terrainY), []);
});
