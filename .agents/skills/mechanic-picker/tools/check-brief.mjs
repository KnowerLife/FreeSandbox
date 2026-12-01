#!/usr/bin/env node
// Lint a one-page build brief. usage: node tools/check-brief.mjs brief.md  (exit 0 = PASS)
import fs from 'node:fs';

export function checkBrief(md) {
  const problems = [];
  const lines = md.split('\n');
  const section = (name) => {
    const i = lines.findIndex((l) => l.trim().toLowerCase() === `## ${name}`);
    if (i < 0) return null;
    const out = [];
    for (let j = i + 1; j < lines.length && !lines[j].startsWith('## '); j++) if (lines[j].trim()) out.push(lines[j].trim());
    return out;
  };
  if (lines.length > 60) problems.push(`longer than one page (${lines.length} lines > 60)`);
  const mech = section('mechanics');
  const rows = mech ? mech.filter((l) => l.startsWith('|') && !/^\|\s*-/.test(l) && !/^\|\s*mechanic\s*\|/i.test(l)) : [];
  if (!mech) problems.push('no "## Mechanics" section');
  else if (rows.length < 2 || rows.length > 3) problems.push(`${rows.length} mechanics: pick 2 or 3`);
  const order = section('build order');
  if (!order || order.filter((l) => /^\d+\./.test(l)).length < rows.length + 1) problems.push('build order must have a grey box step and one step per mechanic');
  const play = section('playtest');
  const qs = play ? play.filter((l) => l.startsWith('- ') && l.trim().endsWith('?')) : [];
  const names = rows.map((r) => r.split('|')[1].replace(/\(.*\)/, '').trim()).filter(Boolean);
  const missing = names.filter((n) => !qs.some((q) => q.toLowerCase().startsWith(`- ${n.toLowerCase()}:`)));
  if (missing.length) problems.push(`playtest: no question for ${missing.join(', ')}`);
  if (/\b(clone|remake|copy|knock-?off) of\b/i.test(md)) problems.push('names a game to copy: describe a genre and your own mechanics instead');
  return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const p = checkBrief(fs.readFileSync(process.argv[2], 'utf8'));
  if (p.length) { for (const x of p) console.log(`FAIL ${x}`); process.exit(1); }
  console.log('PASS brief');
}
