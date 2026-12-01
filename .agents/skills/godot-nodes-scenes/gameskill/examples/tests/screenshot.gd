# Renders the main scene with a few bullets and saves gameskill/screenshot.png.
extends SceneTree

func _initialize() -> void:
	await process_frame
	var main: Node2D = load("res://main.tscn").instantiate()
	root.add_child(main)
	await process_frame
	for i in 8:
		main.shoot(Vector2(40 + i * 60, 120 + (i % 4) * 40), Vector2.RIGHT)
	root.get_node("GameState").add_score(30)
	await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(ProjectSettings.globalize_path("res://../screenshot.png"))
	print("SCREENSHOT saved")
	quit(0)
