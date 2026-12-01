// Node tests for the pure parts: Steam rules, cut list, captions, microtrailer windows, sound.
import { detectCuts, stillStretches, plannedCuts, compareCuts, snapPlan, beatGrid, alignToBeats } from '../tools/rhythm.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { checkTrailerSpec, checkLoudness, validateCutList, shotStarts, mapTime, buildSrt, parseSrt, secondWindows, longestFreeze, pngSize, checkStoreAssets, verdict, STORE_ASSETS, TRAILER } from '../src/steam-specs.js';
import { renderMix, wavBytes, peak, eventsFromSamples, RATE } from '../src/sound.js';

const cut = JSON.parse(fs.readFileSync(new URL('../example/trailer.json', import.meta.url)));
const good = { container: 'mp4', width: 1920, height: 1080, fps: 30, videoCodec: 'h264', videoKbps: 12000, audioCodec: 'aac', sampleRate: 48000, channels: 2, duration: 15 };
const failed = (checks) => checks.filter((c) => !c.ok && c.level === 'error').map((c) => c.id).sort();

test('Steam trailer spec: a 1080p30 H.264/AAC 48 kHz file passes', () => {
  assert.equal(verdict(checkTrailerSpec(good)), 'PASS');
  assert.deepEqual(failed(checkTrailerSpec({ ...good, fps: 29.97 })), []);
  assert.deepEqual(failed(checkTrailerSpec({ ...good, width: 1280, height: 720, fps: 60 })), []);
});

test('Steam trailer spec: each broken rule is reported by id', () => {
  assert.deepEqual(failed(checkTrailerSpec({ ...good, fps: 25 })), ['fps']);
  assert.deepEqual(failed(checkTrailerSpec({ ...good, videoKbps: 1500 })), ['bitrate']);
  assert.deepEqual(failed(checkTrailerSpec({ ...good, sampleRate: 22050 })), ['sample-rate']);
  assert.deepEqual(failed(checkTrailerSpec({ ...good, width: 2560, height: 1440 })), ['common-size', 'size']);
  assert.deepEqual(failed(checkTrailerSpec({ ...good, width: 1024, height: 576 })), ['common-size']);
  assert.deepEqual(failed(checkTrailerSpec({ ...good, audioCodec: null })), ['audio']);
  assert.deepEqual(failed(checkTrailerSpec({ ...good, container: 'webm', videoCodec: 'vp9' })), ['container', 'video-codec']);
});

test('loudness window and true peak', () => {
  assert.equal(verdict(checkLoudness({ lufs: -14.2, truePeak: -1.8 })), 'PASS');
  assert.deepEqual(failed(checkLoudness({ lufs: -24, truePeak: -6 })), ['loudness']);
  assert.deepEqual(failed(checkLoudness({ lufs: -14, truePeak: -0.4 })), ['true-peak']);
});

test('example cut list: 15 s, shots 1.2-4 s, gameplay first, bilingual captions', () => {
  const r = validateCutList(cut);
  assert.equal(r.ok, true, r.errors.join('; '));
  assert.equal(r.total, 15);
  assert.equal(cut.shots.length >= TRAILER.microtrailer.clips, true);
});

test('cut list mistakes are caught', () => {
  const bad = structuredClone(cut);
  bad.shots[0].dur = 0.6; bad.shots[1].caption = { en: 'Only English' }; bad.card.dur = 4; bad.shots[2].caption.zh = '这是一个特别特别特别长而且手机上看不清的中文字幕';
  const e = validateCutList(bad).errors.join('\n');
  for (const s of ['shot 1: 0.6s', 'shot 2: caption needs en and zh', 'end card 4s', 'shot 3: Chinese caption over', 'not 15s']) assert.match(e, new RegExp(s));
  assert.match(validateCutList({ length: 3, shots: [{ from: 0, dur: 1.5, card: true }, { from: 0, dur: 1.5 }] }).errors.join(), /first shot must be gameplay/);
});

test('time mapping: raw capture time -> trailer time, cut frames give null', () => {
  assert.deepEqual(shotStarts(cut), [0, 2, 3.8, 6, 8.4, 10.6]);
  assert.equal(mapTime(cut, 4.4), 0);
  assert.equal(mapTime(cut, 7.0), 2.6);
  assert.equal(mapTime(cut, 12.0), null);   // the empty sky after the crash is cut
  assert.equal(mapTime(cut, 15.5), 6.5);
});

test('SRT: zh and en files with the same timings, parse back', () => {
  const en = parseSrt(buildSrt(cut, 'en')), zh = parseSrt(buildSrt(cut, 'zh'));
  assert.equal(en.length, 4); assert.equal(zh.length, 4);
  assert.deepEqual(en.map((c) => [c.start, c.end]), zh.map((c) => [c.start, c.end]));
  assert.deepEqual(en[0], { start: 0.1, end: 1.9, text: 'One button: tap to flap' });
  assert.match(zh.at(-1).text, /愿望单/);
  assert.match(buildSrt(cut, 'en'), /^1\n00:00:00,100 --> 00:00:01,900\n/);
});

test('microtrailer windows: black and still seconds are found', () => {
  const fps = 10, px = 16;
  const frame = (v) => Uint8Array.from({ length: px }, (_, i) => (v + i * 7) % 256);
  const frames = [];
  for (let s = 0; s < 4; s++) for (let i = 0; i < fps; i++) frames.push(s === 1 ? new Uint8Array(px) : s === 2 ? frame(90) : frame(60 + i * 9));
  const r = secondWindows(frames, fps);
  assert.deepEqual(r.bad, [1, 2]);
  assert.equal(r.secs[1].black, true); assert.equal(r.secs[2].still, true); assert.equal(r.secs[0].black || r.secs[0].still, false);
  assert.ok(Math.abs(longestFreeze(frames, fps) - 0.9) < 1e-9);
});

test('PNG size and store asset sizes', () => {
  const head = Buffer.alloc(33); head.writeUInt32BE(0x89504e47, 0); head.writeUInt32BE(920, 16); head.writeUInt32BE(430, 20); head[25] = 6;
  assert.deepEqual(pngSize(head), { w: 920, h: 430, alpha: true });
  const all = Object.fromEntries(STORE_ASSETS.map((a) => [a.key, { w: a.w, h: a.h, alpha: true }]));
  const shots = Array(5).fill({ w: 1920, h: 1080 });
  assert.equal(verdict(checkStoreAssets(all, shots)), 'PASS');
  assert.deepEqual(failed(checkStoreAssets({ ...all, header: { w: 460, h: 215 }, library_logo: { w: 1280, h: 720, alpha: false } }, shots.slice(0, 4))), ['header', 'library_logo', 'screenshots']);
  const { page_background, ...noBg } = all;
  assert.equal(verdict(checkStoreAssets(noBg, shots)), 'PASS');   // optional
});

test('soundtrack: cues from game state, no clipping, quiet end, valid WAV', () => {
  const samples = [{ t: 0, flaps: 0, score: 0, state: 'flying' }, { t: 0.5, flaps: 1, score: 0, state: 'flying' }, { t: 1, flaps: 1, score: 1, state: 'flying' }, { t: 1.5, flaps: 1, score: 1, state: 'dead' }];
  assert.deepEqual(eventsFromSamples(samples, { flaps: 'flap', score: 'score', 'state=dead': 'crash' }), [{ type: 'flap', t: 0.5 }, { type: 'score', t: 1 }, { type: 'crash', t: 1.5 }]);
  const mix = renderMix(3, [{ type: 'flap', at: 0.5 }, { type: 'score', at: 1 }, { type: 'crash', at: 1.5 }], { cardAt: 2 });
  const p = peak(mix); assert.ok(p > 0.1 && p < 1, `peak ${p}`);
  assert.equal(mix.L.length, 3 * RATE);
  assert.equal(Math.abs(mix.L.at(-1)) < 1e-4 && Math.abs(mix.R.at(-1)) < 1e-4, true);
  const wav = wavBytes(mix);
  assert.equal(Buffer.from(wav.subarray(0, 4)).toString(), 'RIFF'); assert.equal(wav.length, 44 + 3 * RATE * 4);
  assert.deepEqual(renderMix(1, [{ type: 'crash', at: 0.2 }]).L.subarray(0, 50), renderMix(1, [{ type: 'crash', at: 0.2 }]).L.subarray(0, 50)); // seeded
});

test('rhythm: cut and still detection on frame differences, planned vs found cuts', () => {
  const d = [1, 1.2, 0.9, 40, 1, 1.1, 0.2, 0.1, 0.2, 0.1, 0.2, 0.1, 0.3, 0.2, 1, 35, 36, 1];
  assert.deepEqual(detectCuts(d, 10), [0.4, 1.6]);            // the 36 one frame after 1.6 s is the same cut
  assert.deepEqual(stillStretches(d, 4, { minLen: 0.5 }), [{ from: 1.5, to: 3.5 }]);   // 8 still differences = frames 6..14
  assert.deepEqual(stillStretches(d, 4, { minLen: 2.5 }), []);
  assert.deepEqual(plannedCuts(cut), [3.8, 6, 8.4, 10.6]);   // shot 2 continues shot 1's footage: no visible cut at 2 s
  const c = compareCuts([2, 3.8], [2.03, 5.1], 0.07);
  assert.deepEqual(c, { matched: [{ planned: 2, detected: 2.03 }], missing: [3.8], unplanned: [5.1] });
});

test('rhythm: beat plan moves every cut onto the 112 BPM beat and keeps a valid 15 s cut list', () => {
  const plan = snapPlan(cut, { bpm: cut.audio.bpm });
  assert.equal(plan.ok, true);
  const next = structuredClone(cut); plan.shots.forEach((s, i) => { next.shots[i].dur = s.dur; });
  assert.equal(validateCutList(next).ok, true);
  const beats = beatGrid({ bpm: 112, length: 15 });
  plan.shots.forEach((s, i) => { next.shots[i].from = s.from; });
  assert.equal(next.shots[1].from, 6.5333);                  // the continuous join stays continuous
  assert.equal(alignToBeats(plannedCuts(cut), beats, { tol: 0.07 }).onBeat, 1);
  assert.equal(alignToBeats(plannedCuts(next), beats, { tol: 1 / 60 }).onBeat, 4);
  assert.equal(snapPlan({ shots: [{ dur: 1.3 }, { dur: 1.3 }] }, { bpm: 30 }).ok, false);   // a 2 s grid cannot fit 1.2-4 s shots here
});
