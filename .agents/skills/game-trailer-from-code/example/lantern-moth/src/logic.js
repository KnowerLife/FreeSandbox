// One-button flight: engine-free rules (no DOM). gameskill.dev original, MIT.
// Units: pixels and seconds. The world scrolls left at CONFIG.speed; the flyer stays at x = CONFIG.flyerX.

export const CONFIG = {
  width: 960, height: 540,
  gravity: 1700,        // px/s^2 pulling down
  flapVelocity: -500,   // a flap SETS vertical speed (does not add): every tap feels the same
  maxFall: 640,         // terminal fall speed
  speed: 170,           // scroll speed px/s
  flyerX: 240,
  radius: 14,           // drawn size
  hitScale: 0.75,       // forgiving hitbox: collide with 75% of the drawn radius
  gateWidth: 64,
  spacing: 270,         // horizontal distance between gates
  gapStart: 170,        // gap height at score 0
  gapMin: 128,          // gap height after the ramp
  rampScore: 40,        // score at which the gap reaches gapMin
  margin: 70,           // keep gap centres this far from floor/ceiling
  fairness: 0.55,       // next gap centre may move at most this share of the reachable band
  bufferTime: 0.08,     // a tap this early before the run starts / during a step is not lost
  step: 1 / 120,        // fixed simulation step
};

/** Seeded RNG (mulberry32): same seed, same course. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const gapAt = (score, c = CONFIG) =>
  c.gapStart - (c.gapStart - c.gapMin) * Math.min(1, score / c.rampScore);

/**
 * How far the flyer can climb and drop while it crosses one spacing.
 * Simulated with the real step so the number matches the game exactly.
 */
export function reachableBand(c = CONFIG) {
  const t = c.spacing / c.speed;
  let y = 0, vy = 0, minY = 0;
  // climb: flap every time the flyer starts to fall
  for (let s = 0; s < t; s += c.step) {
    if (vy >= 0) vy = c.flapVelocity;
    vy = Math.min(c.maxFall, vy + c.gravity * c.step); y += vy * c.step; minY = Math.min(minY, y);
  }
  let y2 = 0, v2 = 0;
  for (let s = 0; s < t; s += c.step) { v2 = Math.min(c.maxFall, v2 + c.gravity * c.step); y2 += v2 * c.step; }
  return { rise: -minY, drop: y2 };
}

/** Next gap centre: random, but never further than the fair share of the reachable band. */
export function nextGapY(prevY, gap, rand, c = CONFIG, band = reachableBand(c)) {
  const up = band.rise * c.fairness, down = band.drop * c.fairness;
  const lo = Math.max(c.margin + gap / 2, prevY - up);
  const hi = Math.min(c.height - c.margin - gap / 2, prevY + down);
  return lo + (hi - lo) * rand();
}

export function createGame(seed = 1, c = CONFIG) {
  const g = {
    c, rand: rng(seed), band: reachableBand(c),
    state: 'ready',           // ready -> flying -> dead
    y: c.height / 2, vy: 0, t: 0, score: 0, flaps: 0,
    gates: [], buffered: -1, acc: 0, lastGateY: c.height / 2,
  };
  for (let i = 0; i < 4; i++) spawnGate(g, c.width + 120 + i * c.spacing);
  return g;
}

function spawnGate(g, x) {
  const gap = gapAt(g.score + g.gates.filter((q) => !q.passed).length, g.c);
  const y = nextGapY(g.lastGateY, gap, g.rand, g.c, g.band);
  g.lastGateY = y;
  g.gates.push({ x, y, gap, passed: false });
}

/** Player input. Starts the run from 'ready'; ignored when dead (call restart). */
export function flap(g) {
  if (g.state === 'dead') return false;
  g.buffered = g.c.bufferTime;
  if (g.state === 'ready') g.state = 'flying';
  return true;
}

/** Circle (forgiving radius) against the two rectangles of a gate. */
export function hitsGate(y, gate, c = CONFIG) {
  const r = c.radius * c.hitScale;
  const left = gate.x, right = gate.x + c.gateWidth;
  const cx = Math.max(left, Math.min(c.flyerX, right));
  const top = gate.y - gate.gap / 2, bottom = gate.y + gate.gap / 2;
  for (const [y0, y1] of [[-1e9, top], [bottom, 1e9]]) {
    const cy = Math.max(y0, Math.min(y, y1));
    if ((c.flyerX - cx) ** 2 + (y - cy) ** 2 < r * r) return true;
  }
  return false;
}

function stepOnce(g) {
  const c = g.c, dt = c.step;
  if (g.buffered >= 0) { g.vy = c.flapVelocity; g.flaps++; g.buffered = -1; }
  if (g.state === 'ready') { g.t += dt; g.y = c.height / 2 + Math.sin(g.t * 4) * 6; return; } // idle hover
  g.vy = Math.min(c.maxFall, g.vy + c.gravity * dt);
  g.y += g.vy * dt;
  if (g.y < c.radius) { g.y = c.radius; g.vy = 0; }       // ceiling: bump, no death
  for (const gate of g.gates) {
    gate.x -= c.speed * dt;
    if (!gate.passed && gate.x + c.gateWidth < c.flyerX - c.radius * c.hitScale) { gate.passed = true; g.score++; }
    if (hitsGate(g.y, gate, c)) { g.state = 'dead'; }
  }
  if (g.y > c.height - c.radius * c.hitScale) { g.y = c.height - c.radius * c.hitScale; g.state = 'dead'; }
  if (g.gates[0].x < -c.gateWidth - 10) { g.gates.shift(); spawnGate(g, g.gates[g.gates.length - 1].x + c.spacing); }
}

/** Advance real time with a fixed step (frame-rate independent). dt is clamped to 50 ms. */
export function update(g, dt) {
  g.acc += Math.min(dt, 0.05);
  while (g.acc >= g.c.step && g.state !== 'dead') { stepOnce(g); g.acc -= g.c.step; }
  return g;
}

export function restart(g, seed) { return Object.assign(g, createGame(seed ?? Math.floor(g.rand() * 1e9), g.c)); }

/**
 * Reference autopilot (tests + demo). It plays like a careful human: let the flyer fall and
 * flap only when it is about to drop below the bottom of the next gap. One flap rises about
 * flapVelocity^2 / (2 * gravity) px, which must fit inside the smallest gap.
 */
export function autopilot(g) {
  const c = g.c;
  if (g.state === 'ready') { flap(g); return; }
  const next = g.gates.find((q) => q.x + c.gateWidth > c.flyerX - c.radius);
  if (!next) return;
  const floor = next.y + next.gap / 2 - c.radius * c.hitScale - 10;
  const look = 0.03, predicted = g.y + g.vy * look + 0.5 * c.gravity * look * look;
  if (predicted > floor && g.vy > -100) flap(g);
}

/** Height of one flap's climb: must be smaller than gapMin minus the hitbox, or the course is unfair. */
export const flapRise = (c = CONFIG) => (c.flapVelocity * c.flapVelocity) / (2 * c.gravity);
