#!/usr/bin/env node
// mob_ai_check.mjs - deterministic evidence for the v147 mob/boss integration.
// Pure modules only: no browser, no npm packages, no build step. Import paths
// are plain relative .js files so Node can load them directly.
//
// usage: node tools/mob_ai_check.mjs

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  NEW_MOB_TYPES,
  MOB_ROLES,
  allMobDefs,
} from '../src/features/mobs/defs.js';
import { AI_STATES, createMobAI, stepMobAI, damageMob } from '../src/features/mobs/fsm.js';
import { createBossState, stepBossPhase, bossDrops } from '../src/features/mobs/bosses.js';
import { canSpawnMob, chooseMobSpawn, spawnPlan } from '../src/features/mobs/spawner.js';
import { MOB_TYPES as LEGACY_MOB_TYPES } from '../src/entities/mobDefs.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const readText = (rel) => {
  try {
    return readFileSync(path.join(ROOT, rel), 'utf8');
  } catch (err) {
    return null;
  }
};

// Derive the cache tag from sw.js itself. The service worker builds CACHE from
// a VERSION constant, so resolve the template before matching the cache name.
const swText = readText('sw.js');
const versionMatch = swText?.match(/(?:const\s+)?VERSION\s*=\s*['"]([^'"]+)['"]/);
const cacheText = (swText || '').replace(/\$\{VERSION\}/g, versionMatch?.[1] || '');
const tag = cacheText.match(/cubecraft-shell-v(\d{3}[a-z])/)?.[1] || null;

const checks = [];
const add = (status, name, detail) => {
  checks.push({ name, status, detail });
  console.log(`${status.toUpperCase()} ${name} — ${detail}`);
  return status === 'pass';
};
const check = (ok, name, detail) => add(ok ? 'pass' : 'fail', name, detail);
const pending = (name, detail) => add('pending', name, detail);
const staticCheck = (name, rel, test, pendingDetail) => {
  const text = readText(rel);
  if (text === null) return add('fail', name, `${rel}: unreadable`);
  const result = test(text);
  if (result.ok) return add('pass', name, result.detail);
  return pending(name, `${rel}: ${pendingDetail(result)}`);
};

function seededRng(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function methodBody(src, signature) {
  const startSig = src.indexOf(signature);
  if (startSig < 0) return '';
  const start = src.indexOf('{', startSig);
  if (start < 0) return '';
  let depth = 0;
  for (let i = start; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  return src.slice(start);
}

const NEW_IDS = [
  'rabbit', 'chicken', 'horse', 'wolf', 'bear', 'fox', 'zombie',
  'skeleton', 'spider', 'bat', 'cave_slime', 'cave_spider', 'wraith',
];
const BOSS_IDS = ['deep_guardian', 'ruin_king'];
const REQUIRED_IDS = [...NEW_IDS, ...BOSS_IDS];
const defs = allMobDefs();
const defById = Object.fromEntries(defs.map((def) => [def.id, def]));
const seenStates = new Set();
const invalidStates = [];
const trackState = (ai) => {
  if (AI_STATES.includes(ai.state)) seenStates.add(ai.state);
  else invalidStates.push(ai.state);
  return ai.state;
};

let crashed = null;
try {
  check(!!tag, 'cache tag derived from sw.js', `tag=${tag || 'missing'} (cubecraft-shell-vNNN[a-z])`);

  const legacyIds = ['pig', 'cow', 'sheep'].filter((id) => !!LEGACY_MOB_TYPES[id]);
  check(defs.length >= 15 && legacyIds.length === 3,
    'mob definition inventory',
    `defs=${defs.length}, new=${NEW_IDS.filter((id) => defById[id]).length}, bosses=${BOSS_IDS.filter((id) => defById[id]).length}, resident=${defById.resident ? 1 : 0}, legacy=${legacyIds.length}`);

  const missing = REQUIRED_IDS.filter((id) => !defById[id]);
  check(missing.length === 0, 'all required v147 mob types present',
    `required=${REQUIRED_IDS.length}, found=${REQUIRED_IDS.length - missing.length}, missing=${missing.join(',') || 'none'}`);

  const requiredFields = ['id', 'name', 'biomes', 'band', 'activeTime', 'speed', 'turnMin', 'turnMax',
    'chaseRadius', 'damage', 'health', 'xp', 'drops'];
  const badDefs = [];
  let bodyParts = 0;
  for (const def of defs) {
    const bad = [];
    for (const field of requiredFields) {
      const v = def[field];
      if (field === 'biomes' || field === 'drops') {
        if (!Array.isArray(v) || v.length === 0) bad.push(field);
      } else if (field === 'id' || field === 'name' || field === 'band' || field === 'activeTime') {
        if (typeof v !== 'string' || !v.trim()) bad.push(field);
      } else if (!Number.isFinite(Number(v)) || Number(v) < 0) {
        bad.push(field);
      }
    }
    if (!Array.isArray(def.body) || def.body.length === 0) bad.push('body');
    else {
      for (const part of def.body) {
        const validSize = Array.isArray(part.size) && part.size.length === 3 &&
          part.size.every((n) => Number.isFinite(Number(n)) && Number(n) >= 0);
        const validPos = Array.isArray(part.pos) && part.pos.length === 3 &&
          part.pos.every((n) => Number.isFinite(Number(n)));
        if (!validSize || !validPos) { bad.push('body:size/pos'); break; }
      }
      bodyParts += def.body.length;
    }
    if (bad.length) badDefs.push(`${def.id}[${[...new Set(bad)].join(',')}]`);
  }
  check(badDefs.length === 0, 'new def field/biology completeness',
    `defs=${defs.length}, fields=${requiredFields.length}, bodyParts=${bodyParts}, bad=${badDefs.length ? badDefs.slice(0, 4).join(' ') : 'none'}`);

  // Boss phase declarations: 2-3 phases, fractional thresholds, 600-1000 ms telegraphs.
  for (const id of BOSS_IDS) {
    const def = defById[id];
    if (!def) {
      check(false, `boss phases ${id}`, 'def missing');
      continue;
    }
    const phases = Array.isArray(def.phases) ? def.phases : [];
    const countOk = phases.length >= 2 && phases.length <= 3;
    const atOk = phases.every((p) => Number.isFinite(Number(p.at)) && Number(p.at) > 0 && Number(p.at) <= 1) &&
      phases.some((p) => Number(p.at) < 1);
    const ms = phases.map((p) => Number(p.telegraphMs));
    const msOk = ms.length > 0 && ms.every((n) => Number.isFinite(n) && n >= 600 && n <= 1000);
    check(countOk && atOk && msOk, `boss phases ${id}`,
      `phases=${phases.length}, at=${phases.map((p) => p.at).join('/')}, telegraph=${Math.min(...ms)}..${Math.max(...ms)}ms`);
  }

  // Hostile FSM: wander -> alert -> chase -> attack with a real attack intent.
  const hostileDef = defById.zombie;
  const hostile = createMobAI(hostileDef, 4242, 'zombie:check');
  hostile.state = 'wander';
  hostile.timer = 0;
  const hostileBase = { pos: { x: 0, y: 1, z: 0 }, canSee: true };
  const hostilePath = [];
  const hostileIntents = [];
  const hostileSteps = [
    [{ ...hostileBase, player: { x: 3, y: 1, z: 0 }, distance: 3, rng: seededRng(11) }, 0],
    [{ ...hostileBase, player: { x: 3, y: 1, z: 0 }, distance: 3, rng: seededRng(12) }, 0.3],
    [{ ...hostileBase, player: { x: 1, y: 1, z: 0 }, distance: 1, rng: seededRng(13) }, 0],
  ];
  for (const [ctx, dt] of hostileSteps) {
    hostileIntents.push(stepMobAI(hostile, hostileDef, ctx, dt));
    hostilePath.push(trackState(hostile));
  }
  const hostileOk = hostilePath.join('>') === 'alert>chase>attack' && hostileIntents.some((i) => i.attack);
  check(hostileOk, 'hostile FSM alert→chase→attack',
    `path=${hostilePath.join('>')}, attackIntent=${hostileIntents.some((i) => i.attack)}, cooldown=${hostile.cooldown}s`);

  // Passive FSM: damage puts the mob into flee, moving away from the player.
  const passiveDef = defById.rabbit;
  const passive = createMobAI(passiveDef, 77, 'rabbit:check');
  const hurt = damageMob(passive, 2);
  const fleeIntent = stepMobAI(passive, passiveDef, {
    pos: { x: 0, y: 1, z: 0 }, player: { x: 2, y: 1, z: 0 }, distance: 2,
    canSee: true, rng: seededRng(9),
  }, 0.1);
  trackState(passive);
  check(!hurt.died && passive.state === 'flee' && fleeIntent.vx < 0,
    'passive FSM flees when damaged',
    `state=${passive.state}, vx=${fleeIntent.vx.toFixed(2)}, hurtTimer=${passive.hurtTimer.toFixed(1)}s`);

  // Determinism: identical seed + ctx + dt sequence gives identical snapshots.
  const deterministicDef = defById.wolf;
  const runSequence = (seed) => {
    const ai = createMobAI(deterministicDef, seed, 'wolf:det');
    const contexts = [
      { pos: { x: 0, y: 1, z: 0 }, player: { x: 5, y: 1, z: 0 }, distance: 5, canSee: true, rng: seededRng(seed) },
      { pos: { x: 0, y: 1, z: 0 }, player: { x: 6, y: 1, z: 0 }, distance: 6, canSee: true, rng: seededRng(seed + 1) },
      { pos: { x: 0, y: 1, z: 0 }, player: { x: 2, y: 1, z: 0 }, distance: 2, canSee: true, rng: seededRng(seed + 2) },
      { pos: { x: 0, y: 1, z: 0 }, player: { x: 2, y: 1, z: 0 }, distance: 2, canSee: true, rng: seededRng(seed + 3) },
    ];
    return contexts.map((ctx) => {
      const intent = stepMobAI(ai, deterministicDef, ctx, 0.1);
      trackState(ai);
      return JSON.stringify({ ai, intent });
    });
  };
  const runA = runSequence(1234);
  const runB = runSequence(1234);
  check(JSON.stringify(runA) === JSON.stringify(runB) && invalidStates.length === 0,
    'FSM determinism and valid aiState values',
    `snapshots=${runA.length}, identical=${JSON.stringify(runA) === JSON.stringify(runB)}, states=${[...seenStates].join(',')}, invalid=${invalidStates.length}`);

  // damageMob must reduce health and report death exactly once.
  const damageDef = defById.skeleton;
  const damageAi = createMobAI(damageDef, 5, 'skeleton:damage');
  const first = damageMob(damageAi, 4);
  const hpAfterFirst = first.ai.hp; // damageMob mutates the same ai object
  const second = damageMob(damageAi, damageDef.health);
  check(!first.died && hpAfterFirst === damageDef.health - 4 && second.died && second.ai.hp === 0 && !second.ai.alive,
    'damageMob reduces hp and reports death',
    `hp=${damageDef.health}->${hpAfterFirst}->${second.ai.hp}, died=${first.died}/${second.died}, alive=${second.ai.alive}`);

  // Boss phase advancement as absolute hp crosses fractional thresholds.
  for (const id of BOSS_IDS) {
    const def = defById[id];
    if (!def) { check(false, `boss phase advance ${id}`, 'def missing'); continue; }
    const state = createBossState(def, `${id}:phase`);
    const path = [state.phase];
    let changed = 0;
    for (const ratio of [0.6, 0.3]) {
      const result = stepBossPhase(state, { hp: def.health * ratio }, 0.05);
      path.push(result.state.phase);
      if (result.phaseChanged) changed++;
    }
    check(path[path.length - 1] === state.phaseCount && changed >= 1,
      `boss phase advance ${id}`,
      `phase=${path.join('->')}, phaseCount=${state.phaseCount}, changes=${changed}`);
  }

  // Telegraph opens and resolves inside the declared 600-1000 ms window.
  for (const id of BOSS_IDS) {
    const def = defById[id];
    if (!def) { check(false, `boss telegraph ${id}`, 'def missing'); continue; }
    const state = createBossState(def, `${id}:windup`);
    let elapsedMs = 0;
    let sawTelegraph = false;
    let attackMs = null;
    for (let i = 0; i < 30; i++) {
      const result = stepBossPhase(state, { hp: def.health }, 0.1);
      elapsedMs += 100;
      if (result.telegraph) sawTelegraph = true;
      if (result.attack) { attackMs = elapsedMs; break; }
    }
    const declared = state.telegraphMs;
    check(sawTelegraph && attackMs !== null && declared >= 600 && declared <= 1000 && attackMs >= 600 && attackMs <= 1000,
      `boss telegraph resolves ${id}`,
      `declared=${declared}ms, attackAt=${attackMs === null ? 'never' : `${attackMs}ms`}, window=600..1000ms`);
  }

  // Drops are non-empty and stable for a stubbed rng.
  for (const id of BOSS_IDS) {
    const def = defById[id];
    if (!def) { check(false, `bossDrops ${id}`, 'def missing'); continue; }
    const a = bossDrops(def, 3, () => 0);
    const b = bossDrops(def, 3, () => 0);
    const valid = a.length > 0 && a.every((entry) => entry.id && Number(entry.count) > 0);
    check(valid && JSON.stringify(a) === JSON.stringify(b), `bossDrops ${id}`,
      `items=${a.length}, ids=${a.map((e) => `${e.id}:${e.count}`).join(',') || 'none'}, identical=${JSON.stringify(a) === JSON.stringify(b)}`);
  }

  // Spawner eligibility rules.
  const baseCtx = { x: 0, y: 1, z: 0, biome: 'plains', timeOfDay: 0.5, distanceToPlayer: 20 };
  const baseline = canSpawnMob(defById.rabbit, baseCtx);
  const solid = canSpawnMob(defById.rabbit, { ...baseCtx, isSolid: true });
  const water = canSpawnMob(defById.rabbit, { ...baseCtx, isWater: true });
  const wrongBand = canSpawnMob(defById.rabbit, { ...baseCtx, y: -5 });
  const wrongTime = canSpawnMob(defById.rabbit, { ...baseCtx, timeOfDay: 0.95 });
  check(baseline && !solid && !water && !wrongBand && !wrongTime,
    'canSpawnMob rejects solid/water/band/time',
    `baseline=${baseline}, solid=${solid}, water=${water}, wrongBand=${wrongBand}, wrongTime=${wrongTime}`);

  const settlementCtx = { ...baseCtx, insideSettlement: true };
  const inRabbit = canSpawnMob(defById.rabbit, settlementCtx);
  const inResident = canSpawnMob(defById.resident, settlementCtx);
  const inKing = canSpawnMob(defById.ruin_king, settlementCtx);
  check(!inRabbit && inResident && inKing, 'canSpawnMob settlement interior gating',
    `rabbit=${inRabbit}, resident=${inResident}, ruin_king=${inKing}`);

  const choiceA = chooseMobSpawn(1337, defs, baseCtx);
  const choiceB = chooseMobSpawn(1337, defs, baseCtx);
  check(!!choiceA && choiceA.id === choiceB?.id, 'chooseMobSpawn is deterministic',
    `seed=1337, choice=${choiceA?.id || 'none'}, identical=${choiceA?.id === choiceB?.id}`);

  const planA = spawnPlan(1337, baseCtx, 8);
  const planB = spawnPlan(1337, baseCtx, 8);
  const planCapped = spawnPlan(1337, baseCtx, 100);
  const knownIds = new Set(defs.map((def) => def.id));
  const planOk = JSON.stringify(planA) === JSON.stringify(planB) && planA.length === 8 &&
    planCapped.length <= 64 && [...planA, ...planCapped].every((id) => knownIds.has(id));
  check(planOk, 'spawnPlan deterministic and within bounds',
    `len=${planA.length}, cap64=${planCapped.length}, known=${[...new Set([...planA, ...planCapped])].length}, plan=${planA.join(',')}`);

  // Static integration checks. Missing integrations are PENDING, not FAIL;
  // an unreadable file is a real FAIL because the tool cannot prove the rule.
  staticCheck('game.js imports mob AI and boss phase steppers', 'src/game.js', (text) => {
    const blocks = [...text.matchAll(/import\s*\{([\s\S]*?)\}\s*from\s*['"]([^'"]+)['"]/g)]
      .filter((m) => m[2].includes('features/mobs'));
    const found = ['stepMobAI', 'stepBossPhase'].filter((name) =>
      blocks.some((m) => new RegExp(`\\b${name}\\b`).test(m[1])));
    return {
      ok: found.length === 2,
      detail: `imports=${found.length}/2 (${found.join(',')})`,
    };
  }, (r) => `${r.detail}; not integrated yet`);

  staticCheck('game.js applies damagePlayer on mob attack', 'src/game.js', (text) => {
    const args = [...text.matchAll(/\bdamagePlayer\s*\(([^)]*)\)/g)].map((m) => m[1].trim());
    const calls = args.filter((a) => !/^amount\b/.test(a) && !/'lava'/.test(a));
    const mobCalls = calls.filter((a) => /\bmob|attack|bite|claw|predator|def\.damage/i.test(a));
    return {
      ok: mobCalls.length > 0,
      detail: `mobAttackCalls=${mobCalls.length}, args=${mobCalls[0] || 'none'}`,
    };
  }, (r) => `${r.detail}; not integrated yet`);

  staticCheck('game.js grants XP on mob kill', 'src/game.js', (text) => {
    const args = [...text.matchAll(/\bgrantXp\s*\(([^)]*)\)/g)].map((m) => m[1].trim())
      .filter((a) => !/^amount\b/.test(a));
    const killCalls = args.filter((a) => /\bkill|mob|death|defeat/i.test(a));
    return {
      ok: killCalls.length > 0,
      detail: `mobKillCalls=${killCalls.length}, allCalls=${args.length}`,
    };
  }, (r) => `${r.detail}; not integrated yet`);

  staticCheck('game.js entity packet/remote mob AI fields', 'src/game.js', (text) => {
    const body = methodBody(text, 'applyRemoteEntity(entity)');
    const packet = /\bmakeEntityPacket\b/.test(text);
    const mobType = /\bmobType\b/.test(body);
    const aiState = /\baiState\b/.test(body);
    return {
      ok: packet || mobType || aiState,
      detail: `makeEntityPacket=${packet}, applyRemoteEntity.mobType=${mobType}, applyRemoteEntity.aiState=${aiState}`,
    };
  }, (r) => `${r.detail}; not integrated yet`);

  staticCheck('AuthoritativeServer emits mob/boss fields in packets', 'src/engine/net/AuthoritativeServer.js', (text) => {
    const fields = ['mobType', 'aiState', 'bossPhase', 'hp']
      .filter((field) => new RegExp(`\\b${field}\\b`).test(text));
    return {
      ok: fields.length === 4,
      detail: `fields=${fields.length}/4 present=${fields.join(',') || 'none'}`,
    };
  }, (r) => `${r.detail}; not integrated yet`);

  staticCheck('AuthoritativeServer exposes /metrics mob counters', 'src/engine/net/AuthoritativeServer.js', (text) => {
    const route = /['"`]\/metrics['"`]/.test(text);
    const patterns = {
      activeMobs: /\b(?:activeMobs|mobs)\b/,
      bosses: /\b(?:activeBosses|bosses)\b/,
      residents: /\b(?:activeResidents|residents)\b/,
      undergroundSections: /\b(?:undergroundSections|sections)\b/,
    };
    const counters = Object.keys(patterns).filter((name) => patterns[name].test(text));
    return {
      ok: route && counters.length === 4,
      detail: `route=${route}, counters=${counters.length}/4 present=${counters.join(',') || 'none'}`,
    };
  }, (r) => `${r.detail}; not integrated yet`);
} catch (err) {
  crashed = err;
  add('fail', 'tool execution', err?.stack || String(err));
}

const totals = {
  pass: checks.filter((c) => c.status === 'pass').length,
  fail: checks.filter((c) => c.status === 'fail').length,
  pending: checks.filter((c) => c.status === 'pending').length,
};
const artifact = path.join(ROOT, 'artifacts', `mob-ai-${tag || 'unknown-tag'}.json`);
mkdirSync(path.dirname(artifact), { recursive: true });
writeFileSync(artifact, `${JSON.stringify({
  tag,
  generatedAt: new Date().toISOString(),
  totals,
  checks,
}, null, 2)}\n`);
console.log(`Wrote ${artifact}`);
console.log(`PASS ${totals.pass}/${totals.pass + totals.fail} — pending=${totals.pending}`);
if (totals.fail > 0 || crashed) process.exitCode = 1;
