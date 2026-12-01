#!/usr/bin/env node
// cut_check.mjs - lint a cutscene script and print its timeline (GameSkill cutscene-script, MIT). Node 22, no packages.
// usage: node tools/cut_check.mjs SCRIPT.js [--max-length 60] [--reading-speed 1] [--strict] [--at T]... [--json]
//   --strict  warnings fail too    --at T  also print the state at T seconds (actors, camera, fade, line, cues)
// Exit 0 clean, 1 lint errors (or warnings with --strict), 2 could not load.
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const lib = await import(new URL('../cutscene.js', import.meta.url));
const argv = process.argv.slice(2);
const take = (n, d) => { const i = argv.indexOf(n); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const ats = [];
for (let i = argv.indexOf('--at'); i >= 0; i = argv.indexOf('--at')) { ats.push(Number(argv[i + 1])); argv.splice(i, 2); }
const maxLength = Number(take('--max-length', 60));
const readingSpeed = Number(take('--reading-speed', 1));
const strict = argv.includes('--strict');
const asJson = argv.includes('--json');
const file = argv.find((a) => !a.startsWith('--'));
if (!file) { console.log('usage: node tools/cut_check.mjs SCRIPT.js [--max-length 60] [--strict] [--at T]... [--json]'); process.exit(2); }
let script;
try { script = (await import(pathToFileURL(path.resolve(file)))).default; } catch (e) { console.log(`ERROR cannot load ${file}: ${e.message}`); process.exit(2); }

const issues = lib.lint(script, { maxLength, readingSpeed });
let sched = [];
try { sched = lib.schedule(script); } catch {}
const total = sched.length ? lib.duration(script) : 0;
const errors = issues.filter((i) => i.level === 'error');
const warns = issues.filter((i) => i.level === 'warn');
const states = ats.map((t) => lib.stateAt(script, t));
const failed = errors.length > 0 || (strict && warns.length > 0);
if (asJson) {
  console.log(JSON.stringify({ ok: !failed, duration: total, beats: sched.map(({ i, do: d, start, end, actor, name, text }) => ({ i, do: d, start, end, actor, name, text })), issues, states }));
} else {
  console.log(`cutscene ${script.id ?? path.basename(file)}: ${sched.length} beats, ${total.toFixed(2)} s`);
  for (const b of sched) {
    const what = b.do === 'say' ? `${b.actor}: "${b.text}"` : b.do === 'cue' ? b.name : b.actor ?? (b.do === 'camera' ? JSON.stringify(b.to) : '');
    console.log(`  ${String(b.i).padStart(2)} ${b.start.toFixed(2).padStart(6)} - ${b.end.toFixed(2).padStart(6)}  ${String(b.do).padEnd(6)} ${what}`);
  }
  for (const s of states) console.log(`state t=${s.t}: ${JSON.stringify({ actors: s.actors, camera: s.camera, fade: +s.fade.toFixed(3), line: s.line && s.line.text, cues: s.cues })}`);
  for (const i of issues) console.log(`${i.level === 'error' ? 'FAIL' : 'WARN'} ${i.beat == null ? '' : `beat ${i.beat}: `}${i.msg}`);
  console.log(failed ? `FAIL ${errors.length} errors, ${warns.length} warnings` : `PASS ${errors.length} errors, ${warns.length} warnings`);
}
process.exit(failed ? 1 : 0);
