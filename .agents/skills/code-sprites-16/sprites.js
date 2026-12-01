// sprites.js - code-drawn 16-colour sprites (GameSkill code-sprites-16, MIT)

const HEX = /^#[0-9a-fA-F]{6}$/;
const CHAR_INDEX = (() => {
  const m = {};
  for (let i = 0; i < 10; i++) m[String(i)] = i;
  for (let i = 0; i < 6; i++) m['abcdef'[i]] = 10 + i;
  return m;
})();

function charToIndex(ch) {
  if (ch === '.' || ch === ' ') return -1;
  return ch in CHAR_INDEX ? CHAR_INDEX[ch] : undefined;
}

export function validate(data) {
  const errors = [];
  if (!data || typeof data !== 'object') return ['Data must be an object.'];
  const pal = data.palette;
  if (!Array.isArray(pal)) {
    errors.push('palette is missing or not an array; add a palette array of up to 16 "#rrggbb" strings.');
  } else {
    if (pal.length === 0) errors.push('palette is empty; add at least one "#rrggbb" colour.');
    if (pal.length > 16) errors.push(`palette has ${pal.length} entries; use at most 16.`);
    const seen = new Map();
    pal.forEach((c, i) => {
      if (typeof c !== 'string' || !HEX.test(c)) {
        errors.push(`palette[${i}] is not a "#rrggbb" string; fix it to match /^#[0-9a-fA-F]{6}$/.`);
      } else {
        const k = c.toLowerCase();
        if (seen.has(k)) errors.push(`palette[${i}] duplicates palette[${seen.get(k)}] (${c}); use unique colours.`);
        else seen.set(k, i);
      }
    });
  }
  const palLen = Array.isArray(pal) ? pal.length : 0;
  const sprites = data.sprites;
  if (!sprites || typeof sprites !== 'object') {
    errors.push('sprites is missing or not an object; add a sprites map.');
    return errors;
  }
  for (const [name, sp] of Object.entries(sprites)) {
    if (!sp || !Array.isArray(sp.frames) || sp.frames.length === 0) {
      errors.push(`sprite "${name}" has no frames; add at least one frame (array of row strings).`);
      continue;
    }
    if ('fps' in sp && (typeof sp.fps !== 'number' || !(sp.fps > 0))) {
      errors.push(`sprite "${name}" fps is not a positive number; set fps to a number > 0 or remove it.`);
    }
    const f0 = sp.frames[0];
    const w0 = Array.isArray(f0) && f0.length ? f0[0].length : 0;
    const h0 = Array.isArray(f0) ? f0.length : 0;
    sp.frames.forEach((frame, fi) => {
      if (!Array.isArray(frame) || frame.length === 0) {
        errors.push(`sprite "${name}" frame ${fi} is empty; give it at least one row.`);
        return;
      }
      const w = frame[0].length;
      let opaque = false;
      frame.forEach((row, ri) => {
        if (typeof row !== 'string') {
          errors.push(`sprite "${name}" frame ${fi} row ${ri} is not a string; use a string of palette chars.`);
          return;
        }
        if (row.length !== w) {
          errors.push(`sprite "${name}" frame ${fi} row ${ri} is ragged (length ${row.length}, expected ${w}); pad it to equal width.`);
        }
        for (let ci = 0; ci < row.length; ci++) {
          const idx = charToIndex(row[ci]);
          if (idx === undefined) {
            errors.push(`sprite "${name}" frame ${fi} row ${ri} col ${ci} has illegal character "${row[ci]}"; use ".", " ", 0-9 or a-f.`);
          } else if (idx >= 0) {
            opaque = true;
            if (idx >= palLen) {
              errors.push(`sprite "${name}" frame ${fi} row ${ri} col ${ci} uses palette index ${idx} but palette has ${palLen} entries; add the colour or lower the index.`);
            }
          }
        }
      });
      if (!opaque) errors.push(`sprite "${name}" frame ${fi} has no opaque pixel; add at least one non-transparent char.`);
      if (fi > 0 && (w !== w0 || frame.length !== h0)) {
        errors.push(`sprite "${name}" frame ${fi} is ${w}x${frame.length} but frame 0 is ${w0}x${h0}; make all frames the same size.`);
      }
    });
  }
  return errors;
}

export function stats(data) {
  const sprites = data.sprites || {};
  const colors = new Set();
  const size = {};
  let frames = 0;
  for (const [name, sp] of Object.entries(sprites)) {
    const fs = sp.frames || [];
    frames += fs.length;
    if (fs.length) size[name] = [fs[0][0].length, fs[0].length];
    for (const frame of fs) for (const row of frame) for (const ch of row) {
      const i = charToIndex(ch);
      if (i !== undefined && i >= 0) colors.add(i);
    }
  }
  return {
    sprites: Object.keys(sprites).length,
    frames,
    colorsUsed: [...colors].sort((a, b) => a - b),
    size,
  };
}

function frameSize(sp) {
  const f = sp.frames[0];
  return [f[0].length, f.length];
}

function originOf(sp, w, h) {
  return Array.isArray(sp.origin) ? sp.origin : [Math.floor(w / 2), h - 1];
}

export function toRGBA(data, name, frameIndex) {
  const sp = data.sprites[name];
  const frame = sp.frames[frameIndex];
  const h = frame.length, w = frame[0].length;
  const pixels = new Uint8ClampedArray(w * h * 4);
  const pal = data.palette.map((c) => [
    parseInt(c.slice(1, 3), 16),
    parseInt(c.slice(3, 5), 16),
    parseInt(c.slice(5, 7), 16),
  ]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const idx = charToIndex(frame[y][x]);
    if (idx === undefined || idx < 0) continue;
    const [r, g, b] = pal[idx];
    const o = (y * w + x) * 4;
    pixels[o] = r; pixels[o + 1] = g; pixels[o + 2] = b; pixels[o + 3] = 255;
  }
  return { width: w, height: h, pixels };
}

function makeCanvas(doc, w, h) {
  const c = doc.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function paint(doc, data, name, frameIndex, scale, flip) {
  const sp = data.sprites[name];
  const frame = sp.frames[frameIndex];
  const h = frame.length, w = frame[0].length;
  const c = makeCanvas(doc, w * scale, h * scale);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const idx = charToIndex(frame[y][x]);
    if (idx === undefined || idx < 0) continue;
    ctx.fillStyle = data.palette[idx];
    const dx = flip ? (w - 1 - x) : x;
    ctx.fillRect(dx * scale, y * scale, scale, scale);
  }
  return c;
}

export function bake(data, scale = data.scale || 1, doc = globalThis.document) {
  const errs = validate(data);
  if (errs.length) throw new Error(errs.join('\n'));
  if (!Number.isInteger(scale) || scale < 1) throw new Error('scale must be a positive integer.');
  const out = {};
  for (const [name, sp] of Object.entries(data.sprites)) {
    const frames = sp.frames.map((_, i) => paint(doc, data, name, i, scale, false));
    frames.flipped = sp.frames.map((_, i) => paint(doc, data, name, i, scale, true));
    out[name] = frames;
  }
  return out;
}

export function createSpriteSet(data, scale = data.scale || 1) {
  const baked = bake(data, scale);
  const sprites = data.sprites;
  return {
    baked,
    size(name) {
      const [w, h] = frameSize(sprites[name]);
      return [w * scale, h * scale];
    },
    frameAt(name, timeSeconds) {
      const sp = sprites[name];
      const fps = typeof sp.fps === 'number' && sp.fps > 0 ? sp.fps : 6;
      const n = sp.frames.length;
      return ((Math.floor(timeSeconds * fps) % n) + n) % n;
    },
    draw(ctx, name, frameIndex, x, y, { flip = false } = {}) {
      const sp = sprites[name];
      const [w, h] = frameSize(sp);
      const [ox0, oy] = originOf(sp, w, h);
      const ox = flip ? w - 1 - ox0 : ox0;             // a mirrored sprite keeps its origin on the same pixel
      const list = flip ? baked[name].flipped : baked[name];
      const img = list[((frameIndex % list.length) + list.length) % list.length];
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, Math.round(x) - ox * scale, Math.round(y) - oy * scale);
    },
  };
}
