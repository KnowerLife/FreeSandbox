// GameSkill test for shader-art-coding: the skill's own bundler and checker on our Crystal Ring title backdrop,
// planted WebGL mistakes, then every template and our shader compiled and rendered in headless Chrome WebGL2.
// Prints PASS/FAIL lines. usage: npm ci && [GLSLANG_BIN=dir-with-glslangValidator] node tests/run_tests.mjs [shot.png]
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, createReadStream, statSync } from "node:fs";
import { tmpdir } from "node:os";
import http from "node:http";
import { dirname, join, relative, resolve, extname } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const HERE = dirname(fileURLToPath(import.meta.url));
const EX = resolve(HERE, "..");
// repo layout: onsite/<slug>/upstream/SKILL.md; installed ZIP: <slug>/SKILL.md beside gameskill/
const SKILL = [resolve(EX, "../../upstream"), resolve(EX, "../..")].find((d) => existsSync(join(d, "SKILL.md")));
const TOOL = join(SKILL, "scripts/glsl_tools.py");
const env = { ...process.env };
if (process.env.GLSLANG_BIN) env.PATH = `${process.env.GLSLANG_BIN}:${env.PATH}`;
let failed = 0;
const check = (ok, name, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? `: ${detail}` : ""}`);
};
const run = (args, cwd = EX, tool = TOOL) => {
  const r = spawnSync("python3", [tool, ...args], { cwd, env, encoding: "utf8", timeout: 240000 });
  return { code: r.status, out: `${r.stdout ?? ""}${r.stderr ?? ""}` };
};
const hasGlslang = spawnSync("sh", ["-c", "command -v glslangValidator"], { env }).status === 0;

// 1. the skill's own self-check over its library and templates (it wants the folder named after the skill)
const tmp = mkdtempSync(join(tmpdir(), "sac-"));
const named = join(tmp, "shader-art-coding");
cpSync(SKILL, named, { recursive: true, filter: (f) => !f.includes("/gameskill") });
const self = run(["check"], named, join(named, "scripts/glsl_tools.py"));
check(self.code === 0 && /0 error\(s\)/.test(self.out), "glsl_tools.py check passes the whole library and templates", self.out.trim().split("\n").slice(-2).join(" | "));
check(hasGlslang && /compiled 186 unit\(s\)/.test(self.out), "glslangValidator compiled all 186 library units", hasGlslang ? "" : "glslangValidator not on PATH");
const idx = run(["index", "--check"], SKILL);
check(idx.code === 0, "references/library-index.md is up to date with the library");
const search = run(["search", "star"]);
check(/sdStar/.test(search.out), "search finds sdStar by a word");

// 2. our shader: bundle, compare with the shipped bundle, check and compile
const outFile = join(tmp, "crystal-ring.bundled.glsl");
const b = run(["bundle", "crystal-ring.glsl", "-o", outFile]);
const bundled = existsSync(outFile) ? readFileSync(outFile, "utf8") : "";
check(b.code === 0 && bundled.includes("void mainImage"), "bundle inlines the library into one paste-ready file");
check(bundled === readFileSync(join(EX, "crystal-ring.bundled.glsl"), "utf8"), "bundle output is deterministic (equals the shipped crystal-ring.bundled.glsl)");
const defined = [...bundled.matchAll(/^\s*(?:float|vec[234]|mat[234]|int|void)\s+(\w+)\s*\(/gm)].map((m) => m[1]);
const used = ["rot2", "fbm", "hash12", "hash32", "sdCircle", "sdStar", "domPolar", "fillAA", "srgbToLinear", "linearToSrgb", "mixOklab", "tonemapAgX", "ditherTPDF"];
check(used.every((f) => defined.includes(f)), "every library function the shader calls is inlined", used.filter((f) => !defined.includes(f)).join(","));
const unrelated = ["raymarch", "calcNormal", "sdBox", "oceanHeight", "cloudDensity"].filter((f) => defined.includes(f));
check(unrelated.length === 0, "nothing unused is inlined (no raymarch, normals, boxes, water or clouds)", `${defined.length} functions`);
const c = run(["check", outFile]);
check(c.code === 0 && /0 error\(s\), 0 warning\(s\)/.test(c.out) && (!hasGlslang || /compiled 1 unit/.test(c.out)), "check passes our bundled shader (lint + glslang compile)", c.out.trim().split("\n").pop());

// 3. planted mistakes the skill bans: each one must be reported
const src = readFileSync(join(EX, "crystal-ring.glsl"), "utf8");
const mutants = [
  ["sine hash", (s) => s.replace("float h1 = hash12(cell + 0.37);", "float h1 = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);"), /sine hash/],
  ["gl_FragColor", (s) => s.replace("fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);", "gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);"), /gl_FragColor/],
  ["#version line", (s) => "#version 300 es\n" + s, /#version/],
  ["integer literal in float maths", (s) => s.replace("col *= 1.15; // exposure", "col *= 2; // exposure"), /error/i],
];
for (const [name, mutate, re] of mutants) {
  const f = join(tmp, `bad-${name.replace(/\W+/g, "-")}.glsl`);
  writeFileSync(f, mutate(src));
  const bb = join(tmp, "bad.bundled.glsl");
  run(["bundle", f, "-o", bb]);
  const r = run(["check", bb]);
  check(r.code !== 0 && re.test(r.out), `check reports a planted ${name}`, r.out.split("\n").find((l) => l.startsWith("ERROR"))?.slice(0, 90) ?? "not reported");
}

// 4. headless Chrome WebGL2: compile and render every template and our shader
const TYPES = { ".html": "text/html", ".glsl": "text/plain", ".js": "text/javascript" };
const root = resolve(SKILL, "..");
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const dir = p.startsWith("/__tmp/") ? tmp : root;
  const f = join(dir, p.startsWith("/__tmp/") ? p.slice(7) : p);
  if (!f.startsWith(dir) || !existsSync(f) || statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[extname(f)] ?? "application/octet-stream" });
  createReadStream(f).pipe(res);
});
await new Promise((ok) => server.listen(0, ok));
const base = `http://localhost:${server.address().port}`;
const url = (p) => p.startsWith(tmp) ? `${base}/__tmp/${relative(tmp, p)}` : `${base}/${relative(root, p).split("\\").join("/")}`;
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", headless: true,
  args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
async function render(glslPath, { t = 3, w = 320, h = 180, debug } = {}) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const q = new URLSearchParams({ src: url(glslPath), t: String(t), w: String(w), h: String(h) });
  if (debug !== undefined) q.set("debug", String(debug));
  await page.goto(`${url(join(EX, "player.html"))}?${q}`, { waitUntil: "load" });
  await page.evaluate(() => window.__ready);
  const status = await page.evaluate(() => window.__status);
  const log = await page.evaluate(() => window.__log);
  const stats = status === "ok" ? await page.evaluate(() => window.__stats()) : null;
  return { page, status, log, stats, errors };
}
const renderTime = (file) => +(readFileSync(file, "utf8").match(/@render time=([\d.]+)/)?.[1] ?? 3);
const templates = readdirSync(join(SKILL, "templates")).filter((f) => f.endsWith(".glsl")).sort();
check(templates.length === 11, "11 templates ship with the skill", String(templates.length));
for (const t of templates) {
  const file = join(SKILL, "templates", t);
  const out = join(tmp, t.replace(".glsl", ".bundled.glsl"));
  const bt = run(["bundle", file, "-o", out]);
  if (bt.code !== 0) { check(false, `template ${t} bundles`, bt.out.slice(0, 120)); continue; }
  const r = await render(out, { t: renderTime(file) });
  const fine = r.status === "ok" && r.stats.std > 4 && r.stats.black < 0.5 && r.errors.length === 0;
  check(fine, `template ${t} compiles and renders in WebGL2`, r.status === "ok" ? `mean ${r.stats.mean.toFixed(0)}, std ${r.stats.std.toFixed(1)}, black ${(r.stats.black * 100).toFixed(1)}%` : r.log.slice(0, 120));
  await r.page.close();
}
const ours = join(EX, "crystal-ring.bundled.glsl");
const a = await render(ours, { t: 4 });
check(a.status === "ok" && a.stats.std > 4 && a.stats.black < 0.2, "Crystal Ring compiles and renders (not flat, no black holes)", a.status === "ok" ? `mean ${a.stats.mean.toFixed(0)}, std ${a.stats.std.toFixed(1)}, black ${(a.stats.black * 100).toFixed(2)}%` : a.log.slice(0, 120));
const frameAt = async (page, t) => page.evaluate((tt) => { window.__render(tt, 0); const c = document.getElementById("view"); return c.toDataURL(); }, t);
const f1 = await frameAt(a.page, 1.0), f1b = await frameAt(a.page, 1.0), f3 = await frameAt(a.page, 3.0);
check(f1 === f1b, "the same time renders the same frame (no hidden state)");
check(f1 !== f3, "the ring and mist move over time (t=1 differs from t=3)");
const finalAt4 = await frameAt(a.page, 4.0);
await a.page.close();
for (const d of [1, 5]) {
  const r = await render(ours, { t: 4, debug: d });
  const img = r.status === "ok" ? await frameAt(r.page, 4.0) : "";
  check(r.status === "ok" && r.stats.std > 4 && img !== finalAt4, `DEBUG_MODE ${d} compiles and shows a different view`, r.status === "ok" ? `mean ${r.stats.mean.toFixed(0)}, std ${r.stats.std.toFixed(1)}` : r.log.slice(0, 120));
  await r.page.close();
}
const bad = join(tmp, "broken.glsl");
writeFileSync(bad, readFileSync(ours, "utf8").replace("col *= 1.15; // exposure", "col *= 2; // exposure"));
const br = await render(bad);
check(br.status === "error" && br.log.length > 0, "the player reports a compile error instead of a black screen", br.log.split("\n")[0].slice(0, 90));
await br.page.close();

const shot = process.argv[2];
if (shot) {
  const r = await render(ours, { t: 4, w: 960, h: 540 });
  await r.page.screenshot({ path: shot });
  await r.page.close();
}
await browser.close();
server.close();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exitCode = failed ? 1 : 0;
