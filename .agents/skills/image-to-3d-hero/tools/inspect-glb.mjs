#!/usr/bin/env node
// Acceptance check for a rigged hero GLB, Node built-ins only.
// Reads the GLB's JSON and buffers: clips and which role each plays, skin and joints, rest-pose
// height, feet height, which way the hero faces, materials and textures, file size.
// Usage: node tools/inspect-glb.mjs hero.glb [--json]     Exit 0 = no FAIL lines.
import { readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const ALIASES = JSON.parse(readFileSync(join(here, "clip-aliases.json"), "utf8"));

export function roleOf(name) {
  for (const role of ALIASES.roles) {
    for (const p of ALIASES.patterns[role]) if (new RegExp(p, "i").test(name.split("|").pop())) return role;
  }
  return null;
}
export function mapClips(names) {
  const map = {};
  for (const role of ALIASES.roles) {
    for (const p of ALIASES.patterns[role]) {
      const hit = names.find((n) => !Object.values(map).includes(n) && new RegExp(p, "i").test(n.split("|").pop()));
      if (hit) { map[role] = hit; break; }
    }
  }
  return map;
}

// ---- tiny matrix helpers (column-major, like glTF) ----
const I = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function mul(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
function trs(n) {
  if (n.matrix) return n.matrix.slice();
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = n.scale ?? [1, 1, 1];
  const [tx, ty, tz] = n.translation ?? [0, 0, 0];
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ];
}
const apply = (m, [x, y, z]) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];

export function readGlb(file) {
  const buf = readFileSync(file);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error("not a GLB file");
  let off = 12, json = null, bin = null;
  while (off < buf.length) {
    const len = buf.readUInt32LE(off), type = buf.readUInt32LE(off + 4);
    const chunk = buf.subarray(off + 8, off + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(chunk.toString("utf8"));
    else if (type === 0x004e4942) bin = chunk;
    off += 8 + len;
  }
  return { json, bin, bytes: buf.length };
}

export function inspect(file) {
  const { json: g, bin, bytes } = readGlb(file);
  const nodes = g.nodes ?? [];
  const parent = new Map();
  nodes.forEach((n, i) => (n.children ?? []).forEach((c) => parent.set(c, i)));
  const world = (i) => (parent.has(i) ? mul(world(parent.get(i)), trs(nodes[i])) : trs(nodes[i]));
  const clips = (g.animations ?? []).map((a, i) => a.name ?? `clip${i}`);
  const map = mapClips(clips);
  const skin = (g.skins ?? [])[0];
  const joints = skin ? skin.joints.map((j) => nodes[j].name ?? `joint${j}`) : [];
  const r = { file, bytes, clips, map, joints: joints.length, skins: (g.skins ?? []).length,
    meshes: (g.meshes ?? []).length, materials: (g.materials ?? []).length, textures: (g.textures ?? []).length,
    unlit: (g.extensionsUsed ?? []).includes("KHR_materials_unlit"), height: null, feetY: null, centre: null, facing: null };

  // rest-pose bounds: vertices go through joint world x inverse bind (same for every joint at rest)
  const meshNode = nodes.findIndex((n) => n.mesh !== undefined);
  let M = meshNode >= 0 ? world(meshNode) : I();
  if (skin && skin.inverseBindMatrices !== undefined && bin) {
    const acc = g.accessors[skin.inverseBindMatrices], bv = g.bufferViews[acc.bufferView];
    const f = new Float32Array(bin.buffer, bin.byteOffset + (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0), 16);
    M = mul(world(skin.joints[0]), Array.from(f));
  }
  if (meshNode >= 0) {
    let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const prim of g.meshes[nodes[meshNode].mesh].primitives) {
      const acc = g.accessors[prim.attributes.POSITION];
      for (const x of [acc.min[0], acc.max[0]]) for (const y of [acc.min[1], acc.max[1]]) for (const z of [acc.min[2], acc.max[2]]) {
        const p = apply(M, [x, y, z]);
        lo = lo.map((v, k) => Math.min(v, p[k])); hi = hi.map((v, k) => Math.max(v, p[k]));
      }
    }
    r.height = +(hi[1] - lo[1]).toFixed(3);
    r.feetY = +lo[1].toFixed(3);
    r.centre = [+((lo[0] + hi[0]) / 2).toFixed(3), +((lo[2] + hi[2]) / 2).toFixed(3)];
  }
  // facing: the hero's left hand is on its left. forward = left x up, snapped to an axis.
  const find = (re) => skin?.joints.find((j) => re.test(nodes[j].name ?? ""));
  const handL = find(/(^|[^a-z])(left.?hand|hand.?l(eft)?)([^a-z]|$)|hand[._]?l$/i) ?? find(/left.*(arm|shoulder)|(arm|shoulder).*[._]l$/i);
  const hips = find(/hips|pelvis|root/i) ?? skin?.joints[0];
  if (handL !== undefined && hips !== undefined) {
    const a = apply(world(hips), [0, 0, 0]), b = apply(world(handL), [0, 0, 0]);
    const L = [b[0] - a[0], 0, b[2] - a[2]];
    const F = [-L[2], 0, L[0]]; // L x up(0,1,0)
    r.facing = Math.abs(F[0]) > Math.abs(F[2]) ? (F[0] > 0 ? "+X" : "-X") : F[2] > 0 ? "+Z" : "-Z";
  }
  r.checks = checks(r);
  return r;
}

export function checks(r) {
  const out = [];
  const add = (level, msg) => out.push({ level, msg });
  if (!r.skins) add("FAIL", "no skin: the mesh is not rigged");
  if (r.joints > 0 && r.joints > 160) add("WARN", `${r.joints} joints; mobile and web like 100 or fewer`);
  for (const role of ALIASES.roles) if (!r.map[role]) add(role === "action" ? "WARN" : "FAIL", `no clip for ${role}`);
  if (r.height !== null && (r.height < 0.5 || r.height > 3)) add("FAIL", `height ${r.height} m: wrong unit or scale (want about 1.8)`);
  if (r.feetY !== null && Math.abs(r.feetY) > 0.05 * Math.max(1, r.height)) add("WARN", `feet at y=${r.feetY}, not on the ground`);
  if (r.facing && r.facing !== "+Z") add("WARN", `faces ${r.facing}; three.js and Godot expect +Z (rotate before export)`);
  if (!r.facing) add("WARN", "could not tell which way it faces (no left hand or hips bone)");
  if (r.bytes > 20 * 1024 * 1024) add("WARN", `${(r.bytes / 1048576).toFixed(1)} MB; decimate or compress textures for the web`);
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const file = process.argv[2];
  if (!file) { console.error("usage: inspect-glb.mjs hero.glb [--json]"); process.exit(2); }
  const r = inspect(file);
  if (process.argv.includes("--json")) console.log(JSON.stringify(r, null, 2));
  else {
    console.log(`${file}: ${(r.bytes / 1024).toFixed(0)} KB, ${r.meshes} mesh, ${r.joints} joints, ${r.materials} materials, ${r.textures} textures${r.unlit ? ", unlit" : ""}`);
    console.log(`height ${r.height} m, feet y=${r.feetY}, faces ${r.facing}`);
    console.log(`clips: ${r.clips.join(", ")}`);
    console.log(`roles: ${ALIASES.roles.map((k) => `${k}=${r.map[k] ?? "-"}`).join(", ")}`);
    for (const c of r.checks) console.log(`${c.level} ${c.msg}`);
    if (!r.checks.length) console.log("PASS");
  }
  process.exit(r.checks.some((c) => c.level === "FAIL") ? 1 : 0);
}
