// Tests for image-to-3d-hero: the GLB inspector, the Blender fix step, and Bram in three.js
// (headless Chrome, real key presses). node test/run.mjs [--shot shots/hero.png]
// Needs `npm ci`, Chrome, and Blender 4.2+ for the Blender checks (BLENDER=/path/to/blender;
// they are skipped, not failed, when Blender is missing).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import puppeteer from "puppeteer-core";
import { ALIASES, checks, inspect, roleOf } from "../tools/inspect-glb.mjs";
import { serve } from "./serve.mjs";

const root = path.resolve(import.meta.dirname, "..");
const at = (...p) => path.join(root, ...p);
let n = 0, failed = 0;
const ensure = (cond, msg) => { if (!cond) throw new Error(msg); };
async function check(name, fn) {
  try { const extra = await fn(); n++; console.log(`ok ${n} - ${extra ? `${name} (${extra})` : name}`); }
  catch (e) { n++; failed++; console.log(`not ok ${n} - ${name}: ${String(e.message).split("\n")[0]}`); }
}
const skip = (name, why) => { n++; console.log(`ok ${n} - ${name} # SKIP ${why}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const near = (a, b, eps) => Math.abs(a - b) <= eps;
const freePort = () => new Promise((ok) => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); }); });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hero-"));

// 1. clip roles
await check("clip names from common tools map to the five roles", () => {
  const cases = { "Idle_Loop": "idle", "CharacterArmature|Idle": "idle", "Walk_Loop": "walk", "Armature|Run_Forward": "run",
    "Sprint_Loop": "run", "Jog_Fwd": "run", "Jump": "jump", "Jump_Start": "jump", "Wave": "action", "Sword_Attack": "action",
    "Punch_Right": "action", "mixamo.com|Layer0": null, "T-Pose": null };
  for (const [name, want] of Object.entries(cases)) ensure(roleOf(name) === want, `${name} -> ${roleOf(name)}, want ${want}`);
  return `${Object.keys(cases).length} names`;
});
await check("example/web/clip-aliases.json is a copy of tools/clip-aliases.json", () => {
  ensure(fs.readFileSync(at("tools/clip-aliases.json"), "utf8") === fs.readFileSync(at("example/web/clip-aliases.json"), "utf8"), "copies differ");
});
await check("checks(): FAIL for no skin, missing core clips, wrong scale; WARN for feet, facing, size", () => {
  const base = { skins: 1, joints: 20, map: { idle: 1, walk: 1, run: 1, jump: 1, action: 1 }, height: 1.8, feetY: 0, facing: "+Z", bytes: 1000 };
  ensure(checks(base).length === 0, "clean hero has findings");
  const lv = (r) => checks({ ...base, ...r }).map((c) => c.level).join(",");
  ensure(lv({ skins: 0 }) === "FAIL", "no skin");
  ensure(lv({ map: { idle: 1, walk: 1, run: 1, jump: 1 } }) === "WARN", "no action should warn");
  ensure(lv({ map: { walk: 1, run: 1, jump: 1, action: 1 } }) === "FAIL", "no idle should fail");
  ensure(lv({ height: 180 }) === "FAIL" && lv({ height: 0.018 }) === "FAIL", "scale");
  ensure(lv({ feetY: 0.5 }) === "WARN" && lv({ facing: "-Z" }) === "WARN" && lv({ facing: null }) === "WARN", "warns");
  ensure(lv({ bytes: 30 * 1048576 }) === "WARN" && lv({ joints: 300 }) === "WARN", "size warns");
});

// 2. the raw stand-in and the fixed hero
await check("inspect hero-raw.glb: finds centimetre scale, waist origin and backwards facing; maps all five clips", () => {
  const r = inspect(at("example/hero-raw.glb"));
  const msgs = r.checks.map((c) => `${c.level} ${c.msg}`).join("; ");
  ensure(r.facing === "-Z", `facing ${r.facing}`);
  ensure(near(r.height, 168, 0.5) && near(r.feetY, -86, 0.5), `height ${r.height} feet ${r.feetY}`);
  ensure(ALIASES.roles.every((k) => r.map[k]), JSON.stringify(r.map));
  ensure(/FAIL height/.test(msgs) && /WARN feet/.test(msgs) && /WARN faces -Z/.test(msgs) && r.checks.length === 3, msgs);
  return `${r.checks.length} findings`;
});
await check("inspect example/web/hero.glb: PASS, 1.8 m, feet on 0, faces +Z, clips named by role", () => {
  const r = inspect(at("example/web/hero.glb"));
  ensure(!r.checks.length, r.checks.map((c) => c.msg).join("; "));
  ensure(near(r.height, 1.8, 0.01) && near(r.feetY, 0, 0.01) && r.facing === "+Z", JSON.stringify([r.height, r.feetY, r.facing]));
  ensure(ALIASES.roles.every((k) => r.map[k] === k), JSON.stringify(r.map));
  return `${r.joints} joints, ${(r.bytes / 1024).toFixed(0)} KB`;
});

const BLENDER = [process.env.BLENDER, "/home/box/tools/blender/blender-5.2.3-linux-x64/blender", "/usr/bin/blender", "/Applications/Blender.app/Contents/MacOS/Blender"]
  .find((p) => p && fs.existsSync(p)) ?? (() => { try { return execFileSync("which", ["blender"]).toString().trim() || null; } catch { return null; } })();
const blender = (...a) => execFileSync(BLENDER, ["-b", "--factory-startup", "-P", ...a], { cwd: root, stdio: "pipe" }).toString();
if (!BLENDER) {
  skip("Blender: make-hero.py rebuilds the raw stand-in", "no Blender (set BLENDER)");
  skip("Blender: fix-hero.py turns the raw file into a passing hero", "no Blender (set BLENDER)");
  skip("Blender: fix-hero.py is idempotent on an already fixed hero", "no Blender (set BLENDER)");
} else {
  await check("Blender: make-hero.py rebuilds the raw stand-in with the same measurements", () => {
    blender("example/make-hero.py", "--", path.join(tmp, "raw.glb"));
    const a = inspect(path.join(tmp, "raw.glb")), b = inspect(at("example/hero-raw.glb"));
    for (const k of ["height", "feetY", "facing", "joints"]) ensure(JSON.stringify(a[k]) === JSON.stringify(b[k]), `${k}: ${a[k]} vs ${b[k]}`);
    ensure(a.clips.join() === b.clips.join(), "clips differ");
    return path.basename(BLENDER);
  });
  await check("Blender: fix-hero.py turns the raw file into a passing hero (turned 180, scaled, grounded, renamed)", () => {
    const out = blender("tools/fix-hero.py", "--", at("example/hero-raw.glb"), path.join(tmp, "hero.glb"));
    const rep = JSON.parse(out.split("\n").find((l) => l.startsWith("{\"out\"")));
    ensure(Math.abs(rep.yaw_deg) === 180, `yaw ${rep.yaw_deg}`);
    const r = inspect(path.join(tmp, "hero.glb"));
    ensure(!r.checks.length, r.checks.map((c) => c.msg).join("; "));
    const c = inspect(at("example/web/hero.glb"));
    for (const k of ["height", "feetY", "facing", "joints"]) ensure(JSON.stringify(r[k]) === JSON.stringify(c[k]), `${k}: ${r[k]} vs committed ${c[k]}`);
    ensure([...r.clips].sort().join() === [...c.clips].sort().join(), "clips differ from committed hero.glb");
    return `scale ${rep.scale}`;
  });
  await check("Blender: fix-hero.py is idempotent on an already fixed hero", () => {
    const out = blender("tools/fix-hero.py", "--", at("example/web/hero.glb"), path.join(tmp, "again.glb"));
    const rep = JSON.parse(out.split("\n").find((l) => l.startsWith("{\"out\"")));
    ensure(rep.yaw_deg === 0 && near(rep.scale, 1, 0.001), JSON.stringify(rep));
    const r = inspect(path.join(tmp, "again.glb"));
    ensure(!r.checks.length && near(r.height, 1.8, 0.01), r.checks.map((x) => x.msg).join("; "));
  });
}

// 3. no paid service and no keys in the example
await check("example and tools call no paid 3D service and hold no keys", () => {
  const files = ["example/web/game.mjs", "example/web/hero-kit.mjs", "example/web/index.html", "tools/inspect-glb.mjs", "tools/fix-hero.py", "example/make-hero.py"];
  for (const f of files) {
    const t = fs.readFileSync(at(f), "utf8");
    ensure(!/api\.(meshy|tripo3d)|tripo3d\.ai\/v\d|meshy\.ai\/(openapi|v\d)|mixamo\.com\/api/i.test(t), `${f} calls a paid API`);
    ensure(!/\bsk-[A-Za-z0-9_-]{20,}|\bmsy_[A-Za-z0-9]{16,}|\btsk_[A-Za-z0-9]{16,}|api[_-]?key\s*[:=]\s*["'][^"'\s]{12,}/i.test(t), `${f} has a key`);
  }
  return `${files.length} files`;
});

// 4. three.js in headless Chrome
const shot = process.argv.includes("--shot") ? process.argv[process.argv.indexOf("--shot") + 1] : null;
const port = await freePort();
const server = await serve(port, root);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", headless: true,
  args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
async function open(query) {
  const page = await browser.newPage();
  await page.setViewport({ width: 960, height: 540 });
  const problems = [];
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") problems.push(`console: ${m.text()}`); });
  page.on("response", (r) => { if (r.status() >= 400) problems.push(`http ${r.status()}: ${r.url()}`); });
  await page.goto(`http://127.0.0.1:${port}/example/web/${query}`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__hero?.ready, { timeout: 20000 });
  await sleep(200);
  return { page, problems, info: () => page.evaluate(() => window.__hero.info()) };
}
try {
  await check("three.js: hero.glb loads with nothing to fix, 1.8 m, faces +Z, idle playing", async () => {
    const { page, problems, info } = await open("");
    const s = await info();
    ensure(!s.warnings.length, s.warnings.join("; "));
    ensure(near(s.height, 1.8, 0.02) && near(s.feetY, 0, 0.01) && s.facing === "+Z", JSON.stringify(s));
    ensure(s.clip === "idle" && Object.keys(s.roles).length === 5, JSON.stringify(s.roles));
    ensure(!problems.length, problems.join("; "));
    await page.close();
  });
  await check("three.js: W walks away from the camera and turns the hero; Shift+W runs faster; Space jumps and lands; E waves", async () => {
    const { page, problems, info } = await open("");
    const kb = page.keyboard;
    let s0 = await info();
    await kb.down("KeyW"); await sleep(700); let s1 = await info(); await kb.up("KeyW");
    ensure(s1.clip === "walk", `clip ${s1.clip}`);
    const walked = s0.pos[2] - s1.pos[2];
    ensure(walked > 0.4 && Math.abs(s1.pos[0] - s0.pos[0]) < 0.01, `walked ${walked}`);
    ensure(near(Math.abs(s1.yaw), Math.PI, 0.01), `yaw ${s1.yaw}`);
    await sleep(200);
    s0 = await info();
    await kb.down("ShiftLeft"); await kb.down("KeyW"); await sleep(700); s1 = await info(); await kb.up("KeyW"); await kb.up("ShiftLeft");
    const ran = s0.pos[2] - s1.pos[2];
    ensure(s1.clip === "run" && ran > walked * 1.8, `ran ${ran} vs walked ${walked}, clip ${s1.clip}`);
    await kb.down("KeyD"); await sleep(300); s1 = await info(); await kb.up("KeyD");
    ensure(near(s1.yaw, Math.PI / 2, 0.01), `D yaw ${s1.yaw}`);
    await sleep(200);
    await kb.press("Space"); await sleep(250); s1 = await info();
    ensure(s1.pos[1] > 0.3 && s1.clip === "jump", `jump y=${s1.pos[1]} clip ${s1.clip}`);
    await sleep(900); s1 = await info();
    ensure(s1.pos[1] === 0 && s1.clip === "idle", `landed y=${s1.pos[1]} clip ${s1.clip}`);
    await kb.press("KeyE"); await sleep(300); s1 = await info();
    ensure(s1.clip === "action", `E clip ${s1.clip}`);
    for (const r of ["idle", "walk", "run", "jump", "action"]) ensure(s1.played.includes(r), `${r} never played`);
    if (shot) {
      await page.evaluate(() => window.__hero.freeze("action", 0.5));
      await sleep(100);
      fs.mkdirSync(path.dirname(at(shot)), { recursive: true });
      await page.screenshot({ path: at(shot) });
    }
    ensure(!problems.length, problems.join("; "));
    await page.close();
    return `walk ${walked.toFixed(2)} m, run ${ran.toFixed(2)} m in 0.7 s`;
  });
  await check("three.js: the raw stand-in is fixed at load and the HUD says what was fixed", async () => {
    const { page, problems, info } = await open("?model=../hero-raw.glb");
    const s = await info();
    const w = s.warnings.join("; ");
    ensure(/faced -Z/.test(w) && /scaled to 1.8/.test(w) && /feet were at/.test(w), w);
    ensure(near(s.height, 1.8, 0.02) && near(s.feetY, 0, 0.01) && s.facing === "+Z", JSON.stringify([s.height, s.feetY, s.facing]));
    ensure(Object.keys(s.roles).length === 5, JSON.stringify(s.roles));
    const hud = await page.evaluate(() => document.getElementById("hud").textContent);
    ensure(hud.includes("fixed at load"), hud);
    ensure(!problems.length, problems.join("; "));
    await page.close();
    return `${s.warnings.length} fixes`;
  });
} finally {
  await browser.close(); server.close(); fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(`\n1..${n}\n${n - failed}/${n} checks passed`);
if (failed) process.exitCode = 1;
