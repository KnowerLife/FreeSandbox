import test from 'node:test';
import assert from 'node:assert/strict';
import { NetworkClient } from '../src/engine/net/NetworkClient.js';
import { MSG } from '../src/engine/protocol.js';

class FakeTransport {
  constructor() {
    this.listeners = new Set();
    this.sent = [];
    this.id = null;
    this.connects = 0;
    this.closed = false;
  }
  onMessage(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(msg) { for (const fn of this.listeners) fn(msg); }
  connect() { this.connects++; this.emit({ type: 'transport_open' }); }
  send(type, payload) { this.sent.push({ type, payload }); return true; }
  close() { this.closed = true; this.emit({ type: 'transport_close' }); }
}

test('JOIN is sent by the client on transport_open and carries the session id', () => {
  const transport = new FakeTransport();
  const client = new NetworkClient(transport, { reconnect: false });
  client.connect({ sessionId: 'session-1' });
  assert.equal(client.connected, true);
  assert.equal(transport.sent.length, 1);
  assert.equal(transport.sent[0].type, MSG.JOIN);
  assert.equal(transport.sent[0].payload.sessionId, 'session-1');
  assert.equal(transport.sent[0].payload.seq, 1);
  client.close();
});

test('sendInput uses one sequence for both seq and inputSeq', () => {
  const transport = new FakeTransport();
  const client = new NetworkClient(transport, { reconnect: false });
  client.connect();
  client.sendInput({ forward: 1, y: 4 });
  assert.equal(client.seq, 2); // JOIN took seq 1
  const input = transport.sent.at(-1);
  assert.equal(input.type, MSG.INPUT);
  assert.equal(input.payload.seq, input.payload.inputSeq);
  assert.equal(input.payload.seq, 2);
  assert.equal(input.payload.forward, 1);
  client.close();
});

test('WELCOME prefers the live server connection id over a resumed session id', () => {
  const transport = new FakeTransport();
  const client = new NetworkClient(transport, { reconnect: false });
  client.connect();
  transport.emit({ type: MSG.WELCOME, clientId: 'session-9', serverClientId: 'ws-42' });
  assert.equal(transport.id, 'ws-42');
  client.close();
});

test('reconnect sends exactly one JOIN per transport open without duplicate handlers', () => {
  const transport = new FakeTransport();
  const client = new NetworkClient(transport, { reconnect: false });
  client.connect({ sessionId: 's1' });
  assert.equal(transport.listeners.size, 1);
  transport.emit({ type: 'transport_close' });
  // Manual reconnect for a deterministic test (reconnect timer is covered above).
  transport.connect();
  assert.equal(transport.sent.filter((m) => m.type === MSG.JOIN).length, 2);
  assert.deepEqual(transport.sent.map((m) => m.payload.seq), [1, 2]);
  assert.equal(transport.listeners.size, 1);
  client.close();
});

test('transport close schedules reconnect and close() cancels it', () => {
  const transport = new FakeTransport();
  const client = new NetworkClient(transport);
  client.connect();
  transport.emit({ type: 'transport_close' });
  assert.equal(client.connected, false);
  assert.ok(client._reconnectTimer);
  client.close();
  assert.equal(client._reconnectTimer, null);
  assert.equal(client.desired, false);
});
