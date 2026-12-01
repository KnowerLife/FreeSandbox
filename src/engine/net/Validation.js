/**
 * Server-side validation helpers. Pure JS, no DOM and no world imports:
 * callers pass their own bounds, block palette and clock.
 */

export function createRateLimiter({ max = 30, windowMs = 1000 } = {}) {
  const limit = Math.max(1, Math.floor(Number(max) || 30));
  const window = Math.max(1, Number(windowMs) || 1000);
  const hits = new Map(); // key -> recent timestamps

  return {
    get max() { return limit; },
    get windowMs() { return window; },

    allow(key, nowMs = Date.now()) {
      const now = Number(nowMs);
      if (!Number.isFinite(now)) return false;
      const id = String(key);
      // Sliding window: drop stamps at or beyond the window edge.
      const recent = (hits.get(id) || []).filter((t) => t <= now && now - t < window);
      if (recent.length >= limit) {
        hits.set(id, recent);
        return false;
      }
      recent.push(now);
      hits.set(id, recent);
      return true;
    },

    reset(key) { return hits.delete(String(key)); },
    clear() { hits.clear(); },
  };
}

const DEFAULT_BOUNDS = Object.freeze({
  minX: -1_000_000, maxX: 1_000_000,
  minY: 0, maxY: 256,
  minZ: -1_000_000, maxZ: 1_000_000,
});

function blockAllowed(id, allowedBlocks) {
  if (!allowedBlocks) return true;
  if (id === null || id === undefined || id === 'air') return true; // breaking a block is always valid
  const set = allowedBlocks instanceof Set
    ? allowedBlocks
    : new Set(Array.isArray(allowedBlocks) ? allowedBlocks : Object.keys(allowedBlocks));
  return set.has(String(id));
}

/**
 * Validate one block edit. On success (and only with cooldownMs > 0) stamps
 * player.lastEditAt so the caller can keep cooldown state per player.
 * Returns { ok: true, lastEditAt } or { ok: false, reason }.
 */
export function validateEdit({ x, y, z, from, to, player } = {}, options = {}) {
  const bounds = options.bounds || DEFAULT_BOUNDS;
  const maxDistance = Number.isFinite(options.maxDistance) ? options.maxDistance : 6;
  const cooldownMs = Number.isFinite(options.cooldownMs) ? Math.max(0, options.cooldownMs) : 0;
  const now = typeof options.now === 'function' ? options.now()
    : (Number.isFinite(Number(options.now)) ? Number(options.now) : Date.now());

  if (![x, y, z].every(Number.isInteger)) return { ok: false, reason: 'bad_coords' };
  if (x < bounds.minX || x > bounds.maxX || y < bounds.minY || y > bounds.maxY ||
      z < bounds.minZ || z > bounds.maxZ) return { ok: false, reason: 'out_of_bounds' };
  if (!blockAllowed(from, options.allowedBlocks) || !blockAllowed(to, options.allowedBlocks)) {
    return { ok: false, reason: 'disallowed_block' };
  }
  if (!player || !Number.isFinite(player.x) || !Number.isFinite(player.y) || !Number.isFinite(player.z)) {
    return { ok: false, reason: 'player_unknown' };
  }
  const dx = x - player.x, dy = y - player.y, dz = z - player.z;
  if (dx * dx + dy * dy + dz * dz > maxDistance * maxDistance) return { ok: false, reason: 'too_far' };
  if (cooldownMs > 0 && Number.isFinite(player.lastEditAt) && now - player.lastEditAt < cooldownMs) {
    return { ok: false, reason: 'cooldown' };
  }

  if (cooldownMs > 0) player.lastEditAt = now;
  return cooldownMs > 0 ? { ok: true, lastEditAt: now } : { ok: true };
}

function tokenEquals(a, b) {
  // Compare every byte regardless of where a mismatch occurs (constant-time-ish).
  const len = Math.max(a.length, b.length) || 1;
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) {
    diff |= (i < a.length ? a.charCodeAt(i) : 0) ^ (i < b.length ? b.charCodeAt(i) : 0);
  }
  return diff === 0;
}

/**
 * Auth hook: registry is a Map or plain object of playerId -> token string
 * (or { token, active }). Returns playerId or null. Missing tokens are rejected
 * here; the server decides whether to require auth for legacy clients.
 */
export function authenticate(token, registry) {
  if (typeof token !== 'string' || !token || !registry || typeof registry !== 'object') return null;
  const entries = registry instanceof Map ? registry.entries() : Object.entries(registry);
  let match = null;
  for (const [playerId, entry] of entries) {
    const expected = entry && typeof entry === 'object' && !Array.isArray(entry) ? entry.token : entry;
    if (typeof expected !== 'string') continue;
    const active = !entry || typeof entry !== 'object' || !Object.prototype.hasOwnProperty.call(entry, 'active')
      ? true : entry.active !== false;
    if (tokenEquals(token, expected) && active) match = String(playerId);
  }
  return match;
}
