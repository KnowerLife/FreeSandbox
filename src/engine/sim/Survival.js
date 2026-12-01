// Pure survival rules shared by client simulation and future server authority.
// No DOM, THREE or save-system dependencies.

export const MAX_HEALTH = 20;
export const MAX_HUNGER = 20;
export const MAX_OXYGEN = 10;

const SAFE_FALL = 3.5;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function finite(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}

export function createSurvivalState(overrides = {}) {
  return {
    health: MAX_HEALTH,
    hunger: MAX_HUNGER,
    oxygen: MAX_OXYGEN,
    fallStartY: null,
    dead: false,
    respawnPoint: null,
    ...overrides,
  };
}

export function applyDamage(state, amount, reason = 'damage') {
  if (!state || state.dead || !(amount > 0)) return false;
  state.health = clamp(state.health - amount, 0, MAX_HEALTH);
  if (state.health <= 0) state.dead = true;
  return true;
}

export function feed(state, amount) {
  if (!state || !(amount > 0)) return;
  state.hunger = clamp(state.hunger + amount, 0, MAX_HUNGER);
}

export function revive(state) {
  if (!state) return;
  state.health = MAX_HEALTH;
  state.hunger = Math.max(state.hunger, 5);
  state.oxygen = MAX_OXYGEN;
  state.fallStartY = null;
  state.dead = false;
}

export function setRespawnPoint(state, point) {
  if (!state || !point) return false;
  if (![point.x, point.y, point.z].every((n) => Number.isFinite(n))) return false;
  state.respawnPoint = { x: point.x, y: point.y, z: point.z };
  return true;
}

export function tickSurvival(state, dt, ctx = {}) {
  const events = [];
  if (!state || state.dead || !(dt > 0)) return events;
  const {
    y = 0,
    onGround = true,
    submerged = false,
    sprinting = false,
    moving = false,
    fallDamage = true,
  } = ctx;

  // Fall tracking: record the height once when the player leaves ground and
  // resolve the drop on landing.
  if (!onGround && state.fallStartY == null) state.fallStartY = y;
  if (onGround && state.fallStartY != null) {
    const drop = state.fallStartY - y;
    state.fallStartY = null;
    if (fallDamage && drop > SAFE_FALL) {
      const amount = Math.min(MAX_HEALTH, Math.floor((drop - 3) * 0.8));
      if (amount > 0 && applyDamage(state, amount, 'fall')) events.push('fallDamage');
    }
  }

  const drain = 0.006 + (moving ? 0.004 : 0) + (sprinting ? 0.012 : 0);
  state.hunger = clamp(state.hunger - drain * dt, 0, MAX_HUNGER);
  state.oxygen = clamp(state.oxygen + (submerged ? -0.8 : 2) * dt, 0, MAX_OXYGEN);

  if (state.hunger <= 0) applyDamage(state, 0.5 * dt, 'starve');
  if (state.oxygen <= 0) applyDamage(state, dt, 'drown');
  if (state.hunger > 15 && state.health > 0 && state.health < MAX_HEALTH) {
    state.health = clamp(state.health + 0.15 * dt, 0, MAX_HEALTH);
  }
  return events;
}

export function serializeSurvival(state) {
  if (!state) return null;
  return {
    health: finite(state.health, MAX_HEALTH),
    hunger: finite(state.hunger, MAX_HUNGER),
    oxygen: finite(state.oxygen, MAX_OXYGEN),
    dead: !!state.dead,
    fallStartY: Number.isFinite(state.fallStartY) ? state.fallStartY : null,
    respawnPoint: state.respawnPoint
      ? { x: finite(state.respawnPoint.x, 0), y: finite(state.respawnPoint.y, 0), z: finite(state.respawnPoint.z, 0) }
      : null,
  };
}

export function deserializeSurvival(data) {
  if (!data || typeof data !== 'object') return createSurvivalState();
  return createSurvivalState({
    health: clamp(finite(data.health, MAX_HEALTH), 0, MAX_HEALTH),
    hunger: clamp(finite(data.hunger, MAX_HUNGER), 0, MAX_HUNGER),
    oxygen: clamp(finite(data.oxygen, MAX_OXYGEN), 0, MAX_OXYGEN),
    dead: !!data.dead,
    fallStartY: Number.isFinite(data.fallStartY) ? data.fallStartY : null,
    respawnPoint: data.respawnPoint && [data.respawnPoint.x, data.respawnPoint.y, data.respawnPoint.z].every(Number.isFinite)
      ? { x: data.respawnPoint.x, y: data.respawnPoint.y, z: data.respawnPoint.z }
      : null,
  });
}
