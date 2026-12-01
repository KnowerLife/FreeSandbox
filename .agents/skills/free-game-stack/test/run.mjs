// Tests for free-game-stack: stack data, the picker, ink, Matter.js, a Colyseus room,
// the pack + ship check, and Lantern Courier in headless Chrome.
// node test/run.mjs [--shot shots/courier.png]   (needs `npm ci`; Chrome for the browser part)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { Client } from "@colyseus/sdk";
import { Compiler } from "inkjs/full";
import puppeteer from "puppeteer-core";
import { STACK, pickStack, stackMarkdown, TARGETS, NEEDS } from "../tools/pick-stack.mjs";
import { checkShip } from "../tools/check-ship.mjs";
import { dropCrate } from "../example/physics.mjs";
import { RelayRoom } from "../example/server/room.mjs";
import { serve } from "./serve.mjs";

const root = path.resolve(import.meta.dirname, "..");
const at = (...p) => path.join(root, ...p);
let n = 0, failed = 0;
const ensure = (cond, msg) => { if (!cond) throw new Error(msg); };
async function check(name, fn) {
  try { const extra = await fn(); n++; console.log(`ok ${n} - ${extra ? `${name} (${extra})` : name}`); }
  catch (e) { n++; failed++; console.log(`not ok ${n} - ${name}: ${String(e.message).split("\n")[0]}`); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const freePort = () => new Promise((ok) => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); }); });

// 1. stack data
const ALLOWED = new Set(["MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "Zlib", "MPL-2.0"]);
await check("stack.json: 12 tools, unique ids, every field filled in English and Chinese", () => {
  ensure(STACK.tools.length === 12, `${STACK.tools.length} tools`);
  ensure(new Set(STACK.tools.map((t) => t.id)).size === 12, "duplicate id");
  for (const t of STACK.tools) for (const k of ["id", "name", "repo", "license", "job", "kind", "use", "useZh", "skip", "swap"]) ensure(t[k], `${t.id}.${k} empty`);
  for (const t of STACK.tools) ensure(/^[\w.-]+\/[\w.-]+$/.test(t.repo), `${t.id} repo`);
  return STACK.tools.map((t) => t.id).join(",");
});
await check("stack.json: every licence is permissive and dated", () => {
  ensure(/^\d{4}-\d{2}-\d{2}$/.test(STACK.checked), "no checked date");
  for (const t of STACK.tools) ensure(ALLOWED.has(t.license), `${t.id}: ${t.license}`);
  return [...new Set(STACK.tools.map((t) => t.license))].join(", ");
});
await check("SKILL.md and SKILL.zh.md name all 12 tools and link each repo", () => {
  for (const f of ["SKILL.md", "SKILL.zh.md"]) {
    const t = fs.readFileSync(at(f), "utf8");
    for (const tool of STACK.tools) ensure(t.includes(`github.com/${tool.repo}`), `${f} missing ${tool.repo}`);
  }
});

// 2. picker
const brief = JSON.parse(fs.readFileSync(at("example/brief.json"), "utf8"));
await check("example: Lantern Courier gets Kaplay + ink + Colyseus + Matter.js + butler", () => {
  const r = pickStack(brief);
  ensure(r.engine === "kaplay", r.engine);
  const ids = r.picks.map((p) => p.id).filter(Boolean).sort().join("+");
  ensure(ids === "butler+colyseus+ink+matter", ids);
  return ids;
});
await check("example/stack.md is the picker's exact output", () => {
  ensure(fs.readFileSync(at("example/stack.md"), "utf8") === stackMarkdown(brief, pickStack(brief)), "stale stack.md");
});
await check("picker rules hold on every target x size x need combination", () => {
  let count = 0;
  for (const target of TARGETS) for (const size of ["tiny", "small", "big"]) for (let m = 0; m < 1 << NEEDS.length; m++) {
    const needs = NEEDS.filter((_, i) => m & (1 << i));
    const r = pickStack({ target, size, needs });
    count++;
    const ids = r.picks.map((p) => p.id);
    ensure(r.picks.length === needs.length, "one line per need");
    if (target.endsWith("3d")) ensure(!ids.includes("matter") && !ids.includes("ldtk") && !ids.includes("piskel") && r.engine !== "phaser" && r.engine !== "kaplay", `${target}: 2D tool in a 3D stack`);
    if (!target.startsWith("web")) ensure(r.engine === "godot" && !ids.includes("howler"), `${target}: ${r.engine}`);
    if (["godot", "phaser"].includes(r.engine)) ensure(!ids.includes("matter"), `${r.engine} got Matter.js`);
    ensure(new Set([r.engine, ...ids.filter(Boolean), ...r.skipped]).size === 12, "every tool is used or listed as not used");
  }
  return `${count} briefs`;
});
await check("picker rejects unknown targets and needs", () => {
  let threw = 0;
  try { pickStack({ target: "console", needs: [] }); } catch { threw++; }
  try { pickStack({ target: "web-2d", needs: ["blockchain"] }); } catch { threw++; }
  ensure(threw === 2, "accepted bad input");
});

// 3. ink
await check("ink: story.ink compiles with no errors and story.json is up to date", () => {
  const c = new Compiler(fs.readFileSync(at("example/story.ink"), "utf8"));
  const s = c.Compile();
  ensure(!(c.errors ?? []).length, String(c.errors));
  ensure(`${s.ToJson()}\n` === fs.readFileSync(at("example/web/story.json"), "utf8"), "run tools/compile-ink.mjs again");
});
await check("ink: every choice path (the tide question shows once) reaches the start tag with the promised count", async () => {
  const { Story } = await import("inkjs");
  const json = fs.readFileSync(at("example/web/story.json"), "utf8");
  const seen = {};
  for (const path_ of [[0], [1], [2, 0], [2, 1]]) { // "*" choices are once-only: after the tide question only two remain
    const s = new Story(json);
    s.ChoosePathString("dock");
    let tagged = false;
    for (const pick of [...path_, null]) {
      while (s.canContinue) { s.Continue(); if (s.currentTags.includes("start")) tagged = true; }
      if (pick === null) break;
      ensure(pick < s.currentChoices.length, `choice ${pick} missing`);
      s.ChooseChoiceIndex(pick);
    }
    ensure(tagged && !s.currentChoices.length, `path ${path_} never starts`);
    seen[path_.join("")] = Number(s.variablesState.lanterns_promised);
  }
  ensure(seen["0"] === 1 && seen["1"] === 3 && seen["20"] === 1 && seen["21"] === 3, JSON.stringify(seen));
  return JSON.stringify(seen);
});

// 4. Matter.js
await check("Matter.js: the crate hits the ramp, settles on the dock, same result twice", () => {
  const a = dropCrate(), b = dropCrate();
  ensure(JSON.stringify(a) === JSON.stringify(b), "two runs differ");
  ensure(a.touchedRamp, "never touched the ramp");
  ensure(Math.abs(a.y - 325) < 3 && a.speed < 0.05, `rest at y=${a.y.toFixed(1)} speed=${a.speed.toFixed(3)}`);
  ensure(a.x > 250, `slid only to x=${a.x.toFixed(1)}`);
  return `x=${a.x.toFixed(1)} y=${a.y.toFixed(1)}`;
});

// 5. Colyseus
await check("Colyseus: two clients share one room; the server clamps steps and counts deliveries", async () => {
  const port = await freePort();
  const server = new Server({ transport: new WebSocketTransport(), greet: false });
  server.define("relay", RelayRoom);
  await server.listen(port, "127.0.0.1");
  try {
    const a = new Client(`ws://127.0.0.1:${port}`), b = new Client(`ws://127.0.0.1:${port}`);
    const ra = await a.joinOrCreate("relay", { name: "Ann", track: 3 });
    const rb = await b.joinById(ra.roomId, { name: "Bo" });
    for (let i = 0; i < 3; i++) ra.send("step", 1);
    rb.send("step", 99); // a cheating client asks for 99 steps
    rb.send("step", "x");
    const view = (s) => [...s.couriers.values()].map((c) => `${c.name}:${c.x}:${c.lanterns}`).sort().join(",");
    let va = "", vb = "";
    for (let i = 0; i < 40 && (va !== "Ann:0:1,Bo:1:0" || vb !== va); i++) { await sleep(50); va = view(ra.state); vb = view(rb.state); }
    ensure(va === "Ann:0:1,Bo:1:0", `A sees ${va}`);
    ensure(vb === va, `B sees ${vb}`);
    await rb.leave();
    for (let i = 0; i < 40 && ra.state.couriers.size !== 1; i++) await sleep(50);
    ensure(ra.state.couriers.size === 1, "leaver still in the room");
    await ra.leave();
    return va;
  } finally { await server.gracefullyShutdown(false); }
});

// 6. pack + ship check
await check("pack-web + check-ship: dist/ has no node_modules paths and passes", () => {
  execFileSync(process.execPath, [at("tools/pack-web.mjs"), "example/web", "dist"], { cwd: root });
  const r = checkShip(at("dist"));
  ensure(r.ok, r.problems.join("; "));
  return `${r.files} files, ${(r.bytes / 1024).toFixed(0)} KB`;
});
await check("check-ship catches a root path, node_modules, a missing index and a key", () => {
  const bad = fs.mkdtempSync(path.join(root, ".tmp-ship-"));
  try {
    fs.writeFileSync(path.join(bad, "game.html"), '<script src="/game.js"></script><script src="../node_modules/x/y.js"></script>');
    fs.writeFileSync(path.join(bad, "cfg.js"), `const apiKey = "${"q".repeat(24)}";`);
    const r = checkShip(bad);
    ensure(!r.ok && r.problems.length >= 4, r.problems.join("; "));
    return `${r.problems.length} problems`;
  } finally { fs.rmSync(bad, { recursive: true, force: true }); }
});

// 7. browser: the packed build, the same files butler would push
const shot = process.argv.includes("--shot") ? process.argv[process.argv.indexOf("--shot") + 1] : null;
await check("Lantern Courier (dist/) in headless Chrome: briefing, three deliveries, chime, no errors", async () => {
  const port = await freePort();
  const server = await serve(port, at("dist"));
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", headless: true,
    args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 640, height: 400 });
    const problems = [];
    page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error") problems.push(`console: ${m.text()}`); });
    page.on("response", (r) => { if (r.status() >= 400) problems.push(`http ${r.status()}: ${r.url()}`); });
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "load" });
    await page.waitForFunction(() => window.__courier?.ready, { timeout: 15000 });
    ensure(await page.evaluate(() => !window.__courier.state.started), "started before the briefing");
    ensure(await page.evaluate(() => window.__courier.choose("Ask about the tide")), "no tide choice");
    ensure(await page.evaluate(() => window.__courier.choose("Take three lanterns")), "no three-lanterns choice");
    ensure(await page.evaluate(() => window.__courier.state.started && window.__courier.state.promised === 3), "briefing did not start the run");
    // walk with real key presses for the first delivery, then the test hook
    for (let i = 0; i < 5; i++) { await page.keyboard.press("ArrowRight"); await sleep(40); }
    ensure(await page.evaluate(() => window.__courier.state.delivered) === 1, "arrow keys did not deliver");
    await page.evaluate(() => { for (let i = 0; i < 12; i++) window.__courier.step(1); });
    await page.waitForFunction(() => window.__courier.soundLoaded(), { timeout: 5000 });
    await sleep(300);
    const s = await page.evaluate(() => ({ ...window.__courier.state }));
    ensure(s.delivered === 3 && s.chimes === 3, `delivered ${s.delivered}, chimes ${s.chimes}`);
    const hud = await page.evaluate(() => document.getElementById("talk").textContent);
    ensure(hud.includes("Deliver 3 before the tide"), hud);
    const colours = await page.evaluate(() => {
      const c = document.querySelector("canvas"); const g = document.createElement("canvas"); g.width = 64; g.height = 30;
      const x = g.getContext("2d"); x.drawImage(c, 0, 0, 64, 30); const d = x.getImageData(0, 0, 64, 30).data;
      const bins = new Set(); for (let i = 0; i < d.length; i += 4) bins.add(((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4));
      return bins.size;
    });
    ensure(colours >= 5, `canvas looks blank (${colours} colours)`);
    if (shot) { fs.mkdirSync(path.dirname(at(shot)), { recursive: true }); await page.screenshot({ path: at(shot) }); }
    ensure(!problems.length, problems.join("; "));
    return `${colours} colours`;
  } finally { await browser.close(); server.close(); }
});

console.log(`\n1..${n}\n${n - failed}/${n} checks passed`);
if (failed) process.exitCode = 1;
