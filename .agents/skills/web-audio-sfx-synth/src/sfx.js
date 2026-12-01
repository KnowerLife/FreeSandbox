// Web Audio SFX synth: game sounds from code, no audio files. gameskill.dev original, MIT.
// The top half is pure data and math (tested in Node); playRecipe/createSfx need a (Offline)AudioContext.

/** Sound recipes. Times in seconds, frequencies in Hz, gain 0..1 before the master bus. */
export const RECIPES = {
  shoot:     { layers: [{ src: 'square', freq: [880, 220], dur: 0.12, attack: 0.002, gain: 0.35, filter: { type: 'lowpass', freq: [5000, 900] } },
                        { src: 'noise', dur: 0.06, attack: 0.001, gain: 0.25, filter: { type: 'highpass', freq: [2000, 2000] } }] },
  laser:     { layers: [{ src: 'sawtooth', freq: [1600, 300], dur: 0.22, attack: 0.003, gain: 0.25, filter: { type: 'lowpass', freq: [6000, 1200] }, vibrato: { rate: 40, depth: 30 } }] },
  explosion: { layers: [{ src: 'noise', dur: 0.9, attack: 0.004, gain: 0.7, filter: { type: 'lowpass', freq: [3200, 120], q: 0.7 } },
                        { src: 'sine', freq: [120, 38], dur: 0.6, attack: 0.002, gain: 0.6 }] },
  hit:       { layers: [{ src: 'noise', dur: 0.08, attack: 0.001, gain: 0.45, filter: { type: 'bandpass', freq: [1800, 700], q: 1.2 } },
                        { src: 'triangle', freq: [300, 90], dur: 0.1, attack: 0.001, gain: 0.4 }] },
  jump:      { layers: [{ src: 'square', freq: [260, 620], dur: 0.16, attack: 0.004, gain: 0.25, filter: { type: 'lowpass', freq: [3000, 3000] } }] },
  pickup:    { layers: [{ src: 'triangle', notes: [0, 4, 7, 12], base: 660, step: 0.05, dur: 0.24, attack: 0.002, gain: 0.35 }] },
  coin:      { layers: [{ src: 'square', notes: [0, 5], base: 988, step: 0.07, dur: 0.22, attack: 0.001, gain: 0.22, filter: { type: 'lowpass', freq: [7000, 7000] } }] },
  powerup:   { layers: [{ src: 'sawtooth', notes: [0, 3, 7, 10, 12, 15, 19, 24], base: 330, step: 0.045, dur: 0.42, attack: 0.003, gain: 0.2, filter: { type: 'lowpass', freq: [1500, 6000] } }] },
  uiClick:   { layers: [{ src: 'sine', freq: [1800, 1200], dur: 0.035, attack: 0.001, gain: 0.3 }] },
  uiConfirm: { layers: [{ src: 'sine', notes: [0, 7], base: 880, step: 0.06, dur: 0.16, attack: 0.002, gain: 0.3 }] },
  footstep:  { layers: [{ src: 'noise', dur: 0.07, attack: 0.002, gain: 0.3, filter: { type: 'lowpass', freq: [900, 300], q: 0.8 } }] },
  thunder:   { layers: [{ src: 'noise', dur: 2.2, attack: 0.02, gain: 0.7, filter: { type: 'lowpass', freq: [900, 60], q: 0.5 } },
                        { src: 'noise', dur: 0.25, attack: 0.001, gain: 0.35, filter: { type: 'highpass', freq: [2500, 1200] } }] },
};

/** Per-sound limits: max overlapping copies and minimum gap between starts (s). */
export const LIMITS = { default: { max: 4, gap: 0.03 }, footstep: { max: 2, gap: 0.12 }, explosion: { max: 3, gap: 0.05 }, thunder: { max: 1, gap: 1.5 }, shoot: { max: 6, gap: 0.04 } };

const SOURCES = new Set(['sine', 'square', 'sawtooth', 'triangle', 'noise']);

export function validateRecipe(name, r) {
  const errors = [];
  if (!r || !Array.isArray(r.layers) || r.layers.length === 0) return [`${name}: needs layers`];
  r.layers.forEach((l, i) => {
    const at = `${name}.layers[${i}]`;
    if (!SOURCES.has(l.src)) errors.push(`${at}: unknown src ${l.src}`);
    if (!(l.dur > 0 && l.dur <= 5)) errors.push(`${at}: dur must be in (0, 5] s`);
    if (!(l.attack > 0 && l.attack < l.dur)) errors.push(`${at}: attack must be > 0 and shorter than dur`);
    if (!(l.gain > 0 && l.gain <= 1)) errors.push(`${at}: gain must be in (0, 1]`);
    if (l.src !== 'noise' && !l.freq && !l.notes) errors.push(`${at}: oscillator needs freq or notes`);
    if (l.notes && !(l.base > 0 && l.step > 0)) errors.push(`${at}: notes need base and step`);
    if (l.notes && l.notes.length * l.step > l.dur) errors.push(`${at}: notes run past dur`);
    for (const f of [...(l.freq || []), ...(l.filter?.freq || [])]) if (!(f >= 20 && f <= 20000)) errors.push(`${at}: frequency ${f} outside 20..20000 Hz`);
  });
  const sum = r.layers.reduce((s, l) => s + l.gain, 0);
  if (sum > 1.4) errors.push(`${name}: layer gains add up to ${sum.toFixed(2)} (> 1.4 clips easily)`);
  return errors;
}

/** Attack then exponential-feeling decay to silence at dur. Returns 0..1. */
export function envelopeAt(t, layer) {
  if (t <= 0 || t >= layer.dur) return 0;
  if (t < layer.attack) return t / layer.attack;
  const k = (t - layer.attack) / (layer.dur - layer.attack);
  return (1 - k) ** 3;
}

export const semitone = (f, n) => f * 2 ** (n / 12);
export const dbToGain = (db) => 10 ** (db / 20);

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Small random pitch and level changes so the 10th gunshot does not sound like a machine. */
export function vary(recipe, rand, { cents = 60, db = 1.5 } = {}) {
  const p = 2 ** (((rand() * 2 - 1) * cents) / 1200), g = dbToGain((rand() * 2 - 1) * db);
  return { layers: recipe.layers.map((l) => ({ ...l,
    gain: Math.min(1, l.gain * g),
    freq: l.freq && l.freq.map((f) => f * p),
    base: l.base && l.base * p,
  })) };
}

/** Stereo pan for a world x relative to the listener; ±1 at half a screen away. */
export function panFor(x, listenerX, halfWidth) { return Math.max(-1, Math.min(1, (x - listenerX) / halfWidth)); }

/** Inverse-distance gain: 1 inside ref, falls with rolloff, 0 beyond max. */
export function distanceGain(d, ref = 1, max = 30, rolloff = 1) {
  if (d >= max) return 0;
  if (d <= ref) return 1;
  return ref / (ref + rolloff * (d - ref));
}

/** Caps copies per sound and a minimum gap between starts; steals the oldest copy when full. */
export class VoiceLimiter {
  constructor(limits = LIMITS, globalMax = 24) { this.limits = limits; this.globalMax = globalMax; this.voices = []; }
  /** Returns { ok, steal } where steal is the voice to stop, or ok=false to skip this sound. */
  request(name, now, dur) {
    const lim = this.limits[name] || this.limits.default;
    this.voices = this.voices.filter((v) => v.end > now);
    const same = this.voices.filter((v) => v.name === name);
    if (same.length && now - same[same.length - 1].start < lim.gap) return { ok: false, reason: 'too soon' };
    let steal = null;
    if (same.length >= lim.max) steal = same[0];
    else if (this.voices.length >= this.globalMax) steal = this.voices[0];
    if (steal) this.voices.splice(this.voices.indexOf(steal), 1);
    const voice = { name, start: now, end: now + dur };
    this.voices.push(voice);
    return { ok: true, steal, voice };
  }
}

export const recipeDuration = (r) => Math.max(...r.layers.map((l) => l.dur));

// ---------- Web Audio part (browser, or OfflineAudioContext in tests) ----------

const noiseCache = new WeakMap();
function noiseBuffer(ctx) {
  if (!noiseCache.has(ctx)) {
    const len = ctx.sampleRate * 2, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0), r = rng(7);
    for (let i = 0; i < len; i++) d[i] = r() * 2 - 1;
    noiseCache.set(ctx, b);
  }
  return noiseCache.get(ctx);
}

/** Schedules one recipe at `when` into `destination`. Returns a stop() function. */
export function playRecipe(ctx, recipe, { when = ctx.currentTime, destination = ctx.destination, pan = 0, gain = 1 } = {}) {
  const out = ctx.createGain(); out.gain.value = gain;
  const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  if (panner) { panner.pan.value = pan; out.connect(panner); panner.connect(destination); } else out.connect(destination);
  const nodes = [];
  for (const l of recipe.layers) {
    const env = ctx.createGain(), end = when + l.dur;
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(l.gain, when + l.attack);
    env.gain.exponentialRampToValueAtTime(0.0001, end);
    let head = env;
    if (l.filter) {
      const f = ctx.createBiquadFilter(); f.type = l.filter.type; f.Q.value = l.filter.q ?? 1;
      f.frequency.setValueAtTime(l.filter.freq[0], when); f.frequency.exponentialRampToValueAtTime(l.filter.freq[1], end);
      f.connect(env); head = f;
    }
    env.connect(out);
    let src;
    if (l.src === 'noise') { src = ctx.createBufferSource(); src.buffer = noiseBuffer(ctx); src.loop = true; }
    else {
      src = ctx.createOscillator(); src.type = l.src;
      if (l.notes) l.notes.forEach((n, i) => src.frequency.setValueAtTime(semitone(l.base, n), when + i * l.step));
      else { src.frequency.setValueAtTime(l.freq[0], when); src.frequency.exponentialRampToValueAtTime(l.freq[1], end); }
      if (l.vibrato) { const lfo = ctx.createOscillator(), d = ctx.createGain(); lfo.frequency.value = l.vibrato.rate; d.gain.value = l.vibrato.depth; lfo.connect(d); d.connect(src.frequency); lfo.start(when); lfo.stop(end); nodes.push(lfo); }
    }
    src.connect(head); src.start(when); src.stop(end + 0.02); nodes.push(src);
  }
  const last = nodes[nodes.length - 1];
  last.onended = () => { out.disconnect(); };
  return () => { const t = ctx.currentTime; out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(0, t, 0.01); };
}

/**
 * The game-facing API: one master bus (compressor + volume), lazy unlock on the first user
 * gesture, variation, limits, pan and distance. `play('shoot', { x, listenerX, halfWidth, distance })`.
 */
export function createSfx({ recipes = RECIPES, limits = LIMITS, seed = 1 } = {}) {
  let ctx = null, master = null, muted = false;
  const limiter = new VoiceLimiter(limits), rand = rng(seed), stops = new Map();
  const api = {
    get state() { return ctx ? ctx.state : 'off'; },
    /** Call from a pointerdown / keydown handler (autoplay policy). Safe to call many times. */
    unlock() {
      if (!ctx) {
        ctx = new AudioContext();
        const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 4;
        master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(comp); comp.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    },
    mute(on = !muted) { muted = on; if (master) master.gain.setTargetAtTime(on ? 0 : 0.8, ctx.currentTime, 0.02); return muted; },
    play(name, o = {}) {
      if (!ctx || ctx.state !== 'running') return { ok: false, reason: 'locked' };
      const recipe = recipes[name]; if (!recipe) throw new Error(`unknown sound ${name}`);
      const r = limiter.request(name, ctx.currentTime, recipeDuration(recipe));
      if (!r.ok) return r;
      if (r.steal) stops.get(r.steal)?.();
      const pan = o.x === undefined ? 0 : panFor(o.x, o.listenerX ?? 0, o.halfWidth ?? 1);
      const gain = o.distance === undefined ? 1 : distanceGain(o.distance, o.ref, o.max);
      if (gain <= 0) return { ok: false, reason: 'out of range' };
      stops.set(r.voice, playRecipe(ctx, vary(recipe, rand), { destination: master, pan, gain }));
      return { ok: true, pan, gain };
    },
    voices: () => limiter.voices.length,
  };
  return api;
}
