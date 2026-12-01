#!/usr/bin/env node
// net_stress.mjs - load the dedicated authoritative WebSocket server with
// realistic client traffic (input floods, edit floods, interest churn and a
// reconnect/resume cycle) and report measured results. No npm dependencies.
//
// usage: node tools/net_stress.mjs [ws://localhost:8788] [--clients 8] [--duration 5000]
import { MSG, encode, decode, makeMsg } from '../src/engine/protocol.js';

const argv = process.argv.slice(2);
const opt = (name, def) => {
  const i = argv.indexOf(name);
  if (i < 0) return def;
  const value = Number(argv[i + 1]);
  argv.splice(i, 2);
  return Number.isFinite(value) ? value : def;
};
const URL = argv[0] || 'ws://localhost:8788';
const CLIENTS = Math.max(1, Math.min(64, opt('--clients', 8)));
const DURATION = Math.max(1000, Math.min(120000, opt('--duration', 5000)));
const HTTP = URL.replace(/^ws:/, 'http:').replace(/\/$/, '') + '/health';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let ok = true;
const check = (value, name, detail = '') => {
  if (!value) ok = false;
  console.log(`${value ? 'PASS' : 'FAIL'} ${name}${detail ? ' - ' + detail : ''}`);
};

const stats = {
  opened: 0, welcomed: 0, welcomes: 0, snapshots: 0, acks: 0, events: 0,
  hardErrors: 0, validationErrors: 0, reasons: {},
  chunks: 0, entitySpawn: 0, entityUpdate: 0, entityDespawn: 0,
  sent: 0, resume: null, exceptions: [],
};
const sockets = new Set();

function connect(index, sessionId, { resumeWatch = false } = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(URL);
    sockets.add(ws);
    const client = { ws, index, sessionId, seq: 0, open: false, acked: 0, ready: false, timers: [] };
    let greeted = false;
    const timeout = setTimeout(() => reject(new Error(`client ${index} welcome timeout`)), 8000);
    ws.onopen = () => {
      stats.opened++;
      client.open = true;
      ws.send(encode(makeMsg(MSG.JOIN, { sessionId, name: `stress-${index}` })));
      stats.sent++;
      ws.send(encode(makeMsg(MSG.CHUNK_SUB, { chunks: ['0,0', '1,0', '0,1', '-1,0', '0,-1'] })));
      stats.sent++;
    };
    ws.onmessage = (ev) => {
      const msg = decode(String(ev.data));
      if (!msg) { stats.hardErrors++; return; }
      if (msg.type === MSG.WELCOME) {
        stats.welcomes++;
        if (msg.resume) stats.resume = msg;
        if (!greeted && (!resumeWatch || msg.resume)) {
          greeted = true;
          stats.welcomed++;
          client.ready = true;
          clearTimeout(timeout);
          resolve(client);
        }
      } else if (msg.type === MSG.SNAPSHOT) {
        stats.snapshots++;
        if (Number.isFinite(msg.ackInputSeq) && msg.ackInputSeq > client.acked) client.acked = msg.ackInputSeq;
        if (Number.isFinite(msg.ackInputSeq)) stats.acks++;
      } else if (msg.type === MSG.EVENT) stats.events++;
      else if (msg.type === MSG.CHUNK_DATA) stats.chunks++;
      else if (msg.type === MSG.ENTITY_SPAWN) stats.entitySpawn++;
      else if (msg.type === MSG.ENTITY_UPDATE) stats.entityUpdate++;
      else if (msg.type === MSG.ENTITY_DESPAWN) stats.entityDespawn++;
      else if (msg.type === MSG.ERROR) {
        // Validation rejections are expected when clients edit far from their
        // authoritative player. Only transport/auth failures are hard errors.
        const reason = msg.reason || 'unknown';
        stats.reasons[reason] = (stats.reasons[reason] || 0) + 1;
        if (reason === 'rate_limited' || reason === 'unauthorized') stats.hardErrors++;
        else stats.validationErrors++;
      }
    };
    ws.onerror = (e) => { stats.exceptions.push(`client ${index}: ${e?.message || 'socket error'}`); };
    ws.onclose = () => { client.open = false; };
  });
}

function sendInput(client) {
  const seq = ++client.seq;
  const t = Date.now() / 1000;
  client.ws.send(encode(makeMsg(MSG.INPUT, {
    seq, inputSeq: seq, x: 0, y: 24, z: 0,
    forward: Math.sin(t) > 0 ? 1 : -1, strafe: Math.cos(t) > 0 ? 1 : -1,
    jump: Math.sin(t * 2) > 0.9, yaw: (t / 5) % (Math.PI * 2), pitch: 0,
  })));
  stats.sent++;
}

function sendEdit(client, i) {
  const x = (client.index + i) % 16;
  const z = (i * 3 + client.index) % 16;
  client.ws.send(encode(makeMsg(MSG.CMD, {
    cmd: { type: 'set_block', x, y: 20, z, blockId: i % 2 ? 'dirt' : 'stone' },
  })));
  stats.sent++;
}

async function health() {
  try {
    const res = await fetch(HTTP);
    return await res.json();
  } catch { return null; }
}

try {
  const before = await health();
  check(!!before?.ok, 'server health endpoint responds', JSON.stringify(before));

  const clients = [];
  for (let i = 0; i < CLIENTS; i++) clients.push(await connect(i, `stress-session-${i % 3}`));
  check(stats.welcomed === CLIENTS, 'all clients received WELCOME', `${stats.welcomed}/${CLIENTS}`);

  for (const c of clients) {
    c.timers.push(setInterval(() => { if (c.open) sendInput(c); }, 50));
    c.timers.push(setInterval(() => { if (c.open) sendEdit(c, c.seq); }, 350));
    c.timers.push(setInterval(() => {
      if (!c.open) return;
      const key = `${c.index % 2},0`;
      c.ws.send(encode(makeMsg(c.seq % 2 ? MSG.CHUNK_UNSUB : MSG.CHUNK_SUB, { chunks: [key] })));
      stats.sent++;
    }, 450));
  }

  const half = Math.floor(DURATION / 2);
  await sleep(half);
  const mid = await health();
  check(!!mid?.ok && Number.isFinite(mid.tick) && mid.tick > (before?.tick || 0),
    'server tick advanced under load', `${before?.tick} -> ${mid?.tick}`);

  // Reconnect one client with the same session id and verify resume authority.
  const victim = clients[0];
  victim.timers.forEach(clearInterval);
  victim.ws.close();
  await sleep(150);
  stats.resume = null;
  clients[0] = await connect(0, victim.sessionId, { resumeWatch: true });
  check(!!stats.resume?.resume, 'reconnect received a resume WELCOME', JSON.stringify(stats.resume && {
    clientId: stats.resume.clientId, serverClientId: stats.resume.serverClientId,
    ackInputSeq: stats.resume.ackInputSeq, chunks: stats.resume.chunks?.length,
  }));
  check(stats.resume?.serverClientId !== stats.resume?.clientId,
    'resume WELCOME carries the live connection id separately from the saved player id');
  clients[0].timers.push(setInterval(() => { if (clients[0].open) sendInput(clients[0]); }, 50));

  await sleep(DURATION - half);
  for (const c of clients) c.timers.forEach(clearInterval);
  await sleep(200);

  const after = await health();
  check(!!after?.ok && after.tick > mid.tick, 'server still healthy after load', JSON.stringify(after));
  check(stats.snapshots > 0 && stats.acks > 0, 'snapshots and acks flowed', `${stats.snapshots} snapshots, ${stats.acks} acks`);
  check(stats.chunks > 0, 'chunk interest payloads flowed', `${stats.chunks} chunk packets`);
  check(stats.entitySpawn + stats.entityUpdate > 0, 'entity replication flowed',
    `${stats.entitySpawn} spawn, ${stats.entityUpdate} update, ${stats.entityDespawn} despawn`);
  check(stats.exceptions.length === 0, 'no socket errors', stats.exceptions.slice(0, 3).join(' | '));
  check(stats.hardErrors === 0, 'no protocol/auth/rate-limit errors',
    `${stats.hardErrors} hard, ${stats.validationErrors} expected validation rejections ${JSON.stringify(stats.reasons)}`);
  const acked = clients.map((c) => c.acked);
  check(Math.max(...acked) > 0, 'at least one input sequence was acked', `max=${Math.max(...acked)}`);
  console.log(JSON.stringify({ clients: CLIENTS, durationMs: DURATION, sent: stats.sent,
    received: stats.snapshots + stats.chunks + stats.events + stats.entitySpawn + stats.entityUpdate + stats.entityDespawn,
    ...stats, exceptions: undefined }, (k, v) => v === undefined ? undefined : v));
} catch (e) {
  console.error(`ERROR ${e.stack || e.message}`);
  ok = false;
} finally {
  for (const ws of sockets) { try { ws.close(); } catch {} }
}
process.exit(ok ? 0 : 1);
