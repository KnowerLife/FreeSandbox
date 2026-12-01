#!/usr/bin/env node
// Check a trailer (and optionally its SRT files and store-asset folder) against Steam's rules.
//   node tools/check-trailer.mjs out/trailer_en.mp4 [--srt out/trailer_en.srt] [--assets out/store] [--json report.json]
// Exit code 0 = PASS, 1 = FAIL, 2 = could not read the file.
// gameskill.dev original, MIT. Needs ffmpeg and ffprobe on PATH. QA ideas (black/frozen frames,
// loudness, first seconds) follow video-director by win4r (MIT); the code is ours.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { checkTrailerSpec, checkLoudness, secondWindows, longestFreeze, parseSrt, pngSize, checkStoreAssets, verdict, TRAILER, RULES_CHECKED } from '../src/steam-specs.js';

export function probe(file) {
  const j = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file], { encoding: 'utf8' }));
  const v = j.streams.find((s) => s.codec_type === 'video') || {}, a = j.streams.find((s) => s.codec_type === 'audio');
  const [n, d] = (v.avg_frame_rate || '0/1').split('/').map(Number);
  const duration = +j.format.duration;
  const videoKbps = v.bit_rate ? v.bit_rate / 1000 : (+j.format.bit_rate - (a ? +a.bit_rate || 0 : 0)) / 1000;
  const ext = path.extname(file).slice(1).toLowerCase();
  return { container: ext, width: v.width, height: v.height, fps: +(n / d).toFixed(3), videoCodec: v.codec_name, videoKbps, audioCodec: a?.codec_name || null, sampleRate: a ? +a.sample_rate : null, channels: a?.channels || 0, duration };
}

function loudnessOf(file) {
  // ebur128 prints its summary on stderr
  const txt = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const summary = txt.slice(txt.lastIndexOf('Summary:'));
  const lufs = +(/I:\s+(-?[\d.]+) LUFS/.exec(summary) || [])[1];
  const truePeak = +(/Peak:\s+(-?[\d.]+|-inf) dBFS/.exec(summary) || [])[1];
  return { lufs, truePeak };
}

/** Grey 64x36 frames at 10 fps */
export function lumaFrames(file, fps = 10, w = 64, h = 36) {
  const buf = execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', file, '-vf', `fps=${fps},scale=${w}:${h},format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 28 });
  const frames = []; for (let i = 0; i + w * h <= buf.length; i += w * h) frames.push(buf.subarray(i, i + w * h));
  return frames;
}

export function checkFile(file, { srt = [], assets = null } = {}) {
  const p = probe(file);
  const checks = checkTrailerSpec(p);
  if (p.audioCodec) checks.push(...checkLoudness(loudnessOf(file)));
  const fps = 10, frames = lumaFrames(file, fps);
  const win = secondWindows(frames, fps);
  checks.push({ id: 'microtrailer', ok: win.bad.length === 0, level: 'error', msg: win.bad.length ? `seconds ${win.bad.join(', ')} are black or still: a 1-second microtrailer clip cut there shows nothing` : `all ${win.secs.length} one-second windows are lit and moving (Steam picks ${TRAILER.microtrailer.clips})` });
  checks.push({ id: 'opening', ok: win.secs.slice(0, 3).every((s) => !s.black && !s.still), level: 'error', msg: 'first 3 seconds show moving gameplay (no black or logo hold)' });
  const freeze = longestFreeze(frames, fps);
  checks.push({ id: 'freeze', ok: freeze < 1, level: 'error', msg: `longest frozen picture ${freeze.toFixed(1)}s (max 1s)` });
  checks.push({ id: 'length', ok: p.duration >= 6 && p.duration <= 180, level: 'warn', msg: `${p.duration.toFixed(2)}s long` });
  for (const s of srt) {
    const cues = parseSrt(fs.readFileSync(s, 'utf8'));
    const bad = cues.filter((c) => !(c.start >= 0 && c.end > c.start && c.end <= p.duration + 0.05));
    checks.push({ id: `srt:${path.basename(s)}`, ok: cues.length > 0 && bad.length === 0, level: 'error', msg: `${cues.length} cues inside the video${bad.length ? `, ${bad.length} outside` : ''}` });
  }
  if (assets) {
    const sizes = {}; for (const f of fs.readdirSync(assets)) if (f.endsWith('.png')) sizes[f.slice(0, -4)] = pngSize(fs.readFileSync(path.join(assets, f)));
    const sdir = path.join(assets, 'screenshots');
    const shots = fs.existsSync(sdir) ? fs.readdirSync(sdir).filter((f) => f.endsWith('.png')).map((f) => pngSize(fs.readFileSync(path.join(sdir, f)))) : [];
    checks.push(...checkStoreAssets(sizes, shots));
  }
  return { file, rulesChecked: RULES_CHECKED, probe: p, seconds: win.secs, checks, verdict: verdict(checks) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const many = (k) => args.flatMap((a, i) => (args[i - 1] === k ? [a] : []));
  const file = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
  if (!file || !fs.existsSync(file)) { console.error('usage: check-trailer.mjs <video> [--srt f.srt] [--assets dir] [--json out.json]'); process.exit(2); }
  const r = checkFile(file, { srt: many('--srt'), assets: many('--assets')[0] || null });
  for (const c of r.checks) console.log(`${c.ok ? 'ok  ' : c.level === 'warn' ? 'warn' : 'FAIL'} ${c.id}: ${c.msg}`);
  console.log(`\n${r.verdict} ${path.basename(file)} (Steam rules checked ${RULES_CHECKED})`);
  if (many('--json')[0]) fs.writeFileSync(many('--json')[0], JSON.stringify(r, null, 2));
  process.exitCode = r.verdict === 'PASS' ? 0 : 1;
}
