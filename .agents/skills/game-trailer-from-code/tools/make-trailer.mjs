#!/usr/bin/env node
// Build a Steam-ready gameplay trailer and store assets from a running browser game.
//   node tools/make-trailer.mjs example/trailer.json [--out out] [--port 8781]
// Steps: validate the cut list -> frame-exact capture -> per-language captions and end card ->
// event-synced soundtrack -> H.264/AAC encode -> SRT, screenshots, capsules, loop GIF/WebP, contact sheet.
// gameskill.dev original, MIT. Needs ffmpeg on PATH, Chrome, and npm ci (puppeteer-core).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { capture, renderHtml } from './capture.mjs';
import { serve } from '../test/serve.mjs';
import { validateCutList, buildSrt, shotStarts, mapTime, STORE_ASSETS } from '../src/steam-specs.js';
import { renderMix, wavBytes, eventsFromSamples } from '../src/sound.js';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const cfgPath = path.resolve(args.find((a) => a.endsWith('.json')) || 'example/trailer.json');
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
const root = path.resolve(import.meta.dirname, '..');
const out = path.resolve(opt('--out', path.join(root, 'out')));
const port = +opt('--port', 8781);
const ff = (a) => execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...a], { stdio: ['ignore', 'inherit', 'inherit'] });
const log = (...m) => console.log('[trailer]', ...m);

const cut = validateCutList(cfg);
if (!cut.ok) { console.error('cut list errors:\n- ' + cut.errors.join('\n- ')); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const fps = cfg.fps, W = 1920, H = 1080;
const showEnd = Math.max(...cfg.shots.map((s) => s.from + s.dur));
const cardFrom = cfg.shots.at(-1).from + cfg.shots.at(-1).dur;           // card plays over the shot's continuation
const rawSeconds = Math.max(showEnd + (cfg.card?.dur || 0), ...cfg.screenshots, cfg.keyArt, cfg.loop.from + cfg.loop.dur) + 0.2;

// 1. capture
const server = await serve(port, root);
const t0 = Date.now();
const raw = path.join(out, 'raw');
const cap = await capture({ url: `http://localhost:${port}/example/${cfg.game}`, seconds: rawSeconds, fps, size: cfg.viewport, scale: 1, out: raw, sample: 'window.__game' });
server.close();
if (cap.problems.length) { console.error('game errors during capture:\n' + cap.problems.join('\n')); process.exit(3); }
fs.writeFileSync(path.join(out, 'samples.json'), JSON.stringify(cap.samples));
log(`captured ${cap.frames} frames in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
const frameAt = (t) => path.join(raw, `${String(Math.min(cap.frames, Math.round(t * fps) + 1)).padStart(6, '0')}.jpg`);

// 2. edit: the output frame sequence as symlinks into the raw capture
const seq = path.join(out, 'seq'); fs.rmSync(seq, { recursive: true, force: true }); fs.mkdirSync(seq);
let k = 0;
const pieces = [...cfg.shots, ...(cfg.card ? [{ from: cardFrom, dur: cfg.card.dur }] : [])];
for (const s of pieces) for (let i = 0; i < Math.round(s.dur * fps); i++) fs.symlinkSync(frameAt(s.from + i / fps), path.join(seq, `${String(++k).padStart(6, '0')}.jpg`));

// 3. overlays (HTML -> transparent PNG): captions per language, the end card
const C = cfg.colors;
const font = (lang) => (lang === 'zh' ? "'Noto Sans CJK SC','Noto Serif CJK SC',sans-serif" : "system-ui,'Segoe UI',sans-serif");
const page = (body, bg = 'transparent') => `<!doctype html><html><body style="margin:0;width:100vw;height:100vh;overflow:hidden;background:${bg}">${body}</body></html>`;
const captionHtml = (text, lang) => page(`<div style="position:absolute;left:0;right:0;bottom:96px;text-align:center"><span style="font:700 ${lang === 'zh' ? 60 : 56}px ${font(lang)};color:${C.ink};background:rgba(16,10,32,.62);padding:14px 34px;border-radius:14px;text-shadow:0 3px 0 ${C.shadow}">${text}</span></div>`);
const logo = (lang, size) => `<div style="white-space:nowrap;font:900 ${size}px ${font(lang)};color:${C.accent};letter-spacing:${lang === 'zh' ? '.12em' : '.02em'};text-shadow:0 ${size / 18}px 0 ${C.shadow},0 0 ${size / 3}px rgba(255,190,90,.55)">${cfg.title[lang]}</div>`;
const cardHtml = (lang) => page(`<div style="position:absolute;inset:0;background:rgba(14,8,30,.58);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px">${logo(lang, 150)}<div style="font:600 46px ${font(lang)};color:${C.ink}">${cfg.card.text[lang]}</div></div>`);
const ov = path.join(out, 'overlay'); fs.mkdirSync(ov, { recursive: true });
const jobs = [];
for (const lang of ['en', 'zh']) {
  cfg.shots.forEach((s, i) => { if (s.caption) jobs.push({ html: captionHtml(s.caption[lang], lang), w: W, h: H, file: path.join(ov, `cap-${lang}-${i}.png`), transparent: true }); });
  if (cfg.card) jobs.push({ html: cardHtml(lang), w: W, h: H, file: path.join(ov, `card-${lang}.png`), transparent: true });
}

// 4. store assets from the raw capture (gameplay only, no captions)
const assets = path.join(out, 'store'); fs.mkdirSync(path.join(assets, 'screenshots'), { recursive: true });
cfg.screenshots.forEach((t, i) => ff(['-i', frameAt(t), '-vf', `scale=${W}:${H}:flags=lanczos`, path.join(assets, 'screenshots', `screenshot_${i + 1}.png`)]));
// key art: the same moment re-captured with ?clean (no HUD), because capsules may only carry the title
const keyFrame = Math.round(cfg.keyArt * fps) + 1, clean = path.join(out, 'clean');
const server2 = await serve(port, root);
await capture({ url: `http://localhost:${port}/example/${cfg.game}&clean`, seconds: cfg.keyArt + 0.1, fps, size: cfg.viewport, scale: 2, out: clean, only: [keyFrame] });
server2.close();
const keyArt = path.join(out, 'keyart.png'); ff(['-i', path.join(clean, `${String(keyFrame).padStart(6, '0')}.jpg`), keyArt]);
const keyUrl = 'data:image/png;base64,' + fs.readFileSync(keyArt).toString('base64');
for (const a of STORE_ASSETS) {
  const lang = 'en', tall = a.h > a.w;
  const chars = [...cfg.title[lang]].length;                       // one line, ~80% of the width
  const size = Math.round(Math.min(a.h * (tall ? 0.16 : 0.3), (a.w * 0.8) / (chars * 0.62)));
  let body;
  if (a.key === 'library_logo') body = `<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center">${logo(lang, 230)}</div>`;
  else {
    const blur = a.key === 'page_background' ? 'filter:blur(14px) brightness(.45);' : '';
    const bg = `<div style="position:absolute;inset:-30px;background:url(${keyUrl}) ${cfg.keyArtFocus || "center"}/cover;${blur}"></div>`;
    body = bg + (a.logo ? `<div style="position:absolute;inset:0;display:flex;align-items:${tall ? 'flex-end' : 'center'};justify-content:center;padding-bottom:${tall ? a.h * 0.12 : 0}px">${logo(lang, size)}</div>` : '');
  }
  jobs.push({ html: page(body), w: a.w, h: a.h, file: path.join(assets, `${a.key}.png`), transparent: a.key === 'library_logo' });
}
await renderHtml(jobs);
log(`rendered ${jobs.length} overlays and store images`);

// 5. soundtrack: game events -> output time -> synth -> WAV
const events = eventsFromSamples(cap.samples, cfg.audio.rules).map((e) => ({ type: e.type, at: mapTime(cfg, e.t) })).filter((e) => e.at !== null);
const cardAt = cfg.card ? shotStarts(cfg).at(-1) + cfg.shots.at(-1).dur : null;
fs.writeFileSync(path.join(out, 'cues.json'), JSON.stringify(events, null, 1));
const wav = path.join(out, 'mix.wav'); fs.writeFileSync(wav, wavBytes(renderMix(cfg.length, events, { bpm: cfg.audio.bpm, cardAt })));
log(`${events.length} sound cues on game events`);

// 6. encode one trailer per language (captions burned in) + SRT files
const outputs = {};
for (const lang of ['en', 'zh']) {
  const inputs = ['-framerate', String(fps), '-i', path.join(seq, '%06d.jpg'), '-i', wav];
  const starts = shotStarts(cfg); let chain = `[0:v]scale=${W}:${H}:flags=lanczos,setsar=1[v0]`; let last = 'v0', n = 2;
  cfg.shots.forEach((s, i) => {
    if (!s.caption) return;
    inputs.push('-loop', '1', '-t', String(cfg.length), '-i', path.join(ov, `cap-${lang}-${i}.png`));
    const a = (starts[i] + 0.1).toFixed(3), b = (starts[i] + s.dur - 0.1).toFixed(3);
    chain += `;[${last}][${n}:v]overlay=0:0:enable='between(t,${a},${b})'[v${n}]`; last = `v${n}`; n++;
  });
  if (cfg.card) {
    inputs.push('-loop', '1', '-t', String(cfg.length), '-framerate', String(fps), '-i', path.join(ov, `card-${lang}.png`));
    chain += `;[${n}:v]format=rgba,fade=in:st=${cardAt}:d=0.35:alpha=1[c];[${last}][c]overlay=0:0[v${n}]`; last = `v${n}`;
  }
  const file = path.join(out, `trailer_${lang}.mp4`);
  ff([...inputs, '-filter_complex', chain, '-map', `[${last}]`, '-map', '1:a', '-t', String(cfg.length),
    '-c:v', 'libx264', '-preset', 'medium', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-r', String(fps), '-g', String(fps),
    '-b:v', '12M', '-minrate', '8M', '-maxrate', '16M', '-bufsize', '24M', '-x264-params', 'nal-hrd=vbr',
    '-af', 'loudnorm=I=-14:TP=-3:LRA=11,aresample=48000', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-movflags', '+faststart', file]);
  fs.writeFileSync(path.join(out, `trailer_${lang}.srt`), buildSrt(cfg, lang));
  outputs[lang] = file;
}
log('encoded trailer_en.mp4 and trailer_zh.mp4');

// 7. store loop (GIF + animated WebP) and a one-frame-per-second contact sheet
const L = cfg.loop;
ff(['-ss', String(L.from), '-t', String(L.dur), '-framerate', String(fps), '-i', path.join(raw, '%06d.jpg'), '-vf', 'fps=15,scale=640:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=3', '-loop', '0', path.join(assets, 'loop.gif')]);
ff(['-ss', String(L.from), '-t', String(L.dur), '-framerate', String(fps), '-i', path.join(raw, '%06d.jpg'), '-vf', 'fps=20,scale=960:-1:flags=lanczos', '-c:v', 'libwebp_anim', '-q:v', '70', '-loop', '0', path.join(assets, 'loop.webp')]);
ff(['-i', outputs.en, '-vf', `fps=1,scale=288:162,tile=5x${Math.ceil(cfg.length / 5)}:padding=6:color=0x120d22`, '-frames:v', '1', path.join(out, 'contact-sheet.png')]);
fs.writeFileSync(path.join(out, 'build.json'), JSON.stringify({ config: path.relative(root, cfgPath), frames: cap.frames, cues: events.length, outputs: Object.values(outputs).map((f) => path.relative(root, f)), seconds: (Date.now() - t0) / 1000 }, null, 2));
log(`done in ${((Date.now() - t0) / 1000).toFixed(1)}s -> ${path.relative(process.cwd(), out)}/`);
