# Captures the frame right after a large hit: squashed target, shaken camera.
extends SceneTree

func _initialize() -> void:
	var main: Node2D = load("res://main.tscn").instantiate()
	root.add_child(main)
	await process_frame
	main.hit("large")
	main.camera._process(0.05)
	await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(ProjectSettings.globalize_path("res://../screenshot.png"))
	print("SCREENSHOT saved")
	quit(0)
