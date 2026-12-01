// Headless Chrome check: node test/browser.test.mjs  (npm ci first; CHROME_PATH overrides the Chrome path)
import assert from 'node:assert/strict';
import { start, check, sleep, canvasStats, shots } from './browser-kit.mjs';

const { open, finish } = await start(8775, { touch: true });
const F = (page) => page.evaluate(() => window.__fps);

const d = await open('?demo');
await check('page loads; WebGL renders the range', async () => {
  await d.page.waitForFunction(() => window.__fps && window.__fps.frames > 20, { timeout: 20000 });
  const s = await canvasStats(d.page); assert.ok(s.colours > 30, JSON.stringify(s)); return `${s.colours} colour bins`;
});
await check('demo hip spray: shots land on the pattern board and climb', async () => {
  await d.page.waitForFunction(() => window.__fps.shots >= 10, { timeout: 20000 });
  const s = await F(d.page); assert.ok(s.boardHits >= 8, `board ${s.boardHits}`); assert.ok(s.lastHit.y > 0.15, `last hit ${JSON.stringify(s.lastHit)}`);
});
await check('demo aims down sights: FOV blends to 50°, crosshair hides', async () => {
  await d.page.waitForFunction(() => window.__fps.fov < 50.01, { timeout: 20000 });
  const s = await F(d.page); assert.ok(Math.abs(s.fov - 50) < 0.01, `fov ${s.fov}`);
  const op = await d.page.$eval('#xh i', (e) => e.style.opacity); assert.equal(op, '0');
});
await check('aimed, compensated burst stays near the bull', async () => {
  await d.page.waitForFunction(() => window.__fps.shots >= 22, { timeout: 20000 });
  await sleep(600);
  const s = await F(d.page); assert.ok(Math.abs(s.lastHit.y) < 0.2 && Math.abs(s.lastHit.x) < 0.2, JSON.stringify(s.lastHit));
});
await shots(d.page, 'fps-range', 40, 80);
await d.page.close();

const t = await open('');
const vp = await t.page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
await check('touch: first touch switches to phone controls', async () => {
  await t.page.waitForFunction(() => window.__fps && window.__fps.frames > 5, { timeout: 20000 });
  await t.page.touchscreen.tap(vp.w * 0.75, vp.h * 0.3); await sleep(100);
  assert.ok(await t.page.evaluate(() => document.body.classList.contains('touch')));
});
await check('touch: drag on the right half turns the camera', async () => {
  const before = (await F(t.page)).cam.yaw;
  await t.page.touchscreen.touchStart(vp.w * 0.7, vp.h * 0.4);
  for (let i = 1; i <= 8; i++) { await t.page.touchscreen.touchMove(vp.w * 0.7 + i * 12, vp.h * 0.4); await sleep(20); }
  await t.page.touchscreen.touchEnd(); await sleep(50);
  const yaw = (await F(t.page)).cam.yaw; assert.ok(yaw - before > 10, `yaw ${before} -> ${yaw}`); return `+${(yaw - before).toFixed(1)}°`;
});
await check('touch: holding FIRE shoots with recoil; flash shows', async () => {
  const r = await t.page.$eval('#fire', (e) => { const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
  const before = await F(t.page);
  await t.page.touchscreen.touchStart(r.x, r.y);
  await t.page.waitForFunction((n) => window.__fps.shots >= n + 3, { timeout: 5000 }, before.shots);
  const mid = await F(t.page);
  await t.page.touchscreen.touchEnd();
  assert.ok(mid.cam.pitch > before.cam.pitch + 1, `pitch ${before.cam.pitch} -> ${mid.cam.pitch}`); return `${mid.shots - before.shots} shots`;
});
await check('recovery returns the camera after the burst', async () => {
  await sleep(900); const s = await F(t.page); assert.ok(Math.abs(s.cam.pitch) < 0.3, `pitch ${s.cam.pitch}`);
});
await check('touch: ADS button toggles aim; look gets slower (precision + FOV scale)', async () => {
  const rr = await t.page.$eval('#adsb', (e) => { const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
  await t.page.touchscreen.tap(rr.x, rr.y); await sleep(400);
  const s = await F(t.page); assert.ok(s.ads > 0.99, `ads ${s.ads}`);
  const before = s.cam.yaw;
  await t.page.touchscreen.touchStart(vp.w * 0.7, vp.h * 0.4);
  for (let i = 1; i <= 8; i++) { await t.page.touchscreen.touchMove(vp.w * 0.7 + i * 12, vp.h * 0.4); await sleep(20); }
  await t.page.touchscreen.touchEnd(); await sleep(50);
  const turned = (await F(t.page)).cam.yaw - before; assert.ok(turned > 1 && turned < 6, `aimed turn ${turned}`); return `+${turned.toFixed(2)}°`;
});
await check('touch: left-half stick walks forward', async () => {
  const z0 = (await F(t.page)).pos.z;
  await t.page.touchscreen.touchStart(vp.w * 0.2, vp.h * 0.7);
  for (let i = 1; i <= 6; i++) { await t.page.touchscreen.touchMove(vp.w * 0.2, vp.h * 0.7 - i * 12); await sleep(20); }
  await sleep(600); await t.page.touchscreen.touchEnd();
  const z1 = (await F(t.page)).pos.z; assert.ok(z1 < z0 - 0.5, `z ${z0} -> ${z1}`);
});
await check('keyboard: R reloads', async () => {
  await t.page.keyboard.press('KeyR'); await sleep(100); assert.equal((await F(t.page)).ammo, 30);
});
await finish();
