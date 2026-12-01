// Steam trailer and store-asset rules as data, plus the pure checks the tools use.
// gameskill.dev original, MIT. Rules checked against the Steamworks docs on 2026-10-28:
//   https://partner.steamgames.com/doc/store/trailer
//   https://partner.steamgames.com/doc/store/assets/standard
//   https://partner.steamgames.com/doc/store/assets/libraryassets
// Steam changes these pages; re-check them before a real launch.

export const RULES_CHECKED = '2026-10-28';

export const TRAILER = {
  maxWidth: 1920, maxHeight: 1080,
  commonSizes: [[1920, 1080], [1280, 720]],      // Steam: odd sizes are the most common processing failure
  fps: [30, 29.97, 60, 59.94],
  minVideoKbps: 5000,                              // "high bit rate (5,000+ Kbps)"
  videoCodec: 'h264', audioCodec: 'aac',
  sampleRates: [44100, 48000],                     // other rates are the second most common failure
  containers: ['mp4', 'mov'],                      // .wmv is also accepted; we only write mp4
  // ours, not Steam's (Steam publishes no loudness target): streaming-style loudness, safe true peak
  loudness: { minLufs: -18, maxLufs: -12, maxTruePeak: -1 },
  // microtrailer: Steam cuts six 1-second clips from the first visible trailer; you cannot choose them
  microtrailer: { clips: 6, clipSeconds: 1 },
};

/** Store and library images Steam asks for (px). required: Steam marks it required. */
export const STORE_ASSETS = [
  { key: 'header', w: 920, h: 430, required: true, logo: true },
  { key: 'small', w: 462, h: 174, required: true, logo: true },
  { key: 'main', w: 1232, h: 706, required: true, logo: true },
  { key: 'vertical', w: 748, h: 896, required: true, logo: true },
  { key: 'page_background', w: 1438, h: 810, required: false, logo: false },
  { key: 'library_capsule', w: 600, h: 900, required: true, logo: true },
  { key: 'library_header', w: 920, h: 430, required: true, logo: true },
  { key: 'library_hero', w: 3840, h: 1240, required: true, logo: false },  // no text at all
  { key: 'library_logo', w: 1280, h: 720, required: true, logo: true, transparent: true },
];
export const SCREENSHOTS = { min: 5, minWidth: 1920, minHeight: 1080, ratio: 16 / 9 };

const near = (a, b, tol = 0.02) => Math.abs(a - b) <= tol;

/**
 * Check a probe summary against TRAILER. probe: { container, width, height, fps, videoCodec,
 * videoKbps, audioCodec, sampleRate, channels, duration }. Returns [{ id, ok, level, msg }].
 */
export function checkTrailerSpec(p) {
  const out = [];
  const add = (id, ok, msg, level = 'error') => out.push({ id, ok: !!ok, level, msg });
  add('container', TRAILER.containers.includes(p.container), `container ${p.container}`);
  add('size', p.width <= TRAILER.maxWidth && p.height <= TRAILER.maxHeight, `${p.width}x${p.height} (max 1920x1080)`);
  add('common-size', TRAILER.commonSizes.some(([w, h]) => w === p.width && h === p.height), `${p.width}x${p.height} is ${TRAILER.commonSizes.some(([w, h]) => w === p.width && h === p.height) ? '' : 'not '}a common size (1920x1080 or 1280x720)`);
  add('aspect', near(p.width / p.height, 16 / 9), `aspect ${(p.width / p.height).toFixed(3)} (16:9 preferred)`, 'warn');
  add('fps', TRAILER.fps.some((f) => near(p.fps, f, 0.01)), `${p.fps} fps (30/29.97/60/59.94)`);
  add('bitrate', p.videoKbps >= TRAILER.minVideoKbps, `${Math.round(p.videoKbps)} kbps video (5000+)`);
  add('video-codec', p.videoCodec === TRAILER.videoCodec, `video ${p.videoCodec} (H.264 preferred)`);
  add('audio', !!p.audioCodec, p.audioCodec ? `audio ${p.audioCodec}` : 'no audio track');
  if (p.audioCodec) {
    add('audio-codec', p.audioCodec === TRAILER.audioCodec, `audio ${p.audioCodec} (AAC preferred)`, 'warn');
    add('sample-rate', TRAILER.sampleRates.includes(p.sampleRate), `${p.sampleRate} Hz (44100 or 48000)`);
    add('channels', p.channels === 2, `${p.channels} channels (Steam mixes to stereo anyway)`, 'warn');
  }
  return out;
}

/** Loudness from ffmpeg ebur128: { lufs, truePeak } */
export function checkLoudness({ lufs, truePeak }, L = TRAILER.loudness) {
  return [
    { id: 'loudness', ok: lufs >= L.minLufs && lufs <= L.maxLufs, level: 'error', msg: `${lufs.toFixed(1)} LUFS integrated (aim ${L.minLufs} to ${L.maxLufs})` },
    { id: 'true-peak', ok: truePeak <= L.maxTruePeak, level: 'error', msg: `${truePeak.toFixed(1)} dBTP true peak (max ${L.maxTruePeak})` },
  ];
}

/**
 * Microtrailer readiness. luma: Uint8Array frames of w*h grey pixels sampled at `fps`.
 * Every whole second must be (a) not black, (b) moving, so any 1-second clip Steam picks reads on its own.
 * Returns per-second stats and a list of bad seconds.
 */
export function secondWindows(frames, fps, { blackMean = 18, minMotion = 1.2 } = {}) {
  const secs = [];
  const n = Math.floor(frames.length / fps);
  for (let s = 0; s < n; s++) {
    let mean = 0, motion = 0;
    for (let i = s * fps; i < (s + 1) * fps; i++) {
      const f = frames[i]; let sum = 0, diff = 0;
      for (let k = 0; k < f.length; k++) { sum += f[k]; if (i > s * fps) diff += Math.abs(f[k] - frames[i - 1][k]); }
      mean += sum / f.length; if (i > s * fps) motion = Math.max(motion, diff / f.length);
    }
    mean /= fps;
    secs.push({ second: s, mean: +mean.toFixed(1), motion: +motion.toFixed(2), black: mean < blackMean, still: motion < minMotion });
  }
  return { secs, bad: secs.filter((x) => x.black || x.still).map((x) => x.second) };
}

/** Longest run (seconds) of near-identical consecutive frames: a frozen picture */
export function longestFreeze(frames, fps, eps = 0.3) {
  let run = 0, best = 0;
  for (let i = 1; i < frames.length; i++) {
    let d = 0; const a = frames[i], b = frames[i - 1];
    for (let k = 0; k < a.length; k++) d += Math.abs(a[k] - b[k]);
    run = d / a.length < eps ? run + 1 : 0; best = Math.max(best, run);
  }
  return best / fps;
}

/**
 * Validate a cut list (trailer.json). shots: [{ from, dur, caption?: { en, zh } }], card?: { dur }.
 * Our rules for a 15-second gameplay trailer: total length matches, shots 1.2-4 s (a 1-second
 * microtrailer clip then sees at most one cut), the first shot is gameplay (no logo first),
 * the end card is at most 2 s, and every caption has both languages and fits on a phone.
 */
export function validateCutList(cut, { minShot = 1.2, maxShot = 4, maxCard = 2, maxCaption = 42, maxCaptionZh = 18 } = {}) {
  const errors = [];
  const shots = cut.shots || [];
  if (!shots.length) errors.push('no shots');
  shots.forEach((s, i) => {
    if (!(s.dur >= minShot && s.dur <= maxShot)) errors.push(`shot ${i + 1}: ${s.dur}s (keep shots ${minShot}-${maxShot}s)`);
    if (!(s.from >= 0)) errors.push(`shot ${i + 1}: bad source time ${s.from}`);
    if (s.caption) {
      if (!s.caption.en || !s.caption.zh) errors.push(`shot ${i + 1}: caption needs en and zh`);
      if ((s.caption.en || '').length > maxCaption) errors.push(`shot ${i + 1}: English caption over ${maxCaption} characters`);
      if ([...(s.caption.zh || '')].length > maxCaptionZh) errors.push(`shot ${i + 1}: Chinese caption over ${maxCaptionZh} characters`);
    }
  });
  if (shots[0] && shots[0].card) errors.push('the first shot must be gameplay, not a logo or card');
  const cardDur = cut.card ? cut.card.dur : 0;
  if (cardDur > maxCard) errors.push(`end card ${cardDur}s (max ${maxCard}s)`);
  const total = +(shots.reduce((t, s) => t + s.dur, 0) + cardDur).toFixed(3);
  if (cut.length && Math.abs(total - cut.length) > 1e-6) errors.push(`shots add up to ${total}s, not ${cut.length}s`);
  return { ok: errors.length === 0, total, errors };
}

/** Output start time of each shot */
export function shotStarts(cut) {
  let t = 0; return cut.shots.map((s) => { const at = +t.toFixed(4); t += s.dur; return at; });
}

/** Map a source time (raw capture) to output time through the cut list; null when it was cut out */
export function mapTime(cut, src) {
  const starts = shotStarts(cut);
  for (let i = 0; i < cut.shots.length; i++) {
    const s = cut.shots[i];
    if (src >= s.from && src < s.from + s.dur) return +(starts[i] + src - s.from).toFixed(4);
  }
  return null;
}

const stamp = (t) => {
  const ms = Math.round(t * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
};

/** SubRip text for one language ('en' | 'zh'); captions sit on their shot, 0.1 s in from each cut */
export function buildSrt(cut, lang) {
  const starts = shotStarts(cut); const cues = [];
  cut.shots.forEach((s, i) => { if (s.caption && s.caption[lang]) cues.push([starts[i] + 0.1, starts[i] + s.dur - 0.1, s.caption[lang]]); });
  if (cut.card && cut.card.text && cut.card.text[lang]) { const t = starts.at(-1) + cut.shots.at(-1).dur; cues.push([t + 0.1, t + cut.card.dur - 0.1, cut.card.text[lang]]); }
  return cues.map(([a, b, txt], i) => `${i + 1}\n${stamp(a)} --> ${stamp(b)}\n${txt}\n`).join('\n');
}

/** Parse SubRip back to [{ start, end, text }] (for checks) */
export function parseSrt(text) {
  const t = (x) => { const [h, m, r] = x.split(':'); const [s, ms] = r.split(','); return +h * 3600 + +m * 60 + +s + +ms / 1000; };
  return text.trim().split(/\n\s*\n/).map((block) => {
    const lines = block.split('\n'); const [a, b] = lines[1].split(' --> ');
    return { start: t(a.trim()), end: t(b.trim()), text: lines.slice(2).join('\n') };
  });
}

/** Width and height from a PNG header (IHDR), or null */
export function pngSize(buf) {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), alpha: buf[25] === 6 || buf[25] === 4 };
}

/** Check a folder listing: { name: { w, h, alpha } } for store assets and screenshots */
export function checkStoreAssets(sizes, screenshots) {
  const out = [];
  for (const a of STORE_ASSETS) {
    const got = sizes[a.key];
    if (!got) { out.push({ id: a.key, ok: !a.required, level: a.required ? 'error' : 'warn', msg: `${a.key}.png missing (${a.w}x${a.h})` }); continue; }
    const ok = got.w === a.w && got.h === a.h && (!a.transparent || got.alpha);
    out.push({ id: a.key, ok, level: 'error', msg: `${a.key}.png ${got.w}x${got.h}${a.transparent ? (got.alpha ? ' with alpha' : ' WITHOUT alpha') : ''} (need ${a.w}x${a.h})` });
  }
  const shotsOk = screenshots.filter((s) => s.w >= SCREENSHOTS.minWidth && s.h >= SCREENSHOTS.minHeight && near(s.w / s.h, SCREENSHOTS.ratio));
  out.push({ id: 'screenshots', ok: shotsOk.length >= SCREENSHOTS.min, level: 'error', msg: `${shotsOk.length} gameplay screenshots at 1920x1080+ 16:9 (need ${SCREENSHOTS.min})` });
  return out;
}

/** PASS when no error-level check failed */
export const verdict = (checks) => (checks.some((c) => !c.ok && c.level === 'error') ? 'FAIL' : 'PASS');
