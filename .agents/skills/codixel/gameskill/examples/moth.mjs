// GameSkill example for Codixel (MIT, https://gameskill.dev/skills/codixel).
// Turns our own painted reference (reference/lantern-moth.png) into an 8-frame pixel wing-beat, following
// SKILL.md section 2: remove the background, give the bones to the clean full-size image (the sprite ends up
// under 64 px), animate with ease curves, then turn every frame into pixels with the first frame's palette.
// usage: node moth.mjs [out dir]   writes steps.png, frames.png, moth.gif, moth-sheet.png, moth-sheet.json
import { createRequire } from "node:module";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
// installed ZIP: codixel/core/pixel.js; GameSkill repo: onsite/codixel/upstream/core/pixel.js
const core = [join(HERE, "..", "..", "core", "pixel.js"), join(HERE, "..", "..", "upstream", "core", "pixel.js")].find(existsSync);
// pixel.js is CommonJS; a project whose package.json says "type": "module" would load it as ESM, so require
// a .cjs copy (the shipped file itself is not changed)
const cjs = join(mkdtempSync(join(tmpdir(), "codixel-")), "pixel.cjs");
copyFileSync(core, cjs);
export const P = require(cjs);

export const SIZE = 48, FRAMES = 8, COLORS = 12, WORK = 192;

export function build() {
  const ref = P.load(join(HERE, "reference", "lantern-moth.png"));
  // 1. background: plain grey, so the edge flood fill works; erode 1 px of soft fringe
  const cut = P.trim(P.removeBg(ref, { tol: 40, erode: 1 }), 2);
  // work at 192 px wide: smooth enough to turn parts without jagged edges
  const big = P.resize(cut, WORK);
  const cx = Math.round(big.w / 2), h = big.h;
  // 2. bones on the full-size image: body down the middle, one bone per wing from the shoulder outwards
  const rig = new P.Rig(big)
    .bone("body", null, cx, Math.round(h * 0.18), cx, Math.round(h * 0.95), 2)
    .bone("wingL", "body", cx - 10, Math.round(h * 0.42), 2, Math.round(h * 0.35), 0)
    .bone("wingR", "body", cx + 10, Math.round(h * 0.42), big.w - 3, Math.round(h * 0.35), 1);
  const body = [[cx - 18, 0], [cx + 18, 0], [cx + 18, h], [cx - 18, h]];
  rig.bind({ joint: 3, paint: { body } });
  // 3. the wing beat: both wings sweep forward and back with an ease, one whole cycle over FRAMES frames
  const pad = 16, frames = [];
  for (let i = 0; i < FRAMES; i++) {
    const u = i / FRAMES, s = Math.sin(u * Math.PI * 2);
    const a = 0.32 * Math.sign(s) * P.ease.sine(Math.abs(s));
    const pose = { body: { a: 0, dy: Math.round(-3 * s) }, wingL: -a, wingR: a };
    const f = new P.Buf(big.w + pad * 2, big.h + pad * 2);
    rig.draw(f, pad, pad, pose);
    frames.push(f);
  }
  // 4. into pixels: quantize the first frame at full size, pass its palette to every other frame
  const first = P.quantize(frames[0], COLORS, { dither: true });
  const pix = frames.map((f, i) => {
    const q = P.quantize(f, COLORS, { palette: first.palette, dither: true }).buf;
    const small = P.resize(q, SIZE, undefined, { mode: true });
    return P.smoothEdge(P.cleanup(small, { tol: 20 }));
  });
  return { ref, cut, big, rig, frames, pix, palette: first.palette };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = process.argv[2] ?? join(HERE, "out");
  mkdirSync(out, { recursive: true });
  const r = build();
  const own = P.ruler(r.rig.ownerMap(), 2, { step: 16 });
  r.rig.drawBones(own, 0, 0, {}, { scale: 2 });
  P.save(P.sheet([{ buf: r.ref, label: "reference" }, { buf: own, label: "bones" }, { buf: r.rig.legend(), label: "legend" }, { buf: r.pix[0], label: "pixels", scale: 4 }], { fit: 192 }), join(out, "steps.png"));
  P.save(P.sheet(r.pix.map((b, i) => ({ buf: b, label: String(i + 1) })), { cols: 4, scale: 4 }), join(out, "frames.png"));
  writeFileSync(join(out, "moth.gif"), P.gif(r.pix, { delay: 90, scale: 4, loop: 0 }));
  const sheet = P.pack(r.pix, { cols: 4 });
  P.save(sheet, join(out, "moth-sheet.png"));
  writeFileSync(join(out, "moth-sheet.json"), JSON.stringify({ image: "moth-sheet.png", ...sheet.frame, delayMs: 90, loop: true }, null, 2));
  console.log(`wrote ${out}: steps.png frames.png moth.gif moth-sheet.png (${sheet.frame.count} frames ${sheet.frame.w}x${sheet.frame.h}, ${sheet.frame.cols} cols)`);
}
