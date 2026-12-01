import test from 'node:test';
import assert from 'node:assert/strict';
import { createReconciler } from '../src/engine/net/Reconciliation.js';
import { createInterest } from '../src/engine/net/Interest.js';
import { createRateLimiter, validateEdit, authenticate } from '../src/engine/net/Validation.js';
import { SessionStore, createSessionStore, SNAPSHOT_VERSION } from '../src/engine/net/SessionStore.js';
import { encodeBinary, decodeBinary } from '../src/engine/net/BinaryProtocol.js';

// Deterministic 2D motion stands in for the game's fixed-step player sim.
const move = (state, input) => ({ x: state.x + input.dx, y: state.y + input.dy });

function recordInputs(reconciler, count, startSeq = 1) {
  let predicted = { x: 0, y: 0 };
  for (let seq = startSeq; seq < startSeq + count; seq++) {
    const input = { dx: 1, dy: 0, seq };
    predicted = move(predicted, input);
    reconciler.recordInput(seq, input, predicted);
  }
  return predicted;
}

// ---------------------------------------------------------------- Reconciliation

test('reconcile replays unacked inputs from an authoritative state and reports correction', () => {
  const r = createReconciler({ applyInput: move });
  const predicted = recordInputs(r, 4);
  assert.deepEqual(predicted, { x: 4, y: 0 });
  assert.equal(r.pendingCount, 4);

  // Server says the player actually moved differently by seq 2.
  r.recordServerState(2, { x: 5, y: 1 });
  const result = r.reconcile({ x: 4, y: 0 });
  assert.deepEqual(result, { state: { x: 7, y: 1 }, replayedCount: 2, corrected: true });
  assert.equal(r.pendingCount, 2);
});

test('reconcile with no server snapshot leaves the predicted state alone', () => {
  const r = createReconciler({ applyInput: move });
  recordInputs(r, 3);
  assert.deepEqual(r.reconcile({ x: 3, y: 0 }), {
    state: { x: 3, y: 0 }, replayedCount: 0, corrected: false,
  });
  assert.equal(r.pendingCount, 3);
});

test('stale and duplicate server acks are ignored (never rewind or double-replay)', () => {
  const r = createReconciler({ applyInput: move });
  recordInputs(r, 6);
  r.recordServerState(4, { x: 4, y: 0 });
  r.recordServerState(2, { x: -100, y: -100 }); // out-of-order/older ack
  r.recordServerState(4, { x: 99, y: 99 });     // duplicate ack with different state
  assert.deepEqual(r.reconcile({ x: 6, y: 0 }), {
    state: { x: 6, y: 0 }, replayedCount: 2, corrected: false,
  });
  assert.equal(r.pendingCount, 2);
});

test('a fully acked reconciler snaps to authority and clears pending inputs', () => {
  const r = createReconciler({ applyInput: move });
  recordInputs(r, 2);
  r.recordServerState(2, { x: 9, y: 3 });
  assert.deepEqual(r.reconcile({ x: 2, y: 0 }), {
    state: { x: 9, y: 3 }, replayedCount: 0, corrected: true,
  });
  assert.equal(r.pendingCount, 0);
  assert.equal(r.getPendingCount(), 0);
});

test('duplicate input sequences are not replayed twice', () => {
  const r = createReconciler({ applyInput: move });
  r.recordInput(1, { dx: 1, dy: 0 }, { x: 1, y: 0 });
  r.recordInput(1, { dx: 5, dy: 0 }, { x: 5, y: 0 });
  assert.equal(r.pendingCount, 1);
  r.recordServerState(1, { x: 1, y: 0 });
  assert.deepEqual(r.reconcile({ x: 5, y: 0 }), {
    state: { x: 1, y: 0 }, replayedCount: 0, corrected: false,
  });
});

// ---------------------------------------------------------------- Interest

test('interest diffs chunk entry, duplicate updates and chunk exit', () => {
  const interest = createInterest(3);
  assert.deepEqual(interest.update('alice', ['0,0', '1,0']), {
    subscribe: ['0,0', '1,0'], unsubscribe: [],
  });
  assert.equal(interest.radiusChunks, 3);
  assert.deepEqual(interest.update('alice', ['0,0', '1,0']), { subscribe: [], unsubscribe: [] });

  assert.deepEqual(interest.update('alice', ['1,0', '2,0']), {
    subscribe: ['2,0'], unsubscribe: ['0,0'],
  });
  assert.deepEqual(interest.update('alice', []), {
    subscribe: [], unsubscribe: ['1,0', '2,0'],
  });
});

test('interest deduplicates keys and tracks players independently', () => {
  const interest = createInterest(2);
  assert.deepEqual(interest.update('alice', ['0,0', '0,0', '1,0']), {
    subscribe: ['0,0', '1,0'], unsubscribe: [],
  });
  assert.deepEqual(interest.update('bob', ['0,0']), { subscribe: ['0,0'], unsubscribe: [] });
  assert.deepEqual(interest.update('alice', ['0,0']), { subscribe: [], unsubscribe: ['1,0'] });
  assert.deepEqual(interest.update('bob', []), { subscribe: [], unsubscribe: ['0,0'] });
  assert.equal(interest.removePlayer('alice'), true);
  assert.equal(interest.removePlayer('alice'), false);
});

// ---------------------------------------------------------------- Validation

test('rate limiter enforces max per sliding window and isolates keys', () => {
  const limiter = createRateLimiter({ max: 2, windowMs: 1000 });
  assert.equal(limiter.allow('alice', 100), true);
  assert.equal(limiter.allow('alice', 200), true);
  assert.equal(limiter.allow('alice', 300), false);
  assert.equal(limiter.allow('bob', 300), true);
  assert.equal(limiter.allow('alice', 1100), true); // first two stamps expired
  assert.equal(limiter.allow('alice', NaN), false);
  limiter.reset('alice');
  assert.equal(limiter.allow('alice', 1100), true);
});

test('validateEdit checks bounds, block ids, distance and cooldown', () => {
  const bounds = { minX: -100, maxX: 100, minY: 0, maxY: 24, minZ: -100, maxZ: 100 };
  const allowedBlocks = new Set(['air', 'stone', 'dirt']);
  const opts = { bounds, allowedBlocks, maxDistance: 6, cooldownMs: 100, now: 1000 };
  const player = { x: 0, y: 10, z: 0 };

  const edit = { x: 1, y: 10, z: 0, from: 'stone', to: 'dirt', player };
  assert.deepEqual(validateEdit(edit, opts), { ok: true, lastEditAt: 1000 });
  assert.equal(player.lastEditAt, 1000);

  assert.equal(validateEdit({ ...edit, x: 101, player: { x: 0, y: 10, z: 0 } }, opts).reason, 'out_of_bounds');
  assert.equal(validateEdit({ ...edit, x: 1.5, player: { x: 0, y: 10, z: 0 } }, opts).reason, 'bad_coords');
  assert.equal(validateEdit({ ...edit, to: 'bedrock', player: { x: 0, y: 10, z: 0 } }, opts).reason, 'disallowed_block');
  assert.equal(validateEdit({ ...edit, x: 20, player: { x: 0, y: 10, z: 0 } }, opts).reason, 'too_far');
  assert.equal(validateEdit({ ...edit, player: null }, opts).reason, 'player_unknown');

  assert.equal(validateEdit(edit, { ...opts, now: 1050 }).reason, 'cooldown');
  assert.equal(validateEdit(edit, { ...opts, now: 1100 }).ok, true); // now measured from last success
});

test('authenticate resolves tokens from Maps/objects and rejects mismatches', () => {
  const registry = new Map([
    ['alice', 'secret-a'],
    ['bob', { token: 'secret-b', active: false }],
  ]);
  assert.equal(authenticate('secret-a', registry), 'alice');
  assert.equal(authenticate('secret-b', registry), null); // inactive entry
  assert.equal(authenticate('wrong', registry), null);
  assert.equal(authenticate(undefined, registry), null);
  assert.equal(authenticate('secret-a', {}), null);
  assert.equal(authenticate('secret-a', { carol: 'secret-c' }), null);
  assert.equal(authenticate('secret-c', { carol: 'secret-c' }), 'carol');
  assert.equal(authenticate('x', { dave: 123 }), null); // malformed entry never throws
});

// ---------------------------------------------------------------- SessionStore

test('session store saves/loads isolated snapshots with schema versioning', () => {
  const store = createSessionStore();
  assert.equal(SNAPSHOT_VERSION, 1);
  const snapshot = {
    player: { x: 1, y: 2, z: 3, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0 },
    lastInputSeq: 7,
    tick: 42,
    chunks: ['0,0'],
  };
  assert.equal(store.saveSession('alice', snapshot), true);
  const loaded = store.loadSession('alice');
  assert.equal(loaded.version, SNAPSHOT_VERSION);
  assert.equal(loaded.playerId, 'alice');
  assert.equal(loaded.player.x, 1);
  assert.equal(loaded.lastInputSeq, 7);
  assert.equal(typeof loaded.updatedAt, 'number');

  loaded.player.x = 99; // callers cannot mutate stored state
  assert.equal(store.loadSession('alice').player.x, 1);

  const packet = store.makeResumePacket('alice', { tick: 50, seed: 1337 });
  assert.equal(packet.type, 'welcome');
  assert.equal(packet.v, 2);
  assert.equal(packet.clientId, 'alice');
  assert.equal(packet.resume, true);
  assert.equal(packet.tick, 50);
  assert.equal(packet.seed, 1337);
  assert.equal(packet.ackInputSeq, 7);
  assert.deepEqual(packet.player, store.loadSession('alice').player);
  assert.deepEqual(packet.chunks, ['0,0']);
   const live = store.makeResumePacket('alice', { tick: 51, seed: 1337, serverClientId: 'ws-42' });
   assert.equal(live.serverClientId, 'ws-42');
   assert.equal(live.clientId, 'alice');
});

test('session store rejects invalid snapshots, migrates legacy ones and clears sessions', () => {
  const store = new SessionStore();
  assert.equal(store.saveSession('bad', { player: { x: NaN, y: 0, z: 0 } }), false);
  assert.equal(store.saveSession('bad', { player: { x: 1, y: 0, z: 0 }, version: 99 }), false);
  assert.equal(store.loadSession('bad'), null);
  assert.equal(store.makeResumePacket('bad'), null);

  assert.equal(store.saveSession('legacy', { version: 0, pos: [4, 5, 6], lastInputSeq: 3 }), true);
  const migrated = store.loadSession('legacy');
  assert.equal(migrated.version, SNAPSHOT_VERSION);
  assert.equal(migrated.player.x, 4);
  assert.equal(migrated.player.y, 5);
  assert.equal(migrated.player.z, 6);

  assert.equal(store.clearSession('legacy'), true);
  assert.equal(store.clearSession('legacy'), false);
  assert.equal(store.loadSession('legacy'), null);
});

// ---------------------------------------------------------------- BinaryProtocol

test('binary codec round-trips the small message subset', () => {
  const input = {
    v: 2, type: 'input', seq: 7, t: 1000,
    forward: 0.25, strafe: -0.5, jump: true, yaw: 1.5, pitch: -0.75,
  };
  assert.deepEqual(decodeBinary(encodeBinary(input)), input);

  const ping = { v: 2, type: 'ping', seq: 1, t: 2, now: 1234, tick: 56 };
  assert.deepEqual(decodeBinary(encodeBinary(ping)), ping);
  const pong = { v: 2, type: 'pong', seq: 2, t: 3, now: 5678, tick: 78 };
  assert.deepEqual(decodeBinary(encodeBinary(pong)), pong);

  const snapshot = {
    v: 2, type: 'snapshot', seq: 9, t: 1234, tick: 55,
    ackInputSeq: 7, players: 2,
    player: { x: 1.5, y: 2.25, z: -3.5, vx: 0.5, vy: -1, vz: 0, yaw: 0.25, pitch: 0 },
  };
  assert.deepEqual(decodeBinary(encodeBinary(snapshot)), snapshot);
});

test('binary codec rejects unsupported messages and malformed frames', () => {
  assert.equal(encodeBinary({ type: 'error', reason: 'nope' }), null);
  const frame = encodeBinary({ v: 2, type: 'ping', seq: 1, t: 2, now: 3, tick: 4 });
  assert.ok(frame instanceof Uint8Array);
  assert.equal(decodeBinary(frame.subarray(0, frame.length - 1)), null);
  const badVersion = Uint8Array.from(frame);
  badVersion[0] = 99;
  assert.equal(decodeBinary(badVersion), null);
  assert.equal(decodeBinary(new Uint8Array(0)), null);
});
