import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AuthoritativeServer, updateSnapshotRate, createCapacityController,
} from '../src/engine/net/AuthoritativeServer.js';
import {
  MSG, makeMsg,
  MAX_CLIENTS, MAX_SUBS, SNAPSHOT_HZ, DEGRADED_SNAPSHOT_HZ, BACKPRESSURE_BYTES,
} from '../src/engine/protocol.js';

function makeServer(options = {}) {
  const received = new Map();
  const server = new AuthoritativeServer({ seed: 7, height: 32, blockAt: () => 'air', mobCount: 0, ...options });
  const connect = (id, getBufferedAmount) => {
    received.set(id, []);
    server.connect(id, (msg) => received.get(id)?.push(msg), { getBufferedAmount });
    server.handleMessage(id, makeMsg(MSG.JOIN, { name: id }));
    return server.clients.get(id);
  };
  const messages = (id) => received.get(id) || [];
  const snapshots = (id) => messages(id).filter((m) => m.type === MSG.SNAPSHOT);
  return { server, connect, messages, snapshots };
}

test('capacity constants match the 32-player / 20 Hz target', () => {
  assert.equal(MAX_CLIENTS, 32);
  assert.equal(MAX_SUBS, 64);
  assert.equal(SNAPSHOT_HZ, 20);
  assert.equal(DEGRADED_SNAPSHOT_HZ, 10);
});

test('per-client snapshot rate degrades on backpressure and restores with hysteresis', () => {
  const client = {};
  assert.equal(updateSnapshotRate(client, 0), 20);
  assert.equal(client.snapshotEvery, 1);

  assert.equal(updateSnapshotRate(client, BACKPRESSURE_BYTES + 1), 10);
  assert.equal(client.degraded, true);
  assert.equal(client.snapshotEvery, 2);
  assert.equal(updateSnapshotRate(client, BACKPRESSURE_BYTES + 1), 10, 'stays degraded above threshold');
  assert.equal(updateSnapshotRate(client, BACKPRESSURE_BYTES / 2 - 1), 20, 'recovers below half threshold');
  assert.equal(client.snapshotEvery, 1);
  assert.equal(updateSnapshotRate(client, BACKPRESSURE_BYTES + 1), 10);
  assert.equal(updateSnapshotRate(client, NaN), 20, 'invalid readings are treated as empty');
});

test('adaptive entity cap shrinks under load and recovers one at a time', () => {
  const controller = createCapacityController({ maxEntityUpdates: 32, minEntityUpdates: 4, maxClients: 32 });
  assert.equal(controller.maxEntityUpdates, 32);
  assert.equal(controller.update({ players: 2, tickMs: 2 }), 32, 'healthy ticks keep the cap');
  assert.equal(controller.update({ players: 30, tickMs: 2 }), 24, 'many clients shrink the cap');
  for (let i = 0; i < 8; i++) controller.update({ players: 2, tickMs: 25 });
  assert.equal(controller.maxEntityUpdates, 4, 'slow ticks shrink down to the floor');
  for (let i = 0; i < 19; i++) controller.update({ players: 2, tickMs: 2 });
  assert.equal(controller.maxEntityUpdates, 4, 'needs sustained healthy ticks');
  assert.equal(controller.update({ players: 2, tickMs: 2 }), 5);
  assert.ok(controller.maxEntityUpdates <= 32);
});

test('a backpressured client receives half-rate snapshots while healthy clients stay at 20 Hz', () => {
  const t = makeServer();
  let buffered = 0;
  t.connect('healthy');
  t.connect('slow', () => buffered);
  buffered = BACKPRESSURE_BYTES + 1024;
  for (let i = 0; i < 6; i++) t.server.tick();
  const slowCount = t.snapshots('slow').length;
  const healthyCount = t.snapshots('healthy').length;
  assert.equal(slowCount, 3);
  assert.equal(healthyCount, 6);
  assert.equal(t.server.metrics.degradedClients, 1);

  buffered = 0;
  const before = t.snapshots('slow').length;
  for (let i = 0; i < 6; i++) t.server.tick();
  assert.equal(t.server.metrics.degradedClients, 0);
  assert.ok(t.snapshots('slow').length - before >= 5, 'snapshot rate restored');
  assert.ok(t.server.getMetrics().maxBufferedBytes === 0);
});

test('connection cap rejects clients beyond MAX_CLIENTS with a clear error', () => {
  const received = [];
  const server = new AuthoritativeServer({ seed: 7, height: 32, blockAt: () => 'air', mobCount: 0 });
  for (let i = 0; i < server.options.maxClients; i++) {
    assert.equal(server.connect(`c${i}`, (msg) => received.push(msg)), true);
  }
  assert.equal(server.clients.size, MAX_CLIENTS);
  assert.equal(server.connect('overflow', (msg) => received.push(msg)), false);
  assert.equal(received.at(-1).reason, 'server_full');
  assert.equal(server.clients.size, MAX_CLIENTS);
});

test('health and metrics expose uptime, players, tick rate and PvP counters', () => {
  const t = makeServer({ pvp: true });
  t.connect('a');
  t.connect('b');
  for (let i = 0; i < 3; i++) t.server.tick();

  const health = t.server.getHealth();
  assert.equal(health.ok, true);
  assert.ok(health.uptime >= 0);
  assert.equal(health.players, 2);
  assert.equal(health.clients, 2);
  assert.equal(health.tickRate, 20);
  assert.equal(health.pvp, true);

  const metrics = t.server.getMetrics();
  assert.equal(metrics.players, 2);
  assert.equal(metrics.ticks, 3);
  assert.ok(Number.isFinite(metrics.tickP95Ms));
  assert.ok(metrics.tickP95Ms >= 0);
  assert.equal(metrics.snapshotsSent, 6);
  assert.ok(metrics.entityUpdates >= 0);
  assert.equal(metrics.degradedClients, 0);
  assert.equal(metrics.attacks, 0);
  assert.equal(metrics.hits, 0);
  assert.equal(metrics.kills, 0);
  assert.equal(metrics.errors, 0);
  assert.equal(metrics.maxClients, MAX_CLIENTS);
  assert.equal(metrics.maxSubs, MAX_SUBS);
});
