# The gap ladder with the jump arc traced.
extends SceneTree

func _initialize() -> void:
	var level: Node2D = load("res://main.tscn").instantiate()
	level.scale = Vector2(0.5, 0.5)
	level.position = Vector2(220, 20)
	root.add_child(level)
	level.gap_course(0.0, Metrics.SAFE_GAP)
	var r: CharacterBody2D = load("res://runner.gd").new()
	r.position = Vector2(-60, level.FLOOR_Y - 1.0)
	level.add_child(r)
	var line := Line2D.new()
	line.width = 4
	line.default_color = Color(0.95, 0.8, 0.3)
	level.add_child(line)
	for i in 3:
		await physics_frame
	var jumped := false
	for i in 60:
		if not jumped and r.position.x >= -4.0:
			r.jump()
			jumped = true
		line.add_point(r.position)
		await physics_frame
	var l := Label.new()
	l.text = "SAFE_GAP %.0f px  (max jump %.0f px, height %.0f px)" % [Metrics.SAFE_GAP, Metrics.MAX_JUMP_DIST, Metrics.MAX_JUMP_H]
	l.position = Vector2(20, 300)
	root.add_child(l)
	await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(ProjectSettings.globalize_path("res://../screenshot.png"))
	print("SCREENSHOT saved")
	quit(0)
