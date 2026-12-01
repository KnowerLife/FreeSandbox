#!/usr/bin/env node
// settlement_check.mjs - evidence for the v147 settlement gate.
// Proves the four type thresholds, deterministic layouts, ocean exclusion,
// terrain-anchored non-floating blocks in the real generator, resident/trade/
// schedule data, and the LOD distance rule used by the renderer.
// No npm packages and no browser are required.
//
// usage: node tools/settlement_check.mjs [--seed N] [--json FILE]

import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { generateChunk, terrainHeight } from '../src/world/generate.js?v=148a';
import {
  SETTLEMENT_CELL, SETTLEMENT_TYPES, settlementAt, settlementForWorldXZ,
  isInsideSettlementFootprint, settlementBlockAt, settlementLODForDistance,
} from '../src/features/settlements/layout.js?v=148a';
import {
  residentSpawnDescriptors, residentScheduleAt, tradeOfferFor, TRADE_TABLES,
} from '../src/features/settlements/residents.js?v=148a';
import {
  BLOCKS, BLOCK_BY_ID, CHUNK_SIZE, WORLD_HEIGHT, WORLD_MIN_Y,
} from '../src/core/constants.js?v=148a';

const argv = process.argv.slice(2);
const opt = (name, def) => {
  const i = argv.indexOf(name);
  if (i < 0) return def;
  const v = argv[i + 1];
  argv.splice(i, 2);
  return v;
};
const jsonOut = opt('--json', null);
const seed = Number(opt('--seed', 1337)) | 0;
const results = [];
const check = (ok, name, detail = '') => {
  results.push({ ok: !!ok, name, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` - ${detail}` : ''}`);
  return !!ok;
};
let ok = true;
const knownIds = new Set(BLOCKS.map((b) => b.id));
const biomeAtXZ = (x, z) => terrainHeight(x, z, seed).biome;

try {
  // 1. Determinism and the four type thresholds.
  const a = settlementAt(3, -2, seed, 'plains');
  const b = settlementAt(3, -2, seed, 'plains');
  ok &= check(JSON.stringify(a) === JSON.stringify(b), 'layout is deterministic for the seed', `cell=(3,-2), type=${a?.type}`);
  ok &= check(JSON.stringify(a) !== JSON.stringify(settlementAt(3, -2, seed ^ 0x5eed, 'plains')), 'a different seed changes the layout');
  const counts = Object.fromEntries(SETTLEMENT_TYPES.map((t) => [t, 0]));
  const samples = new Map();
  for (let cx = -4; cx < 20; cx++) {
    for (let cz = -4; cz < 20; cz++) {
      const s = settlementAt(cx, cz, seed, 'plains');
      if (!s || !SETTLEMENT_TYPES.includes(s.type)) continue;
      counts[s.type]++;
      if (!samples.has(s.type)) samples.set(s.type, s);
    }
  }
  ok &= check(SETTLEMENT_TYPES.every((t) => counts[t] > 0), 'all four settlement types occur', JSON.stringify(counts));
  const total = Object.values(counts).reduce((s, n) => s + n, 0);
  const shares = Object.fromEntries(Object.entries(counts).map(([t, n]) => [t, +(n / total).toFixed(3)]));
  ok &= check(SETTLEMENT_TYPES.every((t) => Math.abs(shares[t] - 0.25) < 0.12), 'type rolls follow the 25% thresholds within sampling error', JSON.stringify(shares));
  for (const t of SETTLEMENT_TYPES) {
    const s = samples.get(t);
    const want = t === 'city' ? [2, 4] : t === 'town' ? [1, 2] : [1, 1];
    ok &= check(s.districts.length >= want[0] && s.districts.length <= want[1], `${t} district count in range`, `${s.districts.length}`);
    ok &= check(s.lots.length >= 3 && s.lots.every((l) => l.level >= 1 && l.level <= 3), `${t} has valid building lots`, `${s.lots.length} lots`);
  }

  // 2. Ocean cells are never settled.
  let oceanSettled = 0;
  for (let cx = -3; cx < 6; cx++) for (let cz = -3; cz < 6; cz++) {
    if (settlementAt(cx, cz, seed, 'ocean')) oceanSettled++;
    const x = cx * SETTLEMENT_CELL + 31, z = cz * SETTLEMENT_CELL + 31;
    if (isInsideSettlementFootprint(x, z, seed, 'ocean')) oceanSettled++;
    if (settlementBlockAt(x, 8, z, seed, (bx, bz) => 6, 'ocean')) oceanSettled++;
  }
  ok &= check(oceanSettled === 0, 'ocean cells never host settlement blocks', `violations=${oceanSettled}`);

  // 3. Real generator: sample every chunk intersecting three settlements and
  // verify every settlement block is supported by terrain or another block.
  const terrainFn = (x, z) => terrainHeight(x, z, seed).h;
  const floating = [];
  const settlementCounts = {};
  let blocksChecked = 0;
  for (const t of ['hamlet', 'village', 'town', 'city']) {
    const s = samples.get(t);
    settlementCounts[t] = 0;
    for (let ox = -4; ox < SETTLEMENT_CELL + 4; ox += CHUNK_SIZE) {
      for (let oz = -4; oz < SETTLEMENT_CELL + 4; oz += CHUNK_SIZE) {
        const wx = s.cx * SETTLEMENT_CELL + ox, wz = s.cz * SETTLEMENT_CELL + oz;
        const cx = Math.floor(wx / CHUNK_SIZE), cz = Math.floor(wz / CHUNK_SIZE);
        const chunk = generateChunk(cx, cz, seed, WORLD_HEIGHT, CHUNK_SIZE, WORLD_MIN_Y);
        for (const [k, id] of chunk.blocks) {
          const [x, y, z] = k.split(',').map(Number);
          if (y <= 0 || BLOCK_BY_ID[id]?.solid !== true) continue;
          // Only settlement-authored blocks are in scope here; natural foliage
          // is attached laterally to trunks and is validated by worldContent tests.
          const authored = settlementBlockAt(x, y, z, seed, terrainFn, biomeAtXZ(x, z));
          if (!authored) continue;
          blocksChecked++;
          settlementCounts[t]++;
          const surface = terrainFn(x, z);
          // A settlement block is supported when it sits directly on terrain or
          // another generated solid block in the same column.
          const belowId = chunk.blocks.get(`${x},${y - 1},${z}`);
          const supported = y - 1 <= surface || (!!belowId && BLOCK_BY_ID[belowId]?.solid === true);
          if (!supported) floating.push({ t, x, y, z, id });
        }
      }
    }
  }
  ok &= check(Object.values(settlementCounts).every((n) => n > 0), 'the real generator emits blocks for every settlement type', JSON.stringify(settlementCounts));
  ok &= check(floating.length === 0, 'generated settlement blocks are terrain-anchored (no floating solids)', `${blocksChecked} solid blocks checked, floating=${floating.length}${floating.length ? `, first=${JSON.stringify(floating[0])}` : ''}`);

  // 4. Every emitted settlement id is a known block id.
  const badIds = [];
  for (const t of SETTLEMENT_TYPES) {
    const s = samples.get(t);
    for (let lx = 0; lx < SETTLEMENT_CELL; lx += 3) for (let lz = 0; lz < SETTLEMENT_CELL; lz += 3) {
      const x = s.cx * SETTLEMENT_CELL + lx, z = s.cz * SETTLEMENT_CELL + lz;
      const surface = terrainFn(x, z);
      for (let y = surface; y <= Math.min(WORLD_HEIGHT - 1, surface + 6); y++) {
        const id = settlementBlockAt(x, y, z, seed, terrainFn, biomeAtXZ(x, z));
        if (id && !knownIds.has(id)) badIds.push({ x, y, z, id });
      }
    }
  }
  ok &= check(badIds.length === 0, 'settlement queries only use registered block ids', `bad=${badIds.length}${badIds.length ? `, first=${JSON.stringify(badIds[0])}` : ''}`);

  // 5. Residents, trade tables and day/night schedules.
  const city = samples.get('city');
  const residents = residentSpawnDescriptors(city, seed, terrainFn);
  const deterministicResidents = residentSpawnDescriptors(city, seed, terrainFn);
  ok &= check(residents.length >= 4 && JSON.stringify(residents) === JSON.stringify(deterministicResidents), 'resident spawn descriptors are deterministic and populated', `${residents.length} residents`);
  ok &= check(residents.every((r) => r.x >= city.cx * SETTLEMENT_CELL && r.x < (city.cx + 1) * SETTLEMENT_CELL && r.y >= 0 && r.tradeTable in TRADE_TABLES), 'residents sit inside their cell and have valid trade tables', `${residents.length} checked`);
  const schedules = residents.map((r) => ({ day: residentScheduleAt(r, 0.5), night: residentScheduleAt(r, 0.05) }));
  ok &= check(schedules.every((s) => s.day === 'market' && (s.night === 'home' || s.night === 'guard')), 'resident schedules send everyone to market by day and home/watch by night', `${schedules.filter((s) => s.night === 'guard').length} night guards`);
  const trade = residents.map((r) => tradeOfferFor(r, Object.keys(TRADE_TABLES[r.tradeTable])[0])).filter(Boolean);
  ok &= check(trade.length > 0 && trade.every((o) => o.give && o.want && o.count > 0), 'trade offers resolve into give/want/count triples', `${trade.length} offers`);

  // 6. LOD rule: full detail near, silhouette at medium range, skip far away.
  const lodSamples = [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [7, 0]].map(([d]) => settlementLODForDistance(d));
  ok &= check(JSON.stringify(lodSamples) === JSON.stringify([0, 0, 0, 1, 1, 2]), 'settlement LOD is full within 2 chunks, silhouette to 4, skipped beyond', lodSamples.join(','));

  const report = {
    ok: !!ok, seed, results,
    counts, shares,
    settlementCounts,
    blocksChecked,
    floatingCount: floating.length,
    firstFloating: floating[0] || null,
    residents: residents.length,
    lodSamples,
  };
  if (jsonOut) {
    mkdirSync(path.dirname(jsonOut), { recursive: true });
    writeFileSync(jsonOut, `${JSON.stringify(report, null, 2)}\n`);
    console.log(`Wrote ${jsonOut}`);
  }
  console.log(ok ? '\nSETTLEMENT_PASS' : '\nSETTLEMENT_FAIL');
  process.exitCode = ok ? 0 : 1;
} catch (err) {
  console.error('SETTLEMENT_ERROR', err);
  process.exitCode = 1;
}
