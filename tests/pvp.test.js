import test from 'node:test';
import assert from 'node:assert/strict';
import { AuthoritativeServer, validateAttack, hasLineOfSight } from '../src/engine/net/AuthoritativeServer.js';
import { MSG, makeMsg, CMD, PVP, PVP_EVENT, makeAttackCmd } from '../src/engine/protocol.js';

function makePvpServer(options = {}) {
  const received = new Map();
  let now = 1000;
  const server = new AuthoritativeServer({
    seed: 7, height: 32, blockAt: () => 'air', mobCount: 0, pvp: true, ...options,
  });
  server.clock = () => now;
  const connect = (id) => {
    received.set(id, []);
    server.connect(id, (msg) => received.get(id)?.push(msg));
    server.handleMessage(id, makeMsg(MSG.JOIN, { name: id }));
    return server.clients.get(id);
  };
  const messages = (id) => received.get(id) || [];
  const events = (id) => messages(id).filter((m) => m.type === MSG.EVENT);
  const errors = (id) => messages(id).filter((m) => m.type === MSG.ERROR);
  const place = (client, x, y, z) => Object.assign(client.player, { x, y, z, vx: 0, vy: 0, vz: 0 });
  const attack = (from, targetId) => {
    server.handleMessage(from, makeMsg(MSG.CMD, { cmd: makeAttackCmd(targetId) }));
  };
  return { server, connect, messages, events, errors, place, attack,
    setNow: (value) => { now = value; } };
}

test('attack protocol helper emits the CMD shape the server handles', () => {
  assert.deepEqual(makeAttackCmd('ws-42'), { type: CMD.ATTACK, targetId: 'ws-42' });
  assert.deepEqual(makeAttackCmd(), { type: CMD.ATTACK });
});

test('PvP is inert by default: no damage, events or errors', () => {
  const t = makePvpServer({ pvp: false });
  const a = t.connect('a'), b = t.connect('b');
  t.place(a, 0, 20, 0);
  t.place(b, 1, 20, 0);
  t.attack('a', 'b');
  assert.equal(t.events('a').length, 0);
  assert.equal(t.events('b').length, 0);
  assert.equal(t.errors('a').length, 0);
  assert.equal(a.health, PVP.MAX_HEALTH);
  assert.equal(b.health, PVP.MAX_HEALTH);
  assert.equal(t.server.metrics.attacks, 0);
});

test('attacks reject unjoined targets, self-targets and out-of-range targets', () => {
  const t = makePvpServer();
  const a = t.connect('a'), b = t.connect('b');
  t.connect('spectator');
  t.server.clients.get('spectator').player = null; // connected but not joined
  t.place(a, 0, 20, 0);
  t.place(b, 3.6, 20, 0);

  t.attack('a', 'spectator');
  assert.equal(t.errors('a').at(-1).reason, 'player_unknown');
  t.attack('a', 'a');
  assert.equal(t.errors('a').at(-1).reason, 'self_target');
  t.attack('a', 'missing');
  assert.equal(t.errors('a').at(-1).reason, 'player_unknown');
  t.attack('a', 'b');
  assert.equal(t.errors('a').at(-1).reason, 'too_far');
  assert.equal(b.health, PVP.MAX_HEALTH);
  assert.equal(t.server.metrics.hits, 0);
  assert.equal(validateAttack({
    attacker: a, target: b, getBlock: () => 'air', now: 1000,
  }).reason, 'too_far');
});

test('cooldown is per attacker and invulnerability is per target', () => {
  const t = makePvpServer();
  const a = t.connect('a'), b = t.connect('b'), c = t.connect('c');
  t.place(a, 0, 20, 0);
  t.place(b, 1, 20, 0);
  t.place(c, 0, 20, 1);

  t.attack('a', 'b');
  assert.equal(b.health, PVP.MAX_HEALTH - PVP.DAMAGE);
  assert.equal(t.events('b')[0].event, PVP_EVENT.HIT);

  t.setNow(1100); // still inside target invulnerability, different attacker
  t.attack('c', 'b');
  assert.equal(t.errors('c').at(-1).reason, 'target_invulnerable');
  assert.equal(b.health, PVP.MAX_HEALTH - PVP.DAMAGE);

  t.attack('a', 'b'); // attacker is still cooling down
  assert.equal(t.errors('a').at(-1).reason, 'attack_cooldown');

  t.setNow(1600); // 0.6 s after a's hit, 0.5 s after b's hit
  t.attack('a', 'b');
  assert.equal(t.events('b').filter((e) => e.event === PVP_EVENT.HIT).length, 2);
  assert.equal(b.health, PVP.MAX_HEALTH - PVP.DAMAGE * 2);
});

test('line of sight blocks solid and unknown voxels, water does not', () => {
  const wall = (x, y, z) => (x === 1 && y === 20 && z === 0 ? 'stone' : 'air');
  const unknown = (x, y, z) => (x === 1 && y === 20 && z === 0 ? 'mystery_block' : 'air');
  const from = { x: 0, y: 20, z: 0 }, to = { x: 2, y: 20, z: 0 };
  assert.equal(hasLineOfSight(from, to, wall), false);
  assert.equal(hasLineOfSight(from, to, unknown), false); // conservative on unknown ids
  assert.equal(hasLineOfSight(from, to, () => 'air'), true);
  assert.equal(hasLineOfSight(from, to, (x, y, z) => (x === 1 ? 'water' : 'air')), true);

  const t = makePvpServer({ blockAt: wall });
  const a = t.connect('a'), b = t.connect('b');
  t.place(a, 0, 20, 0);
  t.place(b, 2, 20, 0);
  t.attack('a', 'b');
  assert.equal(t.errors('a').at(-1).reason, 'no_line_of_sight');
  assert.equal(b.health, PVP.MAX_HEALTH);
});

test('a hit emits pvp_hit with ids/health/position; a kill emits pvp_kill and respawns without drops', () => {
  const t = makePvpServer();
  const a = t.connect('a'), b = t.connect('b');
  t.place(a, 0, 20, 0);
  Object.assign(b.player, { x: 1, y: 20, z: 0 });
  b.spawn = { x: 5, y: 21, z: -3 };
  b.health = PVP.DAMAGE;
  const entitiesBefore = t.server.entities.size;

  t.attack('a', 'b');
  const hit = t.events('a').find((e) => e.event === PVP_EVENT.HIT);
  const kill = t.events('a').find((e) => e.event === PVP_EVENT.KILL);
  assert.ok(hit);
  assert.deepEqual([hit.attackerId, hit.targetId], ['a', 'b']);
  assert.equal(hit.damage, PVP.DAMAGE);
  assert.equal(hit.health, 0);
  assert.deepEqual([hit.x, hit.y, hit.z], [1, 20, 0]);
  assert.ok(kill);
  assert.equal(kill.keepInventory, true);
  assert.equal(t.server.metrics.hits, 1);
  assert.equal(t.server.metrics.kills, 1);

  assert.equal(b.health, PVP.MAX_HEALTH);
  assert.deepEqual([b.player.x, b.player.y, b.player.z], [5, 21, -3]);
  assert.equal(b.player.vx, 0);
  assert.equal(b.invulnerableUntil, 1000 + PVP.INVULNERABILITY_MS);
  assert.equal(t.server.entities.size, entitiesBefore, 'death must not spawn drop entities');
  // Events are forwarded to both participants, not just the attacker.
  assert.equal(t.events('b').filter((e) => e.event === PVP_EVENT.KILL).length, 1);
});

test('entity id and session id both resolve as attack targets', () => {
  const t = makePvpServer();
  const a = t.connect('a'), b = t.connect('b');
  b.sessionId = 'session-b';
  t.place(a, 0, 20, 0);
  t.place(b, 1, 20, 0);
  t.attack('a', 'player:b');
  assert.equal(b.health, PVP.MAX_HEALTH - PVP.DAMAGE);
  t.setNow(1700);
  t.attack('a', 'session-b');
  assert.equal(b.health, PVP.MAX_HEALTH - PVP.DAMAGE * 2);
});
