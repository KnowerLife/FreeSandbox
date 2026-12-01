// Frame-exact capture of a browser game: a virtual clock replaces performance.now, Date.now,
// requestAnimationFrame and Math.random, so every run of the same URL gives the same frames.
// gameskill.dev original, MIT. Needs puppeteer-core (npm ci) and Chrome (CHROME_PATH overrides).
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

/** Installed before any page script runs */
export function virtualClock(seed = 12345) {
  let now = 0, id = 0; const queue = new Map(); const D0 = 1767225600000;
  performance.now = () => now; Date.now = () => D0 + now;
  window.requestAnimationFrame = (cb) => { queue.set(++id, cb); return id; };
  window.cancelAnimationFrame = (i) => queue.delete(i);
  let a = seed >>> 0;
  Math.random = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  window.__advance = (ms) => { now += ms; const cbs = [...queue.values()]; queue.clear(); for (const cb of cbs) cb(now); return now; };
}

/**
 * capture({ url, seconds, fps, size: [w, h], scale, out, sample: 'window.__game' })
 * writes out/000001.jpg ... and returns { frames, samples, problems }.
 * scale 2 renders a 960x540 page into 1920x1080 frames. only: frame numbers (1-based) to save; the
 * clock still runs through every frame, so frame 207 is the same picture as in a full capture.
 */
export async function capture({ url, seconds, fps = 30, size = [960, 540], scale = 2, out, sample = null, seed = 12345, quality = 92, only = null }) {
  fs.mkdirSync(out, { recursive: true });
  for (const f of fs.readdirSync(out)) if (f.endsWith('.jpg')) fs.unlinkSync(path.join(out, f));
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars'],
  });
  const problems = [], samples = [];
  try {
    const page = await browser.newPage();
    page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
    page.on('requestfailed', (r) => problems.push('requestfailed: ' + r.url()));
    await page.setViewport({ width: size[0], height: size[1], deviceScaleFactor: scale });
    await page.evaluateOnNewDocument(virtualClock, seed);
    await page.goto(url, { waitUntil: 'load' });
    const n = Math.round(seconds * fps), step = 1000 / fps;
    for (let i = 0; i < n; i++) {
      const s = await page.evaluate((ms, expr) => { window.__advance(ms); return expr ? JSON.stringify(eval(expr)) : null; }, step, sample);
      if (s) samples.push({ t: +(i / fps).toFixed(4), ...JSON.parse(s) });
      if (!only || only.includes(i + 1)) await page.screenshot({ path: path.join(out, `${String(i + 1).padStart(6, '0')}.jpg`), type: 'jpeg', quality, optimizeForSpeed: true });
    }
    return { frames: n, samples, problems };
  } finally { await browser.close(); }
}

/** Render an HTML string to a PNG of exactly w x h (transparent when transparent=true) */
export async function renderHtml(jobs) {
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--hide-scrollbars'] });
  try {
    const page = await browser.newPage();
    for (const { html, w, h, file, transparent = false } of jobs) {
      await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
      await page.setContent(html, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: file, type: 'png', omitBackground: transparent, clip: { x: 0, y: 0, width: w, height: h } });
    }
  } finally { await browser.close(); }
}
