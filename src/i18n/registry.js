// Locale registry. Adding a language is: add a catalog module in locales/, add
// one entry here, and add it to sw.js ASSETS. No game code changes required.

export const SOURCE_LOCALE = 'en';
export const STORAGE_KEY = 'freesandbox.locale';

export const LOCALES = Object.freeze({
  en: Object.freeze({ name: 'English', nativeName: 'English', dir: 'ltr' }),
  ru: Object.freeze({ name: 'Russian', nativeName: 'Русский', dir: 'ltr' }),
});

export const SUPPORTED_LOCALES = Object.freeze(Object.keys(LOCALES));

export function isSupported(locale) {
  return typeof locale === 'string' && Object.hasOwn(LOCALES, locale);
}

export function baseLocale(locale) {
  if (typeof locale !== 'string') return null;
  const normalized = locale.trim().toLowerCase().replace(/_/g, '-');
  if (isSupported(normalized)) return normalized;
  const base = normalized.split('-')[0];
  return isSupported(base) ? base : null;
}

export function fallbackChain(locale) {
  const base = baseLocale(locale) || SOURCE_LOCALE;
  return base === SOURCE_LOCALE ? [SOURCE_LOCALE] : [base, SOURCE_LOCALE];
}

export function localeDir(locale) {
  return LOCALES[baseLocale(locale) || SOURCE_LOCALE]?.dir || 'ltr';
}

export function localeNativeName(locale) {
  return LOCALES[baseLocale(locale) || SOURCE_LOCALE]?.nativeName || locale;
}
