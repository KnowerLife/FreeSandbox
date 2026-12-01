// Headless-Chrome checks for kit/ambience.js and the Skip Stone example. TAP output.
// npm ci && node test/browser.test.mjs   (CHROME_PATH overrides /usr/bin/google-chrome)
import fs from 'node:fs';
import { start, check, canvasStats, shots, sleep } from './browser-kit.mjs';

const PAGE = 'example/skip-stone/';
const { open, finish } = await start(8817);
const { page, problems } = await open(PAGE, { width: 1120, height: 900 });
await sleep(600);
await page.evaluate(() => window.__skip.pause(true));

await check('page loads with no console errors, failed requests or 404s', async () => { if (problems.length) throw new Error(problems.join('; ')); });
await check('every file is local: no network beyond the page itself', async () => {
  const ext = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).filter((u) => !u.startsWith(location.origin)));
  if (ext.length) throw new Error(ext.join(', '));
});
await check('diorama has open water, grass, a lantern light pool and 12 rain-ripple spots', async () => {
  const s = await page.evaluate(() => window.__skip.sceneStats());
  if (s.water < 8000 || s.grass < 3000 || s.pool < 200 || s.spots !== 12) throw new Error(JSON.stringify(s));
  return JSON.stringify(s);
});
await check('low-res canvas 360x280 shown at an integer device-pixel scale', async () => {
  const r = await page.evaluate(() => { const c = document.getElementById('c'); return { w: c.width, h: c.height, css: parseFloat(c.style.width), dpr: devicePixelRatio }; });
  const k = (r.css * r.dpr) / r.w;
  if (r.w !== 360 || r.h !== 280 || Math.abs(k - Math.round(k)) > 1e-6 || k < 1) throw new Error(JSON.stringify(r));
  return `x${k}`;
});
await check('rendered frame is a real scene (many colours)', async () => {
  const s = await canvasStats(page); if (s.colours < 40) throw new Error(`${s.colours} colours`); return `${s.colours} colour bins`;
});
await check('ambience loop wraps with no seam: frame f and f + period are pixel-identical', async () => {
  const r = await page.evaluate(() => { const a = window.__skip, P = a.AMB.period, eq = (x, y) => x.length === y.length && x.every((v, i) => v === y[i]);
    return { P, wrap0: eq(a.ambienceOnly(0), a.ambienceOnly(P)), wrap7: eq(a.ambienceOnly(7), a.ambienceOnly(P + 7)), wrapNeg: eq(a.ambienceOnly(P - 1), a.ambienceOnly(-1)) }; });
  if (!r.wrap0 || !r.wrap7 || !r.wrapNeg) throw new Error(JSON.stringify(r)); return `period ${r.P} frames`;
});
await check('ambience actually moves: every frame differs from the next', async () => {
  const same = await page.evaluate(() => { const a = window.__skip, P = a.AMB.period; let n = 0;
    for (let f = 0; f < P; f++) { const x = a.ambienceOnly(f), y = a.ambienceOnly(f + 1); if (x.every((v, i) => v === y[i])) n++; } return n; });
  if (same) throw new Error(`${same} frames identical to the next`);
});
await check('ambience is deterministic (no Math.random): the same frame twice is identical', async () => {
  const ok = await page.evaluate(() => { const a = window.__skip; const x = a.ambienceOnly(13), y = a.ambienceOnly(13); return x.every((v, i) => v === y[i]); });
  const src = await page.evaluate(() => fetch('../../kit/ambience.js').then((r) => r.text()));
  if (!ok || /Math\.random/.test(src)) throw new Error('not deterministic');
});

async function throwAt(power) {
  return page.evaluate((target) => {
    const a = window.__skip, G = a.G; a.press();
    let n = 0; while (G.power < target - 0.012 && n++ < 400) a.step(1 / 120);
    const p = G.power; a.release();
    n = 0; while (G.phase !== 'settle' && n++ < 2000) a.step(1 / 60);
    const r = { power: +p.toFixed(2), skips: G.skips, how: G.log.at(-1)?.how, left: G.left };
    n = 0; while (G.phase === 'settle' && n++ < 400) a.step(1 / 60);
    return r;
  }, power);
}
await check('weak throw (power ~0.05) sinks with no skips', async () => {
  const r = await throwAt(0.05); if (r.skips !== 0 || r.how !== 'sink') throw new Error(JSON.stringify(r)); return JSON.stringify(r);
});
await check('strong flat throw (power ~0.9) skips at least 4 times', async () => {
  const r = await throwAt(0.9); if (r.skips < 4) throw new Error(JSON.stringify(r)); return JSON.stringify(r);
});
await check('more wind-up gives more skips (0.3 < 0.6, best so far from 0.9)', async () => {
  const a = await throwAt(0.3), b = await throwAt(0.6);
  const best = await page.evaluate(() => window.__skip.G.best);
  if (!(a.skips < b.skips && b.skips <= best)) throw new Error(JSON.stringify({ a, b, best })); return `${a.skips} < ${b.skips} <= ${best}`;
});
await check('after five throws the round ends; a tap restarts it', async () => {
  const r = await throwAt(0.5);
  const st = await page.evaluate(() => { const G = window.__skip.G; const s = { phase: G.phase, left: G.left, total: G.total }; window.__skip.press(); return { ...s, after: G.phase, leftAfter: G.left }; });
  if (st.phase !== 'over' || st.left !== 0 || st.after !== 'ready' || st.leftAfter !== 5) throw new Error(JSON.stringify(st)); return `total ${st.total}`;
});
await check('keyboard: hold and release space throws', async () => {
  await page.evaluate(() => window.__skip.pause(false));
  await page.focus('#c'); await page.keyboard.down('Space'); await sleep(700); await page.keyboard.up('Space');
  await sleep(150);
  const ph = await page.evaluate(() => window.__skip.G.phase);
  await sleep(2600);
  const left = await page.evaluate(() => window.__skip.G.left);
  if (!['throw', 'fly', 'settle'].includes(ph) || left !== 4) throw new Error(`${ph}, ${left} left`);
});
await check('pointer: press and release on the canvas throws', async () => {
  await page.waitForFunction(() => window.__skip.G.phase === 'ready', { timeout: 8000 });
  const box = await (await page.$('#c')).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await sleep(900); await page.mouse.up();
  await page.waitForFunction(() => window.__skip.G.phase === 'ready', { timeout: 8000 });
  const left = await page.evaluate(() => window.__skip.G.left);
  if (left !== 3) throw new Error(`${left} left`);
});

// screenshot with a stone in flight, then a short loop for the GIF
await page.evaluate(() => { const a = window.__skip, G = a.G; a.pause(true); a.press(); let n = 0; while (G.power < .9 && n++ < 400) a.step(1 / 120); a.release(); for (let k = 0; k < 40; k++) a.step(1 / 60); });
await shots(page, 'skip-stone', 1, 50);
await page.evaluate(() => window.__skip.pause(false));
await shots(page, 'skip-stone-loop', 40, 85);
for (const f of ['skip-stone.gif', 'skip-stone-loop.png']) fs.rmSync(new URL(`../shots/${f}`, import.meta.url), { force: true });

const still = await open(PAGE);
await still.page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
await still.page.reload({ waitUntil: 'load' });
await check('prefers-reduced-motion: rain, smoke and sway hold still', async () => {
  await sleep(300);
  const grab = () => still.page.evaluate(() => Array.from(document.getElementById('c').getContext('2d').getImageData(0, 0, 360, 280).data).join(','));
  const a = await grab(); await sleep(700); const b = await grab();
  if (a !== b) throw new Error('frames differ');
});
await finish();
