// v148a i18n gate. Node builtins only; no npm dependencies.
// Proves en/ru catalog parity, Russian text hygiene, plural rules, placeholders,
// locale detection/fallback precedence and static HTML binding keys.
// Result is written to artifacts/i18n-148a.json (deterministic: no timestamps).

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import en from '../locales/en.js';
import ru from '../locales/ru.js';
import { detectLocale } from '../src/i18n/detect.js';
import { baseLocale, fallbackChain } from '../src/i18n/registry.js';
import { pluralCategory, resolveMessage } from '../src/i18n/format.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RU_PLURAL_CATEGORIES = ['one', 'few', 'many', 'other'];

// Latin words that are intentional in Russian UI: product names, file formats,
// key names and the bilingual language-switch label.
const LATIN_ALLOWED = new Set([
  'cubecraft', 'world', 'mvp', 'pwa', 'json', 'fps', 'hp', 'xp', 'lod',
  'esc', 'wasd', 'shift', 'space', 'webgl', 'language',
  'v', 'i', 'f', 'q', 'e', 'd',
]);
const CJK_OR_FULLWIDTH = /[\u2E80-\u2EFF\u3000-\u303F\u3040-\u30FF\u3100-\u312F\u31F0-\u31FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF]/u;

const isMap = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const sorted = (values) => [...values].sort();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function runCheck(name, fn) {
  try {
    const details = fn();
    return { name, ok: details.ok, ...details };
  } catch (error) {
    return { name, ok: false, error: String(error?.stack || error) };
  }
}

function stringTokens(text) {
  const tokens = new Set();
  // ICU inline plurals: `{count, plural, one {# edit} other {# edits}}`.
  // The leading variable and the `#` branches both refer to that variable.
  for (const match of String(text).matchAll(/\{(\w+),\s*plural\b/g)) {
    tokens.add(match[1]);
    if (/#/.test(String(text))) tokens.add(match[1]);
  }
  for (const match of String(text).matchAll(/\{(\w+)\}/g)) tokens.add(match[1]);
  return tokens;
}

function valueTokens(value) {
  if (!isMap(value)) {
    return { union: sorted(stringTokens(value)), perCategory: null };
  }
  const union = new Set();
  const perCategory = {};
  for (const [category, template] of Object.entries(value)) {
    const tokens = stringTokens(template);
    perCategory[category] = sorted(tokens);
    for (const token of tokens) union.add(token);
  }
  return { union: sorted(union), perCategory };
}

function checkRussianText(key, text) {
  const problems = [];
  const value = String(text);
  if (CJK_OR_FULLWIDTH.test(value)) {
    problems.push({ key, type: 'cjk-or-fullwidth', value });
  }
  const withoutVariables = value.replace(/\{[^{}]*\}/g, ' ');
  for (const match of withoutVariables.matchAll(/[A-Za-z]+/g)) {
    const token = match[0];
    if (!LATIN_ALLOWED.has(token.toLowerCase())) {
      problems.push({ key, type: 'unexpected-latin', token, value });
    }
  }
  return problems;
}

const checks = [];

checks.push(runCheck('key-parity', () => {
  const enKeys = sorted(Object.keys(en));
  const ruKeys = sorted(Object.keys(ru));
  const missing = enKeys.filter((key) => !Object.hasOwn(ru, key));
  const extra = ruKeys.filter((key) => !Object.hasOwn(en, key));
  return {
    ok: missing.length === 0 && extra.length === 0,
    enCount: enKeys.length,
    ruCount: ruKeys.length,
    missing,
    extra,
  };
}));

checks.push(runCheck('ru-plural-categories', () => {
  const invalid = [];
  for (const [key, value] of Object.entries(ru)) {
    if (!isMap(value)) continue;
    const categories = sorted(Object.keys(value));
    if (!same(categories, sorted(RU_PLURAL_CATEGORIES))) {
      invalid.push({ key, categories, expected: sorted(RU_PLURAL_CATEGORIES) });
    }
  }
  return { ok: invalid.length === 0, invalid };
}));

checks.push(runCheck('russian-text', () => {
  const problems = [];
  for (const [key, value] of Object.entries(ru)) {
    if (isMap(value)) {
      for (const [category, template] of Object.entries(value)) {
        problems.push(...checkRussianText(`${key}.${category}`, template));
      }
    } else {
      problems.push(...checkRussianText(key, value));
    }
  }
  return { ok: problems.length === 0, problems };
}));

checks.push(runCheck('ru-plural-resolution', () => {
  const expected = [
    { count: 1, category: 'one', message: '1 изменение' },
    { count: 2, category: 'few', message: '2 изменения' },
    { count: 5, category: 'many', message: '5 изменений' },
    { count: 11, category: 'many', message: '11 изменений' },
    { count: 21, category: 'one', message: '21 изменение' },
  ];
  const results = expected.map(({ count, category, message }) => {
    const actualCategory = new Intl.PluralRules('ru').select(count);
    const helperCategory = pluralCategory('ru', count);
    const actualMessage = resolveMessage(ru['hud.edits'], 'ru', { count });
    return {
      count,
      expectedCategory: category,
      actualCategory,
      helperCategory,
      expectedMessage: message,
      actualMessage,
      ok: actualCategory === category && helperCategory === category && actualMessage === message,
    };
  });
  return { ok: results.every((entry) => entry.ok), results };
}));

checks.push(runCheck('placeholders', () => {
  const problems = [];
  for (const key of sorted(Object.keys(en))) {
    if (!Object.hasOwn(ru, key)) continue; // reported by key-parity
    const enTokens = valueTokens(en[key]);
    const ruTokens = valueTokens(ru[key]);
    if (!same(enTokens.union, ruTokens.union)) {
      problems.push({ key, expected: enTokens.union, actual: ruTokens.union });
    }
    if (ruTokens.perCategory) {
      for (const [category, tokens] of Object.entries(ruTokens.perCategory)) {
        if (!same(tokens, enTokens.union)) {
          problems.push({ key, category, expected: enTokens.union, actual: tokens });
        }
      }
    }
  }
  return { ok: problems.length === 0, problems };
}));

checks.push(runCheck('detect-locale', () => {
  const saved = (value) => ({ getItem: () => value, setItem: () => {} });
  const cases = [
    {
      name: 'url-lang-overrides-saved-en',
      input: { search: '?lang=ru', storage: saved('en'), languages: ['en-US'] },
      expected: 'ru',
    },
    {
      name: 'saved-ru-overrides-browser-en-US',
      input: { search: '', storage: saved('ru'), languages: ['en-US'] },
      expected: 'ru',
    },
    {
      name: 'unsupported-falls-back-to-en',
      input: { search: '?lang=xx', storage: saved('xx'), languages: ['xx-YY'] },
      expected: 'en',
    },
  ];
  const results = cases.map(({ name, input, expected }) => {
    const actual = detectLocale(input);
    return { name, expected, actual, ok: actual === expected };
  });
  return { ok: results.every((entry) => entry.ok), results };
}));

checks.push(runCheck('registry', () => {
  const cases = [
    { name: "baseLocale('ru-RU')", actual: baseLocale('ru-RU'), expected: 'ru' },
    { name: "fallbackChain('ru')", actual: fallbackChain('ru'), expected: ['ru', 'en'] },
    { name: "fallbackChain('en')", actual: fallbackChain('en'), expected: ['en'] },
  ];
  const results = cases.map(({ name, actual, expected }) => ({
    name, expected, actual, ok: same(actual, expected),
  }));
  return { ok: results.every((entry) => entry.ok), results };
}));

checks.push(runCheck('static-html-keys', () => {
  const html = readFileSync(path.join(root, 'index.html'), 'utf8');
  const values = [...html.matchAll(/\bdata-i18n(?:-[a-z0-9-]+)?\s*=\s*(["'])([^"']*)\1/gi)]
    .map((match) => match[2].trim());
  const keys = sorted(new Set(values));
  const missingInEn = keys.filter((key) => !Object.hasOwn(en, key));
  const missingInRu = keys.filter((key) => !Object.hasOwn(ru, key));
  return {
    ok: missingInEn.length === 0 && missingInRu.length === 0,
    count: keys.length,
    keys,
    missingInEn,
    missingInRu,
    note: keys.length === 0
      ? 'No static data-i18n* keys in index.html yet; integrator will add them and re-run.'
      : undefined,
  };
}));

const passed = checks.filter((check) => check.ok).length;
const failed = checks.length - passed;
const report = {
  version: '148a',
  ok: failed === 0,
  checks,
  summary: { total: checks.length, passed, failed },
};

const artifactsDir = path.join(root, 'artifacts');
mkdirSync(artifactsDir, { recursive: true });
writeFileSync(
  path.join(artifactsDir, 'i18n-148a.json'),
  `${JSON.stringify(report, null, 2)}\n`,
  'utf8',
);

for (const check of checks) {
  console.log(`${check.ok ? 'PASS' : 'FAIL'}  ${check.name}`);
}
console.log(`i18n-148a: ${passed}/${checks.length} checks passed, ${failed} failed`);
const htmlCheck = checks.find((check) => check.name === 'static-html-keys');
if (htmlCheck?.note) console.log(`INFO  static-html-keys: ${htmlCheck.note}`);
console.log(`artifact: artifacts/i18n-148a.json`);

process.exitCode = failed === 0 ? 0 : 1;
