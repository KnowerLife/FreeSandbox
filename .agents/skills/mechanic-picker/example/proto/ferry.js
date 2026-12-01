// Lantern Ferry: the two picked mechanics as pure rules (no rendering), shared by the page and the tests.
// carry-weight: the boat slows with every lantern on board. closing-window: the harbour gate shuts at `tide`.
// First try: carrying the full load was (almost) always right, so carry weight was not a decision yet.
export const FIRST_TRY = [
  { name: 'Calm evening', piers: [{ dist: 30, stock: 6 }, { dist: 60, stock: 6 }, { dist: 90, stock: 6 }], speed: 10, drag: 0.35, cap: 6, tide: 60 },
  { name: 'Long jetties', piers: [{ dist: 50, stock: 5 }, { dist: 80, stock: 5 }, { dist: 120, stock: 5 }], speed: 10, drag: 0.6, cap: 5, tide: 90 },
  { name: 'Short tide', piers: [{ dist: 20, stock: 8 }, { dist: 45, stock: 4 }, { dist: 70, stock: 4 }], speed: 10, drag: 0.15, cap: 8, tide: 30 },
];

// Tuned after the bot playtest: heavier drag and tighter tides, so the right load changes from level to level.
export const LEVELS = [
  { name: 'Calm evening', piers: [{ dist: 30, stock: 6 }, { dist: 60, stock: 6 }, { dist: 90, stock: 6 }], speed: 10, drag: 1.0, cap: 6, tide: 60 },
  { name: 'Heavy fog', piers: [{ dist: 30, stock: 6 }, { dist: 60, stock: 6 }, { dist: 90, stock: 6 }], speed: 10, drag: 0.8, cap: 6, tide: 50 },
  { name: 'Short tide', piers: [{ dist: 20, stock: 8 }, { dist: 45, stock: 4 }, { dist: 70, stock: 4 }], speed: 10, drag: 0.3, cap: 8, tide: 30 },
];

/** Seconds for one trip: out empty, back with n lanterns. */
export const tripTime = (lv, pier, n) => (lv.piers[pier].dist / lv.speed) * (2 + lv.drag * n);

/** Play a policy; returns { delivered, trips, time }. A trip that would miss the gate is never started. */
export function play(lv, policy) {
  const stock = lv.piers.map((p) => p.stock);
  let time = 0, delivered = 0; const trips = [];
  for (let guard = 0; guard < 100; guard++) {
    const move = policy(lv, stock, time);
    if (!move) break;
    const { pier, n } = move;
    if (n < 1 || n > lv.cap || n > stock[pier]) throw new Error(`illegal move ${pier}/${n}`);
    const t = tripTime(lv, pier, n);
    if (time + t > lv.tide) break;
    time += t; stock[pier] -= n; delivered += n; trips.push({ pier, n, start: time - t, end: time });
  }
  return { delivered, trips, time };
}

/** Always carry `n` (or what is left) from the nearest pier with lanterns. */
export const fixed = (n) => (lv, stock) => {
  const pier = stock.findIndex((s) => s > 0);
  return pier < 0 ? null : { pier, n: Math.min(n, stock[pier], lv.cap) };
};

/** A random player: any pier with lanterns, any load. */
export const random = (rng) => (lv, stock, time) => {
  const options = [];
  stock.forEach((s, pier) => { for (let n = 1; n <= Math.min(s, lv.cap); n++) if (time + tripTime(lv, pier, n) <= lv.tide) options.push({ pier, n }); });
  return options.length ? options[Math.floor(rng() * options.length)] : null;
};

/** Best possible plan by exhaustive search (small levels only). */
export function best(lv) {
  const memo = new Map();
  const go = (stock, time) => {
    const key = stock.join(',') + '@' + time.toFixed(4);
    if (memo.has(key)) return memo.get(key);
    let top = { value: 0, plan: [] };
    stock.forEach((s, pier) => {
      for (let n = 1; n <= Math.min(s, lv.cap); n++) {
        const t = tripTime(lv, pier, n);
        if (time + t > lv.tide) continue;
        const next = stock.slice(); next[pier] -= n;
        const r = go(next, time + t);
        if (n + r.value > top.value) top = { value: n + r.value, plan: [{ pier, n }, ...r.plan] };
      }
    });
    memo.set(key, top);
    return top;
  };
  return go(lv.piers.map((p) => p.stock), 0);
}

/** Replay a fixed plan as a policy. */
export const planned = (plan) => { let i = 0; return () => plan[i++] ?? null; };

/** Small seeded RNG (mulberry32) so tests repeat exactly. */
export function rng(seed) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
