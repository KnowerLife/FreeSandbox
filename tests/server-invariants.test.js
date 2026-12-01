import test from 'node:test';
import assert from 'node:assert/strict';
import { AuthoritativeServer, applyResumeToClient, normalizeChunkKeys } from '../src/engine/net/AuthoritativeServer.js';
import { MSG, makeMsg } from '../src/engine/protocol.js';

function makeServer(options = {}) {
  const received = new Map();
  const server = new AuthoritativeServer({ seed: 7, height: 32, blockAt: () => 'air', mobCount: 0, ...options });
  const connect = (id) => {
    received.set(id, []);
    server.connect(id, (msg) => received.get(id)?.push(msg));
  };
  const messages = (id) => received.get(id) || [];
  const ofType = (id, type) => messages(id).filter((m) => m.type === type);
  return { server, connect, messages, ofType };
}

function sendInput(server, id, seq, extra = {}) {
  server.handleMessage(id, makeMsg(MSG.INPUT, {
    seq, inputSeq: seq, x: 0, y: 20, z: 0, forward: 1, strafe: 0, jump: false, ...extra,
  }));
}

test('normalizeChunkKeys rejects malformed keys and honours the cap', () => {
  assert.deepEqual(
    normalizeChunkKeys(['0,0', '0,0', 'bad', '1,-2', '-3,4', '', 12, '1.5,2'], 3),
    ['0,0', '1,-2', '-3,4'],
  );
});

test('snapshot ack advances only for inputs actually stepped', () => {
  const { server, connect, ofType } = makeServer();
  connect('c1');
  server.handleMessage('c1', makeMsg(MSG.JOIN, {}));
  sendInput(server, 'c1', 5);
  sendInput(server, 'c1', 6);
  sendInput(server, 'c1', 6); // duplicate seq must not add another step

  server.tick();
  assert.equal(ofType('c1', MSG.SNAPSHOT).at(-1).ackInputSeq, 5);
  server.tick();
  assert.equal(ofType('c1', MSG.SNAPSHOT).at(-1).ackInputSeq, 6);
  server.tick();
  assert.equal(ofType('c1', MSG.SNAPSHOT).at(-1).ackInputSeq, 6);
  assert.equal(server.clients.get('c1').receivedInputSeq, 6);
});

test('chunk subscriptions validate keys and respect the per-client cap', () => {
  const { server, connect, ofType } = makeServer({ maxSubs: 2 });
  connect('c1');
  server.handleMessage('c1', makeMsg(MSG.JOIN, {}));
  server.handleMessage('c1', makeMsg(MSG.CHUNK_SUB, { chunks: ['bad', '', 4, '0,0'] }));
  assert.equal(server.clients.get('c1').subs.size, 1);
  assert.equal(ofType('c1', MSG.CHUNK_DATA).length, 1);

  server.handleMessage('c1', makeMsg(MSG.CHUNK_SUB, { chunks: ['1,0', '2,0', '3,0'] }));
  assert.equal(server.clients.get('c1').subs.size, 2);
  server.handleMessage('c1', makeMsg(MSG.CHUNK_UNSUB, { chunks: ['0,0'] }));
  assert.deepEqual([...server.clients.get('c1').subs], ['1,0']);
});

test('block events reach subscribed clients including the editor', () => {
  const { server, connect, messages, ofType } = makeServer();
  connect('c1'); connect('c2');
  server.handleMessage('c1', makeMsg(MSG.JOIN, {}));
  server.handleMessage('c2', makeMsg(MSG.JOIN, {}));
  sendInput(server, 'c1', 1);
  sendInput(server, 'c2', 1);
  server.handleMessage('c1', makeMsg(MSG.CHUNK_SUB, { chunks: ['0,0'] }));
  server.handleMessage('c2', makeMsg(MSG.CHUNK_SUB, { chunks: ['0,0'] }));

  server.handleMessage('c1', makeMsg(MSG.CMD, { cmd: { type: 'set_block', x: 1, y: 20, z: 1, blockId: 'stone' } }));
  assert.equal(ofType('c1', MSG.EVENT).length, 1);
  assert.equal(ofType('c1', MSG.EVENT)[0].blockId, 'stone');
  assert.equal(ofType('c2', MSG.EVENT).length, 1);
  assert.equal(ofType('c2', MSG.EVENT)[0].blockId, 'stone');
  assert.ok(messages('c1').some((m) => m.type === MSG.ERROR) === false);
});

test('resume restores player, ack and interest while dropping stale input', () => {
  const { server, connect } = makeServer();
  connect('ws-new');
  const client = server.clients.get('ws-new');
  client.player = { x: 0, y: 24, z: 0 };
  client.inputQueue.push({ seq: 1 }, { seq: 2 });
  client.lastInputSeq = 1;
  client.receivedInputSeq = 1;
  const applied = applyResumeToClient(client, {
    player: { x: 12, y: 15, z: -4, yaw: 1.5 },
    ackInputSeq: 9,
    chunks: ['0,0', '0,0', 'bad', '1,0', '2,0', '3,0'],
  }, 2);
  assert.equal(applied, true);
  assert.equal(client.player.x, 12);
  assert.equal(client.player.yaw, 1.5);
  assert.equal(client.lastInputSeq, 9);
  assert.equal(client.receivedInputSeq, 9);
  assert.equal(client.inputQueue.length, 0);
  assert.deepEqual([...client.subs], ['0,0', '1,0']);
  assert.equal(applyResumeToClient(client, null), false);
});

test('repeated JOIN messages do not duplicate the player entity', () => {
  const { server, connect, ofType } = makeServer();
  connect('c1');
  server.handleMessage('c1', makeMsg(MSG.JOIN, {}));
  server.handleMessage('c1', makeMsg(MSG.JOIN, {}));
  sendInput(server, 'c1', 1);
  server.tick();
  const players = [...server.entities.values()].filter((e) => e.kind === 'player' && e.id === 'player:c1');
  assert.equal(players.length, 1);
  // One on connect, one per JOIN; never a second player entity.
  assert.equal(ofType('c1', MSG.WELCOME).length, 3);
});

test('entity spawn and despawn follow chunk interest and exclude the local player', () => {
  const { server, connect, ofType } = makeServer();
  connect('c1');
  server.handleMessage('c1', makeMsg(MSG.JOIN, {}));
  sendInput(server, 'c1', 1);
  server.handleMessage('c1', makeMsg(MSG.CHUNK_SUB, { chunks: ['0,0'] }));
  server.entities.set('mob:test', {
    id: 'mob:test', kind: 'mob', type: 'pig', ownerId: null,
    x: 8, y: 24, z: 8, yaw: 0, pitch: 0,
  });

  server.tick();
  assert.equal(ofType('c1', MSG.ENTITY_SPAWN).filter((m) => m.entity.id === 'mob:test').length, 1);
  assert.equal(ofType('c1', MSG.ENTITY_SPAWN).filter((m) => m.entity.id === 'player:c1').length, 0);

  server.entities.get('mob:test').x = 100;
  server.entities.get('mob:test').z = 100;
  server.tick();
  assert.equal(ofType('c1', MSG.ENTITY_DESPAWN).filter((m) => m.id === 'mob:test').length, 1);
});
