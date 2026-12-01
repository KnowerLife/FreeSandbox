// Boss phase and telegraph logic. Pure and deterministic: callers supply the
// RNG for drops and the elapsed time; nothing here touches THREE or the DOM.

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

const FALLBACK_PHASES = Object.freeze({
  deep_guardian: [
    { at: 1, telegraphMs: 800, durationMs: 6000, damage: 14 },
    { at: 0.66, telegraphMs: 900, durationMs: 5000, damage: 18 },
    { at: 0.33, telegraphMs: 1000, durationMs: 4000, damage: 24 },
  ],
  ruin_king: [
    { at: 1, telegraphMs: 700, durationMs: 5500, damage: 12 },
    { at: 0.5, telegraphMs: 900, durationMs: 4200, damage: 20 },
  ],
});

function phasesFor(def) {
  if (Array.isArray(def?.phases) && def.phases.length) return def.phases;
  return FALLBACK_PHASES[def?.id] || [{ at: 1, telegraphMs: 800, durationMs: 6000, damage: def?.damage || 10 }];
}

function clampTelegraph(value, fallback) {
  const ms = Number.isFinite(Number(value)) ? Number(value) : Number(fallback) || 800;
  return Math.min(1000, Math.max(600, ms));
}

export function createBossState(def, id = def?.id || 'boss') {
  const phases = phasesFor(def);
  const health = Number.isFinite(def?.health) ? def.health : 1;
  return {
    id,
    phase: 1,
    phaseCount: phases.length,
    phases,
    thresholds: phases.slice(1).map((p) => Number.isFinite(Number(p.at)) ? Number(p.at) : 0),
    hp: health,
    maxHp: health,
    timer: Number.isFinite(phases[0].durationMs) ? phases[0].durationMs : 6000,
    attackTimer: 0,
    windup: 0,
    telegraphMs: clampTelegraph(def?.telegraphMs, phases[0].telegraphMs),
    tick: 0,
    alive: true,
  };
}

export function stepBossPhase(state, ctx = {}, dt = 0) {
  const ms = Number.isFinite(Number(dt)) ? Math.max(0, Number(dt)) * 1000 : 0;
  const hp = ctx.hp !== undefined && ctx.hp !== null && Number.isFinite(Number(ctx.hp))
    ? Number(ctx.hp)
    : state.hp;
  state.hp = Math.max(0, hp);
  state.tick = (state.tick || 0) + 1;

  let phaseChanged = false;
  // Phase thresholds in the defs are health fractions (0.66, 0.33, ...),
  // while callers pass absolute hp. Compare in fraction space.
  const hpRatio = state.maxHp > 0 ? state.hp / state.maxHp : 0;
  while (state.phase < state.phaseCount && hpRatio <= state.thresholds[state.phase - 1]) {
    state.phase += 1;
    phaseChanged = true;
  }
  if (phaseChanged) {
    const phase = state.phases[state.phase - 1];
    state.timer = Number.isFinite(phase.durationMs) ? phase.durationMs : 6000;
    state.windup = 0;
    state.attackTimer = 0;
    state.telegraphMs = clampTelegraph(phase.telegraphMs, state.telegraphMs);
  }

  state.timer -= ms;
  if (state.timer <= 0) {
    state.phase = (state.phase % state.phaseCount) + 1;
    phaseChanged = true;
    const phase = state.phases[state.phase - 1];
    state.timer = Number.isFinite(phase.durationMs) ? phase.durationMs : 6000;
    state.telegraphMs = clampTelegraph(phase.telegraphMs, state.telegraphMs);
  }

  const phase = state.phases[state.phase - 1];
  let telegraph = false;
  let attack = false;

  if (state.windup > 0) {
    telegraph = true;
    state.windup -= ms;
    if (state.windup <= 0) {
      state.windup = 0;
      state.attackTimer = Number.isFinite(phase.attackCooldownMs) ? phase.attackCooldownMs : 2200;
      attack = true;
    }
  } else {
    state.attackTimer = Math.max(0, state.attackTimer - ms);
    if (state.attackTimer <= 0) {
      state.windup = clampTelegraph(phase.telegraphMs ?? state.telegraphMs, defTelegraph(state));
      state.telegraphMs = state.windup;
      telegraph = true;
    }
  }

  if (state.hp <= 0) state.alive = false;
  return { state, telegraph, attack, phaseChanged };
}

function defTelegraph(state) {
  return state.phases[state.phase - 1]?.telegraphMs || state.telegraphMs || 800;
}

export function bossDrops(def, phase = 1, rng) {
  const next = typeof rng === 'function' ? rng : makeRng(`${def?.id || 'boss'}:${phase}`);
  const out = [];
  const phaseNumber = Math.max(1, Math.floor(Number(phase) || 1));
  for (const entry of def?.drops || []) {
    const chance = Number.isFinite(Number(entry.chance)) ? Number(entry.chance) : 0;
    if (next() < chance) {
      const bonus = phaseNumber >= 3 && entry.count >= 1 ? 1 : 0;
      out.push({ id: entry.id, count: Math.max(1, Math.floor(Number(entry.count) || 1)) + bonus });
    }
  }
  const bonus = def?.phaseDrops?.[phaseNumber];
  if (bonus && Number.isFinite(Number(bonus.count)) && Number(bonus.count) > 0) {
    out.push({ id: bonus.id, count: Math.max(1, Math.floor(Number(bonus.count))) });
  }
  return out;
}
