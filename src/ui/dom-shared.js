import * as THREE from 'three';
import { BLOCKS, BLOCK_BY_ID, RECIPES } from '../core/constants.js?v=148a';
import { generateWorld } from '../world/generate.js?v=148a';
import { makeBlockGeometry } from '../render/blockGeometry.js?v=148a';
import { blockSwatchUrl, createMaterials } from '../render/textures.js?v=148a';
import { EQUIP_SLOTS, ENCHANTMENTS, TIERS, TIER_BY_ID, itemId } from '../features/equipment/items.js?v=148a';
import { totalStats, repairCost, enchantCost } from '../features/equipment/rules.js?v=148a';
import {
  t,
  msg,
  formatMessage,
  contentName,
  onLocaleChange,
  getLocale,
  formatNumber,
  formatTime,
} from '../i18n/index.js?v=148a';

export const preview = { state: null };
export const previewMeta = { lastSeed: null };
export const hotbarState = { last: null };
export const craftingState = { last: null };
export const inventoryRefreshListeners = new Set();

export const UI_DENSITIES = new Set(['compact', 'normal', 'comfortable']);
export const SURVIVAL_DEFAULT_MAX = { health: 20, hunger: 20, oxygen: 10 };
export const HUD_KEYS = [
  'seed', 'blocks', 'fps', 'status', 'target', 'time', 'selected', 'save', 'net',
  'level', 'xp', 'equipment', 'health', 'hunger', 'oxygen',
  'maxHealth', 'maxHunger', 'maxOxygen',
];
export const SORT_LABEL_KEYS = {
  default: 'inventory.sortDefault',
  name: 'crafting.nameAz',
  count: 'inventory.sortCount',
  type: 'inventory.sortType',
};
export const SORT_MODES = new Set(Object.keys(SORT_LABEL_KEYS));
export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

export function fmtNum(value, options) {
  const numeric = Number(value);
  return formatNumber(getLocale(), Number.isFinite(numeric) ? numeric : 0, options);
}

export function formatSeed(seed) {
  if (seed == null) return '';
  const numeric = Number(seed);
  return Number.isFinite(numeric)
    ? fmtNum(numeric, { maximumFractionDigits: 0 })
    : String(seed);
}

export function isDescriptor(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value) && typeof value.key === 'string';
}

export function resolveMessageVars(vars = {}) {
  const out = {};
  for (const [key, value] of Object.entries(vars)) {
    if (isDescriptor(value)) out[key] = formatMessage(value);
    else if (key === 'reason' && typeof value === 'string') out[key] = localizeReason(value);
    else out[key] = value;
  }
  return out;
}

export function localizeReason(value) {
  if (value == null) return '';
  const text = String(value);
  const exact = {
    'invalid item': 'equipment.reason.invalid_item',
    'invalid slot': 'equipment.reason.invalid_slot',
    'invalid tier': 'equipment.reason.invalid_tier',
    'invalid item shape': 'equipment.reason.invalid_item_shape',
    'invalid item tier': 'equipment.reason.invalid_item_tier',
    'no item in slot': 'equipment.reason.no_item_in_slot',
    'already at full durability': 'equipment.reason.full_durability',
    'unknown enchantment': 'equipment.reason.unknown_enchantment',
    'no enchant slots left': 'equipment.reason.no_slots',
    'invalid enchantment': 'equipment.reason.invalid_enchantment',
  };
  if (exact[text]) return t(exact[text]);

  let match = text.match(/^requires level\s+(\d+)$/i);
  if (match) return t('equipment.reason.requires_level', { level: fmtNum(match[1]) });
  match = text.match(/^need\s+(\d+)\s+xp$/i);
  if (match) return t('equipment.reason.need_xp', { xp: fmtNum(match[1]) });
  match = text.match(/^need\s+(\d+)\s+(.+)$/i);
  if (match) {
    return t('equipment.reason.need_cost', {
      amount: fmtNum(match[1]),
      resource: contentName('block', match[2]),
    });
  }
  match = text.match(/^(.+?)\s+cannot go on\s+(.+)$/i);
  if (match) {
    return t('equipment.reason.enchant_slot', {
      name: contentName('enchant', match[1]),
      slot: contentName('slot', match[2]),
    });
  }
  match = text.match(/^(.+?)\s+is already at max level$/i);
  if (match) return t('equipment.reason.enchant_max', { name: contentName('enchant', match[1]) });
  return text;
}

export function messageText(value, extraVars = {}) {
  if (value == null) return '';
  if (isDescriptor(value)) {
    return formatMessage({
      key: value.key,
      vars: resolveMessageVars({ ...value.vars, ...extraVars }),
    });
  }
  return formatMessage(value, extraVars);
}

export function localizedCount(key, count, extraVars = {}) {
  const raw = Number(count);
  if (!Number.isFinite(raw)) return messageText(count, extraVars);
  const message = t(key, { ...extraVars, count: raw });
  return message.replace(String(raw), fmtNum(raw));
}

export function localizeContentName(value) {
  if (isDescriptor(value)) return messageText(value);
  const text = String(value ?? '');
  const def = BLOCKS.find((block) => block.id === text || block.name === text);
  return def ? contentName('block', def.id) : text;
}

export function typeName(type) {
  const keys = {
    block: 'content.type.block',
    food: 'content.type.food',
    material: 'content.type.material',
  };
  return t(keys[type] || 'content.type.unknown');
}

function localizeSavedTime(hours, minutes, seconds) {
  const date = new Date(2000, 0, 1, Number(hours), Number(minutes), Number(seconds));
  return formatTime(getLocale(), date, {
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  });
}

export function normalizeTime(value) {
  if (isDescriptor(value)) return messageText(value);
  const text = String(value ?? '').trim();
  if (/^day$/i.test(text)) return t('hud.day');
  if (/^night$/i.test(text)) return t('hud.night');
  return text;
}

export function normalizeNet(value) {
  if (isDescriptor(value)) return messageText(value);
  const text = String(value ?? '').trim();
  if (/^online$/i.test(text)) return t('hud.online');
  if (/^offline$/i.test(text)) return t('hud.offline');
  return text;
}

export function normalizeSave(value) {
  if (isDescriptor(value)) return messageText(value);
  const text = String(value ?? '');
  let match = text.match(/^Save:\s*(.*)$/i);
  if (match) {
    return match[1] && match[1] !== '-'
      ? t('hud.save', { time: match[1] })
      : t('hud.saveEmpty');
  }
  match = text.match(/^Save\s+(\d{1,2}):(\d{2}):(\d{2})$/i);
  if (match) return t('hud.saveAt', { time: localizeSavedTime(match[1], match[2], match[3]) });
  return text;
}

export function normalizeTarget(value) {
  if (isDescriptor(value)) return messageText(value);
  const text = String(value ?? '');
  if (text === 'No block') return t('hud.noBlock');
  let match = text.match(/^(.+?)\s+\((-?\d+),\s*(-?\d+),\s*(-?\d+)\)$/);
  if (match) {
    return t('hud.targetBlock', {
      name: localizeContentName(match[1]),
      x: fmtNum(match[2]),
      y: fmtNum(match[3]),
      z: fmtNum(match[4]),
    });
  }
  match = text.match(/^(?:Block:\s*)?(.+?)\s+at\s+(-?\d+)\s+(-?\d+)\s+(-?\d+)$/i);
  if (match) {
    return t('hud.targetBlock', {
      name: localizeContentName(match[1]),
      x: fmtNum(match[2]),
      y: fmtNum(match[3]),
      z: fmtNum(match[4]),
    });
  }
  return text;
}

export function normalizeGearCount(value) {
  if (isDescriptor(value)) return messageText(value);
  const text = String(value ?? '');
  const match = text.match(/^(\d+)\s*\/\s*6$/);
  if (match) return t('hud.gear', { count: fmtNum(match[1]) });
  const numeric = Number(text);
  return text.trim() && Number.isFinite(numeric)
    ? t('hud.gear', { count: fmtNum(numeric) })
    : text;
}

export function numericText(value, key, varName) {
  if (isDescriptor(value)) return messageText(value);
  const text = String(value ?? '');
  const numeric = Number(text);
  return text.trim() && Number.isFinite(numeric)
    ? t(key, { [varName]: fmtNum(numeric) })
    : text;
}

/** Apply a UI density to the document root and body (CSS reads data-ui-density). */
