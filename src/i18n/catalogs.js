// Catalog modules are plain ES modules so they work from file:// and any static
// host without fetch/CORS. Adding a language = one catalog + registry entry.

import en from '../../locales/en.js?v=148a';
import ru from '../../locales/ru.js?v=148a';

export const CATALOGS = Object.freeze({ en, ru });
