// Headless Chrome check: node test/browser.test.mjs   (needs `npm i` for puppeteer-core and a Chrome;
// set CHROME_PATH if it is not /usr/bin/google-chrome). Writes shots/scene.png and shots/frames/*.png.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { serve } from './serve.mjs';

const root = path.resolve(import.meta.dirname, '..');
const PORT = 8766, BASE = `http://localhost:${PORT}/`;
const server = await serve(PORT);
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
let n = 0; const ok = (name) => { n++; console.log('ok', name); };

async function open(query = '') {
  const page = await browser.newPage(); await page.setViewport({ width: 960, height: 540 });
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  page.on('requestfailed', (r) => problems.push('requestfailed: ' + r.url()));
  page.on('response', (r) => { if (r.status() >= 400 && !query.includes('model=')) problems.push(`http ${r.status()}: ${r.url()}`); });
  await page.goto(BASE + query, { waitUntil: 'load' });
  return { page, problems };
}
const S = (page) => page.evaluate(() => ({ ...window.__scene, teleport: undefined }));

try {
  // 1. normal load
  const { page, problems } = await open('?autopilot');
  await page.waitForFunction(() => window.__scene.ready || window.__scene.error, { timeout: 30000 });
  let s = await S(page);
  assert.equal(s.error, null, s.error); ok('glb loaded asynchronously');
  assert.ok(s.extensions.includes('KHR_draco_mesh_compression')); assert.ok(s.triangles > 2000 && s.triangles < 3100, String(s.triangles)); ok(`Draco glb decoded (${s.triangles} tris)`);
  const f0 = s.frames; await new Promise((r) => setTimeout(r, 1500)); s = await S(page);
  assert.ok(s.frames > f0 + 5, `frames ${f0} -> ${s.frames}`); ok(`render loop running (${s.frames - f0} frames in 1.5 s)`);

  // 2. picture is not blank and has sea + hull colours
  const px = await page.evaluate(() => {
    const c = document.querySelector('canvas'); const g = document.createElement('canvas'); g.width = 240; g.height = 135;
    const x = g.getContext('2d'); x.drawImage(c, 0, 0, 240, 135); const d = x.getImageData(0, 0, 240, 135).data;
    const set = new Set(); let blue = 0, wood = 0;
    for (let i = 0; i < d.length; i += 4) { set.add((d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4); if (d[i + 2] > d[i] + 30) blue++; if (d[i] > 60 && d[i] > d[i + 1] + 12 && d[i + 1] >= d[i + 2]) wood++; }
    return { colours: set.size, blue, wood, total: d.length / 4 };
  });
  assert.ok(px.colours > 40, JSON.stringify(px)); assert.ok(px.blue > px.total * 0.3, JSON.stringify(px)); assert.ok(px.wood > px.total * 0.002, JSON.stringify(px));
  ok(`frame has ${px.colours} colour bins, sea ${(px.blue / px.total * 100).toFixed(0)}%, hull ${(px.wood / px.total * 100).toFixed(1)}%`);

  // 3. audio starts on a real key press (autoplay policy) and is running
  assert.equal(s.audio, 'off');
  await page.keyboard.press('KeyM');
  await page.waitForFunction(() => window.__scene.audio === 'running', { timeout: 5000 }); ok('WebAudio context running after first key press');

  // 4. buoyancy: the hull rides the waves (heave, pitch and roll all move, nothing explodes)
  const samples = [];
  for (let i = 0; i < 30; i++) { samples.push((await S(page)).boat); await new Promise((r) => setTimeout(r, 60)); }
  const span = (k) => Math.max(...samples.map((b) => b[k])) - Math.min(...samples.map((b) => b[k]));
  assert.ok(span('y') > 0.03, 'heave ' + span('y')); assert.ok(span('pitch') > 0.01 && span('roll') > 0.005, `pitch ${span('pitch')} roll ${span('roll')}`);
  assert.ok(samples.every((b) => Math.abs(b.y) < 1.5 && Math.abs(b.pitch) < 0.6 && Math.abs(b.roll) < 0.6), 'stable');
  ok(`buoyancy: heave ${span('y').toFixed(2)} m, pitch ${span('pitch').toFixed(3)} rad, roll ${span('roll').toFixed(3)} rad`);

  // 5. autopilot sails through buoys: pickup, particles, next buoy
  await page.waitForFunction(() => window.__scene.score >= 2, { timeout: 40000 }); ok('buoy pickup works (score >= 2)');
  fs.mkdirSync(path.join(root, 'shots/frames'), { recursive: true });
  await page.screenshot({ path: path.join(root, 'shots/scene.png') });
  for (let i = 0; i < 40; i++) { await page.screenshot({ path: path.join(root, `shots/frames/f${String(i).padStart(3, '0')}.png`) }); await new Promise((r) => setTimeout(r, 90)); }
  ok('screenshot + 40 GIF frames written');

  // 6. rock collider stops the boat (no autopilot: hold the throttle into a rock)
  await page.evaluate(() => { location.search = ''; });
  await page.waitForFunction(() => window.__scene && window.__scene.ready, { timeout: 30000 });
  // rock at (11, 6), radius 1.52; boat radius 1.3. Start 6 m south of it, bow north (+Z)
  await page.evaluate(() => window.__scene.teleport(11, 0, 0));
  await page.keyboard.down('KeyW'); await new Promise((r) => setTimeout(r, 2500)); await page.keyboard.up('KeyW');
  s = await S(page); const w = await page.evaluate(() => window.__scene.where());
  assert.ok(s.bumps >= 1, 'bumps ' + s.bumps); assert.ok(Math.hypot(w.boat.x - 11, w.boat.z - 6) >= 1.52 + 1.3 - 0.05, 'boat stopped outside the rock, z=' + w.boat.z.toFixed(2));
  ok('rock circle collider stops the boat (bump sound path hit)');
  assert.deepEqual(problems, []); ok('no console errors, page errors or failed requests');
  await page.close();

  // 7. a missing model is reported on screen, not thrown
  const bad = await open('?model=./assets/missing.glb');
  await bad.page.waitForFunction(() => window.__scene.error, { timeout: 15000 });
  const msg = await bad.page.$eval('#err', (e) => e.textContent);
  assert.ok(msg.length > 0); assert.ok(!bad.problems.some((p) => p.startsWith('pageerror'))); ok('missing glb shows an error overlay, no uncaught exception');
  console.log(`\n${n} browser checks passed`);
} catch (e) { console.error('FAIL', e.message); process.exitCode = 1; }
finally { await browser.close(); server.close(); }
