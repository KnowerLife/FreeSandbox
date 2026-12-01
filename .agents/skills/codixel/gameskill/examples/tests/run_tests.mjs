// GameSkill test for Codixel: runs our reference-to-sprite example on the skill's own core/pixel.js and checks
// every step the skill asks for. Prints PASS/FAIL lines.  usage: node tests/run_tests.mjs
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { P, build, SIZE, FRAMES, COLORS } from "../moth.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
let failed = 0;
const check = (ok, name, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? `: ${detail}` : ""}`);
};
const opaque = (b) => b.px.reduce((n, c) => n + (c >>> 24 ? 1 : 0), 0);
const same = (a, b) => a.w === b.w && a.h === b.h && a.px.every((c, i) => c === b.px[i]);
const changed = (a, b) => a.px.reduce((n, c, i) => n + (c !== b.px[i] ? 1 : 0), 0) / a.px.length;

const r = build();
// step 1: background removed
const c = r.cut, corners = [0, c.w - 1, (c.h - 1) * c.w, c.h * c.w - 1].map((i) => c.px[i] >>> 24);
check(corners.every((a) => a === 0), "background removed (P.removeBg): all four corners clear");
const share = opaque(c) / (c.w * c.h);
check(share > 0.3 && share < 0.85, "the subject survives the cut", `${(share * 100).toFixed(0)}% of the trimmed box`);
// step 3: bones, bound on the full-size image
const own = r.rig.owner, total = opaque(r.big);
const owned = [...own].filter((o) => o >= 0).length;
check(owned === total, "every pixel belongs to a bone (rig.bind)", `${owned}/${total}`);
for (const [k, b] of r.rig.bones.entries()) {
  const n = [...own].filter((o) => o === k).length;
  check(n / total > 0.12, `bone ${b.name} owns its part`, `${((n / total) * 100).toFixed(0)}%`);
}
const L = r.rig.index("wingL"), R = r.rig.index("wingR"), mid = r.big.w / 2;
let wrongSide = 0;
for (let i = 0; i < own.length; i++) { const x = i % r.big.w; if ((own[i] === L && x > mid) || (own[i] === R && x < mid)) wrongSide++; }
check(wrongSide === 0, "no wing pixel is owned across the body (ownerMap is clean)", `${wrongSide} wrong`);
// steps 2 and 4: frames turned into pixels with one palette
check(r.pix.length === FRAMES, `${FRAMES} frames`);
check(r.pix.every((f) => f.w === SIZE && f.h === r.pix[0].h), `every frame is ${SIZE}x${r.pix[0].h}`);
const cols = new Set();
for (const f of r.pix) for (const p of f.px) if (p >>> 24) cols.add(p);
check(cols.size <= COLORS, "all frames share one small palette", `${cols.size} colours (limit ${COLORS})`);
const pal = new Set(r.palette.map((p) => P.col(p)));
check([...cols].every((x) => pal.has(x)), "every pixel colour comes from the first frame's palette");
const edges = r.pix.map((f) => P.edgeCheck(f));
const nubs = edges.reduce((n, e) => n + e.nubs.length, 0), holes = edges.reduce((n, e) => n + e.holes.length, 0);
check(nubs === 0 && holes === 0, "silhouettes have no one-pixel nubs or holes (P.edgeCheck after P.smoothEdge)", `${nubs} nubs, ${holes} holes`);
// motion: rest poses repeat, the beat moves the wings
check(same(r.pix[0], r.pix[FRAMES / 2]), "the two rest frames match (the loop returns to its start)");
const move = changed(r.pix[0], r.pix[2]);
check(move > 0.05, "the wings move during the beat", `${(move * 100).toFixed(0)}% of pixels change between frame 1 and 3`);
const again = build();
check(r.pix.every((f, i) => same(f, again.pix[i])), "deterministic: a second run gives identical frames");
// step 6 and showing work: the example's own outputs
const out = mkdtempSync(join(tmpdir(), "moth-"));
const run = spawnSync("node", [join(HERE, "..", "moth.mjs"), out], { encoding: "utf8" });
check(run.status === 0, "moth.mjs writes the preview and the sheet", (run.stdout || run.stderr).trim());
const gif = existsSync(join(out, "moth.gif")) ? readFileSync(join(out, "moth.gif")) : Buffer.alloc(0);
check(gif.subarray(0, 6).toString() === "GIF89a", "moth.gif is an animated GIF (P.gif)");
const meta = existsSync(join(out, "moth-sheet.json")) ? JSON.parse(readFileSync(join(out, "moth-sheet.json"), "utf8")) : {};
const sheet = existsSync(join(out, "moth-sheet.png")) ? P.load(join(out, "moth-sheet.png")) : null;
check(sheet && meta.count === FRAMES && sheet.w === meta.cols * meta.w && sheet.h === meta.rows * meta.h, "P.pack sheet matches its JSON", sheet ? `${sheet.w}x${sheet.h}, ${meta.cols}x${meta.rows} of ${meta.w}x${meta.h}` : "missing");
check(existsSync(join(out, "steps.png")) && existsSync(join(out, "frames.png")), "one steps sheet and one numbered frame sheet for review");
rmSync(out, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
