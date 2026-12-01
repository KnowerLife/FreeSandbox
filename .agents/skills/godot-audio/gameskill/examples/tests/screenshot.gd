# Draws the three bus meters while music and an SFX play.
extends SceneTree

func _initialize() -> void:
	var m: Node = load("res://main.tscn").instantiate()
	root.add_child(m)
	await process_frame
	m.a.stream = Tone.make(220, 3.0, 0.5, true)
	m.a.play()
	m.set_music_volume(0.5)
	m.sfx.stream = Tone.make(880, 1.0, 0.7)
	m.play_jump()
	var t0 := Time.get_ticks_msec()
	while Time.get_ticks_msec() - t0 < 300:
		await process_frame
	var canvas := Node2D.new()
	root.add_child(canvas)
	var y := 60
	for bus in ["Master", "Music", "SFX", "Voice"]:
		var i := AudioServer.get_bus_index(bus)
		var db := maxf(AudioServer.get_bus_peak_volume_left_db(i, 0), -60.0)
		var l := Label.new()
		l.text = "%s  %.1f dB" % [bus, db]
		l.position = Vector2(40, y)
		canvas.add_child(l)
		var r := ColorRect.new()
		r.position = Vector2(200, y + 4)
		r.size = Vector2((db + 60.0) * 6.0, 18)
		r.color = Color(0.4, 0.8, 0.5) if db > -59.0 else Color(0.3, 0.3, 0.35)
		canvas.add_child(r)
		y += 60
	await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(ProjectSettings.globalize_path("res://../screenshot.png"))
	print("SCREENSHOT saved")
	quit(0)
