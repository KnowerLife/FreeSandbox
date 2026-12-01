// First-person weapon feel: recoil pattern + recovery, ADS blend, spread bloom, sway and bob, muzzle flash.
// Engine-free (numbers in, numbers out). gameskill.dev original, MIT. Angles in degrees, time in seconds.

export const CONFIG = {
  fireRate: 10,                     // shots per second while the trigger is held
  magazine: 30,
  // Per-shot view kick [pitch up, yaw right], in degrees. Learnable: climbs, then drifts right, then left.
  pattern: [
    [0.9, 0.0], [0.9, 0.05], [0.85, 0.1], [0.8, 0.1], [0.75, 0.15], [0.7, 0.2], [0.6, 0.25], [0.5, 0.3],
    [0.45, 0.25], [0.4, 0.1], [0.35, -0.1], [0.35, -0.25], [0.3, -0.35], [0.3, -0.35], [0.3, -0.25], [0.3, -0.1],
  ],
  patternTail: [0.28, 0.0],         // after the table: small climb, random yaw ± patternJitter
  patternJitter: 0.12,
  recoveryDelay: 0.12,              // recovery starts this long after the last shot; keep it > 1/fireRate
  recoveryRate: 9,                  // 1/s, exponential return of unrecovered recoil
  adsTime: 0.18,                    // seconds from hip to fully aimed
  hipFov: 75, adsFov: 50,           // vertical FOV, degrees
  adsRecoil: 0.65,                  // recoil scale when fully aimed
  spread: { hip: 2.2, ads: 0.25, perShot: 0.35, max: 5.5, decay: 7, move: 1.6, air: 2, adsPenalty: 0.8 }, // degrees (cone half-angle)
  bob: { hip: 1, ads: 0.15, stride: 1.9 },   // stride length in metres per bob cycle (two steps)
  sway: { stiffness: 120, damping: 14, perDegree: 0.004, max: 0.06 },         // viewmodel lag spring, metres
  kickBack: 0.06, kickReturn: 18,   // viewmodel z kick per shot (metres) and its return rate (1/s)
  flashTime: 0.045,
};

const ease = (t) => t * t * (3 - 2 * t);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Small deterministic RNG so tests and replays match. */
export function rng(seed = 1) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function createWeapon(seed = 7, cfg = CONFIG) {
  return {
    cfg, random: rng(seed), ammo: cfg.magazine, cooldown: 0, shotIndex: 0, sinceShot: 99,
    ads: 0,                          // 0 hip .. 1 aimed (linear time; use adsBlend() for the eased value)
    bloom: 0,                        // extra spread from firing
    debt: { pitch: 0, yaw: 0 },      // recoil kick that recovery will still return
    bobPhase: 0, sway: { x: 0, y: 0, vx: 0, vy: 0 }, kick: 0, flash: 0, shots: 0,
  };
}

/** Eased ADS amount 0..1. */
export const adsBlend = (w) => ease(w.ads);

/** Vertical FOV for the current ADS amount. */
export const fovFor = (w) => w.cfg.hipFov + (w.cfg.adsFov - w.cfg.hipFov) * adsBlend(w);

/**
 * Look sensitivity multiplier so the same mouse movement moves the same distance *on screen* when zoomed.
 * tan-ratio of the half-FOVs (a plain fov ratio feels too fast at high zoom).
 */
export function sensitivityScale(w) {
  const r = (d) => Math.tan((d * Math.PI) / 360);
  return r(fovFor(w)) / r(w.cfg.hipFov);
}

/** Current spread cone half-angle in degrees. */
export function spreadFor(w, { moveSpeed = 0, grounded = true } = {}) {
  const s = w.cfg.spread, a = adsBlend(w);
  // bloom and movement penalties shrink while aiming, or a long aimed burst sprays like hip fire
  let v = s.hip + (s.ads - s.hip) * a + (w.bloom + s.move * clamp(moveSpeed / 5, 0, 1)) * (1 - s.adsPenalty * a);
  if (!grounded) v *= s.air;
  return Math.min(v, s.max * (grounded ? 1 : s.air));
}

/** Pattern kick for shot n (0-based), before ADS scaling. */
export function patternKick(w, n) {
  const c = w.cfg;
  if (n < c.pattern.length) return c.pattern[n];
  return [c.patternTail[0], c.patternTail[1] + (w.random() * 2 - 1) * c.patternJitter];
}

/**
 * Advance one step. Apply the player's own look to the camera first, then call this.
 * input: { trigger, ads, moveSpeed, grounded, lookDx, lookDy } with lookDx/lookDy = the player's look this
 * step in degrees (positive pitch = up). Returns { shots, viewDelta }: add viewDelta (pitch, yaw) to the
 * camera; each shot's pitch/yaw is relative to the camera as it was when you called update.
 */
export function update(w, dt, input = {}) {
  const c = w.cfg, out = { shots: [], viewDelta: { pitch: 0, yaw: 0 } };
  const d = out.viewDelta;
  w.ads = clamp(w.ads + (input.ads ? dt : -dt) / c.adsTime, 0, 1);
  w.cooldown -= dt; w.sinceShot += dt; w.flash = Math.max(0, w.flash - dt);

  // 1. Player compensation pays the debt first. Pulling down against a climb must not be repeated by
  //    recovery later (the classic "recovery drags my aim under the target" bug).
  for (const [k, look] of [['pitch', input.lookDy || 0], ['yaw', input.lookDx || 0]]) {
    const owed = w.debt[k];
    if (owed !== 0 && Math.sign(look) === -Math.sign(owed)) w.debt[k] -= Math.min(Math.abs(look), Math.abs(owed)) * Math.sign(owed);
  }

  // 2. Fire while held, at most fireRate, catching up if dt is long (30 and 144 fps fire the same shots).
  if (!input.trigger && w.sinceShot > 0.25) w.shotIndex = 0;
  while (input.trigger && w.cooldown <= 0 && w.ammo > 0) {
    // the bullet leaves along the current aim (before this shot's kick) plus a random point in the cone
    const cone = spreadFor(w, input), r = Math.sqrt(w.random()) * cone, t = w.random() * Math.PI * 2;
    out.shots.push({ index: w.shotIndex, pitch: d.pitch + r * Math.sin(t), yaw: d.yaw + r * Math.cos(t), cone });
    const [p, y] = patternKick(w, w.shotIndex), k = 1 + (c.adsRecoil - 1) * adsBlend(w);
    w.debt.pitch += p * k; w.debt.yaw += y * k; d.pitch += p * k; d.yaw += y * k;
    w.bloom = Math.min(c.spread.max, w.bloom + c.spread.perShot);
    w.shotIndex++; w.ammo--; w.shots++; w.cooldown += 1 / c.fireRate; w.sinceShot = 0;
    w.kick = Math.min(c.kickBack * 3, w.kick + c.kickBack); w.flash = c.flashTime;
  }
  if (w.cooldown < 0) w.cooldown = 0;

  // 3. Recovery after a short delay returns the unpaid debt, exponentially.
  if (w.sinceShot >= c.recoveryDelay) {
    const f = 1 - Math.exp(-c.recoveryRate * dt);
    for (const k of ['pitch', 'yaw']) { const back = w.debt[k] * f; w.debt[k] -= back; d[k] -= back; }
    w.bloom = Math.max(0, w.bloom - c.spread.decay * dt);
  }

  // 4. Viewmodel: kick return, bob from distance walked, sway spring lagging behind the look rate.
  w.kick *= Math.exp(-c.kickReturn * dt);
  w.bobPhase += ((input.moveSpeed || 0) * dt / c.bob.stride) * Math.PI * 2;
  const sw = c.sway, rate = (v) => clamp(-(v || 0) / Math.max(dt, 1e-3) * sw.perDegree * 0.016, -sw.max, sw.max);
  const tx = rate(input.lookDx), ty = rate(input.lookDy);
  w.sway.vx += ((tx - w.sway.x) * sw.stiffness - w.sway.vx * sw.damping) * dt; w.sway.x += w.sway.vx * dt;
  w.sway.vy += ((ty - w.sway.y) * sw.stiffness - w.sway.vy * sw.damping) * dt; w.sway.y += w.sway.vy * dt;
  return out;
}

/** Viewmodel offset (metres) for rendering: bob, sway and kick, all damped while aiming. */
export function viewmodelOffset(w, grounded = true) {
  const a = adsBlend(w), amp = (w.cfg.bob.hip + (w.cfg.bob.ads - w.cfg.bob.hip) * a) * (grounded ? 1 : 0);
  const keep = 1 - 0.8 * a;
  return {
    x: Math.sin(w.bobPhase) * 0.012 * amp + w.sway.x * keep,
    y: -Math.abs(Math.cos(w.bobPhase)) * 0.01 * amp + w.sway.y * keep,
    z: w.kick,
    roll: Math.sin(w.bobPhase) * 0.8 * amp,      // degrees
  };
}

export function reload(w) { w.ammo = w.cfg.magazine; w.shotIndex = 0; }
