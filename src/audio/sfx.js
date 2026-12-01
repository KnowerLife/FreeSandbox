// Pure, dependency-free audio data and math. Nothing in this file touches
// AudioContext, so it can be imported and tested directly in Node.
// All sound is synthesised at runtime: no external audio files are used.

/** Sounds the game can ask the audio engine to play. */
export const SFX_NAMES = Object.freeze([
  'step', 'jump', 'break', 'place', 'pickup', 'craft',
  'uiClick', 'uiConfirm', 'mobStep', 'slimeHop', 'splash',
  'caveDrip', 'caveRumble', 'crystalChime',
]);

/** Ambient layer ids used by both the decision helper and the WebAudio engine. */
export const AMBIENT_LAYER_IDS = Object.freeze([
  'wind', 'birds', 'crickets', 'water', 'frogs', 'chimes', 'drone',
]);

/**
 * A layer has an ADSR envelope (dur in seconds), a source (`noise` or an
 * oscillator type), optional freq sweep [start, end] or a semitone `notes`
 * arpeggio, an optional filter sweep, and a gain in (0, 1].
 */
export const SFX_RECIPES = Object.freeze({
  step: {
    layers: [
      { src: 'noise', dur: 0.10, attack: 0.002, decay: 0.018, sustain: 0.25, release: 0.04, gain: 0.20, filter: { type: 'lowpass', freq: [900, 300], q: 0.7 } },
    ],
  },
  jump: {
    layers: [
      { src: 'triangle', dur: 0.18, attack: 0.004, decay: 0.04, sustain: 0.45, release: 0.08, gain: 0.28, freq: [240, 560], filter: { type: 'lowpass', freq: [3000, 2200] } },
      { src: 'noise', dur: 0.06, attack: 0.001, decay: 0.01, sustain: 0, release: 0.02, gain: 0.10, filter: { type: 'highpass', freq: [1800, 1800] } },
    ],
  },
  break: {
    layers: [
      { src: 'noise', dur: 0.32, attack: 0.002, decay: 0.10, sustain: 0.20, release: 0.14, gain: 0.42, filter: { type: 'lowpass', freq: [4200, 500], q: 0.8 } },
      { src: 'square', dur: 0.12, attack: 0.001, decay: 0.03, sustain: 0.10, release: 0.05, gain: 0.16, freq: [180, 80] },
    ],
  },
  place: {
    layers: [
      { src: 'triangle', dur: 0.14, attack: 0.002, decay: 0.05, sustain: 0.30, release: 0.06, gain: 0.30, freq: [420, 180] },
      { src: 'noise', dur: 0.05, attack: 0.001, decay: 0.01, sustain: 0, release: 0.02, gain: 0.12, filter: { type: 'bandpass', freq: [1200, 700], q: 1 } },
    ],
  },
  pickup: {
    layers: [
      { src: 'sine', dur: 0.26, attack: 0.002, decay: 0.06, sustain: 0.35, release: 0.08, gain: 0.32, notes: [0, 4, 7, 12], base: 660, step: 0.045 },
    ],
  },
  craft: {
    layers: [
      { src: 'triangle', dur: 0.42, attack: 0.004, decay: 0.10, sustain: 0.40, release: 0.12, gain: 0.26, notes: [0, 4, 7, 12, 16], base: 392, step: 0.06 },
      { src: 'noise', dur: 0.08, attack: 0.001, decay: 0.02, sustain: 0, release: 0.03, gain: 0.10, filter: { type: 'highpass', freq: [2400, 2400] } },
    ],
  },
  uiClick: {
    layers: [
      { src: 'sine', dur: 0.05, attack: 0.001, decay: 0.012, sustain: 0, release: 0.02, gain: 0.26, freq: [1500, 1000] },
    ],
  },
  uiConfirm: {
    layers: [
      { src: 'sine', dur: 0.24, attack: 0.002, decay: 0.05, sustain: 0.30, release: 0.08, gain: 0.30, notes: [0, 7, 12], base: 720, step: 0.055 },
    ],
  },
  mobStep: {
    layers: [
      { src: 'noise', dur: 0.09, attack: 0.002, decay: 0.02, sustain: 0.20, release: 0.04, gain: 0.14, filter: { type: 'lowpass', freq: [600, 220], q: 0.8 } },
    ],
  },
  slimeHop: {
    layers: [
      { src: 'sine', dur: 0.22, attack: 0.003, decay: 0.06, sustain: 0.35, release: 0.10, gain: 0.30, freq: [180, 520], vibrato: { rate: 18, depth: 35 } },
    ],
  },
  splash: {
    layers: [
      { src: 'noise', dur: 0.38, attack: 0.003, decay: 0.12, sustain: 0.15, release: 0.16, gain: 0.38, filter: { type: 'bandpass', freq: [1800, 400], q: 0.9 } },
      { src: 'sine', dur: 0.14, attack: 0.002, decay: 0.04, sustain: 0.10, release: 0.06, gain: 0.12, freq: [320, 120] },
    ],
  },
  eat: {
    layers: [
      { src: 'triangle', dur: 0.18, attack: 0.003, decay: 0.05, sustain: 0.28, release: 0.07, gain: 0.24, freq: [320, 210] },
      { src: 'noise', dur: 0.09, attack: 0.001, decay: 0.02, sustain: 0, release: 0.03, gain: 0.10, filter: { type: 'lowpass', freq: [1400, 600] } },
    ],
  },
  hurt: {
    layers: [
      { src: 'sawtooth', dur: 0.26, attack: 0.002, decay: 0.08, sustain: 0.25, release: 0.10, gain: 0.24, freq: [420, 120] },
    ],
  },
  caveDrip: {
    layers: [
      { src: 'sine', dur: 0.22, attack: 0.002, decay: 0.06, sustain: 0.0, release: 0.12, gain: 0.12, freq: [1800, 520] },
      { src: 'noise', dur: 0.04, attack: 0.001, decay: 0.01, sustain: 0, release: 0.02, gain: 0.04, filter: { type: 'bandpass', freq: [2200, 900], q: 1.2 } },
    ],
  },
  caveRumble: {
    layers: [
      { src: 'noise', dur: 1.2, attack: 0.15, decay: 0.3, sustain: 0.18, release: 0.6, gain: 0.10, filter: { type: 'lowpass', freq: [220, 90], q: 0.6 } },
      { src: 'triangle', dur: 1.0, attack: 0.2, decay: 0.3, sustain: 0.12, release: 0.4, gain: 0.04, freq: [70, 45] },
    ],
  },
  crystalChime: {
    layers: [
      { src: 'sine', dur: 0.7, attack: 0.002, decay: 0.18, sustain: 0.08, release: 0.45, gain: 0.10, notes: [0, 7, 12], base: 1320, step: 0.08 },
      { src: 'sine', dur: 0.5, attack: 0.002, decay: 0.12, sustain: 0.05, release: 0.3, gain: 0.05, freq: [2640, 2200] },
    ],
  },
});

/** Per-sound overlap caps and minimum gap between starts, in seconds. */
export const VOICE_LIMITS = Object.freeze({
  default: { max: 4, gap: 0.03 },
  step: { max: 2, gap: 0.09 },
  mobStep: { max: 2, gap: 0.12 },
  uiClick: { max: 3, gap: 0.02 },
  slimeHop: { max: 2, gap: 0.08 },
  caveDrip: { max: 1, gap: 4.0 },
  caveRumble: { max: 1, gap: 12.0 },
  crystalChime: { max: 1, gap: 6.0 },
});

const SOURCES = new Set(['sine', 'square', 'sawtooth', 'triangle', 'noise']);

/** Returns a list of problems (empty means the recipe is safe to schedule). */
export function validateRecipe(name, recipe) {
  const errors = [];
  if (!recipe || !Array.isArray(recipe.layers) || recipe.layers.length === 0) {
    return [`${name}: needs at least one layer`];
  }
  recipe.layers.forEach((layer, i) => {
    const at = `${name}.layers[${i}]`;
    if (!SOURCES.has(layer.src)) errors.push(`${at}: unknown src ${layer.src}`);
    if (!(layer.dur > 0 && layer.dur <= 5)) errors.push(`${at}: dur must be in (0, 5] s`);
    if (!(layer.attack > 0)) errors.push(`${at}: attack must be > 0`);
    if (!(layer.decay > 0)) errors.push(`${at}: decay must be > 0`);
    if (!(layer.sustain >= 0 && layer.sustain <= 1)) errors.push(`${at}: sustain must be 0..1`);
    if (!(layer.release > 0)) errors.push(`${at}: release must be > 0`);
    if (layer.attack + layer.decay + layer.release > layer.dur) errors.push(`${at}: ADSR runs past dur`);
    if (!(layer.gain > 0 && layer.gain <= 1)) errors.push(`${at}: gain must be in (0, 1]`);
    if (layer.src !== 'noise' && !layer.freq && !layer.notes) errors.push(`${at}: oscillator needs freq or notes`);
    if (layer.notes && !(layer.base > 0 && layer.step > 0)) errors.push(`${at}: notes need base and step`);
    if (layer.notes && layer.notes.length * layer.step > layer.dur) errors.push(`${at}: notes run past dur`);
    const frequencies = [...(layer.freq || []), ...(layer.filter?.freq || [])];
    for (const f of frequencies) {
      if (!(f >= 20 && f <= 20000)) errors.push(`${at}: frequency ${f} outside 20..20000 Hz`);
    }
  });
  const sum = recipe.layers.reduce((total, layer) => total + layer.gain, 0);
  if (sum > 1.4) errors.push(`${name}: layer gains add up to ${sum.toFixed(2)} (> 1.4 clips easily)`);
  return errors;
}

export const recipeDuration = (recipe) => Math.max(...recipe.layers.map((layer) => layer.dur));

/** Linear attack, linear decay to sustain, plateau, linear release. Returns 0..1. */
export function envelopeAt(t, env) {
  if (!Number.isFinite(t) || !env || !Number.isFinite(env.dur) || t <= 0 || t >= env.dur) return 0;
  const attack = env.attack;
  const decay = env.decay;
  const release = env.release;
  const sustain = env.sustain;
  if (t < attack) return t / attack;
  if (t < attack + decay) return 1 - (1 - sustain) * ((t - attack) / decay);
  if (t < env.dur - release) return sustain;
  const k = (t - (env.dur - release)) / release;
  return sustain * (1 - k);
}

/** Deterministic white-noise sample in [-1, 1) for a seed and sample index. */
export function seededNoise(seed, index = 0) {
  let h = (Number(seed) >>> 0) ^ Math.imul(Number(index) >>> 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 16), 0x21f0aaad);
  h = Math.imul(h ^ (h >>> 15), 0x735a2d97);
  h ^= h >>> 15;
  return ((h >>> 0) / 4294967296) * 2 - 1;
}

/** Deterministic pitch multiplier (near 1) derived from a seed. */
export function pitchVariation(seed, { cents = 60 } = {}) {
  const amount = Number.isFinite(cents) ? cents : 60;
  if (amount === 0) return 1;
  return 2 ** ((seededNoise(seed, 0x51ed) * amount) / 1200);
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function clampVolume(value) {
  const v = Number(value);
  return Number.isFinite(v) ? clamp(v, 0, 1) : 0;
}

export function clampPan(value) {
  const v = Number(value);
  return Number.isFinite(v) ? clamp(v, -1, 1) : 0;
}

export function clampRate(value) {
  const v = Number(value);
  return Number.isFinite(v) ? clamp(v, 0.25, 4) : 1;
}

/** Accepts 'day'/'night', or a 0..1 / 0..24 clock value. */
export function isNightPhase(dayPhase) {
  if (typeof dayPhase === 'number' && Number.isFinite(dayPhase)) {
    const phase = dayPhase > 1 ? dayPhase / 24 : dayPhase;
    return phase < 0.25 || phase >= 0.75;
  }
  const phase = String(dayPhase ?? 'day').toLowerCase();
  return phase === 'night' || phase === 'dusk' || phase === 'midnight';
}

function normalizeBiome(biome) {
  const key = String(biome ?? '').toLowerCase();
  return key === 'pain' ? 'plains' : key;
}

const BIOME_AMBIENCE = {
  default: { day: ['wind', 'birds'], night: ['wind', 'crickets'] },
  plains: { day: ['wind', 'birds'], night: ['wind', 'crickets'] },
  forest: { day: ['wind', 'birds'], night: ['wind', 'crickets'] },
  taiga: { day: ['wind', 'birds'], night: ['wind', 'crickets'] },
  savanna: { day: ['wind', 'birds'], night: ['wind', 'crickets'] },
  badlands: { day: ['wind'], night: ['wind', 'drone'] },
  desert: { day: ['wind'], night: ['wind', 'crickets'] },
  swamp: { day: ['wind', 'water', 'frogs', 'birds'], night: ['wind', 'water', 'frogs', 'crickets'] },
  jungle: { day: ['wind', 'birds', 'frogs'], night: ['wind', 'frogs', 'crickets'] },
  rainforest: { day: ['wind', 'water', 'birds', 'frogs'], night: ['wind', 'water', 'frogs', 'crickets'] },
  ocean: { day: ['wind', 'water'], night: ['wind', 'water', 'drone'] },
  beach: { day: ['wind', 'water', 'birds'], night: ['wind', 'water', 'crickets'] },
  snow: { day: ['wind', 'chimes'], night: ['wind', 'chimes', 'drone'] },
  tundra: { day: ['wind', 'chimes'], night: ['wind', 'drone'] },
  mountains: { day: ['wind', 'chimes'], night: ['wind', 'drone'] },
};

/** Which procedural ambient layers should be audible for a biome and time of day. */
export function chooseAmbientLayers({ biome = 'plains', dayPhase = 'day' } = {}) {
  const set = BIOME_AMBIENCE[normalizeBiome(biome)] || BIOME_AMBIENCE.default;
  return [...set[isNightPhase(dayPhase) ? 'night' : 'day']];
}

const MUSIC_ROOTS = {
  plains: 196, forest: 174.61, taiga: 174.61, swamp: 146.83,
  jungle: 164.81, rainforest: 164.81, ocean: 164.81, beach: 220,
  desert: 220, badlands: 220, savanna: 220, snow: 261.63,
  tundra: 261.63, mountains: 233.08,
};

const MUSIC_SCALES = {
  default: [0, 2, 4, 7, 9],
  plains: [0, 2, 4, 7, 9],
  forest: [0, 3, 5, 7, 10],
  taiga: [0, 3, 5, 7, 10],
  swamp: [0, 3, 5, 6, 10],
  jungle: [0, 2, 5, 7, 9],
  rainforest: [0, 2, 5, 7, 10],
  ocean: [0, 4, 7, 9, 11],
  beach: [0, 2, 4, 7, 9],
  desert: [0, 2, 5, 7, 10],
  badlands: [0, 3, 5, 7, 10],
  savanna: [0, 2, 4, 7, 9],
  snow: [0, 2, 4, 7, 11],
  tundra: [0, 3, 5, 7, 10],
  mountains: [0, 2, 5, 7, 9],
};

const MUSIC_PATTERNS = [
  [0, 2, 4, 2, 3, 4, 2, 1],
  [0, 1, 2, 4, 3, 2, 1, 0],
  [0, 4, 3, 2, 4, 2, 1, 0],
  [0, 2, 3, 4, 2, 3, 1, 0],
];

function patternIndex(seed = 0) {
  const n = Math.abs(Math.floor(Number(seed) || 0));
  return n % MUSIC_PATTERNS.length;
}

function noteHz(root, semitones) {
  return root * (2 ** (semitones / 12));
}

/** Root note, level and waveform for the procedural music. */
export function chooseMusicSettings({ biome = 'plains', dayPhase = 'day', seed = 0 } = {}) {
  const night = isNightPhase(dayPhase);
  const biomeKey = normalizeBiome(biome);
  const root = MUSIC_ROOTS[biomeKey] || 196;
  const scale = MUSIC_SCALES[biomeKey] || MUSIC_SCALES.default;
  const pattern = MUSIC_PATTERNS[patternIndex(seed + (night ? 7 : 0) + root)];
  return {
    root: night ? root / 2 : root,
    gain: night ? 0.11 : 0.16,
    wave: night ? 'triangle' : 'sine',
    bassWave: night ? 'sine' : 'triangle',
    tempo: night ? 72 : 96,
    scale,
    pattern,
  };
}

export function musicStepAt(settings, stepIndex = 0) {
  const safe = settings && typeof settings === 'object' ? settings : chooseMusicSettings();
  const scale = Array.isArray(safe.scale) && safe.scale.length ? safe.scale : MUSIC_SCALES.default;
  const pattern = Array.isArray(safe.pattern) && safe.pattern.length ? safe.pattern : MUSIC_PATTERNS[0];
  const idx = Math.abs(Math.floor(Number(stepIndex) || 0));
  const degree = pattern[idx % pattern.length] % scale.length;
  const octave = Math.floor(idx / pattern.length) % 2;
  const semitone = scale[degree] + octave * 12;
  const bassDegree = pattern[Math.floor(idx / 2) % pattern.length] % Math.min(3, scale.length);
  const bassSemitone = scale[bassDegree] - 12;
  return {
    melodyHz: noteHz(safe.root || 196, semitone),
    bassHz: noteHz(safe.root || 196, bassSemitone),
    accent: idx % 4 === 0,
    beat: idx % 2 === 0,
  };
}

/** Caps copies per sound and a minimum gap between starts; steals the oldest when full. */
export class VoiceLimiter {
  constructor(limits = VOICE_LIMITS, globalMax = 24) {
    this.limits = limits;
    this.globalMax = globalMax;
    this.voices = [];
  }

  request(name, now, dur) {
    this.voices = this.voices.filter((voice) => voice.end > now);
    const limit = this.limits[name] || this.limits.default || { max: 4, gap: 0.03 };
    const same = this.voices.filter((voice) => voice.name === name);
    if (same.length && now - same[same.length - 1].start < limit.gap) {
      return { ok: false, reason: 'too soon' };
    }
    let steal = null;
    if (same.length >= limit.max) steal = same[0];
    else if (this.voices.length >= this.globalMax) steal = this.voices[0];
    if (steal) this.voices.splice(this.voices.indexOf(steal), 1);
    const voice = { name, start: now, end: now + dur };
    this.voices.push(voice);
    return { ok: true, steal, voice };
  }
}
