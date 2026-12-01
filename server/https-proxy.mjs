#!/usr/bin/env node
/**
 * Local-only HTTPS/WSS reverse proxy for FreeSandbox (Node 22+, no npm deps).
 *
 * Usage:
 *   mkdir -p certs
 *   mkcert -install && mkcert -cert-file certs/cert.pem -key-file certs/key.pem localhost 127.0.0.1 192.168.1.61 freesandbox.local
 *   python3 -m http.server 4173          # static origin
 *   node server/ws-server.mjs            # WS origin (:8788)
 *   node server/https-proxy.mjs          # https://localhost:8443/index.html
 *
 * Install certs/ca.pem on the phone (see `mkcert -CAROOT`), then open
 * https://192.168.1.61:8443/index.html from the same LAN. No tunnel,
 * no router port forwarding, no public exposure: bind is 0.0.0.0 only.
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CERT_DIR = path.join(ROOT, 'certs');
const PORT = Number(process.env.TLS_PORT || process.env.PORT || 8443);

const SETUP = [
  'Generate local trusted certificates / Создайте локальные доверенные сертификаты:',
  '  mkdir -p certs',
  '  mkcert -install && mkcert -cert-file certs/cert.pem -key-file certs/key.pem localhost 127.0.0.1 192.168.1.61 freesandbox.local',
  'Then install certs/ca.pem on the phone (mkcert -CAROOT) and open https://192.168.1.61:8443/index.html',
].join('\n');

function loadTls() {
  const pairs = [
    { cert: 'fullchain.pem', key: 'privkey.pem' },
    { cert: 'cert.pem', key: 'key.pem' },
  ];
  for (const pair of pairs) {
    const certPath = path.join(CERT_DIR, pair.cert);
    const keyPath = path.join(CERT_DIR, pair.key);
    if (fs.existsSync(certPath) && fs.existsSync(keyPath)) {
      return {
        cert: fs.readFileSync(certPath),
        key: fs.readFileSync(keyPath),
        source: `certs/${pair.cert} + certs/${pair.key}`,
      };
    }
  }
  console.error(
    'TLS certificates missing / Сертификаты TLS не найдены.\n' +
    'Expected certs/fullchain.pem + certs/privkey.pem or certs/cert.pem + certs/key.pem.\n' +
    SETUP,
  );
  process.exit(2);
}

function parseHttpOrigin(value, fallback) {
  const url = new URL(value || fallback);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`STATIC_ORIGIN must be http(s): ${url.href}`);
  }
  return url;
}

function parseWsOrigin(value, fallback) {
  const url = new URL(value || fallback);
  if (url.protocol === 'http:') url.protocol = 'ws:';
  else if (url.protocol === 'https:') url.protocol = 'wss:';
  if (url.protocol !== 'ws:' && url.protocol !== 'wss:') {
    throw new Error(`WS_ORIGIN must be ws(s) or http(s): ${url.href}`);
  }
  return url;
}

let STATIC_ORIGIN;
let WS_ORIGIN;
try {
  STATIC_ORIGIN = parseHttpOrigin(process.env.STATIC_ORIGIN, 'http://127.0.0.1:4173');
  WS_ORIGIN = parseWsOrigin(process.env.WS_ORIGIN, 'ws://127.0.0.1:8788');
} catch (err) {
  console.error(`[https-proxy] ${err.message}`);
  process.exit(2);
}

const tls = loadTls();
const staticClient = STATIC_ORIGIN.protocol === 'https:' ? https : http;
const wsClient = WS_ORIGIN.protocol === 'wss:' ? https : http;

function portOf(url) {
  return url.port || (url.protocol === 'https:' || url.protocol === 'wss:' ? '443' : '80');
}

function pathAndQuery(rawUrl) {
  const url = new URL(rawUrl || '/', STATIC_ORIGIN);
  return `${url.pathname}${url.search}`;
}

function headerLines(rawHeaders = []) {
  const lines = [];
  for (let i = 0; i + 1 < rawHeaders.length; i += 2) {
    lines.push(`${rawHeaders[i]}: ${rawHeaders[i + 1]}`);
  }
  return lines;
}

// Redirects are passed through (not followed by the proxy). Absolute upstream
// URLs are rewritten to the incoming HTTPS host so PWA navigation stays
// same-origin; relative Location values are left untouched.
function externalizeLocation(location, host) {
  if (!location) return location;
  try {
    const url = new URL(location, STATIC_ORIGIN);
    if (url.origin === STATIC_ORIGIN.origin) {
      return `https://${host}${url.pathname}${url.search}${url.hash}`;
    }
  } catch { /* keep a malformed/foreign Location as-is */ }
  return location;
}

function proxyHttp(req, res) {
  const upstream = staticClient.request({
    protocol: STATIC_ORIGIN.protocol,
    hostname: STATIC_ORIGIN.hostname,
    port: portOf(STATIC_ORIGIN),
    method: req.method,
    path: pathAndQuery(req.url),
    headers: { ...req.headers, host: req.headers.host || STATIC_ORIGIN.host },
  }, (upRes) => {
    const headers = { ...upRes.headers };
    if (headers.location) {
      headers.location = externalizeLocation(headers.location, req.headers.host || `localhost:${PORT}`);
    }
    res.writeHead(upRes.statusCode || 502, headers);
    upRes.pipe(res); // streaming response body, including 3xx redirects
  });

  upstream.on('error', (err) => {
    const detail = `static upstream ${STATIC_ORIGIN.origin} unavailable: ${err.message}`;
    console.error(`[https-proxy] ${detail}`);
    if (!res.headersSent) {
      res.writeHead(502, {
        'content-type': 'text/plain; charset=utf-8',
        'cache-control': 'no-store',
      });
    }
    res.end(`502 Bad Gateway / Шлюз недоступен: ${detail}\n`);
  });
  req.on('error', () => upstream.destroy());
  res.on('close', () => { if (!res.writableEnded) upstream.destroy(); });
  req.pipe(upstream); // streaming request body
}

function failUpgrade(socket, message) {
  if (!socket || socket.destroyed) return;
  socket.end(
    'HTTP/1.1 502 Bad Gateway\r\n' +
    'Content-Type: text/plain; charset=utf-8\r\n' +
    'Connection: close\r\n\r\n' +
    `502 Bad Gateway / Шлюз недоступен: ${message}\n`,
  );
}

// The game opens ?server=wss://host:8443/<any path>; the authoritative server
// accepts upgrades on every path, so forward all upgrades with Sec-WebSocket-*
// headers intact and pipe bytes in both directions after the 101.
function proxyWs(req, clientSocket, head) {
  let upgraded = false;
  const upstreamReq = wsClient.request({
    protocol: WS_ORIGIN.protocol === 'wss:' ? 'https:' : 'http:',
    hostname: WS_ORIGIN.hostname,
    port: portOf(WS_ORIGIN),
    method: req.method || 'GET',
    path: pathAndQuery(req.url),
    headers: {
      ...req.headers,
      connection: 'Upgrade',
      upgrade: 'websocket',
    },
  });

  clientSocket.once('close', () => { if (!upgraded) upstreamReq.destroy(); });

  upstreamReq.on('upgrade', (upRes, upstreamSocket, upstreamHead) => {
    upgraded = true;
    clientSocket.write([
      `HTTP/1.1 ${upRes.statusCode} ${upRes.statusMessage || 'Switching Protocols'}`,
      ...headerLines(upRes.rawHeaders), // includes Sec-WebSocket-Accept/Protocol
      '', '',
    ].join('\r\n'));
    if (upstreamHead?.length) clientSocket.write(upstreamHead);
    if (head?.length) upstreamSocket.write(head);

    upstreamSocket.pipe(clientSocket);
    clientSocket.pipe(upstreamSocket);
    upstreamSocket.on('error', () => clientSocket.destroy());
    clientSocket.on('error', () => upstreamSocket.destroy());
    clientSocket.on('close', () => upstreamSocket.destroy());
  });

  upstreamReq.on('response', (upRes) => {
    const body = [];
    upRes.on('data', (chunk) => body.push(chunk));
    upRes.on('end', () => {
      clientSocket.end([
        `HTTP/1.1 ${upRes.statusCode} ${upRes.statusMessage || ''}`,
        ...headerLines(upRes.rawHeaders),
        '', '',
      ].join('\r\n'), Buffer.concat(body));
    });
  });

  upstreamReq.on('error', (err) => {
    console.error(`[https-proxy] ws upstream ${WS_ORIGIN.origin} unavailable: ${err.message}`);
    failUpgrade(clientSocket, `WS upstream ${WS_ORIGIN.origin} unavailable: ${err.message}`);
  });
  upstreamReq.end();
}

async function probe(fetchUrl, parseJson) {
  try {
    const res = await fetch(fetchUrl, { signal: AbortSignal.timeout(1500) });
    if (!parseJson) {
      await res.arrayBuffer();
      return { ok: res.status > 0 && res.status < 500, status: res.status };
    }
    const body = await res.json();
    return { ok: res.ok && body.ok === true, status: res.status };
  } catch (err) {
    return { ok: false, error: String(err?.code || err?.message || err) };
  }
}

async function handleHealth(req, res) {
  const wsHealth = new URL('/health', WS_ORIGIN);
  wsHealth.protocol = WS_ORIGIN.protocol === 'wss:' ? 'https:' : 'http:';
  const [staticState, wsState] = await Promise.all([
    probe(new URL('/index.html', STATIC_ORIGIN), false),
    probe(wsHealth, true),
  ]);
  const ok = staticState.ok && wsState.ok;
  const body = {
    ok,
    static: staticState,
    ws: wsState,
    targets: {
      https: `https://${req.headers.host || `localhost:${PORT}`}`,
      static: STATIC_ORIGIN.origin,
      ws: WS_ORIGIN.origin,
    },
  };
  res.writeHead(ok ? 200 : 503, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'access-control-allow-origin': '*',
  });
  res.end(JSON.stringify(body));
}

const server = https.createServer({ key: tls.key, cert: tls.cert }, (req, res) => {
  if (pathAndQuery(req.url).split('?')[0] === '/health') {
    handleHealth(req, res).catch((err) => {
      console.error(`[https-proxy] health check failed: ${err.message}`);
      if (!res.headersSent) res.writeHead(503, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: String(err.message) }));
    });
    return;
  }
  proxyHttp(req, res);
});

server.on('upgrade', proxyWs);
server.on('clientError', (_err, socket) => {
  if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[https-proxy] HTTPS  https://localhost:${PORT}/index.html`);
  console.log(`[https-proxy] LAN    https://192.168.1.61:${PORT}/index.html (same-LAN only, no tunnel)`);
  console.log(`[https-proxy] static ${STATIC_ORIGIN.origin}  ws ${WS_ORIGIN.origin}  cert ${tls.source}`);
});
