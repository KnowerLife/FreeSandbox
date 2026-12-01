/** Per-socket WebSocket lifecycle: handshake, auth, rate limits, sessions, subs. */
import crypto from 'node:crypto';
import { applyResumeToClient } from '../../src/engine/net/AuthoritativeServer.js';
import { authenticate, createRateLimiter } from '../../src/engine/net/Validation.js';
import { decode, encode, MSG, makeMsg } from '../../src/engine/protocol.js';
import { decodeFrames, encodeFrame, wsAccept } from './frames.mjs';

export function createUpgradeHandler({ game, sessions, config }) {
  const { hasAuth, authRegistry, maxMsgsPerSec, maxEditsPerSec } = config;

  return function onUpgrade(req, socket) {
    const key = req.headers['sec-websocket-key'];
    if (!key) { socket.destroy(); return; }
    if (game.clients.size >= game.options.maxClients) {
      socket.write('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
      socket.destroy();
      return;
    }
    const accept = wsAccept(String(key));
    socket.write([
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '', ''
    ].join('\r\n'));

    const id = `ws-${crypto.randomUUID()}`;
    let buf = Buffer.alloc(0);
    const send = (msg) => {
      try { socket.write(encodeFrame(encode(msg))); } catch { game.noteError(); }
    };
    const msgLimiter = createRateLimiter({ max: maxMsgsPerSec, windowMs: 1000 });
    const editLimiter = createRateLimiter({ max: maxEditsPerSec, windowMs: 1000 });
    const client = { sessionId: null, closed: false };
    const sessionKey = () => client.sessionId || id;
    if (!game.connect(id, send, { getBufferedAmount: () => socket.bufferedAmount })) {
      socket.destroy();
      return;
    }

    function saveSession() {
      const c = game.clients.get(id);
      if (!c || !c.player) return;
      sessions.saveSession(sessionKey(), {
        player: c.player,
        lastInputSeq: c.lastInputSeq,
        tick: game.world.tick,
        chunks: [...c.subs],
      });
    }
    function disconnect() {
      if (client.closed) return;
      client.closed = true;
      saveSession();
      game.disconnect(id);
    }

    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      buf = decodeFrames(buf, (ev) => {
        if (ev.type === 'close') { try { socket.end(); } catch {} return; }
        if (ev.type === 'ping') { try { socket.write(Buffer.concat([Buffer.from([0x8a, ev.payload.length]), ev.payload])); } catch {} return; }
        if (ev.type === 'text') {
          const msg = decode(ev.data);
          if (!msg) { game.noteError(); return; }
          const now = Date.now();
          if (!msgLimiter.allow(id, now)) { send(makeMsg(MSG.ERROR, { reason: 'rate_limited' })); return; }

          // Auth is only checked when a token is supplied, so legacy clients still connect.
          if (hasAuth && typeof msg.token === 'string' && msg.token) {
            const playerId = authenticate(msg.token, authRegistry);
            if (!playerId || (client.sessionId && client.sessionId !== playerId)) {
              send(makeMsg(MSG.ERROR, { reason: 'unauthorized' }));
              return;
            }
            client.sessionId = playerId;
          }
          let resume = null;
          if (msg.type === MSG.JOIN) {
            if (!client.sessionId && typeof msg.sessionId === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(msg.sessionId)) {
              client.sessionId = msg.sessionId;
            }
            resume = sessions.makeResumePacket(sessionKey(), {
              tick: game.world.tick, seed: game.world.seed, serverClientId: id,
            });
            if (resume) send(resume);
          }
          // Central command validation lives in AuthoritativeServer; the socket
          // layer only adds transport-level flood protection.
          if (msg.type === MSG.CMD && (msg.cmd || msg).type === 'set_block' && !editLimiter.allow(id, now)) {
            send(makeMsg(MSG.ERROR, { reason: 'rate_limited' }));
            return;
          }
          game.handleMessage(id, msg);
          if (client.sessionId) game.setSession(id, client.sessionId);
          // JOIN resets the player to spawn; restore the resumed authority instead.
          if (resume) applyResumeToClient(game.clients.get(id), resume, game.options.maxSubs);
        }
      });
    });
    socket.on('close', disconnect);
    socket.on('end', disconnect);
    socket.on('error', () => { game.noteError(); disconnect(); });
  };
}
