import { makeMsg } from '../protocol.js?v=148a';

export function createLoopbackPair(server, clientId = `local-${Math.random().toString(36).slice(2)}`) {
  const clientListeners = new Set();
  const client = {
    id: clientId,
    connected: false,
    onMessage(fn) { clientListeners.add(fn); return () => clientListeners.delete(fn); },
    connect() {
      this.connected = true;
      server.connect(clientId, (msg) => { for (const fn of clientListeners) fn(msg); });
      // The NetworkClient owns JOIN now so it is stamped with a sequence and
      // can carry the session id on reconnect just like the WS transport.
      for (const fn of clientListeners) fn({ type: 'transport_open' });
    },
    send(type, payload = {}) {
      if (!this.connected) return false;
      server.handleMessage(clientId, makeMsg(type, payload));
      return true;
    },
    close() { this.connected = false; server.disconnect(clientId); },
  };
  return client;
}
