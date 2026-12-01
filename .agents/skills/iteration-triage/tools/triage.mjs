#!/usr/bin/env node
// Lint one playtest round, apply its changes to the game's tune, and check every item and metric.
//   node tools/triage.mjs example/round-1.json [--md out.md] [--tune-out tune.json] [--json] [--strict]
// The round names its game module ("game": path relative to the round file) exporting base, AREAS, METRICS.
// Exit 0 = every item passes and nothing regressed; 1 = lint error, failed check or regression; 2 = bad input.
// GameSkill, MIT. Node 22, no packages.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { lint, evaluate, table, applyChanges, CLASS_HELP } from '../triage.js';

const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(n); return i < 0 ? undefined : argv[i + 1]; };
const file = argv.find((a, i) => !a.startsWith('--') && !['--md', '--tune-out'].includes(argv[i - 1]));
if (!file) { console.error('usage: node tools/triage.mjs round.json [--md out.md] [--tune-out tune.json] [--json] [--strict]'); process.exit(2); }
let round, game;
try {
  round = JSON.parse(fs.readFileSync(file, 'utf8'));
  game = await import(pathToFileURL(path.resolve(path.dirname(file), round.game)).href);
} catch (e) { console.error(`cannot read ${file} or its game module: ${e.message}`); process.exit(2); }

const { errors, warnings } = lint(round, game);
const n = (round.items || []).length;
console.log(`${path.basename(file)}: ${n} item${n === 1 ? '' : 's'}${round.playtest ? ` from ${round.playtest}` : ''}`);
for (const e of errors) console.log(`FAIL ${e.id}: ${e.msg}`);
for (const w of warnings) console.log(`WARN ${w.id}: ${w.msg}`);
if (errors.length) {
  if (errors.some((e) => /unknown class/.test(e.msg))) for (const [k, v] of Object.entries(CLASS_HELP)) console.log(`  ${k}: ${v}`);
  console.log(`FAIL ${errors.length} lint error(s): fix the round before measuring`);
  process.exit(1);
}
const ev = evaluate(round, game);
console.log('\n' + table(ev) + '\n');
for (const it of ev.items) if (it.passedWithout) console.log(`WARN ${it.id}: the check passes without this change too (${it.without}), so it does not show the problem`);
const failed = ev.items.filter((i) => !i.passed);
for (const it of failed) console.log(`FAIL ${it.id}: ${it.check} (now ${it.after})`);
for (const r of ev.regressions) console.log(`FAIL regression ${r.metric}: ${r.before} -> ${r.after} (${r.about}); add an item that fixes it (from: "regression ...")`);
const strictFail = argv.includes('--strict') && (warnings.length > 0 || ev.items.some((i) => i.passedWithout));
const verdict = ev.ok && !strictFail;
console.log(verdict ? `PASS ${ev.items.length} item(s) fixed, no regressions in ${Object.keys(ev.after).length} metrics` : `FAIL ${failed.length} item(s) not fixed, ${ev.regressions.length} regression(s)${strictFail ? ', warnings in --strict' : ''}`);
if (opt('--md')) fs.writeFileSync(opt('--md'), `# Playtest round: ${path.basename(file)}\n\n${round.playtest ? round.playtest + '\n\n' : ''}${table(ev)}\n`);
if (opt('--tune-out')) fs.writeFileSync(opt('--tune-out'), JSON.stringify(applyChanges(game.base, round.items), null, 2) + '\n');
if (argv.includes('--json')) console.log(JSON.stringify({ errors, warnings, ...ev, verdict: verdict ? 'PASS' : 'FAIL' }));
process.exit(verdict ? 0 : 1);
