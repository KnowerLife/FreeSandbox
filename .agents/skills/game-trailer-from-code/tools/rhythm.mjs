// Measure a trailer's rhythm: cuts, shot lengths, still stretches, black frames, and cuts on the beat.
// gameskill.dev, MIT. The cut rule (a frame difference over a threshold and over twice its neighbours'
// median) and the still and black levels come from video_rhythm.py in music-mv by Winhao (MIT, see
// licenses/music-mv-LICENSE); the cut-list comparison, beat plan and game-footage defaults are ours.
//   node tools/rhythm.mjs out/trailer_en.mp4 --cutlist example/trailer.json [--strict-cuts] [--strict-beats] [--json r.json]
//   node tools/rhythm.mjs --plan example/trailer.json [--step 0.5]     # move every cut onto the beat

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const r4 = (x) => Math.round(x * 1e4) / 1e4;
const r3 = (x) => Math.round(x * 1e3) / 1e3;

function median(arr) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function frameDiffs(frames) {
  const out = [];
  for (let i = 0; i + 1 < frames.length; i++) {
    const a = frames[i], b = frames[i + 1];
    let sum = 0;
    for (let j = 0; j < a.length; j++) sum += Math.abs(a[j] - b[j]);
    out.push(a.length ? sum / a.length : 0);
  }
  return out;
}

export function detectCuts(d, fps, { cut = 6, start = 0 } = {}) {
  const times = [];
  let prev = -Infinity;
  for (let i = 0; i < d.length; i++) {
    if (!(d[i] > cut)) continue;
    const nb = [];
    for (let j = Math.max(0, i - 5); j < i; j++) nb.push(d[j]);
    for (let j = i + 1; j <= i + 5 && j < d.length; j++) nb.push(d[j]);
    const med = median(nb);
    if (!(d[i] > 2 * med)) continue;
    const t = start + (i + 1) / fps;
    if (t - prev < 1.5 / fps) continue;
    prev = t;
    times.push(r4(t));
  }
  return times;
}

/** Runs of frames that barely change (every frame difference < still) lasting minLen or more.
 *  music-mv takes the median of 0.5 s windows; game footage holds short dead beats (after a crash)
 *  that windows round up to a full second, so we measure the run itself. */
export function stillStretches(d, fps, { still = 0.5, start = 0, minLen = 1.0 } = {}) {
  const out = [];
  let from = null;
  for (let i = 0; i <= d.length; i++) {
    if (i < d.length && d[i] < still) { if (from === null) from = i; continue; }
    if (from !== null) {
      const a = start + from / fps, b = start + i / fps;     // d[k] sits between frames k and k+1
      if (b - a >= minLen - 1e-9) out.push({ from: r3(a), to: r3(b) });
      from = null;
    }
  }
  return out;
}

export function blackFrames(frames, fps, { level = 8, start = 0 } = {}) {
  const out = [];
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    let sum = 0;
    for (let j = 0; j < f.length; j++) sum += f[j];
    if (f.length && sum / f.length < level) out.push(r4(start + i / fps));
  }
  return out;
}

export function beatGrid({ bpm, offset = 0, length }) {
  const out = [];
  const step = 60 / bpm;
  for (let k = 0; ; k++) {
    const t = offset + k * step;
    if (t > length + 1e-9) break;
    out.push(r4(t));
  }
  return out;
}

export function alignToBeats(cuts, beats, { tol }) {
  const items = cuts.map((at) => {
    let best = null, bd = Infinity;
    for (const b of beats) {
      const dd = Math.abs(at - b);
      if (dd < bd) { bd = dd; best = b; }
    }
    const offset = best === null ? null : r4(at - best);
    return { at, beat: best, offset, onBeat: best !== null && bd <= tol };
  });
  return { tol, items, onBeat: items.filter((x) => x.onBeat).length, total: items.length };
}

/** Visible cuts the cut list plans, in output time: the boundaries between shots, except where the
 *  next shot continues the same footage (from = previous from + dur), which shows no cut. The end card
 *  plays over the last shot's continuation (make-trailer.mjs), so it adds a fade, not a cut. */
export function plannedCuts(cutList, { fps = cutList.fps || 30 } = {}) {
  const out = [];
  const shots = cutList.shots || [];
  let t = 0;
  for (let i = 0; i < shots.length - 1; i++) {
    t += shots[i].dur;
    const continuous = Math.abs(shots[i + 1].from - (shots[i].from + shots[i].dur)) < 0.5 / fps;
    if (!continuous) out.push(r4(t));
  }
  return out;
}

export function compareCuts(planned, detected, tol) {
  const used = new Set();
  const matched = [], missing = [];
  for (const p of planned) {
    let bi = -1, bd = Infinity;
    detected.forEach((d, i) => {
      if (used.has(i)) return;
      const dd = Math.abs(d - p);
      if (dd < bd) { bd = dd; bi = i; }
    });
    if (bi >= 0 && bd <= tol) { used.add(bi); matched.push({ planned: p, detected: detected[bi] }); }
    else missing.push(p);
  }
  const unplanned = detected.filter((_, i) => !used.has(i));
  return { matched, missing, unplanned };
}

/** Suggest shot lengths that put every cut between shots on a grid of `step` beats. The total of the
 *  shots stays the same (the last shot absorbs the change), so the end card and the length stay put. */
export function snapPlan(cutList, { bpm, offset = 0, minShot = 1.2, maxShot = 4, step = 1, fps = cutList.fps || 30 }) {
  const g = step * 60 / bpm;
  const toFrame = (t) => Math.round(t * fps) / fps;          // cuts can only fall on a frame
  const orig = (cutList.shots || []).map((s) => s.dur);
  const total = orig.reduce((a, b) => a + b, 0);
  const fits = (len) => len >= minShot - 1e-9 && len <= maxShot + 1e-9;
  const ends = [], unsnapped = [];
  let prev = 0, acc = 0;
  for (let i = 0; i < orig.length - 1; i++) {
    acc += orig[i];
    const base = offset + Math.round((acc - offset) / g) * g;
    let chosen = [base, base + g, base - g].map(toFrame).find((c) => fits(c - prev) && c < total - minShot + 1e-9);
    if (chosen === undefined) { chosen = acc; unsnapped.push(i); }
    ends.push(chosen); prev = chosen;
  }
  const durs = ends.map((e, i) => r4(e - (i ? ends[i - 1] : 0)));
  durs.push(r4(total - (ends.at(-1) ?? 0)));                    // last shot keeps the total
  const src = cutList.shots || [];
  const from = src.map((s) => s.from);
  for (let i = 1; i < src.length; i++) {                       // a join that continued the footage keeps doing so
    if (Math.abs(src[i].from - (src[i - 1].from + src[i - 1].dur)) < 0.5 / fps) from[i] = r4(from[i - 1] + durs[i - 1]);
  }
  const shots = durs.map((dur, i) => ({ index: i, from: from[i], dur, was: r4(orig[i]), moved: Math.abs(dur - orig[i]) > 1e-6 }));
  const sum = durs.reduce((a, b) => a + b, 0);
  const ok = durs.every(fits) && Math.abs(sum - total) < 5e-4 && unsnapped.length === 0;   // validateCutList rounds to ms
  return { grid: r4(g), shots, unsnapped, ok };
}

// ---------- CLI ----------

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) args[key] = true;
      else { args[key] = next; i++; }
    } else args._.push(a);
  }
  return args;
}

function fmtTime(t) {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

function probe(file) {
  const out = execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', file], { maxBuffer: 1 << 28 });
  const j = JSON.parse(out.toString());
  const v = j.streams.find((s) => s.codec_type === 'video');
  const [n, d] = (v.avg_frame_rate || '0/1').split('/').map(Number);
  return { width: v.width, height: v.height, fps: d ? n / d : 0 };
}

function decode(file, fps, crop) {
  const vf = [];
  if (crop) vf.push(`crop=${crop}`);
  vf.push(`fps=${fps}`, 'scale=240:-2', 'format=gray');
  const buf = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', vf.join(','), '-f', 'rawvideo', '-'], { maxBuffer: 1 << 30 });
  return buf;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const jsonOut = args.json && args.json !== true ? args.json : null;

  if (args.plan) {
    const cutList = JSON.parse(fs.readFileSync(args.plan, 'utf8'));
    const bpm = Number(args.bpm) || cutList.audio?.bpm;
    if (!bpm) { console.error('No bpm (use --bpm or audio.bpm)'); process.exit(2); }
    const step = Number(args.step) || 1;
    const cuts = plannedCuts(cutList);
    const offset = Number(args.offset) || 0;
    const beats = beatGrid({ bpm, offset, length: (cuts[cuts.length - 1] || 0) + 1 });
    const al = alignToBeats(cuts, beats, { tol: 0.07 });
    console.log('Current cut times:');
    al.items.forEach((it) => console.log(`  ${fmtTime(it.at)}  ${it.offset >= 0 ? '+' : ''}${it.offset} s from the nearest beat${it.onBeat ? ' (on beat)' : ''}`));
    const snap = snapPlan(cutList, { bpm, offset, step });
    console.log(`\nSnap suggestion (grid ${snap.grid}s):`);
    snap.shots.forEach((s) => console.log(`shot ${s.index}: was ${s.was} s -> ${s.dur} s${s.moved ? ' *' : ''}`));
    if (snap.unsnapped.length) console.log(`could not snap the cut after shot(s) ${snap.unsnapped.join(', ')} within ${1.2}-${4} s shots`);
    const newShots = snap.shots.map((s, i) => {
      const o = cutList.shots[i] || {};
      const r = { from: s.from, dur: s.dur };
      if (o.caption !== undefined) r.caption = o.caption;
      return r;
    });
    console.log('\n' + JSON.stringify({ shots: newShots }, null, 2));
    process.exit(snap.ok ? 0 : 1);
  }

  const video = args._[0];
  if (!video) { console.error('Usage: node tools/rhythm.mjs <video.mp4> [options]'); process.exit(2); }

  const info = probe(video);
  let srcW = info.width, srcH = info.height;
  let crop = null;
  if (args.crop && args.crop !== true) {
    crop = args.crop;
    const [w, h] = crop.split(':').map(Number);
    srcW = w; srcH = h;
  }
  const fps = Number(args.fps) || Math.min(info.fps || 30, 30);
  const frameH = Math.round(srcH * 240 / srcW / 2) * 2;
  const buf = decode(video, fps, crop);
  const frameSize = 240 * frameH;
  const nFrames = Math.floor(buf.length / frameSize);
  if (nFrames < 3) { console.error(`Only ${nFrames} frames decoded, need at least 3`); process.exit(2); }
  const frames = [];
  for (let i = 0; i < nFrames; i++) frames.push(new Uint8Array(buf.subarray(i * frameSize, (i + 1) * frameSize)));

  const d = frameDiffs(frames);
  const cutThr = Number(args.cut) || 6;      // music-mv uses 18 for drawn MVs; cuts inside one game world are softer
  const stillThr = Number(args.still) || 0.5;
  const cuts = detectCuts(d, fps, { cut: cutThr });
  const still = stillStretches(d, fps, { still: stillThr });
  const black = blackFrames(frames, fps);
  const duration = nFrames / fps;

  let beats = null, align = null, compare = null, cutList = null;
  if (args.cutlist && args.cutlist !== true) cutList = JSON.parse(fs.readFileSync(args.cutlist, 'utf8'));
  if (args.beats && args.beats !== true) {
    beats = JSON.parse(fs.readFileSync(args.beats, 'utf8')).beats;
  } else {
    const bpm = Number(args.bpm) || cutList?.audio?.bpm || null;
    if (bpm) beats = beatGrid({ bpm, offset: Number(args.offset) || 0, length: duration });
  }
  const tol = Math.max(0.07, 1.5 / fps);
  if (beats) align = alignToBeats(cuts, beats, { tol });
  if (cutList) compare = compareCuts(plannedCuts(cutList), cuts, tol);

  // Report
  console.log(`Frames: ${nFrames} @ ${r4(fps)} fps`);
  const shotLens = [];
  let prev = 0;
  for (const c of cuts) { shotLens.push(c - prev); prev = c; }
  shotLens.push(duration - prev);
  console.log(`Shots: ${shotLens.length}`);
  console.log('Cut times: ' + cuts.map(fmtTime).join(', '));
  if (shotLens.length) {
    const sorted = [...shotLens].sort((a, b) => a - b);
    const mean = shotLens.reduce((a, b) => a + b, 0) / shotLens.length;
    console.log(`Shot lengths: mean ${r3(mean)}s median ${r3(median(shotLens))}s min ${r3(sorted[0])}s max ${r3(sorted[sorted.length - 1])}s`);
  }
  console.log(`Still stretches >= 1s: ${still.length}` + (still.length ? ' ' + still.map((s) => `[${s.from}-${s.to}]`).join(' ') : ''));
  console.log(`Black frames: ${black.length}` + (black.length ? ' first: ' + black.slice(0, 10).map(fmtTime).join(', ') : ''));
  if (align) {
    console.log(`Beats: ${align.onBeat}/${align.total} on beat (±${r4(tol)}s)`);
    const off = align.items.filter((x) => !x.onBeat);
    if (off.length) console.log('Off-beat cuts: ' + off.map((x) => `${fmtTime(x.at)} (${x.offset ?? 'n/a'})`).join(', '));
  }
  if (compare) {
    console.log(`Planned vs detected: missing ${compare.missing.length}, unplanned ${compare.unplanned.length}`);
    if (compare.missing.length) console.log('  missing: ' + compare.missing.map(fmtTime).join(', '));
    if (compare.unplanned.length) console.log('  unplanned: ' + compare.unplanned.map(fmtTime).join(', '));
  }

  let fail = false;
  const verdict = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail = true; };
  verdict(still.length === 0, 'no still stretch >= 1s');
  const allowBlack = args['allow-black'] === true;
  verdict(allowBlack || black.length === 0, 'no black frames');
  if (compare) {
    // In-game jumps (a respawn, a level change) look like cuts too, so these warn unless --strict-cuts
    const strict = args['strict-cuts'] === true;
    const say = (ok, msg, hint) => { if (strict) verdict(ok, msg); else console.log(`${ok ? 'PASS' : 'WARN'} ${msg}${ok ? '' : ` (${hint})`}`); };
    say(compare.unplanned.length === 0, 'no unplanned cuts', 'a respawn or scene change in the game, or a hard cut or dropped frames: look at those frames');
    say(compare.missing.length === 0, 'every planned cut detected', 'the two shots look alike, so the cut does not read');
  }
  if (align) {
    if (args['strict-beats'] === true) verdict(align.onBeat === align.total, 'all cuts on beat');
    else if (align.onBeat !== align.total) console.log(`WARN ${align.total - align.onBeat} cut(s) off beat`);
  }

  if (jsonOut) {
    fs.writeFileSync(jsonOut, JSON.stringify({
      fps: r4(fps), frames: nFrames, cuts, shots: shotLens.map(r4), still, black,
      beats: align, compare, verdict: fail ? 'FAIL' : 'PASS',
    }, null, 2));
  }
  process.exit(fail ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
