// Headless Chrome check: node test/browser.test.mjs  (npm ci first; CHROME_PATH overrides the Chrome path)
import assert from 'node:assert/strict';
import { start, check, sleep, canvasStats, shots } from './browser-kit.mjs';

const { open, finish } = await start(8774, { touch: true });
const TD = (page) => page.evaluate(() => window.__td);
// tap the centre of grid cell (cx, cy) on the 960x540 canvas
async function tap(page, cx, cy) {
  const box = await page.$eval('canvas', (c) => { const r = c.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  await page.touchscreen.tap(box.x + (cx + 0.5) * 60 * box.w / 960, box.y + (cy + 0.5) * 60 * box.h / 540);
  await sleep(120);
}
const tool = (page, t) => page.click(`[data-tool="${t}"]`);

const a = await open('');
await check('page loads; starting layout is fully powered (9/10)', async () => {
  await a.page.waitForFunction(() => window.__td && window.__td.frames > 20, { timeout: 15000 });
  const s = await TD(a.page); assert.equal(s.unpowered, 0); assert.equal(s.spare, 1); return `${s.powered} towers`;
});
await check('tap-to-build a gun next to the source: over capacity, stays unpowered', async () => {
  await tool(a.page, 'gun'); await tap(a.page, 9, 3);
  const s = await TD(a.page); const n = s.nodes.find((q) => q.x === 9 && q.y === 3);
  assert.ok(n && n.connected && !n.powered, JSON.stringify(n)); assert.equal(s.unpowered, 1);
});
await check('a tower out of link range shows NO LINK', async () => {
  await tap(a.page, 14, 7);
  const n = (await TD(a.page)).nodes.find((q) => q.x === 14 && q.y === 7); assert.equal(n.connected, false);
});
await check('selling the first relay browns out the towers behind it, and frees power', async () => {
  await tool(a.page, 'sell'); await tap(a.page, 5, 4);
  const s = await TD(a.page); const ev = s.events.at(-1);
  assert.equal(ev.what, 'sell relay'); assert.equal(ev.lost, 1, JSON.stringify(ev)); assert.equal(ev.gained, 1, 'the waiting gun takes the freed power');
  assert.ok(!s.nodes.find((q) => q.x === 4 && q.y === 3).powered);
});
await check('building the relay back: the older gun gets its power back (build order wins)', async () => {
  await tool(a.page, 'relay'); await tap(a.page, 5, 4);
  const s = await TD(a.page); assert.equal(s.nodes.find((q) => q.x === 5 && q.y === 4).powered, true);
  assert.equal(s.nodes.find((q) => q.x === 4 && q.y === 3).powered, true); assert.equal(s.nodes.find((q) => q.x === 9 && q.y === 3).powered, false);
  assert.equal(s.events.at(-1).lost, 1); return `spare ${s.spare}, unpowered ${s.unpowered}`;
});
await check('path cells cannot be built on', async () => {
  const before = (await TD(a.page)).nodes.length; await tool(a.page, 'gun'); await tap(a.page, 6, 3);
  assert.equal((await TD(a.page)).nodes.length, before);
});
await check('beam tool: tap aims the beam, it travels at its capped speed', async () => {
  await tool(a.page, 'beam'); await tap(a.page, 2, 7); await sleep(100);
  const mid = (await TD(a.page)).beam; assert.ok(mid.x > 2.5, `already there? ${JSON.stringify(mid)}`);
  await sleep(1500); const end = (await TD(a.page)).beam; assert.ok(Math.hypot(end.x - 2, end.y - 7) < 0.3, JSON.stringify(end));
});
await check('night hides far enemies from the towers', async () => {
  await a.page.click('#night');
  await a.page.waitForFunction(() => window.__td.enemies >= 3, { timeout: 15000 });
  await a.page.waitForFunction(() => window.__td.visible < window.__td.enemies, { timeout: 10000 });
  const s = await TD(a.page); return `${s.visible}/${s.enemies} visible`;
});

await a.page.close();   // one live page at a time: SwiftShader is slow
const d = await open('?demo');
await check('demo: night + brownout + rebuild script runs, beam chases the lead enemy', async () => {
  await d.page.waitForFunction(() => window.__td && window.__td.t > 10.5, { timeout: 60000 });
  const s = await TD(d.page); assert.equal(s.night, true);
  assert.deepEqual(s.events.map((e) => e.what), ['sell relay', 'build relay', 'build gun']); assert.ok(s.events[0].lost >= 1);
  assert.ok(s.kills > 0 && s.shots > 0, `kills ${s.kills}`);
});
await shots(d.page, 'td-night', 36, 90);
await check('demo defence holds the early waves (no reset in 20 s)', async () => {
  await d.page.waitForFunction(() => window.__td.t > 20, { timeout: 60000 });
  const s = await TD(d.page); assert.equal(s.deaths, 0); assert.ok(s.lives >= 15, `lives ${s.lives}`); return `lives ${s.lives}, kills ${s.kills}`;
});
await check('frame is drawn (grid, cables, darkness, beam, HUD)', async () => {
  const s = await canvasStats(d.page); assert.ok(s.colours > 40, JSON.stringify(s)); return `${s.colours} colour bins`;
});
await finish();
