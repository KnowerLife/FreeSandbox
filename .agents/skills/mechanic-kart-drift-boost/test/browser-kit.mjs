// Shared headless-Chrome helpers for test/browser.test.mjs (needs `npm ci` for puppeteer-core).
// CHROME_PATH overrides /usr/bin/google-chrome. Prints TAP lines ("ok <name>" / "not ok <name>").
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';
import { serve } from './serve.mjs';

export const root = path.resolve(import.meta.dirname, '..');
let n = 0, failed = 0;
export const ok = (name) => { n++; console.log(`ok ${n} - ${name}`); };
export async function check(name, fn) {
  try { const extra = await fn(); ok(extra ? `${name} (${extra})` : name); }
  catch (e) { n++; failed++; console.log(`not ok ${n} - ${name}: ${String(e.message).split('\n')[0]}`); }
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function start(port, { touch = false } = {}) {
  const server = await serve(port);
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    headless: true,
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=user-gesture-required'],
  });
  const base = `http://localhost:${port}/`;
  async function open(query = '', viewport = { width: 960, height: 540 }) {
    const page = await browser.newPage();
    await page.setViewport({ ...viewport, hasTouch: touch, isMobile: touch });
    const problems = [];
    page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
    page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
    page.on('requestfailed', (r) => problems.push('requestfailed: ' + r.url()));
    page.on('response', (r) => { if (r.status() >= 400) problems.push(`http ${r.status()}: ${r.url()}`); });
    await page.goto(base + query, { waitUntil: 'load' });
    return { page, problems };
  }
  async function finish() {
    await browser.close(); server.close();
    console.log(`\n${n - failed}/${n} browser checks passed`);
    if (failed) process.exitCode = 1;
  }
  return { browser, open, finish };
}

/** Colour statistics of the first canvas, sampled down to 96x54 */
export function canvasStats(page, selector = 'canvas') {
  return page.evaluate((sel) => {
    const c = document.querySelector(sel); const g = document.createElement('canvas'); g.width = 96; g.height = 54;
    const x = g.getContext('2d'); x.drawImage(c, 0, 0, 96, 54); const d = x.getImageData(0, 0, 96, 54).data;
    const bins = new Set(); for (let i = 0; i < d.length; i += 4) bins.add((d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4);
    return { colours: bins.size };
  }, selector);
}

/** shots/<name>.png plus shots/frames/<name>-NNN.png; shots/<name>.gif when ffmpeg is on PATH */
export async function shots(page, name, frames = 36, every = 90) {
  const dir = path.join(root, 'shots'); const fdir = path.join(dir, 'frames');
  fs.mkdirSync(fdir, { recursive: true });
  for (const f of fs.readdirSync(fdir)) if (f.startsWith(name + '-')) fs.unlinkSync(path.join(fdir, f));
  await page.screenshot({ path: path.join(dir, `${name}.png`) });
  for (let i = 0; i < frames; i++) { await page.screenshot({ path: path.join(fdir, `${name}-${String(i).padStart(3, '0')}.png`) }); await sleep(every); }
  try {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(Math.round(1000 / every)), '-i', path.join(fdir, `${name}-%03d.png`),
      '-vf', 'scale=480:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64[p];[b][p]paletteuse=dither=bayer', path.join(dir, `${name}.gif`)]);
  } catch { /* no ffmpeg: frames stay in shots/frames */ }
}
