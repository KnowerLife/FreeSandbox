import * as THREE from 'three';
import { BLOCKS, BLOCK_BY_ID, RECIPES } from '../core/constants.js?v=148a';
import { generateWorld } from '../world/generate.js?v=148a';
import { makeBlockGeometry } from '../render/blockGeometry.js?v=148a';
import { blockSwatchUrl, createMaterials } from '../render/textures.js?v=148a';
import { EQUIP_SLOTS, ENCHANTMENTS, TIERS, TIER_BY_ID, itemId } from '../features/equipment/items.js?v=148a';
import { totalStats, repairCost, enchantCost } from '../features/equipment/rules.js?v=148a';
import { t, msg, formatMessage, contentName, onLocaleChange, getLocale, formatNumber, formatTime } from '../i18n/index.js?v=148a';
import * as S from './dom-shared.js?v=148a';

const { escapeHtml, fmtNum, formatSeed, isDescriptor, resolveMessageVars, localizeReason, messageText, UI_DENSITIES, SURVIVAL_DEFAULT_MAX, HUD_KEYS, SORT_LABEL_KEYS, SORT_MODES, inventoryRefreshListeners } = S;

export function renderHotbar(selected, onSelect, inventory = {}, blocks = BLOCKS) {
  S.hotbarState.last = {
    selected,
    onSelect,
    inventory: { ...inventory },
    blocks,
  };
  const hotbar = document.getElementById('hotbar');
  if (!hotbar) return;
  hotbar.innerHTML = '';
  blocks.forEach((b, i) => {
    const count = inventory[b.id] ?? 0;
    const btn = document.createElement('button');
    btn.className = `hotbar-slot ${selected === b.id ? 'active' : ''} ${count <= 0 ? 'empty' : ''}`;
    btn.title = t('hud.hotbarSlotTitle', { name: contentName('block', b.id), count: fmtNum(count) });
    btn.setAttribute('aria-label', t('hud.hotbarSlotAria', {
      name: contentName('block', b.id),
      index: fmtNum(i + 1),
      count: fmtNum(count),
    }));
    btn.setAttribute('aria-pressed', selected === b.id ? 'true' : 'false');
    const shortcut = i < 9 ? String(i + 1) : i === 9 ? '0' : '·';
    btn.innerHTML = `<span>${escapeHtml(shortcut)}</span><div class="block-swatch" style="${swatchStyle(b, blocks)}"></div><div class="count">${escapeHtml(fmtNum(count))}</div>`;
    btn.addEventListener('click', () => onSelect(b.id));
    hotbar.appendChild(btn);
  });
  const selectedCount = inventory[selected] ?? 0;
  const helpBox = document.getElementById('helpBox');
  if (helpBox) {
    helpBox.innerHTML = `<strong>${escapeHtml(contentName('block', selected))}</strong> <span style="color:#c8bfdc">×${escapeHtml(fmtNum(selectedCount))}</span><br>${escapeHtml(t('hud.helpDesktop'))}<br>${escapeHtml(t('hud.helpMobile'))}`;
  }
}


export function renderCrafting(inventory, onCraft, recipes = RECIPES, blocks = BLOCKS) {
  S.craftingState.last = { inventory: { ...inventory }, onCraft, recipes, blocks };
  const el = document.getElementById('craftPanel');
  if (!el) return;
  el.innerHTML = `<div style="font-family:var(--px);font-size:10px;color:#fff;margin-bottom:8px;text-shadow:2px 2px 0 rgba(0,0,0,.4)">${escapeHtml(t('crafting.title'))}</div><div style="display:grid;gap:0">` + recipes.map((r) => {
    const can = Object.entries(r.from).every(([id, n]) => (inventory[id] ?? 0) >= n);
    const from = Object.entries(r.from).map(([id, n]) => t('content.amount', {
      name: contentName('block', id), amount: fmtNum(n),
    })).join(' + ');
    const to = Object.entries(r.to).map(([id, n]) => t('content.amount', {
      name: contentName('block', id), amount: fmtNum(n),
    })).join(', ');
    const recipeName = contentName('recipe', r.id);
    return `<div style="display:grid;grid-template-columns:1fr auto;gap:8px;align-items:center;padding:8px 0;border-top:2px solid #3d3456">
      <div style="font-size:12px;color:#b8acd0;min-width:0"><div style="color:#fff;font-weight:600;font-family:var(--px);font-size:9px;margin-bottom:2px">${escapeHtml(recipeName)}</div><div style="overflow-wrap:anywhere">${escapeHtml(from)} → ${escapeHtml(to)}</div></div>
      <button class="btn ${can ? 'btn-primary' : 'btn-ghost'}" data-craft="${escapeHtml(r.id)}" ${can ? '' : 'disabled'} style="padding:8px 10px;min-height:34px;font-size:8px;white-space:nowrap">${escapeHtml(can ? t('equipment.craft') : t('crafting.need'))}</button>
    </div>`;
  }).join('') + `</div>`;
  el.querySelectorAll('[data-craft]').forEach((btn) => btn.addEventListener('click', () => onCraft(btn.dataset.craft)));
}

/* ---------- Inventory modal helpers ---------- */
function eventKeyCode(e) {
  if (e.code) return e.code;
  const key = e.key;
  if (key === ' ') return 'Space';
  if (key === 'Shift') return 'ShiftLeft';
  if (/^[0-9]$/.test(key)) return `Digit${key}`;
  if (/^[a-zA-Z]$/.test(key)) return `Key${key.toUpperCase()}`;
  return key || '';
}

function isTextEntry(target) {
  if (!target || target.nodeType !== 1) return false;
  return target.isContentEditable || target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT';
}

// Swatches use the real generated 16x16 top-face pixels through the texture
// module's URL helper. The flat block colour remains only as a fallback when
// no generated URL is available (unknown id / headless generate failure).
function swatchStyle(id, blocks = BLOCKS) {
  const def = typeof id === 'string' ? blocks.find((b) => b.id === id) : id;
  const url = blockSwatchUrl(id, blocks);
  if (url) return `background-image:url('${url}');background-size:contain;background-repeat:no-repeat`;
  const color = def?.top ?? def?.color;
  return color ? `background:${escapeHtml(color)}` : 'background:var(--panel-border)';
}

function itemType(def) {
  if (def?.type || def?.category) return String(def.type || def.category);
  if (Number(def?.food) > 0) return 'food';
  if (def && (def.placeable === false || def.solid === false)) return 'material';
  return 'block';
}

function isPlaceable(def) {
  if (!def) return false;
  if (typeof def.placeable === 'boolean') return def.placeable;
  if (Number(def.food) > 0) return false;
  return def.solid !== false;
}

function itemDescription(def) {
  if (!def) return '';
  const authored = def.description || def.use || def.desc;
  if (authored) return String(authored);
  if (Number(def.food) > 0) return t('content.food', { amount: fmtNum(def.food) });
  if (isPlaceable(def)) return t('content.placeable');
  return t('content.material');
}

/** Availability of a recipe against an inventory snapshot. Craft-all uses the
 *  conservative per-ingredient minimum so a batch never spends resources that
 *  a previous craft in the same batch needed. */

export function getRecipeCounts(recipe, inventory = {}) {
  const from = Object.entries(recipe?.from || {});
  const to = Object.entries(recipe?.to || {});
  const missing = [];
  let max = Infinity;
  for (const [id, amount] of from) {
    const need = Math.max(0, Math.floor(Number(amount) || 0));
    const have = Math.max(0, Math.floor(Number(inventory?.[id]) || 0));
    if (have < need) missing.push({ id, need, have, short: need - have });
    max = Math.min(max, need > 0 ? Math.floor(have / need) : 99);
  }
  if (!Number.isFinite(max)) max = 99;
  return { can: missing.length === 0, max: Math.max(0, Math.min(99, max)), missing, from, to };
}

export function itemChip(id, amount, blockById, inventory, missing, blocks = BLOCKS) {
  const def = blockById[id];
  const name = contentName('block', id);
  const have = Number(inventory?.[id]) || 0;
  const aria = t('inventory.chipAria', {
    name, amount: fmtNum(amount), have: fmtNum(have),
  });
  const title = t('content.amount', { name, amount: fmtNum(amount) });
  return `<button type="button" class="inv-chip ${missing ? 'missing' : ''}" data-item="${escapeHtml(id)}" aria-label="${escapeHtml(aria)}" title="${escapeHtml(title)}"><span class="block-swatch" style="${swatchStyle(def || id, blocks)}"></span><span>${escapeHtml(title)}</span></button>`;
}

/**
 * Wire the dedicated Inventory/Crafting modal. Game state is read through
 * getState() on every open/refresh; nothing here writes to game.inventory
 * directly. Sorting only reorders the displayed copy of the slot list.
 */

