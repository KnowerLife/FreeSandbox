import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSavePayload, selectSavedState } from '../src/world/storage.js';

const saved = {
  seed: 4242,
  changes: [['1,2,3', 'stone']],
  spawn: { x: 1, y: 2, z: 3 },
  selected: 'apple',
  inventory: { apple: 7 },
  survival: { health: 12, hunger: 9, oxygen: 4 },
  settings: { uiDensity: 'comfortable', sfxVolume: 0.25, muted: true },
  timeOfDay: 0.8,
  player: { x: 5, y: 6, z: 7, yaw: 1, pitch: 2 },
};

test('selectSavedState restores every saved field when the seed matches', () => {
  const restored = selectSavedState(saved, 4242);
  assert.equal(restored.useSaved, true);
  assert.equal(restored.seed, 4242);
  assert.deepEqual(restored.changes, saved.changes);
  assert.deepEqual(restored.spawn, saved.spawn);
  assert.equal(restored.selected, 'apple');
  assert.deepEqual(restored.inventory, { apple: 7 });
  assert.deepEqual(restored.survival, saved.survival);
  assert.deepEqual(restored.settings, saved.settings);
  assert.equal(restored.timeOfDay, 0.8);
  assert.deepEqual(restored.player, saved.player);
});

test('selectSavedState never reads saved fields from the boolean decision', () => {
  const restored = selectSavedState(saved, 9999);
  assert.equal(restored.useSaved, false);
  assert.equal(restored.seed, 9999);
  for (const key of ['changes', 'spawn', 'selected', 'inventory', 'survival', 'settings', 'timeOfDay', 'player']) {
    assert.equal(restored[key], undefined, `${key} must not leak into a new world`);
  }
});

test('selectSavedState accepts a seedless load as a save restore', () => {
  const restored = selectSavedState(saved, undefined);
  assert.equal(restored.useSaved, true);
  assert.equal(restored.settings.uiDensity, 'comfortable');
});

test('buildSavePayload writes survival state into the save', () => {
  const payload = buildSavePayload(saved);
  assert.deepEqual(payload.survival, {
    health: 12,
    hunger: 9,
    oxygen: 4,
    dead: false,
    fallStartY: null,
    respawnPoint: null,
  });
  const restored = selectSavedState(payload, 4242);
  assert.equal(restored.survival.hunger, 9);
  assert.equal(restored.survival.health, 12);
});
