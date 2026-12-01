// Engine-free scene logic (gameskill.dev original, MIT). Runs in the browser and in Node tests.
// Keep anything you want to unit-test here; main.js only wires it to three.js.

/** Wave set shared by the CPU (buoyancy) and the GPU (water shader). dir is normalised on use. */
export const WAVES = [
  { dir: [1, 0.3], amp: 0.32, len: 14, speed: 1.0 },
  { dir: [-0.4, 1], amp: 0.16, len: 7, speed: 1.5 },
  { dir: [0.7, -0.7], amp: 0.07, len: 3.2, speed: 2.2 },
];

/** Sum-of-sines height. Must match waterVertex in main.js line for line. */
export function waveHeight(x, z, t, waves = WAVES) {
  let h = 0;
  for (const w of waves) {
    const l = Math.hypot(w.dir[0], w.dir[1]) || 1;
    const k = (2 * Math.PI) / w.len;
    h += w.amp * Math.sin(k * ((w.dir[0] / l) * x + (w.dir[1] / l) * z) + w.speed * t);
  }
  return h;
}

/** Surface normal by central difference (good enough for tilting a floating prop). */
export function waveNormal(x, z, t, waves = WAVES, e = 0.05) {
  const dx = (waveHeight(x + e, z, t, waves) - waveHeight(x - e, z, t, waves)) / (2 * e);
  const dz = (waveHeight(x, z + e, t, waves) - waveHeight(x, z - e, t, waves)) / (2 * e);
  const n = [-dx, 1, -dz]; const l = Math.hypot(...n);
  return n.map((v) => v / l);
}

/** Max possible wave height: use it to keep rocks and the island above any crest. */
export const maxWaveHeight = (waves = WAVES) => waves.reduce((s, w) => s + Math.abs(w.amp), 0);

/** Floating prop (buoys, crates): follow the surface with a spring so it lags slightly (reads as mass). */
export function floatStep(body, x, z, t, dt, { draft = 0.15, stiffness = 12, damping = 4 } = {}) {
  const target = waveHeight(x, z, t) - draft;
  const acc = stiffness * (target - body.y) - damping * body.vy;
  body.vy += acc * dt; body.y += body.vy * dt;
  return body;
}

/**
 * Boat state. heading 0 = bow towards +Z; positive heading turns towards +X.
 * pitch > 0 = bow up, roll > 0 = starboard (+X side) down. Units: metres, seconds, radians.
 */
export function createBoat(x = 0, z = 0, heading = 0) {
  return { x, z, heading, speed: 0, y: 0, vy: 0, pitch: 0, vpitch: 0, roll: 0, vroll: 0 };
}

/** Buoyancy probes in boat space [side, fore] (metres): bow, stern, port, starboard. */
export const HULL = { probes: [[0, 1.1], [0, -1.1], [-0.6, 0], [0.6, 0]], draft: 0.25 };

/**
 * Probe buoyancy: sample the wave at each probe, push the hull towards the water line there,
 * and turn the height differences into pitch and roll springs. Cheap (4 wave samples), stable
 * at 20 fps, and the same maths as the GPU shader so the boat sits on the water you see.
 */
export function buoyancyStep(b, t, dt, { hull = HULL, stiffness = 14, damping = 5, tilt = 30, tiltDamp = 7 } = {}) {
  const s = Math.sin(b.heading), c = Math.cos(b.heading);
  let sum = 0, fore = 0, side = 0, nf = 0, ns = 0;
  for (const [px, pz] of hull.probes) {
    const wx = b.x + px * c + pz * s, wz = b.z - px * s + pz * c; // boat -> world
    const h = waveHeight(wx, wz, t); sum += h;
    if (pz) { fore += h * Math.sign(pz); nf++; }
    if (px) { side += h * Math.sign(px); ns++; }
  }
  const target = sum / hull.probes.length - hull.draft;
  b.vy += (stiffness * (target - b.y) - damping * b.vy) * dt; b.y += b.vy * dt;
  // target angles from the height difference across the hull
  const len = 2 * Math.max(...hull.probes.map((p) => Math.abs(p[1]))), beam = 2 * Math.max(...hull.probes.map((p) => Math.abs(p[0])));
  const pitchT = Math.atan2(fore / Math.max(1, nf / 2), len), rollT = Math.atan2(-side / Math.max(1, ns / 2), beam);
  b.vpitch += (tilt * (pitchT - b.pitch) - tiltDamp * b.vpitch) * dt; b.pitch += b.vpitch * dt;
  b.vroll += (tilt * (rollT - b.roll) - tiltDamp * b.vroll) * dt; b.roll += b.vroll * dt;
  return b;
}

/**
 * Throttle and rudder. input: { throttle: -1..1, turn: -1..1 } (keyboard gives -1/0/1).
 * Rudder only bites with way on (turn rate grows with speed); water drag is quadratic.
 */
export function boatStep(b, input, dt, { thrust = 6, reverse = 3, drag = 0.35, turnRate = 1.6, maxSpeed = 9 } = {}) {
  const th = Math.max(-1, Math.min(1, input.throttle || 0)), tu = Math.max(-1, Math.min(1, input.turn || 0));
  b.speed += (th >= 0 ? th * thrust : th * reverse) * dt;
  b.speed -= drag * b.speed * Math.abs(b.speed) * dt + 0.4 * b.speed * dt;
  b.speed = Math.max(-maxSpeed / 3, Math.min(maxSpeed, b.speed));
  const bite = Math.min(1, Math.abs(b.speed) / 2) * Math.sign(b.speed || 1);
  b.heading += tu * turnRate * bite * dt;
  b.roll += -tu * bite * 0.25 * dt; // lean out of the turn a little
  b.x += Math.sin(b.heading) * b.speed * dt; b.z += Math.cos(b.heading) * b.speed * dt;
  return b;
}

/** Signed smallest angle a -> b in (-PI, PI]. */
export const angleTo = (a, b) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d <= -Math.PI) d += 2 * Math.PI; return d; };

/** Autopilot: steer at a target point; ease off when it is off the bow and close (no orbiting). */
export function steerTo(b, tx, tz) {
  const want = Math.atan2(tx - b.x, tz - b.z), d = angleTo(b.heading, want), dist = Math.hypot(tx - b.x, tz - b.z);
  const tight = Math.abs(d) > 0.6 && dist < 8;
  return { turn: Math.max(-1, Math.min(1, d * 2)), throttle: Math.abs(d) > 2 || tight ? 0.25 : 1 };
}

/** Push a circle (centre p, radius r) out of another circle (rock / island). Returns true on contact. */
export function resolveCircle(p, r, c) {
  const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), min = r + c.r;
  if (d >= min) return false;
  const nx = d > 1e-9 ? dx / d : 1, nz = d > 1e-9 ? dz / d : 0;
  p.x = c.x + nx * min; p.z = c.z + nz * min;
  return true;
}

export const spheresOverlap = (a, ra, b, rb) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2 < (ra + rb) ** 2;

/** Keep the boat inside the play area (radius R). */
export function clampToDisc(p, R) {
  const d = Math.hypot(p.x, p.z); if (d <= R) return false;
  p.x *= R / d; p.z *= R / d; return true;
}

/** Seeded RNG so tests (and screenshots) are repeatable. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Fixed-size particle pool (no allocation per frame). Positions live in a Float32Array you can hand to a BufferAttribute. */
export function createParticles(n) {
  return { n, pos: new Float32Array(n * 3), vel: new Float32Array(n * 3), life: new Float32Array(n), cursor: 0 };
}
export function emit(ps, origin, count, rand, { speed = 2.5, up = 3, life = 1.2 } = {}) {
  for (let k = 0; k < count; k++) {
    const i = ps.cursor; ps.cursor = (ps.cursor + 1) % ps.n;
    const a = rand() * Math.PI * 2, s = speed * (0.4 + 0.6 * rand());
    ps.pos.set([origin.x, origin.y, origin.z], i * 3);
    ps.vel.set([Math.cos(a) * s, up * (0.5 + 0.5 * rand()), Math.sin(a) * s], i * 3);
    ps.life[i] = life * (0.6 + 0.4 * rand());
  }
}
/** Returns number of live particles. Dead ones are parked far below the scene so they never draw on screen. */
export function updateParticles(ps, dt, gravity = 9) {
  let alive = 0;
  for (let i = 0; i < ps.n; i++) {
    if (ps.life[i] <= 0) { ps.pos[i * 3 + 1] = -1e4; continue; }
    ps.life[i] -= dt; alive++;
    ps.vel[i * 3 + 1] -= gravity * dt;
    for (let c = 0; c < 3; c++) ps.pos[i * 3 + c] += ps.vel[i * 3 + c] * dt;
  }
  return alive;
}

/** Music: MIDI → Hz, and a seeded pentatonic phrase. */
export const midiToHz = (m) => 440 * 2 ** ((m - 69) / 12);
export const PENTATONIC = [0, 2, 4, 7, 9];
export function phrase(seed = 7, length = 16, root = 62) {
  const r = rng(seed); const out = []; let deg = 0;
  for (let i = 0; i < length; i++) {
    deg = Math.max(-2, Math.min(7, deg + Math.round((r() - 0.5) * 4)));
    const rest = i % 4 === 3 && r() < 0.5;
    const oct = Math.floor(deg / 5), idx = ((deg % 5) + 5) % 5;
    out.push(rest ? null : root + oct * 12 + PENTATONIC[idx]);
  }
  return out;
}
/** Look-ahead scheduler: which steps (index, time) fall in [from, to) seconds for a 16th-note grid. */
export function stepsInWindow(from, to, bpm, length) {
  const stepDur = 60 / bpm / 4; const out = [];
  for (let s = Math.ceil(from / stepDur - 1e-9); s * stepDur < to - 1e-9; s++) out.push({ step: ((s % length) + length) % length, time: s * stepDur });
  return out;
}
