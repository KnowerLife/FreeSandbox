// Phone controls for a browser FPS: move stick, look zone with precision aim, fire button that also aims.
// No DOM: feed it touch points, read move and look. gameskill.dev original, MIT.

export const TOUCH = {
  stickRadius: 60,       // px from the touch-down point to full deflection
  deadzone: 0.15,        // radial, as a fraction of the radius
  curve: 1.6,            // response exponent after the deadzone (fine control near the centre)
  lookDegPerPx: 0.22,    // degrees per pixel at hip
  precision: 0.45,       // extra look scale while aiming (stacks with the FOV sensitivity scale)
  slowPx: 3,             // per-frame finger moves at or below this get the precision scale too
  firstMoveIgnore: 1,    // ignore the first move event of a look touch (avoids the touch-down jump)
};

/** Radial deadzone with rescale: 0 inside the deadzone, then 0..1 with a response curve. */
export function stickVector(dx, dy, cfg = TOUCH) {
  const len = Math.hypot(dx, dy) / cfg.stickRadius;
  if (len <= cfg.deadzone) return { x: 0, y: 0, mag: 0 };
  const m = Math.min(1, (len - cfg.deadzone) / (1 - cfg.deadzone)) ** cfg.curve;
  const n = Math.hypot(dx, dy);
  return { x: (dx / n) * m, y: (dy / n) * m, mag: m };
}

/**
 * Tracks touches by identifier. Left half of the screen: floating move stick. Right half: look.
 * A touch that starts on the fire button fires *and* looks (drag to track a target while shooting).
 */
export function createTouchControls({ width, height, fireButton, cfg = TOUCH }) {
  const s = { width, height, cfg, touches: new Map(), lookDx: 0, lookDy: 0, fire: false };
  const inFire = (x, y) => fireButton && Math.hypot(x - fireButton.x, y - fireButton.y) <= fireButton.r;
  s.start = (id, x, y) => {
    const role = inFire(x, y) ? 'fire' : x < width / 2 ? 'move' : 'look';
    s.touches.set(id, { role, ox: x, oy: y, x, y, moves: 0 });
    if (role === 'fire') s.fire = true;
  };
  s.move = (id, x, y, aiming = 0) => {
    const t = s.touches.get(id); if (!t) return;
    const dx = x - t.x, dy = y - t.y; t.x = x; t.y = y; t.moves++;
    if (t.role === 'move') return;
    if (t.moves <= cfg.firstMoveIgnore && t.role === 'look') return;
    const slow = Math.hypot(dx, dy) <= cfg.slowPx;
    const k = cfg.lookDegPerPx * (aiming ? cfg.precision : 1) * (slow ? 0.6 : 1);
    s.lookDx += dx * k; s.lookDy += -dy * k;    // screen y down = pitch down
  };
  s.end = (id) => { const t = s.touches.get(id); if (t && t.role === 'fire') s.fire = false; s.touches.delete(id); };
  /** Move stick vector (x right, y forward) */
  s.moveVector = () => {
    for (const t of s.touches.values()) if (t.role === 'move') { const v = stickVector(t.x - t.ox, t.y - t.oy, cfg); return { x: v.x, y: -v.y, mag: v.mag }; }
    return { x: 0, y: 0, mag: 0 };
  };
  /** Read and clear the look accumulated since the last call (degrees). */
  s.takeLook = () => { const r = { dx: s.lookDx, dy: s.lookDy }; s.lookDx = 0; s.lookDy = 0; return r; };
  return s;
}
