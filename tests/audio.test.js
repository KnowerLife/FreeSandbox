import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SFX_NAMES,
  SFX_RECIPES,
  AMBIENT_LAYER_IDS,
  envelopeAt,
  seededNoise,
  pitchVariation,
  clamp,
  clampVolume,
  clampPan,
  clampRate,
  validateRecipe,
  recipeDuration,
  isNightPhase,
  chooseAmbientLayers,
  chooseMusicSettings,
  VoiceLimiter,
} from '../src/audio/sfx.js';
import { createAudioEngine, BUS_NAMES } from '../src/audio/AudioEngine.js';

// Minimal WebAudio stand-in: enough surface to prove the engine wires nodes
// without ever needing a browser or a real AudioContext in Node.
function audioParam(initial = 0) {
  return {
    value: initial,
    setValueAtTime(v) { this.value = v; return this; },
    linearRampToValueAtTime(v) { this.value = v; return this; },
    exponentialRampToValueAtTime(v) { this.value = v; return this; },
    setTargetAtTime(v) { this.value = v; return this; },
    cancelScheduledValues() { return this; },
  };
}

function audioNode(extra = {}) {
  return {
    targets: [],
    connect(destination) { this.targets.push(destination); return this; },
    disconnect() { this.targets.length = 0; },
    ...extra,
  };
}

function makeContext(state = 'running') {
  const ctx = {
    state,
    currentTime: 0,
    sampleRate: 8000,
    destination: audioNode(),
    resumeCalls: 0,
    closeCalls: 0,
    created: [],
    async resume() { this.resumeCalls += 1; this.state = 'running'; },
    async close() { this.closeCalls += 1; this.state = 'closed'; },
    createGain() {
      const node = audioNode({ gain: audioParam(1) });
      this.created.push(['gain', node]);
      return node;
    },
    createDynamicsCompressor() {
      return audioNode({
        threshold: audioParam(-12), knee: audioParam(30), ratio: audioParam(4),
        attack: audioParam(0.003), release: audioParam(0.25),
      });
    },
    createStereoPanner() { return audioNode({ pan: audioParam(0) }); },
    createBiquadFilter() {
      return audioNode({ type: 'lowpass', frequency: audioParam(350), Q: audioParam(1) });
    },
    createOscillator() {
      return audioNode({
        type: 'sine', frequency: audioParam(440), detune: audioParam(0),
        start() { this.started = true; }, stop() { this.stopped = true; },
      });
    },
    createBufferSource() {
      return audioNode({
        buffer: null, loop: false, playbackRate: audioParam(1),
        start() { this.started = true; }, stop() { this.stopped = true; },
      });
    },
    createBuffer(channels, length, sampleRate) {
      return {
        numberOfChannels: channels, length, sampleRate,
        getChannelData() { return new Float32Array(length); },
      };
    },
  };
  return ctx;
}

test('test_envelope_at_attack_decay_sustain_release_stays_bounded_and_shaped', () => {
  // Arrange
  const env = { attack: 0.01, decay: 0.02, sustain: 0.4, release: 0.03, dur: 0.1 };
  // Act / Assert
  assert.equal(envelopeAt(-1, env), 0);
  assert.equal(envelopeAt(0, env), 0);
  assert.equal(envelopeAt(env.dur, env), 0);
  assert.equal(envelopeAt(2, env), 0);
  assert.ok(Math.abs(envelopeAt(0.005, env) - 0.5) < 1e-9, 'attack should rise linearly');
  assert.ok(Math.abs(envelopeAt(0.01, env) - 1) < 1e-9, 'attack peak should be 1');
  const decayValue = envelopeAt(0.02, env);
  assert.ok(decayValue > env.sustain && decayValue < 1, 'decay should fall towards sustain');
  assert.ok(Math.abs(envelopeAt(0.05, env) - env.sustain) < 1e-9, 'sustain plateau');
  const releaseValue = envelopeAt(0.085, env);
  assert.ok(releaseValue > 0 && releaseValue < env.sustain, 'release should fall to zero');
  for (let t = 0; t <= env.dur; t += 0.005) {
    const v = envelopeAt(t, env);
    assert.ok(Number.isFinite(v) && v >= 0 && v <= 1, `envelope out of range at ${t}: ${v}`);
  }
});

test('test_envelope_at_percussive_sustain_zero_never_produces_nan', () => {
  // Arrange
  const env = { attack: 0.001, decay: 0.01, sustain: 0, release: 0.02, dur: 0.05 };
  // Act
  const values = [0, 0.001, 0.005, 0.02, 0.03, 0.04, 0.05].map((t) => envelopeAt(t, env));
  // Assert
  assert.ok(values.every((v) => Number.isFinite(v) && v >= 0 && v <= 1));
  assert.equal(envelopeAt(0.03, env), 0, 'release starts at the sustain-zero plateau');
});

test('test_seeded_noise_is_deterministic_bounded_and_seed_sensitive', () => {
  // Arrange
  const length = 64;
  // Act
  const first = Array.from({ length }, (_, i) => seededNoise(1234, i));
  const repeat = Array.from({ length }, (_, i) => seededNoise(1234, i));
  const other = Array.from({ length }, (_, i) => seededNoise(9876, i));
  // Assert
  assert.deepEqual(repeat, first);
  assert.notDeepEqual(other, first);
  assert.ok(first.every((v) => Number.isFinite(v) && v >= -1 && v <= 1));
  assert.ok(first.some((v) => v < -0.5) && first.some((v) => v > 0.5), 'noise should span the range');
});

test('test_pitch_variation_is_deterministic_bounded_and_seed_sensitive', () => {
  // Arrange
  const cents = 60;
  const min = 2 ** (-cents / 1200);
  const max = 2 ** (cents / 1200);
  // Act
  const first = pitchVariation(42, { cents });
  const repeat = pitchVariation(42, { cents });
  const other = pitchVariation(43, { cents });
  // Assert
  assert.equal(repeat, first);
  assert.notEqual(other, first);
  assert.ok(first >= min && first <= max);
  assert.equal(pitchVariation(42, { cents: 0 }), 1);
  for (let seed = 0; seed < 50; seed += 1) {
    const r = pitchVariation(seed, { cents: 30 });
    assert.ok(r >= 2 ** (-30 / 1200) && r <= 2 ** (30 / 1200));
  }
});

test('test_sfx_recipes_cover_required_names_and_validate', () => {
  // Arrange
  const required = ['step', 'jump', 'break', 'place', 'pickup', 'craft', 'uiClick', 'uiConfirm', 'mobStep', 'slimeHop', 'splash', 'caveDrip', 'caveRumble', 'crystalChime'];
  // Act
  const names = [...SFX_NAMES].sort();
  // Assert
  assert.deepEqual(names, required.slice().sort());
  for (const name of SFX_NAMES) {
    const recipe = SFX_RECIPES[name];
    assert.ok(recipe, `${name} has no recipe`);
    assert.deepEqual(validateRecipe(name, recipe), [], `${name}: ${validateRecipe(name, recipe).join('; ')}`);
    assert.ok(recipeDuration(recipe) > 0, `${name} has no duration`);
  }
});

test('test_validate_recipe_rejects_bad_envelope_frequency_and_gain', () => {
  // Arrange
  const badEnvelope = { layers: [{ src: 'sine', freq: [440, 220], dur: 0.1, attack: 0, decay: 0.02, sustain: 1, release: 0.01, gain: 0.4 }] };
  const badFrequency = { layers: [{ src: 'sine', freq: [4, 220], dur: 0.1, attack: 0.002, decay: 0.02, sustain: 0.4, release: 0.02, gain: 0.4 }] };
  const badGain = { layers: [{ src: 'noise', dur: 0.1, attack: 0.002, decay: 0.02, sustain: 0, release: 0.02, gain: 2 }] };
  // Act / Assert
  assert.ok(validateRecipe('badEnvelope', badEnvelope).some((e) => e.includes('attack')));
  assert.ok(validateRecipe('badFrequency', badFrequency).some((e) => e.includes('frequency')));
  assert.ok(validateRecipe('badGain', badGain).some((e) => e.includes('gain')));
});

test('test_clamp_helpers_bound_volume_pan_and_rate', () => {
  // Act / Assert
  assert.equal(clamp(5, 0, 3), 3);
  assert.equal(clamp(-2, 0, 3), 0);
  assert.equal(clampVolume(-0.2), 0);
  assert.equal(clampVolume(1.7), 1);
  assert.equal(clampVolume(0.37), 0.37);
  assert.equal(clampVolume(Number.NaN), 0);
  assert.equal(clampPan(-4), -1);
  assert.equal(clampPan(4), 1);
  assert.equal(clampPan(0.25), 0.25);
  assert.equal(clampPan(Number.NaN), 0);
  assert.equal(clampRate(0), 0.25);
  assert.equal(clampRate(8), 4);
  assert.equal(clampRate(1.5), 1.5);
  assert.equal(clampRate(Number.NaN), 1);
});

test('test_choose_ambient_layers_selects_day_night_and_biome_sets', () => {
  // Act
  const plainsDay = chooseAmbientLayers({ biome: 'plains', dayPhase: 'day' });
  const plainsNight = chooseAmbientLayers({ biome: 'plains', dayPhase: 'night' });
  const swampDay = chooseAmbientLayers({ biome: 'swamp', dayPhase: 'day' });
  const swampNight = chooseAmbientLayers({ biome: 'swamp', dayPhase: 'night' });
  const snowDay = chooseAmbientLayers({ biome: 'snow', dayPhase: 'day' });
  const snowNight = chooseAmbientLayers({ biome: 'snow', dayPhase: 'night' });
  // Assert
  assert.deepEqual(plainsDay, ['wind', 'birds']);
  assert.deepEqual(plainsNight, ['wind', 'crickets']);
  assert.deepEqual(chooseAmbientLayers({ biome: 'pain', dayPhase: 'day' }), plainsDay);
  assert.deepEqual(chooseAmbientLayers({ biome: 'pain', dayPhase: 'night' }), plainsNight);
  assert.deepEqual(swampDay, ['wind', 'water', 'frogs', 'birds']);
  assert.deepEqual(swampNight, ['wind', 'water', 'frogs', 'crickets']);
  assert.deepEqual(snowDay, ['wind', 'chimes']);
  assert.deepEqual(snowNight, ['wind', 'chimes', 'drone']);
  assert.deepEqual(chooseAmbientLayers({ biome: 'unknown', dayPhase: 'night' }), plainsNight);
  assert.deepEqual(chooseAmbientLayers({ biome: 'plains', dayPhase: 0.9 }), plainsNight);
  assert.deepEqual(chooseAmbientLayers({ biome: 'plains', dayPhase: 0.5 }), plainsDay);
  assert.equal(isNightPhase('day'), false);
  assert.equal(isNightPhase('night'), true);
  for (const set of [plainsDay, plainsNight, swampDay, swampNight, snowDay, snowNight]) {
    assert.ok(set.every((id) => AMBIENT_LAYER_IDS.includes(id)), `unknown layer in ${set}`);
  }
});

test('test_choose_music_settings_shift_with_biome_and_phase', () => {
  // Act
  const day = chooseMusicSettings({ biome: 'plains', dayPhase: 'day' });
  const night = chooseMusicSettings({ biome: 'plains', dayPhase: 'night' });
  const swamp = chooseMusicSettings({ biome: 'swamp', dayPhase: 'day' });
  const snow = chooseMusicSettings({ biome: 'snow', dayPhase: 'day' });
  // Assert
  assert.ok(night.root < day.root, 'night music should sit lower');
  assert.ok(night.gain < day.gain, 'night music should be quieter');
  assert.notEqual(swamp.root, snow.root, 'biome should change the root note');
  for (const s of [day, night, swamp, snow]) {
    assert.ok(Number.isFinite(s.root) && s.root > 0);
    assert.ok(s.gain >= 0 && s.gain <= 1);
    assert.ok(['sine', 'triangle'].includes(s.wave));
  }
});

test('test_voice_limiter_thins_rapid_sounds_and_steals_oldest', () => {
  // Arrange
  const limiter = new VoiceLimiter({ default: { max: 2, gap: 0.03 }, step: { max: 1, gap: 0.1 } }, 3);
  // Act
  const first = limiter.request('step', 0, 0.2);
  const tooSoon = limiter.request('step', 0.02, 0.2);
  const jump = limiter.request('jump', 0.04, 0.2);
  const crack = limiter.request('break', 0.05, 0.2);
  const place = limiter.request('place', 0.06, 0.2);
  // Assert
  assert.equal(first.ok, true);
  assert.equal(tooSoon.ok, false);
  assert.equal(jump.ok, true);
  assert.equal(crack.ok, true);
  assert.equal(place.ok, true);
  assert.equal(place.steal, first.voice, 'global cap should steal the oldest voice');
  assert.ok(limiter.voices.length <= 3);
});

test('test_audio_engine_unlock_builds_bus_chain_and_resumes_suspended_context', () => {
  // Arrange
  const ctx = makeContext('suspended');
  const engine = createAudioEngine({ context: ctx });
  // Assert before gesture
  assert.deepEqual([...BUS_NAMES].sort(), ['ambient', 'master', 'music', 'sfx']);
  assert.deepEqual(Object.keys(engine.buses).sort(), ['ambient', 'master', 'music', 'sfx']);
  assert.equal(engine.play('step').ok, false, 'locked context must not play');
  // Act
  const result = engine.unlock();
  // Assert
  assert.equal(result.ok, true);
  assert.equal(ctx.resumeCalls, 1);
  assert.equal(engine.isMuted(), false);
  for (const bus of BUS_NAMES) assert.ok(engine.buses[bus], `${bus} bus missing`);
  assert.ok(engine.buses.master.targets.length > 0, 'master bus must feed the compressor');
  assert.ok(engine.buses.sfx.targets.includes(engine.buses.master), 'sfx must route through master');
  assert.ok(engine.buses.music.targets.includes(engine.buses.master));
  assert.ok(engine.buses.ambient.targets.includes(engine.buses.master));
});

test('test_audio_engine_set_volume_and_mute_apply_clamped_gains', () => {
  // Arrange
  const engine = createAudioEngine({ context: makeContext() });
  engine.unlock();
  // Act
  const sfx = engine.setVolume('sfx', 2);
  const ambient = engine.setVolume('ambient', -3);
  const unknown = engine.setVolume('bogus', 0.5);
  engine.setMuted(true);
  const mutedGain = engine.buses.master.gain.value;
  engine.setMuted(false);
  // Assert
  assert.equal(sfx, 1);
  assert.equal(ambient, 0);
  assert.equal(unknown, 0);
  assert.equal(engine.getVolume('sfx'), 1);
  assert.equal(engine.getVolume('ambient'), 0);
  assert.equal(engine.getVolume('bogus'), 0);
  assert.equal(mutedGain, 0);
  assert.equal(engine.isMuted(), false);
  assert.equal(engine.buses.master.gain.value, engine.getVolume('master'));
});

test('test_audio_engine_play_schedules_voices_and_respects_limits', () => {
  // Arrange
  const ctx = makeContext();
  const engine = createAudioEngine({ context: ctx });
  engine.unlock();
  // Act
  const first = engine.play('step', { volume: 0.5, pan: -0.4, rate: 1.1, seed: 7 });
  const immediateRepeat = engine.play('step', { seed: 7 });
  const burst = Array.from({ length: 40 }, (_, i) => engine.play('pickup', { seed: i }).ok).filter(Boolean).length;
  // Assert
  assert.equal(first.ok, true);
  assert.equal(first.pan, -0.4);
  assert.equal(first.volume, 0.5);
  assert.equal(first.rate, 1.1);
  assert.equal(immediateRepeat.ok, false, 'rapid footsteps must be thinned');
  assert.ok(burst > 0 && burst <= 24, `global voice cap exceeded: ${burst}`);
  assert.ok(ctx.created.some(([type]) => type === 'gain'));
  assert.equal(engine.play('not-a-sound').ok, false);
});

test('test_audio_engine_update_crossfades_ambient_layers_and_music', () => {
  // Arrange
  const engine = createAudioEngine({ context: makeContext() });
  engine.unlock();
  // Act
  engine.startAmbient({ biome: 'swamp', dayPhase: 'day' });
  engine.update(1, { biome: 'swamp', dayPhase: 'day' });
  const swamp = engine.getAmbientState();
  engine.update(1, { biome: 'snow', dayPhase: 'night' });
  const snow = engine.getAmbientState();
  // Assert
  assert.ok(swamp.current.wind > 0);
  assert.ok(swamp.current.water > swamp.current.chimes);
  assert.ok(swamp.current.frogs > swamp.current.crickets);
  assert.ok(snow.current.chimes > swamp.current.chimes);
  assert.ok(snow.current.drone > swamp.current.drone);
  assert.ok(snow.current.water < swamp.current.water, 'water should fade out outside the swamp');
  assert.ok(snow.musicGain > 0 && swamp.musicGain > 0);
  // Act / Assert
  engine.stopAmbient();
  assert.deepEqual(engine.getAmbientState().current, {});
  engine.destroy();
  assert.equal(engine.play('step').ok, false);
});
