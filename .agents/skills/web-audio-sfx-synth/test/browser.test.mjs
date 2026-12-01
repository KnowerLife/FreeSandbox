// Headless Chrome check: node test/browser.test.mjs  (npm ci first; CHROME_PATH overrides the Chrome path)
import assert from 'node:assert/strict';
import { start, check, sleep, shots } from './browser-kit.mjs';

const { open, finish } = await start(8772);
const { page, problems } = await open('', { width: 960, height: 600 });
const R = () => page.evaluate(() => window.__sfx);

await check('all 12 recipes render offline (OfflineAudioContext)', async () => {
  await page.waitForFunction(() => window.__sfx && window.__sfx.ready, { timeout: 20000 });
  assert.equal(Object.keys((await R()).renders).length, 12);
});
const renders = (await R()).renders;
for (const [name, s] of Object.entries(renders)) {
  await check(`${name}: audible, no clipping, no NaN, ends in silence`, async () => {
    assert.equal(s.bad, 0); assert.ok(s.peak > 0.05, `peak ${s.peak}`); assert.ok(s.peak < 0.99, `peak ${s.peak}`); assert.ok(s.tail < 0.01, `tail ${s.tail}`);
    return `peak ${s.peak.toFixed(2)}, rms ${s.rms.toFixed(3)}`;
  });
}
await check('AudioContext stays off until the first user gesture', async () => {
  assert.equal(await page.evaluate(() => document.getElementById('state').textContent.includes('off')), true);
});
await check('a click unlocks audio and plays (context running)', async () => {
  await page.click('[data-sound="coin"]'); await sleep(300);
  const r = await R(); assert.ok(r.plays.some((p) => p.name === 'coin' && p.ok)); 
  assert.match(await page.$eval('#state', (e) => e.textContent), /running/);
});
await check('limiter: 10 fast footsteps are thinned out', async () => {
  const before = (await R()).rejected;
  for (let i = 0; i < 10; i++) await page.click('[data-sound="footstep"]');
  const r = await R(); assert.ok(r.rejected - before >= 3, `rejected ${r.rejected - before}`);
  return `${r.rejected - before} of 10 skipped`;
});
await check('spatial: a shot on the left is panned left, on the right panned right', async () => {
  const box = await (await page.$('#stage')).boundingBox();
  await page.mouse.click(box.x + 20, box.y + 30); await sleep(80);
  await page.mouse.click(box.x + box.width - 20, box.y + 30); await sleep(80);
  const shots = (await R()).plays.filter((p) => p.name === 'shoot' && p.ok);
  assert.ok(shots.at(-2).pan < -0.8 && shots.at(-1).pan > 0.8, JSON.stringify(shots.slice(-2)));
});
await check('mute toggles without errors', async () => {
  await page.click('#mute'); assert.equal(await page.$eval('#mute', (e) => e.textContent), 'Unmute');
  await page.click('#mute');
});
for (const name of ['explosion', 'powerup', 'laser']) await page.click(`[data-sound="${name}"]`);
await shots(page, 'soundboard', 1, 50);
await check('screenshot written', async () => {});
await check('no console errors, page errors or failed requests', async () => { assert.deepEqual(problems, []); });
await finish();
