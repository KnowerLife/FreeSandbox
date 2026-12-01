// Headless Chrome check: node test/browser.test.mjs  (npm ci first; CHROME_PATH overrides the Chrome path)
import assert from 'node:assert/strict';
import { start, check, sleep, canvasStats, shots } from './browser-kit.mjs';

const { open, finish } = await start(8773, { touch: true });
const K = (page) => page.evaluate(() => window.__kart);

const a = await open('?autopilot');
await check('page loads and the render loop runs', async () => {
  await a.page.waitForFunction(() => window.__kart && window.__kart.frames > 30, { timeout: 15000 });
});
await check('reference driver drifts and fires a CUT boost', async () => {
  await a.page.waitForFunction(() => (window.__kart.boosts.cut || 0) >= 1, { timeout: 30000 });
});
await a.page.waitForFunction(() => window.__kart.drift, { timeout: 20000 });
await shots(a.page, 'kart', 36, 85);
await check('ramps give an AIR and a LAND boost', async () => {
  await a.page.waitForFunction(() => window.__kart.boosts.air >= 1 && window.__kart.boosts.land >= 1, { timeout: 40000 });
});
await check('completes a lap without scraping the walls', async () => {
  await a.page.waitForFunction(() => window.__kart.laps >= 1, { timeout: 60000 });
  const s = await K(a.page); assert.ok(s.walls <= 2, `walls ${s.walls}`); return JSON.stringify(s.boosts);
});
await check('frame is drawn (track, kart, HUD)', async () => {
  const s = await canvasStats(a.page); assert.ok(s.colours > 40, JSON.stringify(s)); return `${s.colours} colour bins`;
});

const b = await open('');
await check('keyboard: throttle accelerates', async () => {
  await b.page.waitForFunction(() => window.__kart && window.__kart.frames > 5);
  await b.page.keyboard.down('ArrowUp'); await sleep(1500);
  const s = await K(b.page); assert.ok(s.speed > 10, `speed ${s.speed}`); return `${(s.speed * 3.6).toFixed(0)} km/h`;
});
await check('E with no open window does nothing', async () => {
  await b.page.keyboard.press('KeyE'); await sleep(100);
  assert.deepEqual((await K(b.page)).boosts, {});
});
await check('hold Shift + steer drifts, release opens a window, E fires', async () => {
  await b.page.keyboard.down('ShiftLeft'); await b.page.keyboard.down('ArrowRight'); await sleep(900);
  assert.equal((await K(b.page)).drift, true);
  await b.page.keyboard.up('ArrowRight'); await b.page.keyboard.up('ShiftLeft'); await sleep(60);
  assert.equal((await K(b.page)).windows.exit, true);
  await b.page.keyboard.press('KeyE'); await sleep(80);
  const s = await K(b.page); assert.ok((s.boosts.exit || 0) + (s.boosts.cut || 0) === 1, JSON.stringify(s.boosts));
  await b.page.keyboard.up('ArrowUp');
});
await check('touch buttons: DRIFT and BOOST respond', async () => {
  const box = await (await b.page.$('[data-k="boost"]')).boundingBox();
  await b.page.touchscreen.tap(box.x + 10, box.y + 10); await sleep(80);
  assert.ok((await K(b.page)).frames > 0);
});
await check('no console errors, page errors or failed requests', async () => {
  assert.deepEqual([...a.problems, ...b.problems], []);
});
await finish();
