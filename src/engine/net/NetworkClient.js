import { MSG, CMD } from '../protocol.js?v=148a';

export class NetworkClient {
  constructor(transport, opts = {}) {
    this.transport = transport; // send(type,payload), onMessage(fn), connect(), close()
    this.seq = 0;
    this.ackInputSeq = 0;
    this.handlers = new Set();
    this.connected = false;
    this.desired = false;
    this.sessionId = opts.sessionId || null;
    this.reconnect = opts.reconnect !== false;
    this.reconnectDelay = 500;
    this._reconnectTimer = null;
    this._unsubTransport = null;
  }

  on(fn) { this.handlers.add(fn); return () => this.handlers.delete(fn); }
  emit(msg) { for (const fn of this.handlers) try { fn(msg); } catch {} }

  connect(opts = {}) {
    if (typeof opts.sessionId === 'string') this.sessionId = opts.sessionId;
    this.desired = true;
    if (!this._unsubTransport) this._unsubTransport = this.transport.onMessage((msg) => this._onMessage(msg));
    this.transport.connect();
  }

  _onMessage(msg) {
    if (!msg) return;
    if (msg.type === 'transport_open') {
      this.connected = true;
      this.reconnectDelay = 500;
      // JOIN used to be sent before the WebSocket opened, so a dropped frame
      // made session resume and interest setup unreachable on the first try.
      this.send(MSG.JOIN, { sessionId: this.sessionId });
      return;
    }
    if (msg.type === 'transport_close') {
      this.connected = false;
      this._scheduleReconnect();
      return;
    }
    if (msg.type === MSG.WELCOME && msg.clientId) {
      // A resumed session reports the saved player id; entity ownership uses
      // the live server connection id, so prefer that when it is supplied.
      this.transport.id = msg.serverClientId || msg.clientId;
    }
    if (msg.type === MSG.SNAPSHOT) this.ackInputSeq = msg.ackInputSeq || this.ackInputSeq;
    this.emit(msg);
  }

  _scheduleReconnect() {
    if (!this.desired || !this.reconnect || this._reconnectTimer) return;
    const delay = this.reconnectDelay;
    this.reconnectDelay = Math.min(8000, Math.round(delay * 1.7));
    this._reconnectTimer = setTimeout(() => {
      this._reconnectTimer = null;
      if (!this.desired) return;
      try { this.transport.connect(); } catch {}
    }, delay);
    this._reconnectTimer.unref?.();
  }

  send(type, payload = {}) { return this.transport.send(type, { ...payload, seq: ++this.seq }); }

  // Keep the wire seq and the prediction ack seq identical. The old version
  // stamped inputSeq with the *previous* seq while send() incremented again,
  // so reconciliation could never match a snapshot ack to a pending input.
  sendInput(input) {
    const seq = ++this.seq;
    return this.transport.send(MSG.INPUT, { ...input, seq, inputSeq: seq });
  }

  sendCmd(cmd) { return this.send(MSG.CMD, { cmd }); }
  sendEdit({ action, x, y, z, type } = {}) {
    const blockId = action === 'break' ? null : (type ?? null);
    return this.sendCmd({ type: CMD.SET_BLOCK, x: x | 0, y: y | 0, z: z | 0, blockId });
  }
  subscribeChunks(chunks) { return this.send(MSG.CHUNK_SUB, { chunks }); }
  close() {
    this.desired = false;
    this.connected = false;
    if (this._reconnectTimer) clearTimeout(this._reconnectTimer);
    this._reconnectTimer = null;
    this._unsubTransport?.();
    this._unsubTransport = null;
    this.transport.close?.();
  }
}
