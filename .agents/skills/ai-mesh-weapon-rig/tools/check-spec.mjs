#!/usr/bin/env node
// Lint a parts spec before running Blender: node tools/check-spec.mjs example/rivet-launcher.parts.json [--procedural]
// Prints the colour list for the image prompt. Exit 0 = ok, 1 = errors.
import { readFileSync } from 'node:fs';
import { lintSpec, promptColours } from '../src/spec.js';
const file = process.argv[2];
if (!file) { console.error('usage: check-spec.mjs <parts.json> [--procedural]'); process.exit(2); }
const spec = JSON.parse(readFileSync(file, 'utf8'));
const mode = process.argv.includes('--procedural') ? 'procedural' : 'ai';
const { errors, warnings, confusable } = lintSpec(spec, { mode });
console.log(`${file} (${mode} route): ${Object.keys(spec.parts ?? {}).length} parts`);
for (const c of confusable) console.log(`close colours: ${c.pair.join(' / ')} (${c.distance}), covered by a hint`);
for (const w of warnings) console.log(`warning: ${w}`);
for (const e of errors) console.log(`error: ${e}`);
if (!errors.length) console.log(`prompt colours: ${promptColours(spec)}`);
console.log(errors.length ? 'FAIL' : 'OK');
process.exit(errors.length ? 1 : 0);
