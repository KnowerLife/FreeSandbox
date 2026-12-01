// Run the starter's WebAssembly build in headless Chrome: node tests/browser.mjs <web dir> [shot.png]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const [dir, shot] = process.argv.slice(2);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm' };
const server = http.createServer((req, res) => {
  const file = path.join(dir, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(dir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((ok) => server.listen(0, ok));
const port = server.address().port;
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const say = (ok, name, detail = '') => console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ': ' + detail}`);
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  const missing = [];
  page.on('response', (r) => { if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) missing.push(`${r.status()} ${r.url()}`); });
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(m.text()); });
  await page.goto(`http://localhost:${port}/demo.html`, { waitUntil: 'load' });
  const started = await page.waitForSelector('canvas', { timeout: 60000 }).then(() => true, () => false);
  say(started, 'the WebAssembly build starts and creates its canvas', problems.join('; '));
  // WebGL canvases cannot be read back after compositing, so sample a real screenshot instead
  const sample = async () => page.evaluate(async (src) => {
    const img = new Image(); img.src = src; await img.decode();
    const g = document.createElement('canvas'); g.width = 128; g.height = 72;
    const x = g.getContext('2d'); x.drawImage(img, 0, 0, 128, 72); const d = x.getImageData(0, 0, 128, 72).data;
    const bins = new Set(); let sum = 0;
    for (let i = 0; i < d.length; i += 4) { bins.add((d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4); sum += d[i] + d[i + 1] + d[i + 2]; }
    return { colours: bins.size, sum };
  }, 'data:image/png;base64,' + (await page.screenshot({ encoding: 'base64' })));
  await new Promise((r) => setTimeout(r, 2000));
  const a = await sample();
  await new Promise((r) => setTimeout(r, 3000));
  const b = await sample();
  say(a.colours >= 6, `the screen draws the game (${a.colours} colour bins)`, JSON.stringify(a));
  say(a.sum !== b.sum, 'the scripted demo moves: the frame changes over 3 s', JSON.stringify([a, b]));
  say(problems.length === 0 && missing.length === 0, 'no page errors, console errors or missing files', [...problems, ...missing].join('; '));
  if (shot) await page.screenshot({ path: shot });
} catch (e) {
  say(false, 'browser run', e.message);
} finally {
  await browser.close(); server.close();
}
