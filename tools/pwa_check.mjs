#!/usr/bin/env node
// pwa_check.mjs - deterministic v148a service-worker/PWA cache gate.
// Uses a real headless Chromium/Yandex profile and the DevTools protocol; no npm.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const argv = process.argv.slice(2);
const jsonOut = argv.includes('--json') ? argv[argv.indexOf('--json') + 1] : null;
const URL_TARGET = argv.find((a) => !a.startsWith('--') && a !== jsonOut) || 'http://localhost:4173/index.html?autostart=1&seed=1337';
const CHROME = process.env.CHROME || '/Applications/Yandex.app/Contents/MacOS/Yandex';
const EXPECTED_VERSION = '148a';
const EXPECTED_CACHE = `freesandbox-shell-v${EXPECTED_VERSION}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (ok, name, detail = '') => {
  results.push({ ok: !!ok, name, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` - ${detail}` : ''}`);
};

const profile = mkdtempSync(path.join(tmpdir(), 'cc-pwa-check-'));
let chrome;
const cleanup = () => {
  try { chrome?.kill('SIGKILL'); } catch {}
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
};
chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--window-size=1200,760',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: 'ignore' });

let port;
for (let i = 0; i < 120 && !port; i++) {
  const f = path.join(profile, 'DevToolsActivePort');
  if (existsSync(f)) port = readFileSync(f, 'utf8').split('\n')[0]; else await sleep(100);
}
if (!port) { console.log('ERROR Chrome did not start'); cleanup(); process.exit(2); }

const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const ws = new WebSocket(pages.find((p) => p.type === 'page').webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let nextId = 1;
const waiting = new Map();
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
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

let exitCode = 0;
try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.navigate', { url: URL_TARGET });
  check(await waitFor('!!navigator.serviceWorker?.controller'), 'service worker controls the page');
  // The controllerchange handler reloads once after first activation.
  await sleep(700);
  check(await waitFor("document.readyState === 'complete' && !!window.__game?.running"), 'controlled page finished booting');

  const swInfo = await evaluate(`(() => ({
    scriptURL: navigator.serviceWorker.controller?.scriptURL || '',
    cacheKeys: [],
    registration: !!navigator.serviceWorker.controller
  }))()`);
  check(/\/sw\.js$/.test(swInfo.scriptURL), 'active service worker is /sw.js', swInfo.scriptURL);

  const cacheInfo = await evaluate(`(async () => {
    const keys = await caches.keys();
    const cache = await caches.open('${EXPECTED_CACHE}');
    const entries = await cache.keys();
    const urls = entries.map((r) => r.url);
    return {
      keys,
      count: urls.length,
      versioned: urls.filter((u) => u.includes('?v=${EXPECTED_VERSION}')).length,
      oldVersioned: urls.filter((u) => /\\?v=(?!${EXPECTED_VERSION}\\b)\\d/.test(u)).length,
      hasIndex: urls.some((u) => /\\/index\\.html\\?v=${EXPECTED_VERSION}$/.test(u)),
      hasModule: urls.some((u) => /\\/src\\/game\\.js\\?v=${EXPECTED_VERSION}$/.test(u)),
      hasVendor: urls.some((u) => /\\/src\\/vendor\\/three\\.module\\.js\\?v=${EXPECTED_VERSION}$/.test(u)),
      hasI18n: ['index', 'registry', 'detect', 'format', 'catalogs'].every((name) =>
        urls.some((u) => u.endsWith('/src/i18n/' + name + '.js?v=${EXPECTED_VERSION}'))),
      hasLocales: ['en', 'ru'].every((code) =>
        urls.some((u) => u.endsWith('/locales/' + code + '.js?v=${EXPECTED_VERSION}'))),
      hasLocalizedManifests: ['en', 'ru'].every((code) =>
        urls.some((u) => u.endsWith('/manifest.' + code + '.webmanifest?v=${EXPECTED_VERSION}')))
    };
  })()`);
  check(cacheInfo.keys.length === 1 && cacheInfo.keys[0] === EXPECTED_CACHE,
    `only ${EXPECTED_CACHE} remains`, cacheInfo.keys.join(', '));
  check(cacheInfo.count >= 65 && cacheInfo.versioned >= 65 && cacheInfo.oldVersioned === 0,
    'cache is fully versioned for v148a', `${cacheInfo.count} entries, ${cacheInfo.versioned} versioned`);
  check(cacheInfo.hasIndex && cacheInfo.hasModule && cacheInfo.hasVendor,
    'index, game module and vendored Three.js are precached');
  check(cacheInfo.hasI18n && cacheInfo.hasLocales && cacheInfo.hasLocalizedManifests,
    'i18n modules, locale catalogs and localized manifests are precached',
    `i18n=${cacheInfo.hasI18n} locales=${cacheInfo.hasLocales} manifests=${cacheInfo.hasLocalizedManifests}`);

  const manifestState = await evaluate(`(() => ({
    lang: document.documentElement.lang || '',
    href: document.querySelector('link[rel="manifest"]')?.getAttribute('href') || ''
  }))()`);
  check(['en', 'ru'].includes(manifestState.lang) &&
      manifestState.href === `./manifest.${manifestState.lang}.webmanifest`,
  'manifest link follows the active locale', JSON.stringify(manifestState));

  const manifests = await evaluate(`(async () => Promise.all(['en', 'ru'].map(async (code) => {
    const res = await fetch(\`./manifest.\${code}.webmanifest\`);
    let data = null;
    try { data = await res.json(); } catch {}
    return { code, status: res.status, name: data?.name || '', lang: data?.lang || '', start: data?.start_url || '', display: data?.display || '' };
  })))()`);
  check(manifests.every((m) => m.status === 200 && /FreeSandbox/.test(m.name) &&
      m.lang === m.code && m.display === 'standalone') && manifests[0].name !== manifests[1].name,
  'localized PWA manifests are installable', JSON.stringify(manifests));
} catch (e) {
  exitCode = 2;
  console.log(`ERROR ${e.stack || e.message || e}`);
} finally {
  if (results.some((r) => !r.ok)) exitCode = 1;
  if (jsonOut) {
    try { writeFileSync(jsonOut, JSON.stringify({ url: URL_TARGET, results }, null, 2)); } catch (e) { console.log(`WARN could not write ${jsonOut}: ${e.message}`); }
  }
  ws.close();
  cleanup();
}
process.exit(exitCode);
