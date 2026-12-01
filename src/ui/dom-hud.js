import { t, msg, onLocaleChange, getLocale, formatNumber } from '../i18n/index.js?v=148a';
import * as S from './dom-shared.js?v=148a';
import { renderHotbar, renderCrafting } from './dom-hotbar.js?v=148a';

const {
  fmtNum, formatSeed, isDescriptor, messageText, UI_DENSITIES,
  SURVIVAL_DEFAULT_MAX, HUD_KEYS, inventoryRefreshListeners,
  localizedCount, localizeContentName, normalizeTime, normalizeNet,
  normalizeSave, normalizeTarget, normalizeGearCount, numericText,
} = S;

const hudTextCache = new Map();
const lastHud = {};

export function setUiDensity(value) {
  const density = UI_DENSITIES.has(value) ? value : 'normal';
  document.documentElement?.setAttribute('data-ui-density', density);
  document.body?.setAttribute('data-ui-density', density);
  return density;
}

function setSurvivalBar(id, value, max, defaultMax, label, textKey) {
  const el = document.getElementById(id);
  if (!el) return;
  const previousMax = Number(el.getAttribute('aria-valuemax')) || defaultMax;
  const nextMax = max === undefined ? previousMax : Math.max(1, Number(max) || previousMax);
  const previousValue = Number(el.getAttribute('aria-valuenow')) || 0;
  const nextValue = value === undefined
    ? previousValue
    : Math.max(0, Math.min(nextMax, Number(value) || 0));
  el.setAttribute('aria-valuemin', '0');
  el.setAttribute('aria-valuemax', String(nextMax));
  el.setAttribute('aria-valuenow', String(nextValue));
  el.setAttribute('aria-label', t('hud.survivalAriaLabel', {
    label, value: fmtNum(nextValue), max: fmtNum(nextMax),
  }));
  const fill = el.querySelector('.survival-fill');
  if (fill) fill.style.width = `${(nextValue / nextMax) * 100}%`;
  const text = el.querySelector('.survival-value');
  if (text) text.textContent = t(textKey, { value: fmtNum(nextValue), max: fmtNum(nextMax) });
}

function setHudText(id, value) {
  const text = String(value ?? '');
  if (hudTextCache.get(id) === text) return;
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = text;
  hudTextCache.set(id, text);
}

function renderHud(values) {
  const has = (key) => Object.hasOwn(values, key);

  if (has('seed')) {
    setHudText('hudSeed', isDescriptor(values.seed)
      ? messageText(values.seed)
      : messageText(msg('hud.seed', { seed: formatSeed(values.seed) })));
  }
  if (has('blocks')) setHudText('hudBlocks', isDescriptor(values.blocks)
    ? messageText(values.blocks)
    : localizedCount('hud.edits', values.blocks));
  if (has('fps')) setHudText('hudFps', isDescriptor(values.fps)
    ? messageText(values.fps)
    : numericText(values.fps, 'hud.fps', 'count'));
  if (has('time')) setHudText('hudTime', normalizeTime(values.time));
  if (has('save')) setHudText('hudSave', normalizeSave(values.save));
  if (has('net')) setHudText('hudNet', normalizeNet(values.net));
  if (has('status')) setHudText('hudStatus', messageText(values.status));
  if (has('target')) setHudText('hudTarget', normalizeTarget(values.target));
  if (has('selected')) setHudText('hudSelected', localizeContentName(values.selected));
  if (has('level')) setHudText('hudLevel', isDescriptor(values.level)
    ? messageText(values.level)
    : numericText(values.level, 'hud.level', 'level'));
  if (has('xp')) setHudText('hudXp', isDescriptor(values.xp)
    ? messageText(values.xp)
    : numericText(values.xp, 'hud.xp', 'xp'));
  if (has('equipment')) setHudText('hudGear', normalizeGearCount(values.equipment));

  if (has('health') || has('maxHealth')) {
    setSurvivalBar('hudHealth', values.health, values.maxHealth, SURVIVAL_DEFAULT_MAX.health, t('hud.hpLabel'), 'hud.hp');
  }
  if (has('hunger') || has('maxHunger')) {
    setSurvivalBar('hudHunger', values.hunger, values.maxHunger, SURVIVAL_DEFAULT_MAX.hunger, t('hud.foodLabel'), 'hud.food');
  }
  if (has('oxygen') || has('maxOxygen')) {
    setSurvivalBar('hudOxygen', values.oxygen, values.maxOxygen, SURVIVAL_DEFAULT_MAX.oxygen, t('hud.airLabel'), 'hud.air');
  }
}

export function setHud(values = {}) {
  for (const key of HUD_KEYS) {
    if (Object.hasOwn(values, key) && values[key] !== undefined) lastHud[key] = values[key];
  }
  renderHud(lastHud);
}

onLocaleChange(() => {
  if (typeof document === 'undefined') return;
  hudTextCache.clear();
  if (Object.keys(lastHud).length) renderHud(lastHud);
  if (S.previewMeta.lastSeed !== null) {
    const note = document.getElementById('seedNote');
    const seedBtn = document.getElementById('seedBtn');
    const seedInput = document.getElementById('seedInput');
    if (note) note.textContent = t('home.seedNote', { seed: formatSeed(S.previewMeta.lastSeed) });
    if (seedBtn) seedBtn.textContent = t('home.newSeedValue', { seed: formatSeed(S.previewMeta.lastSeed) });
    if (seedInput && document.activeElement !== seedInput) seedInput.value = String(S.previewMeta.lastSeed);
  }
  if (S.hotbarState.last) {
    renderHotbar(S.hotbarState.last.selected, S.hotbarState.last.onSelect, S.hotbarState.last.inventory, S.hotbarState.last.blocks);
  }
  if (S.craftingState.last) {
    renderCrafting(S.craftingState.last.inventory, S.craftingState.last.onCraft, S.craftingState.last.recipes, S.craftingState.last.blocks);
  }
  for (const refresh of inventoryRefreshListeners) {
    try { refresh(); } catch (error) { console.error('[i18n] inventory refresh failed', error); }
  }
});
