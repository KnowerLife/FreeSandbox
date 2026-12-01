# Renders the scene the agent built over MCP (scenes/jar.tscn) next to the call log.
extends SceneTree

func _initialize() -> void:
	var out: String = OS.get_cmdline_user_args()[0]
	var data = JSON.parse_string(FileAccess.get_file_as_string("res://shot_data.json"))
	root.size = Vector2i(960, 400)
	var bg := ColorRect.new()
	bg.color = Color(0.09, 0.1, 0.16)
	bg.size = Vector2(960, 400)
	root.add_child(bg)
	var title := _label("GameSkill · godot-mcp: an agent builds and runs Firefly Jar over MCP", 18, Color(1, 0.86, 0.45))
	title.position = Vector2(24, 16)
	root.add_child(title)
	# the scene the agent wrote, shown 3x inside a jar frame (frame and offset are display only)
	var frame := ColorRect.new()
	frame.color = Color(0.16, 0.2, 0.3)
	frame.position = Vector2(24, 60)
	frame.size = Vector2(380, 300)
	root.add_child(frame)
	var holder := Node2D.new()
	holder.position = Vector2(90, 150)
	holder.scale = Vector2(3, 3)
	root.add_child(holder)
	holder.add_child(load("res://scenes/jar.tscn").instantiate())
	var cap := _label("scenes/jar.tscn as the agent wrote it", 13, Color(0.7, 0.75, 0.85))
	cap.position = Vector2(24, 366)
	root.add_child(cap)
	var y := 60
	root.add_child(_at(_label("MCP calls", 15, Color(0.6, 0.85, 1)), 430, y))
	for l in data.log:
		y += 22
		root.add_child(_at(_label(l, 13, Color(0.9, 0.9, 0.9)), 430, y))
	y += 40
	root.add_child(_at(_label("get_debug_output (stdout + stderr)", 15, Color(0.6, 0.85, 1)), 430, y))
	for l in data.lines:
		y += 22
		var bad: bool = l.contains("jar lid")
		root.add_child(_at(_label(l, 13, Color(1, 0.5, 0.45) if bad else Color(0.7, 1, 0.7)), 430, y))
	for i in 6:
		await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(out)
	quit(0)

func _label(t: String, size: int, col: Color) -> Label:
	var l := Label.new()
	l.text = t
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", col)
	return l

func _at(n: Control, x: float, y: float) -> Control:
	n.position = Vector2(x, y)
	return n
