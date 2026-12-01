# Captures both bullets after they reach the wall.
extends SceneTree

func _initialize() -> void:
	var main: Node2D = load("res://main.tscn").instantiate()
	root.add_child(main)
	for i in 2:
		await physics_frame
	main.fire()
	for i in 12:
		await physics_frame
	await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(ProjectSettings.globalize_path("res://../screenshot.png"))
	print("SCREENSHOT saved")
	quit(0)
