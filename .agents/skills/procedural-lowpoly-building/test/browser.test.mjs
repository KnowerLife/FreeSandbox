// Headless Chrome check: node test/browser.test.mjs  (npm ci first; CHROME_PATH overrides the Chrome path)
import assert from 'node:assert/strict';
import { start, check, sleep, canvasStats, shots } from './browser-kit.mjs';

const { open, finish } = await start(8776);
const B = (page) => page.evaluate(() => window.__bld);

const s = await open('?sheet');
await check('contact sheet renders all three buildings in four views', async () => {
  await s.page.waitForFunction(() => window.__bld && window.__bld.frames > 5, { timeout: 20000 });
  const st = await canvasStats(s.page); assert.ok(st.colours > 40, JSON.stringify(st)); return `${st.colours} colour bins`;
});
for (const id of ['bakery', 'clock-hall', 'harbor-tower']) {
  await check(`${id}: validator passes in the browser`, async () => {
    const r = (await B(s.page)).results.find((x) => x.id === id); assert.ok(r.ok, r.errors.join('; ')); return `${r.stats.triangles} tris`;
  });
  await check(`${id}: rendered front and side silhouettes match the measured geometry`, async () => {
    const r = (await B(s.page)).results.find((x) => x.id === id);
    assert.ok(r.iou_front > 0.9 && r.iou_side > 0.9, `front ${r.iou_front}, side ${r.iou_side}`); return `IoU ${(r.iou_front * 100).toFixed(1)}% / ${(r.iou_side * 100).toFixed(1)}%`;
  });
}
await sleep(300);
await s.page.screenshot({ path: new URL('../shots/sheet.png', import.meta.url).pathname });
await s.page.close();

const t = await open('');
await check('turntable view: buttons switch the building', async () => {
  await t.page.waitForFunction(() => window.__bld && window.__bld.frames > 5, { timeout: 20000 });
  await t.page.click('#bar button:nth-child(3)'); await sleep(200); assert.equal((await B(t.page)).selected, 2);
});
await shots(t.page, 'turntable', 36, 110);
await check('turntable frame is drawn', async () => { const st = await canvasStats(t.page); assert.ok(st.colours > 30, JSON.stringify(st)); });
await finish();
