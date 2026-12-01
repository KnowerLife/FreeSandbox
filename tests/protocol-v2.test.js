import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PROTOCOL_VERSION, MSG, makeMsg, makeEntityPacket, equipmentSignature,
} from '../src/engine/protocol.js';
import { encodeBinary, decodeBinary } from '../src/engine/net/BinaryProtocol.js';

test('protocol messages are stamped with version 2', () => {
  assert.equal(PROTOCOL_VERSION, 2);
  const msg = makeMsg(MSG.SNAPSHOT, { tick: 12 });
  assert.equal(msg.v, 2);
  assert.equal(msg.type, MSG.SNAPSHOT);
  assert.equal(msg.tick, 12);
  assert.equal(typeof msg.t, 'number');
});

test('entity packets preserve signed y and add mob/ai fields', () => {
  const packet = makeEntityPacket({
    id: 'mob:1', kind: 'mob', type: 'cave_slime', ownerId: null,
    x: 3.25, y: -18.5, z: -7.75, yaw: 0.5, pitch: 0,
    mobType: 'cave_slime', aiState: 'chase', hp: 8.25,
  });
  assert.equal(packet.y, -18.5);
  assert.equal(packet.mobType, 'cave_slime');
  assert.equal(packet.aiState, 'chase');
  assert.equal(packet.hp, 8.25);
});

test('equipment is sent on change only', () => {
  const entity = {
    id: 'player:alice', kind: 'player', type: 'player', ownerId: 'alice',
    x: 0, y: -4, z: 0, yaw: 0, pitch: 0,
    equipment: { head: 'iron_helmet', weapon: 'stone_sword' },
  };
  const first = makeEntityPacket(entity, null);
  assert.deepEqual(first.equipment, entity.equipment);
  const unchanged = makeEntityPacket(entity, entity);
  assert.equal('equipment' in unchanged, false);
  const changed = makeEntityPacket(entity, { equipment: { head: 'iron_helmet', weapon: 'wood_sword' } });
  assert.equal(changed.equipment.weapon, 'stone_sword');
  assert.equal(equipmentSignature({ b: '2', a: '1' }), 'a:1|b:2');
});

test('binary codec emits v2 and accepts legacy v1 frames', () => {
  const frame = encodeBinary(makeMsg(MSG.PING, { now: 10, tick: 2 }));
  assert.equal(frame[0], 2);
  const decoded = decodeBinary(frame);
  assert.equal(decoded.v, 2);
  assert.equal(decoded.type, MSG.PING);
  assert.equal(decoded.now, 10);

  const legacy = Uint8Array.from(frame);
  legacy[0] = 1;
  assert.equal(decodeBinary(legacy).v, 1);
  legacy[0] = 99;
  assert.equal(decodeBinary(legacy), null);
});
