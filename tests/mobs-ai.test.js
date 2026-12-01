import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NEW_MOB_TYPES, MOB_ROLES, MOB_BANDS, getMobDef, allMobDefs,
} from '../src/features/mobs/defs.js';
import { AI_STATES, createMobAI, stepMobAI, damageMob } from '../src/features/mobs/fsm.js';
import { createBossState, stepBossPhase, bossDrops } from '../src/features/mobs/bosses.js';
import { canSpawnMob, chooseMobSpawn, spawnPlan } from '../src/features/mobs/spawner.js';

const REQUIRED_IDS = [
  'rabbit', 'chicken', 'horse', 'wolf', 'bear', 'fox', 'zombie', 'skeleton',
  'spider', 'bat', 'cave_slime', 'cave_spider', 'wraith', 'deep_guardian',
  'ruin_king', 'resident',
];

const fixedRng = () => 0.5;
const worldOpen = { isSolid: () => false };
const HEX = /^#[0-9a-f]{6}$/i;

function spawnCtx(overrides = {}) {
  return {
    biome: 'plains', y: 0, band: MOB_BANDS.SURFACE, timeOfDay: 0.5,
    isSolid: false, isWater: false, distanceToPlayer: 20,
    insideSettlement: false, capCurrent: 0, capMax: 10,
    ...overrides,
  };
}

test('test_mobs_defs_required_ids_and_role_coverage_present', () => {
  // Arrange
  const defs = allMobDefs();

  // Act
  const ids = Object.keys(NEW_MOB_TYPES);
  const roles = new Set(defs.map((def) => def.role));

  // Assert
  assert.ok(ids.length >= 14, `expected at least 14 new mobs, got ${ids.length}`);
  for (const id of REQUIRED_IDS) assert.ok(Object.hasOwn(NEW_MOB_TYPES, id), `missing ${id}`);
  for (const role of Object.values(MOB_ROLES)) assert.ok(roles.has(role), `no mob with role ${role}`);
  assert.equal(defs.filter((def) => def.role === MOB_ROLES.BOSS).length, 2, 'expected exactly two bosses');
  assert.equal(getMobDef('nope'), null, 'unknown ids must not resolve');
  assert.equal(getMobDef('wolf').id, 'wolf', 'known ids must resolve');
});

test('test_mobs_defs_shape_validation_face_palette_and_boss_phases', () => {
  // Arrange
  const patterns = new Set(['plain', 'head', 'leg', 'light', 'muzzle', 'slime', 'wool', 'feather', 'spotted']);
  const times = new Set(['day', 'night', 'always']);

  // Act / Assert
  for (const [id, def] of Object.entries(NEW_MOB_TYPES)) {
    assert.equal(def.id, id, `${id} id mismatch`);
    assert.equal(typeof def.name, 'string');
    assert.ok(def.weight > 0, `${id} weight must be positive`);
    assert.ok(Array.isArray(def.biomes) && def.biomes.length > 0, `${id} needs biomes`);
    assert.ok(def.speed > 0 && def.scale > 0, `${id} needs positive speed/scale`);
    assert.ok(def.turnMin <= def.turnMax, `${id} turn range is inverted`);
    assert.ok(def.hopChance >= 0 && def.hopChance <= 1 && def.hopImpulse >= 0, `${id} hop values invalid`);
    assert.ok(def.chaseRadius >= 0 && def.chaseSpeed >= 0, `${id} chase values invalid`);
    assert.equal(typeof def.coat, 'string');
    assert.ok(Object.values(MOB_ROLES).includes(def.role), `${id} role invalid`);
    assert.ok(Object.values(MOB_BANDS).includes(def.band), `${id} band invalid`);
    assert.ok(times.has(def.activeTime), `${id} activeTime invalid`);
    assert.ok(def.health > 0 && def.damage >= 0 && def.xp >= 0, `${id} combat values invalid`);
    assert.ok(Array.isArray(def.drops) && def.drops.length > 0, `${id} needs drops`);
    for (const entry of def.drops) {
      assert.equal(typeof entry.id, 'string');
      assert.ok(entry.chance >= 0 && entry.chance <= 1 && entry.count >= 1, `${id} drop invalid`);
    }
    assert.ok(Array.isArray(def.body) && def.body.length >= 2, `${id} needs voxel parts`);
    for (const bodyPart of def.body) {
      assert.equal(typeof bodyPart.name, 'string');
      assert.equal(bodyPart.size.length, 3);
      assert.equal(bodyPart.pos.length, 3);
      assert.ok(patterns.has(bodyPart.pattern), `${id} uses unknown pattern ${bodyPart.pattern}`);
    }
    assert.equal(def.face.length, 16, `${id} face needs 16 rows`);
    assert.ok(def.face.every((row) => row.length === 16), `${id} face rows must be 16 chars`);
    assert.ok(def.face.join('').split('').every((ch) => Object.hasOwn(def.palette, ch)), `${id} face uses missing palette key`);
    assert.ok(Object.values(def.palette).every((color) => HEX.test(color)), `${id} palette must be pixel-friendly hex`);
  }
  assert.deepEqual(AI_STATES, ['idle', 'wander', 'alert', 'chase', 'attack', 'flee', 'return', 'schedule', 'phase']);

  for (const id of ['deep_guardian', 'ruin_king']) {
    const boss = getMobDef(id);
    assert.ok(boss.telegraphMs >= 600 && boss.telegraphMs <= 1000, `${id} telegraph must be 0.6-1.0s`);
    assert.ok(boss.phases.length >= 2, `${id} needs multiple phases`);
  }
  assert.equal(getMobDef('deep_guardian').phases.length, 3);
  assert.equal(getMobDef('ruin_king').phases.length, 2);
});

test('test_mobs_fsm_hostile_idle_wander_alert_chase_attack', () => {
  // Arrange: a night-active hostile with an injected deterministic player view.
  const def = getMobDef('zombie');
  const ai = createMobAI(def, 7, 'zombie-1');
  ai.timer = 0;
  ai.lastPos = { x: 0, y: 0, z: 0 };
  const ctx = {
    timeOfDay: 0.9, player: { x: 5, y: 0, z: 0 }, canSee: true, distance: 5,
    rng: fixedRng, world: worldOpen, pos: { x: 0, y: 0, z: 0 },
  };
  assert.equal(ai.state, 'idle');

  // Act
  stepMobAI(ai, def, { ...ctx, canSee: false }, 0.016);
  const afterWander = ai.state;
  stepMobAI(ai, def, ctx, 0.016);
  const afterAlert = ai.state;
  stepMobAI(ai, def, ctx, 0.3);
  const afterChase = ai.state;
  const intent = stepMobAI(ai, def, { ...ctx, distance: 1.2 }, 0.016);

  // Assert
  assert.equal(afterWander, 'wander');
  assert.equal(afterAlert, 'alert');
  assert.equal(afterChase, 'chase');
  assert.equal(ai.state, 'attack');
  assert.equal(intent.attack, true, 'attack intent must fire once cooldown is clear');
  assert.ok(ai.cooldown > 0, 'attack must start the cooldown');
});

test('test_mobs_fsm_passive_damage_causes_flee', () => {
  // Arrange
  const def = getMobDef('rabbit');
  const ai = createMobAI(def, 11, 'rabbit-1');
  const ctx = {
    timeOfDay: 0.5, player: { x: 2, y: 0, z: 0 }, canSee: true, distance: 2,
    rng: () => 0.4, world: worldOpen, pos: { x: 0, y: 0, z: 0 },
  };

  // Act
  const damaged = damageMob(ai, 1);
  const intent = stepMobAI(ai, def, ctx, 0.016);

  // Assert
  assert.equal(damaged.died, false);
  assert.equal(ai.state, 'flee');
  assert.ok(intent.vx < 0, 'rabbit must move away from the player on x');
  assert.equal(intent.attack, false, 'passive mobs never attack');
});

test('test_mobs_fsm_damage_can_kill_and_stop_the_ai', () => {
  // Arrange
  const def = getMobDef('zombie');
  const ai = createMobAI(def, 3, 'zombie-dead');
  const ctx = {
    timeOfDay: 0.9, player: { x: 1, y: 0, z: 0 }, canSee: true, distance: 1,
    rng: fixedRng, world: worldOpen, pos: { x: 0, y: 0, z: 0 },
  };

  // Act
  const result = damageMob(ai, def.health + 1);
  const intent = stepMobAI(ai, def, ctx, 0.5);

  // Assert
  assert.equal(result.died, true);
  assert.equal(ai.alive, false);
  assert.equal(ai.hp, 0);
  assert.deepEqual(intent, { vx: 0, vz: 0, jump: false, attack: false, telegraph: false });
});

test('test_mobs_fsm_resident_uses_schedule_state', () => {
  // Arrange
  const def = getMobDef('resident');
  const ai = createMobAI(def, 5, 'resident-1');
  const ctx = {
    timeOfDay: 0.5, rng: fixedRng, world: worldOpen,
    pos: { x: 0, y: 0, z: 0 }, settlementTarget: { x: 6, z: 8 },
    player: { x: 2, y: 0, z: 0 }, canSee: true, distance: 2,
  };

  // Act
  const intent = stepMobAI(ai, def, ctx, 0.1);

  // Assert
  assert.equal(ai.state, 'schedule');
  assert.deepEqual(ai.target, { x: 6, z: 8 });
  assert.ok(intent.vx > 0 && intent.vz > 0, 'resident walks toward its schedule target');
  assert.equal(intent.attack, false);
});

test('test_mobs_fsm_underground_mob_is_bounded_to_its_band', () => {
  // Arrange
  const def = getMobDef('cave_slime');
  const ai = createMobAI(def, 9, 'slime-1');
  const outside = {
    timeOfDay: 0.5, rng: fixedRng, world: worldOpen,
    pos: { x: 0, y: 0, z: 0 }, player: { x: 6, y: 0, z: 0 },
    canSee: true, distance: 6,
  };

  // Act
  const intent = stepMobAI(ai, def, outside, 0.1);

  // Assert
  assert.equal(intent.vx, 0, 'cave slime outside the deep band must not move horizontally');
  assert.equal(intent.vz, 0);
  assert.equal(intent.jump, false);
  assert.equal(ai.state, 'return');
});

test('test_mobs_boss_telegraph_precedes_attack_within_one_second', () => {
  // Arrange
  const def = getMobDef('deep_guardian');
  const state = createBossState(def, 'guardian-1');
  assert.equal(state.phaseCount, 3);
  assert.equal(createBossState(getMobDef('ruin_king'), 'king-1').phaseCount, 2);

  // Act
  let telegraphSeen = false;
  let attackSeen = false;
  let telegraphMs = 0;
  for (let i = 0; i < 40; i++) {
    const result = stepBossPhase(state, { hp: def.health }, 0.1);
    if (result.telegraph && !telegraphSeen) {
      telegraphSeen = true;
      telegraphMs = 0;
    }
    if (telegraphSeen) telegraphMs += 100;
    if (result.attack) {
      attackSeen = true;
      break;
    }
  }

  // Assert
  assert.equal(telegraphSeen, true, 'boss must telegraph before hitting');
  assert.equal(attackSeen, true, 'boss attack must resolve');
  assert.ok(telegraphMs >= 600 && telegraphMs <= 1000, `telegraph lasted ${telegraphMs}ms`);
});

test('test_mobs_boss_hp_thresholds_and_timers_change_phase', () => {
  // Arrange
  const def = getMobDef('deep_guardian');
  const byHp = createBossState(def, 'guardian-hp');
  byHp.timer = 100000; // isolate the hp-threshold path from the timer path
  const byTimer = createBossState(def, 'guardian-timer');
  byTimer.timer = 100;

  // Act
  const hpFirst = stepBossPhase(byHp, { hp: def.health * 0.5 }, 0.016);
  const phaseAfterFirst = byHp.phase;
  const hpSecond = stepBossPhase(byHp, { hp: def.health * 0.2 }, 0.016);
  const phaseAfterSecond = byHp.phase;
  const timerStep = stepBossPhase(byTimer, { hp: def.health }, 0.2);

  // Assert
  assert.equal(hpFirst.phaseChanged, true);
  assert.equal(phaseAfterFirst, 2);
  assert.equal(hpSecond.phaseChanged, true);
  assert.equal(phaseAfterSecond, 3);
  assert.equal(timerStep.phaseChanged, true);
  assert.equal(byTimer.phase, 2);
});

test('test_mobs_fsm_boss_exposes_telegraph_and_attack_intents', () => {
  // Arrange
  const def = getMobDef('deep_guardian');
  const ai = createMobAI(def, 21, 'guardian-fsm');
  const ctx = {
    timeOfDay: 0.5, rng: fixedRng, world: worldOpen,
    pos: { x: 0, y: -28, z: 0 }, player: { x: 8, y: -28, z: 0 },
    canSee: true, distance: 8,
  };

  // Act
  let telegraphSeen = false;
  let attackSeen = false;
  for (let i = 0; i < 40; i++) {
    const intent = stepMobAI(ai, def, ctx, 0.1);
    if (intent.telegraph) telegraphSeen = true;
    if (intent.attack) {
      attackSeen = true;
      break;
    }
  }

  // Assert
  assert.equal(ai.state, 'phase');
  assert.equal(telegraphSeen, true, 'boss FSM must surface the telegraph intent');
  assert.equal(attackSeen, true, 'boss FSM must surface the resolved attack intent');
});

test('test_mobs_boss_drops_are_deterministic_and_phase_aware', () => {
  // Arrange
  const def = getMobDef('deep_guardian');
  const sequence = () => {
    const values = [0.1, 0.4, 0.9, 0.2, 0.5, 0.7];
    let i = 0;
    return () => values[Math.min(i++, values.length - 1)];
  };

  // Act
  const first = bossDrops(def, 1, sequence());
  const second = bossDrops(def, 1, sequence());
  const finalPhase = bossDrops(def, 3, sequence());

  // Assert
  assert.deepEqual(second, first, 'same rng sequence must give the same drops');
  assert.ok(first.some((drop) => drop.id === 'diamond'), 'guardian must drop diamond');
  assert.ok(finalPhase.some((drop) => drop.id === 'diamond_armor'), 'final phase adds the armor reward');
});

test('test_mobs_can_spawn_rejects_solid_water_and_respects_caps', () => {
  // Arrange
  const zombie = getMobDef('zombie');
  const night = spawnCtx({ timeOfDay: 0.9 });

  // Act / Assert
  assert.equal(canSpawnMob(zombie, night), true, 'baseline night spawn is valid');
  assert.equal(canSpawnMob(zombie, { ...night, isSolid: true }), false, 'solid cells are rejected');
  assert.equal(canSpawnMob(zombie, { ...night, isWater: true }), false, 'water cells are rejected');
  assert.equal(canSpawnMob(zombie, { ...night, capCurrent: 10, capMax: 10 }), false, 'mob cap is respected');
  assert.equal(canSpawnMob(zombie, { ...night, distanceToPlayer: 1 }), false, 'spawns must keep away from the player');
});

test('test_mobs_can_spawn_respects_band_and_time_of_day', () => {
  // Arrange
  const bat = getMobDef('bat');
  const caveSlime = getMobDef('cave_slime');
  const wraith = getMobDef('wraith');
  const zombie = getMobDef('zombie');

  // Act / Assert
  assert.equal(canSpawnMob(bat, spawnCtx({ y: -5, band: 'shallow' })), true);
  assert.equal(canSpawnMob(bat, spawnCtx()), false, 'cave bats cannot spawn on the surface');
  assert.equal(canSpawnMob(caveSlime, spawnCtx({ y: -18, band: 'deep' })), true);
  assert.equal(canSpawnMob(caveSlime, spawnCtx({ y: -5, band: 'shallow' })), false, 'deep mobs stay in the deep band');
  assert.equal(canSpawnMob(wraith, spawnCtx()), false, 'night-only mobs are absent by day');
  assert.equal(canSpawnMob(wraith, spawnCtx({ timeOfDay: 0.9 })), true);
  assert.equal(canSpawnMob(zombie, spawnCtx()), false);
  assert.equal(canSpawnMob(zombie, spawnCtx({ timeOfDay: 0.9 })), true);
});

test('test_mobs_can_spawn_residents_and_bosses_respect_settlement_and rarity', () => {
  // Arrange
  const resident = getMobDef('resident');
  const king = getMobDef('ruin_king');
  const guardian = getMobDef('deep_guardian');
  const zombie = getMobDef('zombie');
  const settlement = spawnCtx({ band: 'settlement', y: 0, insideSettlement: true });

  // Act / Assert
  assert.equal(canSpawnMob(resident, settlement), true);
  assert.equal(canSpawnMob(resident, spawnCtx()), false, 'residents only live in settlements');
  assert.equal(canSpawnMob(king, settlement), true, 'ruin king belongs in settlement ruins');
  assert.equal(canSpawnMob(king, spawnCtx()), false);
  assert.equal(canSpawnMob(zombie, { ...spawnCtx(), band: 'surface', insideSettlement: true }), false);
  assert.equal(canSpawnMob(guardian, spawnCtx({ y: -28, band: 'core' })), true);
  assert.equal(canSpawnMob(guardian, spawnCtx()), false, 'core boss cannot spawn on the surface');
  assert.equal(canSpawnMob(guardian, spawnCtx({ y: -28, band: 'core', rareRoll: 0.9 })), false, 'bosses are rare');
  assert.equal(canSpawnMob(guardian, spawnCtx({ y: -28, band: 'core', rareRoll: 0.01 })), true);
});

test('test_mobs_choose_mob_spawn_filters_by_biome_band_and_time', () => {
  // Arrange
  const ctx = spawnCtx({ timeOfDay: 0.9 });
  const nightSurface = ['zombie', 'skeleton', 'spider', 'wraith', 'wolf', 'bear', 'fox'];

  // Act / Assert
  for (let i = 0; i < 80; i++) {
    const def = chooseMobSpawn(31, allMobDefs(), ctx, fixedRng);
    assert.ok(def, 'a valid spawn context must produce a mob');
    assert.ok(nightSurface.includes(def.id), `night surface got ${def.id}`);
  }
  assert.equal(chooseMobSpawn(31, allMobDefs(), spawnCtx({ isSolid: true }), fixedRng), null);
  assert.equal(chooseMobSpawn(31, [], ctx, fixedRng), null);
});

test('test_mobs_spawn_plan_is_deterministic_for_a_seed', () => {
  // Arrange
  const ctx = spawnCtx({ capCurrent: 0, capMax: 6 });

  // Act
  const first = spawnPlan(4242, ctx, 6);
  const second = spawnPlan(4242, ctx, 6);

  // Assert
  assert.deepEqual(second, first, 'same seed and context must give the same batch');
  assert.equal(first.length, 6);
  assert.ok(first.every((id) => getMobDef(id)), `unknown spawn id in ${first.join(',')}`);
  assert.deepEqual(spawnPlan(4242, ctx, 0), [], 'zero count gives an empty batch');
});
