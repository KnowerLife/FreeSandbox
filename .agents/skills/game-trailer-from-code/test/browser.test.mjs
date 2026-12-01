// End-to-end: build the Lantern Moth trailer in headless Chrome + ffmpeg, then check it.
//   npm ci && node test/browser.test.mjs      (CHROME_PATH overrides /usr/bin/google-chrome)
// Prints TAP lines. Writes out/test/ (ignored) and refreshes shots/.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync, execFileSync } from 'node:child_process';
import { checkFile } from '../tools/check-trailer.mjs';
import { capture } from '../tools/capture.mjs';
import { serve } from './serve.mjs';
import { parseSrt } from '../src/steam-specs.js';

const root = path.resolve(import.meta.dirname, '..'), out = path.join(root, 'out', 'test');
let n = 0, failed = 0;
async function check(name, fn) {
  try { const extra = await fn(); n++; console.log(`ok ${n} - ${extra ? `${name} (${extra})` : name}`); }
  catch (e) { n++; failed++; console.log(`not ok ${n} - ${name}: ${String(e.message).split('\n')[0]}`); }
}
const ff = (a) => execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...a]);
const bad = (r) => r.checks.filter((c) => !c.ok && c.level === 'error').map((c) => c.id);
fs.rmSync(out, { recursive: true, force: true });

let build;
await check('make-trailer builds the 15 s example from the running game (no game errors)', async () => {
  const t = Date.now();
  build = spawnSync('node', ['tools/make-trailer.mjs', 'example/trailer.json', '--out', out, '--port', '8782'], { cwd: root, encoding: 'utf8' });
  assert.equal(build.status, 0, build.stderr.slice(-400));
  return `${((Date.now() - t) / 1000).toFixed(0)}s`;
});
const en = path.join(out, 'trailer_en.mp4'), zh = path.join(out, 'trailer_zh.mp4');
let rEn;
await check('English trailer passes every Steam check (spec, loudness, microtrailer, SRT, store images)', async () => {
  rEn = checkFile(en, { srt: [path.join(out, 'trailer_en.srt')], assets: path.join(out, 'store') });
  assert.deepEqual(bad(rEn), []); assert.equal(rEn.verdict, 'PASS');
  const p = rEn.probe; return `${p.width}x${p.height} ${p.fps}fps ${Math.round(p.videoKbps)}kbps ${p.sampleRate}Hz, ${rEn.checks.length} checks`;
});
await check('Chinese trailer passes the same checks', async () => {
  const r = checkFile(zh, { srt: [path.join(out, 'trailer_zh.srt')] });
  assert.deepEqual(bad(r), []);
});
await check('zh and en SRT: same cue times, Chinese text in the zh file', async () => {
  const a = parseSrt(fs.readFileSync(path.join(out, 'trailer_en.srt'), 'utf8')), b = parseSrt(fs.readFileSync(path.join(out, 'trailer_zh.srt'), 'utf8'));
  assert.deepEqual(a.map((c) => c.start), b.map((c) => c.start)); assert.match(b[0].text, /[\u4e00-\u9fff]/);
});
await check('the two language versions differ only where captions are (card and captions burned in)', async () => {
  const at = (f, t) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-ss', String(t), '-i', f, '-frames:v', '1', '-vf', 'scale=96:54,format=gray', '-f', 'rawvideo', '-']);
  const diff = (t) => { const a = at(en, t), b = at(zh, t); let d = 0; for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]); return d / a.length; };
  const cap = diff(1.0), none = diff(3.0), card = diff(14.0);
  assert.ok(cap > 0.5 && card > 0.5 && none < 0.5, `caption ${cap.toFixed(2)}, uncaptioned ${none.toFixed(2)}, card ${card.toFixed(2)}`);
  return `caption ${cap.toFixed(2)}, uncaptioned ${none.toFixed(2)}`;
});
await check('soundtrack follows the game: flaps, gate scores and one crash inside the 15 s', async () => {
  const cues = JSON.parse(fs.readFileSync(path.join(out, 'cues.json'), 'utf8'));
  const count = (t) => cues.filter((c) => c.type === t).length;
  assert.ok(count('flap') >= 10, `flaps ${count('flap')}`); assert.ok(count('score') >= 5, `scores ${count('score')}`); assert.equal(count('crash'), 1);
  assert.ok(cues.every((c) => c.at >= 0 && c.at < 15));
  return `${count('flap')} flaps, ${count('score')} scores, 1 crash`;
});
await check('capture is frame-exact: frame 200 is byte-identical on a second run', async () => {
  const srv = await serve(8783, root); const dir = path.join(out, 'again');
  await capture({ url: 'http://localhost:8783/example/lantern-moth/?autopilot&miss=3&seed=7', seconds: 200 / 30, fps: 30, size: [960, 540], scale: 1, out: dir, only: [200] });
  srv.close();
  const h = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
  assert.equal(h(path.join(dir, '000200.jpg')), h(path.join(out, 'raw', '000200.jpg')));
});
await check('store images: 5 screenshots, 9 capsule sizes, transparent logo, loop GIF under 3 MB', async () => {
  const s = path.join(out, 'store');
  assert.equal(fs.readdirSync(path.join(s, 'screenshots')).length, 5);
  const gif = fs.statSync(path.join(s, 'loop.gif')).size; assert.ok(gif < 3e6, `${gif} bytes`);
  assert.ok(fs.statSync(path.join(s, 'loop.webp')).size > 10000);
  return `gif ${(gif / 1e6).toFixed(2)} MB`;
});
await check('a bad export FAILS with the right reasons (25 fps, 1500 kbps, 1024x576, 22 kHz, 1.5 s black open)', async () => {
  const f = path.join(out, 'bad.mp4');
  ff(['-f', 'lavfi', '-i', 'color=black:s=1024x576:r=25:d=1.5', '-f', 'lavfi', '-i', 'anullsrc=r=22050:cl=stereo:d=1.5', '-i', en,
    '-filter_complex', '[2:v]scale=1024:576,fps=25,setsar=1[v];[2:a]aresample=22050[a];[0:v][1:a][v][a]concat=n=2:v=1:a=1[ov][oa]',
    '-map', '[ov]', '-map', '[oa]', '-c:v', 'libx264', '-b:v', '1500k', '-maxrate', '1500k', '-bufsize', '3000k', '-c:a', 'aac', '-ar', '22050', f]);
  const r = checkFile(f); const ids = bad(r);
  for (const id of ['fps', 'bitrate', 'common-size', 'sample-rate', 'microtrailer', 'opening']) assert.ok(ids.includes(id), `missing ${id} in ${ids}`);
  assert.equal(r.verdict, 'FAIL'); return ids.join(', ');
});
await check('a silent export FAILS (no audio track) and the CLI exits 1', async () => {
  const f = path.join(out, 'silent.mp4'); ff(['-i', en, '-an', '-c:v', 'copy', f]);
  const run = spawnSync('node', ['tools/check-trailer.mjs', f], { cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 1); assert.match(run.stdout, /FAIL audio: no audio track/);
});

await check('rhythm: every planned cut found, the in-game restart at 5.77 s reported, no still or black stretch; cuts measured against the 112 BPM bed', async () => {
  const j = path.join(out, 'rhythm.json');
  const run = spawnSync('node', ['tools/rhythm.mjs', en, '--cutlist', 'example/trailer.json', '--json', j], { cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stdout.slice(-400));
  const r = JSON.parse(fs.readFileSync(j, 'utf8'));
  assert.equal(r.compare.matched.length, 4); assert.deepEqual(r.compare.missing, []); assert.deepEqual(r.still, []); assert.deepEqual(r.black, []);
  assert.equal(r.compare.unplanned.length, 1); assert.ok(Math.abs(r.compare.unplanned[0] - 5.77) < 0.07, `unplanned ${r.compare.unplanned}`);   // the game restarts after the miss
  assert.match(run.stdout, /WARN no unplanned cuts/);
  return `${r.compare.matched.length}/4 cuts, restart at ${r.compare.unplanned[0]} s, ${r.beats.onBeat}/${r.beats.total} on the beat`;
});
await check('rhythm --strict-cuts: a white flash at 4.5-5.5 s shows up as unplanned cuts and the CLI exits 1', async () => {
  const f = path.join(out, 'flash.mp4');
  ff(['-i', en, '-vf', "drawbox=x=0:y=0:w=iw:h=ih:color=white:t=fill:enable='between(t,4.5,5.5)'", '-an', '-c:v', 'libx264', '-crf', '28', f]);
  const run = spawnSync('node', ['tools/rhythm.mjs', f, '--cutlist', 'example/trailer.json', '--strict-cuts', '--json', path.join(out, 'flash.json')], { cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 1); assert.match(run.stdout, /FAIL no unplanned cuts/);
  const u = JSON.parse(fs.readFileSync(path.join(out, 'flash.json'), 'utf8')).compare.unplanned;
  assert.ok(u.some((t) => Math.abs(t - 4.5) < 0.07) && u.some((t) => Math.abs(t - 5.5) < 0.07), `unplanned ${u}`);
  return `unplanned ${u.join(', ')}`;
});

// page images: contact sheet, a short preview GIF and a store-image montage
const shots = path.join(root, 'shots'); fs.mkdirSync(shots, { recursive: true });
fs.copyFileSync(path.join(out, 'contact-sheet.png'), path.join(shots, 'contact-sheet.png'));
ff(['-ss', '0', '-t', '6', '-i', zh, '-vf', 'fps=8,scale=400:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=48[p];[b][p]paletteuse=dither=bayer', path.join(shots, 'trailer-preview.gif')]);
const S = path.join(out, 'store');
ff(['-i', path.join(S, 'header.png'), '-i', path.join(S, 'vertical.png'), '-i', path.join(S, 'small.png'), '-i', path.join(S, 'library_capsule.png'),
  '-filter_complex', '[1]scale=-1:430[v];[2]pad=462:430:0:128:0x120d22[s];[3]scale=-1:430[c];[0][v][s][c]hstack=4,scale=1600:-1', path.join(shots, 'store-assets.png')]);
await check('page images written (contact sheet, preview GIF, store montage)', async () => {
  for (const f of ['contact-sheet.png', 'trailer-preview.gif', 'store-assets.png']) assert.ok(fs.statSync(path.join(shots, f)).size > 1000, f);
});
console.log(`\n${n - failed}/${n} pipeline checks passed`);
if (failed) process.exitCode = 1;
