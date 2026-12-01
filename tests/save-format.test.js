import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSave, normalizeEquipment, buildSavePayload, SAVE_SCHEMA_VERSION } from '../src/world/storage.js';

globalThis.window = globalThis;
globalThis.localStorage = { _m:new Map(), getItem(k){return this._m.has(k)?this._m.get(k):null;}, setItem(k,v){this._m.set(k,String(v));}, removeItem(k){this._m.delete(k);} };
globalThis.document = { createElement: () => ({ click(){} }), body: { appendChild(){} } };
globalThis.Blob = class Blob { constructor(parts){ this.parts=parts; } };
globalThis.URL = { createObjectURL:()=> 'blob:x', revokeObjectURL(){} };

test('normalizeSave migrates v1 object changes to the v4 array format', () => {
  const d = normalizeSave({ version:1, seed:123, changes:{'1,2,3':null,'1,2,4':'stone'} });
  assert.equal(d.version, SAVE_SCHEMA_VERSION);
  assert.equal(SAVE_SCHEMA_VERSION, 4);
  assert.ok(Array.isArray(d.changes));
  assert.deepEqual(d.changes.find(c=>c[0]==='1,2,3'), ['1,2,3',0]);
});

test('normalizeSave migrates v2/v3 to v4 without shifting coordinates', () => {
  const v2 = normalizeSave({ version:2, seed:7, changes:[['0,-4,0','deepstone'], ['0,0,0',0]] });
  assert.equal(v2.version, 4);
  assert.deepEqual(v2.changes, [['0,-4,0','deepstone'], ['0,0,0',0]]);
  assert.equal(v2.minY, -32);
  assert.equal(v2.maxY, 24);

  const v3 = normalizeSave({ version:3, seed:8, changes:[['2,5,1','stone_bricks']], xp:450, level:3 });
  assert.equal(v3.version, 4);
  assert.deepEqual(v3.changes, [['2,5,1','stone_bricks']]);
  assert.equal(v3.xp, 450);
  assert.equal(v3.level, 3);
});

test('v4 saves normalize equipment and settlement overrides with safe defaults', () => {
  const d = normalizeSave({
    version: 4, seed: 9, minY: -32, maxY: 24,
    changes: [], equipment: { head: 'iron_helmet', weapon: { id: 'diamond_sword' }, feet: null },
    xp: -7, level: 0, settlementOverrides: { '0,0': { type: 'town' } },
  });
  assert.equal(d.equipment.slots.head?.id, 'iron_helmet');
  assert.equal(d.equipment.slots.chest, null);
  assert.equal(d.equipment.slots.legs, null);
  assert.equal(d.equipment.slots.feet, null);
  assert.equal(d.equipment.slots.weapon?.id, 'diamond_sword');
  assert.equal(d.equipment.slots.tool, null);
  assert.equal(d.equipment.xp, 0);
  assert.equal(d.equipment.level, 1);
  assert.equal(d.xp, 0);
  assert.equal(d.level, 1);
  assert.deepEqual(d.settlementOverrides, { '0,0': { type: 'town' } });
  assert.deepEqual(normalizeEquipment(['bad']), {
    slots: { head: null, chest: null, legs: null, feet: null, weapon: null, tool: null },
    xp: 0, level: 1,
  });
});

test('buildSavePayload writes every v4 field and survives a save/load round-trip', () => {
  const payload = buildSavePayload({
    seed: 1337, selected: 'stone', player: { x: 1, y: 2, z: 3 },
    spawn: { x: 4, y: 5, z: 6 }, changes: new Map([['0,-1,0', 'deepstone']]),
    settings: { quality: 'low' }, timeOfDay: 0.25, inventory: { stone: 4 },
    equipment: { head: 'iron_chest', weapon: 'iron_sword' }, xp: 225, level: 2,
    settlementOverrides: { '1,0': { type: 'city' } },
  });
  assert.equal(payload.version, 4);
  assert.equal(payload.minY, -32);
  assert.equal(payload.maxY, 24);
  assert.deepEqual(payload.changes, [['0,-1,0', 'deepstone']]);
  const restored = normalizeSave(JSON.parse(JSON.stringify(payload)));
  assert.equal(restored.seed, 1337);
  assert.equal(restored.equipment.slots.weapon?.id, 'iron_sword');
  assert.equal(restored.xp, 225);
  assert.deepEqual(restored.settlementOverrides, { '1,0': { type: 'city' } });
});
