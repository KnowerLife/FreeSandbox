#!/usr/bin/env node
// check-game: open a browser game headless, press keys, take screenshots, report PASS/FAIL.
//   node tools/check-game.mjs <folder-or-url> [--keys "ArrowRight:600,Space"] [--wait 1500] [--mobile]
//        [--out check-report] [--no-input-check] [--port N]
// Needs puppeteer-core (npm ci) and Chrome (CHROME_PATH, default /usr/bin/google-chrome).
// Exit code 0 = PASS, 1 = FAIL, 2 = could not run. gameskill.dev original, MIT.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { decodePng, pixelStats, diffRatio, parseKeys, parseArgs, verdict } from './check-core.mjs';

const args = parseArgs(process.argv.slice(2));
const target = args._[0];
if (!target) { console.error('usage: node tools/check-game.mjs <folder-or-url> [--keys ...] [--mobile] [--out dir]'); process.exit(2); }
const outDir = path.resolve(args.out || 'check-report');
const keys = parseKeys(args.keys || 'ArrowLeft:400,ArrowRight:400,ArrowUp:300,Space');
const wait = Number(args.wait || 1500);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
function serveDir(dir, port) {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.join(dir, url.endsWith('/') ? url + 'index.html' : url);
    if (!file.startsWith(dir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
  });
  return new Promise((ok, fail) => { server.on('error', fail); server.listen(port, () => ok(server)); });
}

let server = null, browser = null;
try {
  const { default: puppeteer } = await import('puppeteer-core');
  let url = target;
  if (!/^https?:\/\//.test(target)) {
    const dir = path.resolve(fs.existsSync(target) && fs.statSync(target).isFile() ? path.dirname(target) : target);
    const page = fs.existsSync(target) && fs.statSync(target).isFile() ? path.basename(target) : '';
    server = await serveDir(dir, Number(args.port || 0)); url = `http://localhost:${server.address().port}/${page}`;   // port 0 = any free port
  }
  browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage();
  const mobile = !!args.mobile, viewport = mobile ? { width: 390, height: 844, hasTouch: true, isMobile: true } : { width: 960, height: 540 };
  await page.setViewport(viewport);
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') { const at = m.location()?.url; problems.push(`console: ${m.text()}${at ? ` (${at})` : ''}`); } });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message.split('\n')[0]}`));
  page.on('requestfailed', (r) => problems.push(`requestfailed: ${r.url()}`));
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`http ${r.status()}: ${r.url()}`); });
  fs.mkdirSync(outDir, { recursive: true });
  const shot = async (name) => { const file = path.join(outDir, `${name}.png`); const buf = Buffer.from(await page.screenshot({ type: 'png' })); fs.writeFileSync(file, buf); return { file, img: decodePng(buf) }; };

  const t0 = Date.now();
  await page.goto(url, { waitUntil: 'load', timeout: 20000 });
  const loadMs = Date.now() - t0;
  await sleep(wait);
  const start = await shot('1-start');
  await sleep(400);
  const idle = await shot('2-idle');
  // a click in the middle first: many games start or unlock audio on the first gesture
  const vp = page.viewport();
  if (mobile) await page.touchscreen.tap(vp.width / 2, vp.height / 2); else await page.mouse.click(vp.width / 2, vp.height / 2);
  await sleep(200);
  const before = await shot('3-before-keys');
  for (const k of keys) { await page.keyboard.down(k.key); await sleep(k.hold); await page.keyboard.up(k.key); await sleep(60); }
  await sleep(300);
  const after = await shot('4-after-keys');
  const info = await page.evaluate(() => ({ title: document.title, overflowX: document.documentElement.scrollWidth > innerWidth + 1, canvases: document.querySelectorAll('canvas').length }));

  const stats = { start: pixelStats(start.img), after: pixelStats(after.img) };
  const diffs = { idle: diffRatio(start.img, idle.img), input: diffRatio(before.img, after.img), startToAfter: diffRatio(start.img, after.img) };
  // the input check compares against the start frame too, so a game that only reacts to the first click still passes
  const inputDiff = Math.max(diffs.input, diffs.startToAfter);
  const v = verdict({ problems, start: stats.start, after: stats.after, inputDiff, idleDiff: diffs.idle, inputChecked: !args['no-input-check'], title: info.title, overflowX: info.overflowX, loadMs });
  const report = { url, viewport: mobile ? 'mobile 390x844' : 'desktop 960x540', verdict: v.pass ? 'PASS' : 'FAIL', reasons: v.reasons, warnings: v.warnings,
    problems, stats, diffs: Object.fromEntries(Object.entries(diffs).map(([k, x]) => [k, +x.toFixed(4)])), loadMs, keys, page: info,
    screenshots: [start.file, idle.file, before.file, after.file].map((f) => path.relative(process.cwd(), f)), checkedAt: new Date().toISOString() };
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(`${report.verdict} ${url}`);
  for (const r of v.reasons) console.log(`  FAIL: ${r}`);
  for (const w of v.warnings) console.log(`  warn: ${w}`);
  console.log(`  report: ${path.relative(process.cwd(), path.join(outDir, 'report.json'))}`);
  process.exitCode = v.pass ? 0 : 1;
} catch (e) {
  console.error(`could not run the check: ${e.message}`); process.exitCode = 2;
} finally {
  if (browser) await browser.close();
  if (server) server.close();
}
