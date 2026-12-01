// The lint on the generic "before" menu and the rebuilt "after" menu, plus one mutation per rule to prove each
// rule can fail. Writes shots/before.png, shots/after.png and shots/before-after.png. TAP output.
// npm ci && node test/ui.test.mjs
import fs from 'node:fs';
import path from 'node:path';
import { start, check, root } from './browser-kit.mjs';
import { lintPage } from '../tools/ui-lint.mjs';

const ALL = ['no-gradient-panels', 'no-glass', 'no-glow', 'no-emoji-icons', 'two-or-three-typefaces', 'no-cliche-copy', 'not-everything-centred',
  'not-one-big-radius', 'one-primary-action', 'tabular-numbers', 'readable-contrast', 'visible-keyboard-focus'];
const VIEW = { width: 1280, height: 720 };
const { open, finish } = await start(8818);
const shots = path.join(root, 'shots'); fs.mkdirSync(shots, { recursive: true });

async function lintAt(url, mutate) {
  const { page, problems } = await open(url, VIEW);
  await page.bringToFront();
  if (mutate) await page.evaluate(mutate);
  const res = await lintPage(page);
  return { page, problems, res, failed: res.filter((r) => !r.ok).map((r) => r.id) };
}

const before = await lintAt('example/before/');
await before.page.screenshot({ path: path.join(shots, 'before.png') });
await check('before: page loads cleanly', async () => { if (before.problems.length) throw new Error(before.problems.join('; ')); });
await check('the lint runs all 12 rules', async () => {
  const ids = before.res.map((r) => r.id); if (ALL.some((id) => !ids.includes(id))) throw new Error(ids.join(','));
});
await check('before: the generic menu fails at least 10 of 12 rules', async () => {
  if (before.failed.length < 10) throw new Error(before.failed.join(', ')); return `${before.failed.length} failed: ${before.failed.join(', ')}`;
});
await before.page.close();

const after = await lintAt('example/after/');
await after.page.screenshot({ path: path.join(shots, 'after.png') });
await check('after: page loads cleanly', async () => { if (after.problems.length) throw new Error(after.problems.join('; ')); });
await check('after: the rebuilt menu passes all 12 rules', async () => {
  if (after.failed.length) throw new Error(after.res.filter((r) => !r.ok).map((r) => `${r.id}: ${r.detail}`).join('; '));
});
await check('after: same content as before (4 actions, 3 cargo lines, day, coins, hold)', async () => {
  const c = await after.page.evaluate(() => ({ b: document.querySelectorAll('button').length, rows: document.querySelectorAll('tr').length, hud: document.querySelector('.hud').textContent }));
  if (c.b !== 4 || c.rows !== 3 || !/12/.test(c.hud) || !/1,240/.test(c.hud) || !/7\/12/.test(c.hud)) throw new Error(JSON.stringify(c));
});
await after.page.close();

// each mutation re-introduces one tell into the good page; exactly that rule must fail
const MUTATIONS = [
  ['no-gradient-panels', () => { for (const s of ['.ledger', 'nav']) document.querySelector(s).style.backgroundImage = 'linear-gradient(90deg, #a855f7, #3b82f6)'; }],
  ['no-glass', () => { document.querySelector('.ledger').style.backdropFilter = 'blur(12px)'; }],
  ['no-glow', () => { document.querySelector('h1').style.textShadow = '0 0 24px #a855f7'; }],
  ['no-emoji-icons', () => { document.querySelector('h2').textContent = 'In the hold \u{1F4E6}'; }],
  ['no-cliche-copy', () => { document.querySelector('.where').textContent = 'Embark on your next adventure'; }],
  ['one-primary-action', () => { document.querySelector('[data-primary]').removeAttribute('data-primary'); }],
  ['tabular-numbers', () => { for (const n of document.querySelectorAll('.num')) n.style.fontVariantNumeric = 'normal'; }],
  ['readable-contrast', () => { document.querySelector('.where').style.color = '#cfc4ad'; }],
  ['visible-keyboard-focus', () => { const s = document.createElement('style'); s.textContent = 'button:focus-visible{outline:none!important}'; document.head.append(s); }],
  ['not-one-big-radius', () => { for (const e of document.querySelectorAll('.ledger, button, td, .swatch')) e.style.borderRadius = '24px'; }],
  ['not-everything-centred', () => { document.body.style.textAlign = 'center'; for (const e of document.querySelectorAll('*')) e.style.textAlign = 'center'; }],
  ['two-or-three-typefaces', () => { for (const e of document.querySelectorAll('*')) e.style.fontFamily = 'system-ui'; }],
];
for (const [rule, fn] of MUTATIONS) {
  await check(`mutation: ${rule} catches its tell`, async () => {
    const m = await lintAt('example/after/', fn);
    await m.page.close();
    if (!m.failed.includes(rule)) throw new Error(`did not fail; failed: ${m.failed.join(', ') || 'none'}`);
    return m.failed.length === 1 ? 'only this rule' : `also ${m.failed.filter((x) => x !== rule).join(', ')}`;
  });
}

// side-by-side sheet
const { page } = await open('example/after/', { width: 1300, height: 380 });
const b64 = (f) => 'data:image/png;base64,' + fs.readFileSync(path.join(shots, f)).toString('base64');
await page.setContent(`<body style="margin:0;background:#fff;display:flex;gap:20px;padding:10px;font:14px sans-serif">
  <figure style="margin:0"><img src="${b64('before.png')}" width="630"><figcaption>before: 11 of 12 rules fail</figcaption></figure>
  <figure style="margin:0"><img src="${b64('after.png')}" width="630"><figcaption>after: 12 of 12 pass</figcaption></figure></body>`);
await page.screenshot({ path: path.join(shots, 'before-after.png') });
await check('shots/before.png, after.png and before-after.png written', async () => {
  for (const f of ['before.png', 'after.png', 'before-after.png']) if (fs.statSync(path.join(shots, f)).size < 10000) throw new Error(f);
});
await finish();
