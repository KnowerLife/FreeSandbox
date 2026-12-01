// Pure helpers for check-game.mjs: PNG decoding, pixel statistics, frame diff, key script parsing, verdict.
// No dependencies (node:zlib only). gameskill.dev original, MIT.
import zlib from 'node:zlib';

/** Decode an 8-bit RGB or RGBA, non-interlaced PNG (what Chrome screenshots produce) to RGBA. */
export function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let off = 8, width = 0, height = 0, type = 0; const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off), kind = buf.toString('ascii', off + 4, off + 8), data = buf.subarray(off + 8, off + 8 + len);
    if (kind === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4); type = data[9];
      if (data[8] !== 8 || (type !== 2 && type !== 6) || data[12] !== 0) throw new Error(`unsupported PNG (depth ${data[8]}, type ${type}, interlace ${data[12]})`);
    }
    if (kind === 'IDAT') idat.push(data);
    if (kind === 'IEND') break;
    off += 12 + len;
  }
  const bpp = type === 6 ? 4 : 3, stride = width * bpp, raw = zlib.inflateSync(Buffer.concat(idat));
  const out = new Uint8Array(width * height * 4), prev = new Uint8Array(stride), cur = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      let p = 0;
      if (f === 1) p = a; else if (f === 2) p = b; else if (f === 3) p = (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      cur[i] = (line[i] + p) & 255;
    }
    for (let x = 0; x < width; x++) { const o = (y * width + x) * 4; out[o] = cur[x * bpp]; out[o + 1] = cur[x * bpp + 1]; out[o + 2] = cur[x * bpp + 2]; out[o + 3] = bpp === 4 ? cur[x * bpp + 3] : 255; }
    prev.set(cur);
  }
  return { width, height, data: out };
}

/** Colour variety and spread. A frame with < 3 colour bins or almost no variance is "blank". */
export function pixelStats(img) {
  const bins = new Set(); let sum = 0, sum2 = 0, n = 0;
  for (let i = 0; i < img.data.length; i += 16) {          // every 4th pixel is plenty
    const r = img.data[i], g = img.data[i + 1], b = img.data[i + 2];
    bins.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
    const l = 0.299 * r + 0.587 * g + 0.114 * b; sum += l; sum2 += l * l; n++;
  }
  const mean = sum / n, variance = sum2 / n - mean * mean;
  return { colours: bins.size, mean: +mean.toFixed(1), variance: +variance.toFixed(1), blank: bins.size < 3 || variance < 4 };
}

/** Share of pixels that changed by more than `threshold` (0..255, max channel) between two frames. */
export function diffRatio(a, b, threshold = 24) {
  if (a.width !== b.width || a.height !== b.height) return 1;
  let changed = 0, n = 0;
  for (let i = 0; i < a.data.length; i += 8) {
    n++;
    if (Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2])) > threshold) changed++;
  }
  return changed / n;
}

/** "ArrowRight:600,Space,KeyA:200" -> [{ key: 'ArrowRight', hold: 600 }, ...]. Default hold 120 ms. */
export function parseKeys(script = '') {
  return script.split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    const [key, ms] = s.split(':'); const hold = ms === undefined ? 120 : Number(ms);
    if (!key || !Number.isFinite(hold) || hold < 0) throw new Error(`bad key step "${s}"`);
    return { key, hold };
  });
}

/** --name value / --flag parsing. */
export function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) { const k = a.slice(2); if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) out[k] = argv[++i]; else out[k] = true; }
    else out._.push(a);
  }
  return out;
}

/**
 * Decide PASS or FAIL. Hard failures: script errors, failed requests, a blank frame, no visible response to input.
 * Warnings never fail the run: missing title, horizontal overflow on a phone, slow load.
 */
/** A missing favicon is noise, not a broken game: split it out as a warning. */
export const isNoise = (p) => /favicon\.ico/.test(p);

export function verdict({ problems: all = [], start, after, inputDiff, idleDiff = 0, inputChecked = true, minInputDiff = 0.002, title = '', overflowX = false, loadMs = 0 }) {
  const reasons = [], warnings = [], problems = all.filter((p) => !isNoise(p));
  if (problems.length < all.length) warnings.push('no favicon (404 on /favicon.ico); add <link rel="icon" href="data:,"> to silence it');
  if (problems.length) reasons.push(`${problems.length} console/network error(s): ${problems[0]}`);
  if (start?.blank) reasons.push('first frame is blank');
  if (after?.blank && !start?.blank) reasons.push('frame went blank after input');
  if (inputChecked && inputDiff !== undefined && inputDiff < minInputDiff) reasons.push(`no visible response to input (${(inputDiff * 100).toFixed(2)}% of pixels changed)`);
  if (inputChecked && idleDiff > 0.01 && inputDiff !== undefined && inputDiff >= minInputDiff && inputDiff < idleDiff * 2) warnings.push('the game also changes without input, so the input check alone does not prove the controls work: look at 3-before-keys.png and 4-after-keys.png');
  if (!title.trim()) warnings.push('page has no <title>');
  if (overflowX) warnings.push('page scrolls sideways at this viewport');
  if (loadMs > 5000) warnings.push(`slow load (${loadMs} ms)`);
  return { pass: reasons.length === 0, reasons, warnings };
}
