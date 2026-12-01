// Kart drift-boost rules: engine-free (no DOM). gameskill.dev original, MIT.
// Top-down arcade kart: x, y in metres, heading in radians, speed in m/s. Input is
//   { throttle: 0..1, brake: 0..1, steer: -1..1 (right = +1), drift: bool (held), boost: bool (pressed this step) }

export const CONFIG = {
  step: 1 / 120,
  accel: 14, brakeDecel: 26, drag: 0.35, maxSpeed: 22,
  steerRate: 2.4,              // rad/s at full steer and normal grip
  grip: 9, driftGrip: 2.2,     // how fast sideways speed settles (higher = less slide)
  driftSlide: 0.15,            // sideways speed in a drift, as a share of forward speed
  minDriftSpeed: 9,
  driftSteerBase: 0.55, driftSteerRange: 0.45,  // drift turn = dir * (base + range * steer * dir)
  chargeTiers: [0.7, 1.5, 2.4],                 // seconds of drift for tier 1 / 2 / 3
  tightBonus: 0.6,             // extra charge rate when steering into the drift
  exitWindow: 0.85,            // after releasing a charged drift, press boost within this time
  boostTime: [0.55, 0.9, 1.3], // per tier
  cutBonus: 0.3, cutSteer: 0.5,// counter-steer at release adds this
  airWindow: 0.9, airBoost: 0.5,
  landWindow: 0.65, landBoost: 0.7,
  comboWindow: 2,
  boostSpeed: 29, boostAccel: 30,
  gravity: 22, rampLaunch: 7.5,
  hopVz: 3.2,                  // a drift hop: small jump that never counts as a ramp
  wallScrub: 0.55,             // speed kept after hitting a wall
};

export function createKart(x = 0, y = 0, heading = 0, c = CONFIG) {
  return {
    c, x, y, heading, speed: 0, vlat: 0, z: 0, vz: 0, airborne: false, fromRamp: false,
    drift: null,                // { dir: -1|1, time, charge }
    windows: { exit: null, air: null, land: null }, // { until, ... }
    boost: 0, lastBoostAt: -99, combo: 0, t: 0, acc: 0,
    events: [],                 // { t, type, ... } for HUD / audio / tests
  };
}

export const tierFor = (charge, c = CONFIG) => c.chargeTiers.filter((s) => charge >= s).length;

function emit(k, type, data = {}) { k.events.push({ t: +k.t.toFixed(4), type, ...data }); if (k.events.length > 200) k.events.shift(); }

/** Start a boost. Duration is max(remaining, new): chaining never stacks into unlimited speed. */
function fire(k, seconds, kind, extra = {}) {
  const c = k.c;
  k.combo = k.t - k.lastBoostAt <= c.comboWindow ? k.combo + 1 : 1;
  k.lastBoostAt = k.t;
  k.boost = Math.max(k.boost, seconds);
  emit(k, 'boost', { kind, seconds, combo: k.combo, ...extra });
}

/** Wall contact: scrub speed, cancel every pending opportunity and the current charge. */
export function hitWall(k) {
  k.speed *= k.c.wallScrub; k.vlat = 0;
  const had = Object.values(k.windows).some(Boolean) || !!k.drift;
  k.windows = { exit: null, air: null, land: null }; k.drift = null;
  emit(k, 'wall', { cancelled: had });
}

/** Called by the track when the kart crosses a ramp lip. */
export function launch(k) {
  if (k.airborne) return;
  k.airborne = true; k.fromRamp = true; k.vz = k.c.rampLaunch;
  k.windows.air = { until: k.t + k.c.airWindow };
  emit(k, 'launch');
}

function stepOnce(k, input) {
  const c = k.c, dt = c.step;
  k.t += dt;
  // expire windows
  for (const w of Object.keys(k.windows)) if (k.windows[w] && k.t > k.windows[w].until) { k.windows[w] = null; emit(k, 'missed', { window: w }); }

  // boost button: the earliest open window wins (exit > air > land), one press = one boost
  if (input.boost) {
    const { exit, air, land } = k.windows;
    if (exit) { fire(k, exit.seconds, exit.cut ? 'cut' : 'exit', { tier: exit.tier }); k.windows.exit = null; }
    else if (air && k.airborne) { fire(k, c.airBoost, 'air'); k.windows.air = null; }
    else if (land) { fire(k, c.landBoost, 'land'); k.windows.land = null; }
  }

  // drift start / hold / release
  const steer = Math.max(-1, Math.min(1, input.steer || 0));
  if (input.drift && !k.drift && !k.airborne && k.speed >= c.minDriftSpeed && Math.abs(steer) > 0.2) {
    k.drift = { dir: Math.sign(steer), time: 0, charge: 0 };
    if (!k.airborne) { k.airborne = true; k.fromRamp = false; k.vz = c.hopVz; }   // the hop
    emit(k, 'driftStart', { dir: k.drift.dir });
  }
  if (k.drift && (!input.drift || k.speed < c.minDriftSpeed * 0.6)) {
    const tier = tierFor(k.drift.charge, c);
    const cut = Math.sign(steer) === -k.drift.dir && Math.abs(steer) >= c.cutSteer;
    if (tier > 0) k.windows.exit = { until: k.t + c.exitWindow, tier, cut, seconds: c.boostTime[tier - 1] + (cut ? c.cutBonus : 0) };
    emit(k, 'driftEnd', { tier, cut });
    k.drift = null;
  }
  if (k.drift) {
    const into = Math.max(0, steer * k.drift.dir);
    k.drift.time += dt; k.drift.charge += dt * (1 + c.tightBonus * into);
  }

  // longitudinal
  const boosting = k.boost > 0;
  const cap = boosting ? c.boostSpeed : c.maxSpeed;
  let a = (input.throttle || 0) * (boosting ? c.boostAccel : c.accel) - (input.brake || 0) * c.brakeDecel - c.drag * k.speed;
  if (boosting) a = Math.max(a, c.boostAccel * 0.5);
  if (k.airborne) a *= 0.2;
  k.speed = Math.max(0, Math.min(cap, k.speed + a * dt));
  if (!boosting && k.speed > c.maxSpeed) k.speed = Math.max(c.maxSpeed, k.speed - 12 * dt);
  k.boost = Math.max(0, k.boost - dt);

  // steering and lateral slide
  const speedFactor = Math.min(1, k.speed / 6);
  const turn = k.drift ? k.drift.dir * (c.driftSteerBase + c.driftSteerRange * steer * k.drift.dir) : steer;
  if (!k.airborne || k.drift) k.heading += turn * c.steerRate * speedFactor * dt;
  // lateral slide: in a drift the kart settles at a sideways speed (the tail swings out), else grip kills it
  const slideTarget = k.drift ? -k.drift.dir * k.speed * c.driftSlide : 0;
  k.vlat += (slideTarget - k.vlat) * Math.min(1, (k.drift ? c.driftGrip : c.grip) * dt);
  const fx = Math.cos(k.heading), fy = Math.sin(k.heading);
  k.x += (fx * k.speed - fy * k.vlat) * dt;
  k.y += (fy * k.speed + fx * k.vlat) * dt;

  // vertical
  if (k.airborne) {
    k.vz -= c.gravity * dt; k.z += k.vz * dt;
    if (k.z <= 0) {
      k.z = 0; k.vz = 0; k.airborne = false;
      if (k.fromRamp) { k.windows.land = { until: k.t + c.landWindow }; emit(k, 'land'); }
      k.windows.air = null; k.fromRamp = false;
    }
  }
}

/** Advance real time on a fixed step; `input.boost` is consumed by the first step only. */
export function update(k, dt, input = {}) {
  k.acc += Math.min(dt, 0.05);
  let first = true;
  while (k.acc >= k.c.step) {
    stepOnce(k, first ? input : { ...input, boost: false });
    first = false; k.acc -= k.c.step;
  }
  return k;
}

// ---------- track (stadium oval) ----------
export function stadium({ straight = 70, radius = 28, width = 12, ramps = [0.12, 0.55, 0.62] } = {}) {
  const pts = [];
  const seg = (x0, y0, x1, y1, n) => { for (let i = 0; i < n; i++) pts.push([x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]); };
  const arc = (cx, cy, a0, n) => { for (let i = 0; i < n; i++) { const a = a0 + Math.PI * i / n; pts.push([cx + radius * Math.cos(a), cy + radius * Math.sin(a)]); } };
  const h = straight / 2;
  seg(-h, -radius, h, -radius, 24); arc(h, 0, -Math.PI / 2, 30); seg(h, radius, -h, radius, 24); arc(-h, 0, Math.PI / 2, 30);
  const lens = [0]; for (let i = 1; i <= pts.length; i++) { const a = pts[i - 1], b = pts[i % pts.length]; lens.push(lens[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  return { pts, lens, length: lens[pts.length], width, ramps: ramps.map((f) => f * lens[pts.length]) };
}

/** Nearest centre-line point: { s (distance along), d (signed lateral), tx, ty (tangent) } */
export function project(track, x, y) {
  let best = { dist: Infinity };
  const { pts, lens } = track;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], vx = b[0] - a[0], vy = b[1] - a[1], L2 = vx * vx + vy * vy;
    const u = Math.max(0, Math.min(1, ((x - a[0]) * vx + (y - a[1]) * vy) / L2));
    const px = a[0] + vx * u, py = a[1] + vy * u, dist = Math.hypot(x - px, y - py);
    if (dist < best.dist) { const L = Math.sqrt(L2); best = { dist, s: lens[i] + u * L, tx: vx / L, ty: vy / L, px, py, d: ((x - px) * -vy + (y - py) * vx) / L }; }
  }
  return best;
}

export function pointAt(track, s) {
  s = ((s % track.length) + track.length) % track.length;
  const { pts, lens } = track; let i = 0; while (lens[i + 1] < s) i++;
  const a = pts[i], b = pts[(i + 1) % pts.length], u = (s - lens[i]) / (lens[i + 1] - lens[i]);
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
}

/** Track rules each step: walls, ramps, lap counting. Mutates the kart; returns the projection. */
export function trackStep(track, k, state) {
  const p = project(track, k.x, k.y), half = track.width / 2;
  if (Math.abs(p.dist) > half && !k.airborne) {
    const nx = (k.x - p.px) / p.dist, ny = (k.y - p.py) / p.dist;
    k.x = p.px + nx * (half - 0.05); k.y = p.py + ny * (half - 0.05);
    hitWall(k);
  }
  if (state) {
    for (const r of track.ramps) {
      const before = state.lastS, after = p.s;
      const crossed = before !== undefined && ((before < r && after >= r) || (before > track.length - 5 && after < 5 && r < 0.001));
      if (crossed && k.speed > 8) launch(k);
    }
    if (state.lastS !== undefined && state.lastS > track.length * 0.9 && p.s < track.length * 0.1) state.laps = (state.laps || 0) + 1;
    state.lastS = p.s;
  }
  return p;
}

/** Reference driver (demo + tests): pure pursuit, drifts through the bends, takes every window. */
export function autopilot(track, k, state) {
  const p = project(track, k.x, k.y);
  const look = 6 + k.speed * 0.45;
  const [tx, ty] = pointAt(track, p.s + look);
  let want = Math.atan2(ty - k.y, tx - k.x) - k.heading;
  while (want > Math.PI) want -= 2 * Math.PI; while (want < -Math.PI) want += 2 * Math.PI;
  let steer = Math.max(-1, Math.min(1, want * 2.2));
  // how much the track turns between 2 m and `ahead` m in front of the kart
  const bendAhead = (ahead) => {
    const [ax, ay] = pointAt(track, p.s + 2), [bx, by] = pointAt(track, p.s + 3);
    const [cx2, cy2] = pointAt(track, p.s + ahead), [dx, dy] = pointAt(track, p.s + ahead + 1);
    let b = Math.atan2(dy - cy2, dx - cx2) - Math.atan2(by - ay, bx - ax);
    while (b > Math.PI) b -= 2 * Math.PI; while (b < -Math.PI) b += 2 * Math.PI;
    return b;
  };
  const far = bendAhead(20), near = bendAhead(9);
  // start a drift when a bend is coming and we already steer into it; hold it only while the bend lasts
  const drift = k.drift ? Math.abs(near) > 0.2 : Math.abs(far) > 0.35 && steer * Math.sign(far) > 0.2;
  // countersteer on the release frame for a CUT boost
  if (k.drift && !drift) steer = -k.drift.dir * 0.8;
  const w = k.windows;
  const boost = !!(w.exit || (w.air && k.t - (w.air.until - k.c.airWindow) > 0.15) || w.land);
  state.lastWant = want;
  return { throttle: 1, steer, drift, boost };
}
