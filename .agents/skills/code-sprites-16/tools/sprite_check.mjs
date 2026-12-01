// sprite_check.mjs - validate code-drawn sprites and export a contact sheet (GameSkill code-sprites-16, MIT)
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const args = process.argv.slice(2);
if (args.length === 0) { console.log('ERROR usage: node tools/sprite_check.mjs DATA.js [--sheet OUT.png] [--scale N] [--max-colors N] [--size NAME=WxH]... [--json]'); process.exit(2); }

let dataPath = null, sheetPath = null, scale = 4, maxColors = null, json = false;
const sizes = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--sheet') sheetPath = args[++i];
  else if (a === '--scale') scale = parseInt(args[++i], 10);
  else if (a === '--max-colors') maxColors = parseInt(args[++i], 10);
  else if (a === '--size') sizes.push(args[++i]);
  else if (a === '--json') json = true;
  else if (a.startsWith('--')) { console.log(`ERROR unknown option ${a}`); process.exit(2); }
  else if (dataPath === null) dataPath = a;
  else { console.log(`ERROR unexpected argument ${a}`); process.exit(2); }
}
if (dataPath === null) { console.log('ERROR missing DATA.js'); process.exit(2); }
if (!Number.isInteger(scale) || scale < 1) { console.log('ERROR --scale must be a positive integer'); process.exit(2); }
if (maxColors !== null && (!Number.isInteger(maxColors) || maxColors < 0)) { console.log('ERROR --max-colors must be a non-negative integer'); process.exit(2); }

let mod;
try {
  mod = await import(pathToFileURL(resolve(process.cwd(), dataPath)).href);
} catch (e) {
  console.log(`ERROR cannot import ${dataPath}: ${e.message}`);
  process.exit(2);
}
const data = mod.default;
if (data === undefined) { console.log(`ERROR ${dataPath} has no default export`); process.exit(2); }

let lib;
try {
  lib = await import(new URL('../sprites.js', import.meta.url).href);
} catch (e) {
  console.log(`ERROR cannot import sprites.js: ${e.message}`);
  process.exit(2);
}

const errors = [];
const checks = [];
const addCheck = (ok, text) => { checks.push({ ok, text }); if (!ok) errors.push(text); };

let validationErrors = [];
try { validationErrors = lib.validate(data) || []; } catch (e) { validationErrors = [`validate threw: ${e.message}`]; }
for (const msg of validationErrors) addCheck(false, msg);

let statsObj = {};
if (validationErrors.length === 0) {
  try { statsObj = lib.stats(data) || {}; } catch (e) { addCheck(false, `stats threw: ${e.message}`); }
}

const sprites = data && data.sprites ? data.sprites : (data && typeof data === 'object' ? data : {});
const spriteNames = Object.keys(sprites);
const palette = data && data.palette ? data.palette : {};
const paletteSize = Array.isArray(palette) ? palette.length : Object.keys(palette).length;

let frameCount = 0;
for (const name of spriteNames) {
  const s = sprites[name];
  const frames = s && Array.isArray(s.frames) ? s.frames : [];
  frameCount += frames.length;
}

if (validationErrors.length === 0) {
  addCheck(true, `${spriteNames.length} sprites, ${frameCount} frames, palette ${paletteSize} colours`);

  const used = new Set();
  for (const name of spriteNames) {
    const s = sprites[name];
    const frames = s && Array.isArray(s.frames) ? s.frames : [];
    for (let fi = 0; fi < frames.length; fi++) {
      try {
        const { pixels } = lib.toRGBA(data, name, fi);
        for (let p = 0; p < pixels.length; p += 4) {
          if (pixels[p + 3] === 0) continue;
          used.add(`${pixels[p]},${pixels[p + 1]},${pixels[p + 2]}`);
        }
      } catch (e) { /* ignore */ }
    }
  }
  const usedCount = used.size;
  addCheck(maxColors === null || usedCount <= maxColors, `uses ${usedCount} of ${paletteSize} palette colours`);

  for (const spec of sizes) {
    const eq = spec.indexOf('=');
    if (eq < 0) { addCheck(false, `bad --size ${spec}`); continue; }
    const name = spec.slice(0, eq);
    const dims = spec.slice(eq + 1);
    const m = /^(\d+)x(\d+)$/.exec(dims);
    if (!m) { addCheck(false, `bad --size ${spec}`); continue; }
    const w = parseInt(m[1], 10), h = parseInt(m[2], 10);
    if (!(name in sprites)) { addCheck(false, `sprite ${name} missing`); continue; }
    let ok = true, got = null;
    try {
      const r = lib.toRGBA(data, name, 0);
      got = `${r.width}x${r.height}`;
      ok = r.width === w && r.height === h;
    } catch (e) { ok = false; got = `error: ${e.message}`; }
    addCheck(ok, `sprite ${name} size ${got}${ok ? '' : ` (expected ${w}x${h})`}`);
  }
}

let sheetInfo = null;
if (sheetPath && validationErrors.length === 0) {
  try {
    sheetInfo = buildSheet(lib, data, sprites, spriteNames, scale);
    writeFileSync(sheetPath, sheetInfo.png);
    addCheck(true, `sheet ${sheetPath} ${sheetInfo.width}x${sheetInfo.height}`);
  } catch (e) {
    addCheck(false, `sheet failed: ${e.message}`);
  }
}

const ok = errors.length === 0;
if (json) {
  console.log(JSON.stringify({ ok, errors, stats: statsObj, checks, sheet: sheetInfo ? { path: sheetPath, width: sheetInfo.width, height: sheetInfo.height } : null }));
} else {
  for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'} ${c.text}`);
}
process.exit(ok ? 0 : 1);

function buildSheet(lib, data, sprites, names, scale) {
  const rows = [];
  let maxW = 0;
  for (const name of names) {
    const s = sprites[name];
    const frames = s && Array.isArray(s.frames) ? s.frames : [];
    const imgs = [];
    for (let fi = 0; fi < frames.length; fi++) imgs.push(lib.toRGBA(data, name, fi));
    let w = 0, h = 0;
    for (const im of imgs) { w += im.width; h = Math.max(h, im.height); }
    if (imgs.length > 1) w += imgs.length - 1;
    rows.push({ imgs, w, h });
    if (w > maxW) maxW = w;
  }
  let totalH = 0;
  for (const r of rows) totalH += r.h;
  if (rows.length > 1) totalH += rows.length - 1;
  const W = Math.max(1, maxW) * scale;
  const H = Math.max(1, totalH) * scale;
  const out = new Uint8ClampedArray(W * H * 4);
  let y = 0;
  for (const r of rows) {
    let x = 0;
    for (const im of r.imgs) {
      for (let py = 0; py < im.height; py++) {
        for (let px = 0; px < im.width; px++) {
          const si = (py * im.width + px) * 4;
          for (let sy = 0; sy < scale; sy++) {
            for (let sx = 0; sx < scale; sx++) {
              const dx = (x + px) * scale + sx;
              const dy = (y + py) * scale + sy;
              const di = (dy * W + dx) * 4;
              out[di] = im.pixels[si];
              out[di + 1] = im.pixels[si + 1];
              out[di + 2] = im.pixels[si + 2];
              out[di + 3] = im.pixels[si + 3];
            }
          }
        }
      }
      x += im.width + 1;
    }
    y += r.h + 1;
  }
  return { png: encodePNG(W, H, out), width: W, height: H };
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const body = Buffer.concat([t, data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}
function encodePNG(w, h, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const stride = w * 4;
  const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0;
    for (let x = 0; x < stride; x++) raw[y * (stride + 1) + 1 + x] = rgba[y * stride + x];
  }
  const idat = deflateSync(raw);
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}
