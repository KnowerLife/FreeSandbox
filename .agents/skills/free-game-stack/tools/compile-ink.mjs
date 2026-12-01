#!/usr/bin/env node
// Compile an .ink story to the JSON that inkjs plays at runtime.
// Usage: node tools/compile-ink.mjs example/story.ink example/web/story.json
import { readFileSync, writeFileSync } from "node:fs";
import { Compiler } from "inkjs/full";

const [src, out] = process.argv.slice(2);
if (!src || !out) {
  console.error("usage: compile-ink.mjs <story.ink> <story.json>");
  process.exit(2);
}
const compiler = new Compiler(readFileSync(src, "utf8"));
const story = compiler.Compile();
const errors = compiler.errors ?? [];
if (errors.length) {
  for (const e of errors) console.error(e);
  process.exit(1);
}
writeFileSync(out, `${story.ToJson()}\n`);
console.log(`compiled ${src} -> ${out} (${(compiler.warnings ?? []).length} warnings)`);
