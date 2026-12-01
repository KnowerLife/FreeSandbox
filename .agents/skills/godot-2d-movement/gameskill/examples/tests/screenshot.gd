# Renders the example after a short jump and saves gameskill/screenshot.png.
# xvfb-run godot --path . --rendering-driver opengl3 -s tests/screenshot.gd
extends SceneTree

func _initialize() -> void:
	var main: Node2D = load("res://main.tscn").instantiate()
	root.add_child(main)
	for i in 40:
		await physics_frame
	Input.action_press("move_right")
	Input.action_press("jump")
	for i in 14:
		await physics_frame
	Input.action_release("jump")
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(ProjectSettings.globalize_path("res://../screenshot.png"))
	print("SCREENSHOT saved")
	quit(0)
