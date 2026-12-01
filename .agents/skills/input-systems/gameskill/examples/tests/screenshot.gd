extends SceneTree

func _initialize() -> void:
	Bindings.reset_defaults()
	var main: Node2D = load("res://main.tscn").instantiate()
	root.add_child(main)
	await process_frame
	var k := InputEventKey.new()
	k.physical_keycode = KEY_J
	Bindings.rebind(&"jump", k)
	main.refresh()
	for i in 30:
		await physics_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(ProjectSettings.globalize_path("res://../screenshot.png"))
	Bindings.reset_defaults()
	print("SCREENSHOT saved")
	quit(0)
