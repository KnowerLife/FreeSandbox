extends SceneTree

func _initialize() -> void:
	var main = load("res://main.tscn").instantiate()
	root.add_child(main)
	await process_frame
	await process_frame
	await RenderingServer.frame_post_draw
	var img := root.get_texture().get_image()
	var path := ProjectSettings.globalize_path("res://../screenshot.png")
	img.save_png(path)
	print("SCREENSHOT saved")
	quit(0)
