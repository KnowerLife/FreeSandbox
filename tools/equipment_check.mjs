#!/usr/bin/env node
// v147 equipment verification: pure rules + runtime wiring, no npm and no build.
// Run from anywhere with: node tools/equipment_check.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  EQUIP_SLOTS,
  TIERS,
  TIER_BY_ID,
  makeItem,
  itemIconPixels,
} from '../src/features/equipment/items.js';

import {
  isValidItem,
  createEquipmentState,
  addXp,
  equip,
  unequip,
  totalStats,
  applyDurability,
  repairCost,
  repair,
  enchantCost,
  enchant,
  serializeEquipment,
  deserializeEquipment,
} from '../src/features/equipment/rules.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readText = (relativePath) => fs.readFileSync(path.resolve(ROOT, relativePath), 'utf8');
const readTextMany = (paths) => paths.map((p) => {
  try { return fs.readFileSync(path.resolve(ROOT, p), 'utf8'); } catch { return ''; }
}).join('\n');

const flat = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
const round = (value, digits = 4) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};
const near = (actual, expected, epsilon = 1e-9) =>
  Math.abs(actual - expected) <= epsilon * Math.max(1, Math.abs(actual), Math.abs(expected));

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

// Slice a top-level function body (storage.js helpers).
function functionBody(text, name) {
  const definition = new RegExp(`(^|\\n)(?:export\\s+)?function\\s+${name}\\s*\\([^)]*\\)\\s*\\{`);
  const match = definition.exec(text);
  assert(match, `${name}() definition not found`);
  const start = match.index + match[0].length;
  const closing = /\n\}/.exec(text.slice(start));
  return text.slice(start, closing ? start + closing.index : text.length);
}

// Slice a Game class method body (two-space closing brace) or exported function.
function methodBody(text, name) {
  const classDef = new RegExp('(^|\\n)[ \\t]*(?:async\\s+)?' + name + '\\s*\\([^)]*\\)\\s*\\{');
  const fnDef = new RegExp('(^|\\n)export (?:async )?function ' + name + '\\s*\\([^)]*\\)\\s*\\{');
  let match = classDef.exec(text);
  let isFn = false;
  if (!match) { match = fnDef.exec(text); isFn = true; }
  assert(match, `${name}() definition not found`);
  const start = match.index + match[0].length;
  if (isFn) {
    const closing = /\n\}/.exec(text.slice(start));
    return text.slice(start, closing ? start + closing.index : text.length);
  }
  const closing = /\n  \}/.exec(text.slice(start));
  return text.slice(start, closing ? start + closing.index : text.length);
}

const checks = [];
function check(name, fn) {
  try {
    const detail = fn();
    assert(typeof detail === 'string' && detail.length > 0, 'check returned no measured detail');
    checks.push({ name, status: 'PASS', detail: flat(detail) });
  } catch (error) {
    checks.push({ name, status: 'FAIL', detail: flat(error?.message || error) });
  }
}

function equipAll(state, items) {
  return items.reduce((current, item) => {
    const result = equip(current, item);
    assert(result.ok, `could not equip ${item.id}: ${result.reason}`);
    return result.state;
  }, state);
}

// --- Cache tag ------------------------------------------------------------
let swText = '';
let tag = null;
let tagDetail = '';
try {
  swText = readText('sw.js');
  const direct = /cubecraft-shell-v(\d{3}[a-z])/.exec(swText);
  const version = /\bVERSION\s*=\s*['"](\d{3}[a-z])['"]/.exec(swText);
  if (direct) {
    tag = direct[1];
    tagDetail = 'literal cubecraft-shell-v(147[a-z]) match in sw.js';
  } else if (version && /cubecraft-shell-v\$\{VERSION\}/.test(swText)) {
    tag = version[1];
    tagDetail = 'sw.js VERSION interpolated into cubecraft-shell-v${VERSION}';
  } else {
    tagDetail = 'no cubecraft-shell-v(147[a-z]) or VERSION match in sw.js';
  }
} catch (error) {
  tagDetail = `could not read sw.js: ${error?.message || error}`;
}

check('cache tag derived from sw.js', () => {
  assert(tag, tagDetail);
  return `${tag} — ${tagDetail}; artifact artifacts/equipment-${tag}.json`;
});

// --- Pure rules -----------------------------------------------------------
check('items: 6 slots x 5 tiers produce valid items', () => {
  const bad = [];
  for (const slot of EQUIP_SLOTS) {
    for (const tier of TIERS) {
      const def = TIER_BY_ID[tier.id];
      const item = makeItem(slot, tier.id);
      const problems = [];
      if (item.id !== `${tier.id}_${slot}`) problems.push(`id=${item.id}`);
      if (!isValidItem(item)) problems.push('isValidItem=false');
      if (item.levelReq !== def.levelReq) problems.push(`levelReq=${item.levelReq}`);
      if (item.maxDurability !== def.durability || item.durability !== def.durability) problems.push('durability mismatch');
      if (Object.keys(item.enchantments).length > def.enchantSlots) problems.push('too many enchant slots');
      if (problems.length) bad.push(`${item.id}: ${problems.join(', ')}`);
    }
  }
  assert(bad.length === 0, `${bad.length} invalid templates: ${bad.slice(0, 5).join(' | ')}`);
  return '30/30 templates valid; id=tier_slot, levelReq/durability match TIERS, enchants within tier.enchantSlots';
});

check('equip/unequip round-trip and diamond level gate', () => {
  const level8 = addXp(createEquipmentState(), 4900);
  const first = makeItem('head', 'wood');
  const second = makeItem('head', 'iron');
  const equipped = equip(level8, first);
  assert(equipped.ok && equipped.previous === null, 'first equip failed or returned a previous item');
  const replaced = equip(equipped.state, second);
  assert(replaced.ok && replaced.previous?.id === 'wood_head', `previous item was ${replaced.previous?.id || 'none'}`);
  const removed = unequip(replaced.state, 'head');
  assert(removed.item?.id === 'iron_head' && isValidItem(removed.item), 'unequip did not return iron_head');
  assert(removed.state.slots.head === null, 'head slot not cleared by unequip');
  const gated = equip(createEquipmentState(), makeItem('chest', 'diamond'));
  assert(!gated.ok && /level 8/.test(gated.reason || ''), `diamond equip result: ok=${gated.ok}, reason=${gated.reason}`);
  return `equip wood_head then iron_head returned previous wood_head; unequip returned iron_head; diamond below level 8 rejected (${gated.reason})`;
});

check('applyDurability, unbreaking rng and item break', () => {
  const level8 = addXp(createEquipmentState(), 4900);
  const plain = equip(level8, makeItem('weapon', 'iron')).state;
  const worn = applyDurability(plain, 'weapon', 1, () => 0.99);
  assert(worn.slots.weapon?.durability === 149, `plain durability ${worn.slots.weapon?.durability}`);

  const withUnbreaking = equip(level8, makeItem('weapon', 'iron', { unbreaking: 1 })).state;
  const saved = applyDurability(withUnbreaking, 'weapon', 1, () => 0);
  assert(saved.slots.weapon?.durability === 150, `rng=0 durability ${saved.slots.weapon?.durability}`);
  const notSaved = applyDurability(withUnbreaking, 'weapon', 1, () => 0.99);
  assert(notSaved.slots.weapon?.durability === 149, `rng=0.99 durability ${notSaved.slots.weapon?.durability}`);

  const fragile = equip(level8, makeItem('head', 'wood', {}, 1)).state;
  const broken = applyDurability(fragile, 'head', 1, () => 0.99);
  assert(broken.slots.head === null, 'item at 0 durability was not removed');
  return 'iron 150->149; unbreaking rng=0 saved 150, rng=0.99 gave 149; wood 1->0 broke (slot null)';
});

check('repairCost shape and repair policy', () => {
  const cost = repairCost(makeItem('weapon', 'gold'));
  assert(cost && Object.keys(cost).sort().join(',') === 'amount,resource', `keys ${Object.keys(cost || {}).sort().join(',')}`);
  assert(cost.resource === 'diamond' && cost.amount === 10, `gold cost ${cost.resource}/${cost.amount}`);

  const level8 = addXp(createEquipmentState(), 4900);
  const full = repair(equip(level8, makeItem('weapon', 'gold')).state, 'weapon', { diamond: 100 });
  assert(!full.ok && /full durability/.test(full.reason || ''), `full repair: ${full.reason}`);

  const worn = equip(level8, makeItem('weapon', 'gold', {}, 3)).state;
  const denied = repair(worn, 'weapon', {});
  assert(!denied.ok && /need 10 diamond/.test(denied.reason || ''), `denied: ${denied.reason}`);
  const fixed = repair(worn, 'weapon', { diamond: 10 });
  assert(fixed.ok && fixed.state.slots.weapon.durability === 100, 'worn item did not restore to 100');

  const broken = equip(level8, makeItem('weapon', 'gold', {}, 0)).state;
  const fixedBroken = repair(broken, 'weapon', { diamond: 10 });
  assert(fixedBroken.ok && fixedBroken.state.slots.weapon.durability === 100, 'broken item did not restore to 100');
  return 'gold cost {resource:diamond, amount:10}; full rejected; 3/0 durability -> 100 with 10 diamond, denied without';
});

check('enchantCost shape and enchant gates', () => {
  const cost = enchantCost(makeItem('weapon', 'iron'), 'sharpness', 1);
  assert(Object.keys(cost).sort().join(',') === 'resources,xp', `keys ${Object.keys(cost).sort().join(',')}`);
  assert(cost.xp === 120 && cost.resources.iron_ore === 6, `cost ${cost.xp} xp / ${JSON.stringify(cost.resources)}`);
  const hidden = ['ok', 'reason', 'level'].every((key) =>
    !Object.prototype.propertyIsEnumerable.call(cost, key));
  assert(hidden && cost.ok === true && cost.reason === null && cost.level === 1, 'non-enumerable ok/reason/level invalid');

  const level8 = addXp(createEquipmentState(), 4900);
  const weaponState = equip(level8, makeItem('weapon', 'iron')).state;
  const cases = [
    ['invalid slot', enchant(weaponState, 'weapon', 'protection', { iron_ore: 99 }), /cannot go on weapon/],
    ['invalid name', enchant(weaponState, 'weapon', 'banana', { iron_ore: 99 }), /unknown enchantment/],
    ['level cap', enchant(equip(level8, makeItem('weapon', 'iron', { sharpness: 3 })).state, 'weapon', 'sharpness', { iron_ore: 99 }), /max level/],
    ['insufficient xp', enchant(equip({ ...createEquipmentState(), level: 4 }, makeItem('weapon', 'iron')).state, 'weapon', 'sharpness', { iron_ore: 99 }), /need 120 xp/],
    ['insufficient resources', enchant(weaponState, 'weapon', 'sharpness', {}), /need 6 iron_ore/],
  ];
  for (const [label, result, reason] of cases) {
    assert(!result.ok && reason.test(result.reason || ''), `${label}: ok=${result.ok}, reason=${result.reason}`);
  }
  const first = enchant(weaponState, 'weapon', 'sharpness', { iron_ore: 6 });
  assert(first.ok && first.state.slots.weapon.enchantments.sharpness === 1, `first enchant ${JSON.stringify(first.state.slots.weapon.enchantments)}`);
  const second = enchant(first.state, 'weapon', 'sharpness', { iron_ore: 12 });
  assert(second.ok && second.state.slots.weapon.enchantments.sharpness === 2, 'second enchant did not reach sharpness 2');
  return 'cost {xp:120, resources:{iron_ore:6}} with hidden ok/reason/level; denied slot/name/cap/xp/resources; sharpness 0->1->2';
});

check('totalStats: set bonuses, weight and enchantments', () => {
  const pair = totalStats(equipAll(createEquipmentState(), [makeItem('head', 'wood'), makeItem('chest', 'wood')]));
  const pairWeightMult = 1 - Math.min(0.3, pair.weight / 200);
  assert(near(pair.speedMult / pairWeightMult, 1.1), `2-piece set factor ${round(pair.speedMult / pairWeightMult)}`);

  const four = totalStats(equipAll(addXp(createEquipmentState(), 900), [
    makeItem('head', 'iron'), makeItem('chest', 'iron'), makeItem('legs', 'iron'), makeItem('feet', 'iron'),
  ]));
  assert(four.damageReduction === 0.15, `4-piece damageReduction ${four.damageReduction}`);

  const weighted = totalStats(equipAll(addXp(createEquipmentState(), 4900), [
    makeItem('weapon', 'diamond'), makeItem('tool', 'iron'),
  ]));
  const expectedWeightMult = 1 - Math.min(0.3, weighted.weight / 200);
  assert(near(weighted.speedMult, expectedWeightMult), `weight ${weighted.weight}: speedMult ${weighted.speedMult}, expected ${expectedWeightMult}`);

  const enchanted = totalStats(equipAll(addXp(createEquipmentState(), 4900), [
    makeItem('weapon', 'iron', { sharpness: 2 }),
    makeItem('tool', 'iron', { efficiency: 2 }),
    makeItem('chest', 'iron', { protection: 2 }),
  ]));
  assert(enchanted.defense === 8, `defense ${enchanted.defense}`);
  assert(enchanted.damage === 8, `damage ${enchanted.damage}`);
  assert(near(enchanted.miningSpeed, 3.25), `miningSpeed ${enchanted.miningSpeed}`);
  return `2-piece set x1.1 (raw speedMult ${round(pair.speedMult)} after weight ${round(pairWeightMult)}); 4-piece reduction 0.15; weight ${weighted.weight} -> ${round(weighted.speedMult)}; enchants defense ${enchanted.defense}/damage ${enchanted.damage}/mining ${round(enchanted.miningSpeed)}`;
});

check('XP thresholds and negative clamping', () => {
  const thresholds = [[100, 2], [400, 3], [900, 4], [2500, 6], [4900, 8]];
  for (const [xp, level] of thresholds) {
    const result = addXp(createEquipmentState(), xp);
    assert(result.level === level && result.xp === xp, `xp ${xp} -> level ${result.level}, xp ${result.xp}`);
  }
  const clamped = addXp(addXp(createEquipmentState(), 900), -5000);
  assert(clamped.xp === 0 && clamped.level === 1, `clamped xp=${clamped.xp}, level=${clamped.level}`);
  const negative = addXp(createEquipmentState(), -25);
  assert(negative.xp === 0 && negative.level === 1, `negative xp=${negative.xp}`);
  return '100->2, 400->3, 900->4, 2500->6, 4900->8; -5000 after 900 clamps to xp 0 / level 1';
});

check('serialize/deserialize round-trip and corrupt input', () => {
  const source = equip(addXp(createEquipmentState(), 900), makeItem('weapon', 'iron', { sharpness: 1 }, 42)).state;
  const payload = JSON.parse(JSON.stringify(serializeEquipment(source)));
  const restored = deserializeEquipment(payload);
  const weapon = restored.slots.weapon;
  assert(weapon?.id === 'iron_weapon' && weapon.durability === 42 && weapon.enchantments.sharpness === 1, `restored ${JSON.stringify(weapon)}`);
  assert(restored.xp === 900 && restored.level === 4, `restored xp=${restored.xp}, level=${restored.level}`);

  const fromString = deserializeEquipment(JSON.stringify(payload));
  assert(fromString.slots.weapon?.durability === 42, 'JSON string path lost durability');

  const corrupt = [
    '{ not json',
    { slots: { weapon: { id: 'nope_weapon', slot: 'weapon', tier: 'nope' } }, xp: 'x' },
    { slots: { weapon: { id: 'iron_weapon', slot: 'chest', tier: 'iron', durability: 999 } }, xp: 0 },
    { slots: { weapon: { id: 'iron_weapon', slot: 'weapon', tier: 'iron', durability: -4 } }, xp: 0 },
  ];
  const safe = corrupt.map((raw) => {
    const state = deserializeEquipment(raw);
    return EQUIP_SLOTS.every((slot) => state.slots[slot] === null || isValidItem(state.slots[slot]));
  });
  assert(safe.every(Boolean), `${safe.filter(Boolean).length}/${safe.length} corrupt inputs yielded safe state`);
  return 'iron_weapon durability 42 + sharpness 1 + xp 900 preserved; 4/4 corrupt inputs produced no invalid items or throws';
});

check('itemIconPixels: 30 valid deterministic 16x16 grids', () => {
  let count = 0;
  for (const slot of EQUIP_SLOTS) {
    for (const tier of TIERS) {
      const rows = itemIconPixels(slot, tier);
      assert(Array.isArray(rows) && rows.length === 16, `${tier.id}_${slot}: ${rows?.length} rows`);
      const valid = rows.every((row) => Array.isArray(row) && row.length === 16
        && row.every((color) => typeof color === 'string' && /^#[0-9a-f]{6}$/.test(color)));
      assert(valid, `${tier.id}_${slot}: invalid row/color`);
      assert(JSON.stringify(rows) === JSON.stringify(itemIconPixels(slot, tier)), `${tier.id}_${slot}: not deterministic`);
      count++;
    }
  }
  return `${count}/30 icons: 16 rows x 16 lowercase #rrggbb colors, identical on repeat call`;
});

// --- Runtime wiring (static reads) ----------------------------------------
const gameText = readTextMany([
  'src/game.js','src/game/Game.js',
  'src/game/systems/actions.js','src/game/systems/chunks.js','src/game/systems/mobs.js','src/game/systems/net.js','src/game/systems/render-loop.js',
]);
const mainText = readText('src/main.js');
const domText = readTextMany(['src/ui/dom.js','src/ui/dom-hud.js','src/ui/dom-inventory.js','src/ui/dom-hotbar.js','src/ui/dom-preview.js','src/ui/dom-shared.js']);
const htmlText = readText('index.html');
const storageText = readText('src/world/storage.js');
const controllerText = readText('src/input/controller.js');

check('game.js: 15 runtime methods defined', () => {
  const names = [
    'getEyePosition', 'equipmentNetMap', 'equipmentNetSignature', 'commitEquipment', 'grantXp',
    'wearEquipment', 'damagePlayer', 'equipEquipmentItem', 'unequipEquipment', 'repairEquipment',
    'enchantEquipment', 'craftEquipment', 'miningMultiplier', 'attackDamage', 'refreshEquipmentVisuals',
  ];
  const missing = names.filter((name) => !new RegExp(`(^|\\n)[ \\t]*(?:export\\s+(?:async\\s+)?function\\s+)?(?:async\\s+)?${name}\\s*\\([^)]*\\)\\s*\\{`).test(gameText));
  assert(missing.length === 0, `missing ${missing.join(', ')}`);
  return `${names.length}/${names.length} methods defined (getEyePosition ... refreshEquipmentVisuals)`;
});

check('game.js: breakBlock wears tool and grants XP', () => {
  const body = methodBody(gameText, 'breakBlock');
  const wear = /(?:this|game)\.wearEquipment\([^)]*\)/.exec(body)?.[0];
  const grant = /(?:this|game)\.grantXp\([^)]*\)/.exec(body)?.[0];
  assert(wear, "wearEquipment('tool') not called in breakBlock()");
  assert(grant, 'grantXp() not called in breakBlock()');
  return `breakBlock(): ${wear}; ${grant}`;
});

check('game.js: editCooldown scales with miningMultiplier()', () => {
  const body = methodBody(gameText, 'breakBlock');
  const assignment = /(?:this|game)\.editCooldown\s*=\s*([^;]+);/.exec(body);
  assert(assignment, 'editCooldown assignment not found in breakBlock()');
  assert(/(?:this|game)\.miningMultiplier\(\)/.test(assignment[1]), `assignment is ${assignment[1].trim()}`);
  return `breakBlock(): this.editCooldown = ${assignment[1].trim()}`;
});

check('game.js: player speed uses equipmentStats?.speedMult', () => {
  const body = methodBody(gameText, 'simTick');
  const assignment = /const speedMult\s*=\s*([^;]+);/.exec(body);
  assert(assignment && /(?:this|game)\.equipmentStats\?\.speedMult/.test(assignment[1]), `speedMult expression: ${assignment?.[1] || 'missing'}`);
  assert(/playerCfg\s*=\s*[^;]*speedMult/.test(body), 'speedMult not applied to playerCfg');
  return `simTick(): speedMult = ${assignment[1].trim()}; applied to playerCfg.speed`;
});

check('game.js: loop() updates cameraRig', () => {
  const body = methodBody(gameText, 'loop');
  const call = /(?:this|game)\.cameraRig\?\.update\([^;]*/.exec(body);
  assert(call, 'this.cameraRig?.update( not called in loop()');
  return `loop(): ${call[0].slice(0, 80).trim()}...`;
});

check('game.js: getSnapshot persists equipment fields and eye position', () => {
  const body = methodBody(gameText, 'getSnapshot');
  const keys = ['equipment', 'equipmentItems', 'cameraMode', 'xp', 'level'];
  const missing = keys.filter((key) => !new RegExp(`\\b${key}\\s*:`).test(body));
  assert(missing.length === 0, `missing keys ${missing.join(', ')}`);
  assert(/player:\s*\{\s*\.\.\.(?:this|game)\.getEyePosition\(\)/.test(body), 'player does not spread getEyePosition()');
  return `getSnapshot() writes ${keys.join(', ')}; player = { ...this.getEyePosition(), yaw, pitch }`;
});

check('game.js: sendNetInput gates equipment on signature change', () => {
  const body = methodBody(gameText, 'sendNetInput');
  assert(/const signature\s*=\s*(?:this|game)\.equipmentNetSignature\(\)/.test(body), 'equipmentNetSignature() not used');
  const branch = /if\s*\(\s*signature\s*!==\s*(?:this|game)\._lastEquipmentSignature\s*\)\s*\{([\s\S]*?)\}/.exec(body);
  assert(branch, 'signature-change branch not found');
  assert(/wireInput\.equipment\s*=\s*(?:this|game)\.equipmentNetMap\(\)/.test(branch[1]), 'equipmentNetMap() not used inside branch');
  return 'equipment attached only when signature !== _lastEquipmentSignature, via equipmentNetMap()';
});

check('main.js: inventory UI receives equipment state and callbacks', () => {
  const match = /createInventoryUI\(\{([\s\S]*?)\n\}\);/.exec(mainText);
  assert(match, 'createInventoryUI({...}) call not found');
  const props = ['equipment', 'equipmentItems', 'equipmentStats', 'onEquip', 'onUnequip', 'onRepair', 'onEnchant', 'onCraftEquipment'];
  const missing = props.filter((prop) => !new RegExp(`\\b${prop}\\s*:`).test(match[1]));
  assert(missing.length === 0, `missing ${missing.join(', ')}`);
  return `${props.length}/${props.length} props/callbacks passed into createInventoryUI`;
});

check('main.js: viewBtn toggles camera mode', () => {
  const line = /onclick\('viewBtn',[^\n]*/.exec(mainText)?.[0];
  assert(line && /toggleCameraMode/.test(line), `viewBtn binding: ${line || 'missing'}`);
  return line.trim();
});

check('dom.js: costText handles repair {resource, amount}', () => {
  const body = /function costText\(cost\)\s*\{([\s\S]*?)\n  \}/.exec(domText)?.[1];
  assert(body, 'costText() not found');
  const line = body.split('\n').map(flat).find((text) => text.includes('cost.resource'));
  assert(line, 'cost.resource not handled in costText()');
  return line;
});

check('dom.js: setHud accepts level, xp and equipment', () => {
  const params = /export function setHud\(\{([^}]*)\}\)/.exec(domText)?.[1];
  if (params) {
    const missing = ['level', 'xp', 'equipment'].filter((key) => !new RegExp(`\\b${key}\\b`).test(params));
    assert(missing.length === 0, `missing ${missing.join(', ')}`);
    return `setHud({ ..., ${params.split(',').map(flat).filter(Boolean).slice(-9).join(', ')} })`;
  }
  // v148a keeps the cumulative HUD state in a values map instead of a long
  // destructured parameter list; assert that all three keys are still handled.
  assert(/export function setHud\(values\s*=\s*\{\}\)/.test(domText), 'setHud(values) signature not found');
  const missing = ['level', 'xp', 'equipment'].filter((key) =>
    !new RegExp(`has\\('${key}'\\)`).test(domText));
  assert(missing.length === 0, `missing has('${missing.join("'), has('")}') handlers`);
  return "setHud(values) handles level, xp and equipment via has(key)";
});

check('dom.js: equipment panel and inventory callbacks', () => {
  assert(/getElementById\('invPanelEquipment'\)/.test(domText), 'invPanelEquipment not referenced');
  const callbacks = ['onEquip', 'onUnequip', 'onRepair', 'onEnchant', 'onCraftEquipment'];
  const missing = callbacks.filter((name) => !new RegExp(`\\b${name}\\b`).test(domText));
  assert(missing.length === 0, `missing callbacks ${missing.join(', ')}`);
  return 'invPanelEquipment found; 5/5 equipment callbacks wired in createInventoryUI';
});

check('index.html: equipment HUD and controls present', () => {
  const tokens = ['hudLevel', 'hudXp', 'hudGear', 'invPanelEquipment', 'invTabEquipment', 'viewBtn', 'data-action="camera"'];
  const missing = tokens.filter((token) => !htmlText.includes(token));
  assert(missing.length === 0, `missing ${missing.join(', ')}`);
  return `${tokens.length}/${tokens.length} tokens present (HUD, equipment tab/panel, view buttons)`;
});

check('storage.js: buildSavePayload writes equipment fields', () => {
  const body = functionBody(storageText, 'buildSavePayload');
  const keys = ['equipment', 'equipmentItems', 'cameraMode', 'xp', 'level'];
  const missing = keys.filter((key) => !new RegExp(`\\b${key}\\s*:`).test(body));
  assert(missing.length === 0, `missing ${missing.join(', ')}`);
  return `buildSavePayload() writes ${keys.join(', ')}`;
});

check('storage.js: normalizeSave normalizes equipment fields', () => {
  const body = functionBody(storageText, 'normalizeSave');
  const keys = ['equipment', 'equipmentItems', 'cameraMode', 'xp', 'level'];
  const missing = keys.filter((key) => !new RegExp(`\\bdata\\.${key}\\s*=`).test(body));
  assert(missing.length === 0, `missing ${missing.join(', ')}`);
  return `normalizeSave() normalizes data.${keys.join(', data.')}`;
});

check('input/controller.js: KeyV bound to camera', () => {
  assert(/KeyV:\s*'camera'/.test(controllerText), "KeyV: 'camera' mapping not found");
  const handler = /code === 'KeyV'[\s\S]{0,160}?onAction\(\s*'camera'\s*\)/.test(controllerText);
  assert(handler, "KeyV keydown handler does not call onAction('camera')");
  return "KeyV: 'camera' mapping plus keydown -> onAction('camera')";
});

// --- Report ---------------------------------------------------------------
const pass = checks.filter((entry) => entry.status === 'PASS').length;
const fail = checks.length - pass;
const artifact = {
  tag,
  generatedAt: new Date().toISOString(),
  totals: { pass, fail },
  checks,
};
const artifactDir = path.resolve(ROOT, 'artifacts');
fs.mkdirSync(artifactDir, { recursive: true });
fs.writeFileSync(
  path.resolve(artifactDir, `equipment-${tag || 'unknown'}.json`),
  `${JSON.stringify(artifact, null, 2)}\n`,
);

for (const entry of checks) console.log(`${entry.status} ${entry.name} — ${entry.detail}`);
console.log(`${fail === 0 ? 'PASS' : 'FAIL'} ${pass}/${checks.length}`);
process.exitCode = fail === 0 ? 0 : 1;
