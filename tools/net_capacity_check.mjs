#!/usr/bin/env node
// net_capacity_check.mjs - 32-client, 20 Hz capacity check for the dedicated
// authoritative WebSocket server. Node 22+ built-in WebSocket/fetch, no npm.
//
// usage: node tools/net_capacity_check.mjs [--url ws://192.168.1.61:8788]
//        [--clients 32] [--duration 3000] [--json report.json]
import { writeFile } from 'node:fs/promises';
import { MSG, encode, decode, makeMsg, MAX_CLIENTS, SNAPSHOT_HZ } from '../src/engine/protocol.js';

const argv = process.argv.slice(2);
const DEFAULT_URL = 'ws://192.168.1.61:8788';
const HARD_REASONS = new Set(['rate_limited', 'unauthorized', 'server_full']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseArgs() {
  const out = { url: DEFAULT_URL, clients: 32, duration: 3000, json: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => argv[++i];
    if (arg === '--url') out.url = next() || out.url;
    else if (arg === '--clients') out.clients = Number(next());
    else if (arg === '--duration') out.duration = Number(next());
    else if (arg === '--json') out.json = next() || null;
    else if (/^wss?:\/\//.test(arg)) out.url = arg;
    else if (arg === '--help' || arg === '-h') {
      console.log('usage: node tools/net_capacity_check.mjs [--url ws://HOST:8788] [--clients 32] [--duration 3000] [--json FILE]');
      process.exit(0);
    }
  }
  if (!/^wss?:\/\//.test(out.url)) throw new Error(`invalid --url: ${out.url}`);
  out.clients = Math.max(1, Math.min(MAX_CLIENTS, Math.floor(Number(out.clients) || 32)));
  out.duration = Math.max(1000, Math.min(120000, Math.floor(Number(out.duration) || 3000)));
  return out;
}

let config;
try { config = parseArgs(); } catch (e) {
  console.error(`FAIL ${e.message}`);
  process.exit(2);
}

const httpBase = new URL(config.url);
httpBase.protocol = httpBase.protocol === 'wss:' ? 'https:' : 'http:';
httpBase.pathname = '/';
httpBase.search = '';
const sockets = new Set();
const timers = new Set();
let ok = true;
const report = {
  url: config.url, clients: config.clients, durationMs: config.duration,
  checks: [], snapshots: 0, hardErrors: [], healthBefore: null, healthAfter: null,
  metrics: null, rates: null,
};

const check = (value, name, detail = '') => {
  if (!value) ok = false;
  report.checks.push({ name, pass: !!value, detail });
  console.log(`${value ? 'PASS' : 'FAIL'} ${name}${detail ? ` - ${detail}` : ''}`);
};

async function probe(path) {
  try {
    const res = await fetch(new URL(path, httpBase), { signal: AbortSignal.timeout(2000) });
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; }
}

const health = await probe('health');
if (!health?.ok) {
  console.error(`FAIL server not reachable at ${config.url}`);
  console.error('Start the authoritative server first, then retry:');
  console.error(`  node server/ws-server.mjs   # defaults to :8788; PVP=1 to enable PvP`);
  console.error(`  curl ${new URL('health', httpBase)}`);
  process.exit(2);
}
report.healthBefore = health;

function connect(index) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(config.url);
    sockets.add(ws);
    const client = { ws, index, open: false, snapshots: 0, chunks: 0, events: 0, seq: 0, errors: [] };
    let greeted = false;
    const timeout = setTimeout(() => reject(new Error(`client ${index} welcome timeout`)), 6000);
    ws.onopen = () => {
      client.open = true;
      ws.send(encode(makeMsg(MSG.JOIN, { name: `capacity-${index}`, sessionId: `capacity-${Date.now()}-${index}` })));
      ws.send(encode(makeMsg(MSG.CHUNK_SUB, { chunks: ['0,0'] })));
    };
    ws.onmessage = (ev) => {
      const msg = decode(String(ev.data));
      if (!msg) { client.errors.push('malformed frame'); return; }
      if (msg.type === MSG.WELCOME) {
        if (!greeted) { greeted = true; clearTimeout(timeout); resolve(client); }
      } else if (msg.type === MSG.SNAPSHOT) client.snapshots++;
      else if (msg.type === MSG.CHUNK_DATA) client.chunks++;
      else if (msg.type === MSG.EVENT) client.events++;
      else if (msg.type === MSG.ERROR) {
        const reason = msg.reason || 'unknown';
        if (HARD_REASONS.has(reason)) client.errors.push(`error:${reason}`);
      }
    };
    ws.onerror = () => { client.errors.push('socket error'); };
    ws.onclose = () => {
      const wasOpen = client.open;
      client.open = false;
      if (wasOpen) client.errors.push('unexpected close');
    };
  });
}

let clients = [];
try {
  clients = await Promise.all(Array.from({ length: config.clients }, (_, i) => connect(i)));
  check(clients.length === config.clients, 'all simulated clients connected', `${clients.length}/${config.clients}`);

  for (const c of clients) {
    const timer = setInterval(() => {
      if (!c.open) return;
      const seq = ++c.seq;
      c.ws.send(encode(makeMsg(MSG.INPUT, {
        seq, inputSeq: seq, x: 0, y: 24, z: 0,
        forward: Math.sin(seq / 9) > 0 ? 0.3 : -0.3,
        strafe: Math.cos(seq / 11) > 0 ? 0.3 : -0.3,
        jump: false, yaw: (seq / 100) % (Math.PI * 2), pitch: 0,
      })));
    }, Math.round(1000 / SNAPSHOT_HZ));
    timers.add(timer);
    c.snapshots = 0; // measure only the timed window
  }

  const started = Date.now();
  await sleep(config.duration);
  const elapsed = (Date.now() - started) / 1000;
  const rates = clients.map((c) => c.snapshots / elapsed);
  report.rates = {
    min: Math.round(Math.min(...rates) * 10) / 10,
    max: Math.round(Math.max(...rates) * 10) / 10,
    avg: Math.round((rates.reduce((a, b) => a + b, 0) / rates.length) * 10) / 10,
  };
  report.snapshots = clients.reduce((n, c) => n + c.snapshots, 0);
  console.log(`snapshots/client/s: min=${report.rates.min} avg=${report.rates.avg} max=${report.rates.max} (target ${SNAPSHOT_HZ} Hz)`);

  for (const t of timers) clearInterval(t);
  timers.clear();

  report.healthAfter = await probe('health');
  report.metrics = await probe('metrics');
  check(!!report.healthAfter?.ok, 'server healthy after load', JSON.stringify(report.healthAfter));
  check(!!report.metrics, '/metrics responds');
  check(Number(report.metrics?.players) <= MAX_CLIENTS, 'player count within capacity',
    `${report.metrics?.players}/${MAX_CLIENTS}`);
  check(Number(report.metrics?.players) >= config.clients, 'all clients counted on server',
    `${report.metrics?.players} vs ${config.clients}`);
  check(report.healthAfter?.tick > health.tick, 'server tick advanced under load',
    `${health.tick} -> ${report.healthAfter?.tick}`);

  // A healthy run should deliver most of the 20 Hz snapshots; backpressure may
  // legitimately degrade a client to 10 Hz, hence the 12 Hz floor here.
  check(report.rates.avg >= 12, 'inbound snapshot rate within capacity target', `${report.rates.avg} Hz avg`);
  check(report.snapshots > 0, 'snapshots flowed', `${report.snapshots} total`);

  const hardErrors = clients.flatMap((c) => c.errors.map((e) => `client ${c.index}: ${e}`));
  report.hardErrors = hardErrors;
  check(hardErrors.length === 0, 'no hard socket/protocol errors', hardErrors.slice(0, 3).join(' | '));

  const p95 = report.metrics?.tickP95Ms ?? report.metrics?.tickMsP95
    ?? report.metrics?.tick?.p95Ms ?? report.metrics?.tickP95;
  if (Number.isFinite(Number(p95))) {
    check(Number(p95) <= 20, 'server tick p95 <= 20 ms', `${p95} ms`);
  } else {
    console.log('SKIP server tick p95 not exposed in /metrics');
  }
} catch (e) {
  check(false, 'capacity run completed', e.message);
} finally {
  for (const t of timers) clearInterval(t);
  for (const ws of sockets) { try { ws.close(); } catch {} }
  await sleep(100);
}

if (config.json) {
  try {
    await writeFile(config.json, JSON.stringify(report, null, 2) + '\n', 'utf8');
    console.log(`wrote ${config.json}`);
  } catch (e) {
    check(false, 'write JSON report', e.message);
  }
}
console.log(ok ? 'PASS capacity check' : 'FAIL capacity check');
process.exit(ok ? 0 : 1);
