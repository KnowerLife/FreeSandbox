# Bus meters while the voice ducks the music through the sidechain compressor.
extends SceneTree

func _initialize() -> void:
	var m: Node = load("res://main.tscn").instantiate()
	root.add_child(m)
	await process_frame
	m.music.stream = Tone.make(220, 4.0, 0.5, true)
	m.music.play()
	m.add_sidechain_duck()
	m.voice.stream = Tone.make(600, 2.0, 0.7)
	m.voice.play()
	var t0 := Time.get_ticks_msec()
	while Time.get_ticks_msec() - t0 < 400:
		await process_frame
	var canvas := Node2D.new()
	root.add_child(canvas)
	var title := Label.new()
	title.text = "Voice playing: sidechain compressor ducks Music"
	title.position = Vector2(40, 16)
	canvas.add_child(title)
	var y := 70
	for bus in ["Master", "MusicDuck", "Music", "Voice", "SFX"]:
		var db := maxf(AudioServer.get_bus_peak_volume_left_db(AudioServer.get_bus_index(bus), 0), -60.0)
		var l := Label.new()
		l.text = "%s  %.1f dB" % [bus, db]
		l.position = Vector2(40, y)
		canvas.add_child(l)
		var r := ColorRect.new()
		r.position = Vector2(220, y + 4)
		r.size = Vector2(maxf((db + 60.0) * 6.0, 2.0), 18)
		r.color = Color(0.4, 0.8, 0.5)
		canvas.add_child(r)
		y += 52
	await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(ProjectSettings.globalize_path("res://../screenshot.png"))
	print("SCREENSHOT saved")
	quit(0)
