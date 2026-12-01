// Named placeholders, RU/EN plurals and Intl-based formatting. Catalog values
// are never HTML; all interpolation is on plain strings used with textContent.

const PLACEHOLDER = /\{(\w+)\}/g;

export function interpolate(message, vars = {}) {
  return String(message).replace(PLACEHOLDER, (token, name) => (
    Object.hasOwn(vars, name) && vars[name] != null ? String(vars[name]) : token
  ));
}

export function pluralCategory(locale, count) {
  try { return new Intl.PluralRules(locale).select(Number(count) || 0); }
  catch { return 'other'; }
}

export function resolveMessage(value, locale, vars = {}) {
  let template = value;
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const category = pluralCategory(locale, vars.count ?? 0);
    template = value[category] ?? value.other ?? Object.values(value)[0] ?? '';
  }
  return interpolate(template, vars);
}

export function formatNumber(locale, value, options = {}) {
  try { return new Intl.NumberFormat(locale, options).format(value); }
  catch { return String(value); }
}

export function formatTime(locale, date, options = { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }) {
  try { return new Intl.DateTimeFormat(locale, options).format(date); }
  catch { return String(date); }
}

export function formatList(locale, items, options = { type: 'conjunction' }) {
  try { return new Intl.ListFormat(locale, options).format(items); }
  catch { return items.join(', '); }
}

export function collator(locale) {
  try { return new Intl.Collator(locale, { numeric: true, sensitivity: 'base' }); }
  catch { return new Intl.Collator('en', { numeric: true, sensitivity: 'base' }); }
}
