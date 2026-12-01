# Patterns 1-4 from the skill, on one node.
extends Node

@onready var sfx: AudioStreamPlayer = $Sfx
@onready var a: AudioStreamPlayer = $MusicA
@onready var b: AudioStreamPlayer = $MusicB

# Pattern 1: one-shot SFX with slight pitch variation.
func play_jump() -> void:
	sfx.pitch_scale = randf_range(0.95, 1.05)
	sfx.play()

# Pattern 2: slider 0..1 to decibels; the clamp avoids -inf at 0.
func set_music_volume(linear_0_to_1: float) -> void:
	var bus := AudioServer.get_bus_index("Music")
	AudioServer.set_bus_volume_db(bus, linear_to_db(maxf(linear_0_to_1, 0.0001)))

func toggle_sfx(muted: bool) -> void:
	AudioServer.set_bus_mute(AudioServer.get_bus_index("SFX"), muted)

# Pattern 3: crossfade, then swap roles.
func crossfade_to(stream: AudioStream, secs := 1.5) -> Tween:
	b.stream = stream
	b.volume_db = -40.0
	b.play()
	var tw := create_tween().set_parallel(true)
	tw.tween_property(a, "volume_db", -40.0, secs)
	tw.tween_property(b, "volume_db", 0.0, secs)
	tw.chain().tween_callback(a.stop)
	var tmp := a
	a = b
	b = tmp
	return tw

# Pattern 4: what the player hears now.
func get_playback_time(music: AudioStreamPlayer) -> float:
	var t := music.get_playback_position() + AudioServer.get_time_since_last_mix()
	return t - AudioServer.get_output_latency()
