#!/usr/bin/env node
/**
 * https_check.mjs - verify the local HTTPS/PWA/WSS layer (Node 22+, no npm).
 *
 *   node tools/https_check.mjs [--url https://localhost:8443/index.html]
 *                              [--insecure] [--json report.json]
 *
 * --insecure is only accepted for localhost / 127.0.0.1 / private LAN hosts
 * and exists solely for mkcert/self-signed local checking.
 */
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_URL = 'https://localhost:8443/index.html';
const REQUIRED_SANS = ['localhost', '127.0.0.1', '192.168.1.61'];
const CERT_CANDIDATES = ['certs/cert.pem', 'certs/fullchain.pem'];
const FETCH_TIMEOUT = 4000;
const WS_TIMEOUT = 4000;

const SETUP = [
  'Setup / Настройка:',
  '  mkdir -p certs',
  '  mkcert -install && mkcert -cert-file certs/cert.pem -key-file certs/key.pem localhost 127.0.0.1 192.168.1.61 cubecraft.local',
  '  python3 -m http.server 4173',
  '  node server/ws-server.mjs',
  '  node server/https-proxy.mjs',
  '  node tools/https_check.mjs --insecure   # only for local self-signed certs',
].join('\n');

function parseArgs(argv) {
  const args = { url: DEFAULT_URL, insecure: false, json: null, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') args.help = true;
    else if (arg === '--insecure') args.insecure = true;
    else if (arg === '--url' || arg.startsWith('--url=')) {
      args.url = arg === '--url' ? argv[++i] : arg.slice('--url='.length);
    } else if (arg === '--json' || arg.startsWith('--json=')) {
      args.json = arg === '--json' ? argv[++i] : arg.slice('--json='.length);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  if (args.help) return args;
  if (!args.url) throw new Error('--url requires a value');
  if (args.json !== null && !args.json) throw new Error('--json requires a file path');
  return args;
}

let args;
try {
  args = parseArgs(process.argv.slice(2));
} catch (err) {
  console.error(`FAIL  ${err.message}`);
  console.error('usage: node tools/https_check.mjs [--url URL] [--insecure] [--json FILE]');
  process.exit(2);
}

if (args.help) {
  console.log('usage: node tools/https_check.mjs [--url URL] [--insecure] [--json FILE]');
  process.exit(0);
}

function writeReport(report) {
  if (!args.json) return;
  try {
    fs.writeFileSync(path.resolve(process.cwd(), args.json), `${JSON.stringify(report, null, 2)}\n`);
  } catch (err) {
    console.error(`FAIL  could not write --json report: ${err.message}`);
  }
}

function failSetup(reason) {
  writeReport({ ok: false, status: 'setup', reason, url: args.url, checks: [], generatedAt: new Date().toISOString() });
  console.error(`SKIP  ${reason}`);
  console.error(SETUP);
  process.exit(2);
}

const guard = setTimeout(() => {
  failSetup(`TIMEOUT: HTTPS checks took too long (${FETCH_TIMEOUT + WS_TIMEOUT + 10000} ms cap)`);
}, FETCH_TIMEOUT + WS_TIMEOUT + 10000);

function isLocalHostname(rawHost) {
  const host = String(rawHost || '').replace(/^\[|\]$/g, '').toLowerCase();
  if (host === 'localhost' || host === '::1' || host.endsWith('.localhost') || host === 'cubecraft.local') return true;
  if (/^127\./.test(host) || /^192\.168\./.test(host) || /^10\./.test(host)) return true;
  const private172 = /^172\.(\d+)\./.exec(host);
  return !!private172 && Number(private172[1]) >= 16 && Number(private172[1]) <= 31;
}

let target;
try {
  target = new URL(args.url);
} catch {
  failSetup(`Invalid --url: ${args.url}`);
}
if (target.protocol !== 'https:') failSetup(`--url must be HTTPS, got ${target.protocol}`);
if (args.insecure && !isLocalHostname(target.hostname)) {
  failSetup(`--insecure is only allowed for local/private LAN targets, got ${target.hostname}`);
}
// Node's built-in fetch and WebSocket both honor this switch; it is set only
// after the local-target check above, never for public hosts.
if (args.insecure) process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const certPaths = CERT_CANDIDATES
  .map((file) => path.join(ROOT, file))
  .filter((file) => fs.existsSync(file));
if (certPaths.length === 0) failSetup('no TLS certificate: certs/cert.pem or certs/fullchain.pem is missing');

function tcpOpen(host, port, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs, () => finish(false));
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
  });
}

const port = Number(target.port || 443);
const proxyUp = await tcpOpen(target.hostname, port);
if (!proxyUp) failSetup(`HTTPS proxy is not listening on ${target.hostname}:${port} (start node server/https-proxy.mjs)`);

const checks = [];
let pageHtml = '';

async function check(name, run) {
  const started = Date.now();
  try {
    const result = await run();
    const ok = result.ok !== false;
    checks.push({ name, status: ok ? 'PASS' : 'FAIL', detail: result.detail || '', ms: Date.now() - started });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${result.detail ? ` — ${result.detail}` : ''}`);
  } catch (err) {
    const detail = String(err?.code || err?.message || err);
    checks.push({ name, status: 'FAIL', detail, ms: Date.now() - started });
    console.log(`FAIL  ${name} — ${detail}`);
  }
}

function readSans(certPath) {
  const text = execFileSync('openssl', ['x509', '-in', certPath, '-noout', '-text'], {
    encoding: 'utf8',
    timeout: 3000,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const block = /X509v3 Subject Alternative Name:\s*\r?\n\s*([^\r\n]+)/i.exec(text)?.[1] || '';
  const dns = [...block.matchAll(/DNS:([^,\s]+)/gi)].map((m) => m[1]);
  const ips = [...block.matchAll(/IP(?: Address)?:([^,\s]+)/gi)].map((m) => m[1]);
  return { dns, ips };
}

await check('HTTPS page loads', async () => {
  const res = await fetch(args.url, { signal: AbortSignal.timeout(FETCH_TIMEOUT), redirect: 'follow' });
  pageHtml = await res.text();
  const ok = res.ok && /CubeCraft World/i.test(pageHtml);
  return { ok, detail: `HTTP ${res.status}, ${pageHtml.length} bytes, final=${new URL(res.url).origin}` };
});

let sansDetail = '';
let usedCert = null;
await check('certificate SANs include localhost, 127.0.0.1, 192.168.1.61', async () => {
  const errors = [];
  for (const certPath of certPaths) {
    try {
      const { dns, ips } = readSans(certPath);
      const summary = `DNS=[${dns.join(', ')}] IP=[${ips.join(', ')}]`;
      const missing = REQUIRED_SANS.filter((name) => !dns.includes(name) && !ips.includes(name));
      if (missing.length === 0) {
        usedCert = path.relative(ROOT, certPath);
        sansDetail = `${usedCert}: ${summary}`;
        return { ok: true, detail: sansDetail };
      }
      errors.push(`${path.relative(ROOT, certPath)} missing ${missing.join(', ')} (${summary})`);
    } catch (err) {
      errors.push(`${path.relative(ROOT, certPath)}: ${err.message}`);
    }
  }
  return { ok: false, detail: errors.join('; ') || 'openssl x509 could not read the certificate' };
});

await check('manifest and service worker are same-origin HTTPS', async () => {
  const origin = target.origin;
  const manifestUrl = new URL('/manifest.webmanifest', origin);
  const swUrl = new URL('/sw.js', origin);
  const [manifestRes, swRes] = await Promise.all([
    fetch(manifestUrl, { signal: AbortSignal.timeout(FETCH_TIMEOUT) }),
    fetch(swUrl, { signal: AbortSignal.timeout(FETCH_TIMEOUT) }),
  ]);
  if (!manifestRes.ok || !swRes.ok) {
    return { ok: false, detail: `manifest HTTP ${manifestRes.status}, sw.js HTTP ${swRes.status}` };
  }
  const swType = swRes.headers.get('content-type') || '';
  await swRes.arrayBuffer();
  const manifest = JSON.parse(await manifestRes.text());
  const refs = [manifest.start_url, ...(manifest.icons || []).map((icon) => icon.src)].filter(Boolean);
  const badRefs = refs.filter((ref) => {
    const url = new URL(ref, manifestUrl);
    return url.protocol !== 'https:' || url.origin !== origin;
  });
  const mixed = [...pageHtml.matchAll(/(?:src|href)\s*=\s*["'](http:\/\/[^"']+)/gi)].map((m) => m[1]);
  const jsType = /javascript|octet-stream/i.test(swType);
  const ok = badRefs.length === 0 && mixed.length === 0 && jsType;
  const detail = `manifest ${refs.length} refs same-origin=${badRefs.length === 0}, sw.js ${swType || 'no content-type'}, mixed-http=${mixed.length}`;
  return { ok, detail };
});

await check('WSS handshake through proxy reaches game server', async () => {
  const wsUrl = new URL('/ws', target.origin.replace(/^https:/, 'wss:'));
  const outcome = await new Promise((resolve) => {
    let ws;
    let settled = false;
    const finish = (ok, detail) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { ws?.close(); } catch { /* already closed */ }
      resolve({ ok, detail });
    };
    const timer = setTimeout(() => finish(false, 'handshake timeout'), WS_TIMEOUT);
    try {
      ws = new WebSocket(wsUrl);
    } catch (err) {
      finish(false, String(err.message || err));
      return;
    }
    ws.addEventListener('open', () => finish(true, `connected ${wsUrl.href}`));
    ws.addEventListener('error', () => finish(false, `error on ${wsUrl.href}`));
    ws.addEventListener('close', (event) => finish(false, `closed before open (code ${event.code})`));
  });
  return outcome;
});

await check('/health reports ok', async () => {
  const res = await fetch(new URL('/health', target.origin), { signal: AbortSignal.timeout(FETCH_TIMEOUT) });
  const body = await res.json();
  const ok = res.ok && body.ok === true && !!body.static && !!body.ws && !!body.targets;
  return {
    ok,
    detail: `HTTP ${res.status}, ok=${body.ok}, static=${body.static?.ok ?? '?'}, ws=${body.ws?.ok ?? '?'}`,
  };
});

clearTimeout(guard);
const passed = checks.filter((c) => c.status === 'PASS').length;
const report = {
  ok: passed === checks.length,
  status: passed === checks.length ? 'pass' : 'fail',
  url: args.url,
  insecure: args.insecure,
  certificate: usedCert,
  checks,
  generatedAt: new Date().toISOString(),
};
writeReport(report);
console.log(`${report.ok ? 'PASS' : 'FAIL'}  ${passed}/${checks.length} checks passed`);
process.exit(report.ok ? 0 : 1);
