// Pure spawn eligibility and deterministic batch planning. Shared by the
// authoritative server and any client-side preview; no THREE, no DOM, no
// Math.random. All randomness is seeded or supplied through ctx/rng.

import { NEW_MOB_TYPES, MOB_ROLES, MOB_BANDS, allMobDefs } from './defs.js';

function hashSeed(value) {
  const str = String(value === undefined || value === null ? '' : value);
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

function makeRng(seed) {
  let s = hashSeed(seed);
  return function next() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function bandForY(y, insideSettlement) {
  if (!Number.isFinite(Number(y))) return MOB_BANDS.SURFACE;
  const value = Number(y);
  if (insideSettlement && value >= 0) return MOB_BANDS.SETTLEMENT;
  if (value >= 0) return MOB_BANDS.SURFACE;
  if (value >= -12) return MOB_BANDS.SHALLOW;
  if (value >= -24) return MOB_BANDS.DEEP;
  return MOB_BANDS.CORE;
}

function activeAt(def, timeOfDay) {
  if (def.activeTime !== 'day' && def.activeTime !== 'night') return true;
  if (timeOfDay === undefined || timeOfDay === null || !Number.isFinite(Number(timeOfDay))) return true;
  const t = Number(timeOfDay);
  if (def.activeTime === 'day') return t >= 0.2 && t <= 0.8;
  return t < 0.2 || t > 0.8;
}

function cellFlag(value, ctx, fallback) {
  if (typeof value === 'function') {
    return !!value(ctx.x, ctx.y, ctx.z);
  }
  if (value === undefined || value === null) return fallback;
  return !!value;
}

export function canSpawnMob(def, ctx = {}) {
  if (!def) return false;
  if (cellFlag(ctx.isSolid, ctx, false)) return false;
  if (cellFlag(ctx.isWater, ctx, false)) return false;

  const insideSettlement = !!ctx.insideSettlement;
  const band = ctx.band || bandForY(ctx.y, insideSettlement);
  if (band !== def.band) return false;

  if (ctx.biome !== undefined && ctx.biome !== null && ctx.biome !== '' &&
      !def.biomes.includes('*') && !def.biomes.includes(ctx.biome)) {
    return false;
  }
  if (!activeAt(def, ctx.timeOfDay)) return false;

  if (def.role === MOB_ROLES.RESIDENT && !insideSettlement) return false;
  // Settlement interiors are reserved for residents, the ruin king and cave life.
  if (insideSettlement && band === MOB_BANDS.SURFACE && def.role !== MOB_ROLES.UNDERGROUND) return false;
  // Keep hostile/night mobs away from settlement cores.
  if ((def.role === MOB_ROLES.HOSTILE || def.role === MOB_ROLES.NIGHT || def.role === MOB_ROLES.BOSS)
      && ctx.nearSettlement) return false;

  if (def.role === MOB_ROLES.BOSS && ctx.rareRoll !== undefined && ctx.rareRoll !== null &&
      Number.isFinite(Number(ctx.rareRoll)) &&
      Number(ctx.rareRoll) > (Number.isFinite(def.spawnChance) ? def.spawnChance : 0.05)) {
    return false;
  }

  if (ctx.distanceToPlayer !== undefined && ctx.distanceToPlayer !== null && Number.isFinite(Number(ctx.distanceToPlayer))) {
    const distance = Number(ctx.distanceToPlayer);
    const min = Number.isFinite(def.minDistance)
      ? def.minDistance
      : (def.role === MOB_ROLES.BOSS ? 16 : def.role === MOB_ROLES.HOSTILE ? 8 : 4);
    const max = Number.isFinite(def.maxDistance) ? def.maxDistance : 48;
    if (distance < min || distance > max) return false;
  }

  if (ctx.capCurrent !== undefined && ctx.capMax !== undefined &&
      Number.isFinite(Number(ctx.capCurrent)) && Number.isFinite(Number(ctx.capMax)) &&
      Number(ctx.capCurrent) >= Number(ctx.capMax)) {
    return false;
  }
  return true;
}

function jitter(seed, def, ctx) {
  const roll = hashSeed(`${seed}:${def.id}:${ctx.biome || ''}:${ctx.band || ''}:${ctx.timeOfDay || ''}`);
  return 0.8 + (roll % 1000) / 1000 * 0.4;
}

export function chooseMobSpawn(seed, defs, ctx = {}, rng) {
  const source = Array.isArray(defs) ? defs : Object.values(defs || NEW_MOB_TYPES);
  const candidates = source.filter((def) => canSpawnMob(def, ctx));
  if (!candidates.length) return null;

  const next = typeof rng === 'function' ? rng : makeRng(`${seed}:${ctx.biome || ''}:${ctx.band || ''}`);
  const weights = candidates.map((def) => Math.max(0, (Number(def.weight) || 1) * jitter(seed, def, ctx)));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (!(total > 0)) return null;

  let roll = next() * total;
  for (let i = 0; i < candidates.length; i++) {
    roll -= weights[i];
    if (roll < 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}

export function spawnPlan(seed, ctx = {}, count = 0) {
  const wanted = Math.max(0, Math.min(Math.floor(Number(count) || 0), 64));
  const rng = makeRng(`${seed}:${ctx.biome || ''}:${ctx.band || ''}:${ctx.timeOfDay || ''}:${ctx.insideSettlement ? 1 : 0}`);
  const defs = allMobDefs();
  const plan = [];
  let capCurrent = Number.isFinite(Number(ctx.capCurrent)) ? Number(ctx.capCurrent) : 0;
  const capMax = Number.isFinite(Number(ctx.capMax)) ? Number(ctx.capMax) : Math.max(wanted, capCurrent);

  for (let i = 0; i < wanted; i++) {
    const localCtx = { ...ctx, capCurrent, capMax };
    const def = chooseMobSpawn(seed, defs, localCtx, rng);
    if (!def) break;
    plan.push(def.id);
    capCurrent += 1;
  }
  return plan;
}
