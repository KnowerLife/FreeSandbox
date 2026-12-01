#!/usr/bin/env node
// underground_check.mjs - deterministic evidence for the v147 underground gate.
// Proves that generation is seed-stable, stays inside -32..23, exposes a
// reachable surface entrance, has no floating solid voxels, and produces real
// greedy-mesh geometry in the negative-y sections used by the renderer.
// No npm packages and no browser are required.
//
// usage: node tools/underground_check.mjs [--seed N] [--json FILE]

import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { generateChunk, terrainHeight, blockTypeAt } from '../src/world/generate.js?v=148a';
import {
  entranceAt,
  isReachableEntrance,
  undergroundBlockAt,
} from '../src/features/underground/layers.js?v=148a';
import {
  BLOCKS,
  BLOCK_BY_ID,
  CHUNK_SIZE,
  SECTION_HEIGHT,
  WORLD_HEIGHT,
  WORLD_MIN_Y,
  meshSectionForWorld,
  worldSectionForMesh,
  worldSectionRange,
} from '../src/core/constants.js?v=148a';
import { VoxelChunk, decodeRLE } from '../src/engine/voxel/VoxelChunk.js?v=148a';
import { buildGreedy, makeAccessor } from '../src/render/meshWorker.js?v=148a';

const argv = process.argv.slice(2);
const opt = (name, def) => {
  const i = argv.indexOf(name);
  if (i < 0) return def;
  const value = argv[i + 1];
  argv.splice(i, 2);
  return value;
};
const jsonOut = opt('--json', null);
const seed = Number(opt('--seed', 1337)) | 0;
const results = [];
const check = (ok, name, detail = '') => {
  results.push({ ok: !!ok, name, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` - ${detail}` : ''}`);
  return !!ok;
};

const knownIds = new Set(BLOCKS.map((b) => b.id));
const entryKey = ([k, id]) => `${k}=${id}`;

function chunkEntries(cx, cz, worldSeed = seed) {
  return generateChunk(cx, cz, worldSeed, WORLD_HEIGHT, CHUNK_SIZE, WORLD_MIN_Y).blocks;
}

function findEntrance(worldSeed) {
  const radius = 72;
  for (let x = -radius; x <= radius; x++) {
    for (let z = -radius; z <= radius; z++) {
      const e = entranceAt(x, z, worldSeed);
      if (!e) continue;
      const { h } = terrainHeight(x, z, worldSeed);
      if (!isReachableEntrance(e.x, e.z, worldSeed, h)) continue;
      // The actual generated column (structures included) must also be open;
      // isReachableEntrance checks the pure underground query only.
      let openDepth = 0;
      for (let y = h; y >= WORLD_MIN_Y + 1; y--) {
        const id = blockTypeAt(x, y, z, worldSeed, WORLD_HEIGHT, WORLD_MIN_Y);
        const def = BLOCK_BY_ID[id];
        if (id && def?.solid !== false) break;
        openDepth++;
        if (openDepth >= 12) return { ...e, surfaceY: h, openDepth };
      }
    }
  }
  return null;
}

function floatingSolids(cx, cz) {
  const blocks = chunkEntries(cx, cz);
  const floating = [];
  const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE;
  for (const [k, id] of blocks) {
    const [x, y, z] = k.split(',').map(Number);
    // The y=floor layer is the world floor; it is supported by definition.
    if (y <= WORLD_MIN_Y || BLOCK_BY_ID[id]?.solid !== true) continue;
    const neighbours = [
      [x, y - 1, z], [x, y + 1, z],
      [x - 1, y, z], [x + 1, y, z],
      [x, y, z - 1], [x, y, z + 1],
    ];
    const supported = neighbours.some(([nx, ny, nz]) => {
      const local = nx >= x0 && nx < x0 + CHUNK_SIZE && nz >= z0 && nz < z0 + CHUNK_SIZE;
      const type = local
        ? blocks.get(`${nx},${ny},${nz}`)
        : blockTypeAt(nx, ny, nz, seed, WORLD_HEIGHT, WORLD_MIN_Y);
      return !!type && BLOCK_BY_ID[type]?.solid === true;
    });
    if (!supported) floating.push({ x, y, z, id });
  }
  return floating;
}

function denseChunk(cx, cz) {
  const raw = generateChunk(cx, cz, seed, WORLD_HEIGHT, CHUNK_SIZE, WORLD_MIN_Y);
  const dense = new VoxelChunk(cx, cz, { size: CHUNK_SIZE, height: WORLD_HEIGHT, minY: WORLD_MIN_Y });
  for (const [k, id] of raw.blocks) {
    const [x, y, z] = k.split(',').map(Number);
    dense.set(x, y, z, id);
  }
  return dense;
}

let ok = true;
try {
  const a = chunkEntries(0, 0);
  const b = chunkEntries(0, 0);
  const other = chunkEntries(0, 0, seed ^ 0x5eed);
  const sorted = (map) => [...map.entries()].map(entryKey).sort();
  ok &= check(sorted(a).join('|') === sorted(b).join('|'), 'underground generation is deterministic for the seed', `${a.size} blocks`);
  ok &= check(sorted(a).join('|') !== sorted(other).join('|'), 'a different seed changes the underground', `${other.size} blocks`);

  let outOfRange = 0, unknown = 0, negative = 0;
  for (const [k, id] of a) {
    const y = Number(k.split(',')[1]);
    if (y < WORLD_MIN_Y || y >= WORLD_HEIGHT) outOfRange++;
    if (!knownIds.has(id)) unknown++;
    if (y < 0) negative++;
  }
  ok &= check(outOfRange === 0 && unknown === 0, 'generated voxels stay inside -32..23 and use known block ids', `outOfRange=${outOfRange}, unknown=${unknown}`);
  ok &= check(negative > 1000, 'the chunk contains real negative-y data', `${negative} blocks below y=0`);

  const compact = denseChunk(0, 0).toCompact();
  const deep = compact.deepRle?.length
    ? decodeRLE(compact.deepRle, CHUNK_SIZE * CHUNK_SIZE * -compact.minY)
    : new Uint16Array();
  let decodedNegative = 0;
  for (const v of deep) if (compact.palette[v] && compact.palette[v] !== 'air') decodedNegative++;
  ok &= check(compact.minY === WORLD_MIN_Y && decodedNegative === negative, 'compact chunk payload round-trips negative-y blocks', `minY=${compact.minY}, decoded=${decodedNegative}`);

  const entrance = findEntrance(seed);
  ok &= check(!!entrance && entrance.openDepth >= 12 && entrance.depth >= 12,
    'a reachable surface entrance reaches at least y=-12',
    entrance ? `(${entrance.x},${entrance.z}) type=${entrance.type}, surfaceY=${entrance.surfaceY}, open=${entrance.openDepth}` : 'none found');
  if (entrance) {
    const neighbour = entranceAt(entrance.x + 1, entrance.z, seed);
    ok &= check(!neighbour, 'only the exact entrance column is open', `neighbour=${neighbour ? neighbour.type : 'null'}`);
    ok &= check(undergroundBlockAt(entrance.x, -24, entrance.z, seed, entrance.surfaceY) !== undefined, 'entrance query remains worker-safe', `block=${undergroundBlockAt(entrance.x, -24, entrance.z, seed, entrance.surfaceY)}`);
  }

  const chunkCoords = [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]];
  const floating = chunkCoords.flatMap(([cx, cz]) => floatingSolids(cx, cz).map((v) => ({ cx, cz, ...v })));
  ok &= check(floating.length === 0, 'no floating solid blocks in the sampled underground', `5 chunks, floating=${floating.length}${floating.length ? `, first=${JSON.stringify(floating[0])}` : ''}`);

  const sections = worldSectionRange(WORLD_MIN_Y, WORLD_HEIGHT, SECTION_HEIGHT);
  ok &= check(sections[0] === -4 && sections[sections.length - 1] === 2, 'world sections cover the full -32..23 range', sections.join(','));
  ok &= check(sections.every((sy) => worldSectionForMesh(meshSectionForWorld(sy)) === sy), 'mesh bands translate without colliding with the full-chunk id', `u0..u${meshSectionForWorld(sections[sections.length - 1])}`);

  const dense = denseChunk(0, 0);
  const accessor = makeAccessor({
    dense: {
      size: dense.size, height: dense.height, minY: dense.minY,
      palette: dense.palette, data: dense.data, deepData: dense.deepData,
    },
    seed, height: WORLD_HEIGHT, cx: 0, cz: 0, minY: WORLD_MIN_Y,
  });
  const meshReport = [];
  for (const sy of sections.filter((s) => s < 0)) {
    const y0 = sy * SECTION_HEIGHT, y1 = y0 + SECTION_HEIGHT;
    const result = buildGreedy(0, 0, accessor, WORLD_HEIGHT, WORLD_MIN_Y, false, null, { y0, y1 }, y0);
    let vertices = 0, minY = Infinity, maxY = -Infinity;
    for (const data of Object.values(result)) {
      vertices += data.pos.length / 3;
      for (let i = 1; i < data.pos.length; i += 3) {
        minY = Math.min(minY, data.pos[i]);
        maxY = Math.max(maxY, data.pos[i]);
      }
    }
    meshReport.push({ sy, meshSy: meshSectionForWorld(sy), vertices, minY, maxY });
  }
  ok &= check(meshReport.every((m) => m.vertices > 0 && m.minY >= m.sy * SECTION_HEIGHT && m.maxY <= (m.sy + 1) * SECTION_HEIGHT),
    'all four negative-y sections produce in-band greedy-mesh geometry (boundary faces included)',
    meshReport.map((m) => `s${m.sy}/u${m.meshSy}:${m.vertices}v@y${m.minY}..${m.maxY}`).join(' '));

  const report = {
    ok: !!ok,
    seed,
    world: { minY: WORLD_MIN_Y, maxY: WORLD_HEIGHT - 1, chunkSize: CHUNK_SIZE, sectionHeight: SECTION_HEIGHT },
    blocks: { total: a.size, negative, outOfRange, unknown, compactDeepBlocks: decodedNegative },
    entrance,
    floating: { chunksChecked: chunkCoords.length, count: floating.length, first: floating[0] || null },
    sections,
    meshReport,
    results,
  };
  if (jsonOut) {
    mkdirSync(path.dirname(jsonOut), { recursive: true });
    writeFileSync(jsonOut, `${JSON.stringify(report, null, 2)}\n`);
    console.log(`Wrote ${jsonOut}`);
  }
  console.log(ok ? '\nUNDERGROUND_PASS' : '\nUNDERGROUND_FAIL');
  process.exitCode = ok ? 0 : 1;
} catch (err) {
  console.error('UNDERGROUND_ERROR', err);
  process.exitCode = 1;
}
