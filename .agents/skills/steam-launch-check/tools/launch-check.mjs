#!/usr/bin/env node
// Steam launch check: countdown, refund window, AI disclosure, post-launch retro, review triage.
//   node tools/launch-check.mjs plan example/launch.json [--today YYYY-MM-DD]
//   node tools/launch-check.mjs refund example/playtest.csv
//   node tools/launch-check.mjs disclosure example/disclosure.json
//   node tools/launch-check.mjs retro example/steamworks-export.csv
//   node tools/launch-check.mjs reviews example/reviews.fixture.json [--versions example/versions.json]
//   node tools/launch-check.mjs reviews --app <your app id> [--pages 3]   (public endpoint, no key)
//   node tools/launch-check.mjs report example [--out out]               (all of it: report.md + report.html)
// Exit code 1 when something needs action (a late deadline, a vague disclosure). Nothing is uploaded.
// gameskill.dev original, MIT. No dependencies.
import fs from 'node:fs';
import path from 'node:path';
import { plan } from '../src/plan.js';
import { refundRisk } from '../src/refund.js';
import { buildDisclosure } from '../src/disclosure.js';
import { retro, REFERENCE } from '../src/retro.js';
import { triage, reviewsUrl } from '../src/reviews.js';
import { parseCsv } from '../src/csv.js';
import { RULES, RULES_CHECKED } from '../src/rules.js';

const read = (f) => fs.readFileSync(f, 'utf8');
const json = (f) => JSON.parse(read(f));
const pct = (x) => `${(x * 100).toFixed(1)}%`;
const metricsCsv = (f) => Object.fromEntries(parseCsv(read(f)).map((r) => [r.metric, r.value]));

export function sections(dir, { today } = {}) {
  const launch = json(path.join(dir, 'launch.json'));
  const p = plan({ ...launch, today: today || launch.today });
  const ref = refundRisk(parseCsv(read(path.join(dir, 'playtest.csv'))));
  const dis = json(path.join(dir, 'disclosure.json'));
  const d = buildDisclosure(dis.game, dis.items);
  const rt = retro(metricsCsv(path.join(dir, 'steamworks-export.csv')));
  const vf = path.join(dir, 'versions.json');
  const tr = triage(json(path.join(dir, 'reviews.fixture.json')), { versions: fs.existsSync(vf) ? json(vf) : [] });
  return { game: launch.game, plan: p, refund: ref, disclosure: d, retro: rt, reviews: tr };
}

const UNIT_ZH = { 'calendar days': '天', 'business days': '个工作日' };
const STATUS = { done: '✅', ok: '·', soon: '⚠️', late: '❌' };
export function planMd(p, lang = 'en') {
  const zh = lang === 'zh';
  const rows = p.milestones.map((m) => `| ${m.date} | ${STATUS[m.status]} ${m.label[lang]}${m.ours ? (zh ? '（我们的建议）' : ' (our advice)') : ''} | ${m.daysLeft} | ${m.rule ? `[${m.rule.value} ${zh ? UNIT_ZH[m.rule.unit] : m.rule.unit}](${m.rule.url})` : ''} |`);
  return [zh ? `| 日期 | 事项 | 剩余天数 | Steam 规则 |` : `| Date | Milestone | Days left | Steam rule |`, '|---|---|---|---|', ...rows,
    '', p.late.length ? (zh ? `❌ 已经错过：${p.late.join('、')}。在这个发售日之前做不完，最早可行发售日是 ${p.earliestLaunch}。` : `❌ Already late: ${p.late.join(', ')}. The earliest launch that meets every Steam rule from ${p.today} is ${p.earliestLaunch}.`)
      : (zh ? `所有 Steam 截止日都还来得及。如果今天开始，最早可行发售日是 ${p.earliestLaunch}。` : `Every Steam deadline is still ahead. Starting today, the earliest possible launch is ${p.earliestLaunch}.`)].join('\n');
}

export function reportMd(s, lang = 'en') {
  const zh = lang === 'zh', g = s.game[lang];
  const r = s.refund, rt = s.retro, tr = s.reviews;
  const L = [];
  L.push(zh ? `# 《${g}》Steam 上架检查` : `# ${g}: Steam launch check`, '');
  if (s.game.note) L.push(zh ? '> 示例数据全部是虚构的：这是我们自己的演示游戏，不是真实的 Steam 作品。' : `> ${s.game.note}. All numbers are fictional.`, '');
  L.push(zh ? `Steam 规则核对日期：${RULES_CHECKED}。上架前请再看一遍链接里的原文。` : `Steam rules checked ${RULES_CHECKED}; re-read the linked pages before you launch.`, '');
  L.push(zh ? `## 1. 倒计时（发售日 ${s.plan.launch}，今天 ${s.plan.today}）` : `## 1. Countdown (launch ${s.plan.launch}, today ${s.plan.today})`, '', planMd(s.plan, lang), '');
  L.push(zh ? '## 2. 退款窗口' : '## 2. Refund window', '');
  L.push(zh ? `Steam 规则：购买 14 天内、游玩不满 2 小时可以无理由退款（[来源](${RULES.refundWindow.url})）。` : `Steam rule: refund for any reason within 14 days and under 2 hours played ([source](${RULES.refundWindow.url})).`);
  L.push('', `${{ high: '❌', watch: '⚠️', ok: '✅', unknown: '?' }[r.level]} ${zh ? `试玩 ${r.testers} 人，${r.finished} 人通关，通关中位数 ${r.median} 分钟，75 分位 ${r.p75} 分钟，${pct(r.finishedUnder2h)} 在 2 小时内通关。` : `${r.testers} testers, ${r.finished} finished; median ${r.median} min, p75 ${r.p75} min, ${pct(r.finishedUnder2h)} finish inside 2 hours.`}`, '', r.advice[lang], '');
  L.push(zh ? '## 3. AI 披露草稿（内容调查问卷）' : '## 3. AI disclosure draft (Content Survey)', '');
  L.push(s.disclosure.ok ? (zh ? '✅ 每一项都写了具体内容、数量、工具和人工处理；运行时生成的内容写了防护措施。' : '✅ Every item names the content, a count, the tool and what a person did; live content lists its guardrails.') : `❌ ${s.disclosure.errors.join('; ')}`);
  L.push('', '```text', s.disclosure[lang], '```', '');
  L.push(zh ? '## 4. 上架后复盘（参考值，不是标准）' : '## 4. Post-launch retro (reference values, not benchmarks)', '');
  const m = rt.metrics;
  L.push(zh ? '| 指标 | 数值 | 参考 |' : '| Metric | Value | Reference |', '|---|---|---|',
    `| ${zh ? '退款率' : 'Refund rate'} | ${pct(m.refundRate)} | ${zh ? '高于' : 'above'} ${pct(REFERENCE.refundRateHigh)} ${zh ? '要查' : 'needs a look'} |`,
    `| ${zh ? '净收入/总收入' : 'Net / gross'} | ${pct(m.netShare)} | ${zh ? '低于' : 'below'} ${pct(REFERENCE.netShareLow)} ${zh ? '要查' : 'needs a look'} |`,
    `| ${zh ? '愿望单转化' : 'Wishlist conversion'} | ${pct(m.wishlistConversion)} | ${zh ? '低于' : 'below'} ${pct(REFERENCE.wishlistConversionLow)} ${zh ? '要查' : 'needs a look'} |`,
    `| ${zh ? '游玩时长中位数' : 'Median playtime'} | ${m.medianPlaytime} min | ${zh ? '对比退款窗口' : 'vs the refund window'} 120 min |`,
    `| ${zh ? '每份净收入' : 'Net per unit'} | $${m.revenuePerUnit} | |`, '');
  for (const c of rt.causes) L.push(`- **${c.id}**: ${c[lang]}`);
  L.push('', zh ? '## 5. 评测分类' : '## 5. Review triage', '');
  L.push(zh ? `${tr.total} 条评测，好评 ${pct(tr.positiveShare)}；游玩不到 2 小时的差评 ${tr.refundWindowNegatives} 条。` : `${tr.total} reviews, ${pct(tr.positiveShare)} positive; ${tr.refundWindowNegatives} negative reviews written under 2 hours of play.`, '');
  L.push(zh ? '| 分组 | 好评 | 差评 |' : '| Group | Up | Down |', '|---|---|---|');
  for (const [k, v] of Object.entries(tr.byPlaytime)) L.push(`| ${zh ? '游玩' : 'playtime'} ${k} | ${v.up} | ${v.down} |`);
  for (const [k, v] of Object.entries(tr.byVersion)) L.push(`| ${zh ? '版本' : 'version'} ${k} | ${v.up} | ${v.down} |`);
  L.push(`| Steam Deck | ${tr.deck.up} | ${tr.deck.down} |`, '');
  L.push(zh ? `差评最多的话题：${tr.negTopics.slice(0, 4).map((t) => `${t.topic}（${t.down}）`).join('、')}。` : `Top negative topics: ${tr.negTopics.slice(0, 4).map((t) => `${t.topic} (${t.down})`).join(', ')}.`, '');
  return L.join('\n');
}

/** Minimal markdown -> HTML for the report page (headings, tables, lists, code, links, quotes) */
export function mdToHtml(md, title) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[(.+?)\]\((https?:[^)]+)\)/g, '<a href="$2">$1</a>');
  const out = []; const lines = md.split('\n'); let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (l.startsWith('```')) { const b = []; i++; while (!lines[i].startsWith('```')) b.push(esc(lines[i++])); out.push(`<pre>${b.join('\n')}</pre>`); i++; continue; }
    if (l.startsWith('|')) { const rows = []; while (lines[i]?.startsWith('|')) rows.push(lines[i++]); out.push('<table>' + rows.filter((r) => !/^\|-/.test(r)).map((r, k) => `<tr>${r.slice(1, -1).split('|').map((c) => `<${k ? 'td' : 'th'}>${inline(c.trim())}</${k ? 'td' : 'th'}>`).join('')}</tr>`).join('') + '</table>'); continue; }
    if (l.startsWith('- ')) { const it = []; while (lines[i]?.startsWith('- ')) it.push(`<li>${inline(lines[i++].slice(2))}</li>`); out.push(`<ul>${it.join('')}</ul>`); continue; }
    const h = /^(#+) (.*)/.exec(l);
    if (h) out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`); else if (l.startsWith('> ')) out.push(`<blockquote>${inline(l.slice(2))}</blockquote>`); else if (l.trim()) out.push(`<p>${inline(l)}</p>`);
    i++;
  }
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
body{font:15px/1.5 system-ui,'Noto Sans CJK SC',sans-serif;max-width:1040px;margin:24px auto;padding:0 20px;color:#1d1b26;background:#faf8f3}
h1{font-size:26px;margin:.2em 0}h2{font-size:19px;margin:1.4em 0 .4em;border-bottom:2px solid #e4d9c3}table{border-collapse:collapse;width:100%;font-size:14px}
td,th{border:1px solid #e4d9c3;padding:4px 8px;text-align:left}th{background:#f1e8d6}pre{background:#1d1b26;color:#f6efe0;padding:10px;white-space:pre-wrap;font-size:13px}
blockquote{margin:0;padding:6px 12px;background:#fff3cf;border-left:4px solid #e0b040}.cols{display:grid;grid-template-columns:1fr 1fr;gap:28px}</style></head><body>${out.join('\n')}</body></html>`;
}

async function fetchReviews(appId, pages) {
  const all = { reviews: [] }; let cursor = '*';
  for (let p = 0; p < pages; p++) {
    const r = await fetch(reviewsUrl(appId, cursor)); const j = await r.json();
    if (!j.success || !j.reviews?.length) break; all.reviews.push(...j.reviews); if (j.cursor === cursor) break; cursor = j.cursor;
  }
  return all;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [cmd, file, ...rest] = process.argv.slice(2);
  const opt = (k) => { const a = [file, ...rest]; const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  const show = (x) => console.log(typeof x === 'string' ? x : JSON.stringify(x, null, 2));
  if (cmd === 'plan') { const l = json(file); const p = plan({ ...l, today: opt('--today') || l.today }); show(planMd(p, opt('--lang') || 'en')); process.exitCode = p.late.length ? 1 : 0; }
  else if (cmd === 'refund') { const r = refundRisk(parseCsv(read(file))); show(r); process.exitCode = r.level === 'high' ? 1 : 0; }
  else if (cmd === 'disclosure') { const d = json(file); const r = buildDisclosure(d.game, d.items); if (!r.ok) console.log('FAIL\n- ' + r.errors.join('\n- ') + '\n'); else console.log('PASS\n'); show(r.en + '\n\n' + r.zh); process.exitCode = r.ok ? 0 : 1; }
  else if (cmd === 'retro') show(retro(metricsCsv(file)));
  else if (cmd === 'reviews') { const data = file === '--app' ? await fetchReviews(rest[0], +(opt('--pages') || 3)) : json(file); show(triage(data, { versions: opt('--versions') ? json(opt('--versions')) : [] })); }
  else if (cmd === 'report') {
    const out = path.resolve(opt('--out') || 'out'); fs.mkdirSync(out, { recursive: true });
    const s = sections(file, { today: opt('--today') });
    const en = reportMd(s, 'en'), zh = reportMd(s, 'zh');
    fs.writeFileSync(path.join(out, 'report.en.md'), en); fs.writeFileSync(path.join(out, 'report.zh.md'), zh);
    fs.writeFileSync(path.join(out, 'report.html'), mdToHtml(zh + '\n\n' + en, `${s.game.en} launch check`));
    console.log(`wrote ${path.relative(process.cwd(), out)}/report.en.md, report.zh.md, report.html`);
    process.exitCode = s.plan.late.length || !s.disclosure.ok ? 1 : 0;
  } else { console.error('usage: launch-check.mjs plan|refund|disclosure|retro|reviews|report <file|dir>'); process.exitCode = 2; }
}
