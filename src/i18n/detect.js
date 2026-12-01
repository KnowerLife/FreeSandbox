// Locale detection with explicit precedence: URL override (QA only, not
// persisted) -> saved player preference -> browser languages -> source locale.

import { SOURCE_LOCALE, STORAGE_KEY, baseLocale } from './registry.js?v=148a';

function safeGet(storage, key) {
  try { return storage?.getItem?.(key) ?? null; } catch { return null; }
}

export function detectLocale({
  search = globalThis.location?.search ?? '',
  storage = globalThis.localStorage,
  languages = globalThis.navigator?.languages ?? [globalThis.navigator?.language].filter(Boolean),
} = {}) {
  const params = new URLSearchParams(search);
  for (const name of ['lang', 'locale']) {
    const fromUrl = baseLocale(params.get(name));
    if (fromUrl) return fromUrl;
  }
  const saved = baseLocale(safeGet(storage, STORAGE_KEY));
  if (saved) return saved;
  for (const candidate of languages) {
    const fromBrowser = baseLocale(candidate);
    if (fromBrowser) return fromBrowser;
  }
  return SOURCE_LOCALE;
}

export function persistLocale(locale, storage = globalThis.localStorage) {
  const normalized = baseLocale(locale);
  if (!normalized) return false;
  try { storage?.setItem?.(STORAGE_KEY, normalized); return true; } catch { return false; }
}
