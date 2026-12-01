// v148a language setup. Keeps the i18n wiring out of the boot orchestrator so
// main.js only supplies consumers that need to re-render after a locale switch.

import { initI18n, applyI18nToDom, onLocaleChange, getLocale, setLocale } from '../i18n/index.js?v=148a';

export function initLanguage(onChanged) {
  const locale = initI18n();
  const selects = ['languageSelect', 'settingsLanguageSelect']
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  const sync = () => {
    const current = getLocale();
    for (const select of selects) if (select.value !== current) select.value = current;
  };
  sync();

  for (const select of selects) {
    select.addEventListener('change', (event) => {
      if (!setLocale(event.target.value)) sync();
    });
  }

  onLocaleChange(() => {
    sync();
    applyI18nToDom();
    if (typeof onChanged === 'function') onChanged();
  });
  return locale;
}
