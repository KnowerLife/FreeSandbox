import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSurvivalState,
  tickSurvival,
  applyDamage,
  feed,
  setRespawnPoint,
  serializeSurvival,
  deserializeSurvival,
  MAX_HEALTH,
  MAX_HUNGER,
  MAX_OXYGEN,
} from '../src/engine/sim/Survival.js';

const baseCtx = (overrides = {}) => ({
  y: 10,
  onGround: true,
  inWater: false,
  submerged: false,
  sprinting: false,
  moving: false,
  fallDamage: true,
  ...overrides,
});

// Break caught: a new game starts at full stats or the save round trip loses
// survival state.
test('survival state has sane defaults and survives a save round trip', () => {
  const state = createSurvivalState();
  assert.equal(state.health, MAX_HEALTH);
  assert.equal(state.hunger, MAX_HUNGER);
  assert.equal(state.oxygen, MAX_OXYGEN);
  setRespawnPoint(state, { x: 3, y: 64, z: -7 });
  const restored = deserializeSurvival(serializeSurvival(state));
  assert.deepEqual(restored.respawnPoint, { x: 3, y: 64, z: -7 });
  assert.equal(restored.health, MAX_HEALTH);
});

// Break caught: hunger never drains, so food is meaningless.
test('hunger drains over time and faster while sprinting', () => {
  const idle = createSurvivalState();
  const sprinting = createSurvivalState();
  for (let i = 0; i < 60; i++) {
    tickSurvival(idle, 1 / 60, baseCtx());
    tickSurvival(sprinting, 1 / 60, baseCtx({ sprinting: true, moving: true }));
  }
  assert.ok(idle.hunger < MAX_HUNGER, 'hunger must drain while idle');
  assert.ok(sprinting.hunger < idle.hunger, 'sprinting must drain more hunger');
  assert.ok(idle.hunger > MAX_HUNGER - 1, 'drain must stay gentle');
});

// Break caught: starvation has no consequence, or a well-fed player never heals.
test('starvation damages health and a well-fed player regenerates slowly', () => {
  const starving = createSurvivalState({ hunger: 0 });
  for (let i = 0; i < 60; i++) tickSurvival(starving, 1 / 60, baseCtx());
  assert.ok(starving.health < MAX_HEALTH, 'starvation must hurt');

  const healing = createSurvivalState({ health: 10, hunger: MAX_HUNGER });
  for (let i = 0; i < 60; i++) tickSurvival(healing, 1 / 60, baseCtx());
  assert.ok(healing.health > 10, 'well-fed player must regenerate');
  assert.ok(healing.health <= MAX_HEALTH);
});

// Break caught: drowning is impossible or oxygen never refills.
test('oxygen drains underwater, recovers in air, and drowning hurts', () => {
  const state = createSurvivalState();
  const events = [];
  for (let i = 0; i < 60 * 15; i++) events.push(...tickSurvival(state, 1 / 60, baseCtx({ submerged: true, inWater: true })));
  assert.equal(state.oxygen, 0);
  assert.ok(state.health < MAX_HEALTH, 'drowning must hurt');
  const before = state.health;
  for (let i = 0; i < 60; i++) tickSurvival(state, 1 / 60, baseCtx());
  assert.ok(state.oxygen > 0, 'oxygen must refill in air');
  assert.ok(state.health >= before, 'health must not keep dropping in air');
});

// Break caught: every step is lethal, or the fall-damage toggle is ignored.
test('fall damage applies only above the safe drop and honours the toggle', () => {
  const safe = createSurvivalState();
  tickSurvival(safe, 1 / 60, baseCtx({ y: 20, onGround: false }));
  tickSurvival(safe, 1 / 60, baseCtx({ y: 17, onGround: true }));
  assert.equal(safe.health, MAX_HEALTH, 'short drops must be safe');

  const hurt = createSurvivalState();
  const events = tickSurvival(hurt, 1 / 60, baseCtx({ y: 30, onGround: true }));
  // A fresh state has no recorded fall, so simulate the airborne frames first.
  const falling = createSurvivalState();
  tickSurvival(falling, 1 / 60, baseCtx({ y: 30, onGround: false }));
  const landed = tickSurvival(falling, 1 / 60, baseCtx({ y: 20, onGround: true }));
  assert.ok(falling.health < MAX_HEALTH, 'long drops must hurt');
  assert.ok(landed.includes('fallDamage'), 'fall damage must emit an event');
  assert.deepEqual(events, [], 'landing without a recorded fall must not hurt');

  const disabled = createSurvivalState();
  tickSurvival(disabled, 1 / 60, baseCtx({ y: 30, onGround: false, fallDamage: false }));
  tickSurvival(disabled, 1 / 60, baseCtx({ y: 20, onGround: true, fallDamage: false }));
  assert.equal(disabled.health, MAX_HEALTH, 'toggle must disable fall damage');
});

// Break caught: feeding or direct damage can push stats out of range.
test('feed and applyDamage clamp to valid ranges', () => {
  const state = createSurvivalState({ health: 1, hunger: 19 });
  feed(state, 10);
  assert.equal(state.hunger, MAX_HUNGER);
  applyDamage(state, 999, 'test');
  assert.equal(state.health, 0);
  assert.equal(state.dead, true);
});
