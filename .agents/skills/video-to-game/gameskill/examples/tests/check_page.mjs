// GameSkill check of the game's contract (templates/game.html): ?autostart, ?seed=N, window.__game.state,
// no console errors. Prints PASS/FAIL lines.  usage: node check_page.mjs http://127.0.0.1:PORT/
import fs from 'node:fs';
let chromium;
try { ({ chromium } = await import('playwright-core')); } catch { ({ chromium } = await import('playwright')); }
const base = process.argv[2];
const chrome = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--ignore-gpu-blocklist', '--mute-audio'] });
let failed = 0;
const check = (ok, name, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ': ' + detail : ''}`); };

async function open(query, wait = 1500) {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto(base + query, { waitUntil: 'load' });
  await page.waitForTimeout(wait);
  const s = await page.evaluate(() => window.__game?.state);
  return { page, s, errors };
}

const title = await open('?seed=7', 800);
check(title.s?.phase === 'title', 'without ?autostart the game waits on its title', title.s?.phase);
const text = (await title.page.evaluate(() => document.body.innerText)).trim().split('\n').filter(Boolean);
check(text.length <= 2, 'no text on screen beyond a title and one controls line', JSON.stringify(text));
const a = await open('?autostart&seed=7');
const keys = ['phase', 'x', 'y', 'z', 'speed', 'grounded', 't', 'score', 'nextVent'];
check(a.s && keys.every(k => k in a.s), 'window.__game.state has the contract fields', a.s ? Object.keys(a.s).join(', ') : 'missing');
check(a.s?.phase === 'play' && a.s.t > 0.5 && a.s.z < -3, '?autostart starts flying at once', a.s ? `t ${a.s.t.toFixed(2)} s, z ${a.s.z.toFixed(1)} m` : '');
const b = await open('?autostart&seed=7');
const c = await open('?autostart&seed=8');
check(a.s?.layout === b.s?.layout && a.s.layout.length > 0, 'the same ?seed builds the same valley twice', `${a.s?.vents} vents`);
check(a.s?.layout !== c.s?.layout, 'another seed builds another valley');
const errs = [title, a, b, c].flatMap(x => x.errors);
check(errs.length === 0, 'zero console errors on load', errs.slice(0, 2).join(' | '));
await browser.close();
process.exit(failed ? 1 : 0);
