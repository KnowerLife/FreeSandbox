# Patterns 1-4 from the audio-design skill (Godot 4.7).
extends Node

const BPM := 120.0
const SECONDS_PER_BEAT := 60.0 / BPM

@onready var music: AudioStreamPlayer = $Music
@onready var voice: AudioStreamPlayer = $Voice
@onready var footsteps: AudioStreamPlayer = $Footsteps

# Pattern 1: square the slider so the audible change is spread out.
func set_bus_volume(bus_name: StringName, slider01: float) -> void:
	var idx := AudioServer.get_bus_index(bus_name)
	var gain := clampf(slider01, 0.0, 1.0)
	AudioServer.set_bus_mute(idx, gain <= 0.0)
	AudioServer.set_bus_volume_linear(idx, gain * gain)

# Pattern 2a: sidechain compressor on Music, keyed by Voice.
func add_sidechain_duck() -> AudioEffectCompressor:
	var duck := AudioEffectCompressor.new()
	duck.sidechain = &"Voice"
	duck.threshold = -30.0
	duck.ratio = 8.0
	duck.attack_us = 2000.0
	duck.release_ms = 400.0
	AudioServer.add_bus_effect(AudioServer.get_bus_index(&"Music"), duck)
	return duck

# Pattern 2b: tween a separate MusicDuck bus so the Music slider is untouched.
func duck_music(active: bool, secs := 0.25) -> Tween:
	var idx := AudioServer.get_bus_index(&"MusicDuck")
	var from := AudioServer.get_bus_volume_db(idx)
	var to := -12.0 if active else 0.0
	var tw := create_tween()
	tw.tween_method(func(db: float) -> void: AudioServer.set_bus_volume_db(idx, db), from, to, secs)
	return tw

# Pattern 3: variation without per-shot nodes.
func make_footsteps(samples: Array[AudioStream]) -> AudioStreamRandomizer:
	var rnd := AudioStreamRandomizer.new()
	for s in samples:
		rnd.add_stream(-1, s)
	rnd.random_pitch_semitones = 1.0
	rnd.random_volume_offset_db = 2.0
	footsteps.stream = rnd
	footsteps.max_polyphony = 4
	return rnd

# Pattern 4: musical time.
func song_time() -> float:
	return music.get_playback_position() + AudioServer.get_time_since_last_mix() - AudioServer.get_output_latency()

func current_beat() -> int:
	return int(song_time() / SECONDS_PER_BEAT)

func time_until_next_beat() -> float:
	return SECONDS_PER_BEAT - fmod(song_time(), SECONDS_PER_BEAT)
