extends SceneTree

func _initialize() -> void:
	await _run()

func _run() -> void:
	get_root().size = Vector2i(640, 360)
	var menu_scene: PackedScene = load("res://menu.tscn")
	var menu: Control = menu_scene.instantiate()
	get_root().add_child(menu)
	for i in range(10):
		await process_frame
	var img: Image = get_root().get_texture().get_image()
	var args: PackedStringArray = OS.get_cmdline_user_args()
	var path: String = args[0] if args.size() > 0 else "../screenshot.png"
	img.save_png(path)
	print("SHOT saved")
	quit(0)
