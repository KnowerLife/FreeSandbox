import { encode, makeMsg } from '../protocol.js?v=148a';

export class WsBrowserTransport {
  constructor(url, opts = {}) {
    this.url = url;
    this.ws = null;
    this.listeners = new Set();
    this.queue = [];
    this.maxQueue = Math.max(1, Number(opts.maxQueue) || 256);
    this.maxBuffered = Math.max(1024, Number(opts.maxBuffered) || 512 * 1024);
    this.dropped = 0;
    this.manualClose = false;
  }

  onMessage(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(msg) { for (const fn of this.listeners) try { fn(msg); } catch {} }

  connect() {
    this.manualClose = false;
    if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) return;
    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.bufferedAmountLowThreshold = Math.floor(this.maxBuffered / 2);
    ws.onmessage = (e) => {
      if (this.ws !== ws) return;
      let msg = null;
      try { msg = JSON.parse(typeof e.data === 'string' ? e.data : ''); } catch {}
      if (msg) this.emit(msg);
    };
    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.flush();
      this.emit({ type: 'transport_open' });
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.emit({ type: 'transport_close' });
    };
    ws.onerror = () => {
      // close follows in every browser, but a failed connect can surface only
      // as an error on some mobile WebViews.
      if (this.ws === ws) this.emit({ type: 'transport_close' });
    };
    ws.onbufferedamountlow = () => { if (this.ws === ws) this.flush(); };
  }

  send(type, payload = {}) {
    const text = encode(makeMsg(type, payload));
    const open = this.ws && this.ws.readyState === 1;
    if (!open || this.ws.bufferedAmount > this.maxBuffered) {
      if (this.queue.length >= this.maxQueue) { this.queue.shift(); this.dropped++; }
      this.queue.push(text);
      return false;
    }
    this.ws.send(text);
    return true;
  }

  flush() {
    const ws = this.ws;
    if (!ws || ws.readyState !== 1) return;
    while (this.queue.length && ws.bufferedAmount <= this.maxBuffered) ws.send(this.queue.shift());
  }

  close() {
    this.manualClose = true;
    this.queue.length = 0;
    try { this.ws?.close(); } catch {}
  }
}
