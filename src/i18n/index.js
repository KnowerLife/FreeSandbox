// Public i18n API. No build step: catalogs are static ES modules.
// Usage: await initI18n(); t('home.play'); msg('game.status.ate', { item: contentName('block','apple') });

import { CATALOGS } from './catalogs.js?v=148a';
import { SOURCE_LOCALE, fallbackChain, isSupported, baseLocale, localeDir, localeNativeName } from './registry.js?v=148a';
import { detectLocale, persistLocale } from './detect.js?v=148a';
import { resolveMessage, formatNumber, formatTime, formatList, collator } from './format.js?v=148a';

const listeners = new Set();
let locale = SOURCE_LOCALE;

const BINDINGS = [
  ['data-i18n', 'textContent'],
  ['data-i18n-aria-label', 'aria-label'],
  ['data-i18n-title', 'title'],
  ['data-i18n-placeholder', 'placeholder'],
];

function catalogFor(code) {
  return CATALOGS[code] || null;
}

function lookup(code, key) {
  const catalog = catalogFor(code);
  return catalog ? catalog[key] : undefined;
}

export function t(key, vars = {}) {
  for (const code of fallbackChain(locale)) {
    const value = lookup(code, key);
    if (value !== undefined) return resolveMessage(value, locale, vars);
  }
  const source = lookup(SOURCE_LOCALE, key);
  if (source !== undefined) return resolveMessage(source, locale, vars);
  return key;
}

export function has(key) {
  return fallbackChain(locale).some((code) => lookup(code, key) !== undefined);
}

// Message descriptors can be stored and re-rendered after a locale switch.
export function msg(key, vars = {}) {
  return { key, vars };
}

export function formatMessage(descriptor, vars = {}) {
  if (descriptor == null) return '';
  if (typeof descriptor === 'string') return descriptor;
  if (typeof descriptor === 'object') return t(descriptor.key, { ...descriptor.vars, ...vars });
  return String(descriptor);
}

const _EQUIP_SLOTS = new Set(['head', 'chest', 'legs', 'feet', 'weapon', 'tool']);
const _TIERS = new Set(['wood', 'pine', 'stone', 'sandstone', 'cactus', 'iron', 'crystal', 'gold', 'diamond']);

function equipmentLabel(id) {
  if (typeof id !== 'string') return null;
  const split = id.indexOf('_');
  if (split <= 0 || split === id.length - 1) return null;
  const tier = id.slice(0, split);
  const slot = id.slice(split + 1);
  if (!_EQUIP_SLOTS.has(slot) || !_TIERS.has(tier)) return null;
  return t('equipment.itemLabel', {
    tier: contentName('tier', tier),
    slot: contentName('slot', slot),
  });
}

export function contentName(kind, id) {
  if (!id) return t('content.unknown');
  const kinds = [kind, 'item', 'block', 'mob', 'tier', 'slot', 'enchant', 'recipe']
    .filter((k, i, arr) => k && arr.indexOf(k) === i);
  for (const k of kinds) {
    const key = `content.${k}.${id}.name`;
    const resolved = t(key);
    if (resolved !== key) return resolved;
  }
  const equip = equipmentLabel(id);
  if (equip) return equip;
  return t('content.unknown', { id });
}

export function getLocale() { return locale; }
export function getDirection() { return localeDir(locale); }
export function getLocaleName(code = locale) { return localeNativeName(code); }
export function supportedLocales() { return Object.keys(CATALOGS); }

export function onLocaleChange(callback) {
  if (typeof callback !== 'function') return () => {};
  listeners.add(callback);
  return () => listeners.delete(callback);
}

function updateDocument() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('lang', locale);
  root.setAttribute('dir', getDirection());
  const meta = t('meta.description');
  if (meta && !meta.startsWith('meta.')) {
    document.querySelector('meta[name="description"]')?.setAttribute('content', meta);
  }
  const title = t('meta.title');
  if (title && !title.startsWith('meta.')) document.title = title;
  const manifest = document.querySelector('link[rel="manifest"]');
  if (manifest) manifest.setAttribute('href', `./manifest.${locale}.webmanifest`);
}

export function applyI18nToDom(root = document) {
  if (!root?.querySelectorAll) return;
  for (const [attribute, target] of BINDINGS) {
    for (const element of root.querySelectorAll(`[${attribute}]`)) {
      const key = element.getAttribute(attribute);
      if (!key) continue;
      const value = t(key);
      if (target === 'textContent') {
        if (element.textContent !== value) element.textContent = value;
      } else if (element.getAttribute(target) !== value) {
        element.setAttribute(target, value);
      }
    }
  }
  updateDocument();
}

export function setLocale(next) {
  const normalized = baseLocale(next);
  if (!isSupported(normalized) || !catalogFor(normalized)) return false;
  if (normalized === locale) { applyI18nToDom(); return true; }
  locale = normalized;
  persistLocale(locale);
  applyI18nToDom();
  for (const callback of listeners) {
    try { callback(locale); } catch (error) { console.error('[i18n] listener failed', error); }
  }
  return true;
}

export function initI18n(options = {}) {
  const detected = options.locale || detectLocale(options);
  const normalized = baseLocale(detected) || SOURCE_LOCALE;
  locale = catalogFor(normalized) ? normalized : SOURCE_LOCALE;
  applyI18nToDom();
  return locale;
}

export { formatNumber, formatTime, formatList, collator, fallbackChain, isSupported };
