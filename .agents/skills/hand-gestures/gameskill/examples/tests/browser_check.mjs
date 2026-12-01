// Runs inside a built copy of the starter game (cwd = my-game, after `npm run build`).
// 1. ?bot=1 round: the synthetic player catches motes through the real gesture engine, no page errors.
// 2. "Use my camera" with Chrome's fake camera: the bundled MediaPipe model + wasm load from the game's own
//    folder (no request leaves localhost) and the game switches to camera mode.
// usage: node browser_check.mjs <port> [shot.png]   (CHROME_PATH = a Chrome/Chromium binary)
import { chromium } from 'playwright';
const port = Number(process.argv[2] || 4179), shot = process.argv[3];
const BASE = `http://127.0.0.1:${port}/`;
let fails = 0;
const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio',
    '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox'],
});
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, permissions: ['camera'] });
  const page = await ctx.newPage();
  const errors = [], outside = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => { if (!r.url().startsWith(BASE) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) outside.push(r.url()); });

  await page.goto(BASE + '?bot=1&mute=1&seed=3&round=8');
  await page.waitForFunction(() => window.__game && window.__game.phase === 'play', null, { timeout: 15000 });
  await page.waitForTimeout(5000);
  const mid = await page.evaluate(() => window.__game);
  if (shot) await page.screenshot({ path: shot });
  await page.waitForFunction(() => window.__game.phase === 'results', null, { timeout: 15000 }).catch(() => {});
  const end = await page.evaluate(() => window.__game);
  ok(mid.phase === 'play' && mid.mode !== 'camera', `bot round running (mode ${mid.mode}, ${mid.motes} motes on screen)`);
  ok(end.phase === 'results' && end.caught > 0, `bot round ends with a catch (phase ${end.phase}, caught ${end.caught}, score ${end.score})`);

  await page.goto(BASE + '?mute=1&seed=3');
  await page.waitForSelector('#b-cam', { state: 'visible', timeout: 15000 });
  const model = page.waitForResponse((r) => r.url().includes('models/hand_landmarker.task'), { timeout: 30000 }).catch(() => null);
  await page.click('#b-cam');
  const res = await model;
  ok(!!res && res.ok() && res.url().startsWith(BASE), `model served by the game itself (${res ? res.status() + ' ' + res.url().replace(BASE, '/') : 'no request'})`);
  const mode = await page.waitForFunction(() => window.__game.mode === 'camera' && window.__game.phase === 'play' && window.__game.mode, null, { timeout: 30000 })
    .then((h) => h.jsonValue()).catch(async () => (await page.evaluate(() => window.__game.mode + ' / ' + document.getElementById('err').textContent)));
  ok(mode === 'camera', `fake camera starts the tracker (mode ${mode})`);
  ok(errors.length === 0, `no page errors${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);
  ok(outside.length === 0, `no requests leave the game's own server${outside.length ? ': ' + outside.slice(0, 3).join(', ') : ''}`);
} finally {
  await browser.close();
}
process.exit(fails ? 1 : 0);
