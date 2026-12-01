// CLI: lint a page (URL or local HTML file) in headless Chrome and print PASS/FAIL lines, including a keyboard-focus check.
// usage: node tools/ui-lint.mjs <url-or-file> [--json]     (npm ci first; CHROME_PATH overrides /usr/bin/google-chrome)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';

export const RULES_JS = fs.readFileSync(new URL('./rules.js', import.meta.url), 'utf8');

/** Focus every button with Tab and compare its outline/shadow to the unfocused state */
export async function focusCheck(page) {
  const SEL = 'button, [role="button"], a[href]';
  const n = await page.evaluate((sel) => { document.querySelectorAll(sel).forEach((el, i) => { el.dataset.uiLintId = i; }); return document.querySelectorAll(sel).length; }, SEL);
  await page.bringToFront();
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));   // let autofocus settle
  await page.mouse.click(1, 1);   // give the page focus and start keyboard navigation from the top
  const seen = new Map();
  // Tab until every control has been reached once (autofocus or skip links may change the starting point)
  for (let k = 0; k < n * 2 + 2 && seen.size < n; k++) {
    await page.keyboard.press('Tab');
    const r = await page.evaluate(() => {
      const el = document.activeElement; if (!el || el.dataset.uiLintId == null) return null;
      const pick = (s) => [s.outlineStyle, s.outlineWidth, s.boxShadow, s.backgroundColor, s.borderTopColor].join('|');
      const on = pick(getComputedStyle(el));
      el.blur(); const off = pick(getComputedStyle(el));
      el.focus(); return [el.dataset.uiLintId, on !== off];
    });
    if (r && !seen.has(r[0])) seen.set(r[0], r[1]);
  }
  const shown = [...seen.values()].filter(Boolean).length;
  return { id: 'visible-keyboard-focus', ok: n > 0 && seen.size === n && shown === n, detail: `${shown} of ${n} controls change when focused with Tab (${seen.size} reached)` };
}

export async function lintPage(page) {
  await page.addScriptTag({ content: RULES_JS });
  const res = await page.evaluate(() => window.uiLint());
  res.push(await focusCheck(page));
  return res;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const target = process.argv[2];
  const url = /^https?:/.test(target) ? target : pathToFileURL(path.resolve(target)).href;
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(url, { waitUntil: 'load' });
  const res = await lintPage(page);
  await browser.close();
  if (process.argv.includes('--json')) console.log(JSON.stringify(res, null, 2));
  else for (const r of res) console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.id}: ${r.detail}`);
  process.exitCode = res.every((r) => r.ok) ? 0 : 1;
}
