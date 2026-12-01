// Node tests: countdown maths, refund window, AI disclosure linter, retro, review triage, CSV, report.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { plan, businessDaysBefore, earliestLaunch, day, iso } from '../src/plan.js';
import { refundRisk, median } from '../src/refund.js';
import { buildDisclosure } from '../src/disclosure.js';
import { retro } from '../src/retro.js';
import { triage, reviewsUrl } from '../src/reviews.js';
import { parseCsv } from '../src/csv.js';
import { sections, reportMd, mdToHtml } from '../tools/launch-check.mjs';

const ex = (f) => new URL(`../example/${f}`, import.meta.url);
const J = (f) => JSON.parse(fs.readFileSync(ex(f), 'utf8'));
const at = (p, id) => p.milestones.find((m) => m.id === id);

test('business days skip weekends and listed holidays', () => {
  assert.equal(iso(businessDaysBefore(day('2027-03-11'), 7)), '2027-03-02');          // Thu -> Tue the week before
  assert.equal(iso(businessDaysBefore(day('2027-03-01'), 1)), '2027-02-26');          // Mon -> Fri
  assert.equal(iso(businessDaysBefore(day('2027-02-16'), 1, new Set(['2027-02-15']))), '2027-02-12');
});

test('countdown for the example launch: every Steam rule placed and ordered', () => {
  const p = plan(J('launch.json'));
  assert.equal(at(p, 'coming-soon').date, '2027-02-25');      // 14 calendar days
  assert.equal(at(p, 'store-review').date, '2027-02-16');     // 7 business days before Coming Soon
  assert.equal(at(p, 'build-review').date, '2027-03-02');     // 7 business days before launch
  assert.equal(at(p, 'app-fee').date, '2027-02-18');          // 21 days
  assert.equal(at(p, 'store-assets').date, '2027-02-10');     // 3 business days before store review, skipping 15 Feb
  assert.deepEqual(p.late, []);
  const dates = p.milestones.map((m) => m.date); assert.deepEqual(dates, [...dates].sort());
});

test('late deadlines and the earliest possible launch', () => {
  const p = plan({ ...J('launch.json'), today: '2027-02-20' });
  assert.deepEqual(p.late.sort(), ['app-fee', 'store-assets', 'store-review', 'tax']);
  assert.equal(p.earliestLaunch, '2027-03-17');
  assert.equal(earliestLaunch({ today: '2026-10-28' }), '2026-11-20');
  assert.equal(earliestLaunch({ today: '2026-10-28', appFeePaid: '2026-09-01' }), '2026-11-20');
  const paid = plan({ ...J('launch.json'), appFeePaid: '2026-12-01', done: ['tax'] });
  assert.equal(at(paid, 'app-fee').status, 'done'); assert.equal(at(paid, 'tax').status, 'done');
});

test('refund window: the example game finishes inside 2 hours', () => {
  assert.equal(median([3, 1, 2]), 2); assert.equal(median([4, 1, 2, 3]), 2.5);
  const r = refundRisk(parseCsv(fs.readFileSync(ex('playtest.csv'), 'utf8')));
  assert.equal(r.level, 'high'); assert.equal(r.median, 55); assert.equal(r.finished, 11); assert.equal(r.testers, 12);
  assert.match(r.advice.zh, /退款窗口/);
  assert.equal(refundRisk([{ minutes_to_finish: 150 }, { minutes_to_finish: 170 }, { minutes_to_finish: 200 }]).level, 'watch');
  assert.equal(refundRisk([{ minutes_to_finish: 300 }, { minutes_to_finish: 400 }]).level, 'ok');
  assert.equal(refundRisk([{ minutes_to_finish: '' }]).level, 'unknown');
});

test('AI disclosure: the example passes, vague wording and missing guardrails fail', () => {
  const g = J('disclosure.json'), d = buildDisclosure(g.game, g.items);
  assert.equal(d.ok, true, d.errors.join('; '));
  assert.match(d.en, /\[Pre-Generated\] 6 of the 40/); assert.match(d.en, /guardrails: 60-character cap/);
  assert.match(d.zh, /《灯蛾》/); assert.match(d.zh, /防护措施/);
  const v = J('disclosure-vague.json'), bad = buildDisclosure(v.game, v.items);
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => /item 1: vague wording/.test(e)));
  assert.ok(bad.errors.some((e) => /item 1: say how many/.test(e)));
  assert.ok(bad.errors.some((e) => /item 2: live-generated content needs guardrails/.test(e)));
  assert.match(buildDisclosure(g.game, []).errors[0], /answer "No"/);
  assert.ok(buildDisclosure(g.game, [{ ...g.items[0], what: { en: '部分 art 3', zh: '部分美术 3' } }]).errors.some((e) => /vague/.test(e)));
});

test('retro: metrics and causes from the fictional export', () => {
  const m = Object.fromEntries(parseCsv(fs.readFileSync(ex('steamworks-export.csv'), 'utf8')).map((r) => [r.metric, r.value]));
  const r = retro(m);
  assert.deepEqual(r.metrics, { refundRate: 0.252, netShare: 0.681, wishlistConversion: 0.153, medianPlaytime: 52, revenuePerUnit: 2.08 });
  assert.deepEqual(r.causes.map((c) => c.id), ['refund-window']);
  assert.deepEqual(retro({ ...m, median_playtime_minutes: 400 }).causes.map((c) => c.id), ['refund-quality']);
  assert.deepEqual(retro({ ...m, refunds: 20, net: 1000, units: 300 }).causes.map((c) => c.id), ['net-share', 'conversion']);
  assert.deepEqual(retro({ ...m, refunds: 20 }).causes.map((c) => c.id), ['healthy']);
  assert.equal(retro({ gross: 1 }).ok, false);
});

test('review triage: playtime, version, Deck, topics', () => {
  const t = triage(J('reviews.fixture.json'), { versions: J('versions.json') });
  assert.equal(t.total, 20); assert.equal(t.positive, 10); assert.equal(t.refundWindowNegatives, 9);
  assert.deepEqual(t.byPlaytime['30m-2h'], { up: 1, down: 8 });
  assert.deepEqual(t.byVersion, { '1.0': { up: 6, down: 8 }, '1.1 free DLC': { up: 4, down: 2 } });
  assert.deepEqual(t.deck, { up: 2, down: 3 });
  assert.deepEqual(t.negTopics[0], { topic: 'length', down: 3, up: 1 });
  assert.equal(t.byLanguage.schinese.up, 3);
  assert.match(reviewsUrl(123, '*'), /appreviews\/123\?json=1.*cursor=\*/);
});

test('CSV: comments, quotes, numbers', () => {
  assert.deepEqual(parseCsv('# note\na,b\n1,"x, ""y"""\n\n2,\n'), [{ a: 1, b: 'x, "y"' }, { a: 2, b: '' }]);
});

test('report: both languages, every section, HTML tables', () => {
  const s = sections(new URL('../example', import.meta.url).pathname);
  const en = reportMd(s, 'en'), zh = reportMd(s, 'zh');
  for (const h of ['## 1. Countdown', '## 2. Refund window', '## 3. AI disclosure', '## 4. Post-launch retro', '## 5. Review triage', 'All numbers are fictional']) assert.ok(en.includes(h), h);
  for (const h of ['## 1. 倒计时', '## 2. 退款窗口', '## 3. AI 披露草稿', '## 4. 上架后复盘', '## 5. 评测分类', '虚构']) assert.ok(zh.includes(h), h);
  const html = mdToHtml(zh, 't');
  assert.equal((html.match(/<table>/g) || []).length, 3); assert.match(html, /<a href="https:\/\/partner\.steamgames\.com/);
});
