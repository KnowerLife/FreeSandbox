import * as THREE from 'three';
import { BLOCKS, BLOCK_BY_ID, RECIPES } from '../core/constants.js?v=148a';
import { generateWorld } from '../world/generate.js?v=148a';
import { makeBlockGeometry } from '../render/blockGeometry.js?v=148a';
import { blockSwatchUrl, createMaterials } from '../render/textures.js?v=148a';
import { EQUIP_SLOTS, ENCHANTMENTS, TIERS, TIER_BY_ID, itemId } from '../features/equipment/items.js?v=148a';
import { totalStats, repairCost, enchantCost } from '../features/equipment/rules.js?v=148a';
import { t, msg, formatMessage, contentName, onLocaleChange, getLocale, formatNumber, formatTime } from '../i18n/index.js?v=148a';
import * as S from './dom-shared.js?v=148a';
import { getRecipeCounts, itemChip } from './dom-hotbar.js?v=148a';

const { escapeHtml, fmtNum, formatSeed, isDescriptor, resolveMessageVars, localizeReason, messageText, UI_DENSITIES, SURVIVAL_DEFAULT_MAX, HUD_KEYS, SORT_LABEL_KEYS, SORT_MODES, inventoryRefreshListeners, typeName } = S;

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

export function createInventoryUI({
  getState,
  onCraft,
  onSelect,
  onEat,
  onEquip,
  onUnequip,
  onRepair,
  onEnchant,
  onCraftEquipment,
  onOpen,
  onClose,
} = {}) {
  const modal = document.getElementById('inventoryModal');
  if (!modal) return null;
  const card = modal.querySelector('.inventory-card');
  const grid = document.getElementById('invGrid');
  const recipesEl = document.getElementById('invRecipes');
  const filters = {
    search: document.getElementById('invSearch'),
    ownedOnly: document.getElementById('invOwnedOnly'),
    count: document.getElementById('invVisibleCount'),
  };
  const panels = {
    inventory: document.getElementById('invPanelInventory'),
    crafting: document.getElementById('invPanelCrafting'),
    equipment: document.getElementById('invPanelEquipment'),
  };
  const equipmentEls = {
    summary: document.getElementById('invEquipSummary'),
    slots: document.getElementById('invEquipSlots'),
    owned: document.getElementById('invEquipOwned'),
    craft: document.getElementById('invEquipCraft'),
  };
  const tabs = [...modal.querySelectorAll('[data-tab]')];
  const sortButtons = [...modal.querySelectorAll('[data-sort]')];
  const sortState = document.getElementById('invSortState');
  const detail = {
    swatch: document.getElementById('invDetailSwatch'),
    name: document.getElementById('invDetailName'),
    meta: document.getElementById('invDetailMeta'),
    count: document.getElementById('invDetailCount'),
    desc: document.getElementById('invDetailDesc'),
    type: document.getElementById('invDetailType'),
    placeable: document.getElementById('invDetailPlaceable'),
    food: document.getElementById('invDetailFood'),
    select: document.getElementById('invSelectBtn'),
    eat: document.getElementById('invEatBtn'),
  };
  const state = {
    open: false,
    tab: 'inventory',
    sort: 'default',
    search: '',
    ownedOnly: false,
    selectedId: null,
    displayedIds: [],
    inventory: {},
    blocks: BLOCKS,
    recipes: RECIPES,
    blockById: {},
    equipment: null,
    equipmentItems: [],
    equipmentStats: null,
    returnToPause: false,
  };

  function readState() {
    const s = getState?.() || null;
    if (!s) return null;
    state.inventory = s.inventory || {};
    state.blocks = s.blocks || BLOCKS;
    state.recipes = s.recipes || RECIPES;
    state.blockById = Object.fromEntries(state.blocks.map((b) => [b.id, b]));
    state.equipment = s.equipment || null;
    state.equipmentItems = Array.isArray(s.equipmentItems) ? s.equipmentItems : [];
    state.equipmentStats = s.equipmentStats || (state.equipment ? totalStats(state.equipment) : null);
    state.playerName = s.playerName || s.name || state.playerName || 'Player';
    return s;
  }

  function renderDetail(id) {
    const def = state.blockById[id];
    const count = Number(state.inventory[id]) || 0;
    const food = Number(def?.food) || 0;
    const type = itemType(def);
    const placeable = isPlaceable(def);
    if (!def) {
      detail.swatch.setAttribute('style', swatchStyle(null, state.blocks));
      detail.name.textContent = t('inventory.noSelection');
      detail.meta.textContent = t('inventory.noSelectionHint');
      detail.count.textContent = '—';
      detail.desc.textContent = t('inventory.inspectHint');
      detail.type.textContent = '—';
      detail.placeable.textContent = '—';
      detail.food.textContent = '—';
      detail.food.classList.add('hidden');
      detail.select.classList.add('hidden');
      detail.eat.classList.add('hidden');
      return;
    }
    const name = contentName('block', id);
    detail.swatch.setAttribute('style', swatchStyle(def, state.blocks));
    detail.name.textContent = name;
    detail.meta.textContent = [
      typeName(type),
      placeable ? t('content.placeableYes') : t('content.placeableNo'),
      food ? t('content.foodBonus', { amount: fmtNum(food) }) : '',
    ].filter(Boolean).join(' · ');
    detail.count.textContent = `×${fmtNum(count)}`;
    detail.desc.textContent = itemDescription(def);
    detail.type.textContent = t('content.type', { type: typeName(type) });
    detail.placeable.textContent = placeable ? t('content.placeableYes') : t('content.placeableNo');
    detail.food.textContent = t('content.foodBonus', { amount: fmtNum(food) });
    detail.food.classList.toggle('hidden', !food);
    detail.select.classList.remove('hidden');
    detail.select.setAttribute('aria-label', t('inventory.selectHotbarAria', { name }));
    detail.eat.classList.toggle('hidden', !food || count <= 0);
    detail.eat.setAttribute('aria-label', t('inventory.eatOneAria', { name }));
  }

  function inspect(id) {
    if (!id) return;
    state.selectedId = id;
    for (const slot of grid.querySelectorAll('[data-item]')) {
      slot.setAttribute('aria-current', slot.dataset.item === id ? 'true' : 'false');
    }
    renderDetail(id);
  }

  function renderGrid() {
    const total = state.blocks.length;
    const query = state.search.trim().toLowerCase();
    const entries = state.blocks.map((def, index) => ({
      def,
      id: def.id,
      index,
      name: contentName('block', def.id),
      count: Number(state.inventory[def.id]) || 0,
      type: itemType(def),
    })).filter((entry) => {
      if (state.ownedOnly && entry.count <= 0) return false;
      const haystack = [entry.name, entry.id, typeName(entry.type)].join(' ').toLowerCase();
      return !query || haystack.includes(query);
    });
    if (state.sort !== 'default') {
      entries.sort((a, b) => {
        let cmp = 0;
        if (state.sort === 'name') cmp = a.name.localeCompare(b.name, getLocale());
        else if (state.sort === 'count') cmp = b.count - a.count;
        else cmp = typeName(a.type).localeCompare(typeName(b.type), getLocale()) || a.name.localeCompare(b.name, getLocale());
        return cmp || a.index - b.index;
      });
    }
    state.displayedIds = entries.map((e) => e.id);
    grid.innerHTML = entries.length
      ? entries.map((e) => {
        const food = Number(e.def.food) || 0;
        const foodNote = food ? `, ${t('content.foodBonus', { amount: fmtNum(food) })}` : '';
        const aria = t('inventory.slotAria', {
          name: e.name,
          count: fmtNum(e.count),
          type: typeName(e.type),
          foodNote,
        });
        return `<button type="button" class="inv-slot ${e.count <= 0 ? 'empty' : ''}" data-item="${escapeHtml(e.id)}" aria-label="${escapeHtml(aria)}" aria-current="${state.selectedId === e.id ? 'true' : 'false'}"><span class="block-swatch" style="${swatchStyle(e.def, state.blocks)}"></span><span class="inv-slot-name">${escapeHtml(e.name)}</span><span class="inv-slot-count">${escapeHtml(fmtNum(e.count))}</span></button>`;
      }).join('')
      : `<p class="inv-empty">${escapeHtml(t('inventory.noMatches'))}</p>`;
    if (filters.count) filters.count.textContent = entries.length === total
      ? t('inventory.allItemsCount', { count: fmtNum(total) })
      : t('inventory.visibleCount', { count: fmtNum(entries.length), total: fmtNum(total) });
    for (const btn of sortButtons) btn.setAttribute('aria-pressed', String(btn.dataset.sort === state.sort));
    if (sortState) sortState.textContent = t(SORT_LABEL_KEYS[state.sort] || SORT_LABEL_KEYS.default);
  }

  function equipSwatch(item) {
    const color = item?.tier ? (TIER_BY_ID[item.tier]?.color || '#888888') : '#242030';
    return `<span class="equip-swatch" style="background:${escapeHtml(color)}" aria-hidden="true"></span>`;
  }

  function itemLabel(item) {
    return t('equipment.itemLabel', {
      tier: contentName('tier', item?.tier || '?'),
      slot: contentName('slot', item?.slot || '?'),
    });
  }

  function enchantText(item) {
    const entries = Object.entries(item?.enchantments || {});
    if (!entries.length) return t('equipment.noEnchants');
    return entries.map(([name, level]) => t('equipment.enchantLevel', {
      name: contentName('enchant', name), level: fmtNum(level),
    })).join(', ');
  }

  function costText(cost) {
    if (!cost) return '';
    if (cost.resource) {
      return t('equipment.costResource', {
        amount: fmtNum(cost.amount),
        resource: contentName('block', cost.resource),
      });
    }
    const parts = [t('equipment.costXp', { amount: fmtNum(cost.xp ?? 0) })];
    for (const [resource, amount] of Object.entries(cost.resources || {})) {
      parts.push(t('equipment.costResource', {
        amount: fmtNum(amount),
        resource: contentName('block', resource),
      }));
    }
    return parts.join(' + ');
  }

  function durabilityBar(item) {
    const max = Math.max(1, Number(item?.maxDurability) || 1);
    const value = Math.max(0, Math.min(max, Number(item?.durability) || 0));
    const pct = Math.round((value / max) * 100);
    const tone = pct <= 25 ? 'low' : pct <= 55 ? 'mid' : 'high';
    const aria = t('equipment.durabilityAria', { value: fmtNum(value), max: fmtNum(max) });
    return `<div class="equip-durability" role="progressbar" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${value}" aria-label="${escapeHtml(aria)}"><span class="equip-durability-fill ${tone}" style="width:${pct}%"></span></div>`;
  }

  function enchantChips(item) {
    const entries = Object.entries(item?.enchantments || {}).filter(([, level]) => Number(level) > 0);
    if (!entries.length) return `<span class="equip-enchant-none">${escapeHtml(t('equipment.noEnchants'))}</span>`;
    return `<span class="equip-enchants">${entries.map(([name, level]) => `<span class="equip-enchant-chip">${escapeHtml(t('equipment.enchantLevel', {
      name: contentName('enchant', name), level: fmtNum(level),
    }))}</span>`).join('')}</span>`;
  }

  function drawEquipmentProfile() {
    const canvas = document.getElementById('equipProfileCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width, h = canvas.height;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0,0,w,h);
    ctx.fillStyle = '#171225';
    ctx.fillRect(0,0,w,h);
    // simple pixelated character portrait
    const skin = '#e6b89c';
    const hair = '#4b3526';
    const shirt = '#5b8cff';
    const pants = '#3b4252';
    const boots = '#5a4636';
    const outline = '#1a1428';
    const px = (x,y,cw=1,ch=1,c=skin) => { ctx.fillStyle=c; ctx.fillRect(x,y,cw,ch); };
    // shadow
    px(20,56,24,2,'rgba(0,0,0,.35)');
    // legs
    px(24,40,6,12,pants); px(34,40,6,12,pants);
    px(24,52,6,4,boots); px(34,52,6,4,boots);
    // body
    px(22,28,20,13,shirt);
    // arms
    px(18,30,4,10,shirt); px(42,30,4,10,shirt);
    px(18,40,4,4,skin); px(42,40,4,4,skin);
    // head
    px(24,14,16,14,skin);
    // hair
    px(24,12,16,4,hair); px(22,14,2,6,hair); px(40,14,2,6,hair);
    // eyes
    px(28,20,2,2,outline); px(34,20,2,2,outline);
    // mouth
    px(29,24,6,1,'#8a5a4a');
    // outline accents
    px(22,28,20,1,outline); px(22,41,20,1,outline);
    const nameEl = document.getElementById('equipProfileName');
    if (nameEl) nameEl.textContent = state.playerName || 'Player';
  }

  function renderEquipment() {
    if (!equipmentEls.summary || !state.equipment) return;
    drawEquipmentProfile();
    const stats = state.equipmentStats || totalStats(state.equipment);
    const level = Math.max(1, Number(state.equipment.level) || 1);
    const xp = Math.max(0, Number(state.equipment.xp) || 0);
    equipmentEls.summary.innerHTML = [
      t('equipment.level', { level: fmtNum(level) }),
      t('equipment.xp', { xp: fmtNum(xp) }),
      t('equipment.summaryDefense', { count: fmtNum(stats.defense) }),
      t('equipment.summaryDamage', { count: fmtNum(stats.damage) }),
      t('equipment.summaryMining', { count: fmtNum(Math.round(stats.miningSpeed * 10) / 10, { maximumFractionDigits: 1 }) }),
      t('equipment.summaryWeight', { count: fmtNum(stats.weight) }),
      t('equipment.summarySpeed', { count: fmtNum(Math.round(stats.speedMult * 100) / 100, { maximumFractionDigits: 2 }) }),
      stats.damageReduction
        ? t('equipment.summarySetBonus', { count: fmtNum(Math.round(stats.damageReduction * 100)) })
        : '',
    ].filter(Boolean).map((text) => `<span>${escapeHtml(text)}</span>`).join('');

    const slots = state.equipment.slots || {};
    equipmentEls.slots.innerHTML = EQUIP_SLOTS.map((slot) => {
      const item = slots[slot];
      if (!item) {
        return `<article class="equip-card equip-slot equip-slot-${escapeHtml(slot)} empty" data-slot="${escapeHtml(slot)}"><div class="equip-card-head">${equipSwatch(null)}<span class="equip-name">${escapeHtml(t('equipment.emptySlot', { slot: contentName('slot', slot) }))}</span></div><span class="equip-meta">${escapeHtml(t('equipment.emptySlotHint'))}</span></article>`;
      }
      const repair = repairCost(item);
      const repairText = repair ? costText(repair) : '';
      const enchants = Object.entries(ENCHANTMENTS).filter(([, def]) => def.slots.includes(slot))
        .map(([name]) => {
          const current = Number(item.enchantments?.[name]) || 0;
          const cost = enchantCost(item, name, current + 1);
          const enchantName = contentName('enchant', name);
          const label = cost.ok
            ? t('equipment.enchantAction', {
              name: enchantName, level: fmtNum(cost.level), cost: costText(cost),
            })
            : localizeReason(cost.reason);
          if (!cost.ok) return '';
          return `<button type="button" data-enchant="${escapeHtml(slot)}" data-enchant-name="${escapeHtml(name)}">${escapeHtml(label)}</button>`;
        }).filter(Boolean).join('');
      const meta = t('equipment.cardMeta', {
        value: fmtNum(item.durability),
        max: fmtNum(item.maxDurability),
        enchantments: enchantText(item),
      });
      return `<article class="equip-card equip-slot equip-slot-${escapeHtml(slot)}" data-slot="${escapeHtml(slot)}"><div class="equip-card-head">${equipSwatch(item)}<span class="equip-name">${escapeHtml(itemLabel(item))}</span></div>
        <span class="equip-meta">${escapeHtml(meta)}</span>
        ${durabilityBar(item)}
        ${enchantChips(item)}
        <div class="equip-actions">
          <button type="button" data-unequip="${escapeHtml(slot)}">${escapeHtml(t('equipment.unequip'))}</button>
          <button type="button" data-repair="${escapeHtml(slot)}">${escapeHtml(t('equipment.repairCost', { cost: repairText }))}</button>
          ${enchants}
        </div></article>`;
    }).join('');

    equipmentEls.owned.innerHTML = state.equipmentItems.length
      ? state.equipmentItems.map((item, index) => {
        const locked = (Number(item?.levelReq) || 1) > level;
        const meta = t('equipment.ownedMeta', {
          value: fmtNum(item?.durability ?? 0),
          max: fmtNum(item?.maxDurability ?? 0),
          level: fmtNum(item?.levelReq ?? 1),
        });
        return `<article class="equip-card"><div class="equip-card-head">${equipSwatch(item)}<span class="equip-name">${escapeHtml(itemLabel(item))}</span></div>
          <span class="equip-meta">${escapeHtml(meta)}</span>
          ${durabilityBar(item)}
          ${enchantChips(item)}
          <div class="equip-actions"><button type="button" data-equip-index="${index}" ${locked ? 'disabled' : ''}>${escapeHtml(locked ? t('equipment.levelTooLow') : t('equipment.equip'))}</button></div></article>`;
      }).join('')
      : `<p class="equip-meta">${escapeHtml(t('equipment.noGear'))}</p>`;

    equipmentEls.craft.innerHTML = EQUIP_SLOTS.flatMap((slot) => TIERS.map((tier) => {
      const id = itemId(slot, tier.id);
      const locked = tier.levelReq > level;
      const meta = t('equipment.tierLine', {
        level: fmtNum(tier.levelReq),
        durability: fmtNum(tier.durability),
        repair: contentName('block', tier.repair),
      });
      const action = locked ? t('equipment.level', { level: fmtNum(tier.levelReq) }) : t('equipment.craft');
      return `<article class="equip-card"><div class="equip-card-head">${equipSwatch({ tier: tier.id })}<span class="equip-name">${escapeHtml(itemLabel({ tier: tier.id, slot }))}</span></div>
        <span class="equip-meta">${escapeHtml(meta)}</span>
        <div class="equip-actions"><button type="button" data-craft-equip="${escapeHtml(id)}" ${locked ? 'disabled' : ''}>${escapeHtml(action)}</button></div></article>`;
    })).join('');
  }

  function renderRecipes() {
    const groups = [
      { key: 'can', title: t('inventory.canCraft'), hint: t('inventory.craftReadyHint'), recipes: [] },
      { key: 'need', title: t('inventory.needMaterials'), hint: t('inventory.craftMissingHint'), recipes: [] },
    ];
    for (const recipe of state.recipes) {
      const info = getRecipeCounts(recipe, state.inventory);
      const recipeName = contentName('recipe', recipe.id);
      const missingById = new Set(info.missing.map((m) => m.id));
      const inputs = info.from.map(([id, n]) => itemChip(id, n, state.blockById, state.inventory, missingById.has(id), state.blocks)).join('');
      const outputs = info.to.map(([id, n]) => itemChip(id, n, state.blockById, state.inventory, false, state.blocks)).join('');
      const missingText = info.missing.map((m) => t('inventory.missingMore', {
        name: contentName('block', m.id), count: fmtNum(m.short),
      })).join('; ');
      const craftAll = info.max > 1
        ? `<button type="button" class="btn btn-secondary" data-craft-all="${escapeHtml(recipe.id)}" data-count="${info.max}" aria-label="${escapeHtml(t('inventory.craftAllAria', { name: recipeName, count: fmtNum(info.max) }))}">${escapeHtml(t('inventory.craftAll', { count: fmtNum(info.max) }))}</button>`
        : '';
      const stateText = info.can
        ? t('inventory.canCraftCount', { count: fmtNum(info.max) })
        : t('inventory.needMaterialsCount', { count: fmtNum(info.max) });
      groups[info.can ? 0 : 1].recipes.push(`<article class="inv-recipe" aria-label="${escapeHtml(t('inventory.recipeAria', { name: recipeName }))}">
        <div class="inv-recipe-head"><span class="inv-recipe-name">${escapeHtml(recipeName)}</span><span class="inv-recipe-state ${info.can ? '' : 'need'}">${escapeHtml(stateText)}</span></div>
        <div class="inv-recipe-flow">${inputs}<span aria-hidden="true">→</span>${outputs}</div>
        <div class="inv-recipe-actions">
          <button type="button" class="btn ${info.can ? 'btn-primary' : 'btn-ghost'}" data-craft="${escapeHtml(recipe.id)}" aria-label="${escapeHtml(t('inventory.craftOneAria', { name: recipeName }))}" ${info.can ? '' : 'disabled'}>${escapeHtml(info.can ? t('inventory.craftOne') : t('crafting.need'))}</button>
          ${craftAll}
          <span class="inv-missing">${escapeHtml(missingText || t('inventory.available', { count: fmtNum(info.max) }))}</span>
        </div>
      </article>`);
    }
    recipesEl.innerHTML = groups.map((group) => group.recipes.length
      ? `<section class="inv-recipe-group" data-group="${group.key}" aria-label="${escapeHtml(group.title)}"><h3>${escapeHtml(group.title)} <span>(${fmtNum(group.recipes.length)})</span><small>${escapeHtml(group.hint)}</small></h3>${group.recipes.join('')}</section>`
      : '').join('');
  }

  function setTab(tab, focus = false) {
    state.tab = ['inventory', 'crafting', 'equipment'].includes(tab) ? tab : 'inventory';
    for (const btn of tabs) {
      const active = btn.dataset.tab === state.tab;
      btn.setAttribute('aria-selected', String(active));
      btn.tabIndex = active ? 0 : -1;
      if (active && focus) btn.focus();
    }
    for (const [name, panel] of Object.entries(panels)) panel?.classList.toggle('hidden', name !== state.tab);
    refresh();
  }

  function refresh() {
    if (!readState()) return;
    renderGrid();
    renderRecipes();
    renderEquipment();
    renderDetail(state.selectedId);
  }

  function open() {
    if (state.open) return true;
    const s = readState();
    if (!s) return false;
    // Open with the current hotbar item described so the detail panel is never
    // empty; tapping or focusing any slot then replaces it.
    if (!state.selectedId && s.selected && state.blockById[s.selected]) state.selectedId = s.selected;
    state.returnToPause = !!s.paused;
    state.open = true;
    modal.classList.remove('hidden');
    onOpen?.(state.returnToPause);
    setTab(state.tab, true);
    return true;
  }

  function close() {
    if (!state.open) return false;
    state.open = false;
    modal.classList.add('hidden');
    const toPause = state.returnToPause;
    onClose?.(toPause);
    if (!document.activeElement || document.activeElement === document.body) {
      (toPause ? document.getElementById('inventoryBtn') : document.getElementById('invBtn'))?.focus?.();
    }
    return true;
  }

  function focusable() {
    return [...modal.querySelectorAll('button:not([disabled]), [tabindex="0"], a[href], input, select, textarea')]
      .filter((el) => !el.classList.contains('hidden') && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden');
  }

  function trapFocus(shift) {
    const list = focusable();
    if (!list.length) { modal.focus?.(); return; }
    const first = list[0], last = list[list.length - 1];
    const active = document.activeElement;
    if (!modal.contains(active)) { (shift ? last : first).focus(); return; }
    if (shift && active === first) last.focus();
    else if (!shift && active === last) first.focus();
  }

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

  // Capture phase: while the modal owns input, gameplay key handlers never see
  // these events. Tab is kept inside the dialog; I/Escape close it.
  const onKeyDown = (e) => {
    const code = eventKeyCode(e);
    if (!state.open) {
      if (e.ctrlKey || e.metaKey || e.altKey || isTextEntry(e.target) || code !== 'KeyI') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      open();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) { e.stopImmediatePropagation(); return; }
    // While typing in the inventory search, I is a character; Escape still
    // closes the dialog so keyboard users never get stuck in the filter.
    if (isTextEntry(e.target) && code !== 'Escape') { e.stopImmediatePropagation(); return; }
    if (code === 'Escape' || code === 'KeyI') {
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
      return;
    }
    if (code === 'Tab') {
      e.preventDefault();
      e.stopImmediatePropagation();
      trapFocus(e.shiftKey);
      return;
    }
    if ((code === 'ArrowLeft' || code === 'ArrowRight') && e.target?.classList?.contains('inv-tab')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      const index = tabs.findIndex((btn) => btn.dataset.tab === state.tab);
      const next = tabs[(index + (code === 'ArrowLeft' ? tabs.length - 1 : 1)) % tabs.length];
      if (next) setTab(next.dataset.tab, true);
      return;
    }
    e.stopImmediatePropagation();
  };
  document.addEventListener('keydown', onKeyDown, true);

  for (const btn of tabs) btn.addEventListener('click', () => setTab(btn.dataset.tab));
  for (const btn of sortButtons) btn.addEventListener('click', () => {
    if (SORT_MODES.has(btn.dataset.sort)) {
      state.sort = btn.dataset.sort;
      renderGrid();
    }
  });
  filters.search?.addEventListener('input', () => {
    state.search = filters.search.value || '';
    renderGrid();
  });
  filters.ownedOnly?.addEventListener('change', () => {
    state.ownedOnly = !!filters.ownedOnly.checked;
    renderGrid();
  });
  grid.addEventListener('click', (e) => {
    const slot = e.target.closest('[data-item]');
    if (slot) inspect(slot.dataset.item);
  });
  grid.addEventListener('focusin', (e) => {
    const slot = e.target.closest('[data-item]');
    if (slot) inspect(slot.dataset.item);
  });
  recipesEl.addEventListener('click', (e) => {
    const all = e.target.closest('[data-craft-all]');
    if (all && !all.disabled) {
      onCraft?.(all.dataset.craftAll, Number(all.dataset.count) || 1);
      refresh();
      return;
    }
    const one = e.target.closest('[data-craft]');
    if (one && !one.disabled) {
      onCraft?.(one.dataset.craft, 1);
      refresh();
      return;
    }
    const chip = e.target.closest('[data-item]');
    if (chip) inspect(chip.dataset.item);
  });
  recipesEl.addEventListener('focusin', (e) => {
    const chip = e.target.closest('[data-item]');
    if (chip) inspect(chip.dataset.item);
  });
  detail.select.addEventListener('click', () => { if (state.selectedId) { onSelect?.(state.selectedId); refresh(); } });
  detail.eat.addEventListener('click', () => { if (state.selectedId) { onEat?.(state.selectedId); refresh(); } });
  const equipClick = (root, attr, handler) => root?.addEventListener('click', (e) => {
    const btn = e.target.closest(`[data-${attr}]`);
    if (!btn || btn.disabled || !root.contains(btn)) return;
    handler(btn.dataset[attr.replace(/-([a-z])/g, (_, c) => c.toUpperCase())], btn);
    refresh();
  });
  equipClick(equipmentEls.slots, 'unequip', (slot) => onUnequip?.(slot));
  equipClick(equipmentEls.slots, 'repair', (slot) => onRepair?.(slot));
  equipClick(equipmentEls.slots, 'enchant', (slot, btn) => onEnchant?.(slot, btn.dataset.enchantName));
  equipClick(equipmentEls.owned, 'equip-index', (index) => onEquip?.(Number(index) || 0));
  equipClick(equipmentEls.craft, 'craft-equip', (id) => onCraftEquipment?.(id));
  document.getElementById('inventoryCloseBtn')?.addEventListener('click', close);
  modal.addEventListener('click', (e) => { if (e.target === modal) close(); });

  inventoryRefreshListeners.add(() => { if (state.open) refresh(); });

  return {
    open,
    close,
    toggle: () => (state.open ? close() : open()),
    isOpen: () => state.open,
    setTab,
    refresh,
    snapshot: () => JSON.parse(JSON.stringify(getState?.()?.inventory || {})),
    debug: () => ({
      open: state.open,
      tab: state.tab,
      sort: state.sort,
      search: state.search,
      ownedOnly: state.ownedOnly,
      displayedIds: [...state.displayedIds],
      selectedId: state.selectedId,
      selected: getState?.()?.selected,
      inventory: JSON.parse(JSON.stringify(getState?.()?.inventory || {})),
    }),
  };
}
