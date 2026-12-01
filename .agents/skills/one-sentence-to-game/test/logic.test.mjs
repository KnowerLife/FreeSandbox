import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { decodePng, pixelStats, diffRatio, parseKeys, parseArgs, verdict, isNoise } from '../tools/check-core.mjs';

// --- a tiny PNG encoder (RGB or RGBA) that uses every filter type, to test the decoder ---
function crc32(buf) { let c, crc = 0xffffffff; for (const b of buf) { c = (crc ^ b) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return (crc ^ 0xffffffff) >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); }
function encodePng(w, h, px, bpp) {
  const stride = w * bpp, rows = [];
  for (let y = 0; y < h; y++) {
    const f = y % 5, line = px.subarray(y * stride, (y + 1) * stride), prev = y ? px.subarray((y - 1) * stride, y * stride) : new Uint8Array(stride), out = Buffer.alloc(stride + 1); out[0] = f;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? line[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      let p = 0; if (f === 1) p = a; else if (f === 2) p = b; else if (f === 3) p = (a + b) >> 1; else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[i + 1] = (line[i] - p) & 255;
    }
    rows.push(out);
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = bpp === 4 ? 6 : 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]);
}
const noise = (w, h, bpp, seed = 3) => { let s = seed; return Uint8Array.from({ length: w * h * bpp }, () => ((s = (s * 1103515245 + 12345) >>> 0) >> 16) & 255); };
const solid = (w, h, rgb) => ({ width: w, height: h, data: Uint8Array.from({ length: w * h * 4 }, (_, i) => (i % 4 === 3 ? 255 : rgb[i % 4])) });

test('decodePng: RGB and RGBA with all five row filters', () => {
  for (const bpp of [3, 4]) {
    const px = noise(13, 11, bpp), img = decodePng(encodePng(13, 11, px, bpp));
    assert.equal(img.width, 13); assert.equal(img.height, 11);
    for (let i = 0; i < 13 * 11; i++) for (let k = 0; k < bpp; k++) assert.equal(img.data[i * 4 + k], px[i * bpp + k]);
    if (bpp === 3) assert.equal(img.data[3], 255);
  }
  assert.throws(() => decodePng(Buffer.from('hello world, not a png')), /not a PNG/);
});

test('pixelStats: a solid or nearly solid frame is blank, a game frame is not', () => {
  assert.equal(pixelStats(solid(40, 30, [0, 0, 0])).blank, true);
  assert.equal(pixelStats(solid(40, 30, [250, 250, 250])).blank, true);
  const px = noise(40, 30, 4); for (let i = 3; i < px.length; i += 4) px[i] = 255;
  assert.equal(pixelStats({ width: 40, height: 30, data: px }).blank, false);
});

test('diffRatio: identical 0, fully different 1, small change small', () => {
  const a = solid(40, 30, [10, 20, 30]), b = solid(40, 30, [200, 20, 30]);
  assert.equal(diffRatio(a, a), 0); assert.equal(diffRatio(a, b), 1);
  const c = solid(40, 30, [10, 20, 30]); for (let i = 0; i < 40 * 4; i += 4) c.data[i] = 255;
  const r = diffRatio(a, c); assert.ok(r > 0 && r < 0.05, `${r}`);
  assert.equal(diffRatio(a, solid(20, 30, [10, 20, 30])), 1, 'size change counts as changed');
});

test('parseKeys and parseArgs', () => {
  assert.deepEqual(parseKeys('ArrowRight:600, Space ,KeyA:0'), [{ key: 'ArrowRight', hold: 600 }, { key: 'Space', hold: 120 }, { key: 'KeyA', hold: 0 }]);
  assert.throws(() => parseKeys('ArrowUp:-1'), /bad key/);
  assert.deepEqual(parseArgs(['game/', '--keys', 'Space', '--mobile', '--out', 'r']), { _: ['game/'], keys: 'Space', mobile: true, out: 'r' });
});

test('verdict: errors, blank frames and dead input fail; warnings never fail', () => {
  const ok = { blank: false }, blank = { blank: true };
  assert.equal(verdict({ start: ok, after: ok, inputDiff: 0.05, title: 'x' }).pass, true);
  assert.match(verdict({ problems: ['pageerror: boom'], start: ok, after: ok, inputDiff: 0.05 }).reasons[0], /1 console\/network error/);
  assert.match(verdict({ start: blank, after: blank, inputDiff: 0.05 }).reasons.join(), /blank/);
  assert.match(verdict({ start: ok, after: blank, inputDiff: 0.5 }).reasons.join(), /went blank/);
  assert.match(verdict({ start: ok, after: ok, inputDiff: 0.0005 }).reasons.join(), /no visible response/);
  assert.equal(verdict({ start: ok, after: ok, inputDiff: 0, inputChecked: false, title: 'x' }).pass, true, '--no-input-check');
  const w = verdict({ start: ok, after: ok, inputDiff: 0.02, idleDiff: 0.015, title: '', overflowX: true, loadMs: 9000 });
  assert.equal(w.pass, true); assert.equal(w.warnings.length, 4, w.warnings.join(' | '));
});

test('a missing favicon is a warning, not a failure', () => {
  assert.ok(isNoise('http 404: http://localhost:1234/favicon.ico'));
  const v = verdict({ problems: ['http 404: http://x/favicon.ico'], start: { blank: false }, after: { blank: false }, inputDiff: 0.1, title: 't' });
  assert.equal(v.pass, true); assert.match(v.warnings[0], /favicon/);
});
