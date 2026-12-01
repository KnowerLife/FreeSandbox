#!/usr/bin/env node
/**
 * Minimal authoritative voxel server skeleton.
 * No external deps: uses Node ws? no, so provide HTTP + WebSocket-less fallback note.
 * For real deployment, swap transport to ws/uWebSockets.js.
 */
import http from 'node:http';
import { WorldState } from '../src/engine/world/WorldState.js';
import { Simulation } from '../src/engine/sim/Simulation.js';
import { generateChunk } from '../src/world/generate.js';
import { VoxelChunk } from '../src/engine/voxel/VoxelChunk.js';
import { WORLD_MIN_Y } from '../src/core/constants.js';
import { MSG, decode, encode, makeMsg } from '../src/engine/protocol.js';

function makeChunk(cx, cz, seed, height, size) {
  const legacy = generateChunk(cx, cz, seed, height, size, WORLD_MIN_Y);
  const c = new VoxelChunk(cx, cz, { size, height, minY: WORLD_MIN_Y });
  for (const [k, id] of legacy.blocks.entries()) {
    const [x, y, z] = k.split(',').map(Number);
    c.set(x, y, z, id);
  }
  c.minY = WORLD_MIN_Y;
  c.dirty = false;
  return c;
}

const world = new WorldState({ seed: 1337, generator: makeChunk });
const sim = new Simulation({ world, tickRate: 20 });
const clients = new Map(); // id -> {res, lastSeen}

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, tick: world.tick, clients: clients.size }));
    return;
  }
  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('FreeSandbox voxel server skeleton. Use WebSocket transport in production; this process validates world/sim modules.\n');
});

setInterval(() => sim.step(0.05), 50);

server.listen(Number(process.env.PORT || 8787), () => {
  console.log(`[server] listening on :${server.address().port} tick=${world.tick}`);
});
