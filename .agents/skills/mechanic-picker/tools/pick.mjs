#!/usr/bin/env node
// Pick 2-3 mechanics that fit a brief, then write a one-page build brief.
// usage: node tools/pick.mjs brief.json [--json] [--out brief.md]
// No dependencies. Deterministic: the same brief always gives the same pick.
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
export const CARDS = JSON.parse(fs.readFileSync(path.join(here, '..', 'cards', 'mechanics.json'), 'utf8')).cards;
const byId = Object.fromEntries(CARDS.map((c) => [c.id, c]));

const clash = (a, b) => a.clashes.includes(b.id) || b.clashes.includes(a.id);

function combos(list, k, start = 0, acc = [], out = []) {
  if (acc.length === k) { out.push([...acc]); return out; }
  for (let i = start; i < list.length; i++) { acc.push(list[i]); combos(list, k, i + 1, acc, out); acc.pop(); }
  return out;
}

/** Score one combination; null when it breaks a hard rule. */
export function score(set, brief) {
  const want = new Set(brief.want || []);
  if (set.reduce((s, c) => s + c.days, 0) > brief.days) return null;
  for (let i = 0; i < set.length; i++) for (let j = i + 1; j < set.length; j++) if (clash(set[i], set[j])) return null;
  let total = 0; const why = [];
  for (const c of set) for (const g of c.gives) if (want.has(g)) { total += 2; why.push(`${c.id} gives ${g}`); }
  for (const a of set) for (const b of set) {
    if (a === b) continue;
    for (const w of a.wants) if (b.gives.includes(w)) { total += 1; why.push(`${a.id} needs ${w} from ${b.id}`); }
  }
  // two cards giving the same things is one mechanic twice: keep variety
  for (let i = 0; i < set.length; i++) for (let j = i + 1; j < set.length; j++) {
    const shared = set[i].gives.filter((g) => set[j].gives.includes(g)).length;
    if (shared > 1) { total -= shared - 1; why.push(`${set[i].id} and ${set[j].id} overlap`); }
  }
  // every card must earn its place: something wanted, or something another card needs
  for (const c of set) {
    const useful = c.gives.some((g) => want.has(g)) || set.some((o) => o !== c && o.wants.some((w) => c.gives.includes(w)));
    if (!useful) return null;
  }
  return { total, why };
}

export function pick(brief) {
  const count = brief.count ?? 2;
  if (count < 2 || count > 3) throw new Error('count must be 2 or 3: more mechanics is a bigger game, not a better one');
  if (!brief.input || !brief.days) throw new Error('brief needs input and days');
  const avoid = new Set(brief.avoid || []);
  for (const id of [...avoid, ...(brief.keep || [])]) if (!byId[id]) throw new Error(`unknown mechanic ${id}`);
  const pool = CARDS.filter((c) => c.input.includes(brief.input) && !avoid.has(c.id));
  const ranked = [];
  for (const set of combos(pool, count)) {
    if ((brief.keep || []).some((id) => !set.some((c) => c.id === id))) continue;
    const s = score(set, brief);
    if (s) ranked.push({ ids: set.map((c) => c.id), days: set.reduce((n, c) => n + c.days, 0), ...s });
  }
  ranked.sort((a, b) => b.total - a.total || a.days - b.days || a.ids.join().localeCompare(b.ids.join()));
  if (!ranked.length) throw new Error('nothing fits: raise days, change input or drop an avoid');
  return ranked.slice(0, 3);
}

export function briefMarkdown(brief, best, alts = []) {
  const set = best.ids.map((id) => byId[id]).sort((a, b) => a.days - b.days || a.id.localeCompare(b.id));
  const L = [];
  L.push(`# ${brief.title}`, '', brief.pitch, '');
  L.push(`Input: ${brief.input} · Session: ${brief.minutes ?? 5} min · Budget: ${brief.days} days (${best.days} planned)`, '');
  L.push('## Mechanics', '', '| Mechanic | Verb | Loop | Days |', '|---|---|---|---|');
  for (const c of set) L.push(`| ${c.name} (${c.id}) | ${c.verb} | ${c.loop} | ${c.days} |`);
  L.push('', '## Why these together', '');
  for (const w of best.why.slice(0, 6)) L.push(`- ${w}`);
  L.push('', '## Build order', '');
  L.push('1. Grey box: one screen, placeholder shapes, the win and lose condition.');
  set.forEach((c, i) => L.push(`${i + 2}. ${c.name} only, then playtest it before the next one.`));
  L.push(`${set.length + 2}. Tune numbers with the playtest questions; add art last.`);
  L.push('', '## Playtest', '');
  for (const c of set) L.push(`- ${c.name}: ${c.question}`);
  L.push('- Whole game: would you play one more round right now?');
  if (alts.length) { L.push('', '## Also considered', ''); for (const a of alts) L.push(`- ${a.ids.join(' + ')} (score ${a.total})`); }
  return L.join('\n') + '\n';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const file = process.argv[2];
  if (!file) { console.error('usage: node tools/pick.mjs brief.json [--json] [--out brief.md]'); process.exit(2); }
  const brief = JSON.parse(fs.readFileSync(file, 'utf8'));
  try {
    const [best, ...alts] = pick(brief);
    if (process.argv.includes('--json')) { console.log(JSON.stringify({ best, alts }, null, 2)); process.exit(0); }
    const md = briefMarkdown(brief, best, alts);
    const o = process.argv.indexOf('--out');
    if (o > 0) fs.writeFileSync(process.argv[o + 1], md); else process.stdout.write(md);
  } catch (e) { console.error(`pick: ${e.message}`); process.exit(1); }
}
