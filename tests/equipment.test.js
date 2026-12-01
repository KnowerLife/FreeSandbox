import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EQUIP_SLOTS,
  TIERS,
  ENCHANTMENTS,
  ITEMS,
  itemId,
  makeItem,
  parseItemId,
  itemIconPixels,
} from '../src/features/equipment/items.js';
import {
  createEquipmentState,
  xpForLevel,
  levelForXp,
  addXp,
  canEquip,
  equip,
  unequip,
  totalStats,
  applyDurability,
  repairCost,
  repair,
  enchantCost,
  enchant,
  miningSpeedFor,
  damageFor,
  serializeEquipment,
  deserializeEquipment,
} from '../src/features/equipment/rules.js';

const near = (a, b) => Math.abs(a - b) < 1e-9;

test('registry generates every slot/tier item with parseable ids and scaling stats', () => {
  assert.equal(EQUIP_SLOTS.length, 6);
  assert.equal(TIERS.length, 9);
  assert.equal(Object.keys(ITEMS).length, 54);
  assert.ok(TIERS.some((t) => t.id === 'crystal'));
  assert.ok(TIERS.some((t) => t.id === 'pine'));
  assert.ok(TIERS.some((t) => t.id === 'sandstone'));
  assert.ok(TIERS.some((t) => t.id === 'cactus'));
  for (const tier of TIERS) {
    for (const slot of EQUIP_SLOTS) {
      const item = ITEMS[itemId(slot, tier.id)];
      assert.ok(item, `${tier.id}_${slot} missing`);
      assert.deepEqual(parseItemId(item.id), { slot, tier: tier.id });
      assert.equal(item.durability, tier.durability);
      assert.equal(item.levelReq, tier.levelReq);
      assert.equal(item.setId, tier.id);
      assert.equal(item.weight, tier.weight);
      const rank = tier.rank;
      assert.equal(item.stats.defense, ['head', 'chest', 'legs', 'feet'].includes(slot) ? rank * 2 : 0);
      assert.equal(item.stats.damage, slot === 'weapon' ? rank * 2 : 0);
      assert.equal(item.stats.miningSpeed, slot === 'tool' ? 1 + 0.5 * rank : 0);
    }
  }
  assert.equal(parseItemId('not-an-item'), null);
  assert.equal(parseItemId('wood_nope'), null);
  assert.equal(ITEMS.iron_chest.stats.defense, 6);
  assert.equal(ITEMS.diamond_weapon.stats.damage, 10);
  assert.equal(ITEMS.diamond_tool.stats.miningSpeed, 3.5);
});

test('enchantment definitions stay slot-scoped and capped at level 3', () => {
  assert.deepEqual(Object.keys(ENCHANTMENTS).sort(), ['efficiency', 'protection', 'sharpness', 'unbreaking']);
  for (const def of Object.values(ENCHANTMENTS)) assert.equal(def.maxLevel, 3);
  assert.deepEqual(ENCHANTMENTS.unbreaking.slots, EQUIP_SLOTS);
  assert.deepEqual(ENCHANTMENTS.sharpness.slots, ['weapon']);
  assert.deepEqual(ENCHANTMENTS.efficiency.slots, ['tool']);
});

test('pixel icons are 16x16, hex-only and deterministic per slot/tier', () => {
  const rows = itemIconPixels('chest', 'iron');
  assert.equal(rows.length, 16);
  assert.ok(rows.every((row) => row.length === 16));
  const colors = rows.flat();
  assert.ok(colors.every((color) => /^#[0-9a-f]{6}$/i.test(color)));
  assert.deepEqual(itemIconPixels('chest', 'iron'), rows);
  assert.notDeepEqual(itemIconPixels('chest', 'wood'), rows);
  assert.notDeepEqual(itemIconPixels('weapon', 'iron'), rows);
});

test('equip and unequip round-trip items and return the replaced piece', () => {
  const state = addXp(createEquipmentState(), 900); // level 4 unlocks iron
  assert.deepEqual(Object.keys(state.slots), EQUIP_SLOTS);
  const ironChest = makeItem('chest', 'iron');
  const result = equip(state, ironChest);
  assert.equal(result.ok, true);
  assert.equal(result.previous, null);
  assert.deepEqual(result.state.slots.chest, ironChest);
  assert.equal(state.slots.chest, null, 'input state must not mutate');

  const stoneChest = makeItem('chest', 'stone');
  const replaced = equip(result.state, stoneChest);
  assert.equal(replaced.ok, true);
  assert.deepEqual(replaced.previous, ironChest);
  assert.deepEqual(replaced.state.slots.chest, stoneChest);

  const removed = unequip(replaced.state, 'chest');
  assert.deepEqual(removed.item, stoneChest);
  assert.equal(removed.state.slots.chest, null);
  assert.deepEqual(unequip(removed.state, 'chest').item, null);
});

test('equipment rejects invalid shapes and items above the player level', () => {
  const state = createEquipmentState();
  assert.equal(canEquip(state, { slot: 'head', tier: 'wood' }).ok, false);
  assert.equal(canEquip(state, { ...makeItem('head', 'wood'), id: 'stone_head' }).ok, false);
  assert.equal(canEquip(state, { ...makeItem('head', 'wood'), durability: 999 }).ok, false);

  const diamondHelm = makeItem('head', 'diamond');
  const denied = equip(state, diamondHelm);
  assert.equal(denied.ok, false);
  assert.match(denied.reason, /level 8/);
  assert.equal(denied.state.slots.head, null);

  const levelEight = addXp(state, 4900);
  assert.equal(levelEight.level, 8);
  assert.equal(equip(levelEight, diamondHelm).ok, true);
});

test('durability costs are deterministic with an injected rng and break at zero', () => {
  const plain = equip(createEquipmentState(), makeItem('weapon', 'wood')).state;
  assert.equal(applyDurability(plain, 'weapon', 1, () => 0).slots.weapon.durability, 39,
    'no unbreaking means rng cannot save durability');

  const unbreakingOne = equip(createEquipmentState(), makeItem('weapon', 'wood', { unbreaking: 1 })).state;
  assert.equal(applyDurability(unbreakingOne, 'weapon', 1, () => 0).slots.weapon.durability, 40);
  assert.equal(applyDurability(unbreakingOne, 'weapon', 1, () => 0.99).slots.weapon.durability, 39);

  const unbreakingThree = equip(addXp(createEquipmentState(), 4900), makeItem('weapon', 'diamond', { unbreaking: 3 })).state;
  assert.equal(applyDurability(unbreakingThree, 'weapon', 1, () => 0.5).slots.weapon.durability, 300);
  assert.equal(applyDurability(unbreakingThree, 'weapon', 1, () => 0.7).slots.weapon.durability, 299);

  const nearlyBroken = equip(createEquipmentState(), makeItem('weapon', 'wood', {}, 1)).state;
  assert.equal(applyDurability(nearlyBroken, 'weapon', 1, () => 0.99).slots.weapon, null);
  assert.equal(nearlyBroken.slots.weapon.durability, 1, 'input state must not mutate');
});

test('repair costs use tier resources (gold uses diamond) and restore full durability', () => {
  const chest = makeItem('chest', 'wood', {}, 12);
  const cost = repairCost(chest);
  assert.deepEqual(cost, { resource: 'wood', amount: 4 });
  assert.equal(cost.cost, 4, 'read-only alias is available to callers');
  assert.deepEqual(repairCost(makeItem('chest', 'gold', {}, 1)), { resource: 'diamond', amount: 10 });

  const state = equip(createEquipmentState(), chest).state;
  const denied = repair(state, 'chest', { wood: 3 });
  assert.equal(denied.ok, false);
  assert.match(denied.reason, /4 wood/);
  assert.equal(denied.state.slots.chest.durability, 12);

  const fixed = repair(state, 'chest', { wood: 4 });
  assert.equal(fixed.ok, true);
  assert.equal(fixed.state.slots.chest.durability, 40);
  assert.equal(state.slots.chest.durability, 12, 'input state must not mutate');
  assert.equal(repair(fixed.state, 'chest', { wood: 4 }).ok, false);
});

test('enchanting enforces slot limits, max levels, xp and resources', () => {
  const state = equip(addXp(createEquipmentState(), 1000), makeItem('weapon', 'wood')).state;
  assert.deepEqual(enchantCost(state.slots.weapon, 'sharpness', 1), { xp: 40, resources: { wood: 2 } });

  const first = enchant(state, 'weapon', 'sharpness', { wood: 2 });
  assert.equal(first.ok, true);
  assert.equal(first.state.slots.weapon.enchantments.sharpness, 1);
  assert.equal(enchant(state, 'weapon', 'sharpness', {}).ok, false);

  const noSlots = enchant(first.state, 'weapon', 'unbreaking', { wood: 2 });
  assert.equal(noSlots.ok, false);
  assert.match(noSlots.reason, /slots/);

  const second = enchant(first.state, 'weapon', 'sharpness', { wood: 4 });
  assert.equal(second.ok, true);
  assert.equal(second.state.slots.weapon.enchantments.sharpness, 2);
  const third = enchant(second.state, 'weapon', 'sharpness', { wood: 6 });
  assert.equal(third.ok, true);
  assert.equal(third.state.slots.weapon.enchantments.sharpness, 3);
  const overMax = enchant(third.state, 'weapon', 'sharpness', { wood: 8 });
  assert.equal(overMax.ok, false);
  assert.match(overMax.reason, /max level/);
  assert.equal(enchant(state, 'weapon', 'protection', { wood: 2 }).ok, false);
});

test('two-piece and four-piece sets grant move speed and damage reduction', () => {
  let state = addXp(createEquipmentState(), 4900);
  for (const slot of ['head', 'chest']) {
    state = equip(state, makeItem(slot, 'iron')).state;
  }
  const two = totalStats(state);
  assert.equal(two.setProgress.iron, 2);
  assert.equal(two.weight, 6);
  assert.ok(near(two.speedMult, (1 - 6 / 200) * 1.1));
  assert.equal(two.damageReduction, 0);

  for (const slot of ['legs', 'feet']) {
    state = equip(state, makeItem(slot, 'iron')).state;
  }
  const four = totalStats(state);
  assert.equal(four.setProgress.iron, 4);
  assert.equal(four.defense, 24);
  assert.equal(four.damageReduction, 0.15);
  assert.ok(near(four.speedMult, (1 - 12 / 200) * 1.1));

  const mixed = equip(state, makeItem('weapon', 'wood')).state;
  assert.equal(totalStats(mixed).setProgress.wood, 1);
  assert.equal(totalStats(mixed).setProgress.iron, 4);
});

test('weight speed multiplier clamps at a 30 percent penalty', () => {
  const state = createEquipmentState();
  const heavy = { ...makeItem('chest', 'diamond'), weight: 1000 };
  const stats = totalStats({ ...state, slots: { ...state.slots, chest: heavy } });
  assert.equal(stats.weight, 1000);
  assert.equal(stats.speedMult, 0.7);
});

test('damage and mining helpers fold in sharpness and efficiency', () => {
  let state = addXp(createEquipmentState(), 4900);
  state = equip(state, makeItem('weapon', 'iron', { sharpness: 2 })).state;
  state = equip(state, makeItem('tool', 'stone', { efficiency: 1 })).state;
  const stats = totalStats(state);
  assert.equal(stats.damage, 8);
  assert.equal(stats.defense, 0);
  assert.ok(near(stats.miningSpeed, 2 * 1.15));
  assert.equal(damageFor(state, 5), 13);
  assert.ok(near(miningSpeedFor(state, 2), 2 + 2 * 1.15));
  assert.equal(damageFor(createEquipmentState(), 5), 5);
  assert.equal(miningSpeedFor(createEquipmentState()), 1);
});

test('save serialization round-trips equipment and rejects malformed data', () => {
  let state = addXp(createEquipmentState(), 4900);
  state = equip(state, makeItem('head', 'iron', { protection: 2 }, 120)).state;
  state = equip(state, makeItem('tool', 'diamond', { efficiency: 1 })).state;
  const saved = serializeEquipment(state);
  assert.equal(saved.xp, 4900);
  assert.equal(saved.level, 8);
  assert.equal(saved.slots.head.durability, 120);
  assert.deepEqual(deserializeEquipment(JSON.parse(JSON.stringify(saved))), saved);
  assert.deepEqual(deserializeEquipment(JSON.stringify(saved)), saved);
  assert.deepEqual(deserializeEquipment('{not json'), createEquipmentState());
  assert.deepEqual(deserializeEquipment({ slots: { head: { id: 'nope' } }, xp: -50 }), createEquipmentState());
});

test('xp thresholds follow the square rule and addXp recalculates level', () => {
  const thresholds = { 1: 0, 2: 100, 3: 400, 4: 900, 5: 1600, 6: 2500, 7: 3600, 8: 4900, 9: 6400 };
  for (const [level, xp] of Object.entries(thresholds)) {
    assert.equal(xpForLevel(Number(level)), xp);
    assert.equal(levelForXp(xp), Number(level));
  }
  assert.equal(levelForXp(99), 1);
  assert.equal(levelForXp(6399), 8);
  assert.equal(levelForXp(-10), 1);

  const before = createEquipmentState();
  const after = addXp(before, 400);
  assert.equal(after.xp, 400);
  assert.equal(after.level, 3);
  assert.equal(before.level, 1, 'input state must not mutate');
  assert.equal(addXp(after, -10000).xp, 0);
});
