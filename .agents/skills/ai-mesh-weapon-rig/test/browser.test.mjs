// The rigged GLB inside the Pier Range FPS example, in headless Chrome (TAP). Needs `npm ci` for puppeteer-core.
// CHROME_PATH overrides /usr/bin/google-chrome. Writes shots/fps-*.png and shots/sheet.png.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { serve } from './serve.mjs';

const root = path.resolve(import.meta.dirname, '..');
const PORT = 8785, base = `http://localhost:${PORT}/`;
let n = 0, failed = 0;
async function check(name, fn) {
  n++;
  try { const extra = await fn(); console.log(`ok ${n} - ${name}${extra ? ` (${extra})` : ''}`); }
  catch (e) { failed++; console.log(`not ok ${n} - ${name}: ${String(e.message).split('\n')[0]}`); }
}
const assert = (c, m) => { if (!c) throw new Error(m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(path.join(root, 'shots'), { recursive: true });

const server = await serve(PORT, root);
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
async function open(query) {
  const page = await browser.newPage(); await page.setViewport({ width: 960, height: 540 });
  const problems = [], requests = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('requestfailed', (r) => problems.push('failed ' + r.url()));
  page.on('request', (r) => requests.push(r.url()));
  await page.goto(base + 'viewer/index.html' + query, { waitUntil: 'load' });
  return { page, problems, requests };
}
const state = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__fps)));
const ready = (page) => page.waitForFunction(() => window.__fps?.rig?.ready || window.__fps?.rig?.error, { timeout: 30000 });
// brightest pixel (luma) in a 24 px box around the muzzle, read from the WebGL canvas (preserveDrawingBuffer)
const muzzleLuma = (page) => page.evaluate(() => {
  const S = window.__fps, [x, y] = S.rig.muzzleScreen, gl = document.querySelector('canvas');
  const c = document.createElement('canvas'); c.width = innerWidth; c.height = innerHeight;
  const g = c.getContext('2d'); g.drawImage(gl, 0, 0, innerWidth, innerHeight);
  const d = g.getImageData(Math.max(0, x - 12), Math.max(0, y - 12), 24, 24).data; let best = 0;
  for (let i = 0; i < d.length; i += 4) best = Math.max(best, 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]);
  return { flash: S.flash, luma: Math.round(best) };
});

const demo = await open('?demo');
await check('viewer loads the rigged GLB with no errors', async () => {
  await ready(demo.page); const S = await state(demo.page);
  assert(!S.rig.error, S.rig.error); assert(!demo.problems.length, demo.problems.join('; '));
  assert(JSON.stringify(S.rig.clips) === '["fire","reload","inspect"]', `clips ${S.rig.clips}`);
  assert(demo.requests.some((u) => u.endsWith('/example/rivet-launcher.glb')), 'GLB not requested');
  return S.rig.clips.join(', ');
});
await check('muzzle flash sits on socket_muzzle, in front of the prop', async () => {
  await demo.page.waitForFunction(() => window.__fps.rig.muzzleLocal, { timeout: 5000 });
  const S = await state(demo.page); assert(S.rig.muzzle, 'no socket'); assert(S.rig.muzzleLocal[2] < -0.2, `muzzle z ${S.rig.muzzleLocal}`);
  return `local ${S.rig.muzzleLocal.join(', ')}`;
});
await sleep(900);
await demo.page.screenshot({ path: path.join(root, 'shots/fps-hip-fire.png') });
await check('demo spray plays the fire clip once per shot', async () => {
  const S = await state(demo.page); assert(S.shots > 3, `shots ${S.shots}`);
  assert(S.rig.plays.fire >= S.shots - 1, `fire played ${S.rig.plays.fire} for ${S.shots} shots`);
  return `${S.shots} shots, fire played ${S.rig.plays.fire}`;
});
await sleep(3200 - 900);
await demo.page.screenshot({ path: path.join(root, 'shots/fps-ads-fire.png') });

const live = await open('');
await ready(live.page);
await live.page.waitForFunction(() => window.__fps.rig.magLocalY !== undefined, { timeout: 5000 });
await check('muzzle flash is visible at the socket while firing', async () => {
  await live.page.mouse.move(480, 270); await live.page.mouse.down();
  let lit = 0, dark = 255;
  for (let i = 0; i < 30; i++) { const r = await muzzleLuma(live.page); if (r.flash) lit = Math.max(lit, r.luma); else dark = Math.min(dark, r.luma); await sleep(15); }
  await live.page.mouse.up(); await sleep(400);
  assert(lit > 200 && lit - dark > 40, `flash luma ${lit} vs ${dark}`);
  return `luma ${lit} with flash, ${dark} without`;
});
await check('R plays reload; the cartridge drops; holding fire does not interrupt it', async () => {
  const rest = (await state(live.page)).rig.magLocalY;
  await live.page.mouse.move(480, 270); await live.page.mouse.down();
  await sleep(300); await live.page.keyboard.press('KeyR'); await sleep(450);
  const S = await state(live.page); await live.page.mouse.up();
  assert(S.rig.playing === 'reload', `playing ${S.rig.playing}`); assert(S.rig.plays.reload === 1, 'reload not played');
  assert(rest - S.rig.magLocalY > 0.08, `cartridge moved ${(rest - S.rig.magLocalY).toFixed(3)} m`);
  return `cartridge down ${(rest - S.rig.magLocalY).toFixed(3)} m while the trigger is held`;
});
await check('F plays inspect', async () => {
  await sleep(1500); await live.page.keyboard.press('KeyF'); await sleep(200);
  const S = await state(live.page); assert(S.rig.playing === 'inspect', `playing ${S.rig.playing}`);
});
for (const [clip, t] of [['reload', 0.6], ['inspect', 0.66]]) {
  await live.page.evaluate((c, s) => window.__rigPose(c, s), clip, t); await sleep(120);
  await live.page.screenshot({ path: path.join(root, `shots/fps-${clip}.png`) });
}

await check('?box keeps the original box carbine and loads no GLB', async () => {
  const b = await open('?box'); await sleep(500); const S = await state(b.page);
  assert(!S.rig.ready && !b.requests.some((u) => u.endsWith('.glb')), 'GLB loaded'); assert(!b.problems.length, b.problems.join('; '));
  await b.page.close();
});
await check('a missing GLB is reported, not thrown', async () => {
  const b = await open('?glb=../example/missing.glb'); await ready(b.page); const S = await state(b.page);
  assert(S.rig.error && !S.rig.ready, 'no error recorded'); await b.page.close();
});

await check('contact sheet: Blender poses above, FPS views below', async () => {
  const top = ['rest', 'fire', 'reload', 'inspect'].map((t) => `shots/rig-${t}.png`).filter((f) => existsSync(path.join(root, f)));
  const bottom = ['hip-fire', 'ads-fire', 'reload', 'inspect'].map((t) => `shots/fps-${t}.png`);
  const p = await browser.newPage(); await p.setViewport({ width: 1280, height: top.length ? 640 : 360 });
  const img = (f, w, h) => `<img src="../${f}" style="width:${w}px;height:${h}px;object-fit:cover;display:block">`;
  mkdirSync(path.join(root, 'out'), { recursive: true });
  writeFileSync(path.join(root, 'out/sheet.html'), `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#2b2b2b"><div style="display:flex;flex-wrap:wrap;width:1280px">${top.map((f) => img(f, 320, 300).replace("object-fit:cover", "object-fit:contain")).join('')}${bottom.map((f) => img(f, 320, 180)).join('')}</div><div style="font:18px sans-serif;color:#ddd;padding:10px 16px">GameSkill 出品 · ai-mesh-weapon-rig · fictional rivet launcher (rest, fire, reload, inspect), then the same GLB as the Pier Range viewmodel</div></body>`);
  await p.goto(base + 'out/sheet.html', { waitUntil: 'networkidle0' });
  await p.setViewport({ width: 1280, height: (top.length ? 300 : 0) + 180 + 42 });
  await p.screenshot({ path: path.join(root, 'shots/sheet.png') }); await p.close();
  return `${top.length + bottom.length} tiles`;
});

await browser.close(); server.close();
console.log(`1..${n}`);
console.log(`\n${n - failed}/${n} browser checks passed`);
if (failed) process.exitCode = 1;
