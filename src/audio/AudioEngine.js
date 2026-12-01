// Browser WebAudio implementation. Importing this module is safe in Node: the
// AudioContext constructor is only touched when unlock() is called.
// Every sound is synthesised from oscillators + a seeded noise buffer; no files.

import {
  SFX_RECIPES,
  VOICE_LIMITS,
  AMBIENT_LAYER_IDS,
  VoiceLimiter,
  seededNoise,
  pitchVariation,
  clampVolume,
  clampPan,
  clampRate,
  recipeDuration,
  chooseAmbientLayers,
  chooseMusicSettings,
  musicStepAt,
} from './sfx.js';

export const BUS_NAMES = Object.freeze(['master', 'music', 'sfx', 'ambient']);

const NOISE_SEED = 0xc0ffee;
const GLOBAL_VOICE_CAP = 24;
const noiseCache = new WeakMap();

const AMBIENT_CONFIG = {
  wind: { noise: true, filter: 'lowpass', freq: 380, q: 0.5 },
  birds: { wave: 'sine', freq: 1700, lfoRate: 5.5, lfoDepth: 450 },
  crickets: { wave: 'triangle', freq: 3200, lfoRate: 11, lfoDepth: 800 },
  water: { noise: true, filter: 'bandpass', freq: 650, q: 0.8 },
  frogs: { wave: 'sawtooth', freq: 120, lfoRate: 3.2, lfoDepth: 25 },
  chimes: { wave: 'sine', freq: 1150, lfoRate: 0.6, lfoDepth: 90 },
  drone: { noise: true, filter: 'lowpass', freq: 120, q: 0.4 },
};

const AMBIENT_LEVELS = {
  wind: 0.42, birds: 0.18, crickets: 0.15, water: 0.30,
  frogs: 0.16, chimes: 0.12, drone: 0.08,
};

function noiseBuffer(ctx) {
  if (!noiseCache.has(ctx)) {
    const sampleRate = ctx.sampleRate || 44100;
    const length = Math.max(1, Math.floor(sampleRate));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = seededNoise(NOISE_SEED, i);
    noiseCache.set(ctx, buffer);
  }
  return noiseCache.get(ctx);
}

function now(ctx) {
  return ctx && Number.isFinite(ctx.currentTime) ? ctx.currentTime : 0;
}

function smooth(param, value, ctx, timeConstant = 0.02) {
  if (!param) return;
  const t = now(ctx);
  if (typeof param.cancelScheduledValues === 'function') param.cancelScheduledValues(t);
  if (typeof param.setTargetAtTime === 'function') param.setTargetAtTime(value, t, timeConstant);
  else param.value = value;
}

function stopSource(source, when) {
  if (!source || typeof source.stop !== 'function') return;
  try {
    source.stop(when);
  } catch {
    // A source that already ended cannot be stopped again; ignore it.
  }
}

/**
 * @param {{ context?: object }} options Inject a (Offline)AudioContext in tests;
 * in the browser one is created lazily by unlock() on the first user gesture.
 */
export function createAudioEngine({ context = null } = {}) {
  let ctx = context || null;
  const ownsContext = !context;
  let compressor = null;
  let destroyed = false;
  let muted = false;
  let sequence = 0;
  let ambience = null;

  const volumes = { master: 0.9, music: 0.5, sfx: 0.8, ambient: 0.45 };
  const buses = { master: null, music: null, sfx: null, ambient: null };
  const limiter = new VoiceLimiter(VOICE_LIMITS, GLOBAL_VOICE_CAP);
  const activeVoices = new Map();

  function ensureContext() {
    if (ctx) return ctx;
    if (destroyed) return null;
    const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    return ctx;
  }

  function buildGraph() {
    compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 20;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.25;
    compressor.connect(ctx.destination);

    const master = ctx.createGain();
    master.gain.value = muted ? 0 : volumes.master;
    master.connect(compressor);
    buses.master = master;
    for (const bus of ['music', 'sfx', 'ambient']) {
      const gain = ctx.createGain();
      gain.gain.value = volumes[bus];
      gain.connect(master);
      buses[bus] = gain;
    }
  }

  function applyMaster() {
    if (buses.master) smooth(buses.master.gain, muted ? 0 : volumes.master, ctx);
  }

  function stopVoice(voice, fast = false) {
    if (!voice) return;
    smooth(voice.gain && voice.gain.gain, 0, ctx, fast ? 0.008 : 0.02);
    const until = now(ctx) + 0.03;
    for (const source of voice.sources || []) stopSource(source, until);
  }

  function scheduleLayer(layer, destination, at, rate, seed) {
    const env = ctx.createGain();
    const peak = Math.max(0.0001, layer.gain);
    const sustain = Math.max(0.0001, peak * layer.sustain);
    // Mirrors envelopeAt(): attack, decay to sustain, plateau, release. Linear
    // ramps avoid the exponentialRampToValueAtTime(0) exception.
    env.gain.setValueAtTime(0.0001, at);
    env.gain.linearRampToValueAtTime(peak, at + layer.attack);
    env.gain.linearRampToValueAtTime(sustain, at + layer.attack + layer.decay);
    env.gain.setValueAtTime(sustain, at + layer.dur - layer.release);
    env.gain.linearRampToValueAtTime(0.0001, at + layer.dur);
    env.connect(destination);

    let head = env;
    if (layer.filter) {
      const filter = ctx.createBiquadFilter();
      filter.type = layer.filter.type;
      filter.Q.value = layer.filter.q ?? 1;
      filter.frequency.setValueAtTime(layer.filter.freq[0], at);
      filter.frequency.linearRampToValueAtTime(layer.filter.freq[1], at + layer.dur);
      filter.connect(env);
      head = filter;
    }

    const shift = pitchVariation(seed, { cents: 55 }) * rate;
    let source;
    if (layer.src === 'noise') {
      source = ctx.createBufferSource();
      source.buffer = noiseBuffer(ctx);
      source.loop = true;
      source.playbackRate.value = shift;
    } else {
      source = ctx.createOscillator();
      source.type = layer.src;
      if (layer.notes) {
        layer.notes.forEach((semitones, i) => {
          source.frequency.setValueAtTime(
            layer.base * 2 ** (semitones / 12) * shift,
            at + i * layer.step,
          );
        });
      } else {
        source.frequency.setValueAtTime(layer.freq[0] * shift, at);
        source.frequency.linearRampToValueAtTime(layer.freq[1] * shift, at + layer.dur);
      }
      if (layer.vibrato) {
        const lfo = ctx.createOscillator();
        const depth = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.value = layer.vibrato.rate;
        depth.gain.value = layer.vibrato.depth;
        lfo.connect(depth);
        depth.connect(source.frequency);
        lfo.start(at);
        lfo.stop(at + layer.dur + 0.02);
      }
    }
    source.connect(head);
    source.start(at);
    source.stop(at + layer.dur + 0.02);
    return source;
  }

  function makeAmbientSources(id, destination, at) {
    const config = AMBIENT_CONFIG[id];
    const sources = [];
    if (config.noise) {
      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer(ctx);
      source.loop = true;
      source.playbackRate.value = 1;
      const filter = ctx.createBiquadFilter();
      filter.type = config.filter;
      filter.frequency.value = config.freq;
      filter.Q.value = config.q ?? 0.7;
      source.connect(filter);
      filter.connect(destination);
      source.start(at);
      sources.push(source);
    } else {
      const osc = ctx.createOscillator();
      osc.type = config.wave;
      osc.frequency.value = config.freq;
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = config.lfoRate;
      const depth = ctx.createGain();
      depth.gain.value = config.lfoDepth;
      lfo.connect(depth);
      depth.connect(osc.frequency);
      osc.connect(destination);
      osc.start(at);
      lfo.start(at);
      sources.push(osc, lfo);
    }
    return sources;
  }

  const api = {
    buses,

    /** Call from pointerdown / keydown (autoplay policy). Safe to repeat. */
    unlock() {
      if (destroyed) return { ok: false, reason: 'destroyed' };
      const c = ensureContext();
      if (!c) return { ok: false, reason: 'unsupported' };
      if (!compressor) buildGraph();
      if (c.state === 'suspended' && typeof c.resume === 'function') {
        try {
          const pending = c.resume();
          if (pending && typeof pending.catch === 'function') pending.catch(() => {});
        } catch {
          // A rejected resume just means the next gesture can try again.
        }
      }
      return { ok: true, state: c.state };
    },

    play(name, options = {}) {
      if (destroyed) return { ok: false, reason: 'destroyed' };
      if (!ctx || !compressor || (ctx.state && ctx.state !== 'running')) {
        return { ok: false, reason: 'locked' };
      }
      const recipe = SFX_RECIPES[name];
      if (!recipe) return { ok: false, reason: 'unknown' };

      const volume = clampVolume(options.volume ?? 1);
      const pan = clampPan(options.pan ?? 0);
      const rate = clampRate(options.rate ?? 1);
      const seed = Number.isFinite(options.seed) ? options.seed : (sequence += 1);
      const at = now(ctx);
      const request = limiter.request(name, at, recipeDuration(recipe));
      if (!request.ok) return request;
      if (request.steal) {
        stopVoice(activeVoices.get(request.steal), true);
        activeVoices.delete(request.steal);
      }

      const voiceGain = ctx.createGain();
      voiceGain.gain.value = volume;
      let tail = voiceGain;
      if (typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.value = pan;
        voiceGain.connect(panner);
        panner.connect(buses.sfx);
        tail = panner;
      } else {
        voiceGain.connect(buses.sfx);
      }

      const sources = recipe.layers.map((layer) => scheduleLayer(layer, voiceGain, at, rate, seed));
      const voice = { gain: voiceGain, sources };
      activeVoices.set(request.voice, voice);
      const last = sources[sources.length - 1];
      if (last) {
        last.onended = () => {
          activeVoices.delete(request.voice);
          voiceGain.disconnect();
          tail.disconnect();
        };
      }
      return { ok: true, name, voice: request.voice, volume, pan, rate };
    },

    setVolume(bus, value) {
      const v = clampVolume(value);
      if (!Object.hasOwn(volumes, bus)) return 0;
      volumes[bus] = v;
      if (bus === 'master') applyMaster();
      else if (buses[bus]) smooth(buses[bus].gain, v, ctx);
      return v;
    },

    getVolume(bus) {
      return Object.hasOwn(volumes, bus) ? volumes[bus] : 0;
    },

    setMuted(value) {
      muted = Boolean(value);
      applyMaster();
      return muted;
    },

    isMuted() {
      return muted;
    },

    /** Start the looping procedural ambience + music. Idempotent. */
    startAmbient(options = {}) {
      if (destroyed) return { ok: false, reason: 'destroyed' };
      if (!ctx || !compressor) {
        const unlocked = api.unlock();
        if (!unlocked.ok) return unlocked;
      }
      if (ambience) {
        api.update(0, options);
        return { ok: true, alreadyRunning: true };
      }

      const at = now(ctx);
      const layers = new Map();
      for (const id of AMBIENT_LAYER_IDS) {
        const gain = ctx.createGain();
        gain.gain.value = 0;
        gain.connect(buses.ambient);
        layers.set(id, {
          gain,
          sources: makeAmbientSources(id, gain, at),
          current: 0,
          target: 0,
        });
      }

      const musicGain = ctx.createGain();
      musicGain.gain.value = 0;
      musicGain.connect(buses.music);

      const melodyFilter = ctx.createBiquadFilter();
      melodyFilter.type = 'lowpass';
      melodyFilter.frequency.value = 2400;
      melodyFilter.Q.value = 0.7;
      melodyFilter.connect(musicGain);

      const melodyGain = ctx.createGain();
      melodyGain.gain.value = 0.001;
      melodyGain.connect(melodyFilter);

      const melody = ctx.createOscillator();
      melody.type = 'sine';
      melody.frequency.value = 220;
      melody.connect(melodyGain);
      melody.start(at);

      const bassFilter = ctx.createBiquadFilter();
      bassFilter.type = 'lowpass';
      bassFilter.frequency.value = 420;
      bassFilter.Q.value = 0.4;
      bassFilter.connect(musicGain);

      const bassGain = ctx.createGain();
      bassGain.gain.value = 0.55;
      bassGain.connect(bassFilter);

      const bass = ctx.createOscillator();
      bass.type = 'triangle';
      bass.frequency.value = 110;
      bass.connect(bassGain);
      bass.start(at);

      ambience = {
        layers,
        musicGain,
        melody,
        melodyGain,
        melodyFilter,
        bass,
        bassFilter,
        bassGain,
        musicCurrent: 0,
        musicTarget: 0,
        settings: null,
        stepTimer: 0,
        stepIndex: 0,
        nextStepAt: at,
      };
      api.update(0, options);
      return { ok: true };
    },

    stopAmbient() {
      if (!ambience) return false;
      const until = now(ctx) + 0.08;
      for (const layer of ambience.layers.values()) {
        smooth(layer.gain.gain, 0, ctx, 0.03);
        for (const source of layer.sources) stopSource(source, until);
        layer.gain.disconnect();
      }
      smooth(ambience.musicGain.gain, 0, ctx, 0.03);
      stopSource(ambience.melody, until);
      stopSource(ambience.bass, until);
      ambience.melodyGain.disconnect();
      ambience.melodyFilter.disconnect();
      ambience.bassFilter.disconnect();
      ambience.bassGain.disconnect();
      ambience.musicGain.disconnect();
      ambience = null;
      return true;
    },

    /** Smoothly approach the ambient targets and step the procedural melody. */
    update(dt, options = {}) {
      if (!ambience || destroyed) return;
      const delta = Number.isFinite(dt) ? Math.max(0, dt) : 0;
      const alpha = 1 - Math.exp(-delta / 0.8);
      const chosen = new Set(chooseAmbientLayers(options));
      const settings = chooseMusicSettings(options);
      for (const [id, layer] of ambience.layers) {
        layer.target = chosen.has(id) ? 1 : 0;
        layer.current += (layer.target - layer.current) * alpha;
        smooth(layer.gain.gain, layer.current * AMBIENT_LEVELS[id], ctx, 0.05);
      }

      ambience.musicTarget = settings.gain;
      ambience.musicCurrent += (ambience.musicTarget - ambience.musicCurrent) * alpha;
      smooth(ambience.musicGain.gain, ambience.musicCurrent, ctx, 0.08);

      if (ambience.melody.type !== settings.wave) ambience.melody.type = settings.wave;
      if (ambience.bass.type !== settings.bassWave) ambience.bass.type = settings.bassWave;

      const tempo = Math.max(40, Number(settings.tempo) || 96);
      const stepDur = 60 / tempo / 2;
      const t = now(ctx);
      if (!ambience.nextStepAt || ambience.nextStepAt < t - 0.5) ambience.nextStepAt = t;
      let guard = 0;
      while (ambience.nextStepAt <= t + 0.12 && guard++ < 8) {
        const step = musicStepAt(settings, ambience.stepIndex++);
        const at = ambience.nextStepAt;
        ambience.melody.frequency.setValueAtTime(step.melodyHz, at);
        smooth(ambience.bass.frequency, step.bassHz, ctx, 0.03);
        smooth(ambience.melodyFilter.frequency, step.accent ? 3400 : 2300, ctx, 0.05);
        // Note articulation: short attack/decay so it sounds like notes, not a drone.
        try {
          const mg = ambience.melodyGain.gain;
          mg.cancelScheduledValues(at);
          mg.setValueAtTime(0.001, at);
          mg.linearRampToValueAtTime(step.accent ? 0.95 : 0.72, at + 0.03);
          mg.exponentialRampToValueAtTime(0.001, at + stepDur * 0.92);
        } catch {}
        try {
          const bg = ambience.bassGain.gain;
          bg.cancelScheduledValues(at);
          bg.setValueAtTime(0.001, at);
          bg.linearRampToValueAtTime(step.beat ? 0.55 : 0.38, at + 0.02);
          bg.exponentialRampToValueAtTime(0.001, at + stepDur * 0.88);
        } catch {}
        ambience.nextStepAt = at + stepDur;
      }
      ambience.settings = settings;
    },

    /** Debug/introspection aid: current and target crossfade levels per layer. */
    getAmbientState() {
      if (!ambience) return { current: {}, target: {}, active: [], musicGain: 0, music: null };
      const current = {};
      const target = {};
      const active = [];
      for (const [id, layer] of ambience.layers) {
        current[id] = layer.current;
        target[id] = layer.target;
        if (layer.target > 0) active.push(id);
      }
      return {
        current,
        target,
        active,
        musicGain: ambience.musicCurrent,
        music: ambience.settings ? {
          root: ambience.settings.root,
          tempo: ambience.settings.tempo,
          step: ambience.stepIndex,
        } : null,
      };
    },

    destroy() {
      if (destroyed) return;
      api.stopAmbient();
      for (const voice of activeVoices.values()) stopVoice(voice, true);
      activeVoices.clear();
      limiter.voices.length = 0;
      for (const bus of BUS_NAMES) {
        if (buses[bus]) buses[bus].disconnect();
        buses[bus] = null;
      }
      if (compressor) compressor.disconnect();
      compressor = null;
      if (ownsContext && ctx && typeof ctx.close === 'function') {
        try {
          const pending = ctx.close();
          if (pending && typeof pending.catch === 'function') pending.catch(() => {});
        } catch {
          // Closing an already-closed context is harmless.
        }
      }
      ctx = null;
      destroyed = true;
    },
  };

  return api;
}
