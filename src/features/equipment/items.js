// Equipment item registry. Pure data + deterministic pixel art: no DOM, no THREE.
// Tiers mirror the v147 design table; `rank` is the numeric tier used by stats.

export const EQUIP_SLOTS = ['head', 'chest', 'legs', 'feet', 'weapon', 'tool'];

export const TIERS = [
  { id: 'wood', levelReq: 1, durability: 40, enchantSlots: 1, repair: 'wood', color: '#a87443', rank: 1, weight: 1, setId: 'wood' },
  { id: 'pine', levelReq: 2, durability: 70, enchantSlots: 1, repair: 'pine_leaves', color: '#5f7a46', rank: 1, weight: 1, setId: 'pine' },
  { id: 'stone', levelReq: 2, durability: 80, enchantSlots: 1, repair: 'stone', color: '#9ca3af', rank: 2, weight: 2, setId: 'stone' },
  { id: 'sandstone', levelReq: 3, durability: 110, enchantSlots: 1, repair: 'sandstone', color: '#d6b370', rank: 2, weight: 2, setId: 'sandstone' },
  { id: 'cactus', levelReq: 3, durability: 95, enchantSlots: 1, repair: 'cactus', color: '#5f8f4a', rank: 2, weight: 2, setId: 'cactus' },
  { id: 'iron', levelReq: 4, durability: 150, enchantSlots: 2, repair: 'iron_ore', color: '#d6dde5', rank: 3, weight: 3, setId: 'iron' },
  { id: 'crystal', levelReq: 5, durability: 180, enchantSlots: 2, repair: 'crystal', color: '#a78bfa', rank: 4, weight: 3, setId: 'crystal' },
  { id: 'gold', levelReq: 6, durability: 100, enchantSlots: 2, repair: 'diamond', color: '#facc15', rank: 4, weight: 4, setId: 'gold' },
  { id: 'diamond', levelReq: 8, durability: 300, enchantSlots: 3, repair: 'diamond', color: '#4ee2d0', rank: 5, weight: 6, setId: 'diamond' },
];

export const ENCHANTMENTS = {
  sharpness: { maxLevel: 3, slots: ['weapon'] },
  efficiency: { maxLevel: 3, slots: ['tool'] },
  protection: { maxLevel: 3, slots: ['head', 'chest', 'legs', 'feet'] },
  unbreaking: { maxLevel: 3, slots: EQUIP_SLOTS },
};

export const TIER_BY_ID = Object.fromEntries(TIERS.map((tier) => [tier.id, tier]));
const SLOT_SET = new Set(EQUIP_SLOTS);
const ARMOR_SLOTS = new Set(['head', 'chest', 'legs', 'feet']);

export function itemId(slot, tier) {
  return `${tier}_${slot}`;
}

export function parseItemId(id) {
  if (typeof id !== 'string') return null;
  const split = id.indexOf('_');
  if (split <= 0 || split === id.length - 1) return null;
  const tier = id.slice(0, split);
  const slot = id.slice(split + 1);
  if (!SLOT_SET.has(slot) || !Object.hasOwn(TIER_BY_ID, tier)) return null;
  return { slot, tier };
}

function cleanEnchantments(input, slot, limit = Infinity) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || limit <= 0) return {};
  const out = {};
  for (const [name, value] of Object.entries(input)) {
    const def = ENCHANTMENTS[name];
    const level = Math.floor(Number(value));
    if (!def || !def.slots.includes(slot) || !Number.isFinite(level) || level < 1) continue;
    out[name] = Math.min(level, def.maxLevel);
    if (Object.keys(out).length >= limit) break;
  }
  return out;
}

function statsFor(slot, rank) {
  return {
    defense: ARMOR_SLOTS.has(slot) ? rank * 2 : 0,
    damage: slot === 'weapon' ? rank * 2 : 0,
    miningSpeed: slot === 'tool' ? 1 + 0.5 * rank : 0,
  };
}

export function makeItem(slot, tier, enchantments = {}, durability = null) {
  const tierDef = TIER_BY_ID[tier];
  if (!SLOT_SET.has(slot) || !tierDef) {
    throw new RangeError(`unknown equipment item: ${tier}_${slot}`);
  }
  const requested = durability == null ? tierDef.durability : Number(durability);
  return {
    id: itemId(slot, tier),
    slot,
    tier,
    maxDurability: tierDef.durability,
    durability: Math.max(0, Math.min(tierDef.durability, Number.isFinite(requested) ? Math.floor(requested) : 0)),
    enchantments: cleanEnchantments(enchantments, slot, tierDef.enchantSlots),
    levelReq: tierDef.levelReq,
    setId: tierDef.setId,
    weight: tierDef.weight,
    stats: statsFor(slot, tierDef.rank),
  };
}

// Generated templates are immutable by convention; rules.js clones on equip.
export const ITEMS = Object.fromEntries(
  EQUIP_SLOTS.flatMap((slot) => TIERS.map((tier) => [itemId(slot, tier.id), makeItem(slot, tier.id)])),
);

function shade(hex, amount) {
  const raw = hex.replace('#', '');
  const channels = [0, 2, 4].map((index) => parseInt(raw.slice(index, index + 2), 16));
  const mix = channels.map((value) => {
    const target = amount >= 0 ? 255 : 0;
    return Math.round(value + (target - value) * Math.abs(amount));
  });
  return `#${mix.map((value) => Math.max(0, Math.min(255, value)).toString(16).padStart(2, '0')).join('')}`;
}

// 16 rows x 16 hex colors, built from masks so it stays deterministic and
// canvas-free. The dark field is an opaque tile background, not alpha.
export function itemIconPixels(slot, tier) {
  const tierDef = TIER_BY_ID[tier] || TIERS[0];
  const kind = SLOT_SET.has(slot) ? slot : 'tool';
  const base = tierDef.color;
  const dark = shade(base, -0.45);
  const light = shade(base, 0.35);
  const outline = '#15151a';
  const accent = '#f8fafc';
  const rows = Array.from({ length: 16 }, () => Array(16).fill(outline));
  const put = (x, y, color) => {
    if (x >= 0 && x < 16 && y >= 0 && y < 16) rows[y][x] = color;
  };
  const rect = (x0, y0, x1, y1, color) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, color);
  };

  if (kind === 'head') {
    rect(4, 2, 11, 3, dark);
    rect(3, 3, 12, 4, base);
    rect(4, 4, 11, 11, base);
    rect(4, 4, 4, 11, dark);
    rect(11, 4, 11, 11, dark);
    rect(6, 7, 9, 7, outline);
    rect(7, 5, 8, 5, light);
    rect(4, 12, 11, 12, dark);
  } else if (kind === 'chest') {
    rect(3, 2, 12, 13, dark);
    rect(4, 3, 11, 12, base);
    rect(2, 3, 3, 5, base);
    rect(12, 3, 13, 5, base);
    rect(7, 4, 8, 11, light);
    rect(5, 7, 6, 9, dark);
    rect(9, 7, 10, 9, dark);
    rect(4, 12, 11, 13, dark);
  } else if (kind === 'legs') {
    rect(3, 2, 12, 3, dark);
    rect(4, 3, 11, 13, dark);
    rect(4, 4, 7, 12, base);
    rect(8, 4, 11, 12, base);
    rect(5, 5, 6, 10, light);
    rect(9, 5, 10, 10, light);
    put(7, 4, outline);
    put(8, 4, outline);
  } else if (kind === 'feet') {
    rect(3, 8, 7, 13, dark);
    rect(8, 8, 12, 13, dark);
    rect(3, 9, 6, 12, base);
    rect(9, 9, 12, 12, base);
    rect(2, 13, 7, 14, base);
    rect(8, 13, 13, 14, base);
    rect(2, 14, 7, 14, dark);
    rect(8, 14, 13, 14, dark);
    rect(4, 10, 5, 10, light);
    rect(10, 10, 11, 10, light);
  } else if (kind === 'weapon') {
    rect(7, 1, 8, 9, light);
    put(7, 0, light);
    rect(6, 2, 6, 7, dark);
    rect(9, 2, 9, 7, dark);
    rect(4, 10, 11, 11, dark);
    rect(7, 12, 8, 13, base);
    rect(6, 14, 9, 14, light);
  } else {
    // tool: pickaxe head with a diagonal haft
    for (let i = 0; i < 9; i++) put(5 + Math.floor(i * 0.6), 13 - i, base);
    rect(3, 3, 12, 5, light);
    rect(2, 4, 3, 7, dark);
    rect(12, 4, 13, 7, dark);
    rect(5, 3, 6, 4, accent);
    rect(9, 3, 10, 4, accent);
    rect(6, 5, 9, 5, dark);
  }

  // Tier pips along the lower-left corner make tiers readable at a glance.
  for (let i = 0; i < tierDef.rank; i++) put(i % 4, 15 - Math.floor(i / 4), light);
  return rows;
}
