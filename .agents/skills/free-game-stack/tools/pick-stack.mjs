#!/usr/bin/env node
// Pick the smallest free stack for a game brief from stack.json.
// Usage: node tools/pick-stack.mjs brief.json      (brief: {"target","size","needs":[...]})
//   target: web-2d | web-3d | desktop-2d | desktop-3d | mobile
//   size:   tiny | small | big
//   needs:  physics, levels, pixel-art, audio, story, multiplayer, ship, many-sprites
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const STACK = JSON.parse(readFileSync(join(here, "..", "stack.json"), "utf8"));
const byId = Object.fromEntries(STACK.tools.map((t) => [t.id, t]));
export const TARGETS = ["web-2d", "web-3d", "desktop-2d", "desktop-3d", "mobile"];
export const NEEDS = ["physics", "levels", "pixel-art", "audio", "story", "multiplayer", "ship", "many-sprites"];

export function pickEngine({ target, size }) {
  if (target === "web-3d") return "babylon";
  if (target === "web-2d") return size === "tiny" ? "kaplay" : size === "big" ? "godot" : "phaser";
  return "godot"; // desktop, mobile: one project, native exports
}

/** Returns { engine, picks: [{need, id|null, why}], skipped: [...] } */
export function pickStack(brief) {
  if (!TARGETS.includes(brief.target)) throw new Error(`target must be one of ${TARGETS.join(", ")}`);
  const needs = [...new Set(brief.needs ?? [])];
  for (const n of needs) if (!NEEDS.includes(n)) throw new Error(`unknown need: ${n}`);
  const engine = pickEngine(brief);
  const eng = byId[engine];
  const web = brief.target.startsWith("web");
  const is3d = brief.target.endsWith("3d");
  const picks = [];
  const add = (need, id, why) => picks.push({ need, id, why });
  for (const need of needs) {
    if (need === "physics") {
      if (is3d) add(need, null, `${eng.name} physics or its plugin; Matter.js is 2D only`);
      else if (eng.builtIn.includes("physics")) add(need, null, `${eng.name} has rigid-body physics built in`);
      else if (eng.builtIn.includes("physics-arcade")) add(need, "matter", `${eng.name} physics is arcade-style; add Matter.js for ramps, stacking and joints`);
      else add(need, "matter", "2D rigid bodies in the browser");
    } else if (need === "audio") {
      if (eng.builtIn.includes("audio")) add(need, null, `${eng.name} plays audio itself`);
      else if (web) add(need, "howler", "web audio playback");
      else add(need, null, "use the engine's audio");
    } else if (need === "levels") {
      if (is3d) add(need, null, "LDtk is 2D; build 3D levels in the engine");
      else add(need, "ldtk", "paint 2D levels, load the JSON");
    } else if (need === "pixel-art") {
      add(need, is3d ? null : "piskel", is3d ? "pixel-art sprites rarely fit a 3D game; use textures" : "draw and animate sprites");
    } else if (need === "many-sprites") {
      if (engine === "kaplay") add(need, "pixi", "Kaplay slows down with thousands of sprites; render them with PixiJS or move to Phaser");
      else add(need, null, `${eng.name} batches sprites itself`);
    } else if (need === "story") add(need, "ink", engine === "godot" ? "write in ink, play it with a Godot ink plugin" : "write in ink, play it with inkjs");
    else if (need === "multiplayer") add(need, "colyseus", "server owns the state; clients send inputs");
    else if (need === "ship") add(need, "butler", web ? "butler push build/ user/game:html5" : "butler push per platform channel");
  }
  const used = new Set([engine, ...picks.map((p) => p.id).filter(Boolean)]);
  const skipped = STACK.tools.filter((t) => !used.has(t.id)).map((t) => t.id);
  return { engine, picks, skipped };
}

export function stackMarkdown(brief, r) {
  const lines = [`# Stack for: ${brief.title ?? brief.target}`, "", `Engine: ${byId[r.engine].name} (${byId[r.engine].repo}, ${byId[r.engine].license})`, ""];
  for (const p of r.picks) lines.push(p.id ? `- ${p.need}: ${byId[p.id].name} (${byId[p.id].repo}, ${byId[p.id].license}) - ${p.why}` : `- ${p.need}: no extra tool - ${p.why}`);
  lines.push("", `Not used: ${r.skipped.map((id) => byId[id].name).join(", ")}`, "");
  return lines.join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const file = process.argv[2];
  if (!file) { console.error("usage: pick-stack.mjs brief.json"); process.exit(2); }
  const brief = JSON.parse(readFileSync(file, "utf8"));
  process.stdout.write(stackMarkdown(brief, pickStack(brief)));
}
