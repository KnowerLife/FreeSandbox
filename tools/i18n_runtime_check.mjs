#!/usr/bin/env node
// v148a deterministic runtime i18n gate. Node builtins + headless Chrome only.
// Proves locale precedence, live EN/RU switching, static HTML rebinding,
// dynamic HUD rebinding, manifest switching, and manual-only persistence.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const jsonOut = argv.includes('--json') ? argv[argv.indexOf('--json') + 1] : path.join(root, 'artifacts/i18n-runtime-148a.json');
const CHROME = process.env.CHROME || '/Applications/Yandex.app/Contents/MacOS/Yandex';
const STORAGE_KEY = 'freesandbox.locale';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (ok, name, detail = '') => {
  results.push({ ok: !!ok, name, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` - ${detail}` : ''}`);
};

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
};
const server = createServer((req, res) => {
  const pathname = decodeURIComponent((req.url || '/').split('?')[0]);
  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.resolve(root, relative);
  if (!file.startsWith(root + path.sep) && file !== path.join(root, 'index.html')) {
    res.writeHead(403).end('forbidden');
    return;
  }
  try {
    const body = readFileSync(file);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const BASE = `http://127.0.0.1:${port}/index.html`;

const profile = mkdtempSync(path.join(tmpdir(), 'cc-i18n-runtime-'));
let chrome;
const cleanup = () => {
  try { chrome?.kill('SIGKILL'); } catch {}
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
  try { server.close(); } catch {}
};
chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--window-size=1200,760',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: 'ignore' });

let devtoolsPort;
for (let i = 0; i < 120 && !devtoolsPort; i++) {
  const f = path.join(profile, 'DevToolsActivePort');
  if (existsSync(f)) devtoolsPort = readFileSync(f, 'utf8').split('\n')[0]; else await sleep(100);
}
if (!devtoolsPort) { console.log('ERROR Chrome did not start'); cleanup(); process.exit(2); }

const pages = await (await fetch(`http://127.0.0.1:${devtoolsPort}/json/list`)).json();
const ws = new WebSocket(pages.find((p) => p.type === 'page').webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let nextId = 1;
const waiting = new Map();
const exceptions = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.method === 'Runtime.exceptionThrown') {
    exceptions.push(d.params?.exceptionDetails?.exception?.description || d.params?.exceptionDetails?.text || 'exception');
  }
  if (d.id && waiting.has(d.id)) {
    const { res, rej } = waiting.get(d.id);
    waiting.delete(d.id);
    d.error ? rej(new Error(d.error.message)) : res(d.result);
  }
};
const send = (method, params = {}) => new Promise((res, rej) => {
  const id = nextId++;
  waiting.set(id, { res, rej: (e) => rej(new Error(`${method}: ${e.message}`)) });
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};
const waitFor = async (expr, tries = 150) => {
  for (let i = 0; i < tries; i++) {
    try { if (await evaluate(expr)) return true; } catch {}
    await sleep(100);
  }
  return false;
};
const navigate = async (query) => {
  await send('Page.navigate', { url: `${BASE}?${query}` });
  // Wait for i18n to bind both static controls and the boot-seeded HUD. Without
  // this, the first English snapshot can capture empty pre-i18n text nodes and
  // produce a false live-switch comparison failure.
  return waitFor("document.readyState === 'complete' && !!window.__cubeLog && !!document.getElementById('languageSelect') && !!document.getElementById('playBtn')?.textContent?.trim() && !!document.getElementById('hudNet')?.textContent?.trim()");
};
const snapshot = () => evaluate(`(() => ({
  lang: document.documentElement.lang || '',
  title: document.title || '',
  play: document.getElementById('playBtn')?.textContent || '',
  status: document.getElementById('hudStatus')?.textContent || '',
  net: document.getElementById('hudNet')?.textContent || '',
  manifest: document.querySelector('link[rel="manifest"]')?.getAttribute('href') || '',
  saved: localStorage.getItem('${STORAGE_KEY}')
}))()`);

let exitCode = 0;
try {
  await send('Page.enable');
  await send('Runtime.enable');

  check(await navigate('lang=en&probe=1'), 'English page boots');
  const en = await snapshot();
  check(en.lang === 'en' && /FreeSandbox/.test(en.title) && en.manifest === './manifest.en.webmanifest',
    'English runtime uses en document, title and manifest', JSON.stringify({ lang: en.lang, manifest: en.manifest }));
  check(en.saved === null, 'URL locale override is not persisted', String(en.saved));
  check(await navigate('lang=ru&probe=2'), 'Russian page boots');
  const ru = await snapshot();
  check(ru.lang === 'ru' && /[\u0400-\u04FF]/.test(ru.play) && /[\u0400-\u04FF]/.test(ru.status),
    'Russian static and dynamic strings render', JSON.stringify({ play: ru.play, status: ru.status }));
  check(ru.manifest === './manifest.ru.webmanifest' && ru.saved === null,
    'Russian URL override switches manifest without persisting', JSON.stringify({ manifest: ru.manifest, saved: ru.saved }));
  check(ru.play !== en.play && ru.net !== en.net,
    'Russian HUD differs from English baseline', `play:${en.play} -> ${ru.play}; net:${en.net} -> ${ru.net}`);

  await evaluate(`(() => {
    const select = document.getElementById('languageSelect');
    select.value = 'en';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  check(await waitFor("document.documentElement.lang === 'en'"), 'Home selector switches to English');
  // Language switch can update HUD/status on a later tick than static labels.
  // Status/net are dynamic and may be replaced by install prompt, etc. - only require no Cyrillic.
  let live = await snapshot();
  for (let i = 0; i < 30; i++) {
    if (live.lang === 'en' && live.title === en.title && live.play === en.play &&
        live.manifest === en.manifest &&
        !/[\u0400-\u04FF]/.test(String(live.status || '')) &&
        !/[\u0400-\u04FF]/.test(String(live.net || ''))) break;
    await sleep(150);
    live = await snapshot();
  }
  check(live.lang === 'en' && live.title === en.title && live.play === en.play &&
      live.manifest === en.manifest &&
      !/[\u0400-\u04FF]/.test(String(live.status || '')) &&
      !/[\u0400-\u04FF]/.test(String(live.net || '')),
    'Live switch restores English static, dynamic and manifest state', JSON.stringify(live));
  check(live.saved === 'en', 'Manual language selection is persisted', String(live.saved));

  await evaluate(`(() => {
    const select = document.getElementById('languageSelect');
    select.value = 'ru';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  check(await waitFor("document.documentElement.lang === 'ru'"), 'Home selector switches back to Russian');
  check(await navigate('probe=3'), 'Page reloads without URL override');
  const restored = await snapshot();
  check(restored.lang === 'ru' && restored.play === ru.play && restored.manifest === './manifest.ru.webmanifest',
    'Saved locale wins on reload without URL override', JSON.stringify({ lang: restored.lang, manifest: restored.manifest }));

  check(exceptions.length === 0, 'no runtime exceptions during locale changes', exceptions.join(' | '));
} catch (e) {
  exitCode = 2;
  console.log(`ERROR ${e.stack || e.message || e}`);
} finally {
  if (results.some((r) => !r.ok)) exitCode = 1;
  try {
    writeFileSync(jsonOut, `${JSON.stringify({ version: '148a', results }, null, 2)}\n`, 'utf8');
    console.log(`artifact: ${path.relative(root, jsonOut)}`);
  } catch (e) { console.log(`WARN could not write ${jsonOut}: ${e.message}`); }
  ws.close();
  cleanup();
}
process.exit(exitCode);
