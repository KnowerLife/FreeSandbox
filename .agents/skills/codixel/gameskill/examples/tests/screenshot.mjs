// The steps sheet (reference, bones, legend, pixels) as the GameSkill screenshot. usage: node tests/screenshot.mjs <out.png>
import { mkdtempSync, copyFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const HERE = dirname(fileURLToPath(import.meta.url)), out = mkdtempSync(join(tmpdir(), "moth-"));
const r = spawnSync("node", [join(HERE, "..", "moth.mjs"), out], { encoding: "utf8" });
process.stdout.write(r.stdout + r.stderr);
copyFileSync(join(out, "steps.png"), process.argv[2]);
rmSync(out, { recursive: true, force: true });
process.exit(r.status ?? 1);
