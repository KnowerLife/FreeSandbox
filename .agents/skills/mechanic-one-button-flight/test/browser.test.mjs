// Headless Chrome check: node test/browser.test.mjs  (npm ci first; CHROME_PATH overrides the Chrome path)
import assert from 'node:assert/strict';
import { start, check, sleep, canvasStats, shots } from './browser-kit.mjs';

const { open, finish } = await start(8771, { touch: true });
const G = (page) => page.evaluate(() => window.__game);

const a = await open('?autopilot&seed=3');
await check('page loads and the render loop runs', async () => {
  await a.page.waitForFunction(() => window.__game && window.__game.frames > 30, { timeout: 15000 });
});
await check('autopilot clears at least 8 gates in the browser', async () => {
  await a.page.waitForFunction(() => window.__game.score >= 8, { timeout: 60000 });
  return `score ${(await G(a.page)).score}`;
});
await check('frame is drawn (sky, gates, moth)', async () => {
  const s = await canvasStats(a.page); assert.ok(s.colours > 40, JSON.stringify(s)); return `${s.colours} colour bins`;
});
await shots(a.page, 'flight', 30, 90);
await check('screenshot and GIF frames written', async () => {});

const b = await open('?seed=3');
await check('ready state waits for the first input', async () => {
  await sleep(800); const s = await G(b.page); assert.equal(s.state, 'ready'); assert.equal(s.flaps, 0);
});
await check('one tap (touch) starts the run and flaps upward', async () => {
  await b.page.touchscreen.tap(480, 270); await sleep(60);
  const s = await G(b.page); assert.equal(s.state, 'flying'); assert.ok(s.flaps >= 1); return `vy ${s.vy.toFixed(0)}`;
});
await check('Space flaps too (keyboard)', async () => {
  const f = (await G(b.page)).flaps; await b.page.keyboard.press('Space'); await sleep(60);
  assert.ok((await G(b.page)).flaps > f);
});
await check('with no input the moth falls and the run ends', async () => {
  await b.page.waitForFunction(() => window.__game.state === 'dead', { timeout: 6000 });
});
await check('a tap after the short lockout restarts', async () => {
  await sleep(600); await b.page.mouse.click(480, 270); await sleep(80);
  assert.equal((await G(b.page)).state, 'ready');
});
await check('no console errors, page errors or failed requests', async () => {
  assert.deepEqual([...a.problems, ...b.problems], []);
});
await finish();
