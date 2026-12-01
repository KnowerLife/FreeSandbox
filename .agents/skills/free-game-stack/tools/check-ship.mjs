#!/usr/bin/env node
// Check an HTML5 build folder before `butler push`: index.html at the top, only relative
// paths, no node_modules, no secrets, file count and size inside itch.io's limits.
// Usage: node tools/check-ship.mjs dist      Exit 0 = PASS.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

export function checkShip(dir) {
  const problems = [];
  const files = [];
  (function walk(d) {
    for (const n of readdirSync(d)) {
      const f = join(d, n);
      if (statSync(f).isDirectory()) walk(f); else files.push(f);
    }
  })(dir);
  const rel = files.map((f) => relative(dir, f).split("\\").join("/"));
  if (!rel.includes("index.html")) problems.push("no index.html at the top of the folder");
  if (rel.some((r) => r.includes("node_modules"))) problems.push("node_modules inside the build");
  if (files.length > 1000) problems.push(`${files.length} files (itch.io allows 1000 in an HTML5 zip)`);
  const bytes = files.reduce((s, f) => s + statSync(f).size, 0);
  if (bytes > 500 * 1024 * 1024) problems.push("over 500 MB");
  for (const f of files.filter((x) => /\.(html|m?js|css|json)$/.test(x))) {
    const t = readFileSync(f, "utf8");
    const r = relative(dir, f);
    if (/(src|href)=["']\/(?!\/)/.test(t) || /from\s+["']\/(?!\/)/.test(t)) problems.push(`${r}: root-absolute path (breaks under itch.io's sub-path)`);
    if (/node_modules\//.test(t)) problems.push(`${r}: still points into node_modules`);
    if (/\bsk-[A-Za-z0-9_-]{20,}|\bAKIA[0-9A-Z]{16}\b/.test(t) || /api[_-]?key\s*[:=]\s*["'][^"'\s]{12,}["']/i.test(t)) problems.push(`${r}: looks like a secret key`);
  }
  return { ok: problems.length === 0, problems, files: files.length, bytes };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = checkShip(process.argv[2] ?? "dist");
  for (const p of r.problems) console.log(`FAIL ${p}`);
  console.log(`${r.ok ? "PASS" : "FAIL"} ${r.files} files, ${(r.bytes / 1024).toFixed(0)} KB`);
  process.exit(r.ok ? 0 : 1);
}
