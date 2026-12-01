/**
 * Transport adapters share a tiny interface:
 * connect(), close(), send(type,payload), onMessage(fn)
 */

export class LocalLoopbackTransport {
  constructor(server, clientId) {
    this.server = server;
    this.clientId = clientId;
    this.listeners = new Set();
    this.connected = false;
  }
  onMessage(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  connect() {
    if (this.connected) return;
    this.connected = true;
    this.server.connect(this.clientId, (msg) => { for (const fn of this.listeners) fn(msg); });
  }
  send(type, payload = {}) {
    if (!this.connected) return false;
    this.server.handleMessage(this.clientId, { type, ...payload });
    return true;
  }
  close() { if (!this.connected) return; this.connected = false; this.server.disconnect(this.clientId); }
}

export class WebSocketTransport {
  constructor(url) {
    this.url = url;
    this.ws = null;
    this.listeners = new Set();
  }
  onMessage(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  connect() {
    if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) return;
    this.ws = new WebSocket(this.url);
    this.ws.addEventListener('message', (ev) => {
      let msg = ev.data;
      if (typeof msg === 'string') { try { msg = JSON.parse(msg); } catch { return; } }
      for (const fn of this.listeners) fn(msg);
    });
  }
  send(type, payload = {}) {
    if (!this.ws || this.ws.readyState !== 1) return false;
    this.ws.send(JSON.stringify({ type, ...payload }));
    return true;
  }
  close() { try { this.ws?.close(); } catch {} }
}
