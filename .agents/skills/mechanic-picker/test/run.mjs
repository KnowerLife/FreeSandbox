// Tests for mechanic-picker: cards, picker rules, brief lint, and the Lantern Ferry bot playtest.
// node test/run.mjs [--shot shots/ferry.png]   (the browser part needs `npm ci` and Chrome)
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { CARDS, pick, briefMarkdown, score } from '../tools/pick.mjs';
import { checkBrief } from '../tools/check-brief.mjs';
import { LEVELS, FIRST_TRY, play, fixed, random, best, rng } from '../example/proto/ferry.js';
import { check, start, root, canvasStats } from './browser-kit.mjs';

const ensure = (cond, msg) => { if (!cond) throw new Error(msg); };

// 1. cards
await check('24 mechanic cards, unique ids, every field filled in English and Chinese', () => {
  ensure(CARDS.length === 24, `${CARDS.length} cards`);
  ensure(new Set(CARDS.map((c) => c.id)).size === 24, 'duplicate id');
  for (const c of CARDS) for (const k of ['id', 'name', 'zh', 'verb', 'loop', 'question', 'questionZh']) ensure(c[k], `${c.id}.${k} empty`);
  for (const c of CARDS) ensure(c.question.endsWith('?') && c.questionZh.endsWith('？'), `${c.id} question`);
  return `${CARDS.length}`;
});
await check('cards: inputs, days 1-3, clashes point at real cards', () => {
  const ids = new Set(CARDS.map((c) => c.id));
  for (const c of CARDS) {
    ensure(c.input.length && c.input.every((i) => ['keys', 'pad', 'pointer', 'touch'].includes(i)), `${c.id} input`);
    ensure(c.days >= 1 && c.days <= 3, `${c.id} days`);
    ensure(c.clashes.every((x) => ids.has(x) && x !== c.id), `${c.id} clashes`);
  }
});

// 2. picker rules, on the example and on 300 random briefs
const brief = JSON.parse(fs.readFileSync(path.join(root, 'example/brief.json'), 'utf8'));
await check('example: Lantern Ferry keeps carry-weight and gets closing-window as its partner', () => {
  const [top] = pick(brief);
  ensure(top.ids.join('+') === 'carry-weight+closing-window', top.ids.join('+'));
  return `score ${top.total}`;
});
await check('example: the picker is deterministic and example/brief.md is its exact output', () => {
  const [a, ...alts] = pick(brief);
  const md = briefMarkdown(brief, a, alts);
  ensure(JSON.stringify(pick(brief)) === JSON.stringify([a, ...alts]), 'two runs differ');
  ensure(md === fs.readFileSync(path.join(root, 'example/brief.md'), 'utf8'), 'brief.md is stale');
});
await check('300 random briefs: every pick has 2-3 cards, fits the days and the input, no clash, no avoided card', () => {
  const r = rng(42); const tags = [...new Set(CARDS.flatMap((c) => c.gives))]; let picked = 0;
  for (let i = 0; i < 300; i++) {
    const b = { input: ['keys', 'pad', 'pointer', 'touch'][Math.floor(r() * 4)], days: 2 + Math.floor(r() * 4), count: 2 + Math.floor(r() * 2),
      want: tags.filter(() => r() < 0.3), avoid: CARDS.filter(() => r() < 0.1).map((c) => c.id) };
    let res; try { res = pick(b); } catch (e) { if (/nothing fits/.test(e.message)) continue; throw e; }
    picked++;
    for (const p of res) {
      const set = p.ids.map((id) => CARDS.find((c) => c.id === id));
      ensure(set.length === b.count, 'count');
      ensure(set.reduce((s, c) => s + c.days, 0) <= b.days, 'days');
      ensure(set.every((c) => c.input.includes(b.input) && !b.avoid.includes(c.id)), 'input/avoid');
      for (const x of set) for (const y of set) ensure(!x.clashes.includes(y.id), `clash ${x.id}/${y.id}`);
    }
  }
  ensure(picked > 200, `only ${picked} briefs had a pick`);
  return `${picked} picked`;
});
await check('picker refuses 4 mechanics and a clashing pair', () => {
  let threw = false; try { pick({ ...brief, count: 4 }); } catch { threw = true; }
  ensure(threw, 'count 4 accepted');
  const a = CARDS.find((c) => c.id === 'glide'), b = CARDS.find((c) => c.id === 'grapple');
  ensure(score([a, b], { days: 9, want: ['movement'] }) === null, 'glide + grapple accepted');
});

// 3. brief lint
await check('check-brief: the generated brief passes', () => { const p = checkBrief(fs.readFileSync(path.join(root, 'example/brief.md'), 'utf8')); ensure(!p.length, p.join('; ')); });
await check('check-brief: rejects 4 mechanics, a missing playtest question, and "a remake of" another game', () => {
  const md = fs.readFileSync(path.join(root, 'example/brief.md'), 'utf8');
  const four = md.replace('| Closing window', '| Dash (dash) | move | x | 1 |\n| Glide (glide) | move | x | 1 |\n| Closing window');
  const noQ = md.replace(/- Closing window: .*\n/, '');
  const remake = md.replace('A small ferry', 'A remake of SomeFamousGame: a small ferry');
  ensure(checkBrief(four).some((x) => /4 mechanics/.test(x)), 'four');
  ensure(checkBrief(noQ).some((x) => /playtest/.test(x)), 'noQ');
  ensure(checkBrief(remake).some((x) => /copy/.test(x)), 'remake');
});

// 4. bot playtest of the prototype: does the pair make a game?
const maxLoad = (lv) => play(lv, fixed(lv.cap)).delivered;
const bestFixed = (lv) => { let top = 0, n = 0; for (let k = 1; k <= lv.cap; k++) { const d = play(lv, fixed(k)).delivered; if (d > top) { top = d; n = k; } } return { top, n }; };
const randomMean = (lv) => { const r = rng(7); let s = 0; for (let i = 0; i < 300; i++) s += play(lv, random(r)).delivered; return s / 300; };
await check('first try caught: always carrying the full load is within 1 of the best plan on every level (carry weight is no decision yet)', () => {
  for (const lv of FIRST_TRY) ensure(best(lv).value - maxLoad(lv) <= 1, `${lv.name} is not flat`);
  return FIRST_TRY.map((lv) => `${maxLoad(lv)}/${best(lv).value}`).join(', ');
});
await check('tuned: full load is at least 2 lanterns worse than the best plan on 2+ levels', () => {
  const bad = LEVELS.filter((lv) => best(lv).value - maxLoad(lv) >= 2).length;
  ensure(bad >= 2, `${bad} levels`);
  return LEVELS.map((lv) => `${maxLoad(lv)}/${best(lv).value}`).join(', ');
});
await check('tuned: no single load wins everywhere (best fixed load differs per level)', () => {
  const ns = LEVELS.map((lv) => bestFixed(lv).n);
  ensure(new Set(ns).size === LEVELS.length, ns.join(','));
  return `best loads ${ns.join(', ')}`;
});
await check('tuned: skill shows: the best plan beats a random player by 30%+ on average', () => {
  const ratios = LEVELS.map((lv) => best(lv).value / randomMean(lv));
  const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length;
  ensure(mean >= 1.3, mean.toFixed(2));
  return `x${mean.toFixed(2)}`;
});
await check('both mechanics matter: with no drag the full load is always best; with no tide everything gets delivered', () => {
  for (const lv of LEVELS) {
    const noDrag = { ...lv, drag: 0 }, noTide = { ...lv, tide: 1e9 };
    ensure(maxLoad(noDrag) === best(noDrag).value, `${lv.name}: no-drag full load not best`);
    const all = lv.piers.reduce((s, p) => s + p.stock, 0);
    ensure(play(noTide, fixed(1)).delivered === all, `${lv.name}: no tide still loses lanterns`);
    ensure(best(lv).value < all, `${lv.name}: the tide never bites`);
  }
});
await check('session fits the brief: all three tides add up to 3 minutes or less', () => {
  const s = LEVELS.reduce((a, lv) => a + lv.tide, 0);
  ensure(s <= (brief.minutes ?? 5) * 60, `${s}s`);
  return `${s} s`;
});

// 5. the grey box runs in a browser and shows the same result
const shotArg = process.argv.indexOf('--shot');
const freePort = () => new Promise((ok) => { const s = net.createServer(); s.listen(0, () => { const { port } = s.address(); s.close(() => ok(port)); }); });
const { open, finish } = await start(await freePort());
for (let i = 0; i < LEVELS.length; i++) {
  await check(`grey box level ${i + 1} plays the best plan with no errors and the same score as the rules`, async () => {
    const { page, problems } = await open(`example/proto/index.html?level=${i}&speed=40`);
    await page.waitForFunction('window.done === true', { timeout: 15000 });
    const res = await page.evaluate(() => window.result);
    ensure(res.delivered === best(LEVELS[i]).value, `${res.delivered}`);
    ensure(!problems.length, problems.join('; '));
    const st = await canvasStats(page); ensure(st.colours >= 6, `${st.colours} colours`);
    await page.close();
    return `${res.delivered} lanterns`;
  });
}
if (shotArg > 0) {
  await check('screenshot: a still frame at 16 s (same pixels every run)', async () => {
    const { page } = await open('example/proto/index.html?level=0&t=16');
    await page.waitForFunction('window.done === true', { timeout: 15000 });
    fs.mkdirSync(path.dirname(path.join(root, process.argv[shotArg + 1])), { recursive: true });
    await page.screenshot({ path: path.join(root, process.argv[shotArg + 1]) });
    await page.close();
  });
}
await finish();
