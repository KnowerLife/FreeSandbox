#!/usr/bin/env node
// Copy a small web game plus the library files it loads from node_modules into one folder
// that works from any URL (itch.io, GitHub Pages). Usage: node tools/pack-web.mjs example/web dist
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [src = "example/web", out = "dist"] = process.argv.slice(2);
const VENDOR = /(?:\.\.\/)+node_modules\/([\w@./-]+?\.(?:m?js))/g;
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "vendor"), { recursive: true });
const copied = new Map();
for (const name of readdirSync(src)) {
  const from = join(src, name);
  if (!/\.(html|m?js|css)$/.test(name)) { cpSync(from, join(out, name)); continue; }
  const text = readFileSync(from, "utf8").replace(VENDOR, (_, mod) => {
    const flat = mod.split("/").pop();
    copied.set(flat, join("node_modules", mod));
    return `./vendor/${flat}`;
  });
  writeFileSync(join(out, name), text);
}
for (const [flat, from] of copied) cpSync(from, join(out, "vendor", flat));
console.log(`packed ${src} -> ${out} (${copied.size} vendor files)`);
