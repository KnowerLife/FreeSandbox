// Pure equipment rules: no DOM, no THREE, no mutation of input state.
// All functions return new state objects; callers own the resources they pass in.

import {
  EQUIP_SLOTS,
  ENCHANTMENTS,
  TIERS,
  TIER_BY_ID,
  itemId,
  makeItem,
  parseItemId,
} from './items.js';

const ARMOR_SLOTS = new Set(['head', 'chest', 'legs', 'feet']);
const SLOT_SET = new Set(EQUIP_SLOTS);

function finite(value, fallback = 0) {
  return Number.isFinite(value) ? value : fallback;
}

function isRecord(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function enchantmentLevels(input, slot) {
  if (!isRecord(input)) return {};
  const out = {};
  for (const [name, value] of Object.entries(input)) {
    const def = ENCHANTMENTS[name];
    const level = Math.floor(finite(value, NaN));
    if (!def || !def.slots.includes(slot) || !Number.isFinite(level) || level < 1) continue;
    out[name] = Math.min(level, def.maxLevel);
  }
  return out;
}

function expectedStats(slot, rank) {
  return {
    defense: ARMOR_SLOTS.has(slot) ? rank * 2 : 0,
    damage: slot === 'weapon' ? rank * 2 : 0,
    miningSpeed: slot === 'tool' ? 1 + 0.5 * rank : 0,
  };
}

// Strict shape check. It accepts generated items (and faithful save entries)
// but rejects forged ids, mismatched tiers, bad durability and bad enchants.
export function isValidItem(item) {
  if (!isRecord(item) || !SLOT_SET.has(item.slot)) return false;
  const tier = TIER_BY_ID[item.tier];
  if (!tier || item.id !== itemId(item.slot, item.tier)) return false;
  if (!Number.isFinite(item.maxDurability) || item.maxDurability !== tier.durability) return false;
  if (!Number.isInteger(item.durability) || item.durability < 0 || item.durability > item.maxDurability) return false;
  if (!Number.isFinite(item.levelReq) || item.levelReq !== tier.levelReq) return false;
  if (item.setId !== tier.setId || !Number.isFinite(item.weight) || item.weight !== tier.weight) return false;
  if (!isRecord(item.stats)) return false;
  const stats = expectedStats(item.slot, tier.rank);
  for (const key of ['defense', 'damage', 'miningSpeed']) {
    if (item.stats[key] !== stats[key]) return false;
  }
  const enchants = enchantmentLevels(item.enchantments, item.slot);
  if (!isRecord(item.enchantments) || Object.keys(item.enchantments).length !== Object.keys(enchants).length) return false;
  if (Object.keys(enchants).length > tier.enchantSlots) return false;
  for (const [name, level] of Object.entries(enchants)) {
    if (item.enchantments[name] !== level) return false;
  }
  return true;
}

function cloneItem(item) {
  return makeItem(item.slot, item.tier, item.enchantments, item.durability);
}

function equipmentState(state) {
  if (!isRecord(state) || !isRecord(state.slots)) return createEquipmentState();
  return state;
}

export function createEquipmentState() {
  return {
    slots: Object.fromEntries(EQUIP_SLOTS.map((slot) => [slot, null])),
    xp: 0,
    level: 1,
  };
}

// Threshold XP for a level: 100 * (level - 1)^2, with 1 at zero.
export function xpForLevel(level) {
  const value = Math.floor(finite(level, 1));
  if (value <= 1) return 0;
  return 100 * (value - 1) * (value - 1);
}

export function levelForXp(xp) {
  const value = Math.max(0, finite(xp, 0));
  return 1 + Math.floor(Math.sqrt(value / 100));
}

export function addXp(state, amount) {
  const base = equipmentState(state);
  const xp = Math.max(0, base.xp + finite(amount, 0));
  return { ...base, xp, level: levelForXp(xp) };
}

export function canEquip(state, item) {
  if (!isRecord(item)) return { ok: false, reason: 'invalid item' };
  if (!SLOT_SET.has(item.slot)) return { ok: false, reason: 'invalid slot' };
  const tier = TIER_BY_ID[item.tier];
  if (!tier) return { ok: false, reason: 'invalid tier' };
  if (!isValidItem(item)) return { ok: false, reason: 'invalid item shape' };
  const base = equipmentState(state);
  const level = Math.max(finite(base.level, 1), levelForXp(finite(base.xp, 0)));
  if (level < item.levelReq) return { ok: false, reason: `requires level ${item.levelReq}` };
  return { ok: true, reason: null };
}

export function equip(state, item) {
  const base = equipmentState(state);
  const check = canEquip(base, item);
  if (!check.ok) return { state: base, previous: null, ok: false, reason: check.reason };
  const previous = base.slots[item.slot];
  return {
    state: { ...base, slots: { ...base.slots, [item.slot]: cloneItem(item) } },
    previous: previous ? cloneItem(previous) : null,
    ok: true,
    reason: null,
  };
}

export function unequip(state, slot) {
  const base = equipmentState(state);
  if (!SLOT_SET.has(slot)) return { state: base, item: null };
  const item = base.slots[slot];
  if (!item) return { state: base, item: null };
  return {
    state: { ...base, slots: { ...base.slots, [slot]: null } },
    item: cloneItem(item),
  };
}

export function totalStats(state) {
  const slots = equipmentState(state).slots;
  const result = {
    defense: 0,
    damage: 0,
    miningSpeed: 0,
    weight: 0,
    speedMult: 1,
    damageReduction: 0,
    setProgress: {},
  };
  for (const slot of EQUIP_SLOTS) {
    const item = slots[slot];
    if (!item) continue;
    const enchants = enchantmentLevels(item.enchantments, slot);
    const protection = finite(enchants.protection, 0);
    const sharpness = finite(enchants.sharpness, 0);
    const efficiency = finite(enchants.efficiency, 0);
    result.defense += finite(item.stats?.defense, 0) + protection;
    result.damage += finite(item.stats?.damage, 0) + sharpness;
    result.miningSpeed += finite(item.stats?.miningSpeed, 0) * (1 + 0.15 * efficiency);
    result.weight += finite(item.weight, 0);
    const setId = item.setId || item.tier;
    if (setId) result.setProgress[setId] = (result.setProgress[setId] || 0) + 1;
  }
  const counts = Object.values(result.setProgress);
  const weightMult = 1 - Math.min(0.3, result.weight / 200);
  result.speedMult = weightMult * (counts.some((count) => count >= 2) ? 1.1 : 1);
  result.damageReduction = counts.some((count) => count >= 4) ? 0.15 : 0;
  return result;
}

export function applyDurability(state, slot, cost = 1, rng = Math.random) {
  const base = equipmentState(state);
  if (!SLOT_SET.has(slot) || !base.slots[slot]) return { ...base, slots: { ...base.slots } };
  const item = base.slots[slot];
  const amount = Math.max(0, Math.floor(finite(cost, 0)));
  const unbreaking = Math.min(3, Math.max(0, Math.floor(finite(item.enchantments?.unbreaking, 0))));
  let saved = 0;
  if (amount > 0 && unbreaking > 0 && typeof rng === 'function' && rng() < 0.2 * unbreaking) saved = 1;
  const durability = Math.max(0, finite(item.durability, 0) - Math.max(0, amount - saved));
  const nextItem = durability > 0 ? { ...item, durability } : null;
  return { ...base, slots: { ...base.slots, [slot]: nextItem } };
}

export function repairCost(item) {
  const tier = TIER_BY_ID[item?.tier];
  if (!tier) return null;
  const max = finite(item?.maxDurability, tier.durability);
  const cost = { resource: tier.repair, amount: Math.ceil(max * 0.1) };
  // Read-only alias for callers that prefer `cost.cost`; kept off enumeration
  // so the public shape stays just { resource, amount }.
  Object.defineProperty(cost, 'cost', { value: cost.amount, enumerable: false });
  return cost;
}

export function repair(state, slot, resources) {
  const base = equipmentState(state);
  const item = SLOT_SET.has(slot) ? base.slots[slot] : null;
  if (!item) return { state: base, ok: false, reason: 'no item in slot', cost: null };
  const cost = repairCost(item);
  if (!cost) return { state: base, ok: false, reason: 'invalid item tier', cost: null };
  if (item.durability >= item.maxDurability) {
    return { state: base, ok: false, reason: 'already at full durability', cost };
  }
  const have = Math.max(0, finite(resources?.[cost.resource], 0));
  if (have < cost.amount) {
    return { state: base, ok: false, reason: `need ${cost.amount} ${cost.resource}`, cost };
  }
  return {
    state: { ...base, slots: { ...base.slots, [slot]: { ...item, durability: item.maxDurability } } },
    ok: true,
    reason: null,
    cost,
  };
}

function enchantCheck(item, name, targetLevel) {
  if (!isRecord(item)) return { ok: false, reason: 'no item in slot' };
  const def = ENCHANTMENTS[name];
  if (!def) return { ok: false, reason: 'unknown enchantment' };
  if (!def.slots.includes(item.slot)) return { ok: false, reason: `${name} cannot go on ${item.slot}` };
  const tier = TIER_BY_ID[item.tier];
  if (!tier) return { ok: false, reason: 'invalid item tier' };
  const current = Math.max(0, Math.floor(finite(item.enchantments?.[name], 0)));
  if (current >= def.maxLevel || targetLevel > def.maxLevel) {
    return { ok: false, reason: `${name} is already at max level` };
  }
  const distinct = Object.keys(enchantmentLevels(item.enchantments, item.slot)).length;
  if (current === 0 && distinct >= tier.enchantSlots) return { ok: false, reason: 'no enchant slots left' };
  return { ok: true, reason: null, target: Math.max(current + 1, Math.floor(targetLevel)) };
}

export function enchantCost(item, name, level) {
  const check = enchantCheck(item, name, level);
  const def = ENCHANTMENTS[name];
  const tier = TIER_BY_ID[item?.tier];
  if (!check.ok || !def || !tier) {
    const cost = { xp: 0, resources: {} };
    Object.defineProperty(cost, 'ok', { value: false, enumerable: false });
    Object.defineProperty(cost, 'reason', { value: check.reason || 'invalid enchantment', enumerable: false });
    return cost;
  }
  const target = Math.max(1, Math.min(def.maxLevel, check.target));
  const amount = 2 * target * tier.rank;
  const cost = { xp: 40 * target * tier.rank, resources: { [tier.repair]: amount } };
  Object.defineProperty(cost, 'ok', { value: true, enumerable: false });
  Object.defineProperty(cost, 'reason', { value: null, enumerable: false });
  Object.defineProperty(cost, 'level', { value: target, enumerable: false });
  return cost;
}

export function enchant(state, slot, name, resources) {
  const base = equipmentState(state);
  const item = SLOT_SET.has(slot) ? base.slots[slot] : null;
  const check = enchantCheck(item, name, item ? finite(item.enchantments?.[name], 0) + 1 : 1);
  if (!check.ok) return { state: base, ok: false, reason: check.reason, cost: null };
  const cost = enchantCost(item, name, check.target);
  const haveXp = Math.max(0, finite(base.xp, 0));
  if (haveXp < cost.xp) {
    return { state: base, ok: false, reason: `need ${cost.xp} xp`, cost };
  }
  for (const [resource, amount] of Object.entries(cost.resources)) {
    if (Math.max(0, finite(resources?.[resource], 0)) < amount) {
      return { state: base, ok: false, reason: `need ${amount} ${resource}`, cost };
    }
  }
  const enchants = enchantmentLevels(item.enchantments, item.slot);
  enchants[name] = cost.level;
  const nextItem = { ...item, enchantments: enchants };
  return {
    state: { ...base, slots: { ...base.slots, [slot]: nextItem } },
    ok: true,
    reason: null,
    cost,
  };
}

export function miningSpeedFor(state, base = 1) {
  return finite(base, 0) + totalStats(state).miningSpeed;
}

export function damageFor(state, base = 1) {
  return finite(base, 0) + totalStats(state).damage;
}

export function serializeEquipment(state) {
  const base = equipmentState(state);
  const xp = Math.max(0, finite(base.xp, 0));
  const slots = {};
  for (const slot of EQUIP_SLOTS) {
    const item = base.slots[slot];
    if (!isValidItem(item)) {
      slots[slot] = null;
      continue;
    }
    slots[slot] = {
      id: item.id,
      slot: item.slot,
      tier: item.tier,
      maxDurability: item.maxDurability,
      durability: item.durability,
      enchantments: { ...item.enchantments },
      levelReq: item.levelReq,
      setId: item.setId,
      weight: item.weight,
      stats: { ...item.stats },
    };
  }
  return { slots, xp, level: levelForXp(xp) };
}

export function deserializeEquipment(raw) {
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      return createEquipmentState();
    }
  }
  if (!isRecord(raw) || !isRecord(raw.slots)) return createEquipmentState();
  const xp = Math.max(0, finite(raw.xp, 0));
  const slots = {};
  for (const slot of EQUIP_SLOTS) {
    const entry = raw.slots[slot];
    if (!isRecord(entry)) {
      slots[slot] = null;
      continue;
    }
    const parsed = parseItemId(entry.id);
    const itemSlot = parsed?.slot || entry.slot;
    const itemTier = parsed?.tier || entry.tier;
    if (itemSlot !== slot || !TIER_BY_ID[itemTier]) {
      slots[slot] = null;
      continue;
    }
    if (parsed && (entry.slot && entry.slot !== parsed.slot || entry.tier && entry.tier !== parsed.tier)) {
      slots[slot] = null;
      continue;
    }
    const item = makeItem(slot, itemTier, entry.enchantments, entry.durability);
    slots[slot] = isValidItem(item) ? item : null;
  }
  return { slots, xp, level: levelForXp(xp) };
}
