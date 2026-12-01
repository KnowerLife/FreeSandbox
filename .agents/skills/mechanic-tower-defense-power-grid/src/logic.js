// Tower defense with a power grid, a movable light beam and night vision rules.
// Engine-free (no DOM). gameskill.dev original, MIT. Units: grid cells and seconds.

export const TYPES = {
  source: { link: 3.5, capacity: 10, lamp: 2.2 },
  relay:  { link: 3.0, lamp: 1.5, cost: 30 },
  gun:    { draw: 2, range: 3.2, damage: 9,  rate: 3,   cost: 50 },
  mortar: { draw: 3, range: 4.5, damage: 30, rate: 0.6, cost: 80, splash: 1.1 },
  frost:  { draw: 2, range: 2.6, damage: 3,  rate: 2,   cost: 60, slow: 0.4 },
};

export const RULES = {
  beam: { radius: 1.6, speed: 6, damageMul: 1.25, slow: 0.15 },
  night: { sight: 0.7 },       // at night towers see only 70% of their range unless the enemy is lit
  sellRefund: 0.7,
};

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function createGrid() { return { nodes: [], nextId: 1, capacity: TYPES.source.capacity }; }

export function addNode(g, type, x, y, extra = {}) {
  if (!TYPES[type]) throw new Error(`unknown type ${type}`);
  if (type === 'source' && g.nodes.some((n) => n.type === 'source')) throw new Error('one source only');
  if (g.nodes.some((n) => n.x === x && n.y === y)) throw new Error('cell taken');
  const n = { id: g.nextId++, type, x, y, priority: 0, powered: false, connected: false, hops: Infinity, ...extra };
  g.nodes.push(n);
  return { node: n, ...recompute(g) };
}

export function removeNode(g, id) {
  const i = g.nodes.findIndex((n) => n.id === id);
  if (i < 0 || g.nodes[i].type === 'source') return null;
  const [n] = g.nodes.splice(i, 1);
  return { node: n, refund: Math.floor((TYPES[n.type].cost || 0) * RULES.sellRefund), ...recompute(g) };
}

/** Linkable: the distance is within the link range of the transmitting node (source or relay). */
export const canLink = (from, to) => from.type !== 'gun' && from.type !== 'mortar' && from.type !== 'frost' && dist(from, to) <= TYPES[from.type].link + 1e-9;

/**
 * BFS from the source through relays (towers receive, they never pass power on), then hand out
 * capacity: higher `priority` first, then build order (older first), then fewer hops.
 * Build order before distance keeps the grid stable: a new tower can never brown out an old one.
 * Returns which towers lost or gained power, so the game can show a brownout.
 */
export function recompute(g) {
  const before = new Map(g.nodes.map((n) => [n.id, n.powered]));
  for (const n of g.nodes) { n.connected = false; n.hops = Infinity; n.powered = false; n.links = []; }
  const src = g.nodes.find((n) => n.type === 'source');
  if (src) {
    src.connected = true; src.hops = 0; src.powered = true;
    const queue = [src];
    while (queue.length) {
      const a = queue.shift();
      for (const b of g.nodes) {
        if (b.connected || !canLink(a, b)) continue;
        b.connected = true; b.hops = a.hops + 1; a.links.push(b.id);
        if (b.type === 'relay') { b.powered = true; queue.push(b); }
      }
    }
  }
  let left = g.capacity;
  const towers = g.nodes.filter((n) => TYPES[n.type].draw && n.connected)
    .sort((a, b) => b.priority - a.priority || a.id - b.id || a.hops - b.hops);
  for (const t of towers) if (TYPES[t.type].draw <= left) { t.powered = true; left -= TYPES[t.type].draw; }
  const lost = g.nodes.filter((n) => before.get(n.id) && !n.powered && TYPES[n.type].draw).map((n) => n.id);
  const gained = g.nodes.filter((n) => before.has(n.id) && !before.get(n.id) && n.powered && TYPES[n.type].draw).map((n) => n.id);
  g.spare = left;
  return { lost, gained, spare: left, used: g.capacity - left };
}

// ---------- light ----------
export function createBeam(x, y) { return { x, y, tx: x, ty: y }; }
export function aimBeam(beam, x, y) { beam.tx = x; beam.ty = y; }
export function moveBeam(beam, dt) {
  const d = Math.hypot(beam.tx - beam.x, beam.ty - beam.y), step = RULES.beam.speed * dt;
  if (d <= step) { beam.x = beam.tx; beam.y = beam.ty; } else { beam.x += (beam.tx - beam.x) * step / d; beam.y += (beam.ty - beam.y) * step / d; }
}
export const inBeam = (beam, p) => !!beam && dist(beam, p) <= RULES.beam.radius;

/** Is the enemy lit? Beam spot, the source lamp, or the lamp of a powered relay. */
export function isLit(g, beam, e) {
  if (inBeam(beam, e)) return true;
  return g.nodes.some((n) => (n.type === 'source' || (n.type === 'relay' && n.powered)) && dist(n, e) <= TYPES[n.type].lamp);
}

/** Can this tower shoot this enemy right now? */
export function canSee(g, beam, tower, e, night) {
  const r = TYPES[tower.type].range, d = dist(tower, e);
  if (d > r) return false;
  if (!night) return true;
  return d <= r * RULES.night.sight || isLit(g, beam, e);
}

// ---------- path, enemies, combat ----------
export function makePath(points) {
  const segs = []; let total = 0;
  for (let i = 1; i < points.length; i++) { const [ax, ay] = points[i - 1], [bx, by] = points[i]; const len = Math.hypot(bx - ax, by - ay); segs.push({ ax, ay, bx, by, len, start: total }); total += len; }
  return { points, segs, length: total };
}
export function pathPos(path, s) {
  const seg = path.segs.find((q) => s <= q.start + q.len) || path.segs[path.segs.length - 1];
  const u = Math.min(1, Math.max(0, (s - seg.start) / seg.len));
  return { x: seg.ax + (seg.bx - seg.ax) * u, y: seg.ay + (seg.by - seg.ay) * u };
}

export function createBattle(g, path, { night = false, lives = 10 } = {}) {
  return { g, path, night, lives, enemies: [], beam: null, t: 0, cooldown: new Map(), kills: 0, shots: 0, nextEnemy: 1 };
}

export function spawn(b, hp = 40, speed = 1.2) {
  const e = { id: b.nextEnemy++, s: 0, hp, maxHp: hp, speed, slowUntil: 0, ...pathPos(b.path, 0) };
  b.enemies.push(e); return e;
}

/** Tower target choice: furthest along the path ("first"), visible only. */
function pickTarget(b, tower) {
  let best = null;
  for (const e of b.enemies) if (canSee(b.g, b.beam, tower, e, b.night) && (!best || e.s > best.s)) best = e;
  return best;
}

export function stepBattle(b, dt) {
  b.t += dt;
  if (b.beam) moveBeam(b.beam, dt);
  for (const e of b.enemies) {
    let v = e.speed;
    if (inBeam(b.beam, e)) v *= 1 - RULES.beam.slow;
    if (e.slowUntil > b.t) v *= 1 - TYPES.frost.slow;
    e.s += v * dt; Object.assign(e, pathPos(b.path, e.s));
  }
  for (const t of b.g.nodes) {
    const T = TYPES[t.type]; if (!T.draw || !t.powered) continue;
    const cd = (b.cooldown.get(t.id) || 0) - dt; b.cooldown.set(t.id, cd);
    if (cd > 0) continue;
    const target = pickTarget(b, t); if (!target) continue;
    b.cooldown.set(t.id, 1 / T.rate); b.shots++;
    const hit = T.splash ? b.enemies.filter((e) => dist(e, target) <= T.splash) : [target];
    for (const e of hit) {
      e.hp -= T.damage * (inBeam(b.beam, e) ? RULES.beam.damageMul : 1);
      if (T.slow) e.slowUntil = b.t + 1;
    }
    t.lastShot = { at: b.t, x: target.x, y: target.y };
  }
  const alive = [];
  for (const e of b.enemies) {
    if (e.hp <= 0) b.kills++;
    else if (e.s >= b.path.length) b.lives--;
    else alive.push(e);
  }
  b.enemies = alive;
  return b;
}
