# Headless checks for the godot-audio example. Godot's dummy audio driver
# still mixes, so bus peak meters measure what would be heard.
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

func peak(bus: String) -> float:
	return AudioServer.get_bus_peak_volume_left_db(AudioServer.get_bus_index(bus), 0)

func _initialize() -> void:
	var m: Node = load("res://main.tscn").instantiate()
	root.add_child(m)
	await process_frame
	check("bus layout has Music, SFX and Voice", AudioServer.get_bus_index("Music") > 0 and AudioServer.get_bus_index("SFX") > 0 and AudioServer.get_bus_index("Voice") > 0)
	check("a bus name typo returns -1", AudioServer.get_bus_index("Muisc") == -1)

	# Pattern 2: decibels, not linear.
	check("linear_to_db(0) is -inf (the pitfall)", is_inf(linear_to_db(0.0)))
	m.set_music_volume(0.0)
	var db0 := AudioServer.get_bus_volume_db(AudioServer.get_bus_index("Music"))
	check("slider 0 clamps to a finite -80 dB", is_finite(db0) and absf(db0 + 80.0) < 0.01, str(db0))
	m.set_music_volume(0.5)
	var db5 := AudioServer.get_bus_volume_db(AudioServer.get_bus_index("Music"))
	check("slider 0.5 is about -6 dB", absf(db5 + 6.02) < 0.05, str(db5))

	m.a.stream = Tone.make(220, 3.0, 0.5, true)
	m.set_music_volume(1.0)
	m.a.play()
	await wait(0.4)
	var full := peak("Music")
	m.set_music_volume(0.5)
	await wait(0.4)
	var half := peak("Music")
	check("measured music level drops about 6 dB at slider 0.5", absf((full - half) - 6.02) < 1.0, "%s -> %s" % [full, half])
	m.set_music_volume(1.0)

	# Mute.
	m.sfx.stream = Tone.make(880, 1.0, 0.5)
	m.toggle_sfx(true)
	m.play_jump()
	await wait(0.3)
	check("muted SFX bus is silent", peak("SFX") < -150.0, str(peak("SFX")))
	m.toggle_sfx(false)
	m.play_jump()
	await wait(0.3)
	check("unmuted SFX bus plays", peak("SFX") > -12.0, str(peak("SFX")))
	check("jump pitch stays within +/-5%", m.sfx.pitch_scale >= 0.95 and m.sfx.pitch_scale <= 1.05)
	check("max_polyphony defaults to 1 (retrigger cuts the sound)", m.sfx.max_polyphony == 1)

	# Looping music.
	var pos1: float = m.a.get_playback_position()
	check("looping WAV is still playing after 0.8 s of a 3 s loop", m.a.playing and pos1 > 0.5, str(pos1))

	# Pattern 4: playback time is finite and moving.
	var t1: float = m.get_playback_time(m.a)
	await wait(0.2)
	var t2: float = m.get_playback_time(m.a)
	check("latency-compensated playback time advances", is_finite(t1) and t2 > t1, "%s -> %s" % [t1, t2])

	# Pattern 3: crossfade.
	var old: AudioStreamPlayer = m.a
	var tw: Tween = m.crossfade_to(Tone.make(330, 3.0, 0.5, true), 0.3)
	await tw.finished
	check("crossfade stops the old track", not old.playing)
	check("crossfade brings the new track to 0 dB and swaps roles", m.a != old and is_equal_approx(m.a.volume_db, 0.0) and m.a.playing)

	print("RESULT %d/%d" % [passed, passed + failed])
	quit(0 if failed == 0 else 1)
