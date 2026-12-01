// Deterministic mob FSM. No THREE, no DOM, no global randomness: every choice
// comes from the ctx.rng injected by the simulation/server. The return value
// is a movement/combat intent; applying it to world coordinates is the
// caller's job, which keeps this module usable on both Node and the browser.

import { MOB_ROLES, MOB_BANDS } from './defs.js';
import { createBossState, stepBossPhase } from './bosses.js';

export const AI_STATES = Object.freeze([
  'idle', 'wander', 'alert', 'chase', 'attack', 'flee', 'return', 'schedule', 'phase',
]);

const BAND_RANGES = Object.freeze({
  [MOB_BANDS.SURFACE]: { min: 0, max: 24 },
  [MOB_BANDS.SHALLOW]: { min: -12, max: -1 },
  [MOB_BANDS.DEEP]: { min: -24, max: -13 },
  [MOB_BANDS.CORE]: { min: -32, max: -25 },
  [MOB_BANDS.SETTLEMENT]: { min: 0, max: 24 },
});

const ATTACK_RANGE = 1.6;
const FLEE_SECONDS = 3;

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

function zeroIntent() {
  return { vx: 0, vz: 0, jump: false, attack: false, telegraph: false };
}

function isActive(def, timeOfDay) {
  if (def.activeTime !== 'day' && def.activeTime !== 'night') return true;
  if (timeOfDay === undefined || timeOfDay === null || !Number.isFinite(Number(timeOfDay))) return true;
  const t = Number(timeOfDay);
  if (def.activeTime === 'day') return t >= 0.2 && t <= 0.8;
  return t < 0.2 || t > 0.8;
}

function readPos(ai, ctx) {
  const candidate = ctx.pos || ctx.mob || ai.lastPos;
  if (candidate && Number.isFinite(candidate.x) && Number.isFinite(candidate.z)) {
    return { x: candidate.x, y: Number.isFinite(candidate.y) ? candidate.y : 0, z: candidate.z };
  }
  return { x: 0, y: 0, z: 0 };
}

function distance2D(a, b) {
  if (!b || !Number.isFinite(b.x) || !Number.isFinite(b.z)) return Infinity;
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function seek(pos, tx, tz, speed) {
  const dx = tx - pos.x;
  const dz = tz - pos.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.0001 || speed <= 0) return { vx: 0, vz: 0 };
  return { vx: (dx / len) * speed, vz: (dz / len) * speed };
}

function isBlocked(ctx, x, y, z) {
  const world = ctx.world || {};
  if (typeof world.isSolid === 'function') return !!world.isSolid(x, Math.round(y), z);
  return world.isSolid === true;
}

function outOfBand(def, pos) {
  const range = BAND_RANGES[def.band];
  if (!range) return false;
  if (def.band !== MOB_BANDS.SURFACE && def.band !== MOB_BANDS.SETTLEMENT) {
    return pos.y < range.min || pos.y > range.max;
  }
  return false;
}

export function createMobAI(def, seed = 1, id = `${def?.id || 'mob'}:0`) {
  const rng = makeRng(`${seed}:${id}:${def?.id || 'mob'}`);
  const health = Number.isFinite(def?.health) ? def.health : 1;
  return {
    id,
    state: def?.role === MOB_ROLES.BOSS ? 'phase' : 'idle',
    timer: 0.4 + rng() * 0.8,
    target: null,
    cooldown: 0,
    phase: def?.role === MOB_ROLES.BOSS ? 1 : 0,
    hp: health,
    maxHp: health,
    alive: true,
    lastPos: { x: null, y: null, z: null },
    home: null,
    wanderTarget: null,
    telegraph: false,
    attackPending: false,
    hurtTimer: 0,
    jumpCooldown: 0,
    tick: 0,
    seed: hashSeed(`${seed}:${id}`),
    bossState: null,
  };
}

export function stepMobAI(ai, def, ctx = {}, dt = 0) {
  const intent = zeroIntent();
  const seconds = Number.isFinite(Number(dt)) ? Math.max(0, Number(dt)) : 0;
  const rng = typeof ctx.rng === 'function' ? ctx.rng : makeRng(`${ai.seed}:${ai.tick + 1}`);
  const pos = readPos(ai, ctx);

  ai.tick = (ai.tick || 0) + 1;
  ai.lastPos = { ...pos };
  if (!ai.home) ai.home = { x: pos.x, y: pos.y, z: pos.z };
  ai.timer = Math.max(0, ai.timer - seconds);
  ai.cooldown = Math.max(0, ai.cooldown - seconds);
  ai.jumpCooldown = Math.max(0, ai.jumpCooldown - seconds);
  ai.hurtTimer = Math.max(0, ai.hurtTimer - seconds);
  ai.telegraph = false;

  if (!ai.alive) {
    ai.state = 'idle';
    ai.target = null;
    return intent;
  }

  if (!isActive(def, ctx.timeOfDay)) {
    ai.state = 'idle';
    ai.target = null;
    return intent;
  }

  const player = ctx.player || null;
  const distance = ctx.distance !== undefined && ctx.distance !== null && Number.isFinite(Number(ctx.distance))
    ? Number(ctx.distance)
    : distance2D(pos, player);
  const canSee = !!ctx.canSee && Number.isFinite(distance);

  // Bosses keep their own phase/telegraph cycle; the FSM only exposes it.
  if (def.role === MOB_ROLES.BOSS) {
    if (!ai.bossState) ai.bossState = createBossState(def, ai.id);
    const result = stepBossPhase(ai.bossState, { ...ctx, hp: ai.hp }, seconds);
    ai.hp = result.state.hp;
    ai.phase = result.state.phase;
    ai.state = 'phase';
    ai.bossState = result.state;
    ai.telegraph = result.telegraph;
    intent.telegraph = result.telegraph;
    intent.attack = result.attack;
    if (canSee && distance > 2) {
      const move = seek(pos, player.x, player.z, def.chaseSpeed || def.speed);
      intent.vx = move.vx;
      intent.vz = move.vz;
    }
    return intent;
  }

  // Residents follow a day/night schedule instead of combat.
  if (def.role === MOB_ROLES.RESIDENT) {
    ai.state = 'schedule';
    const target = ctx.settlementTarget || ai.target;
    ai.target = target ? { x: target.x, z: target.z } : null;
    if (target && Number.isFinite(target.x) && Number.isFinite(target.z)) {
      const move = seek(pos, target.x, target.z, def.speed);
      intent.vx = move.vx;
      intent.vz = move.vz;
    }
    return intent;
  }

  // Passive mobs run away for a few seconds after being hurt, then walk home.
  if (def.role === MOB_ROLES.PASSIVE && ai.hurtTimer > 0) {
    ai.state = 'flee';
    if (canSee) {
      const away = seek(pos, pos.x * 2 - player.x, pos.z * 2 - player.z, Math.max(def.speed, def.chaseSpeed) * 1.6);
      intent.vx = away.vx;
      intent.vz = away.vz;
    } else {
      const away = seek(pos, pos.x + (pos.x - (ai.home?.x ?? pos.x)), pos.z + (pos.z - (ai.home?.z ?? pos.z)), def.speed * 1.4);
      intent.vx = away.vx;
      intent.vz = away.vz;
    }
    if (ai.hurtTimer <= 0) ai.state = 'return';
    return applyMovement(ai, def, ctx, intent, pos, rng, seconds);
  }

  if (ai.state === 'flee') {
    ai.state = 'return';
  }

  if (ai.state === 'return') {
    const home = ai.home || { x: pos.x, z: pos.z };
    const move = seek(pos, home.x, home.z, def.speed);
    intent.vx = move.vx;
    intent.vz = move.vz;
    if (Math.hypot(pos.x - home.x, pos.z - home.z) < 0.8) {
      ai.state = 'idle';
      ai.timer = 0.3;
    }
    return applyMovement(ai, def, ctx, intent, pos, rng, seconds);
  }

  if (ai.state === 'idle') {
    ai.target = null;
    if (ai.timer <= 0) {
      ai.state = 'wander';
      ai.timer = def.turnMin + rng() * Math.max(0, def.turnMax - def.turnMin);
      const angle = rng() * Math.PI * 2;
      const radius = 3 + rng() * 4;
      ai.wanderTarget = { x: pos.x + Math.cos(angle) * radius, z: pos.z + Math.sin(angle) * radius };
    }
  }

  if (ai.state === 'wander') {
    if (canSee && distance <= def.chaseRadius) {
      ai.state = 'alert';
      ai.timer = 0.25;
      ai.target = { x: player.x, y: player.y, z: player.z };
    } else {
      const move = ai.wanderTarget
        ? seek(pos, ai.wanderTarget.x, ai.wanderTarget.z, def.speed)
        : { vx: 0, vz: 0 };
      intent.vx = move.vx;
      intent.vz = move.vz;
      if (ai.timer <= 0) {
        ai.state = 'idle';
        ai.timer = 0.3;
        ai.wanderTarget = null;
      }
    }
  }

  if (ai.state === 'alert') {
    if (!canSee || distance > def.chaseRadius * 1.25) {
      ai.state = 'wander';
      ai.timer = 0.4;
    } else if (ai.timer <= 0) {
      ai.state = 'chase';
      ai.target = { x: player.x, y: player.y, z: player.z };
    }
  }

  if (ai.state === 'chase') {
    if (!canSee || distance > def.chaseRadius * 1.35) {
      ai.state = 'return';
    } else if (distance < ATTACK_RANGE) {
      if (ai.cooldown <= 0) {
        ai.state = 'attack';
        ai.timer = 0.25;
        ai.attackPending = true;
      } else {
        intent.vx = 0;
        intent.vz = 0;
      }
    } else {
      const move = seek(pos, player.x, player.z, def.chaseSpeed || def.speed);
      intent.vx = move.vx;
      intent.vz = move.vz;
    }
  }

  if (ai.state === 'attack') {
    if (ai.attackPending) {
      intent.attack = true;
      ai.attackPending = false;
      ai.cooldown = Number.isFinite(def.attackCooldown) ? def.attackCooldown : 1.2;
    }
    if (ai.timer <= 0) {
      ai.state = canSee && distance <= def.chaseRadius ? 'chase' : 'wander';
      ai.timer = 0.3;
    }
  }

  return applyMovement(ai, def, ctx, intent, pos, rng, seconds);
}

function applyMovement(ai, def, ctx, intent, pos, rng, seconds) {
  if ((intent.vx !== 0 || intent.vz !== 0) && ai.jumpCooldown <= 0 && rng() < (def.hopChance || 0)) {
    intent.jump = true;
    ai.jumpCooldown = 0.8;
  }
  if ((intent.vx !== 0 || intent.vz !== 0) && isBlocked(ctx, pos.x + intent.vx * seconds, pos.y, pos.z)) {
    intent.vx = 0;
  }
  if ((intent.vx !== 0 || intent.vz !== 0) && isBlocked(ctx, pos.x, pos.y, pos.z + intent.vz * seconds)) {
    intent.vz = 0;
  }
  if (outOfBand(def, pos)) {
    intent.vx = 0;
    intent.vz = 0;
    intent.jump = false;
    ai.state = 'return';
  }
  return intent;
}

export function damageMob(ai, amount) {
  const value = Number.isFinite(Number(amount)) ? Math.max(0, Number(amount)) : 0;
  ai.hp = Math.max(0, ai.hp - value);
  ai.lastDamage = value;
  const died = ai.hp <= 0;
  if (died) {
    ai.alive = false;
    ai.state = 'idle';
    ai.hurtTimer = 0;
    ai.target = null;
  } else {
    ai.hurtTimer = FLEE_SECONDS;
    if (ai.state === 'idle') ai.state = 'alert';
  }
  if (ai.bossState) ai.bossState.hp = ai.hp;
  return { ai, died };
}
