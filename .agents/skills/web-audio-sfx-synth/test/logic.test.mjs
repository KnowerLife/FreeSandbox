import test from 'node:test';
import assert from 'node:assert/strict';
import { RECIPES, LIMITS, validateRecipe, envelopeAt, semitone, dbToGain, vary, rng, panFor, distanceGain, VoiceLimiter, recipeDuration } from '../src/sfx.js';

test('all 12 recipes are valid', () => {
  assert.equal(Object.keys(RECIPES).length, 12);
  for (const [n, r] of Object.entries(RECIPES)) assert.deepEqual(validateRecipe(n, r), [], n);
});

test('validator catches broken recipes', () => {
  assert.ok(validateRecipe('x', { layers: [] }).length);
  assert.ok(validateRecipe('x', { layers: [{ src: 'kazoo', dur: 0.1, attack: 0.01, gain: 0.5 }] }).some((e) => e.includes('unknown src')));
  assert.ok(validateRecipe('x', { layers: [{ src: 'sine', freq: [440, 30000], dur: 0.1, attack: 0.01, gain: 0.5 }] }).some((e) => e.includes('outside')));
  assert.ok(validateRecipe('x', { layers: [{ src: 'sine', freq: [440, 440], dur: 0.1, attack: 0.2, gain: 0.5 }] }).some((e) => e.includes('attack')));
  assert.ok(validateRecipe('x', { layers: [{ src: 'sine', notes: [0, 4, 7], base: 440, step: 0.1, dur: 0.2, attack: 0.01, gain: 0.5 }] }).some((e) => e.includes('past dur')));
  assert.ok(validateRecipe('x', { layers: [1, 2].map(() => ({ src: 'noise', dur: 0.1, attack: 0.01, gain: 0.9 })) }).some((e) => e.includes('add up')));
});

test('envelope: 0 at both ends, peak 1 after the attack, falls monotonically', () => {
  const l = { dur: 0.5, attack: 0.01 };
  assert.equal(envelopeAt(0, l), 0); assert.equal(envelopeAt(0.5, l), 0);
  assert.ok(Math.abs(envelopeAt(0.01, l) - 1) < 1e-9);
  let prev = 1; for (let t = 0.02; t < 0.5; t += 0.02) { const v = envelopeAt(t, l); assert.ok(v <= prev); prev = v; }
});

test('semitones and decibels', () => {
  assert.ok(Math.abs(semitone(440, 12) - 880) < 1e-9);
  assert.ok(Math.abs(semitone(440, 7) - 659.255) < 0.01);
  assert.ok(Math.abs(dbToGain(-6) - 0.501) < 0.001); assert.equal(dbToGain(0), 1);
});

test('variation stays within ±60 cents and ±1.5 dB, never above gain 1, and is seeded', () => {
  const r = rng(3);
  for (let i = 0; i < 500; i++) {
    const v = vary(RECIPES.shoot, r);
    const ratio = v.layers[0].freq[0] / RECIPES.shoot.layers[0].freq[0];
    assert.ok(ratio >= 2 ** (-60 / 1200) - 1e-9 && ratio <= 2 ** (60 / 1200) + 1e-9);
    const g = v.layers[0].gain / RECIPES.shoot.layers[0].gain;
    assert.ok(g >= dbToGain(-1.5) - 1e-9 && g <= dbToGain(1.5) + 1e-9);
    for (const l of v.layers) assert.ok(l.gain <= 1);
  }
  assert.deepEqual(vary(RECIPES.jump, rng(9)), vary(RECIPES.jump, rng(9)));
  assert.notDeepEqual(vary(RECIPES.jump, rng(9)), vary(RECIPES.jump, rng(10)));
});

test('pan: centre at the listener, clamped to ±1', () => {
  assert.equal(panFor(100, 100, 480), 0);
  assert.equal(panFor(580, 100, 480), 1); assert.equal(panFor(-1000, 100, 480), -1);
  assert.ok(Math.abs(panFor(340, 100, 480) - 0.5) < 1e-9);
});

test('distance gain: 1 inside ref, falls, 0 at max', () => {
  assert.equal(distanceGain(0.5), 1); assert.equal(distanceGain(30), 0); assert.equal(distanceGain(100), 0);
  assert.ok(distanceGain(5) < distanceGain(2)); assert.ok(Math.abs(distanceGain(2, 1, 30, 1) - 0.5) < 1e-9);
});

test('limiter: minimum gap between starts of the same sound', () => {
  const l = new VoiceLimiter();
  assert.equal(l.request('shoot', 0, 0.12).ok, true);
  assert.equal(l.request('shoot', 0.01, 0.12).ok, false);
  assert.equal(l.request('shoot', 0.05, 0.12).ok, true);
  assert.equal(l.request('laser', 0.051, 0.2).ok, true, 'other sounds are not blocked');
});

test('limiter: steals the oldest copy when a sound is at its cap', () => {
  const l = new VoiceLimiter(); const got = [];
  for (let i = 0; i < 4; i++) got.push(l.request('explosion', i * 0.06, 0.9));
  assert.equal(got[3].steal, got[0].voice);
  assert.equal(l.voices.filter((v) => v.name === 'explosion').length, 3);
});

test('limiter: finished voices free their slot; global cap holds', () => {
  const l = new VoiceLimiter(LIMITS, 5);
  for (let i = 0; i < 5; i++) l.request(['hit', 'jump', 'coin', 'laser', 'pickup'][i], 0, 0.3);
  const r = l.request('uiClick', 0.01, 0.05); assert.ok(r.steal, 'global cap steals');
  assert.equal(l.voices.length, 5);
  l.request('uiClick', 1, 0.05); assert.equal(l.voices.length, 1, 'expired voices removed');
});

test('thunder plays at most once at a time', () => {
  const l = new VoiceLimiter();
  assert.equal(l.request('thunder', 0, 2.2).ok, true);
  assert.equal(l.request('thunder', 1, 2.2).ok, false);
  const r = l.request('thunder', 1.6, 2.2); assert.ok(r.ok && r.steal);
});

test('recipe durations are short enough for SFX (ambience aside)', () => {
  for (const [n, r] of Object.entries(RECIPES)) assert.ok(recipeDuration(r) <= (n === 'thunder' ? 2.5 : 1), n);
});
