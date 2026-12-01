extends SceneTree

func _initialize() -> void:
	var hud: Control = load("res://main.tscn").instantiate()
	root.add_child(hud)
	var player := Player.new()
	root.add_child(player)
	hud.bind(player)
	player.damage(2)
	hud.get_node("Menu").on_screen_shown()
	for i in 3:
		await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(ProjectSettings.globalize_path("res://../screenshot.png"))
	print("SCREENSHOT saved")
	quit(0)
