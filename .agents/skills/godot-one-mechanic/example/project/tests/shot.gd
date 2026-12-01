extends SceneTree
## Screenshot of mechanic 2 in use: a running jump into a glide across the gap, with the path drawn.
## usage: godot --path . -s res://tests/shot.gd -- <out.png>   (needs a display; use xvfb-run on a server)

func _initialize() -> void:
	_run.call_deferred()


func _run() -> void:
	var out: String = OS.get_cmdline_user_args()[0]
	var lvl: Node2D = preload("res://level.tscn").instantiate()
	root.add_child(lvl)
	var p: CharacterBody2D = lvl.player
	p.position = Vector2(450, 380)
	var trail := Line2D.new()
	trail.width = 4.0
	trail.default_color = Color(0.9, 0.42, 0.2, 0.55)
	lvl.add_child(trail)
	for i in 10:
		await physics_frame
	Input.action_press("right")
	var jumped := false
	for i in 240:
		await physics_frame
		if not jumped and p.position.x >= 585.0:
			Input.action_press("jump")
			jumped = true
		trail.add_point(p.position + Vector2(0, 20))
		if p.position.x >= 800.0:
			break
	for i in 3:
		await process_frame
	var img := root.get_viewport().get_texture().get_image()
	img.save_png(out)
	print("SHOT ", out)
	quit()
