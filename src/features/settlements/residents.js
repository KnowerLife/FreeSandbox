/**
 * Deterministic resident descriptors for generated settlements.  Pure data:
 * no THREE, no DOM, no world mutation.  The optional terrain height callback
 * is used once per resident to place them on the surface.
 */
import { SETTLEMENT_CELL } from './layout.js';

const NAMES = Object.freeze([
  'Ada', 'Bram', 'Cora', 'Dale', 'Elan', 'Faye', 'Garrick', 'Hilda', 'Ivor', 'Jenna',
  'Kael', 'Liora', 'Mira', 'Nolan', 'Orin', 'Pia', 'Quinn', 'Rook', 'Sana', 'Tobin',
]);

const ROLES = Object.freeze(['farmer', 'guard', 'merchant', 'villager']);
const ROLE_TABLE = Object.freeze({
  farmer: 'food',
  guard: 'equipment',
  merchant: 'equipment',
  villager: 'resources',
});

const COUNTS = Object.freeze({
  hamlet: [1, 2],
  village: [2, 3],
  town: [4, 6],
  city: [8, 12],
});

const S_COUNT = 0x52_43_4e;
const S_LOT = 0x52_4c_4f;
const S_X = 0x52_58_58;
const S_Z = 0x52_5a_5a;
const S_NAME = 0x52_4e_41;
const S_ROLE = 0x52_52_4f;

export const TRADE_TABLES = Object.freeze({
  resources: Object.freeze({
    planks: Object.freeze({ give: 'planks', want: 'stone', count: 4 }),
    stone: Object.freeze({ give: 'stone', want: 'planks', count: 4 }),
    coal_ore: Object.freeze({ give: 'coal_ore', want: 'bread', count: 2 }),
    iron_ore: Object.freeze({ give: 'iron_ore', want: 'bread', count: 3 }),
  }),
  food: Object.freeze({
    bread: Object.freeze({ give: 'bread', want: 'planks', count: 2 }),
    apple: Object.freeze({ give: 'apple', want: 'planks', count: 2 }),
    coal_ore: Object.freeze({ give: 'coal_ore', want: 'bread', count: 2 }),
  }),
  equipment: Object.freeze({
    iron_ore: Object.freeze({ give: 'iron_ore', want: 'gold_ore', count: 2 }),
    gold_ore: Object.freeze({ give: 'gold_ore', want: 'iron_ore', count: 2 }),
    diamond: Object.freeze({ give: 'diamond', want: 'gold_ore', count: 1 }),
  }),
});

function hash01(seed, x, z, salt) {
  let h = (seed | 0) ^ (salt | 0);
  h = Math.imul(h ^ Math.imul(x | 0, 374761393), 668265263);
  h = Math.imul(h ^ Math.imul(z | 0, 2246822519), 3266489917);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

function surfaceYAt(terrainHeightFn, x, z) {
  if (typeof terrainHeightFn !== 'function') return 1;
  const raw = terrainHeightFn(x, z);
  const y = raw && typeof raw === 'object' ? raw.h : raw;
  return Number.isFinite(y) ? Math.floor(y) + 1 : 1;
}

/** 'market' by day, 'home' at night, guards stay on watch at night. */
export function residentScheduleAt(resident, timeOfDay) {
  const t = Number.isFinite(timeOfDay) ? Math.max(0, Math.min(1, timeOfDay)) : 0;
  const night = t < 0.25 || t >= 0.8;
  if (resident && resident.role === 'guard') return night ? 'guard' : 'market';
  return night ? 'home' : 'market';
}

/** Return a copy of a trade entry, or null when the resident does not offer it. */
export function tradeOfferFor(resident, itemId) {
  if (!resident) return null;
  const table = TRADE_TABLES[resident.tradeTable];
  if (!table || !Object.prototype.hasOwnProperty.call(table, itemId)) return null;
  const offer = table[itemId];
  return { give: offer.give, want: offer.want, count: offer.count };
}

/**
 * Build spawn descriptors for a settlement.  Positions are deterministic and
 * sit inside the settlement's own 64x64 cell; `terrainHeightFn(x,z)` supplies
 * the integer surface y when available.
 */
export function residentSpawnDescriptors(settlement, seed, terrainHeightFn) {
  if (!settlement) return [];
  const s = seed | 0;
  const bounds = COUNTS[settlement.type] || COUNTS.hamlet;
  const count = bounds[0] + Math.floor(hash01(s, settlement.cx, settlement.cz, S_COUNT) * (bounds[1] - bounds[0] + 1));
  const originX = settlement.cx * SETTLEMENT_CELL;
  const originZ = settlement.cz * SETTLEMENT_CELL;
  const roleShift = Math.floor(hash01(s, settlement.cx, settlement.cz, S_ROLE) * ROLES.length);
  const out = [];

  for (let i = 0; i < count; i++) {
    const lot = settlement.lots.length
      ? settlement.lots[(i + roleShift) % settlement.lots.length]
      : null;
    const baseX = lot ? lot.x : 32;
    const baseZ = lot ? lot.z : 32;
    const halfW = lot ? Math.floor(lot.w / 2) : 1;
    const halfD = lot ? Math.floor(lot.d / 2) : 1;
    const x = originX + Math.max(2, Math.min(SETTLEMENT_CELL - 3,
      baseX + Math.floor(hash01(s, i, 1, S_X) * (halfW * 2 + 1)) - halfW));
    const z = originZ + Math.max(2, Math.min(SETTLEMENT_CELL - 3,
      baseZ + Math.floor(hash01(s, i, 1, S_Z) * (halfD * 2 + 1)) - halfD));
    const nameIndex = (Math.floor(hash01(s, i, 2, S_NAME) * NAMES.length) + i) % NAMES.length;
    const role = ROLES[(i + roleShift) % ROLES.length];
    const descriptor = {
      id: `res-${settlement.cx}-${settlement.cz}-${i}`,
      type: 'resident',
      name: i < NAMES.length ? NAMES[nameIndex] : `${NAMES[nameIndex]}${i + 1}`,
      x,
      y: surfaceYAt(terrainHeightFn, x, z),
      z,
      role,
      tradeTable: ROLE_TABLE[role],
      schedule: 'home',
    };
    descriptor.schedule = residentScheduleAt(descriptor, 0.5);
    out.push(descriptor);
  }
  return out;
}
