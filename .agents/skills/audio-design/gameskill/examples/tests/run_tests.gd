# Headless checks for the audio-design example. The dummy audio driver
# mixes, so bus peak meters measure real levels.
# godot --headless --path . -s tests/run_tests.gd
extends SceneTree

var passed := 0
var failed := 0

func check(name: String, ok: bool, detail := "") -> void:
	if ok:
		passed += 1
		print("PASS ", name)
	else:
		failed += 1
		print("FAIL ", name, ": ", detail)

func wait(secs: float) -> void:
	var t0 := Time.get_ticks_msec()
	while Time.get_ticks_msec() - t0 < secs * 1000.0:
		await process_frame

func bus(n: String) -> int:
	return AudioServer.get_bus_index(n)

func peak(n: String) -> float:
	return AudioServer.get_bus_peak_volume_left_db(bus(n), 0)

func _initialize() -> void:
	var m: Node = load("res://main.tscn").instantiate()
	root.add_child(m)
	await process_frame
	check("Music routes through MusicDuck to Master", AudioServer.get_bus_send(bus("Music")) == &"MusicDuck" and AudioServer.get_bus_send(bus("MusicDuck")) == &"Master")

	# Pattern 1.
	m.set_bus_volume(&"Music", 0.0)
	check("slider 0 mutes the bus (true silence)", AudioServer.is_bus_mute(bus("Music")))
	m.set_bus_volume(&"Music", 0.5)
	var db := AudioServer.get_bus_volume_db(bus("Music"))
	check("slider 0.5 is gain 0.25, about -12 dB, and unmuted", absf(db + 12.04) < 0.05 and not AudioServer.is_bus_mute(bus("Music")), str(db))
	m.set_bus_volume(&"Music", 1.0)
	check("slider 1 is 0 dB", is_equal_approx(AudioServer.get_bus_volume_db(bus("Music")), 0.0))

	# Pattern 2a: measure the sidechain duck.
	m.music.stream = Tone.make(220, 4.0, 0.5, true)
	m.music.play()
	await wait(0.4)
	var clean := peak("Music")
	# The WRONG way from the skill: the slider value used as dB.
	AudioServer.set_bus_volume_db(bus("Music"), 0.5)
	await wait(0.3)
	check("slider value used as dB makes 0.5 LOUDER than full (the pitfall)", peak("Music") > clean + 0.3, "%s vs %s" % [peak("Music"), clean])
	m.set_bus_volume(&"Music", 1.0)
	await wait(0.3)
	var duck: AudioEffectCompressor = m.add_sidechain_duck()
	m.voice.stream = Tone.make(600, 2.0, 0.7)
	m.voice.play()
	await wait(0.4)
	var ducked := peak("Music")
	check("music dips at least 6 dB while the voice plays", clean - ducked >= 6.0, "%s -> %s" % [clean, ducked])
	m.voice.stop()
	# Measured: with release_ms 400 the music needs about 1.5-2 s to come
	# back within 1 dB, so allow 2.5 s.
	var t0 := Time.get_ticks_msec()
	var recovered_ms := -1
	while Time.get_ticks_msec() - t0 < 2500:
		await process_frame
		if recovered_ms < 0 and absf(peak("Music") - clean) < 1.0:
			recovered_ms = Time.get_ticks_msec() - t0
	print("INFO music back within 1 dB after %d ms" % recovered_ms)
	check("music recovers within 1 dB after the voice stops", recovered_ms > 0, "not recovered in 2.5 s")
	var hint := ""
	for p in duck.get_property_list():
		if p.name == "attack_us":
			hint = p.hint_string
	check("attack_us range is 20..2000 microseconds, as the skill says", hint.begins_with("20,2000"), hint)
	AudioServer.remove_bus_effect(bus("Music"), 0)

	# Pattern 2b: the duck bus never touches the Music slider.
	m.set_bus_volume(&"Music", 0.8)
	var slider_db := AudioServer.get_bus_volume_db(bus("Music"))
	await m.duck_music(true, 0.2).finished
	check("duck bus goes to -12 dB", is_equal_approx(AudioServer.get_bus_volume_db(bus("MusicDuck")), -12.0))
	check("player's Music setting is unchanged by ducking", is_equal_approx(AudioServer.get_bus_volume_db(bus("Music")), slider_db))
	await m.duck_music(false, 0.2).finished
	check("duck bus returns to 0 dB", is_equal_approx(AudioServer.get_bus_volume_db(bus("MusicDuck")), 0.0))

	# Pattern 3.
	var takes: Array[AudioStream] = [Tone.make(300, 0.15), Tone.make(320, 0.15), Tone.make(340, 0.15)]
	var rnd: AudioStreamRandomizer = m.make_footsteps(takes)
	check("randomizer holds 3 takes with +/-1 semitone and +/-2 dB", rnd.streams_count == 3 and is_equal_approx(rnd.random_pitch_semitones, 1.0) and is_equal_approx(rnd.random_volume_offset_db, 2.0))
	check("footsteps can overlap (max_polyphony 4)", m.footsteps.max_polyphony == 4)
	m.footsteps.play()
	await wait(0.05)
	m.footsteps.play()
	await wait(0.05)
	check("overlapping footsteps keep playing on one player", m.footsteps.playing and peak("SFX") > -30.0, str(peak("SFX")))

	# Pattern 4.
	var wait_s: float = m.time_until_next_beat()
	check("time to next beat is within one beat (0.5 s at 120 BPM)", wait_s > 0.0 and wait_s <= 0.5, str(wait_s))
	var b0: int = m.current_beat()
	await wait(0.6)
	check("beat counter advances with the music", m.current_beat() > b0, "%d -> %d" % [b0, m.current_beat()])

	print("RESULT %d/%d" % [passed, passed + failed])
	quit(0 if failed == 0 else 1)
