'use strict';
// PixelAmbience: pure-code ambient motion for a low-resolution pixel buffer (rain, ripples, smoke, sparks,
// lamp flicker). No images and no random numbers. Every layer is a pure function of (frame % period), and every
// moving thing completes a whole number of cycles per period, so a loop of `period` frames wraps with no seam.
// gameskill.dev original, MIT. Usage: const amb = PixelAmbience.make({ width: 360, height: 280, period: 48 });
// then each frame: amb.rain(put, f, colour) where put(x, y, colour) writes one pixel (you decide where).
(function (root) {
  const TAU = Math.PI * 2;
  const h1 = (n) => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
  const wrap = (v) => v - Math.floor(v);

  function make({ width, height, period = 48, seed = 1, drops = 70 } = {}) {
    const P = period;
    // integer cycles per period keeps every layer seamless
    const rainDrops = Array.from({ length: drops }, (_, k) => ({
      x: h1(seed + k * 3.1) * (width + 60) - 20,
      phase: h1(seed + k * 7.7),
      cycles: 2 + Math.floor(h1(seed + k * 1.3) * 3),
      len: 3 + Math.floor(h1(seed + k * 5.9) * 3),
    }));
    const at = (f) => ((f % P) + P) % P / P;           // 0..1 position in the loop

    return {
      period: P,
      // slanted streaks falling screen-down and slightly left
      rain(put, f, colour) {
        const t = at(f);
        for (const d of rainDrops) {
          const y = wrap(d.phase + d.cycles * t) * (height + 24) - 12;
          const x = d.x - y * 0.22;
          for (let i = 0; i < d.len; i++) put(Math.round(x + i * 0.22), Math.round(y - i), colour);
        }
      },
      // expanding flattened rings at fixed spots (rain hitting water); spots: [{x, y, offset}]
      ripples(put, f, spots, colour) {
        const t = at(f);
        for (const s of spots) {
          const k = wrap(t * 2 + s.offset);              // two rings per spot per loop
          if (k > 0.75) continue;                         // a rest between rings
          const r = 1 + k * 7, step = Math.max(6, Math.round(r * 2.4)) * 2;
          for (let a = 0; a < step; a++) {
            if (k > 0.45 && a % 2) continue;              // thin out as the ring fades
            const ang = (a / step) * TAU;
            put(Math.round(s.x + Math.cos(ang) * r), Math.round(s.y + Math.sin(ang) * r * 0.5), colour);
          }
        }
      },
      // a lamp brightness between about 0.78 and 1.0, stepped to 4 levels so it reads as pixel art
      flicker(f, salt = 0) {
        const t = at(f);
        const v = 0.9 + 0.06 * Math.sin(TAU * (3 * t + salt)) + 0.04 * Math.sin(TAU * (7 * t + 0.3 + salt));
        return Math.round(v * 16) / 16;
      },
      // puffs rising from (x, y), drifting right with the wind, growing and breaking up
      smoke(put, f, x, y, colour, puffs = 4) {
        const t = at(f);
        for (let p = 0; p < puffs; p++) {
          const k = wrap(t * 2 + p / puffs);
          const cx = x + k * 9 + Math.sin(TAU * (k + p * 0.37)) * 1.5, cy = y - k * 22, r = 1 + k * 3.2;
          for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
            if (dx * dx + dy * dy > r * r) continue;
            if (h1(dx * 31 + dy * 17 + p * 7) < k * 0.8) continue; // more holes as it rises
            put(Math.round(cx + dx), Math.round(cy + dy), colour);
          }
        }
      },
      // short ember arcs that pop up from (x, y) and fall back
      sparks(put, f, x, y, colour, count = 6) {
        const t = at(f);
        for (let s = 0; s < count; s++) {
          const k = wrap(t * 3 + s / count);
          if (k > 0.6) continue;
          const u = k / 0.6, dir = h1(seed + s * 9.1) * 2 - 1;
          put(Math.round(x + dir * 6 * u), Math.round(y - 10 * u + 9 * u * u), colour);
        }
      },
    };
  }
  root.PixelAmbience = { make };
})(typeof window !== 'undefined' ? window : globalThis);
