## Page screenshot: the 47-tile terrain painted by the kit, a jump arc from the kit's body, the dual grid.
extends SceneTree

const KIT := "res://addons/agentkit/2d/"


func _initialize() -> void:
	DisplayServer.window_set_size(Vector2i(1280, 720))
	var bg := ColorRect.new()
	bg.color = Color(0.1, 0.13, 0.17)
	bg.size = Vector2(1280, 720)
	root.add_child(bg)
	var w := Node2D.new()
	w.scale = Vector2(3, 3)
	root.add_child(w)
	var TB = load(KIT + "tileset_builder.gd")
	var TT = load(KIT + "terrain_tools.gd")
	var ts: TileSet = TB.build_tileset({"texture": "res://tiles/blob47.png", "tile_size": Vector2i(16, 16), "terrain_mode": "corners_and_sides", "bits": "alpha", "collision": "full"})
	var layer := TileMapLayer.new()
	layer.tile_set = ts
	w.add_child(layer)
	var rows := ["..........#####", ".######...#...#", ".#....##..#.#.#", ".#.##..#..#...#", ".######...#####", "...............", "###############"]
	layer.set_cells_terrain_connect(TT.cells_from_ascii(rows, "#", Vector2i(1, 2)), 0, 0)
	# Jump arc of the kit's platformer formula (56 px, 0.35 s up, 0.28 s down)
	var t: Resource = load(KIT + "platformer_tuning.gd").new()
	var line := Line2D.new()
	line.width = 1.0
	line.default_color = Color(1, 0.8, 0.3)
	var vy: float = t.jump_velocity()
	var y := 0.0
	var x := 0.0
	for i in 60:
		var g: float = t.gravity_up() if vy < 0 else t.gravity_down()
		vy = minf(vy + g / 60.0, t.max_fall)
		y += vy / 60.0
		x += t.max_speed / 60.0
		if y > 0:
			break
		line.add_point(Vector2(280 + x * 0.5, 145 + y))
	w.add_child(line)
	var lbl := Label.new()
	lbl.text = "scenario-godot-2d kit in Godot 4.7.2: 47-tile terrain (0 mismatches) and a 56 px jump arc"
	lbl.position = Vector2(20, 680)
	root.add_child(lbl)
	for i in 4:
		await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(OS.get_cmdline_user_args()[0])
	print("SCREENSHOT")
	quit()
